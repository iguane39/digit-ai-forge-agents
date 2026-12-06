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
5. **IAM minimal** — identité de déploiement : `roles/run.developer` (sur le service) +
   `roles/iam.serviceAccountUser` (sur le SA runtime) + `roles/artifactregistry.reader` ;
   le SA runtime du service reste distinct et minimal (jamais le SA par défaut de l'éditeur).
   Source : https://cloud.google.com/run/docs/reference/iam/roles
6. **Coûts d'ordre de grandeur** — facturation à la requête par défaut : vCPU-s + GiB-s pendant
   les requêtes, le démarrage et l'arrêt, plus un tarif par million de requêtes, avec palier gratuit
   mensuel ; l'option « à l'instance » facture toute la vie de l'instance ; piège :
   `--min-instances > 0` transforme le service en coût FIXE permanent (au tarif d'inactivité réduit
   en facturation à la requête, au tarif plein en facturation à l'instance) — à réserver à la prod,
   jamais au staging. Corrigé le 06/12/2026, voir la relecture ci-dessous.
   Source : https://cloud.google.com/run/pricing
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

## Relecture du 06/12/2026 — points 1 à 6 (TF-2749, reprise au lot h4)

Les points 1 à 5 sont relus le 06/12/2026 sur quatre pages de la documentation de Cloud Run. Le point 6 est
relu le même jour dans un second temps (lot i4) : la page des prix, arrivée tronquée par l'outil de lecture,
est lue par téléchargement direct de son HTML.
Les adresses `https://cloud.google.com/run/docs/…` citées aux points 1 à 5 répondent 301 vers
`https://docs.cloud.google.com/run/docs/…` (mesuré le 06/12/2026) ; la page des prix fait le chemin inverse.

Sources lues le 06/12/2026 entre 18:11 et 18:44 (aucune date de mise à jour affichée) :
- https://docs.cloud.google.com/run/docs/deploying ;
- https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration ;
- https://docs.cloud.google.com/run/docs/configuring/healthchecks ;
- https://docs.cloud.google.com/run/docs/reference/iam/roles ;
- https://cloud.google.com/run/pricing (arrivée tronquée deux fois par l'outil de lecture, à 18:13 en anglais et à 18:36 en français, titre seul ; relue au second temps, ci-dessous).

Sources du point 6, lues le 06/12/2026 entre 19:49 et 19:52 par téléchargement direct (`curl`, 3,2 Mo de HTML
pour la page des prix, texte extrait ; l'outil de lecture rendait le titre seul) :
- https://cloud.google.com/run/pricing (aucune date de mise à jour affichée ; `docs.cloud.google.com/run/pricing`
  répond 301 vers elle) ;
- https://docs.cloud.google.com/run/docs/configuring/billing-settings (« Last updated 2026-12-05 UTC ») ;
- https://docs.cloud.google.com/run/docs/configuring/min-instances (« Last updated 2026-12-05 UTC ») ;
- https://docs.cloud.google.com/run/docs/configuring/healthchecks (« Last updated 2026-12-05 UTC », relue pour sa
  seule rubrique de facturation).

- **Point 1 confirmé.** La page de déploiement ne traite que des services, et la région se pose à chaque
    déploiement qui sort de la région par défaut : `gcloud run deploy SERVICE --region REGION`.
- **Points 2 et 4 confirmés, avec une nuance.** `gcloud run deploy myservice --image IMAGE_URL --no-traffic
    --tag TAG_NAME` ; l'URL d'étiquette a la forme `https://green---myservice-abcdef.a.run.app` (« The URL
    starts with the tag name you provided ») ; bascule par `gcloud run services update-traffic SERVICE
    --to-latest`, retour par `--to-revisions REVISION=100`. La plateforme ne protège pas l'histoire : « You
    can delete a revision that is not serving traffic (0% allocation), even if it has an assigned tag ». La
    conservation des révisions saines du point 4 est une règle d'exploitation à tenir, pas une garde.
- **Complément au point 3 — trois sondes, et une sonde de démarrage posée d'office.** La page décrit
    startup, liveness et readiness (« Readiness probes determine when an instance in your Cloud Run service
    should serve traffic »). Sans sonde de démarrage, « Cloud Run automatically configures a TCP startup
    probe » (`timeoutSeconds: 240`, `periodSeconds: 240`, `failureThreshold: 1`) : une application lente
    n'est tuée qu'au-delà de 240 s sans écoute. Une liveness en échec arrête le conteneur par `SIGKILL`, et
    les requêtes en cours reçoivent 503.
- **Révision du point 5 — `roles/run.developer` suffit à déployer.** La page liste pour le compte de
    déploiement « Cloud Run Developer » (`roles/run.developer`) sur le service, « Artifact Registry Reader »
    (`roles/artifactregistry.reader`) sur le dépôt d'images et « Service Account User »
    (`roles/iam.serviceAccountUser`) sur l'identité du service ; elle ne nomme pas `roles/run.admin`.
    « By default, the service identity is the Compute Engine default service account. However, Google
    recommends using a user-managed service account with the most minimal set of permissions » confirme la
    seconde moitié du point.
- **Révision du point 6 — deux régimes de facturation, un tarif par requête, un palier gratuit qui change
    avec le régime.** La page des réglages en compte deux : « Request-based billing (default): Cloud Run
    service instances are only charged when they process requests, when they start, and when they shut
    down » et « Instance-based billing : Cloud Run service instances are charged for the entire lifecycle of
    each instance, even when there are no incoming requests ». La page des prix ajoute au premier un tarif
    « Requests (per 1,000,000) » de 0,40 USD, que le point omettait. Palier gratuit mensuel, « based on
    us-central1 » : requête, 180 000 vCPU-s, 360 000 GiB-s et 2 millions de requêtes ; instance, 240 000 vCPU-s
    et 450 000 GiB-s. Il « is aggregated across projects by billing account and resets every month » : le
    staging et la prod d'un même compte de facturation le partagent. Tarifs lus, colonne par défaut, région
    Iowa (`us-central1`) : requête, 0,000024 USD par vCPU-s et 0,0000025 par GiB-s en temps actif ; instance,
    0,000018 et 0,000002. Les régions `europe-west1` et `europe-west9` du point 1 sont classées « Tier 1 »
    comme `us-central1` ; leurs tarifs propres ne figurent pas dans le HTML servi (le sélecteur de région est
    un script), d'où leur égalité aux précédents en inférence, non lue. Un exemple de la page, en
    `europe-west1`, facturation à la requête, 10 millions de requêtes par mois, 1 vCPU, 512 MiB, 20 requêtes
    simultanées : 13,69 USD, ou 18,91 sans le palier gratuit.
- **Révision du point 6 — `--min-instances > 0` reste un coût fixe, au tarif d'inactivité en facturation à la
    requête.** Page des instances minimales : « For request-based billing, you are billed at a lower rate
    when instances are idle and waiting to process requests. If min instances is set to 0, you are not billed
    when instances are idle » ; en facturation à l'instance, « you are billed the default rate for the entire
    instance lifecycle ». Tarif d'inactivité lu (`us-central1`) : 0,0000025 USD par vCPU-s, contre 0,000024
    en temps actif, et 0,0000025 par GiB-s. Ordre de grandeur, calculé ici et absent de la page, palier
    gratuit non déduit : une instance minimale de 1 vCPU et 0,5 GiB sur 730 h (2 628 000 s) coûte environ
    9,86 USD par mois en inactivité à la requête, environ 49,93 USD au tarif d'instance. La règle « jamais au
    staging » tient : à zéro, en facturation à la requête, la page ne facture pas l'inactivité.
- **Complément aux points 2 et 6 — une étiquette de trafic garde sa révision en marche si l'instance minimale
    est posée sur la révision.** « Having revision-level minimum instances and traffic tags configured means
    that all tagged revisions are started and then kept active, even when there are no incoming requests. To
    avoid incurring billing costs for tagged revisions, use service-level minimum instances or remove tags on
    revisions when you don't need them anymore. » L'étiquette `candidat` du point 2 se retire donc après le
    smoke test quand l'instance minimale est au niveau révision.
- **Non résolu — les sondes du point 3 et le régime de facturation.** La page des réglages écrit : « If you
    use healthcheck probes, you must use instance-based billing for every probe. See container healthcheck
    probes for billing details. » La page des sondes écrit : « CPU is always allocated when probes run. All
    probes are billed for CPU and memory usage consumption, but there is no request-based charge. » Les deux
    phrases ne disent pas si poser une sonde fait passer un service en facturation à l'instance. Aucun
    déploiement n'a été joué ; tant qu'il manque, le point 6 ne chiffre pas l'effet des sondes.

### Historique

- Point 5, énoncé remplacé le 06/12/2026 : « identité de déploiement : `roles/run.admin` +
  `roles/iam.serviceAccountUser` (sur le SA runtime) + `roles/artifactregistry.reader` ». Remplacé par
  `roles/run.developer` à la place de `roles/run.admin` (page des rôles lue le 06/12/2026).
- Point 6, énoncé précisé le 06/12/2026 : « facturation à la requête (vCPU-s + GiB-s) avec palier gratuit ;
  piège : `--min-instances > 0` transforme le service en coût FIXE permanent ». Précisé : tarif par million de
  requêtes ajouté, régime « à l'instance » nommé, coût fixe au tarif d'inactivité réduit en facturation à la
  requête (pages des prix, des réglages de facturation et des instances minimales lues le 06/12/2026).

7. **Réglages de sécurité de la plateforme** — registre du pilot lu le 06/11/2026 (copie de l'étude
   « Sécurité par défaut de bout en bout » 20261106a) : `references/REGLAGES-SURS-PAR-DEFAUT.json` du pilot
   n'inscrit aucun réglage pour GCP. Un réglage inscrit plus tard se classe ici, **défaut** (appliqué à la
   création, relu à chaque livraison) ou **décision** (posé au cadrage, écart accepté consigné) ; sans ce
   classement, `scripts/oracle-reglages-corpus.mjs` rend ce corpus rouge.
