# Fiche expert — `drones-photogrammetrie`

Version 1.0.0 — 05/12/2026 — Statut registre : **ok** — admise le 05/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-drones-photogrammetrie.md` ; verdict : `run-admission/verdict-drones-photogrammetrie.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-drones-photogrammetrie.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2751 (lot L-15 du plan de mise à jour des compétences du 21/11/2026). Le plan demandait une décision de créer ; elle ne relève d'aucun motif humain (pas de dépense, de publication ni de doctrine) et la session du pilot l'a confiée à la campagne du 05/12/2026. Un produit entier vit dans ce domaine sans compétence (Produit-85 : 5 constats généralisables, C-022, C-033, C-034, C-096, C-097, du 25 au 26/10/2026), dont deux affirmations réglementaires que les pages officielles lues le 05/12/2026 contredisent ou ne confirment pas.
2. Corpus disponible : checklist propre constituée le 05/12/2026 (`references/corpus-drones-photogrammetrie.md`, 6 points), sur le règlement d'exécution (UE) 2019/947 (texte initial), deux pages du ministère datées du 30/11/2026 et du 13/07/2026, et un arrêté du 23/01/2026 lu sur Légifrance ; les constats non relus à la source et les points contradictoires y sont marqués.
3. Non-recouvrement : aucune des fiches existantes ne traite le drone ni la photogrammétrie (`grep -il "drone\|photogramm\|orthophoto" fiches/*.md`, 05/12/2026 : aucune réponse) ; `conformite-rgpd-ia` porte le traitement des données personnelles, que la présente fiche lui renvoie.

## 1. domaine
`drones-photogrammetrie` — offre professionnelle de prise de vue et de relevé par drone de moins de
25 kg en France : catégorie d'exploitation et sous-catégorie selon la classe du drone, vol en
agglomération et au-dessus de l'espace public, scénarios standard et autorisation d'exploitation,
enregistrement, signalement électronique et formation, zones interdites à la captation, méthode de
prise de vue et de traitement photogrammétrique, précision promise et limites de propriété. Jamais
une décision de conformité pour un vol donné, jamais la réglementation d'un autre État.

## 2. declencheurs
- `content_patterns` : `drones?\b|télépilote|photogrammétri|orthophoto|AlphaTango|\bUAS\b|\bZICAD\b|catégorie (ouverte|spécifique)|\bSTS-0[12]\b`
- Types de demandes : lancement ou cadrage d'une offre de relevés par drone, plan de vol d'un chantier en agglomération, méthode de prise de vue et de traitement pour une orthophoto ou un modèle 3D, promesse de précision faite à un client
- Ne pas router : le traitement des images comme données personnelles (→ `conformite-rgpd-ia`), le rendu 3D dans un navigateur (→ forge-development), le bornage et les limites de propriété comme acte (→ géomètre-expert, hors Factory). Le motif ne route pas « 3D », « photo » ni « relevé » seuls.

## 3. corpus
Chemins résolus (test d'existence exécuté le 05/12/2026) :
- `.claude/skills/experts-forge/references/corpus-drones-photogrammetrie.md`
- La checklist propre EST le corpus ci-dessus — constituée le 05/12/2026, après la baseline de la fixture (figée à 15:41:04, le corpus écrit entre 16:05 et 16:13).

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-drones-photogrammetrie » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Catégorie et classe — ce que la sous-catégorie permet à la classe du drone de la demande (survol de personnes non impliquées, rassemblements, identification à distance), et ce qui la fait sortir de la catégorie ouverte. (corpus §1)
2. Agglomération et espace public — interdiction en catégorie ouverte selon le ministère, fin des scénarios nationaux, classes exigées par les scénarios européens, autorisation d'exploitation, sources contradictoires et confirmation écrite avant de vendre. (corpus §2)
3. Obligations de l'exploitant — enregistrement, signalement électronique, formation et validité, assurance, zones interdites à la captation. (corpus §3, §4)
4. Méthode et précision — vues verticales seules pour l'orthophoto, contrôle de netteté à l'œil, précision absolue sans RTK mesurée, métadonnées de vol, ce que la promesse au client peut contenir. (corpus §5)
5. Limites de propriété — travaux réservés, portée foncière d'un livrable, exclusion écrite au devis. (corpus §6)

## 5. frontiere
N'exécute pas, ne juge pas, ne décide d'aucune conformité : la préfecture et la DSAC décident d'un vol.
Ne recopie pas comme établi un point marqué « à vérifier » au corpus ; le rend comme une question à
poser, avec ses sources en présence. Aucun conseil juridique sur le droit à l'image ni sur le RGPD (→
`conformite-rgpd-ia`). Aucune réglementation étrangère.

## 6. fixture_valeur
- Demande témoin : plan de lancement d'une offre de relevés par drone d'un petit bureau d'études, avec des chantiers en centre-bourg et un drone de classe C1 sans RTK, détail : `fixtures/fixture-drones-photogrammetrie.md`.
- Baseline : section A de `fixtures/fixture-drones-photogrammetrie.md` — **figée le 05/12/2026 à 15:41:04 par une session neuve sans outil, AVANT rédaction du corpus et de la présente fiche**.
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
