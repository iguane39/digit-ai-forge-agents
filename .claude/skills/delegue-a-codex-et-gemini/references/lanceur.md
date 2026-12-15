---
lecteur: Claude, quand il lance agent-tiers.mjs, trio.mjs ou confronter.mjs et lit leur verdict ; le mainteneur du skill
---

# Le lanceur et ses outils : options et verdicts (version 1.13.1)

`SKILL.md` dit quand lancer et quoi faire du verdict ; ce fichier détaille chaque option et chaque verdict. La campagne
trio-1.13 du 15/12/2026 a écrit le lanceur en 4 lots parallèles : ce qui porte la marque (lot v1), (lot v2) ou (lot a) est
décrit d'après les interfaces de leur spécification commune, sans que l'auteur de ce fichier ait vu leur code. En cas d'écart,
l'en-tête du script et sa recette font foi. Les récits qui fondent chaque règle vivent dans `historique.md`.

## agent-tiers.mjs : gestes et options

```
node agent-tiers.mjs etat [--verifier] [--a-blanc]
node agent-tiers.mjs relire     --agent codex|antigravity --dossier <jetable> --consigne <f.md> [--json] [--correspondance <table>] [--pseudonymes <table>]
node agent-tiers.mjs concevoir  --agent codex|antigravity --dossier <jetable> --consigne <brief.md> [--livrables a,b] [--pseudonymes <table>]
node agent-tiers.mjs image      --agent codex|antigravity --dossier <jetable> --prompt "<demande>" --nom <x.png>
node agent-tiers.mjs transcrire --agent antigravity --dossier <jetable> --audio <extrait.mp3> [--duree <s>] [--contexte "<texte>"] [--nom transcript.json]
node agent-tiers.mjs verifier-extraits --json <f.json> --dossier <d> [--correspondance <table>]
options communes : --sortie <f> · --delai <s> · --modele <id> · --effort <niveau> · --a-blanc
```

- **Contrôle strict des options (T20, lot v2).** Une option inconnue du geste, ou une option à valeur donnée sans valeur, est
  refusée en code 2. `--pseudo` tapé pour `--pseudonymes` lançait le geste sans la protection.
- **Consigne par fichier (T9, lot v2).** La consigne assemblée s'écrit dans un fichier réservé du dossier jetable, et l'agent
  reçoit une invite courte qui la nomme. Windows refuse une ligne de commande de plus de 32 767 caractères ; un lancement
  impossible recopie désormais sa cause (`r.error`) dans la sortie.
- **Modèles et effort (T19, lot v2).** Les modèles par défaut se lisent dans `modeles-tiers.json`, donnée datée et sourcée ;
  l'effort s'y règle par geste. `--modele` et `--effort` les remplacent pour un appel. Chez Antigravity, l'effort vit aussi
  dans le nom du modèle (`gemini-4-neon-high`, `-medium`…) et `agy` refuse un effort qui le contredit : le modèle par défaut
  prend le suffixe de l'effort demandé, un `--modele` explicite reste tel quel (banc A1 du 15/12/2026). Le geste `image`
  tourne à `medium` depuis ce banc : 2 sujets, 2 agents, 1 essai par case, aucune différence de qualité vue, de 2 à 24 %
  de temps en moins ; `transcrire` reste à `high`, faute de mesure.
- **Image de Gemini récupérée par le lanceur (banc A1).** L'outil d'image d'Antigravity écrit un JPEG dans son dossier
  d'artefacts (`~/.gemini/antigravity-cli/brain/<conversation>/`), et le geste n'accorde aucune commande (T16) : en 1.13.0,
  2 images générées sur 2 n'étaient pas livrées. Le lanceur prend le dernier chemin d'image que la réponse cite, sous ce
  dossier et écrit pendant le geste, et le convertit en PNG par Pillow (`python -P`) ; la sortie porte `recuperation`
  {source, format, conversion}. Sans Pillow, le geste rend FAIL et donne le chemin de l'image.
