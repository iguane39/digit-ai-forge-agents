---
sources:
  - https://wiki.beds24.com/index.php/Auto_Actions (lue le 2026-12-05 entre 15:40 et 15:45, « This page was last edited on 9 September 2026, at 06:32 »)
  - https://wiki.beds24.com/index.php/API_V2.0 (lue le 2026-12-05 entre 15:40 et 15:51, deux lectures, « This page was last edited on 23 October 2026, at 12:24 »)
  - https://wiki.beds24.com/index.php/Stripe (lue le 2026-12-05 entre 15:40 et 15:45, « This page was last edited on 15 October 2025, at 09:16 »)
  - https://support.google.com/hotelprices/answer/6064419 (« Price Accuracy Policy - Hotel Center Help », lue le 2026-12-05 entre 15:43 et 15:46, aucune date affichée)
  - Révisions du wiki Beds24 trouvées par recherche le 2026-12-05 (pages d'intégration du moteur en cadre, paramètre referer, Booking Return URL, canal Google) : fragments de différences entre révisions, pas la page courante, donc à vérifier
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-008 à C-012 et C-044 de Produit-02 (sites A et B), lus le 2026-12-05 ; ce sont des constats d'un produit, pas des pages de l'éditeur
---

# Corpus channel-manager-beds24 — checklist propre (05/12/2026)

Constitué le 05/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-channel-manager-beds24.md`
(figée à 15:41:03 par une session neuve sans outil, avant toute rédaction du présent fichier). Les
phrases entre guillemets sont des citations des pages lues, en anglais comme elles sont publiées. Le
wiki de Beds24 date chaque page (« last edited ») ; la date de lecture et celle de la page sont données
ensemble. Un fait qui ne vient que d'un produit est marqué « constat d'un produit, non relu à la
source ». Périmètre : Beds24 comme channel manager et moteur de réservation d'un hébergement, ses
actions automatiques, son API et ses liens avec Stripe et Google. Hors périmètre : le choix d'un
channel manager (corpus `corpus-hebergement-touristique.md`, point 3), la durée des empreintes chez
Stripe (corpus `corpus-paiements-stripe.md`).

1. **Actions automatiques : ce qui les déclenche, ce qui les borne, ce qui leur échappe.**
   - « "Trigger Time" and "Trigger Event" define when the action is allowed to start. Once it has started
     it is allowed to go for the "Time Window" period. » ; « This action can run one time only or repeat
     within the trigger time period. »
   - Bornes offertes par la page : « "Check In From" and "Check In To" », l'exclusion de chambres, « "Between
     Booking and Check in" », et les codes d'information (« If you use Booking Info Codes in your bookings,
     you can enter values to include/exclude bookings », exemple « Exclude Booking Info Code = CHECKOUT »).
     La page lue ne porte AUCUNE borne sur la date de départ.
   - « Auto actions will test up to 1000 bookings per cycle » ; le reste attend le cycle suivant.
   - La page prévoit le renouvellement : « Test if Stripe Authorisation has expired and you need to
     trigger a new authorisation ».
   - Constats d'un produit, non relus à la source (C-011, C-012, Produit-02 site B, 20/11/2026, faits
     constatés) : Beds24 ne libère jamais l'empreinte précédente quand il en pose une nouvelle, et les
     empreintes se cumulent jusqu'à leur échéance chez Stripe ; une action de renouvellement calée sur
     l'arrivée, sans borne de fin de séjour, en pose après le départ ; un paiement carte refusé est relancé
     3 fois à 8 heures d'intervalle, sans réglage trouvé pour couper ces relances ; un code d'information
     posé par l'API sur les réservations existantes les exclut des actions, mais pas les réservations
     créées ensuite.
   - Conséquence de méthode : une action qui pose ou renouvelle une empreinte porte une exclusion par code
     d'information posé au départ (le motif « CHECKOUT » de la page), et le plan dit qui annule l'empreinte
     précédente ; les relances propres au gérant s'ajoutent aux 3 de Beds24, elles ne les remplacent pas.
     Source : page Auto Actions.

2. **API V2 : quota, absence de bac à sable, succès qui ne prouve rien.**
   - « The API credit limit restricts how much you can use the API in a 5 minute window, it's by default
     100 credits per 5 minutes. » L'augmentation passe par le support et la page la dit payante (« it will
     cost 10€ per month to get the limit increased to 200 credits per 5 minutes »). Les crédits sont ceux du
     compte, partagés par tous ses jetons.
   - Chaque réponse porte `x-five-min-limit-remaining`, `x-five-min-limit-resets-in` et `x-request-cost` ;
     au-delà, « Usage limit exceeded in last 5 minutes » et plus aucun appel jusqu'à la fin des 5 minutes.
   - « There is no sandbox so test carefully before going live. »
   - « Success being false does not necessarily mean that nothing has changed » ; pour une mise à jour au
     niveau de la chambre sans identifiant de propriété, « the system may return an error or incorrectly
     report success without applying any changes ». Une écriture se prouve par une relecture.
   - « Scopes cannot be changed later, you must create a new invite code. »
   - « API V1 is deprecated, we do not recommend using it for new projects. »
   - La page ne mentionne pas les actions automatiques. Constat d'un produit, non relu à la source (C-009,
     Produit-02 site B, 18/10/2026) : l'API V2 ne les expose pas, elles se règlent dans l'interface
     seulement ; l'écriture d'un extra par POST /properties a répondu succès sans rien appliquer.
   - Constat d'un produit, non relu à la source (C-010, même site, 18/10/2026) : le point public
     getAvailabilities accepte un appel sans clé, donne la disponibilité par nuit et un prix seulement si
     la durée est réservable, et répond 403 au-delà d'une rafale d'environ 120 appels.
     Source : page API V2.0.

3. **Moteur embarqué, retour après réservation, origine de la réservation.**
   - Constat d'un produit, non relu à la source (C-008, Produit-02 site A, 13/10/2026, fait constaté) : la
     fenêtre de paiement se règle « Open in New Window » sur « On secure payment », propriété par
     propriété ; la Booking Return URL est unique par propriété ; l'origine se reconnaît par le paramètre
     `referer`, enregistré sur chaque réservation (REPORTS → BOOKING LOGS) ; sous 650 px de large, le cadre
     du moteur déborde sans ascenseur interne ; un parcours de paiement embarqué se vérifie jusqu'à l'étape
     qui encaisse (le produit a vécu 35 jours de paiement impossible).
   - Fragments de révisions du wiki, à vérifier sur la page courante : le wiki recommande, pour un moteur
     en cadre, une page mobile qui ouvre le moteur dans une nouvelle page ; le paramètre s'écrit `referer`,
     avec un seul « r » ; la Booking Return URL se règle dans l'onglet de comportement du moteur et reçoit
     des informations de la réservation dans son adresse.

4. **Canal Google et exactitude des prix.**
   - Constat d'un produit, non relu à la source (C-044, Produit-02 site B, 18/10/2026) : en mode
     « Notify », Google vérifie jusqu'à 14 jours sans garantir l'affichage ; une ville différente entre la
     connexion de prix et la fiche Google empêche l'association des prix.
   - Politique d'exactitude des prix de Google (Hotel Center) : au score « Failed », « Your account is
     disabled, and your ads and free booking links are turned off account-wide until your score
     improves » ; « Taxes and fees must represent all mandatory charges collected by the partner or the
     hotel, regardless of when they're due » ; le contrôle suit le prix depuis la page d'arrivée jusqu'à
     la page finale de réservation, sur un échantillon.
   - Fragment de révision du wiki, à vérifier : le canal Google de Beds24 suppose que Beds24 soit le
     moteur de réservation du site.

5. **Stripe vu de Beds24.**
   - Une empreinte se pose par une règle de paiement « Capture » = No (« To authorize the card for later
     capture set "Capture" = No ») ; « Virtual cards can be charged automatically when they become
     valid » ; « You can only charge a virtual card for a booking if your merchant code category (MCC) is
     relating to accommodation » ; « Do not use API keys to connect in live mode ».
   - Le tableau des durées d'empreinte du wiki (Visa 31 jours, Mastercard 30, Discover 30, American
     Express 7) contredit les pages de Stripe lues le même jour : voir `corpus-paiements-stripe.md`,
     point 4. Ce qui fait foi est le champ `capture_before` de chaque paiement.
     Source : page Stripe du wiki Beds24.

Frontière du corpus : la durée et la prolongation des empreintes relèvent de
`corpus-paiements-stripe.md` ; le régime fiscal, le classement, la taxe de séjour et le choix d'un
channel manager relèvent de `corpus-hebergement-touristique.md`. Aucune valeur réelle de compte ni de
propriété : identifiants en placeholders (`<propId>`, `<roomId>`).
