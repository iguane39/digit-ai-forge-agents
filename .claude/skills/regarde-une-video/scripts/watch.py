#!/usr/bin/env python3
"""
Recupere le contenu d'une video (TikTok, YouTube, Instagram, Loom, fichier local...) :
frames echantillonnees par detection de scene + transcription horodatee en local.

Aucune cle API. Whisper tourne en local via faster-whisper.

Usage:
    python3 watch.py <URL|chemin> [options]

Options:
    --start MM:SS      debut de la fenetre
    --end MM:SS        fin de la fenetre
    --max-frames N     plafond de frames (defaut: auto selon duree)
    --width W          largeur des frames en px (defaut 512 ; 1024 pour lire du texte fin)
    --model NAME       modele whisper : tiny|base|small|medium (defaut: base)
    --no-audio         sauter la transcription
    --force-transcription  transcrire meme une piste musicale commerciale identifiee
    --no-video         transcription seule, aucune frame
    --keep             ne pas afficher l'instruction de nettoyage
    --out-dir DIR      repertoire de travail
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

SCENE_THRESHOLD = 0.25
DEDUP_THRESHOLD = 2.0  # difference moyenne absolue de luminance (0-255)
MIN_GAP = 1.2          # secondes minimum entre deux frames retenues


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def die(msg, code=1):
    print(f"ERREUR: {msg}", file=sys.stderr)
    sys.exit(code)


def parse_ts(value):
    """Accepte SS, MM:SS ou HH:MM:SS -> secondes (float)."""
    if value is None:
        return None
    parts = str(value).split(":")
    try:
        parts = [float(p) for p in parts]
    except ValueError:
        die(f"horodatage invalide: {value}")
    seconds = 0.0
    for p in parts:
        seconds = seconds * 60 + p
    return seconds


def fmt_ts(seconds):
    seconds = int(seconds)
    if seconds >= 3600:
        return f"{seconds // 3600:d}:{(seconds % 3600) // 60:02d}:{seconds % 60:02d}"
    return f"{seconds // 60:02d}:{seconds % 60:02d}"


# ---------------------------------------------------------------- dependances

def ensure_deps(need_audio):
    missing = []
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        missing.append("ffmpeg")
    if not shutil.which("yt-dlp"):
        print("[setup] installation de yt-dlp...", flush=True)
        r = run([sys.executable, "-m", "pip", "install", "-q",
                 "yt-dlp", "curl_cffi", "--break-system-packages"])
        if not shutil.which("yt-dlp"):
            r2 = run([sys.executable, "-m", "pip", "install", "-q", "yt-dlp", "curl_cffi"])
            if not shutil.which("yt-dlp"):
                missing.append(f"yt-dlp (pip a echoue: {(r.stderr or r2.stderr)[:200]})")
    if need_audio:
        try:
            import faster_whisper  # noqa: F401
        except ImportError:
            print("[setup] installation de faster-whisper (~1 min)...", flush=True)
            run([sys.executable, "-m", "pip", "install", "-q",
                 "faster-whisper", "--break-system-packages"])
            try:
                import faster_whisper  # noqa: F401
            except ImportError:
                run([sys.executable, "-m", "pip", "install", "-q", "faster-whisper"])
                try:
                    import faster_whisper  # noqa: F401
                except ImportError:
                    missing.append("faster-whisper")
    if missing:
        die("dependances manquantes: " + ", ".join(missing)
            + "\nSur Ubuntu/Debian: apt-get install -y ffmpeg")


# ---------------------------------------------------------------- acquisition

def ytdlp(args):
    """Lance yt-dlp ; retente sans verification TLS si un proxy MITM casse la chaine.

    --ignore-no-formats-error : un post photo-mode n'expose parfois AUCUN format
    (pas meme la piste sonore). Sans ce drapeau, yt-dlp sort en erreur des la lecture
    des metadonnees et le carrousel n'est jamais atteint. L'absence de media reste
    detectee en aval par l'absence de fichier telecharge."""
    base = ["yt-dlp", "--no-warnings", "--no-playlist", "--ignore-no-formats-error"]
    r = run(base + args)
    if r.returncode != 0 and "CERTIFICATE_VERIFY_FAILED" in (r.stdout + r.stderr):
        r = run(base + ["--no-check-certificates"] + args)
    return r


PHOTO_URL_RE = re.compile(r"(tiktok\.com/@[\w.\-]+)/photo/(\d+)")