- **Délai (T21, lot v2).** Au délai (`--delai`, 600 s pour `concevoir`, 900 s pour `transcrire`, 400 s sinon, plus une marge),
  le lanceur arrête l'arbre de processus de l'agent, et non son seul processus de tête.
- **Inventaire du dossier (T17, lot v2).** La consigne de `relire` liste les fichiers du dossier jetable, avec leur taille et
  leur nombre de lignes : Gemini, qui ne lance aucune commande en relecture, sait ce qu'il peut lire, comme Codex.
- **Banc de chargement isolé (T25, lot v1).** `charger-page.py` ouvre la page d'un modèle tiers dans un navigateur isolé du
  poste ; le détail et ce qui reste non mesuré sont dans son en-tête.
- **`verifier-extraits` (T8, corps lot v1, aiguillage lot v2).** Aucun agent lancé, aucune porte des noms : le JSON donné passe
  le contrôle des extraits de `relire --json` et le geste rend `{verdict: PASS|PARTIEL, controle_extraits}`. `confronter.mjs`
  y passe la réponse de Claude.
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
- **Fiabilisation (T12, lot v2).** La frontière de mot ne traite plus « _ » comme une lettre : un nom collé à un tiret bas dans
  un nom de fichier est remplacé et contrôlé. Le remplacement s'écrit en 2 temps sur une copie, et la table de correspondance
  s'écrit après la porte des noms.
- **Panne de la porte (T6, lot v2).** Porte absente, git en échec ou sortie illisible : `REFUS`. Table absente du poste :
  `NON_VERIFIE`, l'envoi part et le dit. Fichiers non lus (binaires, plus de 5 Mo) : `PARTIEL`, qui les compte. Le texte final,
  règles jointes comprises, passe la porte, et non la seule consigne de l'appelant.
- `--correspondance <table>` (TF-3097, `relire`) dépose la table « nom d'emprunt => chemin lisible » dans le dossier, sous
  `CORRESPONDANCE-CHEMINS.txt` : le relecteur ne juge plus un chemin sous nom d'emprunt par son existence.

## Les verdicts, en détail

