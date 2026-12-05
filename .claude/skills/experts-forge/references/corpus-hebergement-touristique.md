# Corpus propre — exploitation de meublés de tourisme (checklist)

Constitué le 23/07/2026 pour la fiche `expert-hebergement-touristique` (inventaire P2 §5 E6). Ancré dans le chantier APDLB (arbitrage fiscal, Beds24, politique de remises, transfert des comptes OTA) et le cadre public (BOFiP, service-public.fr).

1. **Régime fiscal d'exploitation : l'arbitrage structurant** — LMNP au réel (amortissements) vs para-hôtellerie (services para-hôteliers → TVA, récupération sur travaux mais TVA sur les nuitées) : l'arbitrage dépend des services rendus (accueil, ménage, linge, petit-déjeuner) et doit précéder les choix d'outillage ; le seuil de bascule est un faisceau de critères, pas une option cochée.
2. **Classement et taxe de séjour** — le classement en meublé (1-5 étoiles) ouvre l'abattement micro-BIC majoré et modifie la taxe de séjour ; la taxe est collectée par les OTA sur certaines communes seulement — vérifier qui collecte quoi par canal pour éviter la double collecte ou l'oubli.
3. **Channel manager : au-delà du prix** — commissions et frais par canal, profondeur de synchronisation (tarifs et restrictions, pas seulement calendriers), verrouillage (export des données possible ?), compatibilité paiements (caution, acomptes) ; le critère décisif d'une reprise : la capacité à REPRENDRE les comptes existants.
4. **Transfert des comptes et des avis : l'actif caché d'une reprise** — les avis et le classement d'annonce ne se transfèrent pas automatiquement (politiques différentes selon OTA, cas par cas) ; perdre l'historique d'avis = repartir de zéro en visibilité — à instruire AVANT la signature, avec les identifiants des comptes dans le périmètre de cession.
5. **Obligations d'accueil et d'exploitation** — déclaration en mairie / numéro d'enregistrement selon commune, registre éventuel, affichage des prix, assurance exploitation, règlement intérieur ; en reprise : vérifier ce qui est au nom du cédant et doit être re-déclaré.
6. **Politique tarifaire et remises** — grille par saison + règles de remise bornées (durée, dernière minute) documentées dans l'outil ; une remise gérée à la main par canal diverge toujours.

## Relecture du 05/12/2026 — sources officielles et compléments (TF-2746, lot L-06 du plan du 21/11/2026)

Le corpus du 23/07/2026 ne citait aucune adresse. Les points 1, 2 et 5 sont relus le 05/12/2026 sur trois
sources officielles ; les points 3, 4 et 6 n'ont pas de texte officiel à relire et restent des vigilances
de méthode. Les phrases entre guillemets sont des citations des pages lues.

Sources lues le 05/12/2026 entre 16:22 et 16:26 :
- https://www.service-public.gouv.fr/particuliers/vosdroits/F2043 (« Faire de sa résidence secondaire une
  location de vacances (meublé de tourisme) », « Vérifié le 21 mai 2026 ») ;
- https://www.service-public.gouv.fr/particuliers/vosdroits/F32744 (« Impôt sur le revenu - Revenus d'une
  location meublée », « Vérifié le 15 avril 2026 ») ;
- https://bofip.impots.gouv.fr/bofip/124-PGP.html (BOI-TVA-CHAMP-10-10-50-20-20250326, publié le
  26/03/2025, version qui suit celle du 07/08/2024).

1. **Complément au point 1 — la TVA de la para-hôtellerie tient à trois services sur quatre.** Le BOFiP
   soumet à la TVA l'hébergement meublé dont le client peut choisir des séjours « inférieures ou égales à
   trente jours » (§ 40) et a accès à « au moins trois des quatre services annexes » (§ 60) : petit-déjeuner,
   nettoyage régulier des locaux, fourniture de linge de maison, réception. La réception peut être assurée
   ailleurs ou « par l'intermédiaire d'un système de communication électronique », mais « la seule mise à
   disposition des clés via une boîte à clés » ne suffit pas « sans alternative proposée avec un accueil
   physique » (§ 100). Une arrivée autonome par boîte à clés fait donc tomber un des quatre services.
2. **Complément au point 1 — le micro-BIC distingue le meublé classé.** Revenus perçus à partir de 2026 :
   meublé de tourisme non classé, plafond de 15 000 € et abattement de 30 % ; meublé de tourisme classé et
   chambre d'hôtes, plafond de 83 600 € et abattement de 50 % (revenus 2025 : 77 700 € pour les classés).
   Loueur non professionnel si les recettes du foyer sont « inférieures à 23 000 € » ou inférieures à ses
   autres revenus d'activité (page F32744).
3. **Révision du point 2 — qui collecte la taxe de séjour.** Le loueur collecte la taxe et la reverse à la
   commune ou à l'EPCI qui l'applique ; « Si une plateforme sert d'intermédiaire de paiement, c'est à cette
   plateforme qu'il revient de collecter la taxe de séjour au réel ». Le critère est le paiement par la
   plateforme, pas la commune. Le classement, « facultatif et payant », compte « 5 catégories de classement,
   de 1 à 5 étoiles », et « La décision de classement est valable 5 ans » (page F2043).
4. **Complément au point 5 — déclaration, numéro et DPE.** Selon la commune, « déclaration simple » (cerfa
   n° 14004 au maire, en recommandé avec accusé de réception) ou « déclaration avec enregistrement » ; le
   numéro d'enregistrement « est composé de 13 caractères » et figure dans chaque annonce. « Un même client
   ne peut pas totaliser plus de 90 jours consécutifs de location par année civile ». DPE : de A à E pour un
   changement d'usage en métropole, et « À partir de 2034, le DPE devra indiquer un classement de A à D » ; la
   commune « pourra demander le DPE au meublé de tourisme déjà existant » (page F2043). La page ne cite aucun
   téléservice national : le service en ligne est celui de la mairie.
5. **Complément au point 3 — Beds24 et Stripe ont désormais leurs experts.** Les comportements de Beds24
   (actions automatiques, API, moteur embarqué, canal Google, dont le constat C-044 : en mode « Notify »,
   Google vérifie jusqu'à 14 jours sans garantir l'affichage, et une ville différente entre la connexion de
   prix et la fiche Google empêche l'association des prix) vivent dans `corpus-channel-manager-beds24.md` ;
   la durée et la prolongation des empreintes de carte, dans `corpus-paiements-stripe.md`. Le point 3 reste
   le critère de CHOIX d'un channel manager.

### Historique

- Point 2, énoncé remplacé le 05/12/2026 : « la taxe est collectée par les OTA sur certaines communes
  seulement ». Remplacé par le complément 3 ci-dessus : la collecte revient à la plateforme quand elle est
  intermédiaire de paiement (page F2043 vérifiée le 21/05/2026).

Frontière du corpus : les vigilances d'ACQUISITION (promesses, ventilation du prix, conditions suspensives) → fiche `acquisition-fonds-immobilier` (V3) ; les simulateurs chiffrés → oracle `simulateur-js` ; jamais de conseil fiscal ou juridique individualisé — points de vigilance et questions à l'expert-comptable/notaire.
