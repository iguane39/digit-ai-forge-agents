#!/usr/bin/env python3
"""banc-coches.py — joue la page de la revue dans Chromium (Playwright) et rend ce qu'il a vu, en JSON.

Appelé par oracle-intentions.mjs ; il ne juge rien lui-même, il relève. Usage :
    python banc-coches.py <page.html>
Sortie : {"navigateur": bool, "motif": str|null, "pas": [...], "ecarts": [...]} sur la sortie standard.
Un écart est une phrase qui dit l'attendu et le vu ; aucun écart veut dire que la page a tenu.

Ce qu'il joue (section D du skill) :
  1. la séquence des coches : cocher le défaut A puis le défaut B qui listent le même sujet S, décocher S à la
     main, décocher A, recocher A ; S doit être coché, coché, décoché, décoché, coché, et le prompt le porter ou non ;
  2. le même état de S dans tous les tableaux qui le portent (2 au moins) ;
  3. chaque paire Tous et Aucun, sur une page neuve, et sur chaque tableau qui porte une recherche, filtre actif ;
  4. le compte de défauts d'un sujet qui ne descend jamais sous 0 (Aucun sur une page neuve, puis A coché) ;
  5. la sélection vide (panneau qui le dit, « Copier » désactivé) ;
  6. la copie depuis le fichier ouvert sur le disque, comparée au prompt affiché.

Un élément rangé dans un onglet masqué (un panneau role=tabpanel) se révèle d'abord par un clic sur l'onglet qui
le contrôle, comme le ferait le lecteur. Les états se lisent toujours sur TOUTES les cases du document, panneaux
masqués compris : la propagation vers une case masquée est jugée à chaque pas, et chaque pas de la séquence dit
combien des cases du sujet étaient masquées à cet instant.
"""
import json
import pathlib
import sys

ETAT_JS = """(s) => Array.from(document.querySelectorAll('input.coche-sujet')).filter(c => c.getAttribute('data-sujet') === s).map(c => c.checked)"""
MASQUEES_JS = """(s) => Array.from(document.querySelectorAll('input.coche-sujet')).filter(c => c.getAttribute('data-sujet') === s && c.getClientRects().length === 0).length"""
REVELER_JS = """(sel) => {
  const el = document.querySelector(sel);
  if (!el) { return 'absent'; }
  const vu = (e) => e.getClientRects().length > 0;
  if (vu(el)) { return 'visible'; }
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.getAttribute('role') !== 'tabpanel' || !p.id) { continue; }
    const t = document.querySelector('[role="tab"][aria-controls="' + CSS.escape(p.id) + '"]');
    if (t) { t.click(); return vu(el) ? 'onglet ouvert' : 'onglet ouvert, element toujours masque'; }
  }
  return 'masque, aucun onglet ne le revele';
}"""


def sortir(o):
    sys.stdout.write(json.dumps(o, ensure_ascii=False))
    sys.exit(0)