| Verdict (code) | Geste | Cause | Ce que la sortie porte |
|---|---|---|---|
| `PRET` / `CLAUDE_SEUL` (0) | `etat` | des agents prêts, ou aucun | `disponibles`, `annonce` unique, `procedure` ; avec `--verifier`, `agents.<a>.verifie` {ok, motif, le} |
| `ABSENT` (0) | tous | l'agent n'est pas configuré | `message` : Claude fait la part de l'agent, ce n'est pas une erreur |
| `REFUS` (2) | tous | usage, dossier sous un dépôt git, porte des noms | `message`, `controle_noms` |
| `PARTIEL` (4) | `relire --json` | aucune preuve de lecture : aucun extrait vérifié, et aucun fichier de `fichiers_lus` présent dans le dossier (T1, lot v1) | `json`, `motif` |
| `FAIL` (1) | `relire --json` | une clé `erreur` (ou `error`) renseignée sans constat substantiel, même à côté de métadonnées (`relecteur`, `avis_global`…) (T1, TF-3053) | `motif` qui cite l'agent |
| `PARTIEL` (4) | `relire --json` | extraits : plus de 20 % des extraits contrôlés introuvables ou non vérifiables, ou 3 introuvables au moins ; un passage entre « » ne valide un extrait qu'à 20 caractères au moins (T4, lot v1) | `controle_extraits` {total, verifies, introuvables, non_verifiables} |
| `FAIL` (1) | `relire` | un fichier d'entrée modifié ou supprimé pendant la relecture (T22, lot v2) ; un fichier neuf n'ajoute qu'un `avertissement` | `motif` |
| `FAIL` (1) | `relire --json` | JSON illisible ; le JSON brut se lit désormais avant tout bloc de code (T2, lot v1) | `reponse` |
| `FAIL` (1) | `relire`, Antigravity | une permission refusée (TF-2915) ; aucun contournement n'existe | `outil_refuse`, `motif` |
| `FAIL` (1) | Antigravity | enveloppe JSON d'Antigravity illisible : erreur de protocole, distincte d'un échec du modèle (T23, lot v1) | `motif` |
| `PARTIEL` (4) | `concevoir` | délai atteint, livrables écrits (TF-2856) | `livrables`, `motif` |
| `FAIL` ou `PARTIEL` | `concevoir` | un livrable déclaré par `--livrables` manque : FAIL, ou PARTIEL si d'autres sont exploitables (T3, lot v1) | `livrables_manquants` |
| `PARTIEL` (4) | `concevoir` | emplacement de gabarit non rempli, erreur JavaScript au chargement, ou banc de chargement en panne, rendu comme erreur de chargement et non plus comme « non vérifié » (TF-2916, T5, lot v1) | `livrables_suspects`, `emplacements_non_remplis`, `erreurs_chargement` |
| `PARTIEL` (4) | `concevoir` | une page FAIL à `render_page.py` ou à `run-oracles-design.mjs`, joués par le lanceur après le contrôle des livrables (T18, interface 11, lots v1 et v2) | `oracles_design` [{page, verdict, bloquants}] ; oracles absents : PASS, et `controle` le dit |
| `FAIL` (1) | `image` | fichier demandé absent, vide, ou sans signature PNG ; un PNG valide donne ses dimensions, lues dans l'en-tête (T3, lot v1) | `motif` |
| `PARTIEL` (4) | `transcrire` | horodatages en recul ou illisibles, couverture hors de 85 à 105 % de `--duree`, tours invalides (T11, lot v1) | `controle` ; aucun tour valide : FAIL |

Horodatages admis (T11, interface 8) : `M:SS`, `MM:SS`, `H:MM:SS`, avec une fraction `.mmm` ou `,mmm` ignorée, et une plage
`a-b` ou `a–b` dont seul le début compte. Un tour valide porte un `texte` et un `locuteur` non vides.

## `etat --verifier` (T15, lot v2)

`etat` dit ce qui est installé et connecté, d'après des fichiers. `etat --verifier` y ajoute une sonde réelle, bornée à 60 s par
agent, et rend `agents.<agent>.verifie` {ok, motif, le}. Codex connecté par une clé d'API (« Logged in using an API key » dans
`codex login status`) rend `disponible: false` avec son motif : une clé facture chaque appel. Le dernier succès se garde dans
`~/.digit-ai/agents-tiers.json` (`dernier_succes`), et `etat` sans `--verifier` le rend. Codex et `agy` se cherchent aussi dans le
PATH quand les chemins par défaut manquent ; `AGENT_TIERS_CODEX_JS` et `AGENT_TIERS_AGY_JS` les remplacent dans les recettes.

## Journal des gestes (T14, lot v2)

Chaque geste, sauf `etat` et `--a-blanc`, ajoute une ligne à `agents-tiers-journal.jsonl`, sous `FORGE_UTILISATEUR_DIR` ou
`~/.digit-ai` : {ts, geste, agent, modele, effort, duree_s, verdict, statut, extraits {total, verifies, introuvables,
non_verifiables} ou null, fichiers_ecrits (un nombre), version_skill}. Aucun chemin, aucun contenu, aucun nom.
`AGENT_TIERS_JOURNAL=0` le coupe, et une écriture qui échoue ne change pas le verdict. Le journal mesure durées et verdicts par
membre ; la part des constats que Claude retient se lit dans les tableaux d'arbitrage de `confronter.mjs`.

## trio.mjs (T13)

```
node trio.mjs relire|concevoir|image --entree <dossier> (--consigne <f>|--prompt <t> --nom <x.png>) [--json] [--livrables a,b]
     [--pseudonymes <table>] [--correspondance <table>] [--travail <dossier hors dépôt>] [--garder] [--reprendre] [--sortie <f>]
```

