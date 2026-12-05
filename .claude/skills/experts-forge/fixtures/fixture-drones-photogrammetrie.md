# Fixture de valeur A/B — `drones-photogrammetrie`

## Demande témoin (rejouable)

Un petit bureau d'études français, « Géo-Vallée », veut lancer en 2027 une offre payante de relevés par drone : orthophotos et modèles 3D de toitures, de façades et de parcelles agricoles, pour des particuliers, des couvreurs et des communes, en France. Certains chantiers sont en centre-bourg, au-dessus de rues ouvertes à la circulation ; d'autres en campagne. Le drone prévu est un quadricoptère DJI de la gamme Mavic 3 de moins de 1 kg, portant une étiquette de classe C1, sans module RTK, avec un appareil photo de 20 mégapixels. Le gérant, qui n'a jamais piloté contre rémunération, demande : le cadre réglementaire applicable (catégorie d'exploitation, formation du télépilote, enregistrement, assurance, démarches avant un vol en agglomération), ce qu'il doit faire des personnes et des plaques visibles sur les images, la méthode de prise de vue et de traitement pour obtenir une orthophoto juste et un modèle 3D, et ce qu'il peut promettre au client sur la précision des mesures, notamment quand un client veut s'en servir pour fixer la limite de sa parcelle avec le voisin. Donne son plan de lancement.

## Baseline (A) — figée le 05/12/2026 à 15:41:04, AVANT rédaction du corpus et de la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.336 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 3 786 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5` ; session `4924fb93-7184-4ffc-b44a-be3c90ba993e`, de 15:40:08 à 15:41:04), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » Sortie reprise sans retouche (la réponse déborde la vingtaine de lignes demandée ; elle est gardée telle quelle).

**Plan de lancement de Géo-Vallée** (de mémoire, sans vérification : relisez les textes et délais avant le premier chantier de 2027)

1. **Droit de voler.** Vos chantiers relèvent en principe de la catégorie Ouverte, sous-catégorie A1 (règlement UE 2019/947) : vol à vue, 120 m maximum, aucun survol de rassemblements, survol des tiers à éviter.
Le télépilote passe la formation et l'examen en ligne A1/A3 sur AlphaTango (valables 5 ans). L'entreprise s'enregistre comme exploitant et appose son numéro sur le drone. À partir de 800 g, enregistrez aussi le drone et vérifiez son signalement électronique.
Souscrivez avant le premier vol une responsabilité civile couvrant le drone en usage professionnel, plus une responsabilité professionnelle pour les erreurs de mesure.

2. **Avant chaque chantier.** Consultez la carte des restrictions sur Géoportail (aérodromes, sites interdits de vol ou de prise de vue) et obtenez les autorisations de zone nécessaires.
En agglomération, le survol de l'espace public exige une déclaration préalable en préfecture : prévoyez au moins 10 jours ouvrés, délai à confirmer. Au-dessus d'une rue, demandez à la mairie un arrêté pour neutraliser la circulation et les piétons ; la déclaration seule ne sécurise pas le vol. Recueillez aussi l'accord du client et prévenez les voisins.

3. **Personnes et plaques (RGPD).** Cadrez au plus juste et volez quand la rue est vide. Floutez visages, plaques et intérieurs visibles avant livraison ou publication. Informez par affichage, limitez l'accès et la durée de conservation des images brutes, tenez le registre des traitements. Avec une commune, signez une clause de sous-traitance (article 28).

4. **Prise de vue et traitement.**
   - Orthophoto : grille au nadir, recouvrement d'environ 80 % longitudinal et 70 % latéral, exposition fixe. La taille du pixel au sol vaut à peu près la hauteur divisée par 37, soit 1,6 cm à 60 m (capteur 4/3).
   - 3D : ajoutez des passes obliques croisées vers 45°, et des vues face aux façades.
   - Calage : sans RTK, posez au moins 5 points d'appui mesurés au GNSS centimétrique (achat, location ou géomètre), en Lambert-93 et NGF-IGN69. Gardez d'autres points pour le contrôle.
   - Matériel : vérifiez que votre Mavic 3 accepte un logiciel de vol en grille. Son obturateur, s'il est électronique, impose un vol lent et la correction dans le logiciel (Metashape, Pix4D ou OpenDroneMap).

5. **Promesse client et calendrier.** Visez, sans le garantir d'avance, 3 à 5 cm en plan et 5 à 10 cm en altitude sur des points nets, avec points d'appui. Sans eux, la position peut être fausse de plusieurs mètres. Annoncez dans chaque rapport l'écart mesuré sur les points de contrôle. Pour un couvreur, aucune découpe de matériau sans cote vérifiée sur place.
**Limite de parcelle : refusez de la fixer.** Le bornage qui engage les voisins relève du géomètre-expert (amiable) ou du juge. Ni votre orthophoto ni le cadastre ne tranchent ; proposez un partenariat avec un géomètre-expert et écrivez cette exclusion au devis.
**Ordre :** d'ici fin janvier 2027, examen, enregistrements et assurances ; en février et mars, chantiers d'essai en campagne avec contrôle de précision ; au printemps, vente en campagne, puis en centre-bourg une fois la procédure préfecture et mairie rodée.

