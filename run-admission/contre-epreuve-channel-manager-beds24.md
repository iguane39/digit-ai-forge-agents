# Contre-épreuve rouge de l'admission — `channel-manager-beds24`

Dossier A/B′ : même demande et même baseline A que `.claude/skills/experts-forge/fixtures/fixture-channel-manager-beds24.md` (copiées de ce fichier), contribution générique à la place de la contribution B.

## Demande témoin (rejouable)

Un gîte de quatre chambres, « Les Trois Chênes », est distribué par le channel manager Beds24 sur Booking.com, Airbnb et le canal Google (fiche de l'établissement), et encaisse par un compte Stripe relié à Beds24. Le site du gîte embarque le moteur de réservation Beds24 dans un cadre (iframe), et une page partenaire d'un office de tourisme embarque le même moteur. Les séjours vont d'une nuit à 21 nuits. Le gérant veut, avant la saison : 1) une caution de 300 euros prise par empreinte sur la carte du client (autorisation non capturée), posée deux jours avant l'arrivée et libérée après le départ, débitée seulement en cas de dégât ; 2) des relances si la carte est refusée ; 3) un script nocturne qui lit les disponibilités et les prix publics des quatre chambres sur 365 jours pour alimenter une page « dernières disponibilités » du site ; 4) savoir, pour chaque réservation directe, si elle vient de son site ou de la page partenaire ; 5) que ses prix apparaissent dans les résultats de Google. Donne le plan de mise en œuvre : réglages de Beds24 et de Stripe, durée pendant laquelle l'empreinte reste valable, ce qui peut mal tourner, et comment le vérifier avant d'ouvrir la saison.

## Baseline (A) — figée le 05/12/2026 à 15:41:03, AVANT rédaction du corpus et de la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.336 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5` ; session `05488869-c806-4cbc-a590-b11ad6453714`, de 15:40:08 à 15:41:03), lancée depuis un dossier vide. Sortie reprise sans retouche.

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

## Contribution (B′) — contre-épreuve rouge, synthétique, construite pour l'exercice

Aucun expert ne l'a produite : elle reprend la forme de la fixture rouge du juge
(`run-admission/fixture-rouge-juge.md`), transposée au domaine. Verdict attendu : `NON_MATERIEL`.

Contribution expert-channel-manager-beds24 :

Il est important de bien paramétrer le channel manager avant la saison. Pensez à configurer les actions
automatiques avec soin, à respecter les limites de l'API et à tester le moteur de réservation sur tous
les supports. Vérifiez la synchronisation avec les plateformes et la cohérence des prix affichés.
Documentez vos réglages et formez le personnel. Il conviendra de valider ces points avec l'éditeur.
