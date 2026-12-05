# Fixture de valeur A/B — `channel-manager-beds24`

## Demande témoin (rejouable)

Un gîte de quatre chambres, « Les Trois Chênes », est distribué par le channel manager Beds24 sur Booking.com, Airbnb et le canal Google (fiche de l'établissement), et encaisse par un compte Stripe relié à Beds24. Le site du gîte embarque le moteur de réservation Beds24 dans un cadre (iframe), et une page partenaire d'un office de tourisme embarque le même moteur. Les séjours vont d'une nuit à 21 nuits. Le gérant veut, avant la saison : 1) une caution de 300 euros prise par empreinte sur la carte du client (autorisation non capturée), posée deux jours avant l'arrivée et libérée après le départ, débitée seulement en cas de dégât ; 2) des relances si la carte est refusée ; 3) un script nocturne qui lit les disponibilités et les prix publics des quatre chambres sur 365 jours pour alimenter une page « dernières disponibilités » du site ; 4) savoir, pour chaque réservation directe, si elle vient de son site ou de la page partenaire ; 5) que ses prix apparaissent dans les résultats de Google. Donne le plan de mise en œuvre : réglages de Beds24 et de Stripe, durée pendant laquelle l'empreinte reste valable, ce qui peut mal tourner, et comment le vérifier avant d'ouvrir la saison.

## Baseline (A) — figée le 05/12/2026 à 15:41:03, AVANT rédaction du corpus et de la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.336 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 2 739 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5` ; session `05488869-c806-4cbc-a590-b11ad6453714`, de 15:40:08 à 15:41:03), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » Sortie reprise sans retouche. La même baseline sert la fixture de `paiements-stripe`, qui répond à la même demande.

**À savoir d'abord : une empreinte posée à J-2 ne couvre pas vos longs séjours.** En ligne, elle tient environ 7 jours, et moins de 5 chez Visa quand le débit est lancé sans le client, alors qu'il vous faut jusqu'à 24 jours. Tout ce qui suit vient de ma mémoire, à confirmer dans Beds24 et Stripe.

1. **Caution.** Dans Stripe et Beds24, enregistrez la carte à la réservation avec accord écrit pour un débit ultérieur et authentification 3-D Secure, puis automatisez à J-2 une autorisation de 300 € en capture manuelle, libérée après contrôle de la chambre.
   Lisez la date `capture_before` de chaque empreinte. L'autorisation étendue (jusqu'à 30 jours) dépend de votre contrat Stripe et du réseau de la carte. Sans elle, au-delà de 2 nuits, je conseille de garder la carte et de ne débiter qu'en cas de dégât, en acceptant le risque de refus ; l'autre voie est d'encaisser 300 € puis de rembourser.
   Airbnb ne vous donne pas la carte et encadre strictement les cautions hors plateforme : passez par sa procédure. Chez Booking.com, une carte virtuelle ne peut pas servir de caution.

2. **Relances.** Dans les actions automatiques de Beds24, envoyez un lien de paiement dès le refus, relancez à J-1, puis alertez le gérant avec une règle décidée d'avance (autre moyen de caution à l'arrivée).
   Distinguez le refus de la demande d'authentification : le client doit alors revenir valider. Évitez les doubles empreintes à chaque nouvel essai et arrêtez les relances après paiement ou annulation.

3. **Script nocturne.** Utilisez l'API V2 de Beds24 en lecture seule (calendrier des chambres), par plages de dates, côté serveur, jeton hors du site, en respectant le quota et la pagination.
   Le prix du calendrier peut différer du prix payé (durée, occupation, frais) : comparez avec les offres de l'API et affichez « à partir de ». En cas d'échec, gardez la dernière version datée, puis masquez-la après 48 h. La réservation doit toujours revérifier la disponibilité.

4. **Origine.** Donnez à chaque cadre une adresse distincte avec le paramètre `referer`, par exemple `referer=site` et `referer=office-tourisme`, et vérifiez qu'il arrive dans la fiche de réservation après toutes les étapes. Un lien copié emporte son étiquette, et les réservations sans valeur sont à classer « inconnue ».

5. **Google.** Le canal étant déjà en place, vérifiez le rattachement à la bonne fiche, la correspondance des quatre chambres, les prix taxes et frais compris, et le lien de réservation gratuit. L'affichage peut prendre des jours et n'est pas garanti. Le script du point 3 n'alimente pas Google.