def main():
    if len(sys.argv) < 2:
        sortir({"navigateur": False, "motif": "usage : banc-coches.py <page.html>", "pas": [], "ecarts": []})
    page_html = pathlib.Path(sys.argv[1]).resolve()
    try:
        from playwright.sync_api import sync_playwright
    except Exception as e:  # noqa: BLE001
        sortir({"navigateur": False, "motif": f"Playwright absent ({e})", "pas": [], "ecarts": []})
    pas, ecarts = [], []
    url = page_html.as_uri()
    if "--prompt-de" in sys.argv:
        # Mode de la recette : coche un sujet et rend le prompt que la page compose, sans rien juger.
        sujet = sys.argv[sys.argv.index("--prompt-de") + 1]
        try:
            with sync_playwright() as p:
                navigateur = p.chromium.launch()
                page = navigateur.new_page()
                page.goto(url)
                page.evaluate(REVELER_JS, f"input.coche-sujet[data-sujet='{sujet}']")
                page.locator(f"input.coche-sujet[data-sujet='{sujet}']").first.click()
                texte = page.eval_on_selector("#prompt-texte", "e => e.value")
                navigateur.close()
        except Exception as e:  # noqa: BLE001
            sortir({"navigateur": False, "motif": f"navigateur de banc en échec ({str(e)[:200]})", "pas": [], "ecarts": []})
        sortir({"navigateur": True, "motif": None, "prompt": texte, "pas": [], "ecarts": []})
    try:
        with sync_playwright() as p:
            navigateur = p.chromium.launch()
            contexte = navigateur.new_context()
            try:
                contexte.grant_permissions(["clipboard-read", "clipboard-write"])
            except Exception as e:  # noqa: BLE001
                pas.append({"pas": "permissions du presse-papier", "vu": f"refusées ({e})"})
            page = contexte.new_page()
            erreurs = []
            page.on("pageerror", lambda e: erreurs.append(str(e)))

            def neuve():
                page.goto(url)
                page.wait_for_load_state("load")

            neuve()
            if erreurs:
                ecarts.append(f"la page lève une erreur au chargement : {erreurs[0][:200]}")
            donnees = json.loads(page.eval_on_selector("#donnees-revue", "e => e.textContent"))
            liens = donnees.get("liens", {})
            present_d = set(page.eval_on_selector_all("input.coche-defaut", "l => l.map(c => c.getAttribute('data-defaut'))"))
            # Le sujet S listé par 2 défauts présents dans la page, et le plus souvent répété.
            par_sujet = {}
            for d, ss in liens.items():
                if d in present_d:
                    for s in ss:
                        par_sujet.setdefault(s, []).append(d)
            candidats = sorted([(s, ds) for s, ds in par_sujet.items() if len(ds) >= 2], key=lambda x: x[0])

            def etat(s):
                return page.evaluate(ETAT_JS, s)

            def prompt():
                return page.eval_on_selector("#prompt-texte", "e => e.value")

            def reveler(sel):
                return page.evaluate(REVELER_JS, sel)

            def cliquer(sel):
                reveler(sel)
                page.locator(sel).first.click()

            if not candidats:
                ecarts.append("aucun sujet n'est listé par 2 défauts présents dans la page : la séquence des coches ne peut pas se jouer")
            else:
                s, ds = candidats[0]
                a, b = ds[0], ds[1]
                attendu = [True, True, False, False, True]
                gestes = [
                    (f"cocher le défaut {a}", f"input.coche-defaut[data-defaut='{a}']"),
                    (f"cocher le défaut {b}", f"input.coche-defaut[data-defaut='{b}']"),
                    (f"décocher le sujet {s} à la main", f"input.coche-sujet[data-sujet='{s}']"),
                    (f"décocher le défaut {a}", f"input.coche-defaut[data-defaut='{a}']"),
                    (f"recocher le défaut {a}", f"input.coche-defaut[data-defaut='{a}']"),
                ]
                for (libelle, sel), voulu in zip(gestes, attendu):
                    cliquer(sel)
                    vus = etat(s)
                    porte = f'"id":"{s}"' in prompt()
                    pas.append({"pas": libelle, "sujet": s, "etats": vus, "cases_masquees": page.evaluate(MASQUEES_JS, s), "prompt_porte": porte})
                    if len(vus) < 2:
                        ecarts.append(f"le sujet {s} n'apparaît que dans {len(vus)} tableau(x) : 2 attendus")
                    if len(set(vus)) != 1:
                        ecarts.append(f"après « {libelle} », les cases du sujet {s} divergent : {vus}")
                    elif vus[0] != voulu:
                        ecarts.append(f"après « {libelle} », le sujet {s} est {'coché' if vus[0] else 'décoché'}, attendu {'coché' if voulu else 'décoché'}")
                    if porte != voulu:
                        ecarts.append(f"après « {libelle} », le prompt {'porte' if porte else 'ne porte pas'} {s}, attendu l'inverse")
                # Le compte ne descend jamais sous 0 : Aucun sur une page neuve, puis A coché.
                neuve()
                page.locator("button[data-action='aucun'][data-cible='defauts'][data-table='']").first.click()
                cliquer(f"input.coche-defaut[data-defaut='{a}']")
                vus = etat(s)
                pas.append({"pas": f"Aucun (défauts, page) sur une page neuve, puis cocher {a}", "sujet": s, "etats": vus})
                if not all(vus):
                    ecarts.append(f"après Aucun sur une page neuve puis {a} coché, le sujet {s} reste décoché : son compte est descendu sous 0")

            # Un défaut lié à 2 sujets les coche tous les 2.
            neuve()
            double = next((d for d, ss in sorted(liens.items()) if d in present_d and len(ss) >= 2), None)
            if double:
                cliquer(f"input.coche-defaut[data-defaut='{double}']")
                vus = {s: etat(s) for s in liens[double]}
                pas.append({"pas": f"cocher le défaut {double}, lié à {len(liens[double])} sujets", "etats": vus})
                for s, v in vus.items():
                    if not v or not all(v):
                        ecarts.append(f"cocher {double} laisse son sujet {s} décoché")

            # Les paires Tous et Aucun, chacune sur une page neuve.
            paires = page.eval_on_selector_all("button[data-action='tous']", "l => l.map(b => [b.getAttribute('data-cible'), b.getAttribute('data-table')])")
            recherches = set(page.eval_on_selector_all("input[data-table-search]", "l => l.map(i => i.getAttribute('data-table-search'))"))

            def cases(table, cible):
                portee = f"#{table} " if table else ""
                classe = "coche-defaut" if cible == "defauts" else "coche-sujet"
                attr = "data-defaut" if cible == "defauts" else "data-sujet"
                return page.eval_on_selector_all(f"{portee}input.{classe}", f"l => l.map(c => [c.getAttribute('{attr}'), c.checked, !!c.closest('tr') && c.closest('tr').hidden])")

            def tous_les_sujets():
                return page.eval_on_selector_all("input.coche-sujet", "l => l.map(c => [c.getAttribute('data-sujet'), c.checked])")

            def jouer_paire(cible, table, filtre):
                neuve()
                masquees = 0
                if filtre:
                    texte = page.eval_on_selector(f"#{table} tbody tr td:nth-child(3)", "e => (e.textContent || '').trim().split(/\\s+/).slice(0, 2).join(' ')")
                    reveler(f"input[data-table-search='{table}']")
                    page.fill(f"input[data-table-search='{table}']", texte)
                    page.wait_for_timeout(250)
                    masquees = sum(1 for _, _, cachee in cases(table, cible) if cachee)
                    if masquees == 0:
                        pas.append({"pas": f"filtre « {texte} » sur {table}", "vu": "aucune ligne masquée"})
                cliquer(f"button[data-action='tous'][data-cible='{cible}'][data-table='{table}']")
                lignes = cases(table, cible)
                non = [i for i, coche, _ in lignes if not coche]
                libelle = f"Tous ({cible}, {table or 'page'}{', filtre actif, ' + str(masquees) + ' ligne(s) masquée(s)' if filtre else ''})"
                pas.append({"pas": libelle, "lignes": len(lignes), "non_cochees": len(non)})
                if non:
                    ecarts.append(f"{libelle} : {len(non)} ligne(s) restent décochées ({', '.join(sorted(set(non))[:5])})")
                if cible == "defauts":
                    cochees = {i for i, c, _ in lignes if c}
                    voulus = {s for d in cochees for s in liens.get(d, [])}
                    faux = sorted({s for s, c in tous_les_sujets() if s in voulus and not c})
                    if faux:
                        ecarts.append(f"{libelle} : les sujets {', '.join(faux[:5])} des défauts cochés restent décochés")
                cliquer(f"button[data-action='aucun'][data-cible='{cible}'][data-table='{table}']")
                lignes = cases(table, cible)
                oui = [i for i, coche, _ in lignes if coche]
                libelle = libelle.replace("Tous", "Aucun", 1)
                pas.append({"pas": libelle, "lignes": len(lignes), "cochees": len(oui)})
                if oui:
                    ecarts.append(f"{libelle} : {len(oui)} ligne(s) restent cochées ({', '.join(sorted(set(oui))[:5])})")
                if cible == "defauts":
                    restes = sorted({s for s, c in tous_les_sujets() if c})
                    if restes:
                        ecarts.append(f"{libelle} : les sujets {', '.join(restes[:5])} restent cochés après le retrait de tous les défauts")

            if not paires:
                ecarts.append("aucune commande Tous et Aucun dans la page")
            for cible, table in paires:
                jouer_paire(cible, table, False)
                if table and table in recherches:
                    jouer_paire(cible, table, True)

            # Sélection vide.
            neuve()
            vide_visible = page.is_visible("#prompt-vide")
            desactive = page.is_disabled("#prompt-copier")
            pas.append({"pas": "sélection vide", "panneau_dit_vide": vide_visible, "copier_desactive": desactive})
            if not vide_visible:
                ecarts.append("sélection vide : le panneau du prompt ne le dit pas")
            if not desactive:
                ecarts.append("sélection vide : « Copier » reste actif")

            # Copie depuis le fichier ouvert sur le disque.
            premier = page.eval_on_selector("input.coche-sujet", "c => c.getAttribute('data-sujet')")
            cliquer(f"input.coche-sujet[data-sujet='{premier}']")
            affiche = prompt()
            page.click("#prompt-copier")
            page.wait_for_timeout(400)
            annonce = page.eval_on_selector("#prompt-etat", "e => e.textContent")
            try:
                colle = page.evaluate("() => navigator.clipboard.readText()")
            except Exception as e:  # noqa: BLE001
                colle = None
                pas.append({"pas": "lecture du presse-papier", "vu": f"impossible ({str(e)[:120]})"})
            # Le presse-papier de Windows rend les fins de ligne en CRLF : la comparaison se fait fins de ligne repliées.
            if colle is not None:
                colle = colle.replace(chr(13) + chr(10), chr(10))
            pas.append({"pas": "copier", "annonce": annonce, "egal_au_prompt": colle == affiche if colle is not None else None, "caracteres": len(affiche)})
            if colle is None:
                ecarts.append("copie : le presse-papier n'a pas pu être relu dans le navigateur de banc")
            elif colle != affiche:
                ecarts.append("copie : le texte du presse-papier diffère du prompt affiché")
            if not annonce or "Copié" not in annonce:
                ecarts.append(f"copie : la zone aria-live n'annonce pas « Copié » (vu : « {annonce} »)")
            navigateur.close()
    except Exception as e:  # noqa: BLE001
        sortir({"navigateur": False, "motif": f"navigateur de banc indisponible ou en échec ({str(e)[:200]})", "pas": pas, "ecarts": ecarts})
    sortir({"navigateur": True, "motif": None, "pas": pas, "ecarts": ecarts})


if __name__ == "__main__":
    main()
