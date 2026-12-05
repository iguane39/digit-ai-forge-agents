# Corpus propre — exploitation Azure Container Apps (checklist)

Constitué le 11/08/2026 pour la fiche `expert-ops-azure` (TF-0081). Borné aux 3 verbes de
forge-ops sur le service canonique **Azure Container Apps** (ACA).

1. **Service canonique & frontière** — ACA pour un web app conteneurisé (pas AKS ni App
   Service pour ce profil) ; environnement ACA + app dans un resource group dédié, région UE
   (`--location westeurope`). Source : https://learn.microsoft.com/azure/container-apps/overview
2. **Le choix qui conditionne tout : le mode de révision** — `single` (défaut) REMPLACE la
   révision à chaque update : pas de retour instantané possible ; `multiple` conserve les
   révisions et permet la répartition de trafic. Pour un staging MEP digne du rollback prouvé :
   `az containerapp revision set-mode --mode multiple`. Source :
   https://learn.microsoft.com/azure/container-apps/revisions
3. **Déployer sans bascule aveugle** — `az containerapp update --image <IMAGE>
   --revision-suffix <suffixe>` crée la nouvelle révision ; smoke test sur l'URL de révision,
   puis bascule : `az containerapp ingress traffic set --revision-weight <nouvelle>=100`.
   Piège : `targetPort` de l'ingress = 8080 (le port de l'app), pas 80.
4. **Healthcheck idiomatique** — probes `startup`/`liveness`/`readiness` HTTP `/sante` dans le
   template de conteneur ; sans readiness, une révision malade reçoit du trafic. Source :
   https://learn.microsoft.com/azure/container-apps/health-probes
5. **Rollback natif & pièges** — en mode multiple :
   `az containerapp ingress traffic set --revision-weight <precedente>=100` (instantané) ;
   une révision désactivée peut être réactivée (`az containerapp revision activate`). Piège :
   en mode single, le « rollback » est un redéploiement complet de l'image antérieure — lent
   et dépendant du registre.
6. **IAM minimal** — identité de déploiement : rôle « Container Apps Contributor » sur le
   resource group + `AcrPull` sur le registre (identité managée pour le pull, jamais de mot de
   passe registre en clair). Source : https://learn.microsoft.com/azure/container-apps/managed-identity
7. **Coûts d'ordre de grandeur** — plan Consumption : vCPU-s + GiB-s avec franchise mensuelle
   gratuite ; scale-to-zero natif (staging économe) ; piège : `minReplicas > 0` = coût fixe.
   Source : https://azure.microsoft.com/pricing/details/container-apps/
## Relecture du 05/12/2026 — secrets, coûts, journaux, réveil (TF-2749, lot L-14 du plan du 21/11/2026)

Le corpus du 11/08/2026 avait dépassé sa durée de 60 jours le 10/10/2026. Les points 6 et 7 sont relus le
05/12/2026 sur trois pages de Microsoft Learn ; les points 1 à 5 n'ont pas été relus et gardent leur date.
Cinq constats d'un produit (Produit-69, 21/09/2026, C-052 à C-056) passent au corpus. Les phrases entre
guillemets sont des citations, en anglais comme elles sont publiées.

Sources lues le 05/12/2026 entre 16:35 et 16:37 :
- https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets (`ms.date` 2026-11-11, `updated_at` 2026-11-30) ;
- https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/assign-access-acm-data (`updated_at` 2025-10-23) ;
- https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure (`ms.date` 2026-09-02, `updated_at` 2026-09-29).

- **Révision du point 6 — « Container Apps Contributor » lit les secrets en clair.** La page des secrets
   dit que les opérations `listSecrets` « return secret values in plain text », et range « Container Apps
   Contributor » et « Container Apps Operator » parmi les rôles qui les accordent par un joker
   (`Microsoft.App/containerApps/*/action`). L'identité de déploiement du point 6 lit donc tous les secrets
   de l'application ; un rôle personnalisé sans `listSecrets` s'impose si elle ne doit pas les lire. En
   production, la page recommande une référence Key Vault plutôt qu'une valeur saisie (« Avoid specifying
   the value of a secret directly in a production environment »).
- **Une variable d'environnement en clair se lit dans la configuration.** Constat d'un produit (C-052,
    fait constaté) : une variable posée sans référence de secret est lisible par quiconque lit la
    configuration de l'application. La forme sûre est `secretref:<nom>` dans `--env-vars` (page des
    secrets) ; un secret mis à jour n'atteint les révisions existantes qu'après redémarrage ou nouvelle
    révision.
- **Lire les ressources ne donne pas les coûts.** La page de Cost Management : l'accès aux coûts d'un
    abonnement « requires at least the Cost Management Reader (or Contributor) permission ». Constat d'un
    produit (C-054) : avec le seul droit de lecture des ressources, Cost Management a répondu
    `RBACAccessDenied`. Le rôle de lecteur des coûts se demande au cadrage.
- **Trente jours de journaux par défaut, pas plus sans réglage.** « By default, all tables in a Log
    Analytics workspace retain data for 30 days, except for log tables with 90-day default retention » ;
    la rétention d'analyse s'étend jusqu'à deux ans, la rétention totale jusqu'à 12 ans, et une « search
    job » relit les données sorties de l'analyse. Constat d'un produit (C-055) : un espace conservé 30 jours
    a borné toute mesure d'usage plus ancienne. Une mesure d'usage sur une longue période se prévoit par la
    rétention totale avant la collecte, jamais après.
- **Un profil `az` peut viser un autre abonnement.** Constat d'un produit (C-053, fait constaté, non relu
    à la source) : sans identifiant d'abonnement explicite, une recherche vide n'établit pas l'absence d'une
    ressource. Chaque commande de constat porte `--subscription <id>`.
- **Complément au point 7 — le réveil à froid se paie en secondes.** Constat d'un produit (C-056, fait
    constaté, non relu à la source) : un Container App à zéro réplica qui charge ses modèles à la première
    requête a répondu en 153,7 s, contre une médiane de 46,5 s sur la campagne. Le « staging économe » du
    point 7 vaut pour une application légère ; un service qui charge des modèles garde `minReplicas` à 1 ou
    prévient l'utilisateur du premier appel.

8. **Réglages de sécurité de la plateforme** — registre du pilot lu le 06/11/2026 (copie de l'étude
   « Sécurité par défaut de bout en bout » 20261106a) : `references/REGLAGES-SURS-PAR-DEFAUT.json` du pilot
   n'inscrit aucun réglage pour Azure. Un réglage inscrit plus tard se classe ici, **défaut** (appliqué à la
   création, relu à chaque livraison) ou **décision** (posé au cadrage, écart accepté consigné) ; sans ce
   classement, `scripts/oracle-reglages-corpus.mjs` rend ce corpus rouge.
