# Fiche expert — `channel-manager-beds24`

Version 1.0.0 — 05/12/2026 — Statut registre : **ok** — admise le 05/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-channel-manager-beds24.md` ; verdict : `run-admission/verdict-channel-manager-beds24.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-channel-manager-beds24.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2746 (lot L-04 du plan de mise à jour des compétences du 21/11/2026), décidé dans la campagne du 05/12/2026. Six constats généralisables d'un produit tenu sur deux dépôts (Produit-02, sites A et B, C-008 à C-012 et C-044), relevés du 13/10 au 20/11/2026, et aucun n'est entré au corpus d'hébergement touristique, qui ne cite aucune adresse.
2. Corpus disponible : checklist propre constituée le 05/12/2026 (`references/corpus-channel-manager-beds24.md`, 5 points), sur 3 pages du wiki de Beds24 datées par l'éditeur (09/09/2026, 23/10/2026, 15/10/2025) et la politique d'exactitude des prix de Google, lues le jour même ; les constats non relus à la source y sont marqués.
3. Non-recouvrement : `hebergement-touristique` porte le choix d'un channel manager (commissions, profondeur de synchronisation, verrouillage) sans aucun comportement de Beds24 ; `paiements-stripe` porte la durée des empreintes ; aucune des 21 fiches existantes ne décrit les actions automatiques, l'API V2 ou le moteur embarqué de Beds24 (`grep -il "auto action\|x-request-cost\|referer" fiches/*.md`, 05/12/2026 : aucune réponse).

## 1. domaine
`channel-manager-beds24` — mise en service et exploitation de Beds24 pour un hébergement : actions
automatiques (déclenchement, bornes, codes d'information, relances, renouvellement d'empreinte), API V2
(quota par compte, absence de bac à sable, succès à relire), moteur de réservation embarqué (cadre,
fenêtre de paiement, adresse de retour, paramètre `referer`), canal Google (association des prix,
exactitude), liaison avec Stripe vue de Beds24. Jamais la fiscalité ni le classement d'un meublé,
jamais la durée d'une empreinte chez Stripe, jamais le site qui embarque le moteur.

## 2. declencheurs
- `content_patterns` : `Beds24|getAvailabilities|Booking Return URL|bookpage|Booking Info Codes?`
- Types de demandes : plan de mise en service de Beds24 (cautions, relances, moteur embarqué, canal Google), script qui lit ou écrit par l'API de Beds24, diagnostic d'une empreinte, d'une relance ou d'une réservation dont l'origine manque
- Ne pas router : le choix entre plusieurs channel managers (→ `hebergement-touristique`), la durée et la prolongation d'une empreinte de carte (→ `paiements-stripe`), la page du site qui embarque le moteur (→ digit-ai-page-html), la fiscalité ou le classement d'un meublé (→ `hebergement-touristique`). Le motif ne route pas les mots « channel manager », « réservation » ni « caution » seuls.

## 3. corpus
Chemins résolus (test d'existence exécuté le 05/12/2026) :
- `.claude/skills/experts-forge/references/corpus-channel-manager-beds24.md`
- `.claude/skills/experts-forge/references/corpus-paiements-stripe.md` (point 4, ce que le wiki de Beds24 affirme sur Stripe)
- La checklist propre EST le corpus ci-dessus — constituée le 05/12/2026, après la baseline de la fixture (figée à 15:41:03, le corpus écrit après 15:45).

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-channel-manager-beds24 » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Actions automatiques et empreintes — déclencheur et fenêtre, absence de borne sur le départ, exclusion par code d'information, cumul des empreintes au renouvellement, relances propres de Beds24. (corpus §1, §5)
2. API et scripts — quota de 100 crédits par 5 minutes partagé par le compte, coût par requête lu dans les en-têtes, absence de bac à sable, succès qui ne prouve rien, ce que l'API ne règle pas. (corpus §2)
3. Moteur embarqué et origine — fenêtre de paiement, adresse de retour par propriété, `referer`, largeur sous laquelle le cadre déborde, vérification jusqu'à l'étape qui encaisse. (corpus §3)
4. Canal Google — association des prix (ville de la fiche), délai sans garantie, exactitude des prix taxes comprises et coupure au score « Failed ». (corpus §4)
5. Sources qui se contredisent — tableau des durées du wiki contre les pages de Stripe, phrase datée de chaque page, ce qui fait foi pour un paiement donné. (corpus §5 ; `corpus-paiements-stripe.md` §4)

## 5. frontiere
N'exécute pas, ne juge pas, ne configure aucun compte Beds24 ni Stripe. Aucune valeur réelle de compte,
de propriété ni de jeton : placeholders (`<propId>`, `<roomId>`). Ne recopie aucun tableau de durées
d'empreinte comme une vérité : renvoie au champ `capture_before` et à `paiements-stripe`. Aucun conseil
fiscal ni juridique (→ `hebergement-touristique`, qui renvoie lui-même à l'expert-comptable).

## 6. fixture_valeur
- Demande témoin : plan de mise en service de Beds24 et de Stripe pour un gîte de quatre chambres (cautions, relances, script nocturne, origine des réservations, canal Google), détail : `fixtures/fixture-channel-manager-beds24.md`.
- Baseline : section A de `fixtures/fixture-channel-manager-beds24.md` — **figée le 05/12/2026 à 15:41:03 par une session neuve sans outil, AVANT rédaction du corpus et de la présente fiche** (même demande et même baseline que la fixture de `paiements-stripe`).
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