UNSUPPORTED_RE = re.compile(r"Unsupported URL:\s*(\S+)")


def normalize_url(source):
    """TikTok sert les carrousels sous /photo/<id>, forme que yt-dlp refuse ;
    /video/<id> designe le meme post et passe. Les autres URL sont inchangees."""
    if os.path.exists(source):
        return source
    return PHOTO_URL_RE.sub(r"\1/video/\2", source)


def probe_meta(source):
    """Retourne (resultat yt-dlp -J, URL retenue).

    Un lien court (vm./vt.tiktok.com, tiktok.com/t/...) ne porte pas la forme
    /photo/<id> : normalize_url ne peut rien y voir, et yt-dlp echoue apres avoir
    suivi la redirection. On rattrape l'URL resolue citee dans son erreur, on la
    renormalise et on retente une fois. Generique par construction : aucune liste
    de domaines courts a maintenir. Si le libelle d'erreur de yt-dlp change, on
    retombe sur l'echec d'avant — pas de regression."""
    r = ytdlp(["-J", source])
    if r.returncode == 0:
        return r, source
    m = UNSUPPORTED_RE.search(r.stderr + r.stdout)
    if not m:
        return r, source
    resolved = normalize_url(m.group(1))
    if resolved == m.group(1):
        return r, source
    print(f"[1/4] lien court resolu -> {resolved}", flush=True)
    retry = ytdlp(["-J", resolved])
    return (retry, resolved) if retry.returncode == 0 else (r, source)


def is_photo_post(meta):
    """Un post photo-mode n'expose aucun format video : au mieux la piste sonore,
    souvent aucun format du tout. Les deux cas sont des carrousels."""
    fmts = meta.get("formats") or []
    if not fmts:
        return True
    return all((f.get("vcodec") or "none") == "none" for f in fmts)


def http_get(url):
    """GET tolerant au proxy MITM (curl_cffi si dispo, urllib sinon)."""
    try:
        from curl_cffi import requests as creq
        return creq.get(url, impersonate="chrome", timeout=90, verify=False).content
    except Exception:
        import ssl
        from urllib.request import Request, urlopen
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        return urlopen(req, timeout=90, context=ctx).read()


_RESOLVER_CACHE = {}


def resolver_payload(url):
    """Interroge le resolveur tiers une seule fois par URL et memorise sa reponse.
    Deux consommateurs en dependent : les images du carrousel et sa piste sonore."""
    if url in _RESOLVER_CACHE:
        return _RESOLVER_CACHE[url]
    from urllib.parse import quote
    api = "https://www.tikwm.com/api/?hd=1&url=" + quote(url, safe="")
    try:
        payload = json.loads(http_get(api).decode("utf-8", "replace"))
    except Exception:
        payload = {}
    _RESOLVER_CACHE[url] = payload
    return payload


def resolve_photo_images(meta, url):
    """Retourne (liste d'URL d'images, origine). Deux sources, dans cet ordre."""
    # 1) yt-dlp expose parfois tout le carrousel dans thumbnails.
    seen, uniq = set(), []
    for t in (meta.get("thumbnails") or []):
        u = t.get("url")
        if not u:
            continue
        key = u.split("?")[0]
        if key not in seen:
            seen.add(key)
            uniq.append(u)
    if len(uniq) > 2:
        return uniq, "yt-dlp (thumbnails)"

    # 2) Repli : resolveur tiers. Point de fragilite connu — service externe non contractuel.
    images = ((resolver_payload(url).get("data") or {}).get("images")) or []
    if not images:
        die("post photo-mode : aucune image retournee par le resolveur.")
    return images, "resolveur tiers (tikwm)"


def resolve_photo_audio(url):
    """URL de la piste sonore d'un carrousel, quand le resolveur l'expose. Chaine
    vide sinon : un carrousel muet est un cas nominal, jamais une erreur."""
    return (((resolver_payload(url).get("data") or {}).get("music")) or "").strip()


def download_photo_audio(url, workdir):
    """Repli de recuperation de la bande-son d'un carrousel quand yt-dlp n'expose
    aucun format telechargeable. Retourne un chemin ou None."""
    src = resolve_photo_audio(url)
    if not src:
        return None
    out = os.path.join(workdir, "source.mp3")
    try:
        with open(out, "wb") as fh:
            fh.write(http_get(src))
    except Exception as exc:
        print(f"[warn] bande-son non recuperee ({type(exc).__name__})", flush=True)
        return None
    if os.path.getsize(out) < 1024 or not has_audio(out):
        os.remove(out)
        return None
    print("[2/4] bande-son du carrousel via resolveur tiers...", flush=True)
    return out