- Lit `etat`. Aucun agent prêt : `CLAUDE_SEUL`, code 0, rien n'est créé.
- Copie l'entrée dans `<travail>/<agent>/` pour chaque agent prêt, sans `.git`, sans `.env` ni `.env.*`, sans lien symbolique ;
  `--travail` sous un dépôt git est refusé, et sans `--travail` un dossier neuf se crée sous le dossier temporaire du poste.
- Lance les agents en parallèle par le lanceur, appelé en sous-processus. Relance une fois un `PARTIEL` de relecture sans preuve
  de lecture et un `FAIL` d'aveu ; tout autre verdict se rend tel quel.
- Garde l'état dans `<travail>/trio-etat.json`. `--reprendre` (avec `--travail`) ne relance pas une tâche finie, relance une
  tâche interrompue sur une copie neuve, et refuse la reprise d'une autre demande ou d'une tâche dont le processus vit encore.
- Ressort les fichiers écrits par chaque agent dans `<travail>/livrables/<agent>/`, garde chaque essai dans `<travail>/sorties/`,
  puis retire les copies, sauf `--garder`.
- Rend `{verdict, agents: {codex, antigravity}, croisement, annonce, consigne}`, sans aucun texte de constat : `croisement` donne
  la matrice « vu par 1 ou 2 » des tiers (`relire --json`) ou leurs livrables (`concevoir`, `image`). Verdict : PASS (0), PARTIEL
  (4) si un agent n'a pas rendu PASS, FAIL (1) si tous ont échoué, REFUS (2), avec `remede` : `--pseudonymes` quand la porte des
  noms a refusé.

## confronter.mjs (T8)

```
node confronter.mjs --claude <c.json> [--codex <x.json>] [--antigravity <g.json>] --dossier <d> [--sortie <f>] [--md <f>]
```

Lit la réponse scellée de Claude et les sorties des tiers (`<travail>/sorties/<agent>.json` ou un JSON de constats nu). Regroupe
les constats par lieu (même fichier, lignes à 3 près) ou par titre proche, un constat par source et par groupe ; étiquette les
sources A, B, C par un tirage au hasard ; rend la matrice « vu par 1, 2 ou 3 » ; passe la réponse de Claude par
`verifier-extraits` ; marque l'extrait de chaque constat (vérifié, introuvable, non vérifiable, sans extrait). `--md` écrit le
tableau d'arbitrage à remplir (constat, sources, retenu ou écarté, preuve). La correspondance des étiquettes ne sort que dans le
fichier `--sortie`, champ `revelation`. Verdict : PASS (0), PARTIEL (4) quand la réponse de Claude cite un extrait introuvable ou
que son contrôle n'a pas pu se jouer, REFUS (2) sur un usage faux. Le regroupement est une proposition : l'arbitrage le corrige.

## verifier-regles-jugees.mjs (T18)

Lit dans le code des oracles chaque règle bloquante qu'ils jugent sur une page : passe de fichier de `run-oracles-design.mjs`
(`add('bloquant', …)` de chaque oracle lancé), table `FAMILLES` de `render_page.py`, codes de `check_html.py`. Chacune doit être
citée par `regles-jugees-concevoir.md` ou écartée avec un motif d'au moins 30 caractères dans `regles-jugees-exclusions.json` :
sinon FAIL, la règle et son oracle nommés. Au 15/12/2026 : 128 règles bloquantes lues, 50 citées, 1 exclue, 4 oracles exclus avec
leur motif. Non lus : les oracles joués hors de la passe de fichier, `oracle-a11y.py`, les échéances qui durcissent une famille.

## La chaîne audio (lot a)

