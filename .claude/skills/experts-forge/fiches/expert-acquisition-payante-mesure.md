# Fiche expert — `acquisition-payante-mesure`

Version 1.0.0 — 06/12/2026 — Statut registre : **ok** — admise le 06/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-acquisition-payante-mesure.md` ; verdict : `run-admission/verdict-acquisition-payante-mesure.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-acquisition-payante-mesure.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2747 (lot L-07 du plan de mise à jour des compétences du 21/11/2026), décidé dans la campagne du 05/12/2026 et repris le 06/12/2026 (action A-12). Un produit tenu sur deux dépôts (Produit-02, sites A et B) a rencontré l'accès à l'API Google Ads, ses versions, la diffusion bloquée, la mesure GA4, Business Profile et Meta en sept constats (C-023, C-039 à C-043, C-046), d'août à novembre 2026 ; toute campagne payante et toute mesure d'un produit les rencontre.
2. Corpus disponible : checklist propre constituée le 06/12/2026 (`references/corpus-acquisition-payante-mesure.md`, 7 points), sur 15 pages de Google et de Meta lues le jour même ; les constats non relus à la source y sont marqués.
3. Non-recouvrement : aucune des 25 fiches existantes ne cite Google Ads, GA4, Business Profile, la Graph API ni la Marketing API (`grep -il` sur `fiches/*.md`, 06/12/2026 : aucun résultat) ; le corpus `seo-web` ne cite Google Ads qu'une fois, pour la liaison avec la Search Console ; forge-seo-geo lit GA4 en lecture seule pour l'audit SEO (`referentiel/sources-donnees.md`), pas pour l'acquisition payante.

## 1. domaine
`acquisition-payante-mesure` — campagnes payantes et mesure d'un produit par les API de Google Ads, de
Google Analytics 4, de Business Profile et de Meta : accès et identifiants (projet Google Cloud, niveaux
d'accès, vérification de marque, formulaire de Business Profile, mode de l'application Meta), versions
d'API en service et retirées, diffusion et dépense d'une campagne, conversions importées, sessions et
canaux de GA4, données personnelles portées par une adresse. Jamais la stratégie d'enchères ni la création
des annonces, jamais le référencement naturel, jamais la base légale du traitement.

## 2. declencheurs
- `content_patterns` : `Google Ads|\bGA4\b|Google Analytics|Business Profile|\bGBP\b|Meta Ads|Marketing API|Graph API|publicités? (Facebook|Instagram|Meta)|pixel (Meta|Facebook)|Performance Max|acquisition payante`
- Types de demandes : plan de lancement d'une campagne Google Ads ou Meta pilotée par script ou par API, choix des accès et des versions d'API, diagnostic d'une campagne qui ne diffuse pas ou d'une dépense qui dépasse le budget, tableau de mesure (sessions par canal, conversions, coût par conversion), relevé des avis et statistiques d'une fiche Business Profile
- Ne pas router : l'audit SEO, la Search Console et l'indexation (→ `seo-web`, forge-seo-geo), le consentement et la base légale d'un traceur (→ `conformite-rgpd-ia`), le channel manager qui alimente le canal Google d'un hébergement (→ `channel-manager-beds24`, `hebergement-touristique`). Le motif ne route pas « Google », « Meta », « méta », « Analytics » ni « Instagram » seuls.

## 3. corpus
Chemins résolus (test d'existence exécuté le 06/12/2026) :
- `.claude/skills/experts-forge/references/corpus-acquisition-payante-mesure.md`
- La checklist propre EST le corpus ci-dessus — constituée le 06/12/2026, après la baseline de la fixture (figée à 17:55:37, la recherche commencée à 17:56 et le corpus écrit après 18:03).

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-acquisition-payante-mesure » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Accès et identifiants — jeton développeur retiré le 09/09/2026, accès porté par le projet Cloud, niveaux Test, Explorer, Basic et Standard, vérification de marque, erreur d'un projet en Test sur un compte réel ; formulaire de Business Profile, quota de 0 ou 300 requêtes par minute, fiche active depuis 60 jours, portée `business.manage`. (corpus §1, §6)
2. Versions d'API — Google Ads v26 du 14/10/2026 et v26.2 du 11/11/2026, retraits datés, v22 disparue ; Graph API v26.0 et Marketing API v25.0 de Meta, contradiction avec l'en-tête v27.0 ; version figée dans la configuration et relue contre la table. (corpus §2, §7)
3. Diffusion et dépense — vérification de l'annonceur, statuts lus par l'API qui ne prouvent pas la diffusion, dépense jusqu'à 2 fois le budget un jour et 30,4 fois sur le mois, `validate_only` qui ne prouve que la forme. (corpus §3)
4. Mesure GA4 — sessions estimées par HLL++ et somme des canaux différente du total, règles exactes des canaux Organic Search, Paid Social et Organic Social, filtrage par `hostName`, conversions importées comme principales. (corpus §4)
5. Données personnelles dans l'adresse et Meta — masquage par flux web et par clé saisie, ce qu'il ne couvre pas (referer, Measurement Protocol, pixel de Meta) ; mode développement de Meta, jetons de Page, expiration des accès aux données et des permissions inutilisées. (corpus §5, §7)

## 5. frontiere
N'exécute pas, ne juge pas, ne configure aucun compte ni aucun projet. Aucune valeur réelle d'identifiant :
placeholders (`<customer_id>`, `<projet_cloud>`, `<page_id>`). Les règles de dépense citées sont celles des
pages lues, datées ; aucun chiffrage de campagne ni de rentabilité pour un produit. Aucun avis juridique
sur la collecte de données personnelles, que la fiche `conformite-rgpd-ia` porte.

## 6. fixture_valeur
- Demande témoin : plan de mise en œuvre d'une première saison d'acquisition payante pilotée par script pour un gîte de groupe (Google Ads, GA4, Meta, Business Profile, tableau mensuel), détail : `fixtures/fixture-acquisition-payante-mesure.md`.
- Baseline : section A de `fixtures/fixture-acquisition-payante-mesure.md` — **figée le 06/12/2026 à 17:55:37 par une session neuve sans outil, AVANT toute recherche, la rédaction du corpus et la présente fiche**.
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
