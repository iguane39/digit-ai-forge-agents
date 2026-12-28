---
lecteur: une session Claude Code qui lance agent-tiers.mjs, trio.mjs ou confronter.mjs et lit leur verdict ; le développeur qui maintient le skill
---

# Contrat des outils du Trio (version 1.29.0)

`SKILL.md` dit quand lancer et que faire du verdict ; ce fichier dit ce que chaque commande accepte, rend et refuse. L'origine d'une règle est dans `historique.md`, la chaîne audio
dans `transcription.md`. Chaque section nomme la tactique ou la contrainte de `CASCADE.json` qu'elle sert. Tactiques : TAC-1 relecture à charge, TAC-2 variantes de conception et
d'image, TAC-3 parcours court, TAC-4 arbitrage sans biais d'auteur, TAC-5 retraits, TAC-6 phases consolidées, TAC-7 critique croisée. Contraintes : C-1 sans clé d'API, C-2 aucun nom ni secret chez un tiers, C-3 configuré ou rien,
C-4 Claude juge, C-5 la dépense reste au porteur.

## agent-tiers.mjs : un geste, un agent (TAC-1, TAC-2, C-1, C-3)

```
node agent-tiers.mjs etat [--verifier] [--agent codex|antigravity] [--a-blanc]
node agent-tiers.mjs relire     --agent codex|antigravity --dossier <jetable> --consigne <f.md> [--json] [--correspondance <table>] [--pseudonymes <table>] [--avec-reponse]
                                [--annexe <dépôt git> [--commit <sha>] [--exclure <motif>]…] [--secrets-acceptes <f.json>]
node agent-tiers.mjs concevoir  --agent codex|antigravity --dossier <jetable> --consigne <brief.md> [--json] [--livrables a,b] [--pseudonymes <table>] [--secrets-acceptes <f.json>]
node agent-tiers.mjs image      --agent codex|antigravity --dossier <jetable> --prompt "<demande>" --nom <x.png> [--secrets-acceptes <f.json>]
node agent-tiers.mjs transcrire --agent antigravity --dossier <jetable> --audio <extrait.mp3> [--duree <s>] [--contexte "<texte>" | --fichier-contexte <f>] [--nom transcript.json]
node agent-tiers.mjs verifier-extraits --json <f.json> --dossier <d> [--correspondance <table>]
options communes : --sortie <f> · --delai <s> · --modele <id> · --effort <niveau> · --a-blanc (rend la commande construite, sans rien lancer)
                   --objet porteur|challenge|banc|recette (OBLIGATOIRE pour relire, concevoir, image et transcrire, hors --a-blanc)
```

- **Objet obligatoire (Trio-25 C1, STR-3).** Sans `--objet`, ou avec une autre valeur (`non_dit` compris), `relire`, `concevoir`, `image` et `transcrire` sont refusés en code 2
  avant tout travail ; le message donne les 4 valeurs et le journal des gestes n'écrit aucune ligne. `etat`, `verifier-extraits` et `--a-blanc` ne l'exigent pas. La variable
  `AGENT_TIERS_OBJET` n'est plus lue. La voie d'un tiers seul est `trio.mjs relire|concevoir|image --agent` : le lanceur appelé seul ne passe ni par la confrontation, ni par la clôture.

- **Contrôle strict des options.** Une option inconnue du geste, ou à valeur donnée sans valeur, est refusée en code 2. **Consigne par fichier** : la consigne
  assemblée s'écrit dans un fichier réservé du dossier jetable et l'agent reçoit une invite courte qui la nomme (Windows refuse une ligne de plus de 32 767 caractères) ; un lancement impossible recopie sa cause (`r.error`).
- **Modèles et effort.** `references/modeles-tiers.json` (donnée datée et sourcée) donne modèle et effort par geste ; `--modele` et `--effort` les remplacent pour un
  appel. Chez Antigravity l'effort vit aussi dans le nom du modèle (`gemini-4-neon-high`). Le défaut prend le suffixe de l'effort demandé, un `--modele` à suffixe donne
  son effort quand `--effort` manque, et un suffixe qui contredit `--effort` est refusé en code 2. `image` tourne à `medium`, `transcrire` à `high` (choix du porteur du
  16/12/2026 tant qu'aucune réunion réelle n'est mesurée).
- **Délai.** 900 s pour `concevoir` (en essai depuis la 1.23.0, 600 s avant ; `delai_s` au journal pour comparer), 900 s pour `transcrire`, 400 s pour `image` ; pour `relire` 400 s plus 1 s par 4 Ko du dossier, plus le forfait d'annexe, 1 800 s au
  plus. `--delai` explicite prime. Au délai plus une marge, le lanceur arrête l'arbre de processus de l'agent. Un délai atteint, même par `print_timeout` d'Antigravity,
  porte `delai_atteint: true`, le statut `delai depasse` et un motif qui donne le remède (`--delai` doublé).
- **Environnement de l'agent.** `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENAI_API_KEY` et `ANTHROPIC_API_KEY` sont retirées de l'environnement des
  agents et des sondes. Sauvegarde des originaux, copies à poser et copie pseudonymisée vivent dans une zone du lanceur (`agent-tiers-zone-*`), distincte du dossier passé en
  `TEMP` et `TMP` à l'agent ; une sauvegarde qui subsiste refuse le lancement (code 2). Le dossier temporaire de l'agent se retire sous garde.
- **Fichiers écrits.** `fichiers_ecrits` liste tout fichier créé ou modifié pendant le geste, d'après les empreintes relevées avant le lancement : une page de l'entrée réécrite en
  place compte. Un livrable déclaré resté identique à l'entrée ne valide pas `concevoir` (`livrables_inchanges`). Quand le JSON est lu et le statut « ok », la sortie ne recopie pas
  la réponse (`reponse_caracteres` en garde la longueur, `--avec-reponse` la remet). `concevoir` ne joint `regles-jugees-concevoir.md` que si `--livrables` est absent ou nomme une page `.html` ou `.htm`.
- **Preuve de lecture.** L'agent rend `preuves_lecture` [{fichier, ligne, extrait}]. Une relecture qui porte un constat n'est prouvée que par un extrait de constat
  retrouvé ; sans constat, par un élément vérifié de `preuves_lecture` ; un nom de `fichiers_lus` ne prouve rien. La sortie porte `preuve_lecture` {ok, motif, constat,
  extraits_verifies, preuves_lecture_declarees, preuves_lecture_verifiees, fichiers_lus_declares, fichiers_lus_retrouves}. L'inventaire du dossier dans la consigne liste
  les fichiers (taille, lignes), ceux que l'appelant nomme en tête ; au-delà de 200 la liste se dit « TRONQUÉE » et ne prétend plus qu'un fichier hors liste est absent.
- **Extraits.** Un extrait se compare entier, ou par fragments séparés par « … » ou « ... », dans l'ordre, à la ligne citée à 2 lignes près ; moins de 15 caractères
  comparés : non vérifiable ; aucun repli sur un passage entre « ». Un nom nu se vérifie par son nom de base, un chemin avec dossier seulement sur lui-même (exact, préfixe
  retiré, nom d'emprunt de `--correspondance`, `projet/<chemin>`), l'entrée avant l'annexe. `controle_extraits` {total, verifies, introuvables, non_verifiables} porte aussi
  les sous-totaux `constats` et `preuves_lecture`, `hors_constat` et `chemins_resolus` [{chemin, cite, verifie_sur}] ; un introuvable porte `verifie_sur`. Un extrait est
  « de constat » sous un champ de constats (défauts, propositions, constats…), dans un objet à titre ou une liste sans nom de champ ; preuve et seuils se calculent sur lui.
- **`verifier-extraits`.** Aucun agent, aucune porte des noms : le JSON donné passe le contrôle et rend `{verdict: PASS|PARTIEL, controle_extraits}` ; `confronter.mjs` y passe la
  réponse de Claude. Avec `--annexe-depot <dépôt> --annexe-commit <sha>` (ensemble), un extrait cité sur `projet/<chemin>` se vérifie au commit figé par `git show` (chemin exact seulement ; fichier exclu ou absent : non vérifiable).
- **Oracles de design et banc de chargement (`concevoir`).** Le lanceur joue lui-même `render_page.py` et `run-oracles-design.mjs` (trouvé sans `FORGE_ROOT`, par la racine
  déduite du skill) sur chaque page qui ressort, PARTIEL et délai atteint compris (STR-2). Une page n'est PASS que si chaque oracle applicable rend PASS,
  sinon `NON_JOUE` ; la sortie porte `oracles_design_verdict` (PASS, FAIL, NON_JOUE, SANS_OBJET), le journal `oracles_design`, `livrables_attendus` et `livrables_livres`.
  Un oracle qui plante ou rend une sortie illisible donne une page FAIL et un `concevoir` PARTIEL. Un code 2 dit « non jugé » : sans
  verdict ou en SKIP il est sauté, avec PASS ou FAIL il est planté, comme à la borne par page épuisée. `controle.oracles_design` résume joués, sautés, plantés. `charger-page.py` ouvre la
  page dans un navigateur isolé, contexte hors ligne (`offline=True`) : un code 1 sans erreur, ou un JSON sans liste `erreurs`, rend « non vérifié : navigateur de banc incohérent ».
- **Une page non jugée n'est jamais PASS (STR-2, trio25, TF-3315, C18).** Une page `NON_JOUE` rend `concevoir` PARTIEL. Les causes : oracle introuvable (`render_page.py` ou
  `run-oracles-design.mjs` absent), rendu en SKIP (code 2 sans verdict, ou verdict SKIP), appel coupé par `AGENT_TIERS_ORACLES_DESIGN=0`. Le `motif` nomme la page, l'oracle et la cause :
  « les oracles de design n'ont pas jugé maquette.html (run-oracles-design.mjs sauté : absent …) : une page non jugée n'est jamais rendue PASS ». Le délai d'un oracle (borne par page)
  donne une page FAIL d'exécution, déjà PARTIEL. `SANS_OBJET` (aucune page HTML) ne change pas. `conception_utilisable` ne compte pas ces conceptions : il exige `oracles_design` en PASS.
- **Image.** Le PNG se lit bloc par bloc jusqu'à `IEND`, 64 Mo au plus ; un fichier tronqué est refusé, CRC et décompression ne sont pas jugés. L'outil d'image d'Antigravity écrit un
  JPEG sous `~/.gemini/antigravity-cli/brain/<conversation>/` : le lanceur prend le dernier chemin d'image que la réponse cite (entre guillemets, URI `file://`, nu avec espaces, ou
  absolu), écrit pendant le geste (1 000 ms de tolérance d'horloge), le convertit en PNG par Pillow (`python -P`), le range dans `fichiers_ecrits` et rend `recuperation` {source,
  format, conversion}. Sans Pillow : FAIL avec le chemin de l'image.
- **Transcrire.** Horodatages admis `M:SS`, `MM:SS`, `H:MM:SS` (fraction ignorée, plage `a-b` dont seul le début compte) ; un tour valide porte `texte` et `locuteur`. La couverture se
  lit à la fin estimée du dernier tour (`controle.fin_estimee`, 3 mots par seconde) ; une fin silencieuse reste PARTIEL. Hors contrat du Trio, dans `transcription.md` : la chaîne
  d'une réunion (`transcrire-reunion.mjs`, `--parallele`, `--chevauchement-s`, provenance des tranches, `motif_code`) et `mesurer-fidelite.mjs`.

## Porte des noms, formules de nommage, oracle des secrets (C-2)

