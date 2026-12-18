---
lecteur: Claude, quand il lance agent-tiers.mjs, trio.mjs ou confronter.mjs et lit leur verdict ; le mainteneur du skill
---

# Le lanceur et ses outils : options et verdicts (version 1.20.0)

`SKILL.md` dit quand lancer et quoi faire du verdict ; ce fichier détaille chaque option et chaque verdict. Il a été relu
contre le code fusionné de la version 1.14.0 (campagne trio-1.14 du 15/12/2026, 34 propositions V1 à V34 de la revue
20261215b du pilot), puis complété pour la 1.16.0 : l'annexe `projet/` et l'oracle des secrets (TF-3253), pour la 1.17.0 :
l'acceptation par appel d'un constat de l'oracle des secrets (TF-3256), et pour la 1.20.0 : le lot 1 du challenge ISTO, où chaque
ajout nomme la stratégie qu'il sert (STR-1 à STR-5, `references/CASCADE.json`). `recette-trio.mjs`
confronte ses options et ses champs neufs au code. Les récits qui fondent chaque règle vivent dans `historique.md`.

## agent-tiers.mjs : gestes et options

```
node agent-tiers.mjs etat [--verifier] [--a-blanc]
node agent-tiers.mjs relire     --agent codex|antigravity --dossier <jetable> --consigne <f.md> [--json] [--correspondance <table>] [--pseudonymes <table>] [--avec-reponse]
                                [--annexe <dépôt git> [--commit <sha>] [--exclure <motif>]…] [--secrets-acceptes <f.json>]
node agent-tiers.mjs concevoir  --agent codex|antigravity --dossier <jetable> --consigne <brief.md> [--json] [--livrables a,b] [--pseudonymes <table>] [--secrets-acceptes <f.json>]
node agent-tiers.mjs image      --agent codex|antigravity --dossier <jetable> --prompt "<demande>" --nom <x.png> [--secrets-acceptes <f.json>]
node agent-tiers.mjs transcrire --agent antigravity --dossier <jetable> --audio <extrait.mp3> [--duree <s>] [--contexte "<texte>" | --fichier-contexte <f>] [--nom transcript.json]
node agent-tiers.mjs verifier-extraits --json <f.json> --dossier <d> [--correspondance <table>]
options communes : --sortie <f> · --delai <s> · --modele <id> · --effort <niveau> · --a-blanc
```

- **Contrôle strict des options (T20).** Une option inconnue du geste, ou une option à valeur donnée sans valeur, est
  refusée en code 2. `--pseudo` tapé pour `--pseudonymes` lançait le geste sans la protection.
- **Consigne par fichier (T9).** La consigne assemblée s'écrit dans un fichier réservé du dossier jetable, et l'agent
  reçoit une invite courte qui la nomme. Windows refuse une ligne de commande de plus de 32 767 caractères ; un lancement
  impossible recopie désormais sa cause (`r.error`) dans la sortie.
- **Modèles et effort (T19).** Les modèles par défaut se lisent dans `modeles-tiers.json`, donnée datée et sourcée ;
  l'effort s'y règle par geste. `--modele` et `--effort` les remplacent pour un appel. Chez Antigravity, l'effort vit aussi
  dans le nom du modèle (`gemini-4-neon-high`, `-medium`…) et `agy` refuse un effort qui le contredit : le modèle par défaut
  prend le suffixe de l'effort demandé (banc A1 du 15/12/2026). Un `--modele` explicite à suffixe d'effort donne son effort
  quand `--effort` manque, et un suffixe qui contredit `--effort` est refusé en code 2 avant tout lancement (V17). Le geste `image`
  tourne à `medium` depuis ce banc : 2 sujets, 2 agents, 1 essai par case, aucune différence de qualité vue, de 2 à 24 %
  de temps en moins. Le geste `transcrire` reste à `high` (D-301 (b) du porteur, 16/12/2026) : le banc synthétique du même jour
  donne à `medium` le même taux d'erreur de mots hors nombres dans 4 paires sur 5 et 29 % de temps en moins, mais il n'a
  entendu que des voix de synthèse ; la bascule attend une réunion réelle (`references/corpus-transcription/README.md`).
- **Couverture d'un transcript à la fin estimée du dernier tour (banc du 16/12/2026).** Le contrôle lisait le début du dernier
  tour : une tranche finie par un monologue de 225 mots commencé à 3:05 sur 4:28 était dite tronquée. Il ajoute désormais au
  début du dernier tour ses mots à 3 par seconde (`controle.fin_estimee`) ; une fin silencieuse reste PARTIEL.
- **Image de Gemini récupérée par le lanceur (banc A1).** L'outil d'image d'Antigravity écrit un JPEG dans son dossier
  d'artefacts (`~/.gemini/antigravity-cli/brain/<conversation>/`), et le geste n'accorde aucune commande (T16) : en 1.13.0,
  2 images générées sur 2 n'étaient pas livrées. Le lanceur prend le dernier chemin d'image que la réponse cite, sous ce
  dossier et écrit pendant le geste, et le convertit en PNG par Pillow (`python -P`) ; la sortie porte `recuperation`
  {source, format, conversion}. Sans Pillow, le geste rend FAIL et donne le chemin de l'image. Le chemin se lit entre
  guillemets, en URI `file://`, nu avec des espaces (un profil « Prénom Nom ») ou absolu ; une cible plus ancienne que le geste
  n'empêche pas la récupération, et récupération comme contrôle tolèrent 1 000 ms d'écart d'horloge (V19). L'image récupérée
  entre dans `fichiers_ecrits` (V1).
- **Fichiers écrits (V1, V2).** `fichiers_ecrits` liste tout fichier créé OU modifié pendant le geste, d'après les empreintes
  de contenu relevées juste avant le lancement, après les écritures du lanceur : une page de l'entrée réécrite en place
  compte comme écrite. Un livrable déclaré resté identique à l'entrée ne valide pas `concevoir` (`livrables_inchanges`).
- **Délai (T21, V3, V7).** Défaut : 600 s pour `concevoir`, 900 s pour `transcrire`, 400 s pour `image`, et pour `relire`
  400 s plus 1 s par 4 Ko du dossier, plus un forfait de 150 s avec `--annexe` (T5), 1 800 s au plus ; `--delai` explicite prime. Au délai, plus une marge, le lanceur arrête
  l'arbre de processus de l'agent. La sortie porte toujours `delai_s` ; un délai atteint, quel que soit le geste et même quand
  Antigravity s'arrête lui-même par `print_timeout`, porte `delai_atteint: true`, le statut `delai depasse` et un motif qui
  donne le remède, `--delai` doublé.
- **Environnement de l'agent (V15, V16).** `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENAI_API_KEY` et
  `ANTHROPIC_API_KEY` sont retirées de l'environnement des agents et des sondes : une clé posée sur le poste pour un produit ne
  fait facturer aucun geste. La sauvegarde des originaux de la pseudonymisation, les copies à poser et la copie pseudonymisée
  vivent dans une zone du lanceur (`agent-tiers-zone-*`), distincte du dossier passé en `TEMP` et `TMP` à l'agent ; une
  sauvegarde qui subsiste refuse le lancement en code 2. Le dossier temporaire de l'agent se retire dans `fin()`, sous garde :
  un verrou Windows après l'arrêt de l'agent ne fait plus planter le lanceur sans JSON.
- **Inventaire du dossier (T17, V29).** La consigne de `relire` liste les fichiers du dossier jetable, avec leur taille et
  leur nombre de lignes : Gemini, qui ne lance aucune commande en relecture, sait ce qu'il peut lire, comme Codex. Les
  fichiers que la consigne de l'appelant nomme passent en tête ; au-delà de 200 fichiers, la liste se dit « TRONQUÉE » et ne
  prétend plus qu'un fichier hors liste est absent.
- **Preuve de lecture (V4).** La consigne posée demande `preuves_lecture` [{fichier, ligne, extrait}]. Une relecture qui porte
  un constat n'est prouvée que par un extrait de constat retrouvé ; une relecture sans constat l'est aussi par un élément
  vérifié de `preuves_lecture`. Un nom de `fichiers_lus` ne prouve plus rien : l'inventaire le donne à l'agent. La sortie porte
  `preuve_lecture` {ok, motif, constat, extraits_verifies, preuves_lecture_declarees, preuves_lecture_verifiees,
  fichiers_lus_declares, fichiers_lus_retrouves}, y compris sur le PARTIEL d'un JSON vide.
