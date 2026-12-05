---
sources:
  - https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:32019R0947 (règlement d'exécution (UE) 2019/947 du 24 mai 2019, texte initial publié au JO L 152 du 11.6.2019, lu le 2026-12-05 entre 16:05 et 16:12 ; les versions consolidées postérieures n'ont pas été relues, l'adresse de la version consolidée de 2024 a répondu 404)
  - https://www.ecologie.gouv.fr/politiques-publiques/exploitation-drones-categorie-ouverte (ministère chargé des transports, « Publié le 01 avril 2025 », « Mis à jour le 30 novembre 2026 », lue le 2026-12-05 entre 16:05 et 16:12)
  - https://www.ecologie.gouv.fr/politiques-publiques/exploitation-drones-categorie-specifique (« Publié le 25 avril 2025 », « Mis à jour le 13 juillet 2026 », lue le 2026-12-05 entre 16:05 et 16:12)
  - https://legifrance.gouv.fr/jorf/id/JORFTEXT000053435245 (arrêté du 23 janvier 2026, NOR TRAA2528591A, JORF n° 0029 du 4 février 2026, lu le 2026-12-05 entre 16:05 et 16:12 : il traite des missions exclues du règlement (UE) 2018/1139 et ne règle pas le vol en agglomération)
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-022, C-033, C-034, C-096 et C-097 de Produit-85, lus le 2026-12-05 ; ce sont des constats d'un produit, pas des textes officiels
---

# Corpus drones-photogrammetrie — checklist propre (05/12/2026)

Constitué le 05/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-drones-photogrammetrie.md`
(figée à 15:41:04 par une session neuve sans outil, avant toute rédaction du présent fichier). Les
phrases entre guillemets sont des citations des textes et des pages lus. Un fait qui ne vient que d'un
produit est marqué « constat d'un produit, non relu à la source » ; un point dont les sources se
contredisent est marqué « à vérifier » avec les sources en présence. Périmètre : exploitation
professionnelle d'un drone de moins de 25 kg en France pour la prise de vue et la photogrammétrie, sous
le règlement européen et les règles françaises. Hors périmètre : la Belgique et les autres États (le
produit source citait la Belgique, rien n'en a été relu), les drones de plus de 25 kg, la catégorie
« certifiée ».

1. **Catégorie ouverte, sous-catégorie A1, drone de classe C1 : ce que le règlement permet.**
   - Article 4 du règlement 2019/947 : masse maximale au décollage « inférieure à 25 kg », vue directe
     « à tout moment » (sauf mode suivez-moi ou observateur), aucun survol de rassemblements, aéronef
     maintenu « à moins de 120 mètres du point le plus proche de la surface de la Terre ».
   - UAS.OPEN.020, point 1, pour un aéronef de classe C1 : le pilote « ne survole pas de rassemblements de
     personnes et puisse raisonnablement estimer qu'aucune personne ne participant pas à l'exploitation ne
     sera survolée » ; « En cas de survol imprévu […] le pilote à distance réduit autant que possible la
     durée ». Le survol de personnes non impliquées n'est permis (point 2) qu'aux aéronefs des points 5 a)
     à c), pas à la classe C1.
   - Le C1 doit être « équipé de systèmes d'identification directe à distance et de géovigilance actifs et
     actualisés » (point 5 d).
   - Conséquence de méthode : au-dessus d'une rue ouverte, un pilote ne peut pas « raisonnablement
     estimer » qu'aucun passant ne sera survolé ; ce chantier sort de la sous-catégorie A1 telle qu'elle
     s'applique au C1. Source : texte initial du règlement (JO L 152 du 11.6.2019).

2. **Agglomération : interdit en catégorie ouverte selon le ministère, sources en contradiction.**
   - Page du ministère sur la catégorie ouverte (mise à jour le 30/11/2026) : « Le vol en espace public en
     agglomération est interdit » ; « En agglomération, le vol de drone en catégorie Ouverte est interdit
     dans l'espace public » ; ces vols relèvent alors de la catégorie spécifique.
   - Page du ministère sur la catégorie spécifique (mise à jour le 13/07/2026) : « Les scénarios standard
     nationaux S-1, S-2 et S-3 n'existent plus depuis le 1er janvier 2026 » ; les scénarios européens
     STS-01 et STS-02 « nécessite[nt] respectivement l'utilisation de drones de classes C5 et C6 » ;
     « Toute opération sortant du cadre des scénarios standard nécessite une autorisation d'exploitation »
     (analyse de risque SORA, canevas PDRA, ou certificat LUC) ; une dérogation (vol de nuit, hauteur) se
     demande au préfet « au moins 30 jours avant ».
   - À vérifier : une recherche du 05/12/2026 a fait remonter une page de préfecture, non relue en entier,
     qui décrirait une déclaration préalable par courriel au préfet pour un vol en agglomération en
     catégorie ouverte depuis le 01/01/2026, le formulaire Cerfa 15476*04 étant fermé en ligne depuis le
     20/04/2026 ; constat d'un produit, non relu à la source (C-096, Produit-85, étude du 26/10/2026,
     affirmation) : vol professionnel en agglomération déclaré en préfecture 10 jours ouvrables avant,
     réputé autorisé sans réponse, depuis le 01/01/2026. Aucune de ces deux affirmations n'est confirmée
     par les pages du ministère lues le même jour : avant de vendre un chantier en centre-bourg, la
     préfecture du département et la DSAC confirment par écrit la voie applicable au drone de l'exploitant.

3. **Enregistrement, formation, assurance.**
   - Règlement 2019/947, article 14, paragraphe 5 : l'exploitant s'enregistre en catégorie ouverte pour un
     aéronef « dont la masse maximale au décollage est supérieure ou égale à 250 g », ou de plus de 80
     joules à l'impact, ou « équipé d'un capteur pouvant recueillir des données à caractère personnel ».
   - Page du ministère (30/11/2026) : les aéronefs « d'une masse supérieure à 800 grammes doivent émettre
     un signalement électronique » ; le numéro d'enregistrement s'appose sur l'aéronef.
   - Formation A1/A3 : examen de 40 questions, 75 % de bonnes réponses ; A2 : formation pratique et examen
     complémentaire de 30 questions ; âge minimal 14 ans en France (page du ministère). Le règlement :
     compétence théorique et brevet « valables cinq ans » (UAS.OPEN.070).
   - Catégorie spécifique en scénario : certificat d'aptitude CATS, examen de 60 questions en centre DGAC
     (page de la catégorie spécifique).
   - Assurance : aucune des pages lues n'impose de contrat ; la page de la catégorie spécifique demande de
     « vérifier les conditions dans lesquelles son activité est assurée ».

4. **Images : prise de vue aérienne et personnes.**
   - « L'obligation de déclaration de prises de vue aérienne est désormais abrogée » ; les zones
     interdites sont désignées « zones interdites à la captation aérienne de données (ZICAD) », dont la
     liste est fixée par l'arrêté du 2 janvier 2023 (page du ministère, 30/11/2026). Constat d'un produit
     (C-096) : l'abrogation daterait du 01/01/2023 par le décret 2022-1397, non relu sur Légifrance.
   - Constat d'un produit, non relu à la source (C-022, Produit-85, affirmation) : une image aérienne où
     un visage ou une plaque est identifiable ne se diffuse qu'avec l'accord des personnes. Aucun texte sur
     le droit à l'image ni sur le RGPD n'a été relu pour ce corpus : renvoi à l'expert
     `conformite-rgpd-ia` pour le traitement des données.

5. **Photogrammétrie : ce qu'un produit a mesuré.**
   - Constat d'un produit, non relu à la source (C-033, Produit-85, 25/10/2026, fait constaté) : mêler
     vues obliques et verticales dans une orthophoto étire les bords et troue les surfaces d'eau ;
     l'orthophoto se calcule sur les vues verticales seules, le modèle 3D sur l'ensemble ; un contrôle
     automatique de netteté laisse passer un bougé fort, seule une relecture à l'œil le voit.
   - Constat d'un produit, non relu à la source (C-034, Produit-85, 26/10/2026, fait constaté) : sans RTK,
     la position absolue tient à environ 2 m (2,36 m mesurés) ; l'intervalle minimal entre deux photos en
     50 MP est de 5 s sur l'appareil du produit ; les métadonnées de vol se lisent dans le bloc XMP (espace
     de noms `drone-dji`) ; sous ciel couvert, l'obturation passe sous 1/1000 s sans flou mesuré.
   - Conséquence de méthode : sans points d'appui mesurés, une orthophoto se vend pour des mesures
     relatives (surfaces, longueurs) et jamais pour une position absolue au mètre près.

6. **Limite de propriété : métier réservé.**
   - Constat d'un produit, non relu à la source (C-097, Produit-85, affirmation) : les travaux qui fixent
     les limites foncières sont réservés aux géomètres-experts par l'article 1er de la loi n° 46-942 du
     7 mai 1946 ; une orthophoto sans portée foncière n'en relève pas. Le texte de la loi n'a pas été relu
     sur Légifrance le 05/12/2026 : à vérifier avant de l'écrire dans un devis.

Frontière du corpus : aucune décision de conformité pour un vol donné (la préfecture et la DSAC
décident) ; aucun texte belge ; le traitement des données personnelles relève de
`conformite-rgpd-ia`.