Avant tout lancement, `relire`, `concevoir` et `image` passent le dossier jetable (contenus et noms de fichiers) et la consigne à la porte des noms de `quality-oracles`,
règles jointes comprises. Un nom de la table refuse l'envoi : code 2, `REFUS`, le message dit le nombre d'occurrences et l'emplacement, jamais le nom.

- **Remède par défaut : `--pseudonymes <table>`.** Table « nom réel => nom d'emprunt » (une entrée par ligne, ou un objet JSON). Elle pseudonymise contenus UTF-8 et noms de
  fichiers du dossier avant la porte, sur une copie, en 2 temps ; le tiret bas n'est pas une lettre pour la frontière de mot. Un résidu ou un doublon de remplacement refuse
  l'envoi sans rien écrire. La table de correspondance s'écrit après la porte. Sortie `pseudonymisation` {entrees, fichiers, fichiers_modifies, fichiers_renommes, remplacements}. `--correspondance <table>` (`relire`) dépose
  « nom d'emprunt => chemin lisible » dans le dossier, sous `CORRESPONDANCE-CHEMINS.txt`.
- **Panne de la porte.** Porte absente, git en échec ou sortie illisible : `REFUS`. Table absente du poste, ou lanceur hors d'un skill installé (C-2) :
  `NON_VERIFIE` en code 0, rien n'est envoyé, annexe ou pas, à blanc compris ; `message` dit que Claude fait le geste seul, comme pour un agent absent.
  Une image binaire part non lue : `PARTIEL` et `alerte_noms`. En `relire`, `concevoir` et `image`, un binaire non image ou un fichier de plus de 5 Mo ne part
  pas (C-2) : retiré avant les contrôles et listé dans `retires_non_verifies` {fichier, cause} ; `transcrire` garde son audio.
- **Formules de nommage d'une personne.** Après la porte, le lanceur applique à la vue envoyée (contenus, noms de fichiers, annexe) et à la consigne `refusFormulesDeNommage`
  de `quality-oracles`, importée, jamais recopiée. Après « décision(s) », « demande(s) », « avis », « accord(s) » ou « retour(s) » suivi de « de » ou « d' », un mot à
  majuscule de 3 lettres au moins est refusé. Restent permis un mot en minuscules, un identifiant (`D-86`) et un sigle (`CGU`) ; un nom de produit capitalisé et un pseudonyme
  de rôle sont refusés aussi. `REFUS` code 2, `controle_noms.formules` (nombre), message en `fichier:ligne`, jamais le mot ; pour l'annexe, le remède `--exclure`. Sans table,
  la garde reste jouée ; elle se ferme sur panne comme la porte.
- **Oracle des secrets.** Avant `relire`, `concevoir` et `image`, à blanc compris, le lanceur appelle `oracle-secrets.mjs` de `quality-oracles` sur le dossier tel que l'agent
  le verra, consigne posée comprise. Verdict autre que PASS, code incohérent, oracle absent ou illisible : `REFUS` code 2, sans voie `NON_VERIFIE`. Le message compte les constats
  bloquants, liste les 10 premiers (fichier, ligne, règle, acceptabilité), jamais la valeur, et donne les remèdes : `--secrets-acceptes` avec la forme exacte de l'entrée, `--exclure
  "<chemin du dépôt>"` pour l'annexe. `controle_secrets` {verdict, fichiers, constats, fichiers_en_cause, detail (200 au plus, `detail_tronque`), acceptes_proposes, duree_ms, duree_copie_ms}.
  Non jugé : `node_modules`, `.git`, `.venv`, `dist`, `build`, binaires. Un en-tête de clé privée sans corps de 64 caractères base64, ou une `generic-api-key` de gitleaks dans un fichier de
  test, n'est qu'un avertissement ; `AKIA`, `ghp_`, `github_pat_`, `AIza`, `xox` et Bearer restent bloquants partout.
- **`--secrets-acceptes <f.json>`** accepte un constat par appel : tableau JSON non vide d'entrées `{fichier, ligne, regle, motif, empreinte}`. `fichier` : chemin relatif au dossier jetable,
  annexe comprise (`projet/…`). `ligne` : entier dès 1. `regle` : `generic-api-key` ou `affectation-en-clair`, seules acceptables. `motif` : 20 caractères au moins qui disent pourquoi la
  valeur est factice (un motif en chevrons est refusé). `empreinte` : SHA-256 de la ligne sans fin de ligne, 16 premiers hexadécimaux, que `acceptes_proposes` donne. Une entrée mal formée
  refuse l'appel en code 2. Un constat ne passe que si une entrée le nomme par fichier, ligne, règle et empreinte : une ligne modifiée n'hérite pas de l'acceptation, et jeton, clé privée
  avec corps ou autre règle restent `REFUS`. La sortie porte `acceptes` et `acceptes_inutiles` (avec `raison`), jamais la valeur ; `PASS` quand tous les bloquants sont acceptés ; le journal
  ajoute `secrets_acceptes`. Avec un `quality-oracles` antérieur à 2.59.0, rien n'est acceptable. Jamais une valeur réelle.

## L'annexe `projet/` de `relire` (TAC-1, C-2)

Le dossier jetable reste la règle ; l'annexe s'y ajoute, à consulter et non à relire, sous la porte des noms et l'oracle des secrets.

- **Options.** `--annexe <dépôt>` : racine d'un arbre de travail git (un sous-dossier est refusé). `--commit <sha>` : commit figé, HEAD sans lui, écrit en SHA complet dans
  `annexe.commit`. `--exclure <motif>`, répétable : `*` dans un segment, `**` à travers les segments, `?` un caractère, sans égard à la casse ; sans « / » un nom à toute
  profondeur, avec « / » un chemin depuis la racine, « / » final un dossier. Refus code 2 : `--annexe` avec `concevoir`, `image` ou `transcrire` ; `--commit` ou `--exclure`
  sans `--annexe` ; un dossier jetable qui porte déjà `projet/`. `--pseudonymes` s'applique à l'annexe, jamais au préfixe `projet/`.
- **Extraction.** `scripts/annexe.mjs` liste les fichiers suivis (`git ls-tree`) et lit leur contenu au commit par `git show` (`lireAuCommit` de
  `intentions/scripts/preparer-dossier.mjs`, importée) : jamais l'arbre de travail. Non jugé : un chemin suivi qui n'est pas de l'UTF-8, un objet Git LFS (son pointeur entre), le coût de la porte des noms sur un dépôt entier.
- **Exclusions**, comptées dans `annexe.exclus`, dans cet ordre : `git`, `output` (racine), `node_modules`, `dist`, `build`, `venv` à toute profondeur (l'oracle des secrets ne
  les lit pas), `env` (`.env`, `.env.*`), `motifs` (détail dans `annexe.motifs`), `liens`, `sous_modules`, `reserves` (`INDEX-ANNEXE.txt`), `taille` (plus de 5 Mo), `binaires`
  (octet nul dans les 8 premiers Ko), `collisions` (casse seule), `ecriture_impossible`.
- **Réglages par dépôt.** `references/reglages-annexe.json` est une donnée datée et sourcée. Sa clé `depots` donne, par nom du dossier du dépôt principal, des motifs qui
  s'ajoutent à `--exclure` ; `annexe.exclusions_depot` {depot, motifs, date, sans_effet} les dit, un motif sans effet est une liste périmée. Un vrai secret se retire du dépôt,
  jamais par cette liste. Le forfait de délai, 150 s, se lit là seulement avec `--annexe` (absent, illisible ou incomplet : refus code 2) ; `annexe.forfait_delai_s` le dit, 0
  avec `--delai`. À remesurer pour une autre taille d'annexe ou une entrée de plus de 1 189 Ko.
- **Fichiers d'instructions, index.** `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `GEMINI.md`, à toute profondeur, sans égard à la casse, deviennent `<nom>.donnee.txt`
  (`annexe.renommes`) : un agent lit `AGENTS.md` comme une consigne. `projet/INDEX-ANNEXE.txt` liste chaque fichier (taille, lignes) pour Gemini, qui ne lance aucune commande.
  La consigne dit que `projet/` est figé au commit nommé et sert à vérifier une prémisse ; un constat posé dessus cite `projet/<chemin>` et la ligne.
- **Sortie et journal.** `annexe` {depot, commit, fichiers, ko, exclus, motifs, renommes, index, cites} ; le journal ajoute `annexe_fichiers`, `annexe_ko`, `annexe_cites`.

## Verdicts et codes de sortie

| Verdict (code) | Geste | Cause | La sortie porte |
|---|---|---|---|
| `PRET` / `CLAUDE_SEUL` / `ABSENT` (0) | `etat` ; tous | des agents prêts, ou aucun ; un agent non configuré : Claude fait sa part, ce n'est pas une erreur | `disponibles`, `annonce` unique, `procedure`, `message` ; `--verifier` : `agents.<a>.verifie` |
| `REFUS` (2) | tous | usage, dossier sous un dépôt git, porte des noms, `--modele` contre `--effort`, sauvegarde de pseudonymisation qui subsiste | `message`, `controle_noms` |
| `REFUS` (2) | `relire`, `concevoir`, `image` | oracle des secrets autre que PASS ; annexe : usage, dépôt ou commit illisible, extraction en échec, porte des noms non vérifiée | `message`, `controle_secrets`, `annexe` |
| `FAIL` (1) | tous | délai atteint sans livrable exploitable ; `concevoir` avec livrables écrits : PARTIEL (4) | `delai_atteint`, `delai_s`, `motif`, `livrables` |
| `FAIL` (1) | `relire --json` | clé `erreur` (ou `error`) renseignée sans constat substantiel, même à côté de métadonnées | `aveu_erreur: true`, `motif` |
| `PARTIEL` (4) | `relire --json` | aucune preuve de lecture ; ou plus de 20 % des extraits introuvables ou non vérifiables, ou 3 introuvables au moins | `json`, `preuve_lecture`, `controle_extraits`, `motif` |
| `FAIL` (1) | `relire` | un fichier d'entrée modifié ou supprimé pendant la relecture ; un fichier neuf n'ajoute qu'un `avertissement` | `motif` |
| `FAIL` (1) | `relire` | JSON illisible (le JSON brut se lit avant tout bloc de code) ; chez Antigravity, permission refusée (aucun contournement) ou enveloppe JSON illisible : erreur de protocole, distincte d'un échec du modèle | `reponse`, `outil_refuse`, `motif` |
| `PARTIEL`/`FAIL` | `concevoir --json` | réponse finale en prose, tous les livrables écrits : PARTIEL (TF-3275, 1.23.0) ; réponse non JSON mais livrables écrits, ou JSON valide mais vide (`{"livrables":[],"notes":""}`) : le compte rendu n'est jamais le livrable, les fichiers et les oracles de design jugent ; sans fichier écrit, FAIL | `json_illisible`, `json_vide`, `avertissement` |
| `FAIL` ou `PARTIEL` | `concevoir` | livrable déclaré manquant ou resté identique à l'entrée : FAIL, PARTIEL si d'autres sont exploitables | `livrables_manquants`, `livrables_inchanges` |
| `PARTIEL` (4) | `concevoir` | gabarit non rempli, erreur JavaScript au chargement, banc en panne ; page en FAIL à `render_page.py` ou `run-oracles-design.mjs`, ou oracle planté ; page non jugée en entier (oracle introuvable, rendu en SKIP, coupé par `AGENT_TIERS_ORACLES_DESIGN=0`) : jamais PASS, `motif` et `controle` le disent (trio25, C18) ; le délai de la borne par page rend une page FAIL d'exécution, donc PARTIEL aussi | `livrables_suspects`, `emplacements_non_remplis`, `erreurs_chargement`, `oracles_design` {joue, motif, resultats} |
| `FAIL` (1) | `image` | fichier absent, vide, sans signature PNG ou tronqué avant `IEND` ; un PNG valide donne ses dimensions | `motif` |
| `PARTIEL` (4) | `transcrire` | horodatages en recul ou illisibles, couverture hors de 85 à 105 % de `--duree`, tours invalides ; aucun tour valide : FAIL | `controle` |

