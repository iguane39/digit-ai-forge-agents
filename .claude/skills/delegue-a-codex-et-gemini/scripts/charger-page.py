#!/usr/bin/env python3
"""charger-page.py — charge une page HTML locale dans le navigateur de banc (Playwright, Chromium) et
rend les erreurs JavaScript qu'elle lève au chargement (TF-2916, 28/11/2026).

Appelé par agent-tiers.mjs (geste `concevoir`) avant de rendre PASS : une maquette dont les emplacements
de gabarit (`/*__MOTEUR_JS__*/`…) sont restés vides plante au chargement, et le lanceur l'avait rendue
PASS parce que le fichier existait et n'était pas vide (lot Produit-82, ledger seq 438).

Usage :
  python charger-page.py <page.html>   charge la page, rend un JSON sur la sortie standard
  python charger-page.py --disponible  dit si le banc existe (Playwright et Chromium lançables)

Sortie : {"disponible": true, "erreurs": ["pageerror: …", "console.error: …"]}
         {"disponible": false, "motif": "…"}   quand le banc n'existe pas sur le poste
Exit : 0 page chargée sans erreur JavaScript, ou banc disponible (--disponible)
       1 la page a levé au moins une erreur JavaScript (uncaught exception, console.error)
       3 banc indisponible (Playwright absent, Chromium non lançable) : prérequis absent, pas un verdict

Une erreur est un `pageerror` (exception non rattrapée) ou un `console.error`. Les échecs de chargement
d'une ressource (« Failed to load resource ») sont ignorés : le réseau est coupé pendant la mesure
(requêtes http(s) abandonnées), seul le script de la page est jugé. Aucun fichier n'est écrit.
"""
import json
import sys
from pathlib import Path


def sortir(corps, code):
    sys.stdout.write(json.dumps(corps, ensure_ascii=False) + "\n")
    sys.exit(code)


def main(argv):
    if len(argv) != 2:
        sys.stderr.write("usage : charger-page.py <page.html> | --disponible\n")
        sys.exit(2)
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sortir({"disponible": False, "motif": "playwright non installé (pip install playwright && playwright install chromium)"}, 3)

    seulement_dispo = argv[1] == "--disponible"
    page_html = None
    if not seulement_dispo:
        page_html = Path(argv[1])
        if not page_html.is_file():
            sys.stderr.write(f"fichier introuvable : {page_html}\n")
            sys.exit(2)

    erreurs = []
    with sync_playwright() as p:
        try:
            navigateur = p.chromium.launch()
        except Exception as e:  # Chromium absent ou non lançable : prérequis absent
            sortir({"disponible": False, "motif": f"chromium non lançable ({str(e).splitlines()[0][:160]})"}, 3)
        try:
            if seulement_dispo:
                sortir({"disponible": True, "erreurs": []}, 0)
            page = navigateur.new_page()
            page.on("pageerror", lambda e: erreurs.append(f"pageerror: {e}"))
            page.on("console", lambda m: erreurs.append(f"console.error: {m.text}")
                    if m.type == "error" and not m.text.startswith("Failed to load resource") else None)
            page.route("**/*", lambda r: r.abort() if r.request.url.startswith(("http://", "https://")) else r.continue_())
            page.goto(page_html.resolve().as_uri(), wait_until="load", timeout=20000)
            page.wait_for_timeout(500)
        finally:
            navigateur.close()
    sortir({"disponible": True, "erreurs": erreurs}, 1 if erreurs else 0)


if __name__ == "__main__":
    main(sys.argv)
