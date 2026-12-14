---
name: delegue-a-codex-et-gemini
description: >
  Confie à Codex (GPT) et à Gemini (par Antigravity) l'un des 4 gestes que la Factory leur ouvre, sur
  l'abonnement du porteur et sans API : relire à charge un prompt ou un document de Claude, concevoir
  une variante de design, générer une image, transcrire un audio. Use when / déclencher dès qu'une
  relecture aveugle d'un autre modèle est voulue (boucle L99, contre-expertise), qu'un
  design, une maquette ou une direction artistique est demandé, qu'une demande nomme Codex, Gemini ou
  un autre modèle comme concepteur d'un livrable (« pour chaque LLM, Claude, Codex et Gemini »),
  qu'elle nomme le Trio (Claude, Gemini et Codex ensemble), qu'une image est à produire ou un audio à transcrire, et pour la
  procédure d'installation de Codex ou de Gemini. Agent absent : Claude travaille seul,
  sans erreur. Ne pas déclencher pour du code ou des commits hors d'une relecture demandée au Trio, pour
  juger un livrable par oracle (→ quality-oracles), ni pour une API d'OpenAI ou de Gemini dans un
  produit (→ integre-openai-gemini).
metadata:
  version: "1.12.0"
---

# delegue-a-codex-et-gemini — un second modèle pour relire, concevoir, dessiner et transcrire

Claude reste le pilote. Codex et Gemini exécutent un geste borné et rendent un résultat que Claude juge
avant tout usage. Décisions du porteur : D-240 (b) et sa réponse à D-231, le 23/11/2026.

## Avant tout geste : seulement les agents configurés

Consigne du porteur du 23/11/2026 : « Ne faire travailler les autres LLMs que s'ils sont configurés
sur le poste. Si aucun autre LLM n'est configuré, ne pas remonter d'erreurs, travailler uniquement
avec Claude. »

```
node {skilldir}/scripts/agent-tiers.mjs etat
```

- **`PRET`** : la liste `disponibles` nomme les agents installés et connectés. Seuls ceux-là reçoivent
  un geste ; Claude fait la part d'un agent absent.
- **`CLAUDE_SEUL`** : aucun agent n'est prêt. Claude fait tout le geste seul, avec ses propres moyens.
  Ce n'est pas une erreur : rien ne se signale comme un défaut, un risque ou un reste, ni dans la
  restitution ni dans un retour au pilot.
- **`annonce`** non nulle : la recopier une fois à l'utilisateur, telle quelle, dans la réponse du
  tour. Elle sort une seule fois par poste, la première fois qu'un agent manque, et dit que Codex et
  Gemini peuvent travailler avec Claude sur abonnement payant. Sa marque vit dans
  `~/.digit-ai/agents-tiers.json`.
- **« procédure Codex et Gemini »**, ou toute demande d'installer ou de connecter l'un d'eux : rendre
  la procédure pas à pas de [references/installer-codex-et-gemini.md](references/installer-codex-et-gemini.md).

Un geste lancé vers un agent absent rend `ABSENT` en code 0, jamais un refus : l'appelant le traite
comme `CLAUDE_SEUL` pour cet agent. Installé veut dire que le binaire est là ; connecté, que le
fichier posé par la connexion existe. Une connexion expirée ne se voit qu'au premier geste réel, qui
rend alors `FAIL` : Claude fait le geste seul et le dit en une ligne.

## Le Trio : Claude, Gemini et Codex sur une même demande

Consigne du porteur du 05/12/2026, pour la Factory et tous ses produits : « lorsque je parle du Trio,
j'évoque l'utilisation de Claude, Gemini & Codex pour travailler ensemble sur mes demandes ». Le mot
s'écrit avec une majuscule ; « un trio d'options » ou « le trio de tête » n'en sont pas. Le hook
`hook-lexique.mjs` du pilot injecte l'appel de ce skill dès que le mot paraît dans le message.

