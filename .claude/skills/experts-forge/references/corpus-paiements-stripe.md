---
sources:
  - https://docs.stripe.com/payments/place-a-hold-on-a-payment-method (lue le 2026-12-05 entre 15:40 et 15:45, version française servie par le site, aucune date de mise à jour affichée sur la page)
  - https://docs.stripe.com/payments/extended-authorization?platform=web&ui=elements (lue le 2026-12-05 entre 15:40 et 15:45, version française, aucune date de mise à jour affichée ; la section « Modifications récentes de la disponibilité » date ses deux derniers changements de septembre 2023)
  - https://wiki.beds24.com/index.php/Stripe (lue le 2026-12-05 entre 15:40 et 15:45, « This page was last edited on 15 October 2025, at 09:16 »)
  - https://wiki.beds24.com/index.php/Auto_Actions (lue le 2026-12-05 entre 15:40 et 15:45, « This page was last edited on 9 September 2026, at 06:32 »)
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-114 et C-115 de Produit-02 (sites A et B), lus le 2026-12-05 ; ce sont des constats d'un produit, pas des pages de l'éditeur
---

# Corpus paiements-stripe — checklist propre (05/12/2026)

Constitué le 05/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-paiements-stripe.md` (figée
à 15:41:03 par une session neuve sans outil, avant toute rédaction du présent fichier). Chaque fait
vient d'une page de `docs.stripe.com` lue ce jour-là ; le site a servi la version française, et les
phrases entre guillemets sont des citations de cette version. Ces pages n'affichent aucune date de mise
à jour : la date de lecture fait foi, et Stripe prévient que les règles des réseaux « peuvent changer
sans préavis ». Un fait qui ne vient que d'un produit est marqué « constat d'un produit, non relu à la
source ». Périmètre : paiements par carte en ligne, autorisation et capture séparées, cautions et
empreintes. Hors périmètre : abonnements, Connect, paiements par TPE (Terminal), litiges.

1. **Une empreinte en ligne tient 7 jours, et 5 chez Visa quand le marchand l'initie.**
   - Tableau des transactions sans présentation de la carte : Visa, « 5 jours » pour une transaction
     initiée par le marchand (MIT) et « 7 jours » pour une transaction initiée par le client (CIT) ;
     Mastercard, American Express et Discover, 7 jours dans les deux cas. Pour Visa en MIT, « La fenêtre
     d'autorisation exacte est de 4 jours et 18 heures, afin de laisser du temps pour les processus de
     compensation ».
   - Le classement MIT ou CIT se fait « sur des signaux de participation des titulaires de la carte, et
     pas uniquement sur des paramètres API comme off_session » : un paiement `off_session: true` avec CVC
     peut être classé CIT.
   - À l'échéance : « la mise en réserve des fonds est levée et le paiement passe à l'état `canceled` ».
   - La date de fin d'une empreinte donnée se lit sur le paiement :
     `payment_method_details.card.capture_before`.
   - Conséquence de méthode : une empreinte posée par un automate sans le client (veille de l'arrivée,
     renouvellement) est une MIT ; sur une carte Visa elle tombe au bout de 4 jours et 18 heures.
     Source : page « Bloquer une somme d'argent sur un moyen de paiement ».

2. **L'autorisation prolongée (jusqu'à 30 jours) exige le client présent et la tarification IC+.**
   - « La fenêtre d'autorisation prolongée ne s'applique qu'aux transactions initiées par le client. »
     Une empreinte posée sans le client n'est donc jamais prolongée, quel que soit le contrat.
   - « Les autorisations prolongées fait partie des fonctionnalités que nous proposons aux clients qui
     utilisent la tarification IC+ » ; avec une autre tarification, il faut passer par le support.
   - Réseaux : Visa, Mastercard (hors Maestro et Cirrus), American Express, Discover seulement ; pas
     pour un paiement Link intégré comme moyen de paiement (`payment_method.type` = `link`).
   - Durées par réseau et catégorie : Visa, « Hôtel, hébergement, location de véhicule et croisiériste »
     et « Toutes les autres catégories de marchand », 30 jours (fenêtre exacte de 29 jours et 18 heures) ;
     « Pour les autres catégories de marchands, Stripe facture des frais supplémentaires de 0,08 % par
     transaction » ; Mastercard, toutes catégories ; American Express, « Hébergement et location de
     véhicules », 30 jours, mais « vous devez capturer les fonds autorisés au plus tard à la fin du séjour
     ou de la location » ; Discover, une liste qui comprend l'hôtellerie et l'hébergement.
   - Demande : `payment_method_options[card][request_extended_authorization]=if_available` avec
     `capture_method=manual`. Contrôle : `extended_authorization.status` (`enabled` ou `disabled`) sur le
     paiement, et `capture_before`. « La période de validité ne change pas une fois le PaymentIntent
     confirmé. »
   - Règle de réseau : « pour de nombreux réseaux, les périodes de validité prolongée sont réservées aux
     cas où vous ne connaissez pas le montant final que vous capturerez au moment de l'autorisation ».
   - Historique écrit par la page : en septembre 2023, la durée Visa est passée de 31 à 30 jours.
     Source : page « Bloquer une somme sur une carte de paiement en ligne pour une période prolongée ».

3. **Capturer, capturer en partie, annuler.**
   - Autorisée, l'intention passe à `requires_capture` ; la capture prend tout par défaut, ou
     `amount_to_capture`. « Une capture partielle libère automatiquement le montant restant. »
   - « vous ne pouvez effectuer qu'une seule capture sur un paiement autorisé pour la plupart des
     transactions » : un dégât constaté en deux temps ne se capture pas en deux fois sur la même
     empreinte.
   - Annuler l'autorisation, c'est annuler le PaymentIntent. L'événement
     `payment_intent.amount_capturable_updated` signale une autorisation aboutie.
   - La capture automatique avant échéance (`capture_method=automatic_delayed`, environ 6 heures avant
     l'expiration, `capture_by`) est en « Private preview » : ne pas la mettre dans un plan sans accès
     obtenu.
   - « Les relevés de carte bancaire de certains émetteurs […] ne permettent pas de distinguer les
     autorisations et les paiements capturés » : un libellé de relevé clair limite les contestations.
     Source : page « Bloquer une somme d'argent sur un moyen de paiement ».

4. **Ce que le wiki de Beds24 affirme et que Stripe ne confirme pas.**
   - La page Stripe du wiki Beds24 (dernière modification le 15/10/2025) donne « Visa 31 days (Japan 7
     days) », « Mastercard 30 days », « Discover 30 days », « American Express 7 days », et écrit : « The
     extended authorization period beyond 7 days may only be available if your Stripe account business
     type is for a "hotel" or "lodging" ».
   - La page Auto Actions du même wiki (09/09/2026) écrit : « Capture of the payment is only held by
     Stripe for 7 days ».
   - Les pages de Stripe lues le même jour disent autre chose : Visa à 30 jours depuis septembre 2023, et
     seulement en autorisation prolongée ; prolongation réservée au client présent et à la tarification
     IC+ ; Mastercard toutes catégories ; American Express à 30 jours pour l'hébergement (§2).
   - Ce qui fait foi pour un paiement donné : Stripe recommande « de toujours utiliser le champ
     capture_before pour confirmer la période de validité applicable ». Un plan de caution ne recopie
     aucun tableau de durées, ni celui de Beds24, ni celui de ce corpus : il lit `capture_before`.
   - Autres phrases du wiki Beds24 : « To authorize the card for later capture set "Capture" = No » ;
     « You can only charge a virtual card for a booking if your merchant code category (MCC) is relating
     to accommodation » ; « Do not use API keys to connect in live mode, Stripe considers this insecure
     and will limit functionality ».

5. **Constats d'un produit, non relus à la source (à vérifier).**
   - C-115 (Produit-02, site B, 20/11/2026, fait constaté) : sur 6 cartes, 2 empreintes tiennent 7 jours
     et 4 en tiennent 30 ; l'autorisation étendue est indisponible sur 100 paiements sur 100 ;
     l'annulation d'un PaymentIntent répond 403 à une clé restreinte sans droit d'écriture sur les
     PaymentIntents. Lecture contre §1 et §2 : les 100 refus sur 100 sont compatibles avec les deux
     conditions de la page (empreintes posées sans le client, ou tarification autre qu'IC+) ; les
     30 jours sans prolongation ne sont expliqués par aucune page lue : cause inconnue, à mesurer par
     `capture_before` et `extended_authorization.status` sur les paiements concernés.
   - C-114 (Produit-02, site A, 22/09/2026, affirmation) : plus de 7 jours seulement pour une activité
     « hôtel » ou « hébergement ». C'est la phrase du wiki Beds24 (§4) ; les pages de Stripe ouvrent la
     prolongation Visa à toutes les catégories, avec 0,08 % de frais hors hébergement.
   - La page des clés restreintes de Stripe n'a pas été lue : le droit exact qu'exige l'annulation est à
     vérifier sur la documentation des clés avant de créer la clé d'un automate.

Frontière du corpus : le paramétrage de Beds24 (actions automatiques, moteur, API) relève du corpus
`corpus-channel-manager-beds24.md` ; le régime fiscal et les obligations d'un meublé relèvent de
`corpus-hebergement-touristique.md`. Aucun conseil juridique sur la conformité aux règles des réseaux,
que Stripe laisse au marchand.
