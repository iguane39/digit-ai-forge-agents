#!/usr/bin/env python
"""saisie_recherche_tableau — joue, dans Chromium (Playwright), la saisie d'une recherche de tableau.

Appelé par oracle-filtres-tableau.mjs (règle G14, TF-3014). Il ne juge pas : il MESURE, et rend
du JSON ; l'oracle en tire ses constats.

Le fait (Produit-82, 02/12/2026). Une recherche qui surligne sans masquer se disait « filtre, tri et
recherche » (L4) : sur une table de 45 lignes, la saisie d'un nom laissait 45 lignes sur 45. Aucun
oracle ne saisissait une valeur puis ne comptait les lignes vues.

Ce qu'il joue, pour chaque couple (champ de recherche, table de 8 lignes de données ou plus que ce
champ désigne) :
  1. compte les lignes vues (rendues, ni `hidden` ni `display:none`) ;
  2. prend dans une ligne vue une valeur qui n'est pas dans toutes les autres et la TAPE (`fill`,
     de vrais événements de saisie) ;
  3. recompte ; puis EFFACE la saisie et recompte.

Quelles recherches il reconnaît, et rien d'autre (le reste se dit au `notes`) :
  · une recherche branchée par DigitAIFindInPage.init (une sonde posée avant la page capture
    l'appel : champ et conteneur) ;
  · un champ qui porte `data-ts-for` (DigitAITableSearch, table-search.js ; la liste des identifiants
    des tables qu'il commande, séparés par une espace) ;
  · un champ de saisie hors tableau dont `aria-controls` désigne une table ou un conteneur de table.

Usage : python saisie_recherche_tableau.py <page.html | url http(s)> [--seuil 8]
Sortie : un objet JSON sur stdout. `{"indisponible": "<motif>"}` quand le navigateur ne se lance pas
ou que la page ne se charge pas : l'oracle n'en fait jamais un PASS. Exit 0 dans les deux cas.
"""
import json
import sys
from pathlib import Path

for _flux in (sys.stdout, sys.stderr):
    try:
        _flux.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001 — confort Windows, jamais bloquant
        pass

SEUIL_DEFAUT = 8
ATTENTE_MS = 400

# La sonde est posée AVANT les scripts de la page : elle capture les appels à
# DigitAIFindInPage.init(champ, conteneur) sans toucher au composant.
SONDE = """
(function () {
  window.__oracleRecherches = [];
  var vrai;
  Object.defineProperty(window, 'DigitAIFindInPage', {
    configurable: true,
    get: function () { return vrai; },
    set: function (v) {
      vrai = v;
      if (v && typeof v.init === 'function' && !v.__oracleSurveille) {
        var init0 = v.init;
        v.init = function (champ, conteneur) {
          window.__oracleRecherches.push({ champ: champ, portee: conteneur, composant: 'find-in-page' });
          return init0.apply(this, arguments);
        };
        v.__oracleSurveille = true;
      }
    }
  });
})();
"""