def is_commercial_track(meta):
    """Piste musicale commerciale identifiee (titre + album + artiste tiers).
    La transcrire ne produit que des paroles approximatives d'une oeuvre protegee."""
    artists = [a for a in (meta.get("artists") or []) if a]
    if not artists or not (meta.get("album") or "").strip():
        return False
    proprio = {(meta.get("uploader") or "").strip().lower(),
               (meta.get("channel") or "").strip().lower()}
    return not any(a.strip().lower() in proprio for a in artists)


def download_images(urls, outdir, width):
    os.makedirs(outdir, exist_ok=True)
    paths = []
    for i, u in enumerate(urls, 1):
        raw = os.path.join(outdir, f"raw{i:04d}.jpg")
        try:
            with open(raw, "wb") as fh:
                fh.write(http_get(u))
        except Exception as exc:
            print(f"[warn] image {i} non telechargee ({type(exc).__name__})", flush=True)
            continue
        out = os.path.join(outdir, f"p{i:04d}.jpg")
        r = run(["ffmpeg", "-v", "error", "-y", "-i", raw,
                 "-vf", f"scale='min({width},iw)':-2", "-q:v", "3", out])
        paths.append(out if os.path.exists(out) else raw)
    if not paths:
        die("post photo-mode : aucune image exploitable.")
    return paths


def fetch(source, workdir, want_images=True):
    """Retourne (chemin_media|None, metadonnees, liste_images|None)."""
    if os.path.exists(source):
        return os.path.abspath(source), {"title": os.path.basename(source), "webpage_url": source}, None

    print("[1/4] recuperation des metadonnees...", flush=True)
    # source est reaffectee a l'URL effectivement resolue : les deux consommateurs
    # suivants (resolveur d'images photo-mode, telechargement) doivent la recevoir,
    # pas le lien court d'origine.
    r, source = probe_meta(source)
    if r.returncode != 0:
        die("yt-dlp n'a pas pu lire cette URL.\n" + (r.stderr or r.stdout)[:600])
    try:
        meta = json.loads(r.stdout)
    except json.JSONDecodeError:
        die("reponse yt-dlp illisible (URL de playlist ou de profil ?)")

    if meta.get("_type") == "playlist":
        die("cette URL pointe vers un profil ou une playlist. Fournis l'URL d'une video precise.")

    photos = None
    if is_photo_post(meta):
        n = "?"
        if want_images:
            urls, origin = resolve_photo_images(meta, source)
            n = len(urls)
            print(f"[2/4] post photo-mode : {n} images via {origin}...", flush=True)
            photos = download_images(urls, os.path.join(workdir, "photos"), 1024)
        else:
            print("[2/4] post photo-mode : images ignorees (--no-video)", flush=True)
    else:
        print(f"[2/4] telechargement ({meta.get('duration') or '?'}s)...", flush=True)

    # La piste sonore existe dans les deux cas (elle porte parfois une voix off).
    out = os.path.join(workdir, "source.%(ext)s")
    r = ytdlp(["-o", out, "-f", "bv*+ba/b", "--merge-output-format", "mp4", source])
    files = [f for f in os.listdir(workdir) if f.startswith("source.")]
    if not files:
        if photos:
            # yt-dlp n'a rien : la voix off eventuelle passe par le resolveur.
            return download_photo_audio(source, workdir), meta, photos
        die("telechargement echoue.\n" + (r.stderr or r.stdout)[:600])
    return os.path.join(workdir, files[0]), meta, photos


def probe_duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", path])
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def has_audio(path):
    r = run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
             "stream=codec_type", "-of", "csv=p=0", path])
    return "audio" in r.stdout


# --------------------------------------------------------------------- frames

def frame_budget(duration):
    if duration <= 30:
        return 16
    if duration <= 90:
        return 24
    if duration <= 300:
        return 36
    if duration <= 900:
        return 60
    return 90


def window_args(start, end):
    args = []
    if start is not None:
        args += ["-ss", str(start)]
    if end is not None:
        args += ["-to", str(end)]
    return args