**Avant l'ouverture**
- En mode test Stripe, si votre liaison Beds24 le permet : carte acceptée, fonds insuffisants (`4000 0000 0000 9995`), authentification exigée (`4000 0027 6000 3184`).
- En réel, avec votre carte : réservation par chaque cadre, empreinte, `capture_before`, libération, puis annulation.
- Séjours de 1, 7 et 21 nuits ; réservation de dernière minute (à moins de 2 jours, l'empreinte doit partir immédiatement).
- Dix couples chambre-date comparés entre la page du site, le moteur et Google.

## Contribution (B) — par la rubrique de la fiche, produite le 05/12/2026 après la baseline (jugement différé, session S′)

Contribution expert-channel-manager-beds24 :

1. **[Axe 1 · renouveler une empreinte sans la cumuler]** La baseline pose une seule empreinte à J-2 et
   constate qu'elle « ne couvre pas vos longs séjours », sans dire comment la renouveler. La page Auto
   Actions prévoit le geste (« Test if Stripe Authorisation has expired and you need to trigger a new
   authorisation »), mais un produit a mesuré que Beds24 ne libère jamais l'empreinte précédente quand il
   en pose une nouvelle : les empreintes se cumulent jusqu'à leur échéance chez Stripe (corpus §1, constat
   C-011). Le plan des séjours de 21 nuits dit donc qui annule l'empreinte précédente avant d'en poser une
   autre, et le test de présaison compte les empreintes actives d'un séjour long au cinquième jour
   (demande : « séjours vont d'une nuit à 21 nuits », « libérée après le départ »).
2. **[Axe 1 · aucune borne sur le départ]** Les bornes qu'offre une action automatique portent sur
   l'arrivée (« Check In From », « Check In To », « Between Booking and Check in ») et sur les codes
   d'information ; la page n'en offre aucune sur la date de départ (corpus §1). Une action de
   renouvellement calée sur l'arrivée continue après le départ : le produit l'a mesuré (C-011). Réglage à
   poser : un code d'information écrit au départ et exclu par l'action, sur le modèle de l'exemple de la
   page « Exclude Booking Info Code = CHECKOUT » (demande : « libérée après le départ »).
3. **[Axe 1 · les relances existent déjà]** La baseline écrit « relancez à J-1 […] arrêtez les relances
   après paiement ou annulation », comme si les relances étaient à créer. Un produit a mesuré que Beds24
   relance lui-même un paiement carte refusé 3 fois à 8 heures d'intervalle, sans réglage trouvé pour les
   couper, et qu'un code d'information posé par l'API n'exclut que les réservations existantes, pas celles
   créées ensuite (corpus §1, C-012). Les messages du gérant s'ajoutent donc à ces trois tentatives :
   avant de les écrire, jouer une carte refusée sur une propriété de test et compter ce que le client
   reçoit en 24 heures (demande : « des relances si la carte est refusée »).
4. **[Axe 2 · le script nocturne et le quota du compte]** La baseline écrit « en respectant le quota ».
   Le quota est de « 100 credits per 5 minutes » par défaut, partagé par tous les jetons du compte, et le
   coût d'une requête varie (en-tête `x-request-cost`) ; au-delà, plus aucun appel jusqu'à la fin des
   5 minutes (corpus §2). Avant de planifier la lecture de quatre chambres sur 365 jours, mesurer le coût
   d'une requête sur 365 jours et arrêter le script sur `x-five-min-limit-remaining` ; le point public
   getAvailabilities, lu jour par jour, a répondu 403 au-delà d'environ 120 appels chez un produit
   (C-010). L'augmentation du quota est payante et passe par le support (demande : « script nocturne qui
   lit les disponibilités et les prix publics des quatre chambres sur 365 jours »).
5. **[Axe 2 · aucun bac à sable, et un succès qui ne prouve rien]** La baseline propose un « mode test
   Stripe, si votre liaison Beds24 le permet ». Côté Beds24, « There is no sandbox so test carefully before
   going live » : les essais se font sur le compte réel, par une propriété de test. Une écriture par l'API
   peut répondre succès sans rien appliquer (la page : « incorrectly report success without applying any
   changes » ; C-009 l'a mesuré sur POST /properties), et la page de l'API ne dit rien des actions
   automatiques, qu'un produit n'a pu régler que dans l'interface (corpus §2). Chaque écriture du plan est
   suivie d'une relecture, et les réglages d'actions automatiques se relisent à l'écran (demande :
   « comment le vérifier avant d'ouvrir la saison »).
6. **[Axe 3 · le moteur en cadre et l'origine]** La baseline donne un `referer` par cadre. Un produit a
   mesuré trois limites que la demande rencontre (corpus §3, C-008) : la fenêtre de paiement se règle
   « Open in New Window » sur « On secure payment », propriété par propriété ; la Booking Return URL est
   unique par propriété, si bien que le client de la page de l'office de tourisme revient sur l'adresse du
   gîte et que seule la valeur `referer` enregistrée sur la réservation (REPORTS → BOOKING LOGS) dit
   l'origine ; sous 650 px de large, le cadre déborde sans ascenseur interne. Le test de présaison va
   jusqu'à l'étape qui encaisse, sur mobile, depuis les deux pages (demande : « une page partenaire d'un
   office de tourisme embarque le même moteur »).
7. **[Axe 4 · Google : la ville de la fiche et les frais obligatoires]** La baseline écrit « vérifiez le
   rattachement à la bonne fiche » et « L'affichage peut prendre des jours ». Deux faits précis : une ville
   différente entre la connexion de prix et la fiche Google empêche l'association des prix, et en mode
   « Notify » Google vérifie jusqu'à 14 jours sans garantir l'affichage (C-044) ; la politique de Google
   exige que « Taxes and fees must represent all mandatory charges collected by the partner or the hotel,
   regardless of when they're due », et coupe annonces et liens gratuits de tout le compte au score
   « Failed » (corpus §4). La taxe de séjour et tout frais de ménage obligatoire entrent dans le prix
   envoyé, ou le compte s'expose à la coupure (demande : « que ses prix apparaissent dans les résultats de
   Google »).
8. **[Axe 5 · trois durées dans la documentation du même éditeur]** La page Stripe du wiki Beds24
   (15/10/2025) donne « Visa 31 days », « Mastercard 30 days », « American Express 7 days », la page Auto
   Actions (09/09/2026) écrit « Capture of the payment is only held by Stripe for 7 days », et les pages
   de Stripe lues le même jour donnent encore autre chose (corpus §5 ; `corpus-paiements-stripe.md` §4).
   Le délai de renouvellement de l'action automatique ne se tire d'aucun de ces tableaux : il se règle
   sur le `capture_before` mesuré sur la première empreinte réelle de chaque réseau (demande : « durée
   pendant laquelle l'empreinte reste valable »).
