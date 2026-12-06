# Fixture de valeur A/B — `acquisition-payante-mesure`

## Demande témoin (rejouable)

Un gîte de groupe de 18 couchages dans le Jura a un site vitrine, une propriété Google Analytics 4 déjà posée, une page Facebook reliée à un compte Instagram professionnel et une fiche Google Business Profile vérifiée. Son moteur de réservation renvoie le client, après paiement, vers une page de remerciement du site dont l'adresse porte la référence, le nom, le courriel et le téléphone de la réservation. Le gérant veut piloter seul sa première saison d'acquisition payante avec un script Python lancé chaque nuit sur un petit serveur : 1) créer par l'API Google Ads une campagne sur le Réseau de Recherche à 15 euros par jour, la tester avant de dépenser, puis la lancer ; 2) compter comme conversions dans Google Ads les réservations et les clics sur le numéro de téléphone, déjà mesurés comme événements dans GA4 ; 3) publier chaque semaine une publicité Facebook et Instagram par l'API de Meta, et lire par l'API les messages reçus sur la page ; 4) relever chaque mois par l'API les avis et les statistiques de la fiche Business Profile ; 5) produire un tableau mensuel : sessions par canal, conversions, coût par réservation, dépense contre budget. Donne le plan de mise en œuvre : accès et identifiants à obtenir et dans quel ordre, versions d'API, réglages, ce qui peut mal tourner, et comment le vérifier avant d'ouvrir la saison.

## Baseline (A) — figée le 06/12/2026 à 17:55:37, AVANT toute recherche, la rédaction du corpus et la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.337 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 4 647 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5`, 26 jetons ; session `f9ab5284-08aa-458f-867d-9d794cf46116`, de 17:54:46 à 17:55:37), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » passée par l'entrée standard. Sortie reprise sans retouche. La recherche à la source a commencé à 17:56, après cette baseline.

1. **Bloquant avant toute pub : l'URL de remerciement.** Nom, courriel et téléphone dans l'adresse partent dans GA4 (`page_location`) et vers Ads. C'est contraire aux règles Google et au RGPD. Il faut ne garder que la référence (ou un jeton) dans l'URL, purger les données déjà collectées dans GA4 et poser un bandeau de consentement avec Consent Mode v2.

2. **Accès, dans l'ordre des délais.** D'abord les demandes lentes, en parallèle :
   - Business Profile : formulaire d'accès API, quota à 0 tant que non approuvé.
   - Jeton développeur Google Ads : compte administrateur (MCC), accès Basic, examen de quelques jours.
   - Meta : Business Manager, app, utilisateur système avec jeton long, puis App Review et vérification d'entreprise si exigées.

   Ensuite, un projet Google Cloud avec les API activées (Ads, GA4 Data, Business Profile). Son écran de consentement doit passer en « Production », sinon le refresh token expire en 7 jours. Enfin, lier GA4 à Ads.

