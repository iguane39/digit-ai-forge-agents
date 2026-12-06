# Fiche expert — `pieges-developpement-web`

Version 1.0.0 — 06/12/2026 — Statut registre : **ok** — admise le 06/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-pieges-developpement-web.md` ; verdict : `run-admission/verdict-pieges-developpement-web.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-pieges-developpement-web.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2748 (lot L-16 du plan du 21/11/2026), 4 produits (Produit-12, Produit-68, Produit-85, SP-1) entre août et octobre 2026, et deux baselines du 06/12/2026 laissent 5 pièges absents et 3 partiels sur 15. Mesure faite ici le 06/12/2026 par deux sessions neuves sans outil : 7 couverts, 3 partiels, 5 absents sur 15 pièges (le témoin des 6 constats non testés : 3 couverts, 2 partiels, 1 absent ; la reprise des 9 pièges déjà mesurés le matin : 4 couverts, 1 partiel, 4 absents).
2. Corpus disponible : checklist propre de 6 points constituée le 06/12/2026 (`references/corpus-pieges-developpement-web.md`), sur des pages de documentation et des tickets datés et sur 5 mesures rejouées le jour même sur le poste ; chaque fait porte sa provenance (mesuré, page, constat de produit).
3. Non-recouvrement : aucune des 26 fiches existantes ne cite ces pièges (`grep -il` sur `fiches/*.md` et `references/corpus-*.md`, 06/12/2026), et aucun skill de forge-agents ne les dit à un développeur ; seul recoupement, `render_page.py` de `digit-ai-page-html` applique `checkVisibility` dans son oracle de rendu, ce qui ne conseille rien à une demande.

## 1. domaine
`pieges-developpement-web` — pièges techniques d'un développement web qui sort du cas courant et que les
produits de la forge ont rencontrés : scène 3D lourde dans un navigateur (limite de chaîne, pagination,
splats gaussiens Spark et Brush), mesure de fluidité sans écran, page servie sous politique de sécurité du
contenu et mesurée par Lighthouse, contrôles de rendu et de formulaire (contenu d'un `<details>` fermé,
élément collant en capture pleine page, `showPicker`, `color-scheme` d'un `<dialog>`), configuration Alembic.
Jamais l'accessibilité, le référencement, la mise en production d'une plateforme ni la sécurité offensive.

## 2. declencheurs
- `content_patterns` : `splats? gaussiens?|gaussian splat|maxPagedSplats|chrome-headless-shell|Chrom(e|ium) sans écran|headless Chrom(e|ium)|navigateur sans écran|requestAnimationFrame|EXT_disjoint_timer_query|ERR_STRING_TOO_LONG|MAX_STRING_LENGTH|showPicker|alembic\.ini|migrations?.{0,40}\bAlembic\b|\bAlembic\b.{0,40}migrations?|captures? pleine page|checkVisibility|content-visibility`
- Types de demandes : plan ou revue d'une visionneuse 3D de splats gaussiens, d'une recette de rendu ou de capture en navigateur sans écran, d'un formulaire web aux contrôles natifs (date, dialogue modal), d'une configuration de migrations Alembic
- Ne pas router : « Docker », « Python », « uv », « Lighthouse », « CSP », « Chrome » ou « pnpm » seuls (le banc de routage R41 le prouve) ; l'accessibilité (→ `accessibilite`), le référencement (→ `seo-web`), la mise en production (→ `ops-railway`, `ops-cloudflare`, `ops-github`), la sécurité offensive. Le motif ne route pas Alembic hors migrations (format d'échange 3D du même nom).

## 3. corpus
Chemins résolus (test d'existence exécuté le 06/12/2026) :
- `.claude/skills/experts-forge/references/corpus-pieges-developpement-web.md`
- La checklist propre EST le corpus ci-dessus — constituée le 06/12/2026, après les deux baselines de la fixture (figées à 21:08:17 et 21:10:12, la recherche des sources commencée à 21:12).

## 4. rubrique (FIGÉE — 5 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-pieges-developpement-web » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites. Une
annotation dit la provenance de son fait (mesuré, page, constat de produit) et un fait de produit non rejoué
se rend comme tel.
1. Scène lourde et fichier unique — borne de chaîne du moteur (536 870 888 caractères sous V8), lecture en Buffer, lecture vide sans erreur à contrôler par la taille décodée, plafond wasm32 de Spark, pagination contre fichier unique. (corpus §1)
2. Splats gaussiens — `maxPagedSplats` par appareil, plafond de tampon de Brush (`--max-splats` sous 2^31 octets), constats de Produit-85 non relus. (corpus §2)
3. Mesure sans écran — moteur de rendu et extension de chronométrage lus avant toute conclusion, « non mesurable » plutôt qu'un succès, constat C-013 non reproduit. (corpus §3)
4. Page servie — empreinte de la politique de sécurité du contenu recalculée sur la réponse du serveur, seuil Lighthouse visé sur l'adresse de l'image lancée. (corpus §4)
5. Contrôles de rendu, de formulaire et de configuration — contenu d'un `<details>` fermé jugé visible par la boîte, élément collant et capture pleine page, `showPicker`, `color-scheme`, `%(here)s` d'Alembic. (corpus §5, §6)

## 5. frontiere
N'exécute pas, ne juge pas, ne mesure rien lui-même, ne chiffre rien. Aucune valeur réelle d'identifiant ni
de jeton. Aucun avis sur l'accessibilité, le référencement, le choix d'une bibliothèque ni la mise en
production d'une plateforme. Les mesures citées sont celles du poste du 06/12/2026, avec leurs versions :
elles se rejouent avant de servir de seuil.

## 6. fixture_valeur
- Demande témoin : deux, rejouables, détail `fixtures/fixture-pieges-developpement-web.md` : (1) visionneuse web de scènes 3D de chantier en un seul fichier HTML, servie par une application Python sous Docker, recette sans écran et seuil Lighthouse (les 6 constats non testés de L-16) ; (2) application de réservation à champ date natif, dialogue modal, filtre accentué, captures pleine page et migrations Alembic (reprise des 9 pièges mesurés le matin).
- Baseline : section A de chaque témoin dans `fixtures/fixture-pieges-developpement-web.md` — **figées le 06/12/2026 à 21:08:17 et 21:10:12 par des sessions neuves sans outil, AVANT toute recherche, la rédaction du corpus et la présente fiche**.
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