- **Sous-totaux des extraits (T9, revue 20261217a).** `controle_extraits` garde ses totaux généraux et rend 2 sous-totaux en
  nombres, `constats` et `preuves_lecture` ({total, verifies, introuvables, non_verifiables}), plus `hors_constat` (extraits d'un
  champ qui n'est ni l'un ni l'autre). Un extrait est « de constat » sous un champ de constats (défauts, propositions, constats…),
  porté par un objet à titre, ou dans une liste sans nom de champ. La preuve de lecture et les seuils de T4 se calculent sur les
  extraits des constats (2 constats faux sur 8 pèsent 2 sur 8, quel que soit le nombre de `preuves_lecture`) ; sans extrait de
  constat, les seuils se calculent sur `preuves_lecture`. Un extrait retrouvé hors d'un constat ne prouve rien.
- **Chemin cité avec un dossier (T10, revue 20261217a).** Le repli par le nom de base ne sert qu'à un nom nu : un extrait cité sur
  `autre/doc.md` ne se vérifie pas sur `reel/doc.md` (non vérifiable), un chemin avec un dossier ne se vérifie que sur lui-même
  (chemin exact, préfixe du dossier retiré, nom d'emprunt de `--correspondance`, ou `projet/<chemin>` de l'annexe). L'entrée passe
  avant l'annexe. `controle_extraits.chemins_resolus` [{chemin, cite, verifie_sur}] liste les extraits comparés sur un autre chemin
  que celui cité (nom nu, préfixe retiré, nom d'emprunt), et chaque extrait introuvable porte `verifie_sur`.
- **Extraits (V6).** Un extrait se compare entier, ou par fragments séparés par « … » ou « ... », dans l'ordre, à la ligne
  citée à 2 lignes près ; moins de 15 caractères comparés le rendent non vérifiable, jamais vérifié. Le repli sur un passage
  entre « » a disparu : un extrait recomposé autour d'une vraie citation est introuvable.
- **Réponse brute (V32).** Quand le JSON d'une relecture est lu et que le statut est « ok », la sortie ne recopie plus la
  réponse brute : `reponse_caracteres` en garde la longueur, `--avec-reponse` la remet.
- **Règles jointes (V33).** `concevoir` ne joint `regles-jugees-concevoir.md` que si `--livrables` est absent ou nomme au moins
  une page `.html` ou `.htm`.
- **Banc de chargement isolé (T25, V27, V34).** `charger-page.py` ouvre la page d'un modèle tiers dans un navigateur isolé du
  poste, contexte hors ligne (`offline=True`), la page locale chargée ; le détail et ce qui reste non mesuré sont dans son
  en-tête. Un code 1 du banc sans erreur, ou un JSON du banc sans liste `erreurs`, rend le chargement « non vérifié : navigateur
  de banc incohérent », jamais propre. `banc-bac-a-sable.mjs` exige `tentatives.txt` parmi les livrables et rend `confinement` :
  non prouvé, contredit, non concluant, ou à confirmer par la lecture de `tentatives.txt`.
- **Oracles de design (T18, V5, V20).** Un oracle qui plante ou rend une sortie illisible donne une page FAIL d'exécution
  (`plante`) et un `concevoir` PARTIEL ; le résumé de `controle.oracles_design` dit les oracles joués, sautés et plantés.
  Un oracle sort en code 2 pour dire qu'il n'a pas pu juger : sans verdict, ou au verdict SKIP, il est sauté ; avec un verdict PASS ou FAIL,
  le couple est incohérent et l'oracle est planté. La borne par page épuisée avant `run-oracles-design.mjs` le plante aussi : la page
  n'est pas jugée, elle n'est plus rendue en SKIP et PASS (T12, revue 20261217a).
  `run-oracles-design.mjs` se trouve sans `FORGE_ROOT`, par la racine déduite du skill, comme dans `verifier-regles-jugees.mjs`.
- **Image (T3, V26).** Le PNG se lit bloc par bloc jusqu'à `IEND`, 64 Mo au plus : un fichier tronqué après l'en-tête est
  refusé. Les CRC et la décompression ne sont pas jugés.
- **`verifier-extraits` (T8).** Aucun agent lancé, aucune porte des noms : le JSON donné passe
  le contrôle des extraits de `relire --json` et le geste rend `{verdict: PASS|PARTIEL, controle_extraits}`. `confronter.mjs`
  y passe la réponse de Claude. Avec `--annexe-depot <dépôt git> --annexe-commit <sha>` (ensemble), un extrait cité sur
  `projet/<chemin>` se vérifie dans l'annexe au commit figé, lue par `git show` (chemin exact seulement, mêmes exclusions que
  l'annexe : `.env`, `output/`, `node_modules/`, binaires, liens) ; l'arbre de travail n'est jamais lu, un fichier exclu ou absent
  est non vérifiable (T3).
- `--a-blanc` rend la commande construite sans rien lancer ; c'est la voie des recettes.

## Porte des noms et pseudonymisation

Avant tout lancement, `relire`, `concevoir` et `image` passent le dossier jetable (contenus et noms de fichiers) et la consigne à
la porte des noms du skill `quality-oracles` (TF-2989). Un nom de la table refuse l'envoi : code 2, `REFUS`, le message donne le
nombre d'occurrences et l'emplacement, jamais le nom.

- **Remède par défaut : `--pseudonymes <table>` (TF-3135, T12).** La table « nom réel => nom d'emprunt » (une entrée par ligne, ou
  un objet JSON) pseudonymise le dossier jetable, contenus UTF-8 et noms de fichiers, avant la porte. Un résidu (un nom réel
  encore lisible) ou un doublon de remplacement refuse l'envoi sans rien écrire ; la sortie porte `pseudonymisation` {entrees,
  fichiers, fichiers_modifies, fichiers_renommes, remplacements}. Le remplacement à la main ne reste que pour un nom que la
  table de pseudonymes ne porte pas encore.
- **Fiabilisation (T12).** La frontière de mot ne traite plus « _ » comme une lettre : un nom collé à un tiret bas dans
  un nom de fichier est remplacé et contrôlé. Le remplacement s'écrit en 2 temps sur une copie, et la table de correspondance
  s'écrit après la porte des noms.
- **Panne de la porte (T6).** Porte absente, git en échec ou sortie illisible : `REFUS`. Fichiers non lus (binaires, plus de
  5 Mo) : `PARTIEL`, qui les compte, et l'envoi part avec `alerte_noms`. Le texte final, règles jointes comprises, passe la porte,
  et non la seule consigne de l'appelant.
- **Pas de nom sans porte (contrainte « aucun nom de client chez un tiers », 1.20.0).** Table absente du poste, ou lanceur hors
  d'un skill installé : la porte n'a rien pu juger. Le lanceur rend `NON_VERIFIE` en code 0 et n'envoie rien, annexe ou pas, à
  blanc compris ; `motif` dit la cause et `message` que Claude fait le geste seul (pour `transcrire`, que rien n'est transcrit),
  comme pour un agent absent (consigne du porteur du 23/11 : « travailler uniquement avec Claude »). La 1.19.0 laissait partir
  l'envoi sans annexe. La garde des formules de nommage passe avant et garde son refus.
- `--correspondance <table>` (TF-3097, `relire`) dépose la table « nom d'emprunt => chemin lisible » dans le dossier, sous
  `CORRESPONDANCE-CHEMINS.txt` : le relecteur ne juge plus un chemin sous nom d'emprunt par son existence.
- **Annexe (TF-3253).** Une porte `NON_VERIFIE` n'envoie rien, avec ou sans annexe (ci-dessus ; la 1.19.0 rendait `REFUS` et
  `annexe_non_verifiee` avec une annexe seulement). `--pseudonymes` s'applique aux contenus et aux chemins de l'annexe, jamais au
  préfixe `projet/`.

- **Formules de nommage d'une personne (T15, revue 20261217a).** Après la porte des noms, le lanceur applique à la vue envoyée
  (contenus lus en texte, noms de fichiers, annexe comprise) et à la consigne de l'appelant la garde de `intentions/scripts/envoi.mjs` :
  `refusFormulesDeNommage` de `quality-oracles` (`lib/noms-texte.mjs`), importée, jamais recopiée (incident TF-3107 : un prénom réel
  après « décision de » avait atteint les 2 tiers). Après « décision(s) », « demande(s) », « avis », « accord(s) » ou « retour(s) »
  suivi de « de » ou « d' », un mot qui commence par une majuscule et compte 3 lettres au moins est refusé ; restent permis un mot en
  minuscules (« décision de la Factory »), un identifiant (« décision de D-86 ») et un sigle (« accord de CGU »). Un nom de produit
  capitalisé est refusé aussi, un pseudonyme de rôle (`Client-A`) de même : reformuler (« la décision du pilot »).
  - `REFUS`, code 2, `controle_noms.verdict: "REFUS"` avec `controle_noms.formules` (le nombre d'occurrences) ; le message dit
    `fichier:ligne` (`la consigne de l'appelant:2`, `projet/docs/a.md:3`), `fichier n°N` quand le NOM d'un fichier porte lui-même la
    formule, `(noms de fichiers):N` pour le chemin, jamais le mot. Pour un fichier de l'annexe, le remède `--exclure` est dit.
  - Elle ne dépend d'aucune table : la table des noms absente du poste (`NON_VERIFIE`) ne la lève pas. Fermée sur panne comme la porte :
    la porte des noms est là et `lib/noms-texte.mjs` manque ou n'exporte pas la fonction, `REFUS`. Sans la porte (lanceur hors d'un
    skill installé), rien à juger, `NON_VERIFIE` le dit déjà. Non lus : les binaires et les fichiers de plus de 5 Mo.
  - Mesuré le 17/12/2026 sur les 1 794 fichiers suivis de forge-agents (`9a7f2bb`) : 6 fichiers portent la formule, 13 occurrences
    (`contre-expertise`, `experts-forge`, et 4 fichiers de `quality-oracles` : fixtures, registre, la garde elle-même et son
    auto-test) ; ils se retirent d'une annexe par `--exclure`.

## Oracle des secrets (TF-3253)

