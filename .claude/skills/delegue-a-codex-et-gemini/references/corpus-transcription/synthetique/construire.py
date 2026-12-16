"""Construit un cas de corpus synthétique : voix OneCore par réplique, assemblage à repères exacts, référence JSON.

Usage : python -I construire.py <scenario.json> <dossier_cas> [--telephone <secondes>]
La référence est exacte par construction : le texte est celui que la voix lit, les repères sont mesurés sur les échantillons.
"""
import json, pathlib, subprocess, sys, wave
import numpy as np

ICI = pathlib.Path(__file__).resolve().parent
FFMPEG = None
try:
    import imageio_ffmpeg
    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    pass

def mmss(s):
    s = int(round(s))
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60:02d}:{s % 60:02d}"

def lire_wav(p):
    with wave.open(str(p)) as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1, (p, w.getsampwidth(), w.getnchannels())
        return w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)

def bornes_parole(x, sr, seuil=200):
    """Premier et dernier échantillon au-dessus du seuil : la voix ajoute du silence en tête et en queue."""
    idx = np.nonzero(np.abs(x) > seuil)[0]
    return (idx[0], idx[-1] + 1) if len(idx) else (0, len(x))

def main():
    scen = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    cas = pathlib.Path(sys.argv[2]); cas.mkdir(parents=True, exist_ok=True)
    tel = float(sys.argv[sys.argv.index("--telephone") + 1]) if "--telephone" in sys.argv else None
    brut = cas / "repliques"; brut.mkdir(exist_ok=True)
    plan = [{"voix": scen["voix"][r["loc"]], "texte": r["texte"], "sortie": str(brut / f"r{i:03d}.wav").replace("\\", "/")}
            for i, r in enumerate(scen["repliques"])]
    a_faire = [p for p in plan if not pathlib.Path(p["sortie"]).exists()]
    if a_faire:
        (cas / "plan-tts.json").write_text(json.dumps(a_faire, ensure_ascii=False), encoding="utf-8")
        r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ICI / "tts-onecore.ps1"), "-Plan", str(cas / "plan-tts.json")],
                           capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit("tts : " + r.stdout + r.stderr)
    sr = None; pistes = []
    for p in plan:
        s, x = lire_wav(p["sortie"])
        sr = sr or s; assert s == sr
        a, b = bornes_parole(x, sr)
        pistes.append(x[a:b])
    pause = int(0.6 * sr); debut = int(1.0 * sr)
    positions = []; t = debut
    for r, x in zip(scen["repliques"], pistes):
        if positions and r.get("chevauche_s"):
            t = positions[-1][1] - int(r["chevauche_s"] * sr)
        elif positions:
            t = positions[-1][1] + (int(r["pause_avant_s"] * sr) if r.get("pause_avant_s") else pause)
        positions.append((t, t + len(x)))
    fin_parole = max(b for _, b in positions)
    total = fin_parole + int(scen.get("silence_final_s", 0) * sr) + int(0.5 * sr)
    mix = np.zeros(total, dtype=np.float32)
    for (a, b), x in zip(positions, pistes):
        mix[a:b] += x
    tours = [{"t": mmss(a / sr), "locuteur": r["loc"], "texte": r["texte"], "debut_s": round(a / sr, 3), "fin_s": round(b / sr, 3)}
             for (a, b), r in zip(positions, scen["repliques"])]
    silences = []
    if scen.get("silence_final_s", 0) >= 10:
        silences.append({"debut": mmss(fin_parole / sr), "fin": mmss(total / sr)})
    nom = scen["cas"]
    if tel:
        # Version dégradée : les `tel` premières secondes, bande téléphonique 300-3400 Hz, 8 kHz, bruit de salle.
        n = int(tel * sr); mix = mix[:n]
        tours = [t_ for t_ in tours if t_["debut_s"] < tel - 3]
        silences = []
        nom = nom.replace("reunion-synthese", "telephone-synthese")
        rng = np.random.default_rng(15122026)
        mix = mix + rng.normal(0, 900, len(mix)).astype(np.float32)
    mix = np.clip(mix, -32768, 32767).astype(np.int16)
    wav = cas / "audio.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(mix.tobytes())
    filtre = ["-af", "highpass=f=300,lowpass=f=3400,aresample=8000"] if tel else []
    r = subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(wav), *filtre, "-ac", "1", "-b:a", "64k" if not tel else "32k", str(cas / "audio.mp3")],
                       capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("ffmpeg : " + r.stderr)
    wav.unlink()
    ref = {"cas": nom, "duree_s": round(len(mix) / sr, 3), "tours": [{k: v for k, v in t_.items() if k in ("t", "locuteur", "texte")} for t_ in tours],
           "silences": silences, "frontieres": []}
    (cas / "reference.json").write_text(json.dumps(ref, ensure_ascii=False, indent=1), encoding="utf-8")
    (cas / "reperes-exacts.json").write_text(json.dumps(tours, ensure_ascii=False, indent=1), encoding="utf-8")
    mots = sum(len(t_["texte"].split()) for t_ in tours)
    print(json.dumps({"cas": nom, "duree_s": ref["duree_s"], "tours": len(tours), "mots": mots, "fin_parole_s": round(fin_parole / sr, 1),
                      "frequence": sr, "chevauchements": sum(1 for r in scen["repliques"] if r.get("chevauche_s"))}, ensure_ascii=False))

main()