`transcrire-reunion.mjs` découpe, transcrit et assemble une réunion (TF-3184, détail dans `historique.md`). Usage complet :
`--audio --travail --transcript --contexte|--fichier-contexte --titre --date [--debut HH:MM] [--participants "A ; B"] [--source]
[--tranche-s 1125] [--refaire | --refaire-tranches 2,5] [--parallele 1-3] [--chevauchement-s 0-15] [--delai] [--modele] [--effort]
[--sortie]`, et `--aide`. Une option inconnue, sans valeur ou un mot isolé refuse en code 2, sans rien découper (T20).

- `--parallele <n>` (T24, défaut 1, au plus 3) : tranches en parallèle borné, ordre conservé. Le gain sur le quota réel n'est pas
  mesuré : le défaut reste 1 tant qu'un essai sur 2 tranches ne l'a pas établi.
- À la reprise, `decouper.py` réutilise les tranches intactes (empreinte par tranche dans l'index) au lieu de tout réécrire.
- `provenance.json` par tranche : empreintes de la tranche et du contexte, modèle demandé, version du contrat. Un autre modèle, un
  autre contrat ou une tranche altérée refont la tranche ; un contexte différent arrête tout, garde TF-3184 (code 1, tranches
  nommées, remède `--refaire-tranches`). Un dossier antérieur, sans provenance mais au même `contexte.txt`, se reprend sans relance.
- `--chevauchement-s <s>` (défaut 0, au plus 15, au plus la moitié d'une tranche) : l'assemblage retire les tours de la zone recouverte.
- Chaque essai écrit `essai-K.transcript.json` et une ligne d'`essais.jsonl` ; il n'est promu qu'après PASS ou PARTIEL. Une relance
  en FAIL garde l'acquis (`transcript-fail.json`, PARTIEL, `acquis_conserve`). `reunion.json` passe par `reunion.candidate.json`,
  promu après la garde (T7).
- L'assemblage ne lit que les tours valides de l'interface 8 (texte et locuteur non vides, repère `M:SS`, `MM:SS` ou `H:MM:SS`,
  fraction de 3 chiffres ignorée, plage dont seul le début compte) et ne recale jamais une tranche sur un repère illisible ou
  supérieur à 3 fois sa durée ; `tours_ecartes` et `reperes_ecartes` sont comptés, PARTIEL s'il y en a (T11).
- Les sorties ne recopient plus titre, participants ni contexte : `contexte_empreinte` (12 caractères) et numéros de tranche
  (T27). Les prénoms entendus (`controle.locuteurs`) y restent.
- `mesurer-fidelite.mjs` (T30) mesure erreurs de mots, omissions, insertions, erreurs de locuteur et écarts de repère contre une
  référence annotée ; `corpus-transcription/README.md` décrit le format. Le corpus n'est pas constitué : il demande des
  enregistrements autorisés et une annotation à l'écoute.

## Variables de réglage et de recette

| Variable | Effet |
|---|---|
| `AGENT_TIERS_ORACLES_DESIGN=0` | coupe les oracles de design que le lanceur joue après `concevoir` (recettes) |
| `AGENT_TIERS_JOURNAL=0` | coupe le journal des gestes |
| `AGENT_TIERS_CODEX_JS`, `AGENT_TIERS_AGY_JS` | remplacent le chemin de Codex et d'Antigravity (faux agents des recettes) |
| `AGENT_TIERS_BANC`, `AGENT_TIERS_PYTHON` | remplacent le navigateur de banc et l'interpréteur Python |
| `AGENT_TIERS_RENDER_PAGE`, `AGENT_TIERS_ORACLES_BORNE_S` | remplacent `render_page.py` et la borne de 120 s par page des oracles de design |
| `AGENT_TIERS_SONDE_S`, `AGENT_TIERS_MARGE_S` | bornent la sonde d'`etat --verifier` (60 s) et la marge au-delà du délai (30 s) |
| `TRIO_LANCEUR_JS` | remplace `agent-tiers.mjs` dans `trio.mjs` (recette) |