## etat --verifier, clé d'API, journal (C-1, C-3, TAC-5)

- **`etat`** dit ce qui est installé et connecté, d'après des fichiers. **`--verifier`** y ajoute une sonde réelle, 60 s au plus par agent, à l'effort `low` (Codex `-c model_reasoning_effort=low`, Antigravity suffixe `-low`), qui ne demande
  qu'un « OK » : `agents.<agent>.verifie` {ok, motif, le}, le motif nomme le modèle sondé. **`--agent codex|antigravity`** (TF-3285) ne détecte et ne sonde que l'agent
  nommé : `agents` et `disponibles` ne portent que lui, `agent` le rappelle, `annonce` reste nulle ; une valeur autre ou absente refuse l'appel en code 2. Codex connecté par clé d'API (« Logged in using an API key ») rend `disponible: false`,
  car une clé facture chaque appel ; le lanceur n'emploie jamais de clé, sauf la transcription sur accord écrit du porteur (`transcription.md`). Le dernier succès
  (`dernier_succes`) se garde dans `~/.digit-ai/agents-tiers.json`, écrit par fichier temporaire puis renommage (un renommage en échec laisse l'ancienne marque). Codex et `agy` se cherchent aussi dans le PATH. Non réglé :
  deux écritures simultanées de clés différentes peuvent se perdre.
- **Journal des gestes.** Chaque geste d'agent (ni `etat`, ni `verifier-extraits`, ni `--a-blanc`) ajoute une ligne à `agents-tiers-journal.jsonl`, sous `FORGE_UTILISATEUR_DIR` ou
  `~/.digit-ai` : {ts, geste, agent, modele, effort, duree_s, verdict, statut, extraits ou null, fichiers_ecrits (un nombre), version_skill, delai_s, taille_entree_ko, nb_fichiers, essai,
  demande, objet, parcours, session}, plus les champs d'annexe, `secrets_acceptes` quand l'option est donnée et `angle` (l'identifiant de l'angle du tiers) quand `trio.mjs relire --angles`
  en a donné un. `chaine`, 12 hexadécimaux lus de `AGENT_TIERS_CHAINE`, dit la chaîne de phases qui a lancé le geste ; une autre forme ne s'écrit pas. Aucun chemin, contenu ni nom. Trio-25 (C3, STR-3) : `parcours` dit la
  demande qui a lancé le geste, `trio.mjs <demande>` (posé par `trio.mjs`) ou `transcrire-reunion.mjs`, lus de `AGENT_TIERS_PARCOURS` ; un appel direct du lanceur, ou toute autre valeur, écrit
  `hors parcours`. `session` est l'identifiant de session Claude Code lu de `CLAUDE_CODE_SESSION_ID` (64 caractères `[A-Za-z0-9_-]` au plus), `null` sans variable ; ni l'un ni l'autre ne porte un chemin. `AGENT_TIERS_JOURNAL=0` le coupe ; une écriture qui échoue ne change
  pas le verdict. Il mesure durées et verdicts par membre ; la part des constats retenus se lit au journal d'arbitrage.

## trio.mjs : le parcours d'une demande (TAC-3, TAC-4, C-3)

```
node trio.mjs relire|concevoir|image --objet porteur|challenge|banc|recette --entree <dossier> (--consigne <f>|--prompt <t> --nom <x.png>) [--json] [--livrables a,b]
     [--pseudonymes <table>] [--correspondance <table>] [--delai <s>] [--modele <id>] [--effort <niveau>]
     [--reponse-claude <fichier>] [--annexe <dépôt git> [--commit <sha>] [--exclure <motif>]…] [--secrets-acceptes <f.json>]
     [--angles <fichier>] [--demande-arbitre <fichier> [--source-arbitre <fichier>]…]   (relire seulement)
     [--travail <dossier hors dépôt>] [--garder] [--reprendre | --relancer codex|antigravity] [--agent codex|antigravity] [--sortie <f>]
node trio.mjs clore --travail <dossier> [--arbitrage <f>] [--avis <f>] [--sans-arbitre <motif>] [--sortie <f>]
node trio.mjs abandonner (--travail <dossier> | --demande <id>) --motif <code> [--note "<texte>"] [--sortie <f>]
node trio.mjs bilan [--objet <objet>] [--depuis AAAA-MM-JJ] [--sortie <f>]
node trio.mjs phases ouvrir|produire|consolider|isto|clore …   (section « trio.mjs phases »)
```

- **Objet (STR-1, STR-3).** `--objet` dit pour qui la demande est faite : `porteur`, `challenge`, `banc` ou `recette`. Il est obligatoire depuis Trio-25 (C1) : sans lui, ou avec une autre
  valeur (`non_dit` compris), `trio.mjs` refuse la demande en code 2 avant tout travail, et le message donne les 4 valeurs. `clore`, `livrer` et `bilan` ne l'exigent pas.
  `trio-etat.json` le garde, une reprise exige le même, le lanceur le reçoit par `--objet` et les 2 journaux le recopient. Une demande d'avant Trio-25, d'objet `non_dit`, se clôt
  et se livre encore ; elle ne se reprend plus. Les recettes posent `recette`.
- **Un tiers seul (Trio-25 C2, STR-3).** `--agent codex|antigravity` (`relire`, `concevoir`, `image`) fait passer un seul tiers par le parcours complet : sonde de ce tiers seul
  (`etat --verifier --agent`), copie, journal des gestes, confrontation enchaînée avec `--reponse-claude`, clôture. L'autre tiers sort `NON_DEMANDE` : ni sondé ni lancé, sans erreur. La
  sortie porte `agent_demande`. L'option fait partie de la demande : une reprise la redit, et `--relancer` ne nomme que ce tiers. Un tiers seul absent ou non vérifié rend `CLAUDE_SEUL`.
  C'est la voie d'un tiers seul : plus rien n'oblige à appeler `agent-tiers.mjs` seul, dont les gestes échappent à la confrontation, à la clôture et au bilan.
- **Parcours et session (Trio-25 C3, STR-3).** `trio.mjs` pose `AGENT_TIERS_PARCOURS=trio.mjs <demande>` à chaque lancement du lanceur, relances comprises ; `transcrire-reunion.mjs` pose
  `transcrire-reunion.mjs`. Le journal des gestes les recopie (`parcours`) avec la session Claude Code (`session`). `trio.mjs bilan` compte les gestes `hors parcours` de la période
  (`journaux.gestes_hors_parcours`, quel que soit `--objet`) et avertit ; une ligne d'avant Trio-25, sans `parcours`, n'y entre pas.
- **Angles (`relire --angles <fichier>`, STR-1, levier L7).** Le fichier donne un angle par tiers de la demande : 2 angles pour 2 tiers ; avec `--agent`, 1 seul, attribué sans tirage
  au tiers demandé (`tirage: "direct"`). Chaque angle se range sous un titre
  `## <identifiant>` (lettres, chiffres, _ et -, 32 au plus), suivi si on veut de ` — <titre>` (un espace, un tiret ou deux-points, le titre), puis son texte. Refusé en code 2, avant tout lancement :
  fichier absent ou vide, texte avant le premier titre, identifiant invalide ou répété, angle sans texte, nombre d'angles différent du nombre de tiers ; `concevoir` et `image` refusent l'option.
  Au premier lancement, `trio.mjs` tire au hasard (`crypto.randomInt`) quel tiers reçoit quel angle, écrit `<travail>/consignes/<agent>.md` (la consigne de la demande, puis « Angle de ta relecture »
  et le texte de l'angle) et la passe à ce seul tiers ; la consigne d'origine reste intacte. L'attribution {numero, id} par tiers, avec l'empreinte du fichier et le mode de tirage (`graine` ou
  `hasard`), est gardée dans `trio-etat.json` (`angles`), dans `revelation-trio.json` (champ `angle` de chaque agent, à lire après l'arbitrage, que `trio.mjs clore` rend) et, par `AGENT_TIERS_ANGLE`,
  dans la ligne du journal des gestes (`angle`). La sortie dit qu'un tirage a eu lieu (`angles`), jamais lequel : l'angle désignerait l'auteur des constats avant l'arbitrage.
- **Angles : reprise et contrôles.** Le fichier d'angles fait partie de la demande : une reprise refuse un autre fichier ou un contenu modifié, et `--reprendre` comme `--relancer` gardent l'attribution tirée, l'agent relancé
  gardant son angle. Sans `--angles`, rien ne change : même consigne pour les 2 tiers, aucune clé neuve. Chaque tiers a sa consigne : la base scellée, dont l'empreinte porte la consigne, ne vaut
  que pour le tiers dont l'à blanc a joué la sienne ; l'autre rejoue seul la porte des noms (`base_scellee` : « écartée »). Non jugé : l'équité du hasard, et qu'un tiers suive son angle.
- **Confrontation enchaînée (STR-3).** Seulement si un tiers a rendu PASS ou PARTIEL. Avec `--reponse-claude`, `relire` joue lui-même la confrontation à la fin du lancement : `confrontation.json`, `arbitrage-tableau.md`
  et `arbitrage-details.md` sous `--travail`, et `arbitrer` {verdict, tableau, details, fichier_arbitrage, confrontation, commande_clore, consigne}, sans texte de constat ni
  correspondance. Une confrontation qui n'aboutit pas laisse le verdict des agents tel quel : `arbitrer` porte {verdict, motif}, `consigne` garde la commande à rejouer.
- **Clôture (STR-3).** Idempotente par demande et empreinte de la confrontation ; la révélation ne sort qu'une fois la clôture écrite et gardée dans l'état.
  `trio.mjs clore --travail <d> [--arbitrage <f>]` lit `trio-etat.json`, exige la confrontation et `arbitrage.json`, joue `confronter.mjs --clore`
  avec `--demande` et `--objet`, puis rend `ligne`, `correspondance` (étiquette → membre) et `revelation`. Code 2 sans état, confrontation ou arbitrage valable ; rien d'écrit.
  L'avis de l'arbitre neuf se lit dans `<travail>/avis-arbitre.md`, ou `--avis <f>` (absent : code 2). `clore` le passe avec l'entrée, la table de correspondance et
  l'annexe de `trio-etat.json`, où ses preuves se vérifient, et relaie `--sans-arbitre <motif>` (voir « Arbitre neuf »).
  Depuis trio25, `clore` passe aussi le lancement (`debut`) et le retour des tiers (la `fin` la plus tardive des tâches) de `trio-etat.json`. La ligne en tire
  `delai_cloture_s` et `duree_arbitrage_s`, en secondes ; la commande de secours de `cloture` porte les mêmes heures.
- **Relectures du porteur ouvertes (STR-3, trio25).** Une demande neuve d'objet `porteur` est refusée (code 2) tant qu'une relecture du porteur au retour arbitrable,
  lancée depuis moins de 7 jours, n'est ni close ni abandonnée. Le refus porte `ouvertes` : par relecture, `demande`, `geste`, `lancee_le`, `travail` et `commandes`
  {clore, abandonner}, à jouer telles quelles une fois le motif choisi. Ni `challenge`, ni `banc`, ni `recette` ne bloquent ou ne sont bloqués ; une reprise n'est pas une
  demande neuve. Sans agent prêt ou journal coupé, rien ne bloque. Au-delà de 7 jours, la relecture ne bloque plus et le bilan la compte « ni close ni abandonnée ».
- **Fichier des demandes (trio25).** Le dossier de travail d'une relecture ouverte se lit à `agents-tiers-demandes.jsonl`, où une demande du porteur se note à son premier
  lancement. C'est le seul fichier du poste qui garde un chemin : ni le bilan ni les journaux ne le lisent. Dossier inconnu ou disparu : `travail` nul, et la commande
  devient `abandonner --demande <id>`.
- **Abandon (STR-3, trio25).** `trio.mjs abandonner --travail <d> | --demande <id> --motif <code> [--note "<texte>"]` écrit une ligne `type: "abandon"` au journal
  d'arbitrage : `geste`, `demande`, `objet`, `motif`, `note`. Avec `--travail`, il garde aussi `abandon` dans `trio-etat.json`. Motifs fermés : `livrable_abandonne`,
  `demande_doublon`, `retours_inexploitables`, `delai_depasse`, `autre` (avec `--note`). La note compte de 15 à 200 caractères, sans chemin ni adresse. Code 2 sur une
  demande close, inconnue, autre qu'une relecture, ou déjà abandonnée d'un autre motif. Le même abandon rejoué rend `deja_abandonnee` ; code 1 quand le journal ne s'écrit pas.
- **Bilan (STR-1 à STR-5).** `trio.mjs bilan [--objet] [--depuis AAAA-MM-JJ] [--jusqua AAAA-MM-JJ] [--version x.y.z]` lit les 2 journaux et rend, sous les noms
  de `CASCADE.json`, chaque indicateur {numerateur, denominateur, valeur, source} : STR-1 `apport_livre` (lignes de livraison dont un groupe appliqué vient des
  seuls tiers, oracle PASS), `apport_propre` ; STR-2 `conception_utilisable` (compte atteint et toutes les pages en PASS), `variante_tiers_retenue`, `image_aboutie` ;
  STR-3 `cloture` (relectures closes sur relectures à retour arbitrable), `arbitrables`, `livraison`, `duree_mediane_s` par geste ; STR-4 `ecart_tiers`, `ecart_claude`,
  `ecarts_sans_preuve` (0 par construction), `graves_remontes`, et pour l'arbitre neuf `desaccords_arbitre`, `arbitre_change_issue`, `sans_arbitre` (lignes qui
  portent le bloc `arbitre` ; une ligne d'avant se compte dans `journaux.arbitrage_avant_arbitre_neuf`). Une demande compte sur le dernier essai de chaque agent. `--jusqua` et `--version` servent le rejeu
  avant et après une évolution (STR-5). Sans ligne, `valeur` vaut null avec un `motif` ; `journaux.lignes_non_dit` avertit des demandes sans objet.
  Depuis trio25, STR-3 rend aussi `abandon`, par motif, qui ne compte jamais comme clôture, et `ni_close_ni_abandonnee`, au-delà de 7 jours, avec la liste des `ouvertes`.
  Ses médianes `duree_arbitrage_mediane_s`, `delai_cloture_median_s` et `delai_correction_median_s` ne lisent que les lignes qui portent ces délais.
  Depuis le lot trio-phases, `phases` compte les lignes `type: "phase"` sous les mêmes filtres (section « trio.mjs phases »).
  Depuis le lot trio-critique, `phases.critiques` somme les comptes du temps de critique, et les critiques sortent de STR-3 (`journaux.critiques_de_phase`).
  `conception_utilisable` écarte les conceptions des chaînes de phases et les compte dans `ecartees_phases`.
- **La règle du démenti au bilan et à la clôture (TF-3451, STR-4).** STR-4 rend aussi `retenus_sous_reserve` et `ecartes_par_motif`. Le premier compte les groupes retenus sous
  réserve sur les groupes retenus, le second les écarts par motif, de valeur {dementi, hors_consigne}, sur les lignes qui portent ces comptes. Une ligne d'avant se lit toujours et se compte dans `journaux.arbitrage_avant_reserves`.
  `trio.mjs clore` liste à part les groupes retenus sous réserve (`groupes_sous_reserve`, avec leur `reserve` et leurs sources), pour que la restitution les montre au porteur.
- **Livraison (STR-1).** `trio.mjs livrer --travail <d> [--appliques n,…] [--variante A|B|C] --oracle <nom> --verdict PASS|PARTIEL|FAIL|NON_JOUE`, après `clore`
  (en conception et en image, après la présentation sous A, B, C), écrit une ligne `type: "livraison"` : groupes appliqués, `appliques_tiers`,
  `appliques_seuls_tiers`, `variante_retenue`. Un groupe non retenu est refusé ; un groupe retenu sous réserve peut figurer parmi les appliqués, sans y être attendu (TF-3451).
  `confronter.mjs --bilan` compte ces lignes à part. En relecture, la ligne porte depuis
  trio25 `delai_correction_s`, de la ligne de clôture à la livraison. C'est la seule voie qui déclare une livraison.
- **Rubrique scellée (STR-2, trio25, C17).** `trio.mjs concevoir` exige `--rubrique <f.json>` : critères, échelle et poids de la notation des variantes, écrits avant de voir la moindre
  variante (gabarit : `references/rubrique-conception.json` : `echelle {min, max}`, 2 à 12 `criteres {id, libelle, poids}`). Son empreinte SHA-256 s'écrit dans `trio-etat.json`
  (`rubrique {chemin, empreinte, scelle_le}`, la forme de `reponse_claude`) avant le lancement du premier agent, et la sortie la redonne. Une reprise refuse une rubrique modifiée.
  `confronter.mjs --variantes --etat <trio-etat.json>` (la commande de `consigne` le porte) et `trio.mjs livrer` vérifient le sceau : rubrique absente, modifiée depuis le lancement ou invalide, refus
  (code 2) avec le motif, rien d'écrit. Sans `--rubrique`, `concevoir` est refusé avec ce qu'il faut fournir. Une demande d'image n'a pas de rubrique.
  Une conception lancée avant le lot trio25 n'en porte pas : son `livrer` est refusé. Non jugé : la pertinence des critères, et que les notes soient données après le scellement.
- **Notes et classement (STR-2, trio25, C17).** En conception, `livrer --variante <A|B|C> --notes <f.json>` lit `{ "A": { "<critère>": note, … }, "B": …, "C": … }` : chaque variante
  présentée est notée sur tous les critères de la rubrique scellée et sur eux seuls, dans l'échelle. La note d'une variante est la somme des notes × poids ÷ somme des poids, au centième.
  La ligne de livraison porte `rubrique_empreinte` (12 caractères), `variantes_notees`, `rang_variante_retenue` (ex æquo : le meilleur rang) et `note_variante_retenue` ;
  la sortie, `classement` {scores, classement, rangs}.
- **Compte et ressortie (STR-2).** `--variantes <N>` (concevoir, 1 à 20, exige `--livrables`) demande `<nom>-1.<ext>` … `<nom>-N.<ext>` à chaque agent ;
  `--livrables-claude <dossier>` compte ceux de Claude. Le résumé porte `compte {attendu, livre}` par agent et pour la demande ; un compte court rend PARTIEL.
  Avec `--livrables`, seuls les fichiers nommés ressortent ; les autres se listent dans `fichiers_non_ressortis`.
- **Porte non vérifiée (C-2).** Un lanceur en `NON_VERIFIE` n'a rien envoyé : l'agent compte comme non vérifié ; un à blanc `NON_VERIFIE` ne laisse lancer aucun agent, et
  sans agent lancé la sortie rend `CLAUDE_SEUL` en code 0.
- **Sceau de la réponse de Claude (`relire`).** `--reponse-claude <fichier>` s'admet avec toute relecture arbitrée ; `--annexe` l'exige. Le fichier ne part jamais aux agents :
  rangé dans `--entree`, il est refusé en code 2. `trio.mjs` relève son empreinte SHA-256 et l'heure, les écrit dans `trio-etat.json` (`reponse_claude` : `chemin`, `empreinte`,
  `scelle_le`) avant le premier agent et les rend. La réponse entre dans la demande : une reprise refuse un fichier modifié.
- **Annexe (`relire`).** `trio.mjs` résout le commit une fois (HEAD sans `--commit`), passe `--annexe`, `--commit` et chaque `--exclure` aux 2 lanceurs et garde `annexe_commit` :
  une reprise relance sur lui. Aveugle de l'auteur : un dépôt d'annexe qui contient le dossier de travail (ou le dossier temporaire du poste, sans `--travail`) ou la réponse de
  Claude est refusé en code 2. La sortie porte `annexe` {depot, commit, exclure, fichiers, ko, exclus, renommes, motifs} et `controle_secrets` par agent.
- **Agents.** Lit `etat`. Un agent dont `dernier_succes` manque ou date de plus de 24 heures passe par `etat --verifier` ; un agent non vérifié n'est pas lancé, rend `NON_VERIFIE`
  avec le motif de sa sonde, et Claude fait sa part. Aucun agent prêt : `CLAUDE_SEUL`, code 0, rien n'est créé.
- **Copie et options relayées.** L'entrée est copiée dans `<travail>/<agent>/`, sans `.git`, sans `.env` ni `.env.*`, sans lien symbolique. `--travail` sous un dépôt git, ou existant
  et non vide au premier lancement, est refusé ; sans lui, un dossier neuf se crée sous le dossier temporaire du poste et son chemin s'écrit sur la sortie d'erreur. `--delai`,
  `--modele` et `--effort` vont au lanceur, hors de la signature de la demande. `--secrets-acceptes` va aux 3 gestes, en chemin absolu, aux 2 lanceurs (fichier absent : refus code 2) et
  fait partie de la demande : une reprise exige la même option. `AGENT_TIERS_DEMANDE` et `AGENT_TIERS_ESSAI` sont posés pour le journal.
- **Contrôles joués une fois pour 2 agents.** `trio.mjs` joue un seul `agent-tiers.mjs … --a-blanc` sur une copie jetable (`<travail>/base-controles/`) ; si le lanceur rend `A_BLANC`,
  il écrit `<travail>/base-scellee.json` (`empreinte_base`, les 2 verdicts). Les lanceurs reçoivent `--base-scellee`, recalculent l'empreinte de ce que les contrôles jugent et ne
  reprennent les verdicts que si elle concorde, relances comprises ; sinon ils les rejouent. `base_scellee` dit « utilisée » ou « écartée : <motif> » ; `controle_noms` et
  `controle_secrets` portent `base_scellee: true`. Un à blanc refusé ne scelle rien ; un seul agent à lancer : aucun à blanc. Non jugé : le préambule propre à chaque agent.
- **Lancement et relance.** Agents en parallèle. Une relance, à `--delai` égal à 2 × `delai_s` : un FAIL au délai, un PARTIEL de relecture dont `preuve_lecture.ok` est faux, un FAIL
  d'aveu, et en `relire` un FAIL « json illisible » ou « erreur de protocole ». Tout autre verdict se rend tel quel ; un PARTIEL au délai garde ses livrables.
- **État et reprise.** `<travail>/trio-etat.json` version 2 : `demande`, empreintes de l'entrée, de la consigne et de chaque sortie, et par tâche un `manifeste` {essai, livrables : nom →
  SHA-256}. `--reprendre` (avec `--travail`) ne relance pas une tâche finie dont sortie et livrables sont intacts. Il relance une tâche interrompue ou dont la sortie ou un livrable a
  disparu ou changé (motif `reprise`), et refuse une entrée ou une consigne modifiée, un état de version 1, une autre demande ou une tâche dont le processus vit encore. `--relancer
  <agent>` relance un agent fini sur le même `--travail`, l'essai suivant gardé dans `sorties/`, son compteur de relances repart à 0.
- **Livrables.** Ressort dans `<travail>/livrables/<agent>/` l'union de `fichiers_ecrits` et des noms de `--livrables` et `--nom` présents et non vides, vérifie chaque copie par empreinte,
  garde chaque essai dans `sorties/`, puis retire les copies créées par l'exécution, sauf `--garder` ; une copie non vérifiée garde le dossier (`copies_non_verifiees`, `dossier_garde`).
  Un fichier resté identique à l'entrée ne ressort jamais ; un agent en FAIL ne ressort que les fichiers admis par le lanceur.
- **Sortie.** `{verdict, agents, croisement, revelation, annonce, consigne}`, sans aucun texte de constat. Le résumé de chaque agent recopie `motif`, `statut`, `message`, `avertissement`,
  `alerte_noms` (et `erreur_fin` si le motif manque), noms de Codex, Gemini, Antigravity, GPT et identifiants de `modeles-tiers.json` masqués : rien de ce que Claude lit avant d'arbitrer
  ne nomme un modèle. `modele` et les comptes d'extraits sont dans `<travail>/revelation-trio.json`, que `revelation` nomme. Avec `--annexe`, chaque agent porte `reglages_annexe`
  (`forfait_delai_s`, `exclusions_depot`). `croisement` {vu_par_1, vu_par_2, constats_total, sources} ne compte que les sorties PASS ou PARTIEL, sans compte par agent. Verdict : PASS (0),
  PARTIEL (4) si un agent n'a pas rendu PASS, FAIL (1) si tous ont échoué, REFUS (2) avec `remede` (`--pseudonymes` quand la porte des noms a refusé).
- **Champ `consigne`.** La commande `confronter.mjs` complète, exécutable telle quelle (dossier, sources qui ont rendu, annexe et commit résolu, `--exclure`, `--etat`, `--md`, `--details`,
  `--sortie` sous le dossier de travail ; sans `--reponse-claude`, l'emplacement `<reponse-claude.json>` reste à remplir). En conception, la commande `--variantes` ne laisse que le dossier
  des livrables de Claude. En `relire`, `cloture` {commande, arbitrage, confrontation, demande, consigne} donne `confronter.mjs --clore <travail>/arbitrage.json --confrontation
  <travail>/confrontation.json --demande <demande>` : Claude écrit l'arbitrage, puis joue la commande. Elle porte aussi `--avis <travail>/avis-arbitre.md --dossier <entrée>`.

## trio.mjs phases : une demande par phases consolidées, puis isto (TAC-6, TAC-7, TAC-4, C-3)

```
node trio.mjs phases ouvrir --objet porteur|challenge|banc|recette --demande <f> --rubrique <f.json> [--phases a,b,c] [--briefs <dossier>]
     [--livrable <nom>] [--agent codex|antigravity] [--pseudonymes <table>] [--sans-critique] [--travail <dossier hors dépôt>] [--sortie <f>]
node trio.mjs phases produire   --travail <d> --production-claude <f> [--phase <nom>] [--reprendre] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <f>]
node trio.mjs phases critiquer  --travail <d> --critique-claude <f.json> [--reprendre] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <f>]
node trio.mjs phases consolider --travail <d> --consolidee <f> [--jugement <f>] [--sorts <f.json>] [--sortie <f>]
node trio.mjs phases isto       --travail <d> --reponse-claude <f.json> [--capture <f>] [--fil <f>] [--reprendre] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <f>]
node trio.mjs phases clore      --travail <d> [--sortie <f>]
```

Le fonctionnement que le porteur a retenu le 28/12/2026 (décision 330 (c)) : les 3 modèles produisent et se consolident à chaque phase, puis ISTO clôt la chaîne.
Depuis le lot trio-critique (décision 348 (b), même jour), chaque phase de production a un temps de critique croisée entre `produire` et `consolider`.
Chacun des 3 y relit à charge les productions des 2 autres, sous lettres ; le juge et Claude lisent ces critiques avant de consolider. `ouvrir --sans-critique` retire ce temps pour toute la chaîne.
La logique vit dans `scripts/phases.mjs` ; `trio.mjs` n'en garde que l'aiguillage. Chaque sous-commande sort en JSON {verdict, geste: "phases", commande, …}.
Les codes suivent ceux de `trio.mjs` : 0 PASS ou CLAUDE_SEUL, 1 FAIL, 2 REFUS, 3 lanceur absent, 4 PARTIEL.

- **La chaîne.** Par défaut `postulat`, `cadrage`, `conception`, puis `isto`. `--phases` donne une autre liste : minuscules, chiffres et tirets, 12 phases au plus, chacune une fois.
  `isto` s'ajoute d'office en dernier et ne se retire pas ; placée ailleurs, elle est refusée. Les 3 phases par défaut ont un brief (`BRIEFS_DEFAUT` de `phases.mjs`).
  Une autre phase, ou un brief remplacé, se lit dans `--briefs <dossier>/<phase>.md`. Une phase sans brief est refusée.
  Les phases d'avant la conception produisent `<phase>.md`. La conception et les suivantes produisent `--livrable`, `livrable.md` par défaut ; isto relit ce fichier.
- **Ouvrir (règle 5).** La demande d'origine et la rubrique se copient dans `--travail`, puis se scellent dans `phases-etat.json` (chemin, empreinte SHA-256, heure), avant toute production.
  La rubrique suit le gabarit `references/rubrique-conception.json` (`lireRubrique`). La sortie rend `brief` : phase, consigne, dossier des tiers, livrable et commande suivante.
  `cout` annonce les phases, `demandes_tiers_prevues` et `tiers_prets` lus par `etat` du lanceur. Avec le temps de critique, une phase de production compte 4 demandes aux tiers :
  2 productions et 2 critiques. Isto en compte 2. La chaîne par défaut annonce donc 14 demandes, une chaîne à une seule phase de production 6.
  Avec `--sans-critique`, une phase en compte 2 : 8 demandes et 4. Avec `--agent`, chaque compte est divisé par 2.
  `attente_estimee_s` vaut phases de production × (médiane de `concevoir` + médiane de `relire`) + médiane de `relire`. Sans critique, la médiane de `relire` ne compte qu'une fois, pour isto.
  Chaque médiane est celle du tiers le plus lent, sur ses gestes PASS ou PARTIEL du journal des gestes. Les 2 critiques d'une phase partent en parallèle.
  Sans ligne mesurée, `attente` vaut « non mesuré ». Sans tiers prêt, `annonce` dit que la chaîne se jouera par Claude seul, sans juge ni critique croisée.
  La sortie porte aussi `critique` : {active: true, demandes_par_phase_de_production, option} ou {active: false, retiree_par: "--sans-critique"}.
  Refus (code 2) : objet absent ou inconnu, demande vide ou qui porte le marqueur `<!-- trio-phases:`, rubrique invalide, `--travail` sous un dépôt git ou non vide.
  Une rubrique, un brief ou un `--livrable` qui nomme un modèle ou un agent est refusé aussi : les 2 premiers partent tels quels au juge, le dernier serait masqué.
- **La consigne d'une phase (règles 1 et 7).** Elle est la même pour Claude et pour les 2 tiers. La demande d'origine y figure mot pour mot entre `<!-- trio-phases:demande:debut … -->` et `<!-- trio-phases:demande:fin -->`.
  La version consolidée de la phase précédente y figure de même, entre les marqueurs `precedente`. Suivent le brief et le nom du livrable.
  Le dossier des tiers (`<phase>/entree`) porte `DEMANDE.md` et `PRECEDENTE-<phase>.<ext>`, scellés à la préparation. Chaque tiers en reçoit sa propre copie, par `trio.mjs`.
- **Produire (règles 1, 2, 3 et 7).** Avant tout lancement, `produire` contrôle la demande à son empreinte (« demande d'origine absente » ou « altérée ») et la version précédente de même.
  Il contrôle aussi que la consigne, la demande, la rubrique et le brief sont ceux que la chaîne a scellés. Un écart refuse, rien n'est lancé.
  Le dossier des tiers ne porte ni un fichier de plus ou de moins, ni la production de Claude (« cloisonnement »). `--production-claude` est exigé, hors du dossier `phases/` de la chaîne.
  La production de Claude se scelle (chemin, empreinte, heure) avant le lancement des tiers. `--phase <nom>` autre que la phase en cours est refusé : une phase part de la consolidation de la précédente (« enchaînement »).
  Le lancement réemploie `trio.mjs concevoir --livrables <livrable> --rubrique <rubrique scellée>` dans `<phase>/trio` : sonde, copie, porte des noms, relance unique et journal des gestes.
  Après le retour des tiers, la production de Claude se recontrôle, puis se copie pour la présentation : rien de Claude ne vit sous `phases/` pendant leur travail.
- **La présentation et le juge neuf (règle 4).** `confronter.mjs --variantes` tire A, B, C au hasard, masque tout nom de modèle (Claude compris) et écrit la clé dans `cles/`, hors du dossier présenté.
  `produire` écrit `<phase>/consigne-juge.md`, autoportante : demande, version précédente, brief, rubrique, productions, empreinte de la présentation et forme du jugement.
  Elle ne nomme aucun auteur hors de la demande et de la version précédente, communes à toutes les productions (`gardeAveugle`, mode strict) ; sinon elle n'est pas écrite.
  La sortie rend `juge` {du, agent: "relecteur", consigne, jugement, phrase}. La session lance un agent `relecteur` neuf sur `phrase` et enregistre sa réponse telle quelle dans `jugement`.
  Le script ne lance aucun agent Claude. La sortie ne révèle aucune lettre.
- **Le jugement (règle 6).** Un objet JSON, ou un message qui en porte un seul bloc ```json : {presentation, notes, base, reprises, ecartes}.
  `presentation` recopie l'empreinte de la consigne du juge. `notes` note chaque production sur chaque critère de la rubrique scellée, et sur eux seuls (`noterVariantes`).
  `base` est la lettre la mieux notée ; ex æquo, l'une d'elles. `reprises` liste {lettre, extrait, raison} : un extrait d'au moins 15 caractères retrouvé dans la production présentée de cette lettre.
  `ecartes` liste {lettre, motif, extrait ou element}, motif de 15 caractères au moins. Chaque production autre que la base y figure au moins une fois : rien ne s'efface sans motif.
  Refus (code 2), rien d'écrit : jugement d'une autre présentation, note hors rubrique, base qui n'est pas la mieux notée, extrait introuvable, « jugement sans liste d'écartés », production tue.
- **Le temps de critique : la préparation (lot trio-critique, règles 13 à 15).** Dans une chaîne avec critique, `produire` n'écrit pas la consigne du juge.
  Il prépare `<phase>/critique/consigne-claude.md` : les productions qui ne sont pas celle de Claude, sous leurs lettres, lues dans la présentation.
  Pour chaque tiers qui a produit, il prépare `<phase>/critique/<tiers>/entree` et sa consigne. Le dossier porte `DEMANDE.md`, `BRIEF.md`, `PRECEDENTE-<phase>.<ext>` quand la phase en a une, et `<lettre>/<livrable>` pour chaque production qui n'est pas la sienne.
  Chaque consigne porte la demande d'origine mot pour mot entre ses marqueurs, le brief de la phase tel quel et la version précédente entre ses marqueurs. Elle ne nomme aucun auteur et aucune autre phase que la sienne et la précédente.
  Les lettres de chaque tiers, l'empreinte de sa propre production et les sceaux de son dossier vivent dans `cles/<rang>-<phase>-critique.json`, jamais dans une sortie.
  La sortie rend `critique` {du, etat, consigne, lettres, claude, commande} et `juge` {du: true, consigne: null, motif} : le juge attend le temps de critique.
- **Critiquer (règles 12 à 16).** `--critique-claude` est exigé, hors du dossier `phases/` : un objet `{ "critiques": [ … ] }`, une liste vide admise.
  Chaque critique vise une lettre de `critique.lettres`, porte `gravite` (grave, majeur ou mineur), un `extrait` d'au moins 15 caractères retrouvé dans la production visée et un `constat` de 15 caractères au moins.
  Une critique de Claude hors de ces règles refuse le lancement (code 2), sa lettre comprise : Claude ne critique pas sa propre production. La critique se scelle ensuite (chemin, empreinte, heure).
  Avant tout lancement, `critiquer` recontrôle la demande, la rubrique, le brief, la présentation et chaque consigne préparée. Il refuse une demande absente ou altérée, un brief altéré, une version précédente altérée ou un nom d'agent.
  Il refuse aussi un dossier de tiers qui porte sa propre production (« cloisonnement ») ou la critique d'un autre, un fichier qui nomme un auteur (« aveugle ») et tout fichier de plus, de moins ou modifié.
  Ces refus ne nomment jamais le tiers. Chaque tiers relit ensuite par `trio.mjs relire --agent <tiers> --json`, en lecture seule, dans `<phase>/critique/<tiers>/trio`, les 2 tiers en parallèle.
  Cette relecture garde la sonde, la copie, la porte des noms, la relance unique et le journal des gestes. Elle pose `AGENT_TIERS_TEMPS=critique`, que le lanceur recopie au journal des gestes (`temps`).
- **Le lot des critiques (règles 14 et 16).** Une critique rendue dont l'extrait ne se retrouve pas dans la production visée sort du lot, comme une lettre hors de celles du tiers ou une gravité hors échelle.
  `critiques` compte `emises`, `verifiees`, `rejetees`, `par_motif` (code : lettre, gravite, constat, extrait, marqueur), `noms_masques`, `a_juger` et `par_gravite`.
  Un nom de modèle qu'un critique écrit de lui-même se masque en « [nom masqué] » ; la phase continue et `noms_masques` le compte.
  Sous chaque production, les critiques se rangent dans un ordre tiré au hasard, puis se numérotent dans l'ordre des lettres. `<phase>/critique/critiques.json` porte le lot sans auteur ; l'auteur de chaque numéro vit dans la clé de la critique.
- **Le juge d'une phase critiquée (règle 18).** `critiquer` écrit `<phase>/consigne-juge.md` : la consigne de la version 1.28.0, plus les critiques vérifiées sous la production qu'elles visent, sans auteur.
  Elle porte ses pièces et ne nomme aucun auteur (`gardeAveugle`) ; sinon elle n'est pas écrite (code 1). Son empreinte scelle la présentation et le lot ensemble : le jugement la recopie dans `presentation`.
  Le jugement ajoute `critiques` : [{n, fondee, preuve, raison}]. Chaque critique grave ou majeure en a une entrée, et une seule ; une mineure peut en avoir une.
  `fondee` vaut true ou false. `preuve` est le passage que le juge a relu dans la production visée, retrouvé tel quel. La sortie de `critiquer` rend `juge` {du, agent: "relecteur", consigne, jugement, phrase} et `consolider`.
- **Consolider une phase critiquée (règles 12, 17 à 19).** `consolider` refuse une phase dont le temps de critique n'est pas joué (« ordre »), une critique de Claude modifiée après son scellé et un lot modifié.
  Il refuse un jugement sans `critiques`, une critique grave ou majeure sans jugement, une critique jugée à 2 reprises et une preuve introuvable.
  Un sort est dû pour chaque critique jugée fondée qui vise la base, ou un paragraphe qu'une reprise touche dans la même production. Sans `--sorts`, le refus liste leurs numéros.
  `--sorts` lit `{ "sorts": [ { "n": 3, "sort": "traitée" }, { "n": 5, "sort": "écartée", "motif": "…" } ] }`, accents admis ou non. Un sort dû absent, ou « écartée » sans motif de 15 caractères, refuse la consolidation.
  La sortie ajoute `critiques` : les comptes de la ligne, `fondees`, `dus`, `traitees`, `ecartees` et `auteurs` (numéro → membre), révélés avec la clé. Le fichier des sorts se copie sous `<phase>/consolidee/sorts.json`.
- **L'option `--sans-critique` (règle 20).** Elle se donne à `ouvrir` et se scelle dans `phases-etat.json` (`critique` {active, scelle_le, empreinte}). La chaîne suit alors le parcours et rend les sorties de la version 1.28.0.
  Seule la sortie d'`ouvrir` ajoute le champ `critique`. `critiquer` y est refusé avec ce motif ; `--sorts` aussi.
  L'option donnée à une autre commande est refusée, comme une option retournée dans l'état (« option de critique changée en cours de chaîne »). Une chaîne ouverte avant le lot, sans le champ, suit la version 1.28.0.
- **Consolider (règles 2, 5, 6 et 11).** `--consolidee` est la version consolidée, écrite par Claude depuis la base et les reprises, hors du dossier `phases/`, en texte UTF-8.
  `consolider` refuse une production de Claude modifiée après le scellé, une rubrique changée en cours de chaîne et une présentation modifiée depuis que le juge l'a reçue.
  Il contrôle le jugement, puis révèle la clé (`revelation` : lettre → membre). La version consolidée se copie et se scelle : elle ouvre la phase suivante, même empreinte.
  Il écrit la ligne de la phase au journal d'arbitrage, prépare la phase suivante et rend son brief (`suivante`). Une commande rejouée ne double pas la ligne.
- **La ligne de phase (règle 11).** `type: "phase"`, `geste: "phases"`, `version_skill`, `chaine`, `demande` (celle de `trio.mjs`), `objet`, `phase`, `rang`, `phases_total`, `mode`, `productions`, `juge` (neuf ou non_du).
  Puis `base` (le membre), `scores` par membre, `reprises` et `ecartes` {total, par_membre}, `tiers_absents` [{agent, cause}] et `consolidee_empreinte` (16 caractères).
  Les causes : `absent`, `non_verifie`, `non_demande`, `echec`, `echec_apres_relance`, `refus`, `sans_livrable`. Aucun chemin, contenu ni nom de personne.
  La ligne d'isto, écrite par `clore`, porte `relecture_close` et `chaine_close` ; base, reprises et écartés y valent null.
  `trio.mjs bilan` les compte sous `phases` (`bilanPhases`) : chaînes, chaînes closes, modes, base par membre, reprises et écartés par membre, tiers absents par cause.
  `confronter.mjs --bilan` les compte à part (`phases`), jamais parmi les lignes ignorées.
  Dans une chaîne avec critique, la ligne d'une phase de production porte `critiques` : {du: true, emises, verifiees, rejetees, jugees, fondees, sort_du, traitees, ecartees, noms_masques}.
  S'y ajoutent `par_membre` {emises, verifiees, fondees} et `tiers_absents` [{agent, cause}] du temps de critique, avec la cause `sans_critique` pour un retour sans liste. Une phase de Claude seul porte {du: false, cause: "sans_objet"}.
  Sans critique, la ligne reste celle de la version 1.28.0. `bilanPhases` somme ces comptes sous `phases.critiques`.
- **Isto (règles 1 et 8).** Sa consigne est le test du lecteur sur le livrable consolidé. Elle porte la demande d'origine mot pour mot et les 9 qualités du porteur, chacune en question à rejouer.
  Les 9 : « bouclée », « complète », « juste », « exhaustive », « de qualité », « sans oubli », « sans incohérence », « sans manquement », « sans incompréhension » (`QUALITES_ISTO`).
  Une qualité absente refuse le lancement (`gardeQualites`). `--reponse-claude` est exigé : les constats de Claude en JSON, scellés avant les tiers, hors du dossier `phases/`.
  `--capture` et `--fil`, quand la session les donne, rejoignent le dossier des tiers sous `CAPTURE-ISTO.md` et `FIL-ISTO.md`. La consigne les fait lire après l'essai de l'usage.
  Le lancement réemploie `trio.mjs relire --json --reponse-claude` dans `<isto>/trio` : la sortie relaie `arbitrer` (tableau, détail, arbitre neuf) et `cloture`.
  L'arbitrage suit le parcours d'une relecture du Trio, jusqu'à `trio.mjs clore --travail <isto>/trio`.
  `phases isto` passe `--demande-arbitre DEMANDE.md`, et `--source-arbitre` pour la capture et le fil quand la session les donne. L'arbitre neuf relit donc la demande d'origine, et sa preuve peut la citer.
- **Clore (règle 8).** `clore` refuse une chaîne dont une phase de production n'est pas consolidée, dont isto n'est pas jouée, ou dont la relecture d'isto n'est pas close.
  Il écrit la ligne d'isto au journal et ferme la chaîne. Rejoué, il rend `deja_close`. Sa sortie donne la commande `trio.mjs livrer` de la relecture d'isto.
- **Dégradés (règle 9, C-3).** Sans tiers prêt, `produire` rend CLAUDE_SEUL (code 0) : la phase se joue par Claude seul, sans juge, et `consolider` n'attend aucun jugement.
  Un tiers en échec après la relance unique de `trio.mjs` laisse 2 productions, présentées sous A et B : `produire` rend PARTIEL (code 4).
  Quand tous les tiers lancés échouent, la phase se joue par Claude seul, PARTIEL aussi. Isto suit les mêmes règles. La ligne du journal dit le mode et la cause de chaque tiers absent.
  Au temps de critique : Claude seul, le temps est sans objet, `critiquer` rend CLAUDE_SEUL (code 0) et la ligne le dit. Avec 2 productions, chacun critique celle de l'autre.
  Un tiers en échec à sa critique après la relance unique laisse les critiques présentes : `critiquer` rend PARTIEL (code 4) et le dit dans `tiers_absents`.
- **Reprise (règle 10).** Une phase lancée et non présentée exige `--reprendre`. La reprise refuse une production de Claude autre que celle scellée.
  Elle passe `--reprendre` à `trio.mjs` : un tiers fini n'est pas relancé. Une phase consolidée ne se rejoue jamais ; `--phase` ne la désigne pas.
  `isto --reprendre` reprend de même la relecture d'isto, capture et fil compris, inchangés.
  Un temps de critique lancé et non joué exige `critiquer --reprendre`, qui refuse une critique de Claude autre que celle scellée. Un tiers dont la critique est rendue et intacte n'est pas relancé.
  Rejoué sur un temps joué, `critiquer --reprendre` redonne la consigne du juge sans rien relancer.
- **Non jugé.** Que la version consolidée parte vraiment de la base et reprenne les éléments désignés : un extrait masqué ne s'y retrouve pas mot pour mot.
  Aussi : la justesse des notes du juge, et qu'un tiers lise une phase précédente hors de son dossier, ce qui est permis.
  Aussi : qu'un nom de modèle cité par la demande d'origine désigne un auteur ; la demande est commune à toutes les productions.
  Une session qui poserait elle-même `AGENT_TIERS_CHAINE` hors d'une chaîne n'est pas vue : ses conceptions sortiraient de STR-2.
  Lot trio-critique : qu'une critique déclarée traitée le soit dans la version consolidée, et la justesse des jugements du juge sur les critiques.
  Aussi : une critique fondée sur un élément repris dont l'extrait tombe hors des paragraphes de la reprise ; elle ne doit pas de sort.
  Aussi : un nom de modèle qu'une critique cite parce que la demande en parle, masqué comme les autres ; et les captures d'une production HTML, que le dossier d'un critique ne porte pas.
- **Au bilan STR-2.** `trio.mjs phases` pose `AGENT_TIERS_CHAINE`, l'identifiant de la chaîne, sur chaque demande qu'il lance. Le journal des gestes le recopie (`chaine`).
  `conception_utilisable` écarte ces conceptions, numérateur et dénominateur : une production de phase n'est pas une variante de design. Le bilan les compte dans `ecartees_phases`.
  Le seul `SANS_OBJET` n'écarte rien : une conception de design sans page, hors phases, compte comme avant. Une ligne écrite avant la marque n'en porte pas et compte encore.
- **Au bilan STR-3 (lot trio-critique).** Une critique est une relecture que `trio.mjs clore` ne clôt jamais : sa phase la clôt en se consolidant.
  Le journal des gestes la marque `temps: "critique"`, à côté de `chaine`. `bilanStrategies` sort ces lignes de toutes les populations, STR-3 comprise, et les compte dans `journaux.critiques_de_phase`.
  Sans cette marque, une critique du porteur resterait une relecture ouverte et ferait refuser la demande neuve suivante du porteur, la phase suivante de la chaîne comprise.
  Une ligne dont la chaîne est mal formée garde sa place dans STR-3. La relecture d'isto, qui porte la chaîne sans le temps, compte toujours.
- **Recette.** `recette-phases.mjs` joue chaque règle en rouge et en vert, à tiers simulés (`TRIO_LANCEUR_JS`) ; `self-test.mjs` la joue.
  Les cas du lot trio-phases ouvrent leur chaîne avec `--sans-critique` ; ceux du lot trio-critique jouent la chaîne par défaut, d'objet porteur, sur un journal des gestes tenu comme le vrai.

## confronter.mjs : regrouper à l'aveugle, arbitrer, clore (TAC-4, C-4)

```
node confronter.mjs --claude <c.json> [--codex <x.json>] [--antigravity <g.json>] --dossier <d> [--correspondance <table>]
     [--etat <trio-etat.json>] [--annexe <dépôt git> --commit <sha> [--exclure <motif>]…] [--sortie <f>] [--md <f>] [--details <f.md>] [--consigne-arbitre <f.md>]
     [--demande-arbitre <f>] [--source-arbitre <f>]…   (avec --consigne-arbitre)
node confronter.mjs --variantes --claude <dossier> --codex <dossier> --antigravity <dossier> --sortie <dossier> --etat <trio-etat.json> [--revelation <f>]
node confronter.mjs --clore <arbitrage.json> --confrontation <f.json> [--demande <id>] [--objet <objet>] [--lance-le <ISO>] [--retour-le <ISO>]
     [--avis <f> --dossier <entrée> [--correspondance <table>] [--annexe <dépôt git> --commit <sha>]] [--sans-arbitre <motif>]
node confronter.mjs --bilan
```

- **Sources et sceau.** Lit la réponse scellée de Claude et les sorties des tiers (`<travail>/sorties/<agent>.json` ou un JSON de constats nu, qui passe par `verifier-extraits`). Une
  source en FAIL ou REFUS n'entre ni dans les groupes ni dans la matrice : nommée par étiquette (`sources_ecartees`), elle rend PARTIEL. `--etat` compare l'empreinte de la réponse
  de Claude à celle que `trio.mjs` a gardée avant le lancement : réponse modifiée ou état sans sceau, refus code 2, rien d'écrit ; la sortie porte `sceau_claude` quand il est tenu.
- **Regroupement.** Par lieu (même fichier, lignes à 3 près ; un nom seul ne rapproche que si l'un des 2 chemins n'a pas de dossier) ou par titre proche, un constat par source et par
  groupe. `fichier` et `ligne` se lisent avant toute chaîne « fichier:ligne », jamais dans l'extrait ; `fichiers_lus`, `preuves_lecture`, `non_verifie`, `ce_qui_tient`, `constats_ecartes`,
  `sources`, `premisses_non_verifiables` et `fichiers_consultes` ne sont pas des constats. Une gravité « medium », « moyen » ou « modéré » se range en « non classé ». Un mot de gravité se lit entier (« low » n'est pas lu dans « allows »), et la plus haute citée l'emporte : « critical (allows data loss) » est grave. Le regroupement
  est une proposition : l'arbitrage le corrige.
- **Un accord ne se compte qu'entre extraits vérifiés et défauts concordants.** Un extrait introuvable, non vérifiable, absent, non contrôlé ou « hors de la vue des tiers », ou un
  rapprochement par le seul lieu, laisse chaque constat dans son groupe avec `a_confirmer` [{n, motif}] et la mention « rapprochement à confirmer ». Les sources reçoivent A, B, C par
  tirage au hasard ; la matrice dit « vu par 1, 2 ou 3 » ; `comptes_par_etiquette` et `revelation` ne sortent que dans le fichier `--sortie`. L'aveugle tient entre Codex et Gemini.
- **Annexe.** `--annexe <dépôt> --commit <sha>` (ensemble) relaient l'annexe au contrôle de la réponse de Claude et d'une source tierce nue : un extrait cité sur `projet/<chemin>` se
  vérifie au commit figé. `--exclure` (répétable, avec `--annexe`) marque « hors de la vue des tiers » l'extrait exact cité sur un fichier que les tiers n'ont pas reçu : il ne fait
  aucun accord et sort des `verifies` de Claude (`hors_vue_des_tiers` les compte). Les exclusions par dépôt que le lanceur applique de lui-même (`reglages-annexe.json`)
  ne se relaient pas : la confrontation les lit dans `annexe.exclusions_depot` des sorties des tiers, seuls comptent les motifs que tous les tiers retenus porteurs d'une
  annexe ont appliqués, et un extrait de Claude posé sur un fichier ainsi exclu est lui aussi « hors de la vue des tiers » (TF-3286). La sortie porte
  `exclusions_depot_lues` {depot, motifs}, le nombre de motifs lus, jamais la liste.
- **Tableau, détail, verdict.** `--md` écrit le tableau d'arbitrage à remplir ; `--details` écrit, par groupe et sous chaque étiquette, titre, lieu, extrait, preuve et proposition.
  Noms de modèle et identifiants de `modeles-tiers.json` y sont masqués, sauf un nom pris entre 2 caractères de chemin ou d'identifiant (`delegue-a-codex-et-gemini/scripts/trio.mjs:200`).
  Verdict : PASS (0) ; PARTIEL (4) dès qu'un extrait de Claude est introuvable, non vérifiable ou non contrôlé, ou qu'une source est écartée ; REFUS (2) sur un usage faux.
- **Journal d'arbitrage.** `--clore` se joue après l'arbitrage, jamais avant : il lit `revelation` dans la confrontation et ajoute UNE ligne par demande à `agents-tiers-arbitrage.jsonl`,
  à côté du journal des gestes, coupé par `AGENT_TIERS_JOURNAL=0` ; une écriture qui échoue ne change pas le verdict. Dans le fichier d'arbitrage, `rejoint: <n>` fond un groupe dans un autre (cible absente, soi-même ou chaîne : code 2) ; un groupe écarté exige `preuve` (15 caractères
  au moins, sans chevrons) ; un grave déclaré par un tiers, écarté ou déclassé, exige `remonte: true|false`. La ligne porte aussi `gravites`, `graves_tiers_ecartes`,
  `graves_tiers_declasses`, `graves_remontes`, `fusionnes`, `objet`, `tiers` {groupes,
  retenus, ecartes, graves, graves_ecartes}, `tiers_seuls` {groupes, retenus}, depuis TF-3451 `ecartes_par_motif` {dementi, hors_consigne}, `reserves` et `tiers_reserves`, et depuis trio25 `delai_cloture_s` et `duree_arbitrage_s` (null sans `--lance-le` ni
  `--retour-le`). Le champ `livraison` du fichier d'arbitrage est retiré par trio25 : un fichier ancien qui le porte reste lisible, la ligne ne le recopie pas et la sortie
  le signale (`avertissement`) ; la livraison se déclare par `trio.mjs livrer`. `--bilan` compte à part les lignes de livraison et d'abandon. Le fichier que Claude remplit :

```json
{ "geste": "relire", "demande": "<identifiant de trio-etat.json, facultatif>",
  "groupes": [ { "n": 1, "decision": "retenu", "gravite": "grave", "annexe": false, "preuve": "doc.md:12 relu : le défaut y est" },
    { "n": 2, "decision": "écarté", "motif": "dementi", "preuve": "doc.md:30 relu : la ligne dit le contraire du constat" },
    { "n": 3, "decision": "retenu", "gravite": "mineur", "reserve": "les faits tiennent, la gravité du constat se discute" } ] }
```

  `n` est le numéro du groupe du tableau ; `decision`, `retenu` ou `écarté` ; `gravite`, recomptée à la source (absente : celle du tableau) ; `annexe` vaut `true` quand le constat porte
  sur un fichier de l'annexe ; `geste` vaut `relire` par défaut.
- **Un constat ne s'écarte que démenti (TF-3451, STR-4).** Un groupe écarté porte `motif`, d'un jeu fermé de 2, casse et accents libres. `dementi` : la source contredit le fait que
  le constat affirme, et la `preuve` cite le passage relu ou le calcul rejoué qui le contredit. `hors_consigne` : le constat sort de ce que la consigne de relecture demande de relever, et
  la `preuve` cite la consigne. Sans motif, ou d'un motif hors du jeu, le fichier est refusé (code 2), et le message dit la règle et la voie.
- **La réserve d'un constat retenu (TF-3451, STR-4).** Contester la portée d'un constat ne le dément pas. Si ses faits tiennent à la source, il se retient à gravité recomptée, et
  `reserve` dit ce qui est contesté : sa portée, sa gravité ou son utilité. `reserve` se juge comme une preuve, 15 caractères au moins sans chevrons, et ne va qu'avec un groupe retenu. `motif` ne va
  qu'avec un groupe écarté, et ni l'un ni l'autre sur un groupe qui en rejoint un autre. La règle vit dans `REGLE_DEMENTI` de `confronter.mjs`, que le tableau, la consigne de
  `trio.mjs relire` et celle du banc importent. Les groupes retenus rendus portent leur `reserve` ; la ligne n'en garde que les comptes. `--demande <id>` inscrit la demande quand l'arbitrage n'en porte pas ; une autre demande, ou une forme invalide, est
  refusée (code 2). Chaque groupe du tableau figure une fois : un arbitrage partiel est refusé. La ligne porte `ts`, `geste`, `version_skill`, `demande`, `groupes`, `retenus`, `ecartes`,
  `graves_ecartes`, `vu_par`, `retenus_par_gravite`, `annexe {groupes, retenus}` et, par membre (`claude`, `codex`, `antigravity`), `vus`, `retenus`, `ecartes`, `seuls`, `seuls_retenus`,
  `annexe`, `annexe_retenus` ; aucun chemin, contenu, titre, étiquette ni nom de personne. `--bilan` somme le journal par geste et par membre (`part_retenue` = retenus ÷ vus) ; une
  ligne illisible se compte dans `ignorees`. Les recettes écrivent dans un `FORGE_UTILISATEUR_DIR` jetable.
- **Arbitre neuf (TF-3314, STR-4).** L'auteur arbitrait seul les objections à son texte : 32 groupes retenus sur 33 à la relecture close du 20/12/2026.
  `--consigne-arbitre <f.md>` écrit, après la confrontation, une consigne prête à donner telle quelle à un agent de lecture seule, sans le fil de la session.
  Elle porte les groupes graves et majeurs au tableau, sous leurs lettres, avec titres, lieux, extraits, preuves et propositions masqués comme le détail.
  Elle porte aussi les chemins des sources à relire, l'empreinte de la confrontation et le format de l'avis ; jamais la correspondance des lettres ni un arbitrage.
  Les sources à relire sont les fichiers que les constats citent. `--demande-arbitre <f>` et `--source-arbitre <f>` (répétable), des fichiers du `--dossier`, s'y ajoutent même quand aucun constat ne les cite.
  Avec `--demande-arbitre`, la consigne dit que le livrable se juge contre la demande d'origine. Hors de `--consigne-arbitre`, hors du `--dossier` ou par « .. », elles sont refusées (code 2).
  `trio.mjs relire` l'écrit dans `<travail>/consigne-arbitre.md` et rend `arbitrer.arbitre` {du, groupes, consigne, avis, agent, phrase}, ou {du: false, motif}.
  La session lance un agent `relecteur` sur `phrase`, puis enregistre sa réponse telle quelle dans `avis`, `<travail>/avis-arbitre.md`.
- **L'avis.** Un objet JSON, ou le message de l'arbitre tel quel, en-tête de provenance compris, qui porte un seul bloc json. `lireAvisArbitre` de `confronter.mjs` le lit.
  Sa forme exacte :

```json
{ "confrontation": "<empreinte de 16 caractères, recopiée de la consigne>",
  "groupes": [ { "n": 1, "jugement": "fondé, remède non établi",
    "preuve": { "fichier": "doc.md", "ligne": 12, "extrait": "la citation exacte, copiée de la ligne relue" }, "raison": "une ou deux phrases" } ] }
```

  `jugement` prend l'une des 4 valeurs « fondé », « fondé, remède non établi », « infondé » et « indécidable sur pièces », casse et accents libres.
  Chaque groupe soumis y figure une fois, et aucun autre ; `raison` est facultative. `ligne` vaut un entier, ou « 12-14 ».
  `--clore` refuse (code 2, motif dit) un avis illisible, à 2 blocs json, d'une autre confrontation, incomplet ou hors du jeu fermé.
  Chaque preuve passe ensuite le contrôle des extraits du lanceur sur `--dossier`, sans seuil : une citation introuvable ou non vérifiable refuse l'avis.
- **Clôture avec l'arbitre.** Dès qu'un groupe est grave ou majeur au tableau, `--clore` refuse sans avis, sauf `--sans-arbitre <motif>` écrit au journal.
  Le motif compte de 15 à 300 caractères, sans chevrons ni chemin absolu. Un avis joint à une dérogation est refusé ; sans grave ni majeur, elle est sans objet.
- **Preuve, désaccord et remède.** Un groupe grave ou majeur, au tableau ou recompté, retenu exige sa `preuve` comme un écarté.
  Retenir un « infondé » ou écarter un « fondé » exige `desaccord: "<motif>"`, écrit au journal ; un grave écarté contre l'avis exige `remonte: true`.
  Une réserve sur un groupe jugé « fondé » n'est pas un désaccord, et le groupe reste retenu (TF-3451) ; sous « fondé, remède non établi », un groupe retenu dit `remede` ou
  `applique: false`, et `trio.mjs livrer` refuse de déclarer appliqué ce dernier.
  `avant_avis` (retenu ou écarté) dit la décision écrite avant de lire l'avis : le bilan en tire la part des issues que l'avis a changées.
- **La ligne de l'arbitre.** Elle porte le bloc `arbitre` : `du`, `groupes_dus`, `avis`, `sans_arbitre`, `jugements` et `juges`.
  Puis `desaccords`, `motifs_desaccord` [{n, jugement, decision, motif}], `avant_avis`, `issue_changee`, `remedes` {dits, sans_application} et `graves_contre_avis`.
  `jugements` compte les 4 clés `fonde`, `fonde_remede_non_etabli`, `infonde` et `indecidable`.
  Les motifs de dérogation et de désaccord sont les seuls textes libres du journal. Une demande ouverte avant l'arbitre neuf se clôt par `--sans-arbitre`, la règle de transition.
- **`--variantes`.** Tire A, B, C au hasard pour les dossiers de livrables de conception, les copie sous `<sortie>/A`, `B`, `C` sans `.git`, `node_modules` ni `.env*`, noms de modèle masqués
  (tout nom, composé ou non), joint les captures à 375 et 1 280 px quand `render_page.py` est présent (sinon le dit), signale les binaires qui portent un nom de modèle
  (`binaires_a_verifier`) et écrit la révélation dans un fichier à part. Trio25 (C17) : `--etat` est exigé ; la rubrique scellée qu'il garde se vérifie avant toute copie et la sortie
  la donne (`rubrique` {verifiee, scelle_le, empreinte, echelle, criteres}), sauf pour une demande d'image.

## verifier-regles-jugees.mjs (TAC-2)

Lit dans le code des oracles chaque règle bloquante qu'ils jugent sur une page (passe de fichier de `run-oracles-design.mjs`, table `FAMILLES` de `render_page.py`, codes de `check_html.py`).
Chacune doit être citée par `regles-jugees-concevoir.md` ou écartée avec un motif de 30 caractères au moins dans `regles-jugees-exclusions.json` ; sinon FAIL, la règle et son oracle
nommés. Une exclusion vaut pour le couple oracle et règle, jamais pour l'identifiant seul ; sans oracle elle ne couvre rien et se signale. Non lus : les oracles joués hors de la passe de fichier, `oracle-a11y.py`, les échéances qui durcissent une famille.

## banc.mjs : le banc de mesure du Trio (STR-5, TF-3310)

```
node banc.mjs verifier [--corpus <dossier>]
node banc.mjs preparer --travail <dossier hors dépôt> [--cas c01,…]
node banc.mjs lancer --attelage <nom> --travail <dossier> [--cas …] [--reponse-claude <f> --cas <id> [--passe 1|2]] [--arbitrage <f> --cas <id>] [--avis <f> --cas <id>]
node banc.mjs noter|bilan --travail <dossier> [--decisions <f.json>] · node banc.mjs corriger-noter --travail <dossier> [--attelage <nom> --cas <id> --corrige <f.md>]
```

- **Ce qu'il rend.** Par attelage, sur 12 documents à défauts plantés (`references/banc/`) : rappel, faux constats retenus, pièges mordus, défauts
  retirés et régressions après correction, durée. Corpus, attelages, règle de rapprochement et règle de décision : `references/banc.md`.
- **Codes.** 0 PASS, 1 FAIL (corpus incohérent, règles BV-1 à BV-12), 2 REFUS (usage, dossier sous un dépôt git, vérité dans un dossier préparé, fichier de Claude
  modifié après son sceau ou invalide), 3 ATTENTE (une part de Claude attendue : consigne et fichier nommés), 4 PARTIEL (un cas non jouable).
- **Tiers.** Le tirage passe par `trio.mjs relire --objet banc --reponse-claude <passe 1>`, une fois par cas ; `TRIO_JS` remplace `trio.mjs` (recettes).
  `recette-banc.mjs` joue la chaîne derrière un faux lanceur (`TRIO_LANCEUR_JS`).

## Variables de réglage et de recette

- `AGENT_TIERS_JOURNAL=0` coupe le journal des gestes et celui d'arbitrage ; `AGENT_TIERS_ORACLES_DESIGN=0` coupe les oracles de design joués après `concevoir` (recettes).
- `AGENT_TIERS_CODEX_JS`, `AGENT_TIERS_AGY_JS`, `TRIO_LANCEUR_JS` remplacent Codex, Antigravity et `agent-tiers.mjs` (faux agents des recettes) ; `AGENT_TIERS_BANC`, `AGENT_TIERS_PYTHON`,
  `AGENT_TIERS_RENDER_PAGE`, `AGENT_TIERS_AGY_BRAIN` remplacent le navigateur de banc, Python, `render_page.py` et le dossier d'artefacts d'Antigravity.
- `AGENT_TIERS_ORACLES_BORNE_S` (120 s par page), `AGENT_TIERS_SONDE_S` (60 s), `AGENT_TIERS_MARGE_S` (30 s au-delà du délai) et `AGENT_TIERS_BANC_S` (60 s par page chargée,
  TF-3283 ; une valeur illisible ou nulle garde 60 s) bornent oracles, sonde, marge et banc. `SELF_TEST_DELAI_FACTEUR` multiplie les délais des sous-recettes
  (`2` les double, une valeur illisible garde 1, TF-3289). `AGENT_TIERS_DEMANDE`,
  `AGENT_TIERS_ESSAI` et `AGENT_TIERS_PARCOURS` portent la demande, l'essai et le parcours du journal ; `trio.mjs` et `transcrire-reunion.mjs` les posent (l'objet passe par `--objet`),
  `trio.mjs` posant aussi `AGENT_TIERS_ANGLE` (l'angle du tiers, avec `--angles`). `trio.mjs phases` pose `AGENT_TIERS_CHAINE`, l'identifiant de la chaîne. `CLAUDE_CODE_SESSION_ID` donne la session du journal.
  `TRIO_ANGLES_GRAINE` fixe le tirage des angles (recettes seulement). `RECETTE_SEULEMENT`, `RECETTE_CHAINE_FILTRE` et `RECETTE_CHAINE_SCRIPTS`
  ne jouent que les cas dont le nom satisfait le motif, ou rejouent la chaîne contre une version antérieure. `FORGE_DEPENSE_GO` et `FORGE_POSTE_GO` sont lues par la garde de commande du pilote,
  jamais par le lanceur (`transcription.md`).

**Aucun verdict d'échec sans motif (TF-3283).** Tout FAIL, PARTIEL ou REFUS sort avec un `motif` lisible. Un FAIL que le geste n'a pas motivé reçoit
un motif posé par le lanceur (statut, code de sortie, livrables manquants, dernière ligne d'erreur) et `motif_pose_par_le_lanceur: true`. Un banc qui n'a pas
rendu dans son délai ou qui a planté se dit « panne du banc » avec sa cause (PARTIEL), jamais une erreur JavaScript. Un refus de l'oracle des secrets sans
constat localisé le dit (`controle_secrets.sans_emplacement`) : gitleaks a annoncé des fuites sans rapport lisible ; le refus reste entier. Un gitleaks en erreur
fatale sans fuite annoncée n'est plus un refus (TF-3301) : `oracle-secrets` le dit à son `non_juge`.

**Délais des sous-recettes (TF-3289).** `self-test.mjs` joue chaque sous-recette avec le délai de `references/delais-sous-recettes.json`. Un délai atteint
se dit « délai atteint » pour la sous-recette nommée, avec les cas déjà rendus, et se compte à part d'un FAIL d'assertion : le self-test sort alors en code 3
(verdict non prononcé) au lieu de 1. Un FAIL d'assertion prime sur un délai atteint (code 1).

`recette-integration.mjs` joue `trio.mjs` et `confronter.mjs` contre le vrai lanceur, faux Codex et faux Antigravity ; `self-test.mjs` la joue avec `--exiger tout`.
