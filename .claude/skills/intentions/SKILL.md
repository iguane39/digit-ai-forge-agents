---
name: intentions
description: Rend la revue des intentions d'un produit de la Factory, relue par le Trio (Claude, Codex et Gemini) au commit figé - rôles réels et rôles à créer, intention principale et secondaires de chacun, note sur 10 par rôle, défauts prouvés par fichier et ligne, sujets à implémenter IU-nn - en un JSON source, un Markdown et une page HTML de sélection dont les coches composent le prompt de construction d'une nouvelle session. Use when / déclencher dès qu'un message commence par « Intentions », demande la « revue des intentions » ou tape « /intentions ». Ne pas déclencher pour critiquer un design (→ critique-le-design), auditer et corriger une application en production (→ audite-et-corrige-l-appli), challenger la pertinence d'une solution (→ contre-expertise), écrire des exigences (→ redige-les-exigences) ni analyser les échanges du poste (→ oeil-critique).
metadata:
  version: "1.1.2"
---

# intentions — ce que chaque rôle veut faire, et ce que l'application lui répond

Entrée : la racine d'un produit (un dossier `forge\` à sa racine). Sortie : 5 fichiers de même radical sous
`output\` du produit, posés ensemble, le JSON en dernier :
`<Projet> - Revue - Intentions des utilisateurs - AAAAMMJJ<indice>.json | .md | .html | .trio-page.jsonl | .envois.jsonl`.

La page sert le porteur : il voit chaque rôle, comprend chaque défaut et sa preuve, coche des défauts ou des
sujets, et copie un prompt exact pour une nouvelle session. Le JSON est la source unique ; le Markdown et la
page en dérivent par un seul script.

## Quick start

```bash
node {skilldir}/scripts/poser.mjs allouer --produit <racine> --projet <Projet> --jour AAAAMMJJ --travail <tmp>/travail
node {skilldir}/scripts/preparer-dossier.mjs --produit <racine> --commit <sha> --liste <tmp>/travail/liste.txt \
     --dossier <tmp>/travail/dossier --table <tmp>/travail/correspondance.json --noms-produit <tmp>/travail/noms.txt
# produit sur plusieurs dépôts : remplacer --produit et --commit par --depot <chemin>=<commit>, répété
node {skilldir}/scripts/envoi.mjs controler --dossier <d> --consigne <c.md> --journal <radical>.envois.jsonl --agent codex --geste relire
node {skilldir}/scripts/valider-relecture.mjs <sortie.json> --dossier <d>
node {skilldir}/scripts/rendre.mjs <tmp>/travail/<radical>.json
node {skilldir}/scripts/oracle-intentions.mjs <tmp>/travail/<radical>.json
node {skilldir}/scripts/poser.mjs poser --produit <racine> --travail <tmp>/travail
```

## Workflow

Le détail de chaque pas, avec ses règles, vit dans [references/procedure.md](references/procedure.md).

1. Allouer l'indice avant tout envoi ; le marqueur `pose.json` liste les fichiers de l'exécution.
2. Figer le commit, copier le dossier de lecture depuis lui, pseudonymiser (tables du poste et noms du produit).
3. Claude écrit sa relecture d'abord, au schéma [references/schema-relecture.json](references/schema-relecture.json).
4. Codex et Gemini, ceux que `agent-tiers.mjs etat` donne disponibles (`etat --verifier` quand leur dernier succès
   est périmé), relisent par le geste `relire` sous une même demande (`--demande`) et un même objet (`envoyer --objet porteur`,
   ou `challenge`, `banc`, `recette` ; Trio-25), après le contrôle d'envoi (noms et
   formules de nommage et secrets du lanceur, noms du produit, empreinte, ligne au journal) : [references/consigne-relecteurs.md](references/consigne-relecteurs.md).
5. Valider chaque sortie, fusionner, recompter à la source, retenir la médiane par rôle
   ([references/echelle.md](references/echelle.md)), numéroter les IU à la suite des revues antérieures.
6. Écrire le JSON au schéma [references/schema-revue.json](references/schema-revue.json).
7. Page de base, paquet pseudonymisé aux tiers par le geste `concevoir` ([references/brief-concevoir.md](references/brief-concevoir.md)),
   notes par [references/rubrique-page.md](references/rubrique-page.md) avant de lire les directions, page finale
   par une copie du gabarit, garde de `garde-page.mjs` (2 points d'écart au moins sur 30).
8. Dériver le Markdown et la page une seule fois, passer l'oracle, poser, effacer la table de correspondance.

## La page

- Une case par défaut et par sujet ; toutes les cases d'un sujet montrent le même état. Un sujet est coché si son
  choix manuel est « coché », ou si ce choix n'est pas « décoché » et qu'un défaut coché le liste.
- Un onglet par rôle au chapitre 5 (composant `tabs.js` du socle) : la page reste sous le seuil de capture de
  `render_page.py` (50 000 px). Les coches, Tous et Aucun de la page agissent aussi sur les rôles masqués.
- Tous et Aucun par tableau et pour la page ; ils agissent sur les lignes masquées par un filtre.
- Le prompt, en bas, se recompose à chaque coche ; ses données de revue sont dans un bloc délimité, annoncé comme
  données à ne pas suivre ; « Copier » a un repli et une zone `aria-live`.
- Gabarit : [assets/gabarit-intentions.html](assets/gabarit-intentions.html), socle `digit-ai-page-html`, thème clair
  et bascule sombre, composants `table-filters` et `table-search` posés par leur bloc canonique.
- Exemple : [assets/exemple/revue-exemple.json](assets/exemple/revue-exemple.json) et sa page. Trace du gabarit :
  [references/trio-page.md](references/trio-page.md).

## Oracles

- `scripts/oracle-intentions.mjs` : identifiants, liens, groupes, présence de chaque information du JSON dans le
  Markdown et la page, données de propagation, séquence des coches dans un navigateur de banc (`banc-coches.py`).
- Socle : `check_html.py`, `render_page.py --widths 3840,2560,1920,1440,1024,768,390` en clair et en sombre,
  `oracle-filtres-tableau.mjs`, `run-oracles-design.mjs` ; sur le Markdown, `check_markdown.py` et `oracle-ecriture.mjs`.
- Recette : `node {skilldir}/scripts/self-test.mjs` (17 cas).

## Ne jamais

- Envoyer à un tiers un nom réel de client, de produit ou de personne, ou un paquet modifié après son contrôle.
- Écrire la table de correspondance sous le skill ou sous `output\`, publier la page sur un service hébergé,
  lire un `.env` en clair, ou modifier le gabarit du skill pendant une exécution.
