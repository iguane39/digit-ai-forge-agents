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

Frontière du corpus : les flux et échanges de données → fiche `data` ; le profilage d'un dataset → skill `data-quality-auditor` ; le dessin d'architecture → `digit-ai-schemas` ; la conformité des traitements → fiche `conformite-rgpd-ia`.