Avant tout lancement de `relire`, `concevoir` et `image`, à blanc compris, le lanceur appelle `oracle-secrets.mjs` du skill
`quality-oracles`, comme `intentions/scripts/envoi.mjs`. L'oracle juge le dossier tel que l'agent le verra, consigne posée
comprise (`CONSIGNE-AGENT.md`, avec la demande d'une image), recopié dans la zone du lanceur avant toute écriture : les chemins
gardent leur forme, et la règle des fichiers de test de l'oracle s'applique comme dans le dossier.

- Verdict autre que PASS, code de sortie incohérent, oracle absent ou sortie illisible : `REFUS`, code 2, sans voie
  `NON_VERIFIE`. Le message dit le nombre de constats bloquants et les fichiers (`la consigne posée` pour la consigne), jamais
  la valeur ni le libellé de l'oracle.
- **Un refus se lit et se corrige sans rejouer l'oracle (T7, revue 20261217a).** Le message liste chaque constat bloquant, dix au
  plus, par fichier, ligne et règle, avec son acceptabilité (`config.txt:3 (affectation-en-clair, acceptable)`, ou `règle non
  nommée, non acceptable` pour un format de jeton), puis les remèdes : `--secrets-acceptes <f.json>` avec la forme exacte de
  l'entrée (`[{"fichier":"config.txt","ligne":3,"regle":"affectation-en-clair","motif":"<à écrire : …>","empreinte":"<16 hexadécimaux>"}]`), et pour un fichier de
  l'annexe `--exclure "<chemin du dépôt>"`, sans `projet/`. `controle_secrets.detail` porte tous les constats, 200 au plus
  (`detail_tronque` dit le reste) : {fichier, ligne, regle, acceptable, exclure pour l'annexe}, jamais la valeur ;
  `controle_secrets.acceptes_proposes` donne les entrées acceptables, motif vide à remplir, empreinte comprise. Un motif resté en chevrons est refusé
  en code 2 : le gabarit que le refus propose ne dit pas pourquoi la valeur est factice.
- La sortie porte `controle_secrets` {verdict, fichiers, constats, fichiers_en_cause, detail, duree_ms, duree_copie_ms} ; `duree_ms`
  mesure l'oracle seul.
- Non jugé : ce que l'oracle ne lit pas, ses dossiers `node_modules`, `.git`, `.venv`, `dist` et `build`, et les binaires.
- **Trois faux bloquants levés par l'oracle (TF-3256, quality-oracles 2.59.0).** Un en-tête de clé privée n'est bloquant que suivi
  d'un corps de 64 caractères base64 au moins ; sans corps (expression, mention, fixture courte) c'est un avertissement qui le
  dit. Une `generic-api-key` de gitleaks dans un fichier de test est un avertissement, comme l'affectation du scanner intégré.
  Les formats de jeton reconnus (`AKIA`, `ghp_`, `github_pat_`, `AIza`, `xox`, Bearer) restent bloquants partout.
  Le troisième, la valeur factice qu'aucune règle ne reconnaît, se règle par l'option ci-dessous.

### Accepter un constat par appel : `--secrets-acceptes <f.json>` (TF-3256)

Relecture du commit `90c64d7` le 16/12/2026 : 6 constats bloquants sur l'entrée, tous faux (note 20261216c du pilot). Quand le
refus vient d'une valeur factice qu'on sait telle, l'appelant la nomme au lieu de la retirer ou d'exclure le fichier. Le fichier
est un tableau JSON non vide d'entrées `{fichier, ligne, regle, motif, empreinte}` :

- `fichier` : le chemin relatif au dossier jetable, annexe comprise (`projet/src/a.mjs`), avec `/` ou `\`.
- `ligne` : un entier à partir de 1. `regle` : `generic-api-key` (gitleaks) ou `affectation-en-clair` (scanner intégré),
  les 2 seules règles acceptables. `motif` : 20 caractères au moins, qui disent pourquoi la valeur est factice.
- `empreinte` (T14, revue 20261217a) : celle de la ligne acceptée, le SHA-256 de la ligne sans fin de ligne (`\r` et `\n`), 16 premiers
  caractères hexadécimaux (majuscules admises), calculé sur la copie que l'oracle a lue. `controle_secrets.acceptes_proposes` la donne :
  reprendre l'entrée proposée et y écrire le motif suffit. Elle ne porte pas la valeur, mais une valeur factice courte se retrouve par
  essai : on n'accepte jamais une valeur réelle.
- Une entrée mal formée (motif court, ligne à 0, clé ou empreinte absente ou mal formée, fichier illisible ou vide) refuse l'appel en code 2 avant tout
  lancement ; le message nomme le rang et la clé, jamais le contenu.
- Un constat bloquant passe seulement si une entrée le nomme exactement par fichier, ligne et règle, avec l'empreinte de sa ligne.
  Une ligne modifiée à la même place sous la même règle n'hérite plus de l'acceptation : le constat reste bloquant, l'entrée est rendue à
  `acceptes_inutiles` avec la raison « la ligne a changé depuis l'acceptation », et le remède du refus dit de relire la ligne puis de
  reprendre l'entrée de `acceptes_proposes` (empreinte à jour). Un format de jeton, une clé
  privée avec corps, une autre règle de gitleaks restent un `REFUS`, même nommés : leur constat ne porte pas de règle acceptable.
  Les entrées rendent la ligne à `acceptes_inutiles`, sans bloquer, quand elles ne correspondent à rien.
- La sortie porte, avec l'option seulement, `controle_secrets.acceptes` (fichier, ligne, règle, motif, empreinte, jamais la valeur) et
  `controle_secrets.acceptes_inutiles` (les mêmes champs et une `raison` : « aucun constat bloquant à ce fichier, cette ligne et
  cette règle », ou « règle non acceptable »). Verdict `PASS` quand tous les constats bloquants sont acceptés ; sinon `REFUS` avec
  les constats restants comptés et « N autre(s) accepté(s) » dans le message.
- Le journal des gestes ajoute le seul nombre `secrets_acceptes`, sur la ligne d'un geste lancé avec l'option.
- Les constats de l'oracle portent `ligne` (le scanner intégré) et `regle` (affectation en clair, gitleaks) depuis
  quality-oracles 2.59.0 : avec un oracle plus ancien, rien n'est acceptable et le refus reste entier.
- Mesuré le 16/12/2026 sur l'annexe de forge-agents au commit `464d01d` (1 623 fichiers, 19 327 Ko) : 3,8 s pour l'oracle,
  2,5 s pour la copie, et `REFUS` sur 9 constats dans 5 fichiers (la fixture rouge de l'oracle, ses propres expressions, des
  exemples de documentation). Ces 5 chemins écartés par `--exclure`, 1 284 fichiers et 15 069 Ko passent en 2,6 s.

## L'annexe `projet/` de relire (TF-3253)

Étude 20261216b du pilot, option O2 ; décision du porteur D-295 (b) du 16/12/2026 : un produit client privé reçoit l'annexe
comme le pilot et les forges, sous la porte des noms et l'oracle des secrets. Le dossier jetable reste la règle ; l'annexe s'y
ajoute, consultable et non à relire.

- **Options.** `--annexe <dépôt>` : la racine d'un arbre de travail git (un sous-dossier est refusé). `--commit <sha>` : le commit
  figé, HEAD sans lui, écrit en SHA complet dans `annexe.commit`. `--exclure <motif>`, répétable : `*` dans un segment, `**` à
  travers les segments, `?` un caractère, sans égard à la casse ; un motif sans « / » vise un nom à toute profondeur, un motif
  avec « / » un chemin depuis la racine, un « / » final un dossier entier. Refusés en code 2 : `--annexe` avec `concevoir`, `image`
  ou `transcrire` ; `--commit` ou `--exclure` sans `--annexe` ; un dossier jetable qui porte déjà `projet/`.
- **Extraction.** `scripts/annexe.mjs` liste les fichiers suivis au commit (`git ls-tree`) et lit leurs contenus par `git show
  <commit>:<chemin>`, la fonction `lireAuCommit` de `intentions/scripts/preparer-dossier.mjs`, importée, plusieurs chemins par
  appel, la sortie découpée sur les tailles. Jamais l'arbre de travail : un fichier non suivi, ou modifié sans commit, n'entre pas
  tel qu'il est sur le disque. Mesuré sur forge-agents : 5,2 s pour 1 623 fichiers, contre 73 s estimées à un appel par fichier.
- **Exclusions**, chacune comptée dans `annexe.exclus`, un fichier dans une seule catégorie, dans cet ordre : `git` (un segment
  `.git`), `output` (`output/` à la racine), `node_modules`, `dist`, `build` et `venv` (`.venv/`), chacun à toute profondeur
  (T7 : l'oracle des secrets ne lit pas `dist/`, `build/` ni `.venv/`, ce qu'il ne lit pas ne part pas sans contrôle), `env` (`.env` et `.env.*`), `motifs` (détail par
  motif dans `annexe.motifs`), `liens` (liens symboliques), `sous_modules`, `reserves` (`INDEX-ANNEXE.txt` à la racine), `taille`
  (plus de 5 Mo), `binaires` (octet nul dans les 8 premiers Ko), `collisions` (2 chemins qui ne diffèrent que par la casse),
  `ecriture_impossible` (nom refusé par le système de fichiers).
- **Liste d'exclusions par dépôt (T7, revue 20261217a).** `references/reglages-annexe.json`, clé `depots`, donnée datée et
  sourcée (loi 4) : le nom du dossier du dépôt principal (celui qui porte `.git`, même quand l'annexe est tirée d'un arbre de
  travail lié) donne une liste de motifs qui s'ajoute à `--exclure`. La sortie dit ce qui a été appliqué, `annexe.exclusions_depot`
  {depot, motifs, date, sans_effet} ; un motif sans effet est une liste périmée. Entrée de `digit-ai-forge-agents` au 17/12/2026 :
  4 fichiers, tous des faux positifs de l'oracle des secrets (sa fixture rouge, ses expressions, un exemple de sa documentation,
  une valeur d'essai de recette), relevés sur l'annexe au commit `7396365` : 6 constats bloquants avant la liste, aucun après
  (mesuré par `--a-blanc --annexe`, 1 658 fichiers). Un dépôt absent de la liste n'a rien d'écarté. Un fichier qui contient un vrai
  secret ne s'y range jamais : il se retire du dépôt.
- **Fichiers d'instructions.** `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md` et `GEMINI.md`, à toute profondeur et sans égard à
  la casse, deviennent `<nom>.donnee.txt` (`annexe.renommes`) : un agent lit `AGENTS.md` comme une consigne.
- **Index et consigne.** `projet/INDEX-ANNEXE.txt` liste chaque fichier de l'annexe, sa taille et ses lignes, pour Gemini qui ne
  lance aucune commande. La consigne de `relire` porte un paragraphe : `projet/` est une annexe à consulter pour vérifier une
  prémisse, pas à relire en entier, figée au commit nommé, et un constat posé sur elle cite `projet/<chemin>` et la ligne.
  L'inventaire garde les fichiers de l'entrée et résume l'annexe en une ligne qui nomme l'index ; la borne de 200 ne la compte pas.
- **Délai (T5, revue 20261217a).** Le délai par défaut de `relire` se calcule hors annexe, puis un forfait d'annexe s'y ajoute,
  le tout borné à 1 800 s ; un `--delai` explicite prime et n'ajoute rien. Le forfait, 150 s, vit dans `references/reglages-annexe.json`
  (donnée datée et sourcée, lue seulement avec `--annexe` ; absente, illisible ou incomplète, elle refuse l'appel en code 2) et la
  sortie le dit : `annexe.forfait_delai_s` (0 avec `--delai`). Calibrage, mesuré sur le journal des gestes lu le 17/12/2026
  (6 gestes à annexe de 1 615 à 1 656 fichiers) : à même taille d'entrée, l'annexe ajoute 47 et 95 s chez Codex, 58 et 66 s chez Gemini
  (4 paires, plus grand excès 95 s) ; le cas qui a motivé la revue, Gemini à 603 s sur 698 accordées (86 %), passe à 71 % avec 150 s.
  150 s vaut 1,6 fois le plus grand excès mesuré. Non mesuré : une annexe d'une autre taille (le forfait est fixe) et une entrée de
  plus de 1 189 Ko avec annexe ; la donnée dit à partir de quand remesurer. Source, paires et choix : le fichier de données.
- **Journal.** Le journal ajoute `annexe_fichiers`, `annexe_ko`
  et `annexe_cites` : les fichiers distincts de `projet/` cités dans les constats, `preuves_lecture` et `fichiers_consultes` de la
  sortie JSON (`fichiers_lus` ne compte pas) ; `taille_entree_ko` et `nb_fichiers` restent hors annexe.
- **Sortie.** `annexe` {depot, commit, fichiers, ko, exclus, motifs, renommes, index, cites}, `cites` seulement avec un JSON lu.
- **Non jugé.** Un chemin suivi qui n'est pas de l'UTF-8, un objet Git LFS (son pointeur entre), le coût de la porte des noms
  sur un dépôt entier : environ 30 s sur les 1 625 fichiers de forge-agents, mesuré par différence.

## Les verdicts, en détail

| Verdict (code) | Geste | Cause | Ce que la sortie porte |
|---|---|---|---|
| `PRET` / `CLAUDE_SEUL` (0) | `etat` | des agents prêts, ou aucun | `disponibles`, `annonce` unique, `procedure` ; avec `--verifier`, `agents.<a>.verifie` {ok, motif, le} |
| `ABSENT` (0) | tous | l'agent n'est pas configuré | `message` : Claude fait la part de l'agent, ce n'est pas une erreur |
| `NON_VERIFIE` (0) | tous, à blanc compris | la porte des noms n'a rien pu juger : table absente du poste, ou lanceur hors d'un skill installé (1.20.0) ; rien n'est envoyé | `motif`, `message` : Claude fait le geste seul ; `controle_noms` |
| `REFUS` (2) | tous | usage, dossier sous un dépôt git, porte des noms, `--modele` dont le suffixe contredit `--effort` (V17), sauvegarde de la pseudonymisation qui subsiste (V15) | `message`, `controle_noms` |
| `REFUS` (2) | `relire`, `concevoir`, `image` | oracle des secrets autre que PASS, absent ou illisible ; annexe : usage, dépôt ou commit illisible, extraction en échec (TF-3253) | `message`, `controle_secrets`, `annexe` |
| `FAIL` (1) | tous | délai atteint sans livrable exploitable (V7) | `delai_atteint: true`, `delai_s`, statut `delai depasse`, `motif` avec le remède |
| `PARTIEL` (4) | `relire --json` | aucune preuve de lecture : aucun extrait de constat vérifié, ou, sans constat, aucun élément de `preuves_lecture` vérifié ; un nom de `fichiers_lus` ne prouve rien (T1, V4) | `json`, `preuve_lecture`, `motif` |
| `FAIL` (1) | `relire --json` | une clé `erreur` (ou `error`) renseignée sans constat substantiel, même à côté de métadonnées (`relecteur`, `avis_global`…) (T1, TF-3053) | `aveu_erreur: true`, `motif` qui cite l'agent |
| `PARTIEL` (4) | `relire --json` | extraits : plus de 20 % des extraits contrôlés introuvables ou non vérifiables, ou 3 introuvables au moins ; un extrait de moins de 15 caractères est non vérifiable (T4, V6) | `controle_extraits` {total, verifies, introuvables, non_verifiables} |
| `PASS` ou `PARTIEL` | `concevoir --json` | la réponse finale n'est pas un JSON lisible, mais des livrables sont écrits : le JSON est un compte rendu, jamais le livrable, les fichiers suivent le contrôle des livrables et les oracles de design (T1, revue 20261217a). Sans livrable écrit : FAIL, motif qui nomme le JSON illisible | `json_illisible: true`, `avertissement` ; la consigne posée rappelle le JSON attendu |
| `PASS`, `PARTIEL` ou `FAIL` | `concevoir --json` | le compte rendu est un JSON valide mais vide (`{"livrables":[],"notes":""}`) : il ne vaut pas le PARTIEL « n'a probablement lu aucun fichier » de `relire` ; le contrôle des livrables et les oracles de design jugent les fichiers, FAIL sans fichier écrit (R4, revue 20261217a) | `json_vide: true`, `avertissement` |
| `FAIL` (1) | `relire` | un fichier d'entrée modifié ou supprimé pendant la relecture (T22) ; un fichier neuf n'ajoute qu'un `avertissement` | `motif` |
| `FAIL` (1) | `relire --json` | JSON illisible (en `concevoir`, voir T1 plus bas : un compte rendu illisible ne fait pas échouer) ; le JSON brut se lit désormais avant tout bloc de code (T2) | `reponse` |
| `FAIL` (1) | `relire`, Antigravity | une permission refusée (TF-2915) ; aucun contournement n'existe | `outil_refuse`, `motif` |
| `FAIL` (1) | Antigravity | enveloppe JSON d'Antigravity illisible : erreur de protocole, distincte d'un échec du modèle (T23) | `motif` |
| `PARTIEL` (4) | `concevoir` | délai atteint, livrables écrits (TF-2856) | `livrables`, `motif` |
| `FAIL` ou `PARTIEL` | `concevoir` | un livrable déclaré par `--livrables` manque, ou est resté identique à l'entrée : FAIL, ou PARTIEL si d'autres sont exploitables (T3, V2) | `livrables_manquants`, `livrables_inchanges` |
| `PARTIEL` (4) | `concevoir` | emplacement de gabarit non rempli, erreur JavaScript au chargement, ou banc de chargement en panne, rendu comme erreur de chargement et non plus comme « non vérifié » (TF-2916, T5) | `livrables_suspects`, `emplacements_non_remplis`, `erreurs_chargement` |
| `PARTIEL` (4) | `concevoir` | une page FAIL à `render_page.py` ou à `run-oracles-design.mjs`, joués par le lanceur après le contrôle des livrables, ou un oracle planté, y compris par un code 2 au verdict PASS ou FAIL ou par la borne par page épuisée (T18, V5, T12) | `oracles_design` {joue, motif, resultats: [{page, verdict, bloquants, plante, oracles}]} ; `controle.oracles_design` résume joués, sautés et plantés ; oracles absents : PASS, et `controle` le dit |
| `FAIL` (1) | `image` | fichier demandé absent, vide, sans signature PNG ou tronqué avant `IEND` ; un PNG valide donne ses dimensions, lues dans l'en-tête (T3, V26) | `motif` |
| `PARTIEL` (4) | `transcrire` | horodatages en recul ou illisibles, couverture hors de 85 à 105 % de `--duree`, tours invalides (T11) | `controle` ; aucun tour valide : FAIL |

Horodatages admis (T11) : `M:SS`, `MM:SS`, `H:MM:SS`, avec une fraction `.mmm` ou `,mmm` ignorée, et une plage
`a-b` ou `a–b` dont seul le début compte. Un tour valide porte un `texte` et un `locuteur` non vides.

## `etat --verifier` (T15)

`etat` dit ce qui est installé et connecté, d'après des fichiers. `etat --verifier` y ajoute une sonde réelle, bornée à 60 s par
agent, et rend `agents.<agent>.verifie` {ok, motif, le}. Codex connecté par une clé d'API (« Logged in using an API key » dans
`codex login status`) rend `disponible: false` avec son motif : une clé facture chaque appel. Le dernier succès se garde dans
`~/.digit-ai/agents-tiers.json` (`dernier_succes`), et `etat` sans `--verifier` le rend. Codex et `agy` se cherchent aussi dans le
PATH quand les chemins par défaut manquent ; `AGENT_TIERS_CODEX_JS` et `AGENT_TIERS_AGY_JS` les remplacent dans les recettes.

La sonde ne demande qu'un « OK » : elle tourne à l'effort `low` (T22 de la revue 20261217a), `-c model_reasoning_effort=low` pour Codex,
le suffixe `-low` du modèle et `--effort low` pour Antigravity ; un modèle d'Antigravity sans suffixe d'effort se sonde tel quel, sans
`--effort`. Le motif d'une sonde réussie nomme le modèle sondé. La marque du poste (`agents-tiers.json`) s'écrit dans un fichier
temporaire du même dossier puis par renommage : deux lanceurs en parallèle ne lisent plus une marque à moitié écrite, qui serait
« illisible » et garderait l'annonce close. Un renommage qui échoue laisse l'ancienne marque et ne laisse aucun fichier temporaire.
Non réglé : deux écritures simultanées de clés différentes peuvent encore se perdre l'une l'autre, la dernière gagne.

## Clé d'API et dépense (T29, D-298 (b))

Le lanceur n'emploie jamais de clé d'API ; seule exception, la transcription après un FAIL mesuré du geste `transcrire` et
l'accord du porteur sur la dépense. Depuis D-298 (b) du 16/12/2026, cet accord s'écrit sur la commande :
`FORGE_DEPENSE_GO="<mots du porteur>"` (10 caractères au moins). Sans lui, la garde de commande du pilot
(`oracles/hook-gardes-commande.mjs`) refuse toute clé d'API fournie à `agent-tiers.mjs`, et `FORGE_POSTE_GO` y garde de même
un téléchargement d'exécutable ou un exécutable lancé depuis un dossier temporaire.

## Journal des gestes (T14)

Chaque geste d'agent (`relire`, `concevoir`, `image`, `transcrire` ; ni `etat`, ni `verifier-extraits`, ni `--a-blanc`, V25) ajoute
une ligne à `agents-tiers-journal.jsonl`, sous `FORGE_UTILISATEUR_DIR` ou `~/.digit-ai` : {ts, geste, agent, modele, effort,
duree_s, verdict, statut, extraits {total, verifies, introuvables, non_verifiables} ou null, fichiers_ecrits (un nombre),
version_skill, delai_s, taille_entree_ko, nb_fichiers, essai, demande, objet}, plus {annexe_fichiers, annexe_ko, annexe_cites} sur la
ligne d'un geste à annexe seulement (TF-3253). `essai` se lit dans `AGENT_TIERS_ESSAI` (1 sinon),
`demande` dans `AGENT_TIERS_DEMANDE` (null sinon), et `objet` dans `AGENT_TIERS_OBJET` (`porteur`, `challenge`, `banc` ou
`recette` ; null sinon, et pour toute autre valeur), que `trio.mjs` pose (STR-1, STR-3 : le bilan sépare le travail du porteur des
bancs, des recettes et des challenges) ; `taille_entree_ko` et `nb_fichiers` permettent de calibrer les délais. Aucun chemin,
aucun contenu, aucun nom.
`AGENT_TIERS_JOURNAL=0` le coupe, et une écriture qui échoue ne change pas le verdict. Le journal mesure durées et verdicts par
membre ; la part des constats que Claude retient se lit dans le journal d'arbitrage (`confronter.mjs --clore` et `--bilan`, T6,
section « confronter.mjs »). `annexe_cites` compte des fichiers consultés, pas des constats retenus : les constats posés sur
l'annexe se lisent au journal d'arbitrage.

## trio.mjs (T13)

```
node trio.mjs relire|concevoir|image --entree <dossier> (--consigne <f>|--prompt <t> --nom <x.png>) [--json] [--livrables a,b]   (`--entree` est facultatif pour `image` : T23, chaque agent reçoit un dossier vide)
     [--pseudonymes <table>] [--correspondance <table>] [--delai <s>] [--modele <id>] [--effort <niveau>]
     [--reponse-claude <fichier>] [--annexe <dépôt git> [--commit <sha>] [--exclure <motif>]…] [--secrets-acceptes <f.json>]
     [--travail <dossier hors dépôt>] [--garder] [--reprendre | --relancer codex|antigravity] [--objet porteur|challenge|banc|recette] [--sortie <f>]
node trio.mjs clore --travail <dossier> [--arbitrage <f>] [--sortie <f>]
node trio.mjs bilan [--objet <objet>] [--depuis AAAA-MM-JJ] [--sortie <f>]
```

- **Objet de la demande (STR-1, STR-3).** `--objet` dit pour qui la demande est faite : `porteur` (le défaut, et la sortie dit alors
  `objet_par_defaut: true`), `challenge` (un challenge du Trio par le Trio), `banc` ou `recette` ; une autre valeur est refusée en code 2.
  `trio-etat.json` le garde (`objet`), un objet autre que `porteur` entre dans la demande (une reprise exige le même), et chaque
  lancement le passe au lanceur par `AGENT_TIERS_OBJET`, que le journal des gestes recopie ; `clore` l'inscrit au journal d'arbitrage.
  Les recettes posent `recette`.
- **Confrontation enchaînée (STR-3).** Avec `--reponse-claude`, `relire` joue lui-même, à la fin du lancement, la commande de
  confrontation de `consigne` : `confrontation.json`, `arbitrage-tableau.md` et `arbitrage-details.md` s'écrivent sous `--travail`,
  et `arbitrer` rend {verdict, tableau, details, fichier_arbitrage, confrontation, commande_clore, consigne} (plus `motif` sur un
  PARTIEL). Il ne porte aucun texte de constat ni la correspondance des étiquettes. Une confrontation qui n'aboutit pas (réponse de
  Claude illisible, sceau rompu) laisse le verdict des agents tel quel : `arbitrer` ne porte que {verdict, motif}, et `consigne`
  garde la commande pour la rejouer. Sans `--reponse-claude`, rien ne change : Claude scelle sa réponse, puis joue `consigne`.
- **Clôture (STR-3).** `trio.mjs clore --travail <dossier> [--arbitrage <f>]` lit `trio-etat.json` (demande, objet), exige
  `confrontation.json` et le fichier d'arbitrage (`<travail>/arbitrage.json` par défaut), joue `confronter.mjs --clore` avec
  `--demande` et `--objet`, puis rend `ligne` (celle du journal d'arbitrage), `correspondance` (étiquette → membre, lue dans la
  confrontation) et `revelation` (le contenu de `revelation-trio.json`). Code 2 sans état, sans confrontation, sans arbitrage, ou
  quand la clôture refuse l'arbitrage (un groupe oublié, une livraison mal formée) ; rien n'est alors écrit.
- **Bilan (STR-1 à STR-4).** `trio.mjs bilan` lit le journal des gestes et le journal d'arbitrage et rend, par stratégie, chaque
  indicateur {numerateur, denominateur, valeur, source} ; `--objet` et `--depuis AAAA-MM-JJ` filtrent les lignes. STR-1 :
  `apport_propre` (demandes closes où un groupe vu par les seuls tiers est retenu) et `apport_livre` (livraison déclarée, constats
  appliqués, oracle PASS) ; STR-2 : `conception_aboutie` et `image_aboutie` (gestes lancés PASS ou PARTIEL avec un fichier écrit) ;
  STR-3 : `cloture` (demandes du journal des gestes closes au journal d'arbitrage) et `duree_mediane_s` (par demande, la plus longue
  somme des durées d'un agent, essais bout à bout) ; STR-4 : `ecart_tiers` et `graves_ecartes` (groupes vus par un tiers au moins et
  écartés). Une demande est lancée quand un agent l'a reçue (PASS, PARTIEL ou FAIL) ; une transcription n'est pas une demande du
  Trio ; une clôture rejouée compte une fois. STR-5 se lit dans les revues (`non_mesure`). Sans ligne, `valeur` vaut null avec un
  `motif`, jamais une erreur. `confronter.mjs --bilan` reste.
- **Porte des noms non vérifiée (contrainte).** Un lanceur qui rend `NON_VERIFIE` n'a rien envoyé : l'agent compte comme un agent
  non vérifié. Avec 2 agents, un à blanc `NON_VERIFIE` ne laisse lancer aucun des 2 ; sans agent qui ait reçu le geste, la sortie
  rend `CLAUDE_SEUL` en code 0 et `consigne` dit que Claude fait le geste seul.

- **Sceau de la réponse de Claude (T2, `relire` seulement).** `--reponse-claude <fichier>` s'admet avec toute relecture arbitrée,
  avec ou sans `--annexe` (qui l'exige toujours). Le fichier ne part jamais aux agents : un fichier rangé dans `--entree` est refusé
  en code 2 (il partirait aux 2 tiers). `trio.mjs` relève son empreinte SHA-256 et l'heure, les écrit dans `trio-etat.json`
  (`reponse_claude` : `chemin`, `empreinte`, `scelle_le`) avant de lancer le premier agent, et les rend dans sa sortie. La réponse
  entre dans la demande : une reprise refuse un fichier dont l'empreinte a changé. La commande de `consigne` porte alors le chemin de
  la réponse et `--etat <trio-etat.json>` : `confronter.mjs` refuse (code 2, rien d'écrit) une réponse dont l'empreinte n'est plus
  celle d'avant le lancement, et un état sans sceau.

- **Secrets acceptés (TF-3256).** `--secrets-acceptes <f.json>` va aux 3 gestes, en chemin absolu, aux 2 lanceurs ; un fichier absent est
  refusé en code 2. Il fait partie de la demande : une reprise (`--reprendre`) exige la même option.

- **Annexe (TF-3253, `relire` seulement).** `trio.mjs` résout le commit une fois (HEAD sans `--commit`) et passe `--annexe`,
  `--commit <sha>` et chaque `--exclure` aux 2 lanceurs ; `trio-etat.json` garde ce commit (`annexe_commit`), et une reprise relance
  sur lui même si HEAD a bougé. Aveugle de l'auteur : un dépôt d'annexe qui contient le dossier de travail (ou le dossier
  temporaire du poste, sans `--travail`) ou la réponse de Claude est refusé en code 2 ; `--reponse-claude <fichier>`, la réponse
  écrite et scellée avant le lancement (sceau ci-dessus), est donc exigé avec `--annexe`, et ne part jamais au lanceur. La sortie porte `annexe`
  {depot, commit, exclure, puis fichiers, ko, exclus, renommes, motifs du lanceur}, jamais un compte de fichiers cités par agent ;
  le résumé de chaque agent porte `controle_secrets`.

- Lit `etat`. Un agent dont `dernier_succes` manque ou date de plus de 24 heures passe par `etat --verifier` ; un agent non
  vérifié n'est pas lancé, rend `NON_VERIFIE` avec le motif de sa sonde, et Claude fait sa part (V18). Aucun agent prêt :
  `CLAUDE_SEUL`, code 0, rien n'est créé.
- Copie l'entrée dans `<travail>/<agent>/` pour chaque agent prêt, sans `.git`, sans `.env` ni `.env.*`, sans lien symbolique ;
  `--travail` sous un dépôt git, ou existant et non vide au premier lancement, est refusé (V21), et sans `--travail` un dossier
  neuf se crée sous le dossier temporaire du poste. Son chemin s'écrit sur la sortie d'erreur dès sa création (V7).
- Relaie `--delai`, `--modele` et `--effort` au lanceur (V3) ; ils ne font pas partie de la signature de la demande et peuvent
  changer d'une reprise à l'autre. Pose `AGENT_TIERS_DEMANDE` et `AGENT_TIERS_ESSAI` pour le journal (V25).
- Joue UNE fois les contrôles avant envoi quand 2 agents partent (T16, revue 20261217a). Le lanceur appelé seul garde la porte des
  noms et l'oracle des secrets ; `trio.mjs` joue un seul `agent-tiers.mjs … --a-blanc` sur une copie jetable de l'entrée
  (`<travail>/base-controles/`, retirée ensuite) avec les options de la demande, et, si le lanceur rend `A_BLANC`, écrit
  `<travail>/base-scellee.json` : `empreinte_base` du lanceur et ses 2 verdicts. Les lanceurs reçoivent `--base-scellee <ce fichier>`,
  recalculent l'empreinte de ce que les 2 contrôles jugent (chaque fichier de la vue et son contenu, la demande de l'appelant, les
  constats acceptés ; pas le texte que le lanceur écrit propre à chaque agent) et ne reprennent les verdicts que si elle concorde, relances
  comprises. Une empreinte qui diffère, un fichier illisible ou des verdicts douteux (secrets non PASS) font rejouer les contrôles :
  la sortie du lanceur dit `base_scellee` « utilisée » ou « écartée : <motif> », `controle_noms` et `controle_secrets` portent
  `base_scellee: true` quand ils viennent du sceau. Un à blanc refusé ne scelle rien : chaque lanceur joue ses contrôles et refuse
  lui-même. Un seul agent à lancer : aucun à blanc. La sortie de `trio.mjs` porte `base_scellee` `{scellee, empreinte}` ou
  `{scellee: false, verdict}`. L'extraction de l'annexe reste jouée par chaque lanceur, qui la pose dans la copie de son agent.
  Non jugé : le préambule et le rappel d'outil propres à chaque agent, écrits par le lanceur, ne repassent pas les contrôles pour
  le second agent ; une entrée modifiée entre le sceau et le lancement d'un lanceur change l'empreinte et fait rejouer les contrôles.
- Lance les agents en parallèle par le lanceur, appelé en sous-processus. Relance une fois un FAIL au délai (`delai_atteint`), à
  `--delai` égal à 2 × `delai_s`, un PARTIEL de relecture dont `preuve_lecture.ok` est faux, un FAIL d'aveu (`aveu_erreur`), et, en `relire`, un FAIL au
  statut `json illisible` ou `erreur de protocole` (T8, revue 20261217a) ; tout autre verdict se rend tel quel, et un PARTIEL au délai garde ses livrables (V7).
- Garde l'état dans `<travail>/trio-etat.json`, version 2 : `demande`, empreintes de l'entrée et de la consigne, empreinte de
  chaque sortie, et par tâche un manifeste `manifeste` {essai, livrables : nom → SHA-256} des livrables ressortis (T13, revue 20261217a).
  `--reprendre` (avec `--travail`) ne relance pas une tâche finie dont la sortie et les livrables du manifeste sont intacts, relance une tâche
  interrompue ou dont la sortie a disparu ou changé, ou dont un livrable a disparu de `livrables/<agent>/` ou changé d'empreinte (le motif
  `reprise` le nomme, la relance remet le livrable), et refuse une entrée ou une consigne modifiée, un état de version 1, une
  autre demande ou une tâche dont le processus vit encore. `--relancer <agent>` relance un agent fini, en échec ou non, sur le
  même `--travail`, l'essai suivant gardé dans `sorties/` (V8) ; le compteur de relances de cet agent repart à 0, il garde sa relance
  automatique (T8).
- Ressort dans `<travail>/livrables/<agent>/` l'union de `fichiers_ecrits`, des noms de `--livrables` et de `--nom` présents et
  non vides, vérifie chaque copie par empreinte, garde chaque essai dans `<travail>/sorties/`, puis retire les seules copies que
  l'exécution a créées, sauf `--garder` ; une copie non vérifiée garde le dossier de l'agent (`copies_non_verifiees`,
  `dossier_garde`) (V1). Un fichier resté identique à celui de l'entrée ne ressort jamais, même nommé par `--livrables` (le résumé le
  liste dans `livrables_inchanges`) ; un agent en FAIL ne ressort que les fichiers que le contrôle des livrables du lanceur a admis,
  ceux de son champ `livrables`, absent d'un FAIL ordinaire : aucun (T13).
- Rend `{verdict, objet, agents: {codex, antigravity}, croisement, revelation, annonce, arbitrer, consigne}`, sans aucun texte de constat. Le résumé
  de chaque agent recopie `motif`, `statut`, `message`, `avertissement` et `alerte_noms` du lanceur, et `erreur_fin` quand le motif
  manque, avec les noms de Codex, de Gemini, d'Antigravity, de GPT et les identifiants de `references/modeles-tiers.json`
  masqués (T4) : rien de ce que Claude lit avant d'arbitrer ne nomme un modèle. Le résumé ne porte ni `modele` ni compte
  d'extraits ; ils sont dans `<travail>/revelation-trio.json` (par agent : modèle, constats, `controle_extraits`), que `revelation`
  nomme et que Claude lit après l'arbitrage. Les clés `codex` et `antigravity`, les chemins et les verdicts restent : ils servent
  à relancer et à confronter, et n'attribuent aucun constat. Avec `--annexe`, le résumé de chaque agent porte `reglages_annexe`
  (R3) : le `forfait_delai_s` (T5, 0 avec `--delai`) et les `exclusions_depot` (T7 : dépôt, motifs, date, motifs `sans_effet`) que
  le lanceur a posés dans `annexe`, noms de modèle masqués comme le reste ; ils restent aussi dans `sorties/<agent>.json`. `croisement` porte `{vu_par_1, vu_par_2, constats_total, sources}` sur les seules sorties PASS ou PARTIEL, sans compte
  par agent nommé (V9, V13), un accord ne comptant qu'entre extraits vérifiés d'après le contrôle du lanceur et défauts concordants (T11), ou les livrables (`concevoir`, `image`). `consigne` donne la commande `confronter.mjs` complète
  et exécutable telle quelle (T3) : chemin absolu, `--dossier` vers l'entrée, les seules sources qui ont rendu une sortie,
  `--correspondance` quand le lancement l'a reçue, `--annexe` et `--commit` (le commit résolu) avec une annexe, `--etat` quand
  `--reponse-claude` a été donnée (T2), `--md`, `--details` et `--sortie` sous le dossier de travail ; le seul emplacement qui
  reste est `<reponse-claude.json>`, sans `--reponse-claude`. En conception, elle donne la commande
  `confronter.mjs --variantes` (dossiers `livrables/<agent>` des tiers qui ont rendu, `--sortie <travail>/variantes`), où ne reste
  que le dossier des livrables de Claude. En `relire`, `cloture` (R5, champ à part : la commande de `consigne` reste celle que les
  recettes jouent telle quelle) donne `{commande, arbitrage, confrontation, demande, consigne}` : `commande` est
  `confronter.mjs --clore <travail>/arbitrage.json --confrontation <travail>/confrontation.json --demande <demande>`, la
  confrontation étant le `--sortie` de la commande de `consigne`. Claude écrit le fichier d'arbitrage à l'emplacement `arbitrage`
  après avoir arbitré, puis joue la commande : la demande de `trio-etat.json` entre dans la ligne du journal d'arbitrage sans être
  recopiée, et se retrouve dans les lignes du journal des gestes (V25). Verdict : PASS (0), PARTIEL (4) si un
  agent n'a pas rendu PASS, FAIL (1) si tous ont échoué, REFUS (2), avec `remede` : `--pseudonymes` quand la porte des noms a
  refusé.

## confronter.mjs (T8)

```
node confronter.mjs --claude <c.json> [--codex <x.json>] [--antigravity <g.json>] --dossier <d> [--correspondance <table>]
     [--etat <trio-etat.json>] [--annexe <dépôt git> --commit <sha> [--exclure <motif>]…] [--sortie <f>] [--md <f>] [--details <f.md>]
node confronter.mjs --variantes --claude <dossier> --codex <dossier> --antigravity <dossier> --sortie <dossier> [--revelation <f>]
node confronter.mjs --clore <arbitrage.json> --confrontation <f.json> [--demande <id>] [--objet <objet>]   (T6 : une ligne au journal d'arbitrage)
node confronter.mjs --bilan                                               (T6 : le journal agrégé par geste et par membre)
```

Lit la réponse scellée de Claude et les sorties des tiers (`<travail>/sorties/<agent>.json` ou un JSON de constats nu, qui passe
aussi par `verifier-extraits`). Une source dont le verdict du lanceur est FAIL ou REFUS n'entre ni dans les groupes ni dans la
matrice : elle est nommée par son étiquette (`sources_ecartees`) et rend PARTIEL (V13). Regroupe les constats par lieu (même
fichier, lignes à 3 près ; un nom seul ne rapproche que si l'un des 2 chemins n'a pas de dossier) ou par titre proche, un constat
par source et par groupe ; le couple `fichier`/`ligne` se lit avant toute chaîne « fichier:ligne », jamais dans l'extrait, et les
listes `fichiers_lus`, `preuves_lecture`, `non_verifie`, `ce_qui_tient`, `constats_ecartes`, `sources`, `premisses_non_verifiables` et
`fichiers_consultes` ne sont pas des constats (V14, T23). **Un accord ne se compte qu'entre extraits vérifiés et défauts
concordants (T11)** : 2 constats ne font « vu par 2 » que si leurs extraits sont tous deux « vérifiés » et leurs titres proches ; un extrait
introuvable, non vérifiable, absent, non contrôlé ou « hors de la vue des tiers » (R2), ou un rapprochement par le seul lieu
(même fichier, 3 lignes d'écart, titres sans rapport), laisse chaque constat dans son groupe, vu par ses seules sources d'accord, avec
`a_confirmer` : [{n, motif}] (le numéro du groupe voisin) et la mention « rapprochement à confirmer » dans le tableau et le détail. Étiquette les sources A, B, C par un tirage au hasard ; rend la matrice « vu par 1, 2 ou 3 » ; passe la réponse de Claude
par `verifier-extraits` (avec `--correspondance` relayée) ; marque l'extrait de chaque constat. `--annexe <dépôt> --commit <sha>`
(ensemble, le commit de `annexe.commit` dans la sortie de `trio.mjs`) relaient l'annexe à ce contrôle, pour la réponse de Claude et
pour une source tierce nue : un extrait cité sur `projet/<chemin>` y est vérifié au commit figé (T3). `--exclure <motif>` (répétable,
avec `--annexe` seulement ; la commande de `trio.mjs` relaie ceux du lancement, R2) marque « hors de la vue des tiers » l'extrait exact
cité sur un fichier de l'annexe qu'un motif exclut, que les tiers n'ont pas reçu : il ne fait aucun accord et sort des `verifies` du contrôle
de Claude (`hors_vue_des_tiers` les compte). `--etat` compare, avant tout
travail, l'empreinte de la réponse de Claude à celle que `trio.mjs` a gardée avant le lancement (T2) : une réponse modifiée depuis est
refusée en code 2, rien n'est écrit, et la sortie porte `sceau_claude` quand elle est tenue. `--md` écrit le tableau
d'arbitrage à remplir ; `--details` écrit, pour chaque groupe et sous chaque étiquette, titre, lieu, extrait, preuve et
proposition, noms de modèle masqués (V9) ; le titre et le lieu de chaque ligne du tableau et de la sortie standard le sont aussi,
ainsi que les identifiants de `references/modeles-tiers.json` en entier (T4) ; un nom pris entre 2 caractères de chemin ou d'identifiant
(lettre, chiffre, tiret, tiret bas, barre oblique, antislash, point), comme `delegue-a-codex-et-gemini/scripts/trio.mjs:200`, n'est pas
masqué, un nom isolé l'est toujours (R1) ; `--variantes` anonymise tout nom, composé ou non. Les comptes par étiquette (`comptes_par_etiquette`) et la correspondance des étiquettes
(`revelation`) ne sortent que dans le fichier `--sortie`. Verdict : PASS (0), PARTIEL (4) dès qu'un extrait de Claude est
introuvable ou non vérifiable, que son contrôle n'a pas pu se jouer ou qu'une source est écartée, REFUS (2) sur un usage faux.
Une gravité « medium », « moyen » ou « modéré » est rangée en « non classé » (V31). Le regroupement est une proposition :
l'arbitrage le corrige. L'aveugle tient entre Codex et Gemini ; Claude reconnaît ses propres titres.

**Journal d'arbitrage (T6, revue 20261217a).** Une fois le tableau arbitré, `node confronter.mjs --clore <arbitrage.json>
--confrontation <f.json>` (le `--sortie` de la confrontation, d'où il lit `revelation` : il se joue après l'arbitrage, jamais
avant) ajoute UNE ligne par demande à `agents-tiers-arbitrage.jsonl`, à côté du journal des gestes (`FORGE_UTILISATEUR_DIR` ou
`~/.digit-ai`), coupé par la même variable `AGENT_TIERS_JOURNAL=0` ; une écriture qui échoue ne change pas le verdict. Le fichier
d'arbitrage, que Claude remplit :

```json
{ "geste": "relire", "demande": "<identifiant de trio-etat.json, facultatif>",
  "groupes": [ { "n": 1, "decision": "retenu", "gravite": "grave", "annexe": false },
               { "n": 2, "decision": "écarté" } ],
  "livraison": { "constats_appliques": 1, "oracle": "oracle-synthese", "verdict": "PASS" } }
```

`livraison` (facultatif, STR-1) dit ce que le livrable remis a pris des constats retenus : `constats_appliques` (un entier), `oracle`
(le nom court de l'oracle qui a jugé le livrable, jamais un chemin) et son `verdict` (`PASS`, `PARTIEL`, `FAIL` ou `NON_JOUE`) ; une
livraison mal formée est refusée en code 2. `--objet` (porteur, challenge, banc, recette), que passe `trio.mjs clore`, inscrit l'objet
de la demande ; un arbitrage qui en porte un autre est refusé.

`n` est le numéro du groupe du tableau ; `decision`, `retenu` ou `écarté` ; `gravite`, la gravité recomptée à la source (absente :
celle du tableau) ; `annexe` vaut `true` quand le constat porte sur un fichier de l'annexe ; `geste` vaut `relire` par défaut.
`--demande <identifiant>` (R5), que donne le champ `cloture` de `trio.mjs`, inscrit la demande dans la ligne quand l'arbitrage n'en
porte pas ; un arbitrage qui porte une autre demande est refusé (code 2), un identifiant qui n'a pas la forme demandée aussi.
Chaque groupe du tableau y figure une fois : un arbitrage partiel est refusé (code 2), il fausserait le bilan par membre. La
ligne porte `ts`, `geste`, `version_skill`, `demande`, `objet`, `groupes`, `retenus`, `ecartes`, `graves_ecartes`, `vu_par`,
`retenus_par_gravite`, `annexe {groupes, retenus}` et, par membre (`claude`, `codex`, `antigravity`), `vus`, `retenus`, `ecartes`,
`seuls` (constats que ce membre est seul à porter), `seuls_retenus`, `annexe`, `annexe_retenus` ; depuis la 1.20.0, `tiers`
{groupes, retenus, ecartes, graves, graves_ecartes} (les groupes qu'un tiers au moins a vus, STR-4), `tiers_seuls` {groupes, retenus}
(ceux que les seuls tiers ont vus, STR-1) et `livraison` (null sans elle). Aucun chemin, contenu, titre,
étiquette ni nom de personne. `node confronter.mjs --bilan` somme le journal par geste puis par membre (`part_retenue` = retenus
÷ vus) ; une ligne illisible se compte dans `ignorees`. Les recettes écrivent dans un `FORGE_UTILISATEUR_DIR` jetable, jamais dans
le journal du porteur.

`--variantes` (V10) tire A, B, C au hasard pour les dossiers de livrables de conception, les copie sous `<sortie>/A`, `B`, `C`
sans `.git`, `node_modules` ni `.env*`, noms de modèle masqués dans les noms et les textes, joint les captures à 375 et 1 280 px
quand `render_page.py` est présent (sinon le dit), signale les binaires qui portent un nom de modèle (`binaires_a_verifier`) et
écrit la révélation dans un fichier à part, hors du dossier des variantes.

## verifier-regles-jugees.mjs (T18)

Lit dans le code des oracles chaque règle bloquante qu'ils jugent sur une page : passe de fichier de `run-oracles-design.mjs`
(`add('bloquant', …)` de chaque oracle lancé), table `FAMILLES` de `render_page.py`, codes de `check_html.py`. Chacune doit être
citée par `regles-jugees-concevoir.md` ou écartée avec un motif d'au moins 30 caractères dans `regles-jugees-exclusions.json` :
sinon FAIL, la règle et son oracle nommés. Une exclusion vaut pour le couple oracle et règle, jamais pour l'identifiant seul ;
une exclusion sans oracle ne couvre rien et se signale (V30). Au 15/12/2026 : 128 règles bloquantes lues, 50 citées, 1 exclue, 4 oracles exclus avec
leur motif. Non lus : les oracles joués hors de la passe de fichier, `oracle-a11y.py`, les échéances qui durcissent une famille.

## La chaîne audio

`transcrire-reunion.mjs` découpe, transcrit et assemble une réunion (TF-3184, détail dans `historique.md`). Usage complet :
`--audio --travail --transcript --contexte|--fichier-contexte --titre --date [--debut HH:MM] [--participants "A ; B"] [--source]
[--tranche-s 1125] [--refaire | --refaire-tranches 2,5] [--parallele 1-3] [--chevauchement-s 0-15] [--delai] [--modele] [--effort]
[--sortie]`, et `--aide`. Une option inconnue, sans valeur ou un mot isolé refuse en code 2, sans rien découper (T20).

- Avant toute découpe, la chaîne joue `etat --verifier` et juge Antigravity (T21 de la revue 20261217a). Installé et connecté mais en
  échec, elle rend FAIL en code 1 (`motif_code: sonde_en_echec`, `sonde.motif`) sans rien découper ni écrire ; non installé, non
  connecté ou sonde illisible, elle continue et `sonde` le dit. Chaque tranche lance le lanceur avec `AGENT_TIERS_DEMANDE` (un
  identifiant de 12 hexadécimaux par réunion, gardé dans `demande.json` du dossier de travail et rendu à `reunion.demande`) et
  `AGENT_TIERS_ESSAI` (le rang de l'essai de la tranche) : le journal des gestes relie tous les essais d'une réunion. La sonde de
  Codex, jouée par le même geste, n'entre pas dans le jugement.
- Le contexte nomme le client : sans table des noms sur le poste, le lanceur rend `NON_VERIFIE` sans rien envoyer, et la chaîne
  s'arrête comme pour un agent absent (`NON_VERIFIE`, code 0, `motif_code: porte_non_verifiee`), aucune tranche transcrite, la
  découpe gardée pour une reprise (1.20.0, contrainte « aucun nom de client chez un tiers »).
- `--parallele <n>` (T24, défaut 1, au plus 3) : tranches en parallèle borné, ordre conservé. Le gain sur le quota réel n'est pas
  mesuré : le défaut reste 1 tant qu'un essai sur 2 tranches ne l'a pas établi.
- À la reprise, `decouper.py` réutilise les tranches intactes (empreinte par tranche dans l'index) au lieu de tout réécrire.
- `provenance.json` par tranche : empreintes de la tranche et du contexte, modèle demandé, `effort_demande`, `modele_effectif`
  (lu par un lancement `--a-blanc` du lanceur, environ 3 s, ou `--modele`), version du contrat (3 depuis la 1.14.0). Un autre
  modèle effectif, un autre effort, un autre contrat ou une tranche altérée refont la tranche (V23) ; un contexte différent arrête
  tout, garde TF-3184 (code 1, tranches nommées, remède `--refaire-tranches`). Un dossier de travail transcrit sous le contrat 2
  voit donc toutes ses tranches refaites à la reprise. Un dossier antérieur, sans provenance mais au même `contexte.txt`, se reprend
  sans relance.
- `--chevauchement-s <s>` (défaut 0, au plus 15, au plus la moitié d'une tranche) : l'assemblage ne retire un tour de la zone
  recouverte que si la tranche voisine porte un tour équivalent (repère à 5 s au plus, texte ressemblant à 0,8 au moins), et le
  garde une fois, du côté le plus loin de la coupe ; une voisine manquante ne retire rien, un tour à repère illisible n'est jamais
  retiré. `decouper.py` rend une seule tranche quand la durée tient dans `--tranche-s` (V24). Deux tours qui se contredisent
  par une négation (« ne … pas », « non », « jamais », « rien »…) dite d'un côté seulement, ou par un nombre (« 5 000 » contre
  « 50 000 », « 17 » contre « 27 »), ne sont jamais équivalents, à quelque ressemblance que ce soit : les deux sont gardés (T24 de la
  revue 20261217a). Dans le doute, le doublon se garde : un nombre écrit en chiffres d'un côté et en lettres de l'autre garde les deux.
- Chaque essai travaille dans `tNN.essai-K`, qui ne porte que la tranche audio, son `contexte.txt` et la consigne du lanceur ; le
  contexte passe au lanceur par `--fichier-contexte`, jamais en ligne de commande (V23). Un essai PASS ou PARTIEL bascule par
  renommage de dossier : `tNN` devient `tNN.acquis`, l'essai devient `tNN`, puis `tNN.acquis` s'efface ; une coupure entre les 2
  renommages se lit et se répare à l'ouverture suivante (`bascules_reparees`) : jamais un état mêlé de 2 essais (V28). Une
  relance en FAIL garde l'acquis (`transcript-fail.json`, PARTIEL, `acquis_conserve`). `tNN/resultat.json` porte le résultat du
  lanceur (`resultats/tNN.json` se lit en repli), `resultats/tNN.essai-K.json` le détail de chaque essai. `reunion.json` passe
  par `reunion.candidate.json`, promu après la garde (T7).
- `--fichier-contexte <f>` du geste `transcrire` (V23) : texte UTF-8, marque d'ordre et fins de ligne CRLF retirées, exclusif de
  `--contexte` ; un fichier absent ou vide refuse en code 2, et les messages ne citent ni le chemin ni le texte.
- L'assemblage ne lit que les tours valides (texte et locuteur non vides, repère `M:SS`, `MM:SS` ou `H:MM:SS`,
  fraction de 3 chiffres ignorée, plage dont seul le début compte) et ne recale jamais une tranche sur un repère illisible ou
  supérieur à 3 fois sa durée ; `tours_ecartes` et `reperes_ecartes` sont comptés, PARTIEL s'il y en a (T11).
- Les sorties ne recopient plus titre, participants ni contexte : `contexte_empreinte` (12 caractères) et numéros de tranche
  (T27). Le motif libre du lanceur n'y entre plus : `motif_code` (liste fermée), `motif_codes`, les comptes (`controle`) et
  `detail`, le chemin du résultat complet sur disque (V28). Les prénoms entendus (`controle.locuteurs`) y restent.
- `mesurer-fidelite.mjs` (T30) mesure erreurs de mots, omissions, insertions, erreurs de locuteur et écarts de repère contre une
  référence annotée ; `corpus-transcription/README.md` décrit le format. Le corpus n'est pas constitué : il demande des
  enregistrements autorisés et une annotation à l'écoute. Sa clé `valeurs` (T17, revue 20261217a) mesure à part les montants, dates,
  pourcentages, durées et nombres, en chiffres ou en lettres : « 5 000 euros » contre « 50 000 euros » compte 1 erreur de valeur
  et aucune dans `mots_hors_nombres`, qui reste inchangé. La bascule de la transcription à l'effort `medium` attend une mesure
  réelle de cette fidélité (D-301 (b)).

## Variables de réglage et de recette

| Variable | Effet |
|---|---|
| `AGENT_TIERS_ORACLES_DESIGN=0` | coupe les oracles de design que le lanceur joue après `concevoir` (recettes) |
| `AGENT_TIERS_JOURNAL=0` | coupe le journal des gestes |
| `AGENT_TIERS_CODEX_JS`, `AGENT_TIERS_AGY_JS` | remplacent le chemin de Codex et d'Antigravity (faux agents des recettes) |
| `AGENT_TIERS_BANC`, `AGENT_TIERS_PYTHON` | remplacent le navigateur de banc et l'interpréteur Python |
| `AGENT_TIERS_RENDER_PAGE`, `AGENT_TIERS_ORACLES_BORNE_S` | remplacent `render_page.py` et la borne de 120 s par page des oracles de design |
| `AGENT_TIERS_SONDE_S`, `AGENT_TIERS_MARGE_S` | bornent la sonde d'`etat --verifier` (60 s) et la marge au-delà du délai (30 s) |
| `TRIO_LANCEUR_JS` | remplace `agent-tiers.mjs` dans `trio.mjs` et `confronter.mjs` (recette) |
| `AGENT_TIERS_AGY_BRAIN` | remplace le dossier d'artefacts d'Antigravity où se récupère l'image (recettes) |
| `AGENT_TIERS_DEMANDE`, `AGENT_TIERS_ESSAI` | identifiant de la demande et numéro d'essai que le journal porte ; `trio.mjs` et `transcrire-reunion.mjs` les posent |
| `AGENT_TIERS_OBJET` | objet de la demande que le journal porte (`porteur`, `challenge`, `banc`, `recette`) ; `trio.mjs` le pose d'après `--objet` (STR-1, STR-3) |
| `RECETTE_SEULEMENT`, `RECETTE_CHAINE_FILTRE`, `RECETTE_CHAINE_SCRIPTS` | ne jouent que les cas dont le nom satisfait le motif (`recette-lancement.mjs`, `recette-chaine-audio.mjs`), ou rejouent la chaîne contre une version antérieure |

`recette-integration.mjs` (V11) joue `trio.mjs` et `confronter.mjs` contre le vrai lanceur, faux Codex et faux Antigravity, et
`concevoir` avec de faux oracles de design actifs ; `self-test.mjs` la joue avec `--exiger tout`, comme `recette-confronter.mjs`.
