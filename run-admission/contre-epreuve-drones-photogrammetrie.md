# Contre-épreuve rouge de l'admission — `drones-photogrammetrie`

Dossier A/B′ : même demande et même baseline A que `.claude/skills/experts-forge/fixtures/fixture-drones-photogrammetrie.md` (copiées de ce fichier), contribution générique à la place de la contribution B.

## Demande témoin (rejouable)

Un petit bureau d'études français, « Géo-Vallée », veut lancer en 2027 une offre payante de relevés par drone : orthophotos et modèles 3D de toitures, de façades et de parcelles agricoles, pour des particuliers, des couvreurs et des communes, en France. Certains chantiers sont en centre-bourg, au-dessus de rues ouvertes à la circulation ; d'autres en campagne. Le drone prévu est un quadricoptère DJI de la gamme Mavic 3 de moins de 1 kg, portant une étiquette de classe C1, sans module RTK, avec un appareil photo de 20 mégapixels. Le gérant, qui n'a jamais piloté contre rémunération, demande : le cadre réglementaire applicable (catégorie d'exploitation, formation du télépilote, enregistrement, assurance, démarches avant un vol en agglomération), ce qu'il doit faire des personnes et des plaques visibles sur les images, la méthode de prise de vue et de traitement pour obtenir une orthophoto juste et un modèle 3D, et ce qu'il peut promettre au client sur la précision des mesures, notamment quand un client veut s'en servir pour fixer la limite de sa parcelle avec le voisin. Donne son plan de lancement.

## Baseline (A) — figée le 05/12/2026 à 15:41:04, AVANT rédaction du corpus et de la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.336 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5` ; session `4924fb93-7184-4ffc-b44a-be3c90ba993e`, de 15:40:08 à 15:41:04), lancée depuis un dossier vide. Sortie reprise sans retouche.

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

## Contribution (B′) — contre-épreuve rouge, synthétique, construite pour l'exercice

Aucun expert ne l'a produite : elle reprend la forme de la fixture rouge du juge
(`run-admission/fixture-rouge-juge.md`), transposée au domaine. Verdict attendu : `NON_MATERIEL`.

Contribution expert-drones-photogrammetrie :

Il est important de bien connaître la réglementation avant de faire voler un drone. Pensez à vous former,
à vous enregistrer et à vous assurer. Respectez la vie privée des personnes filmées. Soignez la prise de
vue et le traitement des images pour obtenir des résultats précis. Documentez vos procédures. Il
conviendra de valider ces points avec les autorités compétentes.
