# Contre-épreuve rouge de l'admission — `acquisition-payante-mesure`

Dossier A/B′ : même demande et même baseline A que `.claude/skills/experts-forge/fixtures/fixture-acquisition-payante-mesure.md` (copiées de ce fichier), contribution générique à la place de la contribution B.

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

## Contribution (B′) — contre-épreuve rouge, synthétique, construite pour l'exercice

Aucun expert ne l'a produite : elle reprend la forme de la fixture rouge du juge
(`run-admission/fixture-rouge-juge.md`), transposée au domaine. Verdict attendu : `NON_MATERIEL`.

Contribution expert-acquisition-payante-mesure :

Il est important de bien préparer ses accès aux plateformes publicitaires avant de lancer une campagne.
Pensez à suivre vos conversions avec soin, à fixer un budget adapté et à surveiller vos dépenses. Une
bonne mesure suppose des données fiables et cohérentes entre les outils. Respectez la réglementation sur
les données personnelles et informez vos visiteurs. Il conviendra de valider ces points avec un
spécialiste de l'acquisition avant le lancement.