def extract_scene_frames(video, outdir, width, start, end):
    """Un seul passage de decodage. showinfo donne le pts de chaque frame retenue."""
    os.makedirs(outdir, exist_ok=True)
    vf = f"select='gt(scene,{SCENE_THRESHOLD})',showinfo,scale={width}:-2"
    cmd = (["ffmpeg", "-v", "info"] + window_args(start, end)
           + ["-i", video, "-vf", vf, "-vsync", "vfr", "-q:v", "3",
              os.path.join(outdir, "f%04d.jpg")])
    r = run(cmd)
    times = [float(m) for m in re.findall(r"pts_time:([0-9.]+)", r.stderr)]
    files = sorted(f for f in os.listdir(outdir) if f.endswith(".jpg"))
    offset = start or 0.0
    return [(os.path.join(outdir, f), times[i] + offset if i < len(times) else offset)
            for i, f in enumerate(files)]


def extract_uniform_frames(video, outdir, width, count, start, end, duration):
    os.makedirs(outdir, exist_ok=True)
    lo = start or 0.0
    hi = end if end is not None else duration
    span = max(hi - lo, 0.1)
    fps = max(count / span, 0.05)
    vf = f"fps={fps:.6f},showinfo,scale={width}:-2"
    cmd = (["ffmpeg", "-v", "info"] + window_args(start, end)
           + ["-i", video, "-vf", vf, "-vsync", "vfr", "-q:v", "3",
              os.path.join(outdir, "u%04d.jpg")])
    r = run(cmd)
    times = [float(m) for m in re.findall(r"pts_time:([0-9.]+)", r.stderr)]
    files = sorted(f for f in os.listdir(outdir) if f.startswith("u") and f.endswith(".jpg"))
    return [(os.path.join(outdir, f), times[i] + lo if i < len(times) else lo)
            for i, f in enumerate(files)]


def dedup(frames, workdir):
    """Supprime les frames quasi identiques a la derniere frame conservee."""
    if len(frames) < 2:
        return frames, 0
    thumbs = os.path.join(workdir, "_thumbs")
    os.makedirs(thumbs, exist_ok=True)
    kept, dropped, ref = [], 0, None
    for path, ts in frames:
        tp = os.path.join(thumbs, os.path.basename(path) + ".pgm")
        run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vf",
             "scale=16:16,format=gray", "-f", "image2", tp])
        try:
            with open(tp, "rb") as fh:
                data = fh.read()
            pixels = data[-256:]
        except OSError:
            kept.append((path, ts))
            continue
        if ref is None:
            kept.append((path, ts)); ref = pixels; continue
        diff = sum(abs(a - b) for a, b in zip(pixels, ref)) / len(pixels)
        if diff <= DEDUP_THRESHOLD:
            dropped += 1
        else:
            kept.append((path, ts)); ref = pixels
    shutil.rmtree(thumbs, ignore_errors=True)
    return kept, dropped


def enforce_min_gap(frames):
    """Fusionne les frames trop rapprochees ; privilegie les frames de scene (f*)."""
    out = []
    for path, ts in sorted(frames, key=lambda x: x[1]):
        if out and ts - out[-1][1] < MIN_GAP:
            prev_is_scene = os.path.basename(out[-1][0]).startswith("f")
            cur_is_scene = os.path.basename(path).startswith("f")
            if cur_is_scene and not prev_is_scene:
                out[-1] = (path, ts)
            continue
        out.append((path, ts))
    return out


def even_sample(frames, cap):
    if len(frames) <= cap:
        return frames
    step = (len(frames) - 1) / (cap - 1)
    idx = sorted({round(i * step) for i in range(cap)})
    return [frames[i] for i in idx]


# ---------------------------------------------------------------- transcript

def transcribe(video, workdir, model_name, start, end):
    if not has_audio(video):
        return None, "aucune piste audio dans le fichier"
    audio = os.path.join(workdir, "audio.mp3")
    cmd = (["ffmpeg", "-v", "error", "-y"] + window_args(start, end)
           + ["-i", video, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio])
    r = run(cmd)
    if not os.path.exists(audio):
        return None, f"extraction audio echouee: {r.stderr[:200]}"

    from faster_whisper import WhisperModel
    print(f"[4/4] transcription locale (modele {model_name})...", flush=True)
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, info = model.transcribe(audio, beam_size=1, vad_filter=True)
    offset = start or 0.0
    lines = []
    for s in segments:
        text = s.text.strip()
        if text:
            lines.append((s.start + offset, text))
    return {"language": info.language, "segments": lines}, None