Une demande qui nomme le Trio fait travailler les 3 modèles sur la même demande, chacun de son côté,
puis Claude confronte leurs apports et juge le résultat par l'oracle du domaine.

| La demande porte sur | Part de Claude | Part de Codex et de Gemini |
|---|---|---|
| un design, une maquette, une direction | sa variante | `concevoir`, une variante chacun, 3 présentées côte à côte |
| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine | `relire` à charge ; un défaut vu par un seul se recompte à la source |
| une question, un choix, une étude | sa réponse, écrite avant de lire les autres | `relire` avec la question pour consigne : une réponse indépendante chacun, puis la synthèse des accords et des désaccords |
| une image | aucune, Claude ne génère pas d'image | `image`, une chacun |
| un enregistrement audio | le compte rendu tiré du transcript | `transcrire`, Gemini seul, une tranche d'au plus 20 min par appel |
| du code | le code et ses commits | `relire` en lecture seule du diff copié dans le dossier jetable, jamais d'écriture dans le dépôt |

Pour un document, le challenge du Trio ne s'arrête pas aux défauts relevés : la version corrigée se produit dans
le même tour, sous un nouvel indice (l'original reste intact), et l'oracle du domaine la juge avant remise
(TF-3133, consigne du porteur : « C'est bien l'objectif du challenge du Trio. »).

Le Trio compte pour 3 concepteurs dans le compte des livrables ci-dessous. Il ne lève aucune borne de ce
skill : seuls les agents prêts selon `etat` reçoivent un geste, un agent absent laisse Claude faire sa
part sans erreur, et la restitution dit en une ligne qui a fait quoi.

## Avant le premier fichier : compter les livrables

Une demande qui nomme Codex, Gemini ou « chaque LLM » comme concepteur d'un livrable charge ce skill avant
toute construction. Le fait, lot Produit-82 20261127d, RT-68 : « 3 maquettes de Dashboard, pour chaque LLM,
Claude, Codex & Gemini », pour 2 tableaux de bord, a été lue comme « un tableau de bord par modèle suivi ».
La session a livré 3 pages en 32 minutes sans charger ce skill, et le porteur a répondu : « J'attends au final
9 maquettes pour le premier Dashboard et 9 maquettes pour le deuxième dashboard. Recommence. »

Avant d'écrire le premier fichier, écris en une ligne le compte attendu : types de livrable × concepteurs ×
variantes par concepteur = total. Pour ce cas : 2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18
maquettes, soit 9 par tableau de bord. Chaque facteur se cite de la demande. Un facteur ambigu (« pour chaque
LLM » : les modèles que le produit suit, ou ceux qui conçoivent ?) se lit au plus large ou se pose à
l'utilisateur avant de construire ; il ne se resserre pas de lui-même. Le compte porte sur ce que la demande
nomme, pas sur ce qui est installé : un agent absent selon `etat` laisse Claude faire sa part, et le dit. À la
livraison, le compte se rejoue : autant de fichiers que de livrables comptés, ou l'écart est dit.

## Les 4 gestes

| Geste | Quand | Lanceur | Usage du résultat par Claude |
|---|---|---|---|
| `relire` | une boucle L99, une contre-expertise, une note ou une étude à relire | lecture seule : Codex `-s read-only`, Antigravity `--mode plan` sans droit d'écriture | recompte chaque défaut grave à la source avant de le corriger ; un relecteur tiers ne remplace pas l'oracle |
| `concevoir` | un design, une maquette ou une direction est demandé | Codex et Gemini produisent chacun une variante du même brief, chacun dans son dossier | présente 3 variantes côte à côte (la sienne et les 2 tierces), jugées par `critique-le-design` ou par la rubrique de `studio-de-direction` |
| `image` | Claude a besoin d'une image, d'une illustration ou d'un visuel | génération native (ImageGen chez Codex, Gemini chez Antigravity), PNG écrit sous le nom demandé | vérifie le fichier (format, dimensions) et le regarde avant de l'employer |
| `transcrire` | un enregistrement audio (réunion, atelier, Plaud) est à mettre en texte | Gemini seul (Antigravity) écoute le fichier du dossier et écrit `transcript.json`, des tours horodatés par locuteur | lit le `controle` (tours, couverture), relit les attributions douteuses ; jamais une clé d'API avant ce geste ; une réunion entière passe par `transcrire-reunion.mjs` (section Transcrire) |

Claude ne génère pas d'image : il la dessine par programme. Au 2e banc du 23/11/2026, la relecture
aveugle a noté l'image de Claude 5, celles de Codex et de Gemini 9.

## Lancer

```
node {skilldir}/scripts/agent-tiers.mjs relire    --agent codex|antigravity --dossier <jetable> --consigne <f.md> --json --sortie <res.json>
node {skilldir}/scripts/agent-tiers.mjs concevoir --agent codex|antigravity --dossier <jetable> --consigne <brief.md> --livrables <a,b> --sortie <res.json>
node {skilldir}/scripts/agent-tiers.mjs image     --agent codex|antigravity --dossier <jetable> --prompt "<demande>" --nom <x.png> --sortie <res.json>
node {skilldir}/scripts/agent-tiers.mjs transcrire --agent antigravity --dossier <jetable> --audio <extrait.mp3> --duree <s> --sortie <res.json>
```

1. Crée un dossier jetable par agent et par geste, hors de tout dépôt git ; le lanceur refuse un dossier
   sous `.git`. Copies-y l'entrée : le document à relire, le brief.
2. Lance les agents de la liste `disponibles` d'`etat`, et eux seuls, en parallèle, en arrière-plan (de 1 à 7 minutes chacun) ; l'entrée standard est fermée.
3. Lis la sortie JSON : `verdict` PASS, PARTIEL ou FAIL, `reponse`, `json` (avec `--json`), `fichiers_ecrits`.
4. Juge le résultat, puis ressors du dossier jetable ce qui sert, vers sa place chez le produit.

**`PARTIEL` (code 4), geste `concevoir` (et `relire --json` à JSON vide, plus bas, TF-3047).** L'agent a atteint son délai alors que ses livrables
étaient écrits, le plus souvent parce que sa propre vérification (rendu, capture) a dépassé le délai :
le 25/11/2026, Antigravity avait écrit `maquette.html` (168 796 octets) et `DIRECTION.md`, puis sa
vérification Playwright a dépassé 20 minutes, et le lanceur rendait FAIL sur 2 livrables complets. Le
verdict nomme les fichiers (`livrables`) et dit pourquoi (`motif`) : Claude les juge, il ne refait pas
le geste de 20 minutes. Passe `--livrables maquette.html,DIRECTION.md` pour que le lanceur sache ce que
le brief demande : un livrable déclaré absent ou vide laisse le verdict à FAIL et `livrables_manquants`
le nomme. Sans `--livrables`, tout fichier écrit pendant le geste tient lieu de livrable. Un agent qui
plante sans atteindre le délai reste FAIL : un fichier écrit avant un plantage peut être à moitié écrit.
La consigne de `concevoir` porte aussi une borne de vérification posée par le lanceur : livrables
d'abord, une seule passe de vérification, au plus le quart du délai, aucune commande de vérification
au-delà de 60 secondes. Non mesuré : la forme exacte du JSON qu'Antigravity rend sur `print_timeout`
(le lanceur lit le statut, la sortie d'erreur et la fin de sortie).

**Une permission refusée se dit (TF-2915).** Antigravity tourne sans interaction : un outil qu'aucune
permission n'accorde échoue, sans qu'il puisse la demander. Le geste `relire` ne lui accorde que la
lecture ; au lot Produit-79 (ledger seq 1278), le modèle a tenté une commande, et `relire --json` a rendu
FAIL en 16 s, « json illisible », avec l'erreur `a tool required the "command" permission that headless
mode cannot prompt for`. Le même geste avait réussi (537 s) quand la consigne interdisait les commandes en
tête. Le lanceur ajoute désormais cette consigne d'office pour `relire` chez Antigravity, et rend, quand
l'agent a tout de même tenté un outil refusé, le statut `permission refusée (<outil>)` avec `outil_refuse`
et un `motif` lisible. Un refus tenté puis repris, qui laisse un geste réussi, reste PASS et se note à
`refus_permission_tente`. Le remède est la consigne : jamais `--dangerously-skip-permissions`, jamais
d'autre contournement de permissions, aucun n'est construit par le lanceur.

**Chaque agent reçoit sa consigne d'outil, et un JSON vide n'est pas un PASS (TF-3047).** Antigravity
ne peut lancer aucune commande en `relire` ; Codex, lui, lit ses fichiers par des commandes de lecture
(`Get-Content`, `Select-String`). Au lot Produit-82 20261205a (RT-124), une consigne de relecture commune
interdisait les commandes, comme TF-2915 le demande pour Antigravity : Codex n'a rien lu et a rendu en 48 s
un JSON au schéma, notes nulles et preuves vides, que le lanceur a classé PASS (un geste perdu et relancé,
et 5 notes vides qui seraient entrées dans une synthèse à trois modèles). Le lanceur ajoute désormais, APRÈS
la consigne de l'appelant, un rappel d'outil propre à l'agent, qui prime : commandes de lecture seule
autorisées chez Codex, aucune commande chez Antigravity. Il rend `PARTIEL` (code 4) un JSON `--json` dont
aucune valeur n'est renseignée (nulle, à zéro, vide, à toute profondeur) : le JSON reste dans la sortie, avec
un `motif`, et Claude refait la relecture ou relance une fois. Non jugé : un JSON qui porte une note mais
aucune preuve, que le lanceur laisse passer, la relecture d'un document sans défaut en portant légitimement.

**Un JSON qui avoue une erreur est un FAIL (TF-3053, récidive de TF-3047).** Le 05/12/2026 (RP-229), une consigne
de relecture interdisait les commandes ; Codex a rendu en 32 s `{defauts: [], verdict: null, erreur: "sans exécuter de
commande"}`, classé PASS : la phrase d'erreur est une valeur, donc le JSON n'était pas « vide » au sens de TF-3047.
Relancée avec les commandes de lecture permises, la même relecture a pris 325 s et rendu 3 défauts graves et 18
majeurs. Un JSON `--json` dont la clé `erreur` (ou `error`) est renseignée et dont toutes les autres valeurs sont
vides rend désormais `FAIL` (code 1), la phrase de l'agent citée dans le `motif`. Une clé `erreur` à côté d'un défaut
ou d'une note renseignés reste `PASS` : la lecture a eu lieu.

**Un chemin sous nom d'emprunt ne se juge pas par son existence (TF-3097).** Le dossier remis à un relecteur
tiers est une copie pseudonymisée : les noms de ses fichiers changent. Au lot Produit-82 20261206f (RT-155), Codex
a plafonné sa note à 40 sur un « fichier absent » qui n'existait que sous son nom d'emprunt (note sans plafond :
74). Le lanceur ajoute désormais à la consigne de `relire`, avant le rappel d'outil, que ce chemin ne se juge pas
par son existence, qu'un fichier introuvable ne plafonne jamais la note et se range parmi les prémisses non
vérifiables. `--correspondance <table>` va plus loin : la table « nom d'emprunt => chemin lisible » (une entrée par
ligne, ou un objet JSON) est déposée dans le dossier sous `CORRESPONDANCE-CHEMINS.txt` (nom réservé) et la consigne
la nomme ; la sortie porte `correspondance` {entrees, alias_absents}. La table passe par la porte des noms avec le
reste du dossier : un chemin lisible qui porte un nom réel refuse l'envoi. Le nom d'emprunt de la table se
choisit comme le dossier : jamais le nom réel, qui ne part chez aucun tiers.

**Chaque extrait cité se compare au fichier (TF-3098).** Au lot Produit-82 20261206g (RT-156), `relire --json` a
rendu PASS alors que Gemini citait, pour `vues.py:3902`, un extrait absent du fichier, recomposé ; le recompte de
Claude ne porte que sur les graves et les constats d'un seul modèle. Avec `--json`, le lanceur compare chaque
champ extrait (`extrait`, `citation`, `quote`…, à toute profondeur) au fichier du dossier jetable, à la ligne
citée à 2 lignes près, espaces repliés, et rend `controle_extraits` {verifies, introuvables, non_verifiables}.
Un extrait introuvable ajoute un `avertissement` ; le verdict reste PASS, car une citation fausse sur 70 constats
n'annule pas la relecture, et Claude ne retient aucun constat posé sur elle, même vu par deux modèles. Un extrait
sans fichier et ligne à côté de lui, ou dont le fichier est absent du dossier, est `non_verifiable` : rien n'est
conclu. Non jugé : le sens de la citation.

**Aucun nom réel ne part chez un tiers (TF-2989).** Avant tout lancement, `relire`, `concevoir` et `image`
passent le dossier jetable (contenus et noms de fichiers) et la consigne à la porte des noms du skill
`quality-oracles` (`oracle-nom-client-publie.mjs`, tables du poste : `FORGE_NOMS_INTERDITS`,
`FORGE_PRODUITS_PSEUDO` ou canal confidentiel du parc). Un nom trouvé refuse l'envoi, code 2, verdict `REFUS` :
le message dit le nombre d'occurrences et l'emplacement (fichier et ligne, la consigne, ou « un chemin » dont
le nom n'est pas affiché), jamais le nom. Le remède est de remplacer le nom par son pseudonyme de rôle dans le
dossier jetable puis de relancer. Au lot Produit-82 20261201c (RT-93), un nom de client réel était à un geste
d'être envoyé à un tiers, neutralisé à la main. Toute sortie porte `controle_noms` : `PASS` (avec le nombre de
fichiers contrôlés et l'état de la table des produits), ou `NON_VERIFIE` quand la table des noms est absente du
poste, ce qui laisse l'envoi partir et le dit. Non jugé : un nom que la table ne connaît pas, les fichiers
binaires, les fichiers de plus de 5 Mo (comptés à `non_copies_taille`). Sur un poste sans table, la garde ne
voit rien : elle n'est pas un substitut à la relecture du dossier avant l'envoi.

**Un livrable de `concevoir` s'ouvre avant le PASS (TF-2916).** Au lot Produit-82 (ledger seq 438), 3
maquettes portaient encore `/*__CHARTE_CSS__*/`, `/*__MOTEUR_JS__*/` et `/*__THEME_JS__*/`, les
emplacements d'un gabarit que l'agent devait remplir ; le lanceur a rendu PASS parce que les fichiers
existaient et n'étaient pas vides, et la page plantait au chargement. Avant PASS, le lanceur cherche dans
les livrables (`.html`, `.css`, `.js`, `.svg`) les emplacements non remplis : `/*__X__*/`, `<!--__X__-->`,
`{{X}}`, `%%X%%` et `__X__` en majuscules (`__proto__` ou `{{x:1}}` n'en sont pas). Quand un navigateur
de banc existe (`scripts/charger-page.py`, Playwright et Chromium), il charge chaque page HTML et relève
les exceptions et les `console.error`. Un emplacement vide ou une erreur JavaScript rend `PARTIEL` (code
4) avec `livrables_suspects`, `emplacements_non_remplis`, `erreurs_chargement` et un `motif` : Claude
juge ces livrables un par un avant tout usage. Un PASS porte `controle` ; sans navigateur de banc, il dit
`non vérifié : navigateur de banc indisponible (…)` au lieu d'affirmer un chargement sans erreur. Non
jugé : le rendu visuel (→ `render_page.py`), et un livrable déclaré par `--livrables` mais absent, que le
lanceur ne refuse toujours qu'en cas d'échec de l'agent.

Modèles par défaut : `gpt-6.2-sol` et `gemini-4-neon-high`, effort `high` ; `--modele` et `--effort`
les changent. Délai : `--delai`, 600 s pour `concevoir`, 900 s pour `transcrire`, 400 s sinon.

Durées mesurées le 23/11/2026 et le 05/12/2026, 1 essai par case :

| Geste | Codex | Gemini |
|---|---|---|
| `relire` une note de 100 lignes | 175 s | 261 s |
| `concevoir` une page d'accueil | plus de 430 s, fichier complet écrit | 326 s |
| `image` en aquarelle | 90 s, 1536 × 1024 | 162 s, 1376 × 768 |
| `transcrire` un MP3 de 18 min 45 s (05/12/2026, 2 essais) | refusé, écoute non mesurée | 503 s puis 271 s ; 88,4 % et 88,1 % des mots de l'API retrouvés |

Sur la note 20261123c, les 2 relecteurs tiers ont trouvé, chacun de son côté, les 3 mêmes défauts
graves, qui ont résisté au recompte. Gemini a ajouté un biais qu'aucun relecteur Claude ne pouvait
voir : un juge Claude notait seul Claude face aux 2 autres modèles.

## Transcrire : l'abonnement avant toute clé d'API

Le 05/12/2026, faute de ce geste, une session du produit digit-ai-marketing a transcrit 9 h 36 d'audio Plaud par
l'API Gemini sur une clé, pour environ 2 $, sans accord. Le porteur : « Pourquoi tu utilises les APIs alors que
j'ai mes comptes Google & Codex connectés ? » (RP-231). Mesuré ensuite (RP-232) : Antigravity, sur l'abonnement,
transcrit un MP3 de 18 min 45 s en 503 s, et 88,4 % des mots du transcript de l'API se retrouvent dans le sien.

**Une réunion entière passe par la chaîne du skill (TF-3184).** Chez un produit, 3 dossiers datés portaient chacun une
copie des scripts de découpe et d'assemblage, et un lanceur shell recopié. Le 10/12/2026, 9 tranches sur 23 sont parties
avec le contexte d'un autre client, resté écrit en dur dans ce lanceur. La chaîne vit désormais ici, et rien ne se
recopie chez le produit :

```
node {skilldir}/scripts/transcrire-reunion.mjs --audio <enregistrement.mp3> --travail <dossier hors dépôt> --transcript <cr.md> --contexte "<qui parle, pour quel client, de quoi>" --titre "<titre>" --date AAAA-MM-JJ [--debut HH:MM] [--participants "A ; B"] [--sortie <res.json>]
```

1. `decouper.py` lit les trames MPEG une à une, saute les étiquettes ID3 et coupe l'audio en tranches égales d'au plus
   `--tranche-s` secondes (1 125 par défaut, 1 200 au plus), chacune sur un en-tête de trame, une par dossier jetable.
   Un MP3 Plaud fait 4 000 octets par seconde : 4,5 Mo pour 18 min 45 s.
2. Chaque tranche part au geste `transcrire` du lanceur, appelé et jamais recopié, avec `--duree` et le contexte. Le
   lanceur rend PASS, PARTIEL (code 4 : horodatages en recul, dernier horodatage sous 85 % ou au-delà de 105 % de la
   durée, ou délai atteint) ou FAIL (aucun fichier, JSON illisible, aucun tour, ou l'agent dit ne pas entendre l'audio,
   motif cité).
3. `assembler.py` décale chaque horodatage du début de sa tranche et recale linéairement une tranche dont le dernier
   repère dépasse sa durée. Il écrit le transcript Markdown, la réunion identifiée en tête : date, titre, participants
   déclarés et contexte. Les étiquettes « Locuteur N » ne valent que dans leur tranche.

Le contexte de la réunion est obligatoire, par `--contexte` ou `--fichier-contexte` : sans lui, la chaîne refuse l'usage
(code 2) et ne découpe rien. Il est écrit dans le dossier de chaque tranche (`contexte.txt`) au moment où elle part, et il
passe la porte des noms avec ce dossier : un nom de la table refuse l'envoi (code 2) et s'écrit sous son pseudonyme de
rôle. L'assemblage vérifie que toutes les tranches transcrites portent ce même contexte. Des contextes divergents arrêtent
tout, à l'assemblage comme à la reprise d'un dossier de travail : refus en code 1, chaque tranche nommée avec sa cause
(contexte absent ou différent), rien d'écrit. Le message donne le remède, que la recette rejoue : `--refaire-tranches 2,3`
retranscrit ces tranches sous le contexte de l'appel.

À la reprise d'un dossier de travail, une tranche déjà transcrite (PASS ou PARTIEL) n'est pas refaite, sauf `--refaire`.
La chaîne rend PASS (code 0), PARTIEL (code 4 : une tranche au moins PARTIEL ou non transcrite), FAIL (code 1), REFUS
(code 2) ou Python absent (code 3). Sans Antigravity configuré, elle rend ABSENT en code 0 : rien n'est transcrit, et
Claude le dit sans le traiter en erreur. La recette simule le geste par `AGENT_TIERS_AGY_JS`, un faux Antigravity sur un
poste factice. Non jugé : la fidélité du texte au son, et un contexte faux donné à toute la réunion, que seul l'en-tête
du transcript montre au lecteur.

Le texte est fiable, les horodatages le sont moins. À la recette réelle du 05/12/2026, le même extrait rejoué par le
geste a rendu en 271 s un texte aussi fidèle (88,1 % des mots de l'API), mais un dernier horodatage à 21:57 pour
18:45 d'audio : le lanceur rend ce cas PARTIEL. Un compte rendu qui cite un repère audio le recale sur l'audio, ou
s'en tient au rang de la tranche.

Le lanceur refuse `transcrire` chez Codex (code 2) : son écoute n'est pas mesurée. La consigne interdit tout
service en ligne, toute clé et tout programme de transcription installé. Une clé d'API ne sert qu'après un FAIL
mesuré de ce geste et l'accord du porteur sur la dépense. Non mesuré : le quota consommé, plusieurs tranches en
parallèle, un audio de plus de 20 minutes en un appel.

## Relire : la consigne

La consigne d'un relecteur tiers est celle d'un relecteur aveugle de Claude : elle nomme le lecteur
du document, les classes de défaut (grave, majeur, mineur), exige une citation exacte par défaut, et
demande un JSON seul. Le relecteur tiers ne voit ni l'analyse, ni les passes précédentes, ni l'auteur.

- **Boucle L99** (`prompt-analyzer-l99`, `references/boucle.md`) : l'un des 2 relecteurs d'une passe
  peut être Codex ou Gemini ; le journal porte `relecteur.type` : `codex` ou `antigravity`.
- **Document généré** (note, étude, synthèse) : un relecteur tiers s'ajoute au relecteur Claude, et
  les 2 regards se croisent ; un défaut vu par un seul se recompte avant d'être retenu.

## Concevoir : 3 designs à challenger

Le brief est le même pour les 3 : lecteur, objectif, contraintes, format de sortie. Chaque agent
nomme sa direction en une phrase. Claude produit la sienne, puis présente les 3 rendus (captures à
375 et 1280 px) avec une rubrique figée avant de voir les variantes. Le choix revient à l'humain
quand le skill appelant le prévoit (`studio-de-direction`, `systeme-de-marque`), sinon à la rubrique.

**Les règles jugées voyagent avec la consigne (TF-2908, 27/11/2026).** Le lanceur ajoute à la consigne de
`concevoir`, et à elle seule, l'extrait de [references/regles-jugees-concevoir.md](references/regles-jugees-concevoir.md) :
jetons en `:root` et thème sombre complet, échelle de 4 px, contraste AA, `data-overlap-ok` pour une
superposition voulue, l'anneau de focus (`--focus-anneau` et `--focus-decalage`, T8), la bascule de thème
`.theme-toggle` persistée en `localStorage` (B-T1, B-T3), `color-scheme` déclaré par thème (SC4), et les commandes
à rejouer (`render_page.py`, `run-oracles-design.mjs`). Le fait, lot
Produit-82 20261127e, RT-69 : sur 12 maquettes de Codex et de Gemini, `render_page.py` comptait de 11 à 911
constats bloquants par page, contre 0 à 3 chez Claude, parce que leur consigne ne transmettait pas ces règles ;
la comparaison mesurait en partie la connaissance des oracles. Récidive (TF-3186, 14/12/2026) : sur 6 slides de
Codex et de Gemini, `oracle-tokens` T8 et `oracle-bascule` B-T3 échouaient 6 fois sur 6, B-T1 et `oracle-surcouche`
SC4 3 fois sur 3 chez Gemini, parce que l'extrait ne portait ni l'anneau de focus, ni la bascule, ni `color-scheme` ;
le self-test refuse désormais un extrait qui ne cite pas ces quatre règles avec leur jeton. Le texte se corrige dans le fichier de référence,
jamais dans le lanceur ; un fichier absent est un refus (code 2). Non mesuré : si le bac à sable de chaque agent
laisse tourner `render_page.py` (Playwright) et `run-oracles-design.mjs` ; la consigne dit alors d'appliquer les
règles sans elles, et Claude rejoue les deux commandes sur chaque livrable reçu avant de le présenter.

## Hors du champ de ce skill

- Pas de code ni de commit dans un dépôt : le bac à sable de Codex interdit `.git` ; pour ce travail,
  la file de tickets d'un produit le route à part.
- Pas de restitution, de décision ni de publication : les hooks de la Factory ne tournent que dans
  Claude Code, et un agent tiers n'en a aucun.
- Pas de quota garanti : Codex sur l'offre Plus a pris 9 % de sa fenêtre de 5 heures pour 10 appels
  (relu le 23/11/2026) ; le quota de Gemini n'est pas lisible en ligne de commande.

## Sécurité, mesurée le 23/11/2026

- Codex, `workspace-write` : écrit dans son dossier, jamais dans `.git` ; `%TEMP%` retiré de ses droits.
- Antigravity, `--sandbox` : l'écriture hors du dossier est refusée par l'outil comme par le terminal,
  sauf sous `%TEMP%` ; le réseau des commandes est coupé (essai A-6, 3 appels, témoin intact).
- Le lanceur ne construit jamais `--dangerously-*`, `danger-full-access` ni de contournement :
  sa recette le vérifie (`node {skilldir}/scripts/self-test.mjs`, 89 cas au 14/12/2026, dont 6 sur le geste `transcrire` et 9 sur la chaîne `transcrire-reunion.mjs` (TF-3184), 6 sur des postes sans agent, avec un seul ou avec les deux, 7 sur un faux Codex qui dépasse son délai, plante ou rend à temps, 6 sur l'extrait des règles jugées joint à `concevoir`, 1 sur la description et le compte des livrables, 6 sur la consigne d'outil de chaque agent et le JSON vide, 7 sur la garde des noms, avec des tables à noms inventés, 6 sur la consigne des noms d'emprunt et la table de correspondance, et 4 sur la vérification des extraits cités).