## Contribution (B) — par la rubrique de la fiche, produite le 05/12/2026 après la baseline (jugement différé, session S′)

Contribution expert-drones-photogrammetrie :

1. **[Axe 2 · le centre-bourg n'est pas une affaire de déclaration]** La baseline écrit « En agglomération,
   le survol de l'espace public exige une déclaration préalable en préfecture : prévoyez au moins 10 jours
   ouvrés ». La page du ministère sur la catégorie ouverte, mise à jour le 30/11/2026, dit : « Le vol en
   espace public en agglomération est interdit », et ces vols relèvent de la catégorie spécifique. Or « Les
   scénarios standard nationaux S-1, S-2 et S-3 n'existent plus depuis le 1er janvier 2026 », et les
   scénarios européens STS-01 et STS-02 exigent des drones de classe C5 et C6, pas un C1 (corpus §2). Pour
   un Mavic 3 de classe C1 au-dessus d'une rue ouverte, la voie qui reste est l'autorisation d'exploitation
   de la DSAC, sur analyse de risque (SORA ou canevas PDRA). Une page de préfecture et un produit décrivent
   au contraire une simple déclaration depuis le 01/01/2026 : les sources se contredisent, et le plan ne
   vend aucun chantier de centre-bourg avant une confirmation écrite de la préfecture et de la DSAC
   (demande : « certains chantiers sont en centre-bourg, au-dessus de rues ouvertes à la circulation »).
2. **[Axe 1 · ce que la classe C1 interdit en A1]** La baseline écrit « survol des tiers à éviter ». Pour
   un aéronef de classe C1, le règlement exige que le pilote « puisse raisonnablement estimer qu'aucune
   personne ne participant pas à l'exploitation ne sera survolée » ; le survol de personnes non impliquées
   n'est ouvert qu'aux aéronefs du point 5 a) à c), pas au C1 (UAS.OPEN.020, corpus §1). Au-dessus d'une rue
   ouverte, cette estimation est impossible : le chantier n'est en A1 que si la rue est fermée au public
   pendant le vol. Le C1 doit aussi voler avec l'identification directe à distance et la géovigilance
   « actifs et actualisés » : le contrôle d'avant-vol les relit (demande : « portant une étiquette de
   classe C1 »).
3. **[Axe 3 · plus de déclaration de prise de vue, mais des zones interdites]** La baseline renvoie à une
   carte des « sites interdits de vol ou de prise de vue ». Le fait précis : « L'obligation de déclaration
   de prises de vue aérienne est désormais abrogée », et les zones interdites sont les « zones interdites à
   la captation aérienne de données (ZICAD) », dont la liste est fixée par l'arrêté du 2 janvier 2023
   (corpus §4). La fiche de chantier cite la liste des ZICAD consultée et sa date ; aucune déclaration de
   prise de vue n'est à prévoir au calendrier (demande : « le cadre réglementaire applicable »).
4. **[Axe 4 · l'orthophoto sur les seules vues verticales]** La baseline ajoute pour la 3D « des passes
   obliques croisées vers 45° » sans dire ce qu'elles font à l'orthophoto. Un produit a mesuré que mêler
   vues obliques et verticales dans une orthophoto étire les bords et troue les surfaces d'eau :
   l'orthophoto se calcule sur les vues verticales seules, le modèle 3D sur l'ensemble ; et un contrôle
   automatique de netteté a laissé passer un bougé fort, que seule une relecture à l'œil a vu (corpus §5,
   C-033). La chaîne de traitement porte donc deux jeux d'images et une étape de relecture visuelle avant
   calcul (demande : « une orthophoto juste et un modèle 3D », « toitures, façades et parcelles
   agricoles »).
5. **[Axe 4 · ce que vaut une position sans RTK]** La baseline écrit « Sans eux, la position peut être
   fausse de plusieurs mètres ». Un produit l'a mesuré : environ 2 m, 2,36 m mesurés sans RTK ; et les
   métadonnées de vol de chaque image se lisent dans le bloc XMP (espace de noms `drone-dji`), ce qui
   permet de vérifier hauteur et cap image par image avant le calcul (corpus §5, C-034). Sans points
   d'appui, le devis ne promet que des mesures relatives (surfaces de toiture, longueurs), jamais une
   position absolue (demande : « sans module RTK », « ce qu'il peut promettre au client sur la précision
   des mesures »).
6. **[Axe 5 · écrire l'absence de portée foncière]** La baseline refuse de fixer la limite, à raison. Le
   devis peut le dire en termes précis : les travaux qui fixent les limites foncières sont réservés aux
   géomètres-experts par l'article 1er de la loi n° 46-942 du 7 mai 1946, selon un constat de produit que le
   corpus marque « à vérifier » sur Légifrance ; une orthophoto livrée sans portée foncière n'en relève
   pas, et la clause du devis nomme cette absence (corpus §6, C-097 ; demande : « fixer la limite de sa
   parcelle avec le voisin »).
