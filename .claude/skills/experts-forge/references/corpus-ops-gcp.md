# Corpus propre — exploitation GCP Cloud Run (checklist)

Constitué le 11/08/2026 pour la fiche `expert-ops-gcp` (TF-0081). Borné aux 3 verbes de
forge-ops sur le service canonique **Cloud Run (service, conteneur managé)**.

1. **Service canonique & frontière** — Cloud Run service pour un web app conteneurisé ;
   hors périmètre : jobs, GKE, App Engine. Région UE explicite (`--region europe-west1/9`).
   Source : https://cloud.google.com/run/docs/deploying
2. **Déployer sans bascule aveugle** — chaque déploiement crée une RÉVISION immuable ;
   `gcloud run deploy <SERVICE> --image <IMAGE> --region <REGION> --no-traffic --tag candidat`
   déploie SANS router le trafic : le smoke test se fait sur l'URL taguée
   (https://candidat---<service>-<hash>.a.run.app), puis
   `gcloud run services update-traffic <SERVICE> --to-latest` bascule. C'est l'équivalent
   cloud du « healthcheck avant bascule » de forge-ops. Source :
   https://cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration
3. **Healthcheck idiomatique** — startup probe + liveness probe HTTP sur `/sante`
   (spec du service) ; sans startup probe, une app lente au démarrage est tuée en boucle.
   Source : https://cloud.google.com/run/docs/configuring/healthchecks
4. **Rollback natif & pièges** — `gcloud run services update-traffic <SERVICE>
   --to-revisions <REV_PRECEDENTE>=100` : instantané, sans rebuild — le rollback est un
   déplacement de trafic entre révisions conservées. Piège : ne jamais supprimer les
   révisions saines antérieures (c'est l'équivalent du O-4 de forge-ops : histoire purgée =
   rollback impossible).
5. **IAM minimal** — identité de déploiement : `roles/run.admin` +
   `roles/iam.serviceAccountUser` (sur le SA runtime) + `roles/artifactregistry.reader` ;
   le SA runtime du service reste distinct et minimal (jamais le SA par défaut de l'éditeur).
   Source : https://cloud.google.com/run/docs/reference/iam/roles
6. **Coûts d'ordre de grandeur** — facturation à la requête (vCPU-s + GiB-s) avec palier
   gratuit ; piège : `--min-instances > 0` transforme le service en coût FIXE permanent —
   à réserver à la prod, jamais au staging. Source : https://cloud.google.com/run/pricing
## Relecture du 05/12/2026 — facturation et jeton OAuth en test (TF-2749, lot L-14 du plan du 21/11/2026)

Le corpus du 11/08/2026 avait dépassé sa durée de 60 jours le 10/10/2026. Les points existants n'ont pas
été relus le 05/12/2026 et gardent leur date ; un constat d'un produit (Produit-02, site B, 18/10/2026,
C-060) passe au corpus, et sa partie OAuth est relue à la source.

Source lue le 05/12/2026 entre 16:35 et 16:37 :
- https://developers.google.com/identity/protocols/oauth2 (aucune date de mise à jour affichée).

- **Une application OAuth externe en mode test perd son jeton en 7 jours.** La page : un projet dont
   l'écran de consentement est de type externe avec le statut « Testing » « is issued a refresh token
   expiring in 7 days ». Un relevé automatique qui tourne sur un tel jeton s'arrête au huitième jour :
   publier l'application, ou prévoir la reconnexion.
- **Cloud Run exige un compte de facturation ; Apps Script est une voie gratuite et lente.** Constat d'un
    produit (C-060, fait constaté, non relu à la source le 05/12/2026) : Cloud Run a exigé un compte de
    facturation ; Apps Script a servi gratuitement après un consentement OAuth unique, en 384 à 790 ms hors
    cache et jusqu'à 9,8 s par moments. Le choix d'Apps Script se fait sur cette latence mesurée, pas sur
    la gratuité seule.

7. **Réglages de sécurité de la plateforme** — registre du pilot lu le 06/11/2026 (copie de l'étude
   « Sécurité par défaut de bout en bout » 20261106a) : `references/REGLAGES-SURS-PAR-DEFAUT.json` du pilot
   n'inscrit aucun réglage pour GCP. Un réglage inscrit plus tard se classe ici, **défaut** (appliqué à la
   création, relu à chaque livraison) ou **décision** (posé au cadrage, écart accepté consigné) ; sans ce
   classement, `scripts/oracle-reglages-corpus.mjs` rend ce corpus rouge.