# Ce que la page expose : les couples (champ, table) à jouer, et ce qui n'est pas jugé.
DECOUVRIR = """
(seuil) => {
  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const lignesDe = (t) => {
    const tb = t.tBodies && t.tBodies[0];
    return tb ? [...tb.rows].filter(tr => !tr.hasAttribute('data-detail') && !tr.hasAttribute('data-tf-empty')) : [];
  };
  const recherches = [];
  const ajouter = (champ, portee, composant) => {
    if (!champ || !portee) return;
    if (recherches.some(r => r.champ === champ && r.portee === portee)) return;
    recherches.push({ champ, portee, composant });
  };
  (window.__oracleRecherches || []).forEach(r => ajouter(r.champ, r.portee, r.composant));
  document.querySelectorAll('input[data-ts-for]').forEach(i =>
    i.getAttribute('data-ts-for').split(/\\s+/).filter(Boolean).forEach(id => ajouter(i, document.getElementById(id), 'table-search')));
  document.querySelectorAll('input[aria-controls]').forEach(i => {
    if (i.hasAttribute('data-ts-for') || i.closest('table, .tf-panel')) return;
    if (!/^(search|text)$/i.test(i.type || 'text')) return;
    const c = document.getElementById(i.getAttribute('aria-controls'));
    if (c && (c.tagName === 'TABLE' || c.querySelector('table'))) ajouter(i, c, 'declaree par aria-controls');
  });
  const notes = [];
  const tables = [];
  const paires = [];
  const champs = [];   // un champ peut servir plusieurs recherches (find-in-page ET une table) : une seule marque par champ
  recherches.forEach((r) => {
    let k = champs.indexOf(r.champ);
    if (k < 0) { k = champs.length; champs.push(r.champ); r.champ.setAttribute('data-oracle-k', String(k)); }
    const portees = r.portee.tagName === 'TABLE' ? [r.portee] : [...r.portee.querySelectorAll('table')];
    const nomChamp = r.champ.id ? '#' + r.champ.id : (r.champ.getAttribute('name') || r.champ.getAttribute('aria-label') || 'champ ' + k);
    if (!portees.length) notes.push(`champ « ${nomChamp} » (${r.composant}) : aucune table dans la portée de sa recherche, rien à jouer.`);
    if (!visible(r.champ) || r.champ.disabled || r.champ.readOnly) {
      notes.push(`champ « ${nomChamp} » (${r.composant}) : non visible, désactivé ou en lecture seule — saisie non jouée.`);
      return;
    }
    portees.forEach(t => {
      let idx = tables.findIndex(x => x.el === t);
      if (idx < 0) {
        idx = tables.length;
        t.setAttribute('data-oracle-t', String(idx));
        tables.push({ el: t, nom: t.id ? '#' + t.id : 'n°' + (idx + 1), total: lignesDe(t).length });
      }
      paires.push({ k, t: idx, composant: r.composant, champ: nomChamp });
    });
  });
  const jugees = [];
  tables.forEach((x, idx) => {
    const t = x.el;
    let motif = null;
    if (t.getAttribute('data-filterable') === 'off') motif = 'exemptée (data-filterable="off")';
    else if (x.total < seuil) motif = `${x.total} ligne(s) de données, sous le seuil de ${seuil} (celui de L4)`;
    else if (!visible(t)) motif = 'table non visible à l\\'ouverture de la page (onglet, panneau replié)';
    if (motif) notes.push(`table ${x.nom} : ${motif} — saisie non jouée.`);
    else jugees.push(idx);
  });
  return {
    recherches: recherches.length,
    tables: tables.map((x, idx) => ({ t: idx, nom: x.nom, total: x.total, jugee: jugees.includes(idx) })),
    paires: paires.filter(p => jugees.includes(p.t)),
    notes,
  };
}
"""

# Les lignes vues d'une table : rendues (une boîte), jamais l'état vide ni un dépliant.
VUES = """
(i) => {
  const t = document.querySelector('[data-oracle-t="' + i + '"]');
  const tb = t.tBodies && t.tBodies[0];
  const l = tb ? [...tb.rows].filter(tr => !tr.hasAttribute('data-detail') && !tr.hasAttribute('data-tf-empty')) : [];
  return { total: l.length, vues: l.filter(tr => tr.getClientRects().length > 0 && getComputedStyle(tr).visibility !== 'hidden').length };
}
"""