3. **Campagne Ads et conversions.**
   - Réglages : budget de 15 000 000 micros, Search seul (partenaires et Display décochés), langue française, zones de départ ciblées, mots clés en exact et en expression, négatifs, déclaration « contenu politique UE » exigée par l'API. Enchères « maximiser les clics » avec plafond de CPC, car il y aura trop peu de conversions pour un CPA cible.
   - Test : compte de test et `validate_only`, puis création en `PAUSED` sur le compte réel, relecture, et seulement alors activation. Google peut dépasser 15 € certains jours (jusqu'à 2×), mais reste dans environ 30,4 × 15 € par mois.
   - Conversions : la réservation est primaire, avec valeur et `transaction_id` pour dédoublonner. Le clic téléphone est secondaire, sinon le coût par réservation est faussé.

4. **Meta et Business Profile.**
   - Meta : campagne, ensemble, pub et créative toujours créés en `PAUSED`, avec `validate_only`, une limite de dépense sur le compte publicitaire et un budget total par ensemble. Permissions probables : `ads_management`, `pages_manage_posts`, `pages_read_engagement`, `pages_messaging`, `instagram_content_publish`, `instagram_manage_messages`. Risques : pub refusée, jeton expiré.
   - Business Profile : avis via l'API v4 (`accounts.locations.reviews`), statistiques via l'API Performance v1, scope `business.manage`, compte propriétaire ou gestionnaire de la fiche.
   - Versions : j'écris de mémoire et sans vérification. Google Ads sort plusieurs versions par an et retire les anciennes après environ un an. Graph/Marketing API vit environ deux ans par version. Épinglez la version dans la configuration et contrôlez-la dans la documentation avant de coder.

5. **Tableau mensuel et vérification.**
   - Sources : GA4 Data API (`sessionDefaultChannelGroup`, sessions), GAQL pour `cost_micros` et les conversions, insights Meta. Les pubs Meta portent des UTM. Coût par réservation = dépense Ads + Meta divisée par les réservations GA4 ; documentez ce choix.
   - Script : SQLite, rejouable sans doublon, journal, alerte par courriel, secrets hors dépôt.
   - Avant la saison : une vraie réservation test (remboursée) suivie dans GA4 DebugView puis dans Ads sous 24 à 48 h, un clic téléphone, l'absence de données personnelles dans les rapports, chaque API lue puis écrite en pause, et une semaine à 1 ou 2 € par jour.
   - Rien de ceci n'a été exécuté : tout reste à valider par ces essais.

## Contribution (B) — par la rubrique de la fiche, produite le 06/12/2026 après la baseline (jugement différé, session S′)

Contribution expert-acquisition-payante-mesure :

1. **[Axe 1 · le jeton développeur n'est plus la porte d'accès]** La baseline écrit « Jeton développeur
   Google Ads : compte administrateur (MCC), accès Basic, examen de quelques jours ». La page de politique
   de l'API dit « Developer tokens were sunset on September 9, 2026 », et le billet du 10/09/2026 que le
   niveau d'accès est « determined by the Google Cloud project you used to generate your OAuth
   credentials » (corpus §1). L'ordre change donc : projet Google Cloud, activation de l'API, identifiants
   OAuth de ce projet, puis demande de l'accès Explorer depuis la page Overview de l'API. Explorer suffit
   au script de nuit (« up to 2,880 operations per day on production accounts », revue automatique) ;
   Basic exige en plus la vérification de marque du projet. Sans cette demande, le projet reste en Test et
   le premier appel sur le compte réel du gîte rend `CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION` en v25 et
   au-delà (demande : « accès et identifiants à obtenir et dans quel ordre », « créer par l'API Google Ads
   une campagne »).
2. **[Axe 2 · la version à épingler se nomme]** La baseline écrit « Google Ads sort plusieurs versions par
   an et retire les anciennes après environ un an » et « contrôlez-la dans la documentation ». La table
   lue le 06/12/2026 donne la v26 « Latest » du 14/10/2026, la v26.2 du 11/11/2026, et un retrait de la
   v26 en novembre 2027 : la saison entière tient sur la v26. La v22 a disparu de la table, et un produit a
   reçu 400 `UNSUPPORTED_VERSION` en v22 le 17/10/2026 (corpus §2) : un exemple de bibliothèque copié d'un
   tutoriel de 2025 échoue dès le premier appel. Côté Meta, la table donne Graph API v26.0 (29/07/2026),
   Marketing API v25.0, et la v24.0 de la Marketing API expirée le 06/10/2026, alors que la page des jetons
   annonce une v27.0 absente de la table (corpus §7) : la version de Meta se fixe dans l'appel après
   lecture de la table (demande : « versions d'API »).
3. **[Axe 3 · une campagne éligible peut ne rien diffuser]** La baseline teste par « création en PAUSED
   sur le compte réel, relecture, et seulement alors activation », puis « une semaine à 1 ou 2 € par
   jour ». Google peut mettre le compte en pause « until you complete advertiser verification », et le
   statut met jusqu'à « 5 business days » à se mettre à jour ; un produit a vu un compte `ENABLED`, une
   campagne `SERVING` et des annonces `ELIGIBLE` ne rien diffuser pendant 24 h faute de validation
   d'identité (corpus §3, C-039). La vérification de l'annonceur se lance donc dès l'ouverture du compte,
   au moins une semaine avant la saison, et la semaine d'essai ne vaut preuve que si le rapport de l'API
   lit des impressions non nulles : les statuts ne prouvent pas la diffusion (demande : « la tester avant de
   dépenser, puis la lancer », « avant d'ouvrir la saison »).
4. **[Axe 4 · le total des sessions n'est pas la somme des canaux]** La baseline tire le tableau de « GA4
   Data API (`sessionDefaultChannelGroup`, sessions) ». GA4 estime les sessions par « HyperLogLog++ » ; un
   produit a mesuré 7 606 sessions au total contre 7 704 en somme par canal (corpus §4, C-042). Le total du
   tableau vient d'une requête sans dimension de canal, les lignes par canal d'une autre, et le coût par
   réservation se calcule sur des réservations (événements comptés exactement), jamais sur une somme de
   sessions. La requête filtre `hostName` sur le domaine du site : le même produit recevait des pages vues
   de `localhost` et d'hôtes de prévisualisation (demande : « sessions par canal, conversions, coût par
   réservation »).
5. **[Axe 4 · le canal d'une publicité Meta se joue sur son support]** La baseline dit seulement « Les
   pubs Meta portent des UTM ». Les règles des canaux sont exactes : Paid Social exige une source de la
   liste des sites sociaux ET un support qui répond à `^(.*cp.*|ppc|retargeting|paid.*)$` ; Organic Social
   prend un support `social` ; Organic Search prend tout support qui vaut exactement `organic`, quelle que
   soit la source (corpus §4). Une publicité hebdomadaire étiquetée `utm_medium=social` compte en social
   naturel, et ses euros n'ont plus de réservations en face dans le tableau par canal ; étiquetée
   `organic`, elle gonfle la recherche naturelle. Le support des publicités du script se fixe à une valeur
   qui répond à l'expression (`paid_social`, `cpc`), et la répartition se vérifie sur la première semaine
   de diffusion (demande : « publier chaque semaine une publicité Facebook et Instagram », « coût par
   réservation »).
6. **[Axe 5 · le masquage de GA4 ne protège ni le pixel ni le referer]** La baseline propose de ne garder
   que la référence dans l'URL et de « purger les données déjà collectées dans GA4 ». Le masquage de GA4 est
   un réglage du flux web, actif d'office pour les courriels sur une propriété neuve seulement, et les
   paramètres d'URL n'y sont masqués que si leurs clés sont saisies une à une ; il « does not evaluate
   HTTP-header values » et ne couvre pas le Measurement Protocol (corpus §5). Un produit a vu ces mêmes
   paramètres partir vers un outil de mesure ET vers un pixel publicitaire (C-023). La propriété du gîte
   est « déjà posée » : le masquage des courriels y est peut-être inactif, et les clés `nom`, `courriel`,
   `telephone` se saisissent comme filet ; mais le pixel de Meta lit la même adresse et n'est protégé par
   rien de GA4. Le retrait à la source, dans le moteur de réservation, est le seul remède, et il précède
   la pose du pixel (demande : « l'adresse porte la référence, le nom, le courriel et le téléphone »).
7. **[Axe 1 · Business Profile : 60 jours et un site]** La baseline écrit « Business Profile : formulaire
   d'accès API, quota à 0 tant que non approuvé ». La page des prérequis ajoute deux conditions de refus :
   une fiche « verified and active for 60+ days » et « a website representing the business listed on the
   GBP » ; l'approbation se lit à 300 requêtes par minute (corpus §6). La date de vérification de la fiche
   se relève avant de déposer le formulaire, et l'adresse du site doit figurer sur la fiche (demande : « une
   fiche Google Business Profile vérifiée », « relever chaque mois par l'API les avis et les statistiques »).
8. **[Axe 5 · Meta en mode développement ne lit pas les messages]** La baseline place l'App Review « si
   exigées ». En mode développement, « Apps in Development mode can only request permissions from role
   users », et seules les fonctions approuvées sont actives en ligne ; un produit a reçu 403 sur les
   conversations de la Page (#200) et sur Instagram (#230), et n'a créé aucune publicité par l'API, en mode
   développement (corpus §7, C-046, non relu à la source). L'App Review des permissions de messagerie et de
   publicité est donc un prérequis daté du calendrier, et l'essai se fait sur la Page réelle avec ces codes
   d'erreur attendus en cas d'échec. Une permission inutilisée pendant 90 jours « may expire » : un relevé
   des messages qui ne tourne qu'en saison la perd à la saison suivante (demande : « lire par l'API les
   messages reçus sur la page », « chaque semaine »).
