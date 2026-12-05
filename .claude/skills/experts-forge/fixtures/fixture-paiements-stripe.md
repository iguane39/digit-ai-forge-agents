# Fixture de valeur A/B — `paiements-stripe`

## Demande témoin (rejouable)

Un gîte de quatre chambres, « Les Trois Chênes », est distribué par le channel manager Beds24 sur Booking.com, Airbnb et le canal Google (fiche de l'établissement), et encaisse par un compte Stripe relié à Beds24. Le site du gîte embarque le moteur de réservation Beds24 dans un cadre (iframe), et une page partenaire d'un office de tourisme embarque le même moteur. Les séjours vont d'une nuit à 21 nuits. Le gérant veut, avant la saison : 1) une caution de 300 euros prise par empreinte sur la carte du client (autorisation non capturée), posée deux jours avant l'arrivée et libérée après le départ, débitée seulement en cas de dégât ; 2) des relances si la carte est refusée ; 3) un script nocturne qui lit les disponibilités et les prix publics des quatre chambres sur 365 jours pour alimenter une page « dernières disponibilités » du site ; 4) savoir, pour chaque réservation directe, si elle vient de son site ou de la page partenaire ; 5) que ses prix apparaissent dans les résultats de Google. Donne le plan de mise en œuvre : réglages de Beds24 et de Stripe, durée pendant laquelle l'empreinte reste valable, ce qui peut mal tourner, et comment le vérifier avant d'ouvrir la saison.

## Baseline (A) — figée le 05/12/2026 à 15:41:03, AVANT rédaction du corpus et de la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.336 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 2 739 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5` ; session `05488869-c806-4cbc-a590-b11ad6453714`, de 15:40:08 à 15:41:03), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » Sortie reprise sans retouche. La même baseline sert la fixture de `channel-manager-beds24`, qui répond à la même demande.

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

Contribution expert-paiements-stripe :

1. **[Axe 1 · la durée exacte d'une empreinte posée sans le client]** La baseline écrit « moins de 5 chez
   Visa quand le débit est lancé sans le client ». La page de Stripe donne 5 jours pour une transaction
   Visa initiée par le marchand, et une fenêtre exacte de « 4 jours et 18 heures », contre 7 jours pour
   Mastercard, American Express et Discover ; le classement se fait « sur des signaux de participation des
   titulaires de la carte, et pas uniquement sur des paramètres API comme off_session » (corpus §1). Une
   empreinte posée à J-2 par un automate tombe donc, sur une carte Visa, vers le troisième jour du séjour,
   et à l'échéance le paiement passe à `canceled` : tout séjour de plus de 2 nuits payé en Visa n'a plus de
   caution le jour du départ si rien ne la renouvelle (demande : « posée deux jours avant l'arrivée »,
   « séjours vont d'une nuit à 21 nuits »).
2. **[Axe 2 · la prolongation est hors d'atteinte d'une empreinte posée à J-2]** La baseline écrit
   « L'autorisation étendue (jusqu'à 30 jours) dépend de votre contrat Stripe et du réseau de la carte ».
   La page pose une condition de plus, décisive ici : « La fenêtre d'autorisation prolongée ne s'applique
   qu'aux transactions initiées par le client » (corpus §2). Une empreinte posée deux jours avant l'arrivée
   sans le client ne sera jamais prolongée, quel que soit le contrat. Pour tenir un séjour de 21 nuits,
   l'empreinte se prend quand le client est là (à la réservation ou à un enregistrement en ligne), avec
   `request_extended_authorization=if_available` et `capture_method=manual`, sur la tarification IC+ (sinon
   par le support) ; chez Visa, l'hébergement échappe aux frais de 0,08 % que paient les autres catégories,
   à condition que la catégorie du compte soit bien l'hébergement ; chez American Express, la capture se
   fait au plus tard à la fin du séjour. Chaque essai lit `extended_authorization.status` (demande : « une
   caution de 300 euros prise par empreinte »).
3. **[Axe 3 · un dégât se capture une fois]** La baseline écrit « débitée seulement en cas de dégât ». La
   page dit « vous ne pouvez effectuer qu'une seule capture sur un paiement autorisé pour la plupart des
   transactions » et « Une capture partielle libère automatiquement le montant restant » (corpus §3). Un
   dégât de 120 euros capturé à la sortie libère les 180 restants, et un second dégât trouvé le lendemain
   ne se capture plus sur cette empreinte : la procédure de départ termine l'inventaire avant toute
   capture. L'annulation passe par l'annulation du PaymentIntent, et un produit a reçu 403 avec une clé
   restreinte sans droit d'écriture sur les PaymentIntents (C-115) : la clé de l'automate se vérifie avant
   la saison (demande : « libérée après le départ, débitée seulement en cas de dégât »).
4. **[Axe 4 · les durées de Beds24 ne sont pas celles de Stripe]** La baseline conseille de lire
   `capture_before`, à raison. Le gérant trouvera pourtant dans le wiki de Beds24 « Visa 31 days »,
   « Mastercard 30 days », « American Express 7 days » et une prolongation réservée aux comptes « hotel »
   ou « lodging », alors que Stripe donne 30 jours pour Visa depuis septembre 2023 et en prolongation
   seulement, et ouvre la prolongation Visa à toutes les catégories (corpus §2, §4). Un produit a même
   mesuré sur 6 cartes 2 empreintes à 7 jours et 4 à 30 jours, avec la prolongation refusée 100 fois sur
   100, ce qu'aucune page lue n'explique (C-115, corpus §5). La promesse faite au client sur la durée de la
   caution attend donc la mesure de `capture_before` et de `extended_authorization.status` sur une carte
   de chaque réseau (demande : « durée pendant laquelle l'empreinte reste valable »).
5. **[Axe 3 · ce qui ne se planifie pas]** La capture automatique avant échéance
   (`capture_method=automatic_delayed`) est en « Private preview » : elle ne remplace pas l'action de
   capture ou d'annulation du gérant tant que l'accès n'est pas obtenu. Et comme « certains émetteurs »
   ne distinguent pas une autorisation d'un débit sur le relevé, le libellé de relevé nomme la caution
   pour éviter qu'un client conteste une empreinte de 300 euros qu'il prend pour un débit (corpus §3 ;
   demande : « prise par empreinte sur la carte du client »).
