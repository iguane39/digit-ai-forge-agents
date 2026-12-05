# Fiche expert — `paiements-stripe`

Version 1.0.0 — 05/12/2026 — Statut registre : **ok** — admise le 05/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-paiements-stripe.md` ; verdict : `run-admission/verdict-paiements-stripe.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-paiements-stripe.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2746 (lot L-05 du plan de mise à jour des compétences du 21/11/2026), décidé dans la campagne du 05/12/2026. Deux constats d'un produit tenu sur deux dépôts (Produit-02, sites A et B, C-114 et C-115) se contredisent sur la durée d'une empreinte, et le plan a vérifié la règle à la source le 21/11/2026 ; tout produit qui encaisse une caution ou sépare autorisation et capture rencontre la question.
2. Corpus disponible : checklist propre constituée le 05/12/2026 (`references/corpus-paiements-stripe.md`, 5 points), sur 2 pages de `docs.stripe.com` et 2 pages du wiki de Beds24 lues le jour même ; les constats non relus à la source y sont marqués.
3. Non-recouvrement : aucune des 21 fiches existantes ne traite le paiement par carte (`grep -il "stripe\|capture_before\|PaymentIntent" fiches/*.md`, 05/12/2026 : seule `hebergement-touristique` cite Beds24, sans rien sur les paiements) ; `channel-manager-beds24` porte le paramétrage de Beds24, pas les règles de Stripe et des réseaux.

## 1. domaine
`paiements-stripe` — paiements par carte en ligne avec Stripe quand l'autorisation et la capture sont
séparées : durée d'une empreinte par réseau et selon qui l'initie (client ou marchand), autorisation
prolongée (conditions, réseaux, catégories, frais, contrôle), capture totale ou partielle, annulation,
capture automatique différée, sources contradictoires sur les durées. Jamais l'abonnement, Connect ou
le paiement par TPE, jamais la conformité juridique aux règles des réseaux.

## 2. declencheurs
- `content_patterns` : `Stripe|PaymentIntent|capture_method|capture_before|extended_authorization|autorisation prolongée|empreinte (bancaire|de carte|sur la carte)|pré-?autorisation`
- Types de demandes : plan de caution ou de dépôt de garantie par empreinte, paiement en deux temps (autorisation puis capture), diagnostic d'une empreinte expirée ou refusée, choix de la tarification et des réseaux pour une autorisation longue
- Ne pas router : le paramétrage d'un channel manager qui pilote Stripe (→ `channel-manager-beds24`), l'audit de sécurité d'une intégration de paiement (→ forge-agents-security, forge-websec), la fiscalité d'une caution (→ `hebergement-touristique`). Le motif ne route pas « paiement », « carte » ni « caution » seuls, ni « empreinte » sans qualificatif (une empreinte SHA-256 n'est pas un paiement).

## 3. corpus
Chemins résolus (test d'existence exécuté le 05/12/2026) :
- `.claude/skills/experts-forge/references/corpus-paiements-stripe.md`
- La checklist propre EST le corpus ci-dessus — constituée le 05/12/2026, après la baseline de la fixture (figée à 15:41:03, le corpus écrit après 15:45).

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-paiements-stripe » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Durée d'une empreinte — 7 jours en ligne, 4 jours et 18 heures chez Visa quand le marchand l'initie, classement MIT ou CIT par les signaux du titulaire, échéance qui annule le paiement. (corpus §1)
2. Autorisation prolongée — réservée au client présent et à la tarification IC+, réseaux et catégories, frais de 0,08 % hors hébergement chez Visa, capture au plus tard en fin de séjour chez American Express, contrôle par `extended_authorization.status`. (corpus §2)
3. Capture et annulation — une seule capture pour la plupart des paiements, reliquat libéré par une capture partielle, annulation du PaymentIntent, capture automatique différée en préversion privée. (corpus §3)
4. Sources contradictoires et preuve par paiement — tableaux de durées du wiki Beds24 contre les pages de Stripe, `capture_before` comme seule preuve, constats d'un produit à mesurer. (corpus §4, §5)

## 5. frontiere
N'exécute pas, ne juge pas, ne configure aucun compte. Aucune valeur réelle de compte ni de clé :
placeholders (`<pi_id>`, `<sk_restreinte>`). Les frais cités sont ceux de la page lue, datés ; aucun
calcul de coût pour un produit. Aucun avis juridique sur les règles des réseaux, que Stripe laisse au
marchand.

## 6. fixture_valeur
- Demande témoin : plan de mise en service de Beds24 et de Stripe pour un gîte de quatre chambres (caution par empreinte posée deux jours avant l'arrivée, séjours jusqu'à 21 nuits), détail : `fixtures/fixture-paiements-stripe.md`.
- Baseline : section A de `fixtures/fixture-paiements-stripe.md` — **figée le 05/12/2026 à 15:41:03 par une session neuve sans outil, AVANT rédaction du corpus et de la présente fiche** (même demande et même baseline que la fixture de `channel-manager-beds24`).
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