# --------------------------------------------------------------------- main

def main():
    p = argparse.ArgumentParser(add_help=True)
    p.add_argument("source")
    p.add_argument("--start"); p.add_argument("--end")
    p.add_argument("--max-frames", type=int, default=None)
    p.add_argument("--width", type=int, default=512)
    p.add_argument("--model", default="base")
    p.add_argument("--no-audio", action="store_true")
    p.add_argument("--force-transcription", action="store_true")
    p.add_argument("--no-video", action="store_true")
    p.add_argument("--keep", action="store_true")
    p.add_argument("--out-dir", default=None)
    a = p.parse_args()

    start, end = parse_ts(a.start), parse_ts(a.end)
    ensure_deps(need_audio=not a.no_audio)

    workdir = a.out_dir or tempfile.mkdtemp(prefix="watch_")
    os.makedirs(workdir, exist_ok=True)

    video, meta, photos = fetch(normalize_url(a.source), workdir, want_images=not a.no_video)
    duration = probe_duration(video) if video else 0.0

    frames, dropped = [], 0
    if photos:
        print(f"[3/4] {len(photos)} images du carrousel prêtes...", flush=True)
        frames = [(p, None) for p in photos]
    elif not a.no_video:
        print("[3/4] extraction des frames...", flush=True)
        cap = a.max_frames or frame_budget(end - start if start is not None and end else duration)
        fdir = os.path.join(workdir, "frames")
        # Les coupes de scene captent les changements ; la trame uniforme garantit
        # la couverture des extremites et des plans longs sans coupe.
        frames = extract_scene_frames(video, fdir, a.width, start, end)
        frames += extract_uniform_frames(video, fdir, a.width, cap, start, end, duration)
        frames.sort(key=lambda x: x[1])
        before = len(frames)
        frames = enforce_min_gap(frames)
        frames, dedup_dropped = dedup(frames, workdir)
        frames = even_sample(frames, cap)
        dropped = before - len(frames)

    if a.no_audio:
        tr, tr_error = None, "desactive"
    elif not video:
        tr, tr_error = None, "aucune piste sonore recuperee"
    elif photos and is_commercial_track(meta) and not a.force_transcription:
        titre = " — ".join(x for x in [meta.get("track"),
                                       ", ".join(meta.get("artists") or [])] if x)
        tr, tr_error = None, (f"piste musicale commerciale ({titre}), non transcrite ; "
                              "--force-transcription pour passer outre")
    else:
        tr, tr_error = transcribe(video, workdir, a.model, start, end)

    # ------------------------------------------------------------- restitution
    print("\n" + "=" * 62)
    print(f"TITRE      {(meta.get('title') or '?')[:120]}")
    print(f"AUTEUR     {meta.get('uploader') or meta.get('channel') or '?'}")
    if photos:
        print(f"FORMAT     carrousel photo — {len(photos)} images   "
              f"BANDE-SON {fmt_ts(duration)}")
    print(f"DUREE      {fmt_ts(duration)}   SOURCE  {meta.get('webpage_url') or a.source}")
    if meta.get("description"):
        print(f"LEGENDE    {meta['description'][:400]}")
    print("=" * 62)

    if tr and tr["segments"]:
        print(f"\nTRANSCRIPTION ({tr['language']}, {len(tr['segments'])} segments)\n")
        for ts, text in tr["segments"]:
            print(f"[{fmt_ts(ts)}] {text}")
    else:
        print(f"\nTRANSCRIPTION indisponible ({tr_error or 'aucune parole detectee'})")

    if frames:
        if photos:
            print(f"\nIMAGES ({len(frames)} du carrousel, dans l'ordre de publication)")
        else:
            print(f"\nFRAMES ({len(frames)} retenues, {dropped} quasi-doublons ecartes)")
        print("Lis chacune de ces images avec l'outil view :\n")
        for i, (path, ts) in enumerate(frames, 1):
            label = f"img {i}/{len(frames)}" if ts is None else f"t={fmt_ts(ts)}"
            print(f"  {label}  {path}")

    print(f"\nREPERTOIRE DE TRAVAIL  {workdir}")
    if not a.keep:
        print("Supprime-le apres analyse s'il n'y a pas de question de suivi.")


if __name__ == "__main__":
    main()
