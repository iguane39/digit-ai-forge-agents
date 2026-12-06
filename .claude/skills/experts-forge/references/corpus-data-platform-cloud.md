# Corpus propre — plateformes data cloud (checklist)

Constitué le 23/07/2026 pour la fiche `expert-data-platform-cloud` (inventaire P2 §5 E4). Ancré dans quatre architectures rencontrées (Databricks, Fabric, Fabric Medallion, Snowflake).

1. **Architecture par couches** — situer la plateforme dans son modèle de référence : médaillon Bronze/Silver/Gold (Fabric/Databricks) ou zones ODS/FACTORY/HUB-MART ; les irritants se localisent souvent à une frontière de couche (Silver mal gouverné, MART foisonnant sans propriétaire).
2. **Sources système à exploiter d'office** — Snowflake : `ACCOUNT_USAGE` et `QUERY_HISTORY` (requêtes coûteuses, entrepôts surdimensionnés, tables jamais lues) ; Fabric : Capacity Metrics App, journaux d'activité. Un audit qui n'exploite pas ces vues système re-découvre à l'entretien ce que la plateforme journalise déjà.
3. **FinOps requêtes** — structure de coûts à instruire : dimensionnement/auto-suspend des warehouses, requêtes full-scan répétées, clustering/partitionnement, matérialisations redondantes ; distinguer coût de stockage vs calcul avant toute recommandation.
4. **Gouvernance et RBAC** — modèle de rôles (fonctionnels vs techniques), propriétaire par domaine de données, processus d'habilitation ; un RBAC plat ou par personne (pas par rôle) est un signal structurel.
5. **Catalogage et contrats de données** — existence d'un catalogue (natif ou tiers), définitions partagées des indicateurs, contrats de schéma entre producteurs et consommateurs ; sans eux, les divergences BI/data science sont structurelles, pas accidentelles.
6. **Spécificités Fabric vs Snowflake** — Fabric : capacités partagées (une charge peut étrangler l'autre), OneLake et raccourcis, gouvernance Power BI intégrée ; Snowflake : séparation stockage/calcul, time-travel et zero-copy clone (leviers d'environnements), marketplace de données.
7. **Angles morts d'une enveloppe courte** — expliciter ce qu'un audit de ~15 jh NE couvre pas (lignée complète, revue exhaustive du code ELT, tests de restauration) et le déclarer dans la proposition — l'angle mort non déclaré devient un litige.

## Relecture du 05/12/2026 — sources datées (TF-2749, lot L-17 du plan du 21/11/2026)

Le corpus du 23/07/2026 ne citait aucune source. Le point 2 est relu le 05/12/2026 sur deux pages des
éditeurs ; les autres points n'ont pas été relus et restent datés du 23/07/2026. Les phrases entre
guillemets sont des citations, en anglais comme elles sont publiées.

Sources lues le 05/12/2026 entre 16:27 et 16:30 :
- https://docs.snowflake.com/en/sql-reference/account-usage (« Account Usage | Snowflake Documentation »,
  aucune date de mise à jour affichée) ;
- https://learn.microsoft.com/en-us/fabric/enterprise/metrics-app (« What is the Microsoft Fabric Capacity
  Metrics app? », `ms.date` 2026-08-28, `updated_at` 2026-11-20).

1. **Complément au point 2 — Snowflake : ce que les vues système gardent, et avec quel retard.** Les vues
   ACCOUNT_USAGE ont une latence « From 45 minutes to 3 hours (varies by view) » et gardent l'historique « 1
   year » ; INFORMATION_SCHEMA n'a pas de latence mais garde « From 7 days to 6 months ». QUERY_HISTORY :
   45 minutes de latence ; WAREHOUSE_METERING_HISTORY et ACCESS_HISTORY : 3 heures ; ACCESS_HISTORY exige
   « Enterprise Edition (or higher) ». La base SNOWFLAKE « is visible to all users », mais l'accès à ses
   schémas s'accorde (IMPORTED PRIVILEGES ou rôles de base). Un audit demande ce droit au cadrage, et
   ne promet pas l'historique d'accès sur une édition Standard.
2. **Complément au point 2 — Fabric : 14 jours de calcul, aucune alerte.** La page « Compute » de
   l'application donne « a 14-day view of your capacity's compute performance », la page « Storage » 30
   jours ; les données arrivent « within 10 to 15 minutes » ; « The Microsoft Fabric Capacity Metrics app
   doesn't support alerts or notifications ». Un audit de capacité qui commence plus de 14 jours après un
   incident ne le retrouvera pas dans l'application : l'export se fait au cadrage.

## Relecture du 06/12/2026 — points 3 et 6 (TF-2749, reprise au lot h4)

Les points 3 et 6 portent des faits d'éditeur ; ils sont relus le 06/12/2026 sur deux pages de Snowflake et
une de Microsoft Learn. Les points 1, 4, 5 et 7 sont de la méthode d'audit, sans page d'éditeur à relire : ils
gardent leur date du 23/07/2026.

Sources lues le 06/12/2026 entre 18:14 et 18:18 :
- https://docs.snowflake.com/en/user-guide/warehouses-considerations (aucune date affichée) ;
- https://docs.snowflake.com/en/user-guide/data-time-travel (aucune date affichée) ;
- https://learn.microsoft.com/en-us/fabric/enterprise/throttling (`updated_at` 2026-11-20).

1. **Complément au point 3 — chaque reprise d'un entrepôt coûte une minute.** « The minimum billing charge
   for provisioning compute resources is 1 minute (i.e. 60 seconds) », puis facturation à la seconde ; un
   arrêt suivi d'une reprise fait payer « 121 seconds (60 + 1 + 60) ». La page recommande un auto-suspend
   bas, « for example, 5 or 10 minutes or less », et prévient que des cycles fréquents repaient ce minimum.
   L'audit lit la fréquence des reprises dans les vues système avant de recommander un auto-suspend plus
   court.
2. **Complément au point 6 — Fabric : une capacité saturée rejette, et toute la capacité en pâtit.** Lissage
   des opérations interactives sur 5 à 64 minutes, des opérations de fond sur 24 heures. Paliers : 10 minutes
   de capacité future consommées sans effet, puis 20 secondes de délai aux opérations interactives, rejet
   des interactives au-delà d'une heure, rejet de tout au-delà de 24 heures (`CapacityLimitExceeded`).
   « Fabric applies throttling at the capacity level » : les espaces de travail d'une même capacité
   subissent ensemble la saturation d'une charge, ce que le point 6 disait. La facturation du dépassement
   « costs three times the normal capacity rate ».
3. **Complément au point 6 — Snowflake : la profondeur de Time Travel dépend de l'édition.** « The standard
   retention period is 1 day (24 hours) » ; 1 jour au plus en Standard ; en Enterprise, « any value from 0
   up to 90 days » pour les objets permanents ; ensuite, 7 jours de Fail-safe que seul Snowflake restaure.
   Le levier des environnements par clonage du point 6 (`CLONE` avec `AT | BEFORE`) se borne à cette
   profondeur.

Frontière du corpus : les flux et échanges de données → fiche `data` ; le profilage d'un dataset → skill `data-quality-auditor` ; le dessin d'architecture → `digit-ai-schemas` ; la conformité des traitements → fiche `conformite-rgpd-ia`.
