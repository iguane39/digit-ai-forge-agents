#!/usr/bin/env python3
"""Self-test de regarde-une-video — 7 controles executes, hors ligne.

Chaque correctif est prouve par une paire rouge/verte : la fixture rouge doit
echouer sans le correctif, la verte passer avec. Un controle qui ne sait pas
echouer n'est pas un controle.

Usage :  python3 scripts/self-test.py [--output text|json]
Sortie :  exit 0 si tout passe, 1 sinon.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FAKE = os.path.join(ROOT, "fixtures", "fake-yt-dlp.py")
FIXTURE_ID = "7000000000000000000"
SHORT_URL = "https://vm.tiktok.com/FIXTURE/"
VIDEO_URL = f"https://www.tiktok.com/@fixture/video/{FIXTURE_ID}"

results = []


def check(name, ok, detail=""):
    results.append({"controle": name, "verdict": "PASS" if ok else "FAIL",
                    "detail": detail})


def load_watch():
    spec = importlib.util.spec_from_file_location("watch", os.path.join(HERE, "watch.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def install_fake_ytdlp(tmp):
    """Place le faux yt-dlp en tete de PATH."""
    binder = os.path.join(tmp, "bin")
    os.makedirs(binder, exist_ok=True)
    dest = os.path.join(binder, "yt-dlp")
    with open(dest, "w") as fh:
        fh.write(f'#!/bin/sh\nexec "{sys.executable}" "{FAKE}" "$@"\n')
    os.chmod(dest, 0o755)
    os.environ["PATH"] = binder + os.pathsep + os.environ["PATH"]


def main():
    as_json = "--output" in sys.argv and "json" in sys.argv
    tmp = tempfile.mkdtemp(prefix="selftest_")
    install_fake_ytdlp(tmp)
    w = load_watch()

    # -- C1 : lecture des metadonnees d'un post sans aucun format -------------
    rouge = subprocess.run(["yt-dlp", "-J", VIDEO_URL], capture_output=True, text=True)
    check("C1-rouge  yt-dlp sans le drapeau echoue sur un post sans format",
          rouge.returncode != 0 and "No video formats found" in rouge.stderr,
          f"rc={rouge.returncode}")

    r, source = w.probe_meta(SHORT_URL)
    check("C1-verte  probe_meta resout le lien court et lit les metadonnees",
          r.returncode == 0 and f"/video/{FIXTURE_ID}" in source, f"rc={r.returncode}")

    # -- C2 : un post sans format est un carrousel ----------------------------
    meta = json.loads(r.stdout) if r.returncode == 0 else {}
    check("C2-verte  formats vides classes en carrousel photo",
          w.is_photo_post(meta) is True)
    check("C2-rouge  un format video n'est jamais classe en carrousel",
          w.is_photo_post({"formats": [{"vcodec": "h264"}]}) is False)

    # -- C3 : repli de bande-son par le resolveur -----------------------------
    silence = os.path.join(tmp, "silence.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                    "anullsrc=r=16000:cl=mono", "-t", "1", silence],
                   capture_output=True)
    payload = {"data": {"images": ["https://example.invalid/1.jpg"],
                        "music": "https://example.invalid/track.mp3"}}
    calls = {"n": 0}

    def fake_http_get(url):
        calls["n"] += 1
        if url.endswith(".mp3"):
            return open(silence, "rb").read()
        return json.dumps(payload).encode()

    w.http_get = fake_http_get
    w._RESOLVER_CACHE.clear()
    out = w.download_photo_audio(VIDEO_URL, tmp)
    check("C3-verte  bande-son du carrousel recuperee via le resolveur",
          bool(out) and os.path.exists(out) and w.has_audio(out), str(out))

    w._RESOLVER_CACHE.clear()
    payload["data"]["music"] = ""
    check("C3-rouge  carrousel muet : aucun fichier, aucune erreur",
          w.download_photo_audio(VIDEO_URL, tmp) is None)

    w._RESOLVER_CACHE.clear()
    calls["n"] = 0
    payload["data"]["music"] = "https://example.invalid/track.mp3"
    w.resolve_photo_images({"thumbnails": []}, VIDEO_URL)
    w.resolve_photo_audio(VIDEO_URL)
    check("C3-cache  images et bande-son : un seul appel au resolveur",
          calls["n"] == 1, f"{calls['n']} appel(s)")

    shutil.rmtree(tmp, ignore_errors=True)

    failed = [x for x in results if x["verdict"] == "FAIL"]
    if as_json:
        print(json.dumps({"verdict": "PASS" if not failed else "FAIL",
                          "controles": results}, indent=2, ensure_ascii=False))
    else:
        for x in results:
            print(f"  [{x['verdict']}] {x['controle']}"
                  + (f"  ({x['detail']})" if x["detail"] else ""))
        print(f"\n{len(results) - len(failed)}/{len(results)} PASS")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
