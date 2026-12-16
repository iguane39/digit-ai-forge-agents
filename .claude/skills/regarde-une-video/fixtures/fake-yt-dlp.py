#!/usr/bin/env python3
"""Faux yt-dlp — rejoue hors ligne le comportement mesure sur un carrousel photo.

Trois cas, calques sur des sorties reelles :
  1. lien court                       -> exit 1, "Unsupported URL: <url resolue /photo/>"
  2. /video/<id> sans le drapeau      -> exit 1, "No video formats found!"
  3. /video/<id> avec le drapeau      -> exit 0, JSON dont "formats": []

Le cas 2 est la fixture ROUGE (comportement de la v1.1.1), le cas 3 la VERTE.
"""
import json
import sys

ARGS = sys.argv[1:]
URL = ARGS[-1] if ARGS else ""
ID = "7000000000000000000"

META = {
    "id": ID,
    "formats": [],
    "title": "Fixture carrousel photo",
    "uploader": "fixture",
    "channel": "Fixture",
    "track": "original sound - Fixture",
    "webpage_url": f"https://www.tiktok.com/@fixture/video/{ID}",
    "thumbnails": [{"url": "https://example.invalid/cover.jpg"}],
}

if "vm.tiktok.com" in URL or "/t/" in URL:
    print(f"ERROR: Unsupported URL: https://www.tiktok.com/@fixture/photo/{ID}",
          file=sys.stderr)
    sys.exit(1)

if f"/video/{ID}" in URL:
    if "--ignore-no-formats-error" not in ARGS:
        print(f"ERROR: [TikTok] {ID}: No video formats found!", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(META))
    sys.exit(0)

print(f"ERROR: Unsupported URL: {URL}", file=sys.stderr)
sys.exit(1)
