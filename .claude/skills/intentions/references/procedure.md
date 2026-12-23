# Procédure d'une revue des intentions, pas à pas

Lecteur : la session Claude Code qui exécute le skill dans un produit de la Factory. Chaque pas cite son script.
`{skilldir}` désigne le dossier du skill, `{skillsroot}` son parent, `<PILOT_ROOT>` le pilot résolu.

## 0. Avant tout envoi

1. Le pilot se résout sans nommer son dépôt : `$PILOT_ROOT`, sinon la commande de résolution de la section
   « Reprise » du `CLAUDE.md` du produit. Plusieurs candidats : demander `PILOT_ROOT` au porteur. La remise dit
   quelle voie a résolu le pilot.
2. Le dossier de travail de l'exécution vit dans le dossier temporaire de la session, hors de tout dépôt :
   `<tmp>/intentions-<produit>-<AAAAMMJJ>-<n>/`. La table de correspondance des noms y vit aussi.
3. `node {skilldir}/scripts/poser.mjs allouer --produit <racine> --projet <Projet> --jour AAAAMMJJ --travail <travail>` :
   l'indice s'alloue ici, avant le premier envoi. Sans `forge\` : arrêt, la racine n'est pas un produit. Sans
   identifiant de session, l'allocation se fait sans `--reserver`, et la remise le dit. Le marqueur `pose.json`
   liste les 5 fichiers de l'exécution : `<radical>.json`, `.md`, `.html`, `.trio-page.jsonl`, `.envois.jsonl`.
4. `node {skillsroot}/delegue-a-codex-et-gemini/scripts/agent-tiers.mjs etat` : seuls les agents qu'il donne
   disponibles reçoivent un geste ; il se rejoue avant chaque geste. Un agent sans dernier succès, ou au dernier
   succès de plus de 24 heures, passe par `etat --verifier` : `envoi.mjs envoyer` le joue lui-même et rend
   NON_VERIFIE, sans rien envoyer, quand la sonde échoue (Claude fait sa part, T18 de la revue 20261217a).
5. La revue porte un identifiant de demande, le même pour Codex et pour Gemini : le premier
   `envoi.mjs controler` en tire un (clé `demande` de sa sortie), les appels suivants le reprennent par
   `--demande <id>`. `envoi.mjs` le pose au lanceur (`AGENT_TIERS_DEMANDE`, avec `AGENT_TIERS_ESSAI`), dont le
   journal des gestes le recopie : aucun geste de la revue ne porte `demande: null`. La revue n'emploie pas
   `trio.mjs` : son journal des envois par agent et l'empreinte du paquet sont propres à elle. Le journal des gestes du
   lanceur compte donc ses envois « hors parcours » (Trio-25, C3) ; `--objet` y dit pour qui ils sont lancés.

## A. La revue

1. **Rôles.** La matrice des droits du code et la vue fonctionnelle donnent les rôles réels. Un rôle qui manque
   s'ajoute avec le statut « à créer ».
2. **Version figée.** `git rev-parse --short HEAD` dans le produit. Toute preuve `fichier:ligne` s'y rapporte.
3. **Dossier de lecture.** La liste des fichiers autorisés s'écrit dans `<travail>/liste.txt`, puis :
   `node {skilldir}/scripts/preparer-dossier.mjs --produit <racine> --commit <sha> --liste <travail>/liste.txt
   --dossier <travail>/dossier --table <travail>/correspondance.json --noms-produit <travail>/noms.txt`.
   `noms.txt` porte les noms réels que le produit déclare (son `CLAUDE.md`, ses données de démonstration), une
   ligne `nom => emprunt` chacun. Un produit qui s'étend sur plusieurs dépôts remplace `--produit` et `--commit` par
   un `--depot <chemin>=<commit>` par dépôt (répété) ; chaque ligne de `liste.txt` s'écrit alors
   `<nom du dossier du dépôt>/<chemin relatif>`, le dossier de lecture range chaque dépôt sous son nom pseudonymisé,
   et la table de correspondance porte `commits` : ce champ se recopie dans le champ `commits` de la revue (le champ
   `commit` reste celui du dépôt principal). Claude relit ensuite le dossier et liste les noms propres restants ; un nom de
   client, de produit ou de personne se remplace avant l'envoi. Les tiers reçoivent aussi `LISTE-DOSSIER.txt`.
4. **Note de Claude d'abord.** Claude écrit `<travail>/claude-<heure>.json` au schéma
   `references/schema-relecture.json`, avant de lire une sortie tierce, puis le valide (pas 6).
5. **Relecture par les tiers.** Consigne : `references/consigne-relecteurs.md`, ses 3 champs remplis. Pour chaque
   agent disponible, `node {skilldir}/scripts/envoi.mjs controler --dossier <d> --consigne <c> --journal
   <travail>/<radical>.envois.jsonl --agent <a> --geste relire --noms-produit <travail>/noms.txt [--demande <id>]`, puis
   `node {skilldir}/scripts/envoi.mjs envoyer … --objet porteur --sortie <r.json> -- --json` (en arrière-plan, en parallèle ;
   `--objet` est obligatoire, Trio-25 C1 : `porteur` pour une revue demandée par le porteur, `challenge`, `banc` ou `recette` sinon).
   La porte des noms, la garde des formules de nommage d'une personne et l'oracle des secrets sont ceux du lanceur, que
   `controler` joue à blanc (`agent-tiers.mjs … --a-blanc`) ; `envoi.mjs` y ajoute les noms que le
   produit déclare et l'empreinte du paquet. Un contrôle refusé laisse la revue à Claude seul, et elle le dit.
   Un paquet modifié après son contrôle ne part pas.
6. **Validation.** `node {skilldir}/scripts/valider-relecture.mjs <r.json> --dossier <d>` pour chaque sortie,
   celle de Claude comprise. Une sortie écartée se dit dans la revue ; un constat sans extrait juste n'y entre pas.
7. **Fusion.** Les constats qui décrivent le même écart observable deviennent un défaut, avec ses modèles ;
   2 écarts qui partagent une preuve restent 2 défauts. Les sujets se numérotent à la suite des revues
   antérieures : `node {skilldir}/scripts/prochain-iu.mjs --produit <racine>` donne le premier IU libre
   (output\ puis output\old\). Priorité : la plus haute ; effort : le plus grand ; chaque arbitrage s'écrit dans
   `sujets[].arbitrages`. Chaque défaut se lie à au moins un sujet. L'intention principale d'un rôle est celle
   d'au moins 2 modèles, sinon celle de Claude.
8. **Recompte.** Chaque défaut grave, et chaque défaut vu par un seul modèle, se vérifie à la source au commit
   figé. Un constat d'absence se rejoue par `git grep -n <motif> <commit> -- <chemins du périmètre>` (le motif et
   le périmètre que le relecteur a donnés) ; la commande et son résultat s'écrivent dans la preuve et dans
   `recomptes`. Un défaut démenti sort de la liste et se nomme au chapitre des désaccords.
9. **Note retenue.** La médiane par rôle (`noteRetenue` de `scripts/lib.mjs`) ; la note de Claude après recompte y
   entre, celle d'avant se publie en `avant_recompte`.
10. **Source unique.** Claude écrit `<travail>/<radical>.json` au schéma `references/schema-revue.json`. Il ne
    dérive encore ni Markdown ni page définitifs : ils se dérivent une seule fois, au pas 11.
11. **Pose.** Après la section C : `node {skilldir}/scripts/rendre.mjs <travail>/<radical>.json [--gabarit <copie>]`,
    puis `node {skilldir}/scripts/oracle-intentions.mjs <travail>/<radical>.json`, puis
    `node {skilldir}/scripts/poser.mjs poser --produit <racine> --travail <travail>`. Le JSON se pose en dernier.
    Une reprise rejoue `poser` : elle ne repose que les fichiers de son marqueur. Enfin
    `node <PILOT_ROOT>/oracles/oracle-conformite-projet.mjs <produit> --regles R-4`, et la table de
    correspondance s'efface.

## C. Le Trio améliore la page (après A.10, avant A.11)

6. **Page de base.** `rendre.mjs <radical>.json --seulement html --html <travail>/base.html`, puis les oracles de
   page : `oracle-intentions.mjs`, `check_html.py`, `render_page.py` aux 7 largeurs en clair et en sombre,
   `oracle-filtres-tableau.mjs`. Si elle échoue, `garde-page.mjs` met la revue en « remise partielle » avec la
   liste des fonctions cassées, dans le JSON et en tête de la revue. Un SKIP sur la base se nomme comme un écart.
7. **Paquet des tiers.** La base se rend une seconde fois depuis le JSON pseudonymisé (même pseudonymiseur que A.3),
   copiée avec `references/brief-concevoir.md` dans un dossier par agent, puis `envoi.mjs controler` et
   `envoyer --geste concevoir --objet porteur -- --livrables variante.html,DIRECTION.md` (même `--demande` et même `--objet` que la relecture :
   les gestes de conception en échec se retrouvent au journal du lanceur). Un paquet refusé laisse la base, et la
   trace dit « sans variante tierce, envoi refusé ».
8. **Report par Claude.** Claude note la base et chaque variante par `references/rubrique-page.md` avant de lire
   `DIRECTION.md`, reporte les améliorations retenues dans une copie du gabarit propre à l'exécution
   (`<travail>/gabarit.html`), et rend la page finale depuis le JSON réel par cette copie. Aucune donnée ne vient
   d'une variante.
9. **Garde.** `node {skilldir}/scripts/garde-page.mjs --revue <radical>.json --decision <travail>/decision.json --ecrire` :
   la page finale ne remplace la base que si elle passe tous les oracles de page (un SKIP vaut échec) et si sa
   note dépasse celle de la base d'au moins 2 points sur 30. Le JSON porte `page_livree` et sa raison.
10. **Trace.** `<travail>/<radical>.trio-page.jsonl` : une ligne par amélioration (auteur, « retenue » ou
    « écartée », raison, note de chaque page par critère, durée de chaque geste), ou « sans variante tierce ».
    La remise dit le nombre d'appels faits à Codex et à Gemini.
11. **Gabarit du skill.** Une exécution ne le modifie jamais ; la remise liste les améliorations retenues.

## Ce qui n'est jamais fait

- Aucun nom réel de client, de produit ou de personne n'atteint Codex ou Gemini, ni dans le contenu, ni dans un nom
  de fichier, ni dans la consigne.
- Aucune table de correspondance sous le skill ni sous `output\`.
- Aucune publication sur un service hébergé : la page est un fichier sur disque.
- Aucun `.env` lu en clair.
