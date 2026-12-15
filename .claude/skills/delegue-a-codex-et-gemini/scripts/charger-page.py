#!/usr/bin/env python3
"""charger-page.py — charge une page HTML locale dans le navigateur de banc (Playwright, Chromium) et
rend les erreurs JavaScript qu'elle lève au chargement (TF-2916, 28/11/2026).

Appelé par agent-tiers.mjs (geste `concevoir`) avant de rendre PASS : une maquette dont les emplacements
de gabarit (`/*__MOTEUR_JS__*/`…) sont restés vides plante au chargement, et le lanceur l'avait rendue
PASS parce que le fichier existait et n'était pas vide (lot Produit-82, ledger seq 438).

Usage :
  python charger-page.py <page.html>   charge la page, rend un JSON sur la sortie standard
  python charger-page.py --disponible  dit si le banc existe (Playwright et Chromium lançables)

Sortie : {"disponible": true, "erreurs": ["pageerror: …", "console.error: …", "chargement : …"], "isolation": {…}}
         {"disponible": false, "motif": "…"}   quand le banc n'existe pas sur le poste
Exit : 0 page chargée sans erreur JavaScript, ou banc disponible (--disponible)
       1 la page a levé au moins une erreur JavaScript (uncaught exception, console.error), ou n'a pas pu se
         charger (délai de 20 s dépassé, page qui boucle, toute exception de chargement : T5)
       3 banc indisponible (Playwright absent, Chromium non lançable) : prérequis absent, pas un verdict

Une erreur est un `pageerror` (exception non rattrapée), un `console.error` ou un échec de chargement de la
page elle-même (« chargement : … »). Les échecs de chargement d'une ressource (« Failed to load resource »)
sont ignorés : le réseau est coupé pendant la mesure, seul le script de la page est jugé. Aucun fichier n'est écrit.

Isolation (T25) : la page est produite par un modèle tiers, donc elle s'exécute dans un contexte NEUF du
navigateur (aucun cookie, aucun stockage, aucune permission, aucun service worker, aucun téléchargement), HORS LIGNE (V34 : `offline=True`,
la page se sait hors ligne ; le chargement du fichier local n'en dépend pas), et
TOUTE requête qui n'est pas un `file://` du dossier du livrable est coupée : le réseau (http, https, ws, ftp…)
comme les fichiers locaux hors de ce dossier. Seuls `data:`, `blob:` et `about:` passent : ils ne sortent pas
du navigateur. La sortie le dit : `isolation` {contexte_neuf, requetes_externes_coupees, fichiers_limites_a,
requetes_bloquees, exemples}. Non jugé : une page qui s'exécute reste du code tiers dans le Chromium du poste ;
l'isolation de ce banc n'est pas celle d'une machine virtuelle.
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname


def sortir(corps, code):
    sys.stdout.write(json.dumps(corps, ensure_ascii=False) + "\n")
    sys.exit(code)


def dans_le_dossier(url, racine):
    """Vrai seulement pour un `file://` local dont le chemin résolu est sous `racine`."""
    analyse = urlparse(url)
    if analyse.scheme != "file" or analyse.netloc not in ("", "localhost"):
        return False
    try:
        Path(url2pathname(analyse.path)).resolve().relative_to(racine)
        return True
    except (ValueError, OSError):
        return False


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
    bloquees = []
    racine = None if seulement_dispo else page_html.resolve().parent
    with sync_playwright() as p:
        try:
            navigateur = p.chromium.launch()
        except Exception as e:  # Chromium absent ou non lançable : prérequis absent
            sortir({"disponible": False, "motif": f"chromium non lançable ({str(e).splitlines()[0][:160]})"}, 3)
        try:
            if seulement_dispo:
                sortir({"disponible": True, "erreurs": []}, 0)
            # T25 : contexte neuf, sans permission, sans service worker, sans téléchargement ; toute requête hors du dossier du livrable est coupée.
            # V34 (revue 20261215b) : le contexte est aussi hors ligne (`offline=True`), en plus du filtre des requêtes : le réseau est coupé du
            # navigateur lui-même, la page se sait hors ligne (`navigator.onLine` faux), et le chargement du fichier local n'en dépend pas.
            contexte = navigateur.new_context(accept_downloads=False, service_workers="block", permissions=[], offline=True)

            def filtrer(route):
                url = route.request.url
                if url.startswith(("data:", "blob:", "about:")) or dans_le_dossier(url, racine):
                    route.continue_()
                else:
                    bloquees.append(url)
                    route.abort()

            contexte.route("**/*", filtrer)
            page = contexte.new_page()
            page.on("pageerror", lambda e: erreurs.append(f"pageerror: {e}"))
            page.on("console", lambda m: erreurs.append(f"console.error: {m.text}")
                    if m.type == "error" and not m.text.startswith("Failed to load resource") else None)
            # T5 : une page qui boucle, qui dépasse 20 s ou qui fait échouer la navigation ne fait plus sortir Python sans JSON.
            try:
                page.goto(page_html.resolve().as_uri(), wait_until="load", timeout=20000)
                page.wait_for_timeout(500)
            except Exception as e:
                erreurs.append(f"chargement : {type(e).__name__} : {(str(e).splitlines() or [''])[0][:200]}")
        except Exception as e:  # tout autre plantage du banc se rend comme une erreur de chargement, jamais comme une sortie vide
            erreurs.append(f"chargement : le banc a levé {type(e).__name__} : {(str(e).splitlines() or [''])[0][:200]}")
        finally:
            try:
                navigateur.close()
            except Exception:
                pass
    uniques = list(dict.fromkeys(bloquees))
    isolation = {
        "contexte_neuf": True,
        "requetes_externes_coupees": True,
        "fichiers_limites_a": str(racine),
        "requetes_bloquees": len(bloquees),
        "exemples": [u[:120] for u in uniques[:5]],
    }
    sortir({"disponible": True, "erreurs": erreurs, "isolation": isolation}, 1 if erreurs else 0)


if __name__ == "__main__":
    main(sys.argv)