# Une valeur prise dans une ligne VUE, qui n'est pas dans toutes les autres : la plus rare, la première à égalité.
CHOISIR = """
(i) => {
  const COMMANDES = /^(BUTTON|SELECT|OPTION|LABEL|SCRIPT|STYLE)$/i;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/\\s+/g, ' ').trim();
  const texte = (el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const m = []; let n;
    while ((n = w.nextNode())) {
      let ecarte = false;
      for (let a = n.parentNode; a && a !== el; a = a.parentNode) { if (a.nodeType === 1 && COMMANDES.test(a.nodeName)) { ecarte = true; break; } }
      if (!ecarte) m.push(n.nodeValue);
    }
    return m.join(' ').replace(/\\s+/g, ' ').trim();
  };
  const t = document.querySelector('[data-oracle-t="' + i + '"]');
  const tb = t.tBodies[0];
  const vues = [...tb.rows].filter(tr => !tr.hasAttribute('data-detail') && !tr.hasAttribute('data-tf-empty')
    && tr.getClientRects().length > 0 && getComputedStyle(tr).visibility !== 'hidden');
  const textes = vues.map(tr => norm(texte(tr)));
  const vus = new Set();
  let meilleur = null;
  vues.slice(0, 80).forEach(tr => {
    [...tr.cells].forEach(c => {
      const v = texte(c);
      if (v.length < 3 || v.length > 40 || !/[a-z0-9\\u00c0-\\u024f]/i.test(v) || vus.has(v)) return;
      vus.add(v);
      const n = textes.filter(x => x.indexOf(norm(v)) !== -1).length;
      if (n >= 1 && n < vues.length && (!meilleur || n < meilleur.n)) meilleur = { valeur: v, n };
    });
  });
  return meilleur;
}
"""


def emettre(objet):
    sys.stdout.write(json.dumps(objet, ensure_ascii=False))
    sys.exit(0)


def main():
    args = sys.argv[1:]
    seuil = SEUIL_DEFAUT
    if "--seuil" in args:
        i = args.index("--seuil")
        seuil = int(args[i + 1])
        del args[i:i + 2]
    if not args:
        emettre({"indisponible": "aucune page donnée"})
    cible = args[0]
    if not cible.lower().startswith(("http://", "https://")):
        chemin = Path(cible)
        if not chemin.is_file():
            emettre({"indisponible": f"page introuvable : {cible}"})
        cible = chemin.resolve().as_uri()

    try:
        from playwright.sync_api import sync_playwright
    except Exception:  # noqa: BLE001
        emettre({"indisponible": "Playwright n'est pas installé pour cet interpréteur Python"})

    try:
        with sync_playwright() as pw:
            nav = pw.chromium.launch()
            try:
                ctx = nav.new_context(viewport={"width": 1280, "height": 900})
                ctx.add_init_script(SONDE)
                page = ctx.new_page()
                page.goto(cible, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                trouve = page.evaluate(DECOUVRIR, seuil)
                mesures = []
                for p in trouve["paires"]:
                    champ = page.locator(f'[data-oracle-k="{p["k"]}"]')
                    avant = page.evaluate(VUES, p["t"])
                    choix = page.evaluate(CHOISIR, p["t"])
                    if not choix:
                        trouve["notes"].append(
                            f"table {trouve['tables'][p['t']]['nom']} · champ « {p['champ']} » : aucune valeur "
                            "d'une ligne vue qui ne soit pas dans toutes les autres — saisie non jouée.")
                        continue
                    champ.fill(choix["valeur"])
                    page.wait_for_timeout(ATTENTE_MS)
                    apres = page.evaluate(VUES, p["t"])
                    champ.fill("")
                    page.wait_for_timeout(ATTENTE_MS)
                    retour = page.evaluate(VUES, p["t"])
                    mesures.append({**p, "table": trouve["tables"][p["t"]]["nom"], "total": avant["total"],
                                    "valeur": choix["valeur"], "lignes_de_la_valeur": choix["n"],
                                    "avant": avant["vues"], "apres": apres["vues"], "retour": retour["vues"]})
                emettre({"recherches": trouve["recherches"], "tables": trouve["tables"],
                         "mesures": mesures, "notes": trouve["notes"]})
            finally:
                nav.close()
    except SystemExit:
        raise
    except Exception as erreur:  # noqa: BLE001 — un navigateur qui ne se lance pas ne rend jamais un PASS
        emettre({"indisponible": f"{type(erreur).__name__} : {str(erreur).splitlines()[0][:200] if str(erreur) else ''}"})


if __name__ == "__main__":
    main()
