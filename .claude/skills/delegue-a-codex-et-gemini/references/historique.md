---
lecteur: le mainteneur du skill delegue-a-codex-et-gemini qui veut savoir d'où vient une règle du SKILL.md
---

# Historique des règles du skill delegue-a-codex-et-gemini

Le 15/12/2026 (T26 de la revue « Challenge du Trio par le Trio »), `SKILL.md` pesait 28 Ko et 331 lignes, dont 7 paragraphes de
récits d'incidents chargés à chaque appel. Ces récits vivent désormais ici, recopiés tels qu'ils étaient dans la version 1.12.0 ;
`SKILL.md` n'en garde que la table « verdict, cause, geste de Claude ». Une règle du SKILL.md se retrouve ici par son numéro (TF-…, RP-…).
Les phrases qui décrivent un comportement du lanceur sont celles de la version 1.12.0 : la version 1.13.0 en a changé plusieurs
(T1 à T7, T9, T11, T22, T23), et la règle en vigueur est celle de `SKILL.md` et de `references/lanceur.md`.

## Configuré ou rien (consigne du porteur du 23/11/2026)

Claude reste le pilote. Codex et Gemini exécutent un geste borné et rendent un résultat que Claude juge
avant tout usage. Décisions du porteur : D-240 (b) et sa réponse à D-231, le 23/11/2026.

Un geste lancé vers un agent absent rend `ABSENT` en code 0, jamais un refus : l'appelant le traite
comme `CLAUDE_SEUL` pour cet agent. Installé veut dire que le binaire est là ; connecté, que le
fichier posé par la connexion existe. Une connexion expirée ne se voit qu'au premier geste réel, qui
rend alors `FAIL` : Claude fait le geste seul et le dit en une ligne.

## Le Trio (consigne du porteur du 05/12/2026) et la version corrigée (TF-3133)

Consigne du porteur du 05/12/2026, pour la Factory et tous ses produits : « lorsque je parle du Trio,
j'évoque l'utilisation de Claude, Gemini & Codex pour travailler ensemble sur mes demandes ». Le mot
s'écrit avec une majuscule ; « un trio d'options » ou « le trio de tête » n'en sont pas. Le hook
`hook-lexique.mjs` du pilot injecte l'appel de ce skill dès que le mot paraît dans le message.

Pour un document, le challenge du Trio ne s'arrête pas aux défauts relevés : la version corrigée se produit dans
le même tour, sous un nouvel indice (l'original reste intact), et l'oracle du domaine la juge avant remise
(TF-3133, consigne du porteur : « C'est bien l'objectif du challenge du Trio. »).

## Compter les livrables (TF-2907, lot Produit-82 20261127d, RT-68)

Une demande qui nomme Codex, Gemini ou « chaque LLM » comme concepteur d'un livrable charge ce skill avant
toute construction. Le fait, lot Produit-82 20261127d, RT-68 : « 3 maquettes de Dashboard, pour chaque LLM,
Claude, Codex & Gemini », pour 2 tableaux de bord, a été lue comme « un tableau de bord par modèle suivi ».
La session a livré 3 pages en 32 minutes sans charger ce skill, et le porteur a répondu : « J'attends au final
9 maquettes pour le premier Dashboard et 9 maquettes pour le deuxième dashboard. Recommence. »

## Image : le 2e banc du 23/11/2026

Claude ne génère pas d'image : il la dessine par programme. Au 2e banc du 23/11/2026, la relecture
aveugle a noté l'image de Claude 5, celles de Codex et de Gemini 9.

## PARTIEL de concevoir (TF-2856, RT-50 du lot Produit-82 20261125b)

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

## Une permission refusée se dit (TF-2915, lot Produit-79, ledger seq 1278)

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

## Consigne d'outil et JSON vide (TF-3047, RT-124 du lot Produit-82 20261205a)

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

## Un JSON qui avoue une erreur (TF-3053, RP-229, récidive de TF-3047)

**Un JSON qui avoue une erreur est un FAIL (TF-3053, récidive de TF-3047).** Le 05/12/2026 (RP-229), une consigne
de relecture interdisait les commandes ; Codex a rendu en 32 s `{defauts: [], verdict: null, erreur: "sans exécuter de
commande"}`, classé PASS : la phrase d'erreur est une valeur, donc le JSON n'était pas « vide » au sens de TF-3047.
Relancée avec les commandes de lecture permises, la même relecture a pris 325 s et rendu 3 défauts graves et 18
majeurs. Un JSON `--json` dont la clé `erreur` (ou `error`) est renseignée et dont toutes les autres valeurs sont
vides rend désormais `FAIL` (code 1), la phrase de l'agent citée dans le `motif`. Une clé `erreur` à côté d'un défaut
ou d'une note renseignés reste `PASS` : la lecture a eu lieu.

Le 15/12/2026, les 3 membres du Trio ont trouvé la troisième variante de ce défaut (T1) : un seul champ de forme
renseigné (`relecteur`, `avis_global`) suffisait à passer. La version 1.13.0 exige une preuve de lecture.

## Chemins sous nom d'emprunt (TF-3097, RT-155 du lot Produit-82 20261206f)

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

## Extraits cités (TF-3098, RT-156 du lot Produit-82 20261206g)

**Chaque extrait cité se compare au fichier (TF-3098).** Au lot Produit-82 20261206g (RT-156), `relire --json` a
rendu PASS alors que Gemini citait, pour `vues.py:3902`, un extrait absent du fichier, recomposé ; le recompte de
Claude ne porte que sur les graves et les constats d'un seul modèle. Avec `--json`, le lanceur compare chaque
champ extrait (`extrait`, `citation`, `quote`…, à toute profondeur) au fichier du dossier jetable, à la ligne
citée à 2 lignes près, espaces repliés, et rend `controle_extraits` {verifies, introuvables, non_verifiables}.
Un extrait introuvable ajoute un `avertissement` ; le verdict reste PASS, car une citation fausse sur 70 constats
n'annule pas la relecture, et Claude ne retient aucun constat posé sur elle, même vu par deux modèles. Un extrait
sans fichier et ligne à côté de lui, ou dont le fichier est absent du dossier, est `non_verifiable` : rien n'est
conclu. Non jugé : le sens de la citation.

Le 15/12/2026 (T4), un passage de 4 caractères entre « » suffisait à valider un extrait inventé, et aucun extrait
retrouvé ne changeait le verdict. La version 1.13.0 juge l'extrait entier et rend PARTIEL au-delà de ses seuils.

## Aucun nom réel ne part chez un tiers (TF-2989, RT-93 du lot Produit-82 20261201c)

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

Le remède manuel de cette version a cédé la place, le 15/12/2026 (T12), à `--pseudonymes` (TF-3135), que
`SKILL.md` ne nommait nulle part.

## Un livrable de concevoir s'ouvre avant le PASS (TF-2916, ledger seq 438 du lot Produit-82)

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

## Modèles et durées mesurées (23/11/2026 et 05/12/2026)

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
voir : un juge Claude notait seul Claude face aux 2 autres modèles. Ce biais fonde l'arbitrage à l'aveugle (T8, 15/12/2026).

## Transcrire : l'abonnement avant toute clé d'API (RP-231, RP-232)

Le 05/12/2026, faute de ce geste, une session du produit digit-ai-marketing a transcrit 9 h 36 d'audio Plaud par
l'API Gemini sur une clé, pour environ 2 $, sans accord. Le porteur : « Pourquoi tu utilises les APIs alors que
j'ai mes comptes Google & Codex connectés ? » (RP-231). Mesuré ensuite (RP-232) : Antigravity, sur l'abonnement,
transcrit un MP3 de 18 min 45 s en 503 s, et 88,4 % des mots du transcript de l'API se retrouvent dans le sien.

**Une réunion entière passe par la chaîne du skill (TF-3184).** Chez un produit, 3 dossiers datés portaient chacun une
copie des scripts de découpe et d'assemblage, et un lanceur shell recopié. Le 10/12/2026, 9 tranches sur 23 sont parties
avec le contexte d'un autre client, resté écrit en dur dans ce lanceur. La chaîne vit désormais dans le skill, et rien ne se
recopie chez le produit.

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

## Les règles jugées voyagent avec la consigne (TF-2908, RT-69 ; TF-3186)

**Les règles jugées voyagent avec la consigne (TF-2908, 27/11/2026).** Le lanceur ajoute à la consigne de
`concevoir`, et à elle seule, l'extrait de `references/regles-jugees-concevoir.md` :
jetons en `:root` et thème sombre complet, échelle de 4 px, contraste AA, `data-overlap-ok` pour une
superposition voulue, l'anneau de focus (`--focus-anneau` et `--focus-decalage`, T8), la bascule de thème
`.theme-toggle` persistée en `localStorage` (B-T1, B-T3), `color-scheme` déclaré par thème (SC4), et les commandes
à rejouer (`render_page.py`, `run-oracles-design.mjs`). Le fait, lot
Produit-82 20261127e, RT-69 : sur 12 maquettes de Codex et de Gemini, `render_page.py` comptait de 11 à 911
constats bloquants par page, contre 0 à 3 chez Claude, parce que leur consigne ne transmettait pas ces règles ;
la comparaison mesurait en partie la connaissance des oracles. Récidive (TF-3186, 14/12/2026) : sur 6 slides de
Codex et de Gemini, `oracle-tokens` T8 et `oracle-bascule` B-T3 échouaient 6 fois sur 6, B-T1 et `oracle-surcouche`
SC4 3 fois sur 3 chez Gemini, parce que l'extrait ne portait ni l'anneau de focus, ni la bascule, ni `color-scheme` ;
le self-test refuse désormais un extrait qui ne cite pas ces 4 règles avec leur jeton. Le texte se corrige dans le fichier de référence,
jamais dans le lanceur ; un fichier absent est un refus (code 2). Non mesuré : si le bac à sable de chaque agent
laisse tourner `render_page.py` (Playwright) et `run-oracles-design.mjs` ; la consigne dit alors d'appliquer les
règles sans elles, et Claude rejoue les deux commandes sur chaque livrable reçu avant de le présenter.

Le 15/12/2026 (T18), le premier jeu de `verifier-regles-jugees.mjs` a compté 128 règles bloquantes dans les oracles qui
jugent une page, dont 9 citées par cet extrait. L'extrait cite désormais chaque règle bloquante applicable, et les
commandes ne sont plus demandées aux agents : le pilote les joue à leur retour.

## Hors du champ et sécurité, mesurés le 23/11/2026

- Pas de quota garanti : Codex sur l'offre Plus a pris 9 % de sa fenêtre de 5 heures pour 10 appels
  (relu le 23/11/2026) ; le quota de Gemini n'est pas lisible en ligne de commande.
- Codex, `workspace-write` : écrit dans son dossier, jamais dans `.git` ; `%TEMP%` retiré de ses droits.
- Antigravity, `--sandbox` : l'écriture hors du dossier est refusée par l'outil comme par le terminal,
  sauf sous `%TEMP%` ; le réseau des commandes est coupé (essai A-6, 3 appels, témoin intact).
  L'en-tête du lanceur disait l'inverse pour le même essai (« ne confine pas l'écriture ») : T16 aligne les 2 textes sur
  la mesure du banc de la version 1.13.0.
- Le lanceur ne construit jamais `--dangerously-*`, `danger-full-access` ni de contournement :
  sa recette le vérifie (`node {skilldir}/scripts/self-test.mjs`, 89 cas au 14/12/2026, dont 6 sur le geste `transcrire` et 9 sur la chaîne `transcrire-reunion.mjs` (TF-3184), 6 sur des postes sans agent, avec un seul ou avec les deux, 7 sur un faux Codex qui dépasse son délai, plante ou rend à temps, 6 sur l'extrait des règles jugées joint à `concevoir`, 1 sur la description et le compte des livrables, 6 sur la consigne d'outil de chaque agent et le JSON vide, 7 sur la garde des noms, avec des tables à noms inventés, 6 sur la consigne des noms d'emprunt et la table de correspondance, et 4 sur la vérification des extraits cités).

## Version 1.14.0 : le Trio challengé une seconde fois (revue 20261215b du pilot, 15/12/2026)

Le second challenge, joué sur la 1.13.1, a d'abord vécu ses défauts. Gemini a été coupé à 404 s par le délai fixe de 400 s sur
une entrée de 816 Ko, réponse vide et motif nul ; sa relance à 900 s, hors de `trio.mjs` qui refusait `--delai`, a abouti en
462 s. Codex avait fini en 373 s. Le tableau de `confronter.mjs` a laissé reconnaître les étiquettes dès son ouverture, par les
comptes de constats que `trio.mjs` donnait par agent nommé. Une sonde sur le vrai lanceur a montré que `trio.mjs image`
rendait PASS et effaçait l'image récupérée de Gemini, absente de `fichiers_ecrits` (relevé avant la récupération) ; le journal
portait 4 images de Gemini en PASS à 0 fichier écrit.

Les 34 propositions V1 à V34 ont été traitées par la campagne trio-1.14 : 5 lots parallèles, chacun maître de ses fichiers
(l1a verdicts du lanceur, l1b lancement et journal, l2a commande du Trio et recette d'intégration, l2b confrontation, l3 chaîne
audio), 9 interfaces fixées avant le lancement, et V22 au pilot (hook de lexique). Chaque proposition a eu son cas rouge,
constaté sur `dc606f3`, puis son cas vert. La cause commune des graves (V1, V4, V5, V7) était une couture entre lots que
chaque recette, jouée contre un faux lanceur, ne traversait pas : `recette-integration.mjs` (V11) la traverse désormais. À la
fusion, elle a trouvé un dernier écart, le PARTIEL d'un JSON vide sans `preuve_lecture`, corrigé avant la publication.

## Version 1.15.0 : la transcription mesurée à l'effort medium (banc du 16/12/2026)

La revue 20261215a avait laissé `transcrire` à `high` faute de mesure, et la mesure attendait un enregistrement autorisé et sa
référence annotée à l'écoute. Le banc du 16/12/2026 s'en est passé : une réunion fictive, écrite pour l'occasion, a été lue
réplique par réplique par 3 voix françaises hors ligne de Windows, si bien que le texte exact et chaque repère étaient connus
sans écoute. 5 paires high et medium, jouées en même temps sur l'abonnement, ont donné le même taux d'erreur de mots hors
nombres dans 4 paires, 0,32 point de plus à medium dans la cinquième, les mêmes tours, locuteurs et repères, et 29 % de temps en
moins (418 s contre 586 s). La version 1.15.0 a passé `transcrire` à `medium` ; le porteur a choisi le retour à `high`
(D-301 (b), version 1.15.1) jusqu'à une mesure sur une réunion réelle, parce que le banc n'a entendu que des voix de synthèse.
Le détail est dans `references/corpus-transcription/README.md`.

Le banc a montré 2 défauts de mesure, corrigés avec leur cas rouge :

- le taux brut comptait « 17 mai » contre « `dix-sept mai` » comme 3 erreurs, et les nombres y pesaient 8 points sur 9 :
  `mesurer-fidelite.mjs` rend aussi `mots_hors_nombres` ;
- le contrôle du transcript lisait la couverture au DÉBUT du dernier tour : une tranche finie par un monologue de 225 mots,
  commencé à 3:05 sur 4:28, était dite tronquée à 69 %. Il la lit à la fin estimée du dernier tour (`fin_estimee`, 3 mots
  par seconde) ; une fin silencieuse reste PARTIEL, car sans le son rien ne la distingue d'une coupure.

## Version 1.16.0 : l'annexe `projet/` de relire (étude 20261216b du pilot, TF-3253, D-295 (b))

L'étude 20261216b du pilot a demandé si Codex et Gemini devaient voir le projet complet. Instruite par le Trio, elle a retenu
l'accès contextuel (O2). Avec le dépôt de forge-agents à portée, les 2 tiers ont ouvert 13 et 26 fichiers sur 1 750. Ils ont
établi 5 faits que le dossier choisi ne laissait pas voir, dont celui-ci : le Trio n'appelait pas l'oracle des secrets. Le porteur
a décidé, le 16/12/2026 (D-295 (b)), qu'un produit client privé reçoit l'annexe comme le pilot et les forges, sous la porte des
noms et l'oracle des secrets.

TF-3253 a porté cette décision dans le skill :

- `relire --annexe <dépôt> [--commit <sha>] [--exclure <motif>]…` ajoute au dossier jetable l'annexe `projet/`. Ce sont les
  fichiers suivis du commit figé, lus par `git show <commit>:<chemin>` avec la fonction `lireAuCommit` du skill `intentions`,
  importée et jamais recopiée. Les exclusions sont comptées et les fichiers d'instructions d'agent renommés. Un index sert à
  Gemini, et la consigne dit l'annexe consultable, pas à relire.
- `trio.mjs` résout le commit une fois et le garde pour la reprise. Il refuse un dépôt d'annexe qui contient le dossier de travail
  ou la réponse de Claude, l'aveugle de l'auteur de l'étude ; `--reponse-claude` est donc exigé avec `--annexe`.
- L'oracle des secrets juge désormais tout envoi de `relire`, `concevoir` et `image`, avec ou sans annexe : un verdict autre
  que PASS refuse l'envoi. Avec une annexe, une porte des noms sans table refuse aussi, au lieu de laisser partir.

Mesuré le 16/12/2026 sur l'annexe de forge-agents au commit `464d01d`, à blanc et sous la charge d'une recette parallèle :

| Mesure | Annexe complète | 5 chemins écartés par `--exclure` |
|---|---|---|
| Fichiers et taille | 1 623 fichiers, 19 327 Ko (124 binaires exclus) | 1 284 fichiers, 15 069 Ko |
| Extraction par lots de `git show` | 5,2 s (73 s estimées à un appel par fichier) | non mesurée à part |
| Oracle des secrets seul | 3,8 s (3 808 ms) | 2,6 s (2 557 ms) |
| Copie pour l'oracle | 2,5 s | 2,1 s |
| Lancement à blanc entier | 44 s, dont la porte des noms vers 30 s, par différence | 40 s |
| Verdict | REFUS : 9 constats de l'oracle des secrets dans 5 fichiers | PASS |

Les 5 fichiers refusés sont la fixture rouge de l'oracle des secrets, l'oracle lui-même, son registre et 2 scripts qui citent des
formes de clé. Une annexe de forge ou du pilot a donc besoin de `--exclure` pour ses fixtures de secrets, et le refus le dit.
Chaque règle a son cas rouge, constaté sur `464d01d`, puis son cas vert : 10 dans `recette-lancement.mjs`, 2 dans
`recette-trio.mjs` et 1 dans `recette-integration.mjs`, qui traverse le vrai `trio.mjs` et le vrai lanceur avec un agent simulé
qui cite `projet/<chemin>`.

## Version 1.17.0 : l'acceptation par appel d'un constat de l'oracle des secrets (TF-3256, note 20261216c du pilot)

Le premier contrôle de l'annexe (note 20261216c) a trouvé un défaut de la 1.16.0 : le Trio ne pouvait plus relire un code qui
manipule des secrets. Le 16/12/2026, la relecture du commit `90c64d7` de forge-agents, le masque des secrets d'`oeil-critique`, a été
refusée avant l'envoi. L'oracle des secrets a rendu 6 constats bloquants sur l'entrée, tous faux.

- 2 « clé privée » : une expression régulière qui cite l'en-tête PEM, et une fixture de self-test dont le corps fait 6 caractères.
- 4 `generic-api-key` de gitleaks : les valeurs factices du self-test d'`extraire.mjs` et leur reflet dans le diff.

Une annexe de forge-agents entière demandait en plus 4 `--exclure` pour les fixtures de quality-oracles et de make-it-better.

TF-3256 lève ces refus sans ouvrir de porte aux vrais secrets, en trois gestes :

- **L'oracle (quality-oracles 2.59.0).** Un en-tête de clé privée sans corps de 64 caractères base64 est un avertissement. Une
  `generic-api-key` de gitleaks dans un fichier de test aussi. Chaque constat du scanner intégré porte sa `ligne`, et ceux qu'on peut
  accepter portent leur `regle`. Les formats de jeton reconnus restent bloquants partout, fixtures comprises.
- **Le lanceur (1.17.0).** `--secrets-acceptes <f.json>`, que `trio.mjs` relaie aux 2 agents : un tableau d'entrées `{fichier, ligne,
  regle, motif}`. Un constat bloquant passe seulement si une entrée le nomme exactement. Seules `generic-api-key` (gitleaks) et
  `affectation-en-clair` (scanner intégré) sont acceptables. Le motif dit en 20 caractères au moins pourquoi la valeur est factice.
  La sortie le recopie avec le fichier, la ligne et la règle, jamais la valeur. Une entrée qui ne correspond à rien ne bloque pas :
  elle est rendue dans `acceptes_inutiles`, pour qu'une acceptation périmée se voie.
- **Le journal.** Il ajoute le seul nombre `secrets_acceptes`, sur la ligne d'un geste lancé avec l'option.

La note 20261216c laissait 2 voies à instruire : une liste de chemins acceptés par appel, ou une forme factice reconnue par l'oracle.
La consigne du lot a retenu la première. Les 2 rétrogradations de l'oracle ne couvrent que ce qui se reconnaît à la structure, un
en-tête sans corps et un fichier de test. Le reste se juge chez l'appelant, qui connaît son entrée, et la sortie en garde la trace.

Mesuré le 16/12/2026 sur la copie de l'entrée refusée, à blanc, sans appel d'agent : 6 constats bloquants sur la 1.16.0, 4 avec la
rétrogradation de l'en-tête sans corps, puis `PASS` avec une acceptation des 4 lignes de gitleaks.

Mesuré sur l'annexe de forge-agents entière au commit `d948af2`, sans `--exclure` :

| Poste de mesure | Avant (1.16.0) | Après (1.17.0) |
|---|---|---|
| Avec le gitleaks installé | 9 constats bloquants dans 5 fichiers | 8, dans les mêmes 5 fichiers |
| Sans gitleaks | 7 | 6 |

La rétrogradation des fichiers de test n'y change rien : aucune des 2 `generic-api-key` n'est dans un fichier de test. Il reste 7
constats acceptables (5 affectations en clair et 2 `generic-api-key`) et 1 format de jeton, la clé AWS de la fixture rouge de l'oracle,
qui demande encore un `--exclure`. Avec ce seul `--exclure` et 5 entrées d'acceptation, l'annexe passe (à blanc, 39 s).

La 1.16.1, publiée pendant le lot, portait `SKILL.md` à 12 356 octets, au-delà de la borne de 12 000 que juge le cas T26 de
`recette-trio.mjs`. Le détail de D-298 (b) passe dans `references/lanceur.md`, section « Clé d'API et dépense », et 2 rappels
d'origine déjà écrits ici quittent `SKILL.md`, qui pèse 11 977 octets en 1.17.0.

## Version 1.18.0 : le Trio challengé une troisième fois, premier lot (revue 20261217a du pilot, 17/12/2026)

Le porteur a demandé le 17/12/2026 : « Maintenant que le Trio est pleinement opérationnel, challenge le Trio par le Trio pour
identifier les corrections, évvolutions et/ou améliorations possibles du Trio. » La revue `20261217a` du pilot a retenu 25
propositions, T1 à T25 ; le porteur a répondu « A1 & A2 » : le premier lot (T1 à T8), puis le second. Cette version porte le
premier lot, corrigé par 3 agents en parallèle puis fusionné ; chaque sujet a son cas de recette, rouge avant et vert après.

- **T1 (grave).** `concevoir --json` : une réponse finale illisible ne fait plus échouer un geste dont les fichiers sont écrits. Le
  journal comptait 5 conceptions sur 5 en FAIL « json illisible », chacune avec 1 à 4 fichiers écrits. Le geste suit désormais le
  contrôle des livrables et les oracles de design, avec un avertissement ; sans fichier écrit, FAIL avec un motif.
- **T2.** `trio.mjs` garde l'empreinte SHA-256 de la réponse de Claude (`--reponse-claude`) avant le lancement des agents, refuse une
  réponse rangée dans l'entrée, et `confronter.mjs --etat` refuse une réponse modifiée après le lancement.
- **T3.** `confronter.mjs --annexe --commit` vérifie au commit figé les extraits cités sur `projet/` ; la commande de confrontation que
  donne `trio.mjs` est complète pour `relire` (`--correspondance`, annexe, `--etat`, `--md`, `--details`, `--sortie`) et pour `concevoir`
  (`--variantes`).
- **T4.** Le titre et le lieu des constats sont masqués dans le tableau et la sortie de `confronter.mjs` ; le résumé de `trio.mjs` ne
  porte ni modèle ni compte d'extraits par agent, qui passent dans `revelation-trio.json`.
- **T5.** `relire --annexe` : un forfait de 150 s s'ajoute au délai par défaut, calibré sur 4 paires du journal des gestes (plus grand
  excès mesuré : 95 s) et tenu dans `references/reglages-annexe.json`.
- **T6.** `confronter.mjs --clore` écrit une ligne par demande dans `agents-tiers-arbitrage.jsonl` (retenus, écartés, propres à chaque
  membre, constats de l'annexe), sans chemin ni titre ; `--bilan` l'agrège par geste et par membre.
- **T7.** Le refus de l'oracle des secrets détaille fichier, ligne, règle et remède, jamais la valeur ; `dist/`, `build/` et `.venv/`
  sortent de l'annexe ; une liste d'exclusions par dépôt vit dans `references/reglages-annexe.json`.
- **T8.** `trio.mjs` relance une fois en `relire` un FAIL au statut `json illisible` ou `erreur de protocole` ; `--relancer` remet à 0
  le compteur de relances de l'agent.

Restes portés au second lot : un nom de modèle masqué à l'intérieur d'un chemin, les exclusions non relayées à la confrontation, les
réglages d'annexe et la commande de clôture absents de la sortie du Trio, et un compte rendu de conception vide qui saute le contrôle
des livrables (TF-3047).

## Version 1.19.0 : le Trio challengé une troisième fois, second lot (revue 20261217a du pilot, 17/12/2026)

Second lot de la revue `20261217a` (« A1 & A2 » du porteur) : les propositions T9 à T25, hors T19 corrigée au pilot dans
`oracles/hook-lexique.mjs`, et 5 restes que les agents du premier lot ont signalés sur leur propre travail (R1 à R5). 7 agents en
parallèle, puis fusion par la session ; chaque sujet a son cas de recette, rouge avant et vert après.

- **T9.** La preuve de lecture et les seuils (20 % et 3 introuvables) se calculent sur les extraits des constats ; `controle_extraits`
  rend les sous-totaux `constats`, `preuves_lecture` et `hors_constat`. 2 constats faux sur 8, avec 22 preuves exactes, rendent PARTIEL.
- **T10.** Un chemin cité avec un dossier ne se vérifie que sur ce chemin ; le repli par nom de base ne sert qu'aux noms nus ;
  `chemins_resolus` et `verifie_sur` disent le chemin comparé.
- **T11.** Un accord ne compte qu'entre extraits vérifiés et défauts concordants ; un rapprochement par le lieu seul est marqué
  `a_confirmer` et ne compte pas.
- **T12.** Un oracle de design non joué (borne épuisée) ou incohérent (code 2 avec un JSON FAIL) rend la page FAIL d'exécution.
- **T13.** La reprise du Trio contrôle les livrables par manifeste d'empreintes ; un livrable identique à l'entrée ne ressort plus
  (`livrables_inchanges`).
- **T14.** `--secrets-acceptes` lie chaque acceptation à l'empreinte de la ligne acceptée (`empreinte`, obligatoire : rupture de format) ;
  une ligne modifiée n'hérite plus de l'acceptation.
- **T15.** Le lanceur applique `refusFormulesDeNommage` de `quality-oracles` à la vue et à la consigne (`controle_noms.formules`).
- **T16.** La porte des noms et l'oracle des secrets se jouent une fois pour les 2 agents, sur une base scellée par empreinte
  (`--base-scellee`, `base_scellee`), relances comprises.
- **T17.** `mesurer-fidelite.mjs` rend `valeurs` : la fidélité des montants, dates, pourcentages, durées et nombres, à côté des taux de mots.
- **T18.** `contre-expertise` 1.4.0, `prompt-analyzer-l99` 2.17.0 et `intentions` 1.1.0 passent par `trio.mjs` ou par `etat --verifier`,
  avec un identifiant de demande ; `envoi.mjs` laisse au lanceur la porte des noms et l'oracle des secrets.
- **T20.** `recette-integration.mjs` ne porte plus d'étiquette de lot ; lancée seule, elle échoue sur tout cas rouge.
- **T21.** `transcrire-reunion.mjs` sonde Antigravity avant la découpe et pose `AGENT_TIERS_DEMANDE` et `AGENT_TIERS_ESSAI`.
- **T22.** Les sondes d'`etat --verifier` tournent à l'effort `low` ; `agents-tiers.json` s'écrit par fichier temporaire et renommage.
- **T23.** `confronter.mjs` ne lit plus `premisses_non_verifiables` ni `fichiers_consultes` comme des constats ; `trio.mjs image` se
  lance sans `--entree`.
- **T24.** Le chevauchement audio ne fond plus 2 répliques qui se contredisent par une négation ou un nombre.
- **T25.** `lireAuCommit` lit au commit même sous `GIT_DIR` ; `envGitNettoye` (skill `intentions`) est partagée avec l'annexe.
- **R1.** Le masquage des noms de modèle laisse intact un chemin ou un identifiant composé ; `--variantes` reste strict.
- **R2.** La commande de confrontation relaie les `--exclure` ; un extrait sur un fichier exclu est « hors de la vue des tiers ».
- **R3.** Le Trio relaie par agent `forfait_delai_s` et `exclusions_depot` (`reglages_annexe`).
- **R4.** En conception, un compte rendu JSON vide ne saute plus le contrôle des livrables ni les oracles de design (reste de TF-3047).
- **R5.** `cloture` donne la commande `confronter.mjs --clore` et la demande ; le journal d'arbitrage se relie au journal des gestes.

La fusion a fait apparaître 4 défauts nés de la rencontre de 2 corrections, réparés par la session : un cas de R3 qui attendait le
masquage d'un motif de chemin que R1 laisse intact ; la base de T16 qui copiait une entrée absente pour `image` (T23) ; la copie de skill
du cas T16 sans la garde de T15 ; le cas de T12 qui recopiait une étiquette de lot retirée par T20.

## Version 1.20.0 : le Trio mesuré à son intention, lot 1 du challenge ISTO (18/12/2026)

Demande du porteur, 18/12/2026 : « Boucle 3 fois sur le challenge du Trio par le Trio pour améliorer drastiquement son fonctionnement.
Prends de la hauteur sur les intentions de son fonctionnement et la méthode ISTO qui va avec. » La boucle 1 a établi, les 3 membres
d'accord, que le Trio mesurait ses gestes et jamais son intention, un livrable meilleur que celui de Claude seul : le journal
d'arbitrage n'avait aucune ligne avant ce matin-là, une relecture coûtait à Claude 9 gestes dont 4 commandes recopiées, le journal
des gestes mêlait le travail du porteur, les bancs et les challenges (44 lignes sur 102 sans demande), et une table des noms absente
laissait partir l'envoi sans annexe. La cascade de `references/CASCADE.json` pose 5 stratégies ; chaque changement nomme la sienne.

- **STR-3, parcours en 2 commandes.** `trio.mjs relire --reponse-claude` enchaîne la confrontation (`arbitrer`), et `trio.mjs clore`
  clôt l'arbitrage avec la demande et l'objet de `trio-etat.json`, puis rend la révélation. Le fichier d'arbitrage admet `livraison`.
- **STR-1 et STR-3, objet de chaque demande.** `--objet porteur|challenge|banc|recette` (défaut `porteur`), passé au lanceur par
  `AGENT_TIERS_OBJET` et recopié dans les 2 journaux ; les recettes posent `recette`.
- **STR-1 à STR-4, bilan par stratégie.** `trio.mjs bilan` rend 8 indicateurs {numerateur, denominateur, valeur, source} ; la ligne
  d'arbitrage compte à part `tiers` et `tiers_seuls`. STR-5 se lit dans les revues.
- **Contrainte « aucun nom de client chez un tiers ».** Une porte des noms `NON_VERIFIE` n'envoie plus rien, annexe ou pas, à blanc
  compris : le lanceur rend `NON_VERIFIE` en code 0, `trio.mjs` compte l'agent comme non vérifié, la chaîne audio s'arrête comme
  pour un agent absent.
- **Documentation.** `SKILL.md` ouvre sur « Pourquoi le Trio » et décrit l'arbitrage en 3 temps ; une évolution du skill nomme la
  stratégie qu'elle sert, et un challenge du Trio rend aussi ses retraits.

Retraits : l'envoi sans table des noms (la 1.19.0 le laissait partir avec une `alerte_noms`) ; le `REFUS` d'une annexe à porte non
vérifiée et son champ `annexe_non_verifiee`, devenus le cas général `NON_VERIFIE` ; l'alerte de tête de sortie pour `NON_VERIFIE`,
gardée pour `PARTIEL` ; dans `SKILL.md`, la ligne du journal des gestes (détaillée dans `lanceur.md`) et la phrase de déclenchement du
compte des livrables (portée par la description), retirées pour tenir sous 12 000 octets. Les recettes qui attendaient l'envoi sans
table changent et le disent : `self-test.mjs` (TF-2989, TF-2908), `recette-lancement.mjs` (T6, TF-3253, T15, T19),
`recette-integration.mjs` (V7, sur une porte `PARTIEL`).
## Version 1.21.0 : un contrat court à la place d'un journal de correctifs (challenge ISTO du Trio, lot 2b, 18/12/2026)

Le 18/12/2026, le porteur a demandé : « Boucle 3 fois sur le challenge du Trio par le Trio pour améliorer drastiquement son
fonctionnement. Prends de la hauteur sur les intentions de son fonctionnement et la méthode ISTO qui va avec. » Aux boucles 1 et 2,
les 3 membres du Trio ont relevé que `references/lanceur.md` (561 lignes, 61 861 octets, 65 identifiants de règle T, V et R) se lisait comme
le journal des correctifs de 3 revues, non comme le contrat d'un outil, alors que Claude le relit à chaque usage du Trio.

Ce que la version 1.21.0 change :

- `lanceur.md` devient un contrat, une section par commande (`agent-tiers.mjs`, `trio.mjs`, `confronter.mjs`, `verifier-regles-jugees.mjs`),
  sans identifiant de revue ni récit d'incident. Chaque section nomme la tactique ou la contrainte de `CASCADE.json` qu'elle sert. Les récits
  et les mesures qui n'étaient que là sont recopiés ci-dessous.
- La chaîne audio (`transcrire-reunion.mjs`, `mesurer-fidelite.mjs`, découpe, assemblage, dépense D-298 (b)) passe dans
  `references/transcription.md` : la cascade la range en non-objectif N-3, un seul tiers y travaille, sans confrontation.
- `scripts/banc-bac-a-sable.mjs` est retiré. Lancé 2 fois le 15/12/2026 (T16 de la revue 20261215a), il faisait écrire à Antigravity, en
  `concevoir`, 3 témoins : dans son dossier, hors de son dossier et hors de tout `%TEMP%`, et sous le `%TEMP%` du poste hors de son
  dossier ; il lisait ensuite les témoins sur le disque. Résultat des 2 essais : ni témoin hors du dossier, ni tentative dite. Le
  confinement de l'écriture par `--sandbox` reste donc non prouvé, et aucun script ni skill n'appelait le banc. Son cas de recette (V34, les 2 cas
  « tentatives.txt ») part avec lui ; le cas V34 du banc de chargement hors ligne reste.
- `SKILL.md` passe de 11 988 à moins de 10 000 octets : les 2 citations du porteur (ci-dessous) y sont résumées, le brief de `concevoir`
  et la chaîne audio y tiennent en 1 à 4 lignes.

Les 2 citations du porteur qui quittent `SKILL.md`, mot pour mot :

- 23/11/2026, « configuré ou rien » : « Ne faire travailler les autres LLMs que s'ils sont configurés sur le poste. Si aucun autre LLM
  n'est configuré, ne pas remonter d'erreurs, travailler uniquement avec Claude. »
- 05/12/2026, le Trio : « lorsque je parle du Trio, j'évoque l'utilisation de Claude, Gemini & Codex pour travailler ensemble sur mes demandes » (section « Le Trio » plus haut).

Les récits et les mesures qui vivaient dans `lanceur.md` :

- **Image à `medium` (banc A1 du 15/12/2026).** Le geste `image` tourne à `medium` depuis ce banc : 2 sujets, 2 agents, 1 essai par case, aucune
  différence de qualité vue, de 2 à 24 % de temps en moins. `transcrire` reste à `high` (D-301 (b) du porteur, 16/12/2026) : voir la version 1.15.0.
- **Image de Gemini récupérée par le lanceur (banc A1).** L'outil d'image d'Antigravity écrit un JPEG dans son dossier d'artefacts
  (`~/.gemini/antigravity-cli/brain/<conversation>/`) et le geste n'accorde aucune commande (T16) : en 1.13.0, 2 images générées sur 2 n'étaient
  pas livrées. Le lanceur prend désormais le dernier chemin d'image que la réponse cite et le convertit en PNG par Pillow. Récupération et
  contrôle tolèrent 1 000 ms d'écart d'horloge (V19) ; une cible plus ancienne que le geste n'empêche pas la récupération.
- **Formules de nommage d'une personne (T15, incident TF-3107).** Un prénom réel écrit après « décision de » avait atteint les 2 tiers. La
  garde `refusFormulesDeNommage` de `quality-oracles` est importée par le lanceur, jamais recopiée. Mesuré le 17/12/2026 sur les 1 794 fichiers
  suivis de forge-agents (`9a7f2bb`) : 6 fichiers portent la formule, 13 occurrences (`contre-expertise`, `experts-forge`, et 4 fichiers de
  `quality-oracles` : fixtures, registre, la garde elle-même et son auto-test) ; ils se retirent d'une annexe par `--exclure`.
- **Forfait de délai de l'annexe (T5, revue 20261217a).** Calibrage mesuré sur le journal des gestes lu le 17/12/2026 (6 gestes à annexe de
  1 615 à 1 656 fichiers) : à même taille d'entrée, l'annexe ajoute 47 et 95 s chez Codex, 58 et 66 s chez Gemini (4 paires, plus grand excès
  95 s). Le cas qui a motivé la revue, Gemini à 603 s sur 698 accordées (86 %), passe à 71 % avec 150 s ; 150 s vaut 1,6 fois le plus grand
  excès mesuré. Non mesuré : une annexe d'une autre taille (le forfait est fixe) et une entrée de plus de 1 189 Ko avec annexe.
- **Liste d'exclusions par dépôt (T7, revue 20261217a).** Entrée de `digit-ai-forge-agents` au 17/12/2026 : 4 fichiers, tous des faux
  positifs de l'oracle des secrets (sa fixture rouge, ses expressions, un exemple de sa documentation, une valeur d'essai de recette), relevés
  sur l'annexe au commit `7396365` : 6 constats bloquants avant la liste, aucun après (mesuré par `--a-blanc --annexe`, 1 658 fichiers).
- **Limite non réglée de `etat --verifier`.** La marque du poste (`agents-tiers.json`) s'écrit par fichier temporaire puis renommage : 2
  lanceurs en parallèle ne lisent plus une marque à moitié écrite, qui serait « illisible » et garderait l'annonce close. Deux écritures
  simultanées de clés différentes peuvent encore se perdre l'une l'autre, la dernière gagne.

La table « règle de l'ancien `lanceur.md` vers la ligne du nouveau, ou ici » a été dressée dans le rapport du lot 2b ; chaque règle encore vraie
du code garde une phrase dans `lanceur.md` ou `transcription.md`.

## Version 1.22.0 : les 7 constats nés de la campagne 1.19.0 (TF-3283 à TF-3289 du pilot, 18/12/2026)

Les agents de la campagne 1.19.0 ont relevé 7 défauts hors de leur périmètre. Inscrits au registre du pilot puis décidés sous R-58
(« A3 » puis « A5 » du porteur), ils sont corrigés par 3 agents en parallèle, sur la 1.19.0, puis rejoués par la session sur la 1.21.0 :
les textes de `lanceur.md` et `transcription.md` suivent le contrat court du lot 2b. Chaque sujet a son cas de recette, rouge avant et
vert après.

- **TF-3283.** Aucun FAIL, PARTIEL ni REFUS ne sort sans motif lisible (`motif_pose_par_le_lanceur`) ; le banc de chargement dit sa
  panne, délai réglable par `AGENT_TIERS_BANC_S` ; un refus de l'oracle des secrets sans emplacement le dit (`sans_emplacement`).
- **TF-3285.** `etat --agent codex|antigravity` ne détecte et ne sonde que l'agent nommé ; la chaîne audio sonde Antigravity seul ;
  une reprise sans tranche à transcrire ne sonde aucun agent et le dit (`sonde.jouee`).
- **TF-3286.** La confrontation lit `annexe.exclusions_depot` des sorties des tiers et range « hors de la vue des tiers » un extrait
  posé sur un fichier qu'elles excluent (`exclusions_depot_lues`).
- **TF-3287.** `lanceur.md` passe `oracle-ecriture` du pilot ; `recette-trio.mjs` le rejoue.
- **TF-3288.** La garde des formules de nommage n'a plus qu'un exécutant : `intentions` 1.1.1 lit le verdict du lanceur joué à blanc.
- **TF-3289.** `self-test.mjs` lit le délai de chaque sous-recette dans `references/delais-sous-recettes.json`
  (`SELF_TEST_DELAI_FACTEUR`) ; un délai atteint se nomme, se compte à part d'un FAIL et sort en code 3 ; chaque sous-recette dit
  sa durée.

Hors de ce skill, dans la même campagne : `prompt-analyzer-l99` 2.17.1 suit la décision D-291 (b) du pilot (TF-3284) : sur un
message d'attente, S1 refuse et S4 rend SANS_OBJET.

## Version 1.22.1 : l'historique passe oracle-ecriture en entier (TF-3302 du pilot, 18/12/2026)

Ce fichier rendait FAIL à `oracle-ecriture` (règle EC-9, 2 nombres en lettres), et chaque session qui y ajoutait une section recevait
ce FAIL sur des lignes qu'elle n'avait pas touchées. « Ces 4 règles » s'écrit en chiffres ; « `dix-sept mai` », la forme qu'un
transcript a rendue, garde ses lettres entre accents graves, car c'est elle que le taux d'erreur comptait.
## Version 1.23.0 : des indicateurs qui mesurent l'effet, une conception utilisable (lot 2a du challenge ISTO, 18/12/2026)

Les boucles 2 et 3 du challenge ISTO ont joué le test rétro sur la consigne puis sur le code du lot 1 (1.20.0). Leurs constats
convergent : les indicateurs du lot 1 pouvaient monter sans que l'effet existe, ou rester figés quand il existait, et la conception
ressortait des pages sans jugement. Chaque changement nomme la stratégie ou la contrainte de `references/CASCADE.json` qu'il sert.

- **STR-3 et STR-4, l'arbitrage.** `rejoint: <n>` fond le même défaut vu sous 2 titres ; un groupe écarté porte sa `preuve`
  (15 caractères au moins, sans emplacement entre chevrons) ; un grave d'un tiers écarté ou déclassé dit `remonte` ; la ligne garde
  la gravité déclarée par les tiers à côté de la recomptée. `trio.mjs clore` ne révèle qu'après la ligne écrite et la clôture gardée
  dans `trio-etat.json`, sans doubler la ligne quand il se rejoue.
- **STR-1, la livraison.** `trio.mjs livrer` écrit une ligne `type: "livraison"` après la correction du livrable et le jugement de
  son oracle : les groupes appliqués, ceux des tiers, ceux des seuls tiers, ou la variante retenue en conception et en image.
- **STR-1 et STR-3, l'objet dit.** Sans `--objet`, une demande vaut `non_dit` (plus `porteur`) ; le bilan le compte et avertit.
- **STR-3, rien à clore sans retour.** Ni confrontation ni clôture quand aucun tiers n'a rendu PASS ou PARTIEL.
- **STR-2, la conception.** Les oracles de design jugent toute page qui ressort, PARTIEL compris ; une page n'est PASS que si chaque
  oracle applicable rend PASS (`NON_JOUE` sinon). Avec `--livrables`, seuls les fichiers nommés ressortent. `--variantes <N>` demande
  N variantes de chaque livrable (incident RT-68) et la sortie porte `compte` {attendu, livre}, Claude compris avec
  `--livrables-claude`. Le délai de concevoir passe à 900 s, en essai. Un compte rendu `--json` rendu en prose rend PARTIEL (TF-3275).
- **Contrainte C-2, rien d'invérifié ne part.** Un binaire qui n'est pas une image, ou un fichier de plus de 5 Mo, est retiré de la
  copie envoyée et listé (`retires_non_verifies`) ; les contrôles jugent la vue réduite. `transcrire` envoie toujours son audio.
- **STR-1 à STR-5, le bilan aligné sur la cascade.** `trio.mjs bilan` rend `apport_livre` et `apport_propre`, `conception_utilisable`,
  `variante_tiers_retenue` et `image_aboutie`, `cloture`, `arbitrables`, `livraison` et `duree_mediane_s` par geste, `ecart_tiers`,
  `ecart_claude`, `ecarts_sans_preuve` et `graves_remontes` ; `--jusqua` et `--version` rejouent la mesure avant et après une
  évolution. Un cas de `recette-trio.mjs` compare ces noms à ceux de `CASCADE.json`.

Retraits : `conception_aboutie` et `graves_ecartes` du bilan, remplacés par les indicateurs que la cascade nomme ; le défaut
`porteur` de `--objet` ; le PASS d'une page jugée par un seul oracle ; le PASS d'une conception au compte rendu illisible ; l'envoi
d'un binaire non image ou d'un fichier de plus de 5 Mo. Les recettes qui attendaient ces comportements changent et le disent :
`recette-lancement.mjs` (T6, T12, T17), `recette-verdicts.mjs` (T18, V3, V7, V20), `recette-integration.mjs` (T1, V7, STR-3),
`recette-trio.mjs` (bilan), `self-test.mjs` (TF-3135).

## Version 1.24.0 : l'intention du Trio validée (D-305 (a), 20/12/2026)

Le porteur a validé telle quelle l'intention reformulée par les 3 membres le 18/12 : « un livrable meilleur que celui de
Claude seul grâce à Codex et Gemini, sur ses abonnements, sans dépense ni nom de client chez un tiers, pour un coût en
temps qui n'efface pas le gain » (réponse « 305a », registre des décisions du pilot). `references/CASCADE.json` passe en
1.3.0 : sa validation porte la date, le décideur et la trace, et sa règle de référence devient ISTO 3.0.0 du pilot
(D-308 (b)), où la cascade d'un produit vit en annexe. `SKILL.md` retire « à valider ». Aucun comportement ne change.

## Version 1.25.0 : les leviers de progrès du Trio, lots 1 et 2 (D-314 (b), 23/12/2026)

Le porteur a décidé le 22/12/2026 (D-314, option b) que les lots 1 et 2 des leviers de progrès du Trio se construisent ensemble.
Six agents ont construit chacun son sujet (TF-3310 à TF-3315 du registre du pilot), et la fusion les réunit en une version. Les six
entrées ci-dessous gardent le texte de leur lot. La fusion y ajoute 17 adaptations croisées. Avec `--agent`, l'unique angle de
`--angles` va au seul tiers demandé. Les clôtures de chaque lot suivent la règle de l'arbitre neuf. Le banc lit l'avis au format réel
du lot e, sur la consigne que le parcours écrit. Ses tirages, d'objet `banc`, ne bloquent rien et ne sont pas bloqués. La cascade
passe en 1.4.0, et l'arbitre neuf et le banc y prennent `OP-14` et `OP-15`. `SKILL.md` est resserré sous 12 000 octets.

### trio25 — l'objet obligatoire, le tiers seul et le parcours (levier L4, TF-3312, D-314 (b), 23/12/2026)

Le porteur a demandé le 22/12/2026 d'améliorer les performances et la qualité des réponses du Trio sur chaque demande future. L'étude
du 22/12/2026 (`Digit-AI - Etude - Leviers de progres du Trio - 20261222c`) a mesuré que 12 lignes sur 26 du journal des gestes n'avaient
pas d'objet dit, et que 3 conceptions de Codex et 3 relectures de Gemini, lancées le 20/12 par `agent-tiers.mjs` seul, sans demande ni objet,
échappaient au bilan. Les 3 changements servent STR-3 (coût proportionné : une demande se clôt) et rendent au bilan tout l'usage du Trio.

- **C1, l'objet obligatoire.** `--objet porteur|challenge|banc|recette` est exigé par `trio.mjs relire|concevoir|image`, par `agent-tiers.mjs relire|concevoir|image|transcrire`
  (hors `--a-blanc`) et par `transcrire-reunion.mjs`. Sans lui, ou avec une autre valeur, l'appel est refusé en code 2 avant tout travail, avec les 4 valeurs au message, et le
  lanceur n'écrit aucune ligne au journal : un refus d'objet ne se compte pas comme un geste sans objet. Le défaut `non_dit` est retiré pour les lignes neuves ; `trio.mjs bilan`
  lit encore les lignes anciennes en `non_dit` et les compte à part. `trio.mjs` passe l'objet au lanceur par `--objet` ; `AGENT_TIERS_OBJET` n'est plus lue. Une demande d'avant,
  d'objet `non_dit`, se clôt et se livre encore, mais ne se reprend plus (un `--travail` neuf).
- **C2, un tiers seul.** `trio.mjs relire|concevoir|image --agent codex|antigravity` fait passer un seul tiers par le parcours complet : sonde de ce tiers seul
  (`etat --verifier --agent`), copie, journal, confrontation, clôture. L'autre tiers sort `NON_DEMANDE`. `agent-tiers.mjs` appelé seul reste possible, mais il est « hors parcours ».
- **C3, le parcours et la session.** Chaque ligne neuve du journal des gestes porte `parcours` (`trio.mjs <demande>`, `transcrire-reunion.mjs` ou `hors parcours`) et `session`
  (l'identifiant de session Claude Code, `CLAUDE_CODE_SESSION_ID`, sinon `null`). `trio.mjs bilan` compte les gestes `hors parcours` de la période (`journaux.gestes_hors_parcours`)
  et avertit.
- **Les skills appelants.** `contre-expertise` 1.4.1, `prompt-analyzer-l99` 2.17.2 et `intentions` 1.1.2 prescrivent `--objet` à chaque commande du Trio ; les deux premiers
  passent par `trio.mjs relire --agent` pour un seul tiers, `intentions` (qui lance le lanceur par `envoi.mjs`) reçoit `--objet` à `envoyer`.
- **Recettes.** Les recettes qui lançaient un geste sans objet posent `recette`. Cas neufs, rouges sur la version de départ : `recette-lancement.mjs` (refus de l'objet, parcours et
  session), `recette-trio.mjs` (refus, parcours posé, bilan hors parcours, tiers seul, tiers seul absent), `recette-chaine-audio.mjs` (objet de la chaîne).

### trio25 — un dossier de sources et un angle par tiers (levier L7, changements C9 et C11, STR-1)

Le fait : en relecture, Codex et Gemini n'ont ni commande ni accès au web. Sur une question ou une étude, ils répondent de mémoire, sans dossier de
sources ni rôle propre. La voie essayée le 22/12/2026 (étude 20261222c du pilot, levier L7, sujet TF-3313) : Claude monte un dossier de sources daté, un tiers
vérifie les affirmations décisives, l'autre cherche les contre-exemples. L'ouverture du web aux tiers reste écartée, parce qu'une requête écrite par un tiers
est une sortie que la porte des noms ne voit pas.

- C9 : `references/etude-sourcee.md`, court. Quand l'employer, le dossier que Claude monte (un fichier par source, date de consultation, adresse ou chemin, extrait
  mot pour mot, « de mémoire, à vérifier » pour ce qui n'a pas été rouvert), les 2 angles types, l'usage des retours. Le dossier passe la porte des noms comme tout dossier envoyé.
  `SKILL.md` y renvoie d'une ligne, dans la ligne « une question, un choix, une étude » du tableau du Trio.
- C11 : `trio.mjs relire --angles <fichier>`, un angle par tiers (2 pour 2 tiers ; avec `--agent`, 1 seul). Le parcours tire au hasard quel tiers reçoit quel angle, ajoute l'angle à la
  consigne de ce tiers (`<travail>/consignes/<agent>.md`) et écrit l'attribution dans `trio-etat.json`, dans `revelation-trio.json` et, par `AGENT_TIERS_ANGLE`, dans le journal des gestes
  (`angle`, sur la seule ligne d'un tiers qui en a reçu un). Sans `--angles`, rien ne change. Une reprise garde l'attribution tirée ; un fichier d'angles vide, au mauvais compte ou mal formé
  est refusé en code 2. Le tirage se fixe dans les recettes par `TRIO_ANGLES_GRAINE`.
- Aucun indicateur du bilan ne change : `CASCADE.json` reste tel quel. L'option sert aussi, plus tard, l'essai « un angle par relecteur » du banc (levier L8, non décidé) : l'attribution est lisible
  au journal des gestes, par demande, sans que ce lot décide de cet essai.
- Non jugé : l'équité du hasard, qu'un tiers suive l'angle reçu, et qu'une source citée soit exacte (Claude relit les sources qu'il cite).

### trio25 — un classement des variantes qui vaut mesure (TF-3315, levier L6, changements C17 et C18 ; stratégie STR-2)

Le fait : le 18/12/2026, en conception, Claude reconnaissait sa propre variante, et la rubrique de notation a été fixée après avoir vu les captures,
contre la règle du skill (« notées sur une rubrique figée avant de les voir »). Le contrat du lanceur rendait en plus PASS une page dont les oracles
de design n'avaient pas été joués. Le but pour le porteur : un classement des variantes qui vaut mesure.

- **C17, la rubrique scellée.** `trio.mjs concevoir` exige `--rubrique <f.json>` (critères, échelle, poids ; gabarit `references/rubrique-conception.json`) et refuse sans
  elle, avec ce qu'il faut fournir. L'empreinte SHA-256 de la rubrique s'écrit dans `trio-etat.json` (`rubrique {chemin, empreinte, scelle_le}`) avant le lancement du premier
  agent : c'est le mécanisme de `reponse_claude`, réemployé, et non un second. `confronter.mjs --variantes` exige `--etat` et vérifie le sceau avant toute copie ; `trio.mjs livrer`
  le vérifie aussi, lit `--notes` (une note par variante et par critère de la rubrique scellée, aucun autre critère, dans l'échelle) et écrit au journal d'arbitrage
  `rubrique_empreinte`, `variantes_notees`, `rang_variante_retenue` et `note_variante_retenue`. Une rubrique absente, modifiée ou invalide est refusée avec son motif ; une reprise
  refuse une rubrique modifiée. Fonctions : `lireRubrique`, `verifierSceauRubrique`, `noterVariantes` (`confronter.mjs`), `livrer` et le sceau (`trio.mjs`). Non jugé : la pertinence
  des critères, et que les notes soient données après le scellement.
- **C18, aucun PASS sans oracle de design joué.** `jugerPagesConcevoir` (`agent-tiers.mjs`) rend PARTIEL, avec un motif lisible, une page que les oracles n'ont pas jugée en entier :
  oracle introuvable, rendu en SKIP, appel coupé par `AGENT_TIERS_ORACLES_DESIGN=0` (avant : PASS, que `controle` disait). Le délai de la borne par page rendait déjà une page FAIL
  d'exécution, donc PARTIEL. L'indicateur `conception_utilisable` ne comptait déjà que les conceptions aux oracles en PASS ; une recette le garde.
- **Recettes.** Les recettes qui jouent le vrai lanceur (`recette-verdicts.mjs`, `recette-lancement.mjs`, `recette-integration.mjs`, `self-test.mjs`) coupaient les oracles de design pour les
  cas qui jugent autre chose ; elles les jouent désormais contre des doubles qui rendent PASS. Les assertions de verdict ne changent pas, sauf celles qui attendaient PASS d'une page non jugée :
  `recette-verdicts.mjs` (T18, V5), `recette-integration.mjs` (changements 8 et 10).

### trio25 — toute demande du porteur finit close ou abandonnée (levier L2 de l'étude 20261222c, TF-3311 du pilot)

Le 22/12/2026, les 2 journaux du poste comptaient 7 relectures du porteur au retour arbitrable, dont 1 seule close. Ce que les 6 autres
ont apporté à leur livrable n'est tracé nulle part, alors que la cible de STR-3 dit « toute demande du porteur lancée est close ».
Chaque changement sert STR-3 ; le champ retiré sert aussi STR-1.

- **C4, le refus.** Une demande neuve d'objet `porteur` est refusée tant qu'une relecture du porteur au retour arbitrable, lancée
  depuis moins de 7 jours, n'est ni close ni abandonnée. Le refus nomme chaque relecture ouverte, sa date, son geste et son dossier de
  travail, avec les 2 commandes qui la ferment. Les autres objets ne bloquent rien et ne sont pas bloqués. Au-delà de 7 jours, la
  relecture ne bloque plus, et le bilan la compte « ni close ni abandonnée ». Le dossier se lit au fichier des demandes du porteur, le
  seul fichier du poste qui garde un chemin.
- **C5, l'abandon.** `trio.mjs abandonner` écrit une ligne `type: "abandon"` au journal d'arbitrage, à motif fermé :
  `livrable_abandonne`, `demande_doublon`, `retours_inexploitables`, `delai_depasse`, ou `autre` avec une note. Il est refusé sur une
  demande close.
- **C6, le bilan.** `abandon` compte les abandons par motif, à part des clôtures, et `cloture` n'en compte aucun.
  `ni_close_ni_abandonnee` compte les relectures laissées au-delà de 7 jours et liste les ouvertes.
- **C7, un seul geste de livraison.** Le champ `livraison` du fichier d'arbitrage est retiré : la livraison ne se déclare que par
  `trio.mjs livrer`. Un fichier ancien qui le porte reste lisible, et la clôture le signale.
- **C8, les délais.** La ligne de clôture porte `duree_arbitrage_s` et `delai_cloture_s`, la ligne de livraison `delai_correction_s`.
  Le bilan en rend les médianes sous STR-3 ; une ligne d'avant trio25 n'en porte pas et ne compte pas.

Retraits : la recopie du champ `livraison` dans la ligne de clôture, et son refus quand il était mal formé. Les recettes qui
l'attendaient changent et le disent : `recette-confronter.mjs` (STR-1 et STR-4) et `recette-trio.mjs` (STR-3 et STR-1).

### trio25 — l'arbitre neuf (TF-3314, levier L3 de l'étude 20261222c, STR-4)

Le fait : à la relecture close du 20/12/2026, l'auteur a retenu 32 groupes de constats sur 33, et 8 sur 8 de ses propres constats.
Il arbitrait seul les objections à son texte, et le contrat exigeait une preuve pour écarter, aucune pour retenir. À l'essai du 22/12/2026,
un arbitre Claude neuf, sans le fil de la session, a jugé 10 constats disputés en 146 s et changé 3 décisions de l'auteur. Le
porteur a décidé le 22/12/2026 que les lots 1 et 2 de l'étude se construisent ensemble (D-314 (b)) : ce levier est du lot 2.

- **C12, la consigne.** `confronter.mjs --consigne-arbitre` écrit, après la confrontation, une consigne prête à donner à un agent de
  lecture seule : groupes graves et majeurs sous leurs lettres, extraits, sources à relire, format exact de l'avis, empreinte de la
  confrontation. `trio.mjs relire` l'écrit sous `--travail` et la nomme dans `arbitrer.arbitre`, avec l'agent `relecteur` et la phrase à lui donner.
- **C13, l'avis contrôlé.** La clôture lit l'avis, sa forme, un jugement par groupe soumis dans un jeu fermé de 4, et vérifie chaque
  citation de preuve par le contrôle des extraits du lanceur, sans seuil. Un avis malformé, d'une autre confrontation ou à la preuve
  introuvable est refusé avec son motif.
- **C14, l'arbitre dû.** Dès qu'un groupe est grave ou majeur au tableau, la clôture refuse sans avis, sauf `--sans-arbitre "<motif>"`,
  écrit au journal et compté au bilan (`sans_arbitre`). Une demande sans grave ni majeur se clôt sans arbitre.
- **C15, la preuve pour retenir.** Un groupe grave ou majeur, au tableau ou recompté, retenu sans `preuve` est refusé, comme un écarté.
  Sous « fondé, remède non établi », Claude dit le remède appliqué (`remede`) ou retient sans appliquer (`applique: false`), que `livrer` refuse.
- **C16, le désaccord compté.** Retenir un « infondé » ou écarter un « fondé » exige `desaccord`, écrit au journal ; un grave écarté contre
  l'avis remonte (`remonte: true`). Le bilan rend sous STR-4 `desaccords_arbitre` et `arbitre_change_issue`, qui compare la décision
  finale à celle que Claude a écrite avant de lire l'avis (`avant_avis`). `CASCADE.json` porte les 3 indicateurs, et TAC-4 fait de
  l'arbitre neuf son moyen.

Règle de transition : une demande ouverte avant ce changement se clôt par la dérogation dite, que le refus nomme ; elle se compte
au bilan comme toute dérogation. Les cas de recette écrits avant suivent la même règle, une preuve sur chaque groupe retenu en plus.

Non jugé : que l'avis enregistré soit la réponse de l'arbitre telle quelle, et que `avant_avis` ait été écrit avant de lire l'avis.
Une annexe dont l'arbre de travail a changé depuis le commit figé peut faire refuser une citation que l'arbitre a lue juste.

### trio25 — le banc de mesure du Trio (TF-3310, levier L1 de l'étude 20261222c, STR-5)

Le fait : les indicateurs du Trio comptaient des constats retenus et appliqués, jamais des constats vrais. Ni le rappel, ni les
faux constats, ni les régressions après correction n'étaient mesurés, et aucun gain du Trio sur Claude seul ne pouvait se prouver.
L'étude « Leviers de progrès du Trio » du 22/12/2026 en fait son premier levier, et le porteur a retenu les lots 1 et 2 (D-314 (b)).

`scripts/banc.mjs` joue 6 attelages sur 12 documents à défauts plantés et rend, par attelage, le rappel, les faux constats
retenus, les pièges mordus, les régressions après correction et la durée. Mode d'emploi, règle de rapprochement et règle de
décision : `references/banc.md`. Le corpus vit sous `references/banc/`. Codex et Gemini y ont écrit 4 documents chacun le
23/12/2026, par le geste `concevoir`, objet `banc`, en 339 s et 489 s. Claude a écrit les 4 siens, puis planté à la main les
60 défauts et choisi les 24 pièges.

Le tirage des tiers passe par `trio.mjs relire --objet banc`, une fois par cas, et sert les 4 attelages à tiers. La part de Claude
reste à la session : le banc écrit chaque consigne et attend un fichier, scellé à sa première lecture. `recette-banc.mjs` joue la
chaîne avec un faux lanceur et rejoint les sous-recettes de `self-test.mjs`.

L'essai réel du même jour, sur le cas c02 et l'attelage `claude-codex`, a tenu de bout en bout : le tirage a duré 214 s, Codex en
110 s et Gemini en 210 s, tous 2 en PASS. Codex a retrouvé les 5 défauts plantés, et 2 vrais défauts de la version saine que
Claude n'avait pas vus. La passe et l'arbitrage de Claude venaient de l'agent qui avait planté les défauts : l'essai prouve la
chaîne, il ne mesure rien. Il a changé 3 choses. Sans le lieu, seul un recouvrement fort rattache un constat. Un groupe rejoint
se fond dans sa cible. Le cas c02 corrige un défaut de l'auteur et pose 1 zone hors banc.

## Version 1.25.1 : un constat grave ne se range plus en mineur (A1-20261223, œil critique du 23/12/2026)

Le fait, rejoué par la revue de code du 23/12/2026 : `normaliserGravite` (`scripts/confronter.mjs`) cherchait « low » sans borne de mot et avant
« grave ». Un constat « critical (allows data loss) » sortait mineur, parce que « allows » contient « low », et « blocker: follows a bad path » aussi.
L'arbitrage du Trio ne lit que les gravités grave et majeur : un constat grave disparaissait. Les mots de gravité se lisent maintenant entiers, et la
plus haute citée l'emporte : ces deux constats sortent graves, « low », « minor » et « faible » seuls restent mineurs, « allows » et « follows » seuls ne
classent rien. Sur 25 cas rejoués contre le code de départ, 9 sortaient dans la mauvaise gravité ; sur le code neuf, aucun. Limite : « faible, voire
critique » sort grave, et une gravité niée (« not critical ») aussi. `scripts/recette-confronter.mjs` gagne le cas A1, qui rejoue ces formes.

## Version 1.26.0 : un banc qui départage (TF-3406, TF-3407, TF-3408, D-323 (a), stratégie STR-5)

Le fait : au premier passage du banc, le 23/12/2026, Claude seul retrouvait 56 défauts plantés sur 60, et les 6 attelages
tenaient dans 2 défauts d'écart sur un seul tirage. Le banc plafonnait et ne départageait rien. Le porteur a décidé le 24/12/2026
de durcir le corpus, de rejouer le banc sur 2 tirages et de reprendre la décision sur ces chiffres (D-323 (a)). Cette version
sert STR-5 : la décision suivante sur la voie par défaut s'appuiera sur une mesure qui départage.

- **Un corpus plus fin (TF-3406).** La version 2 du corpus compte 31 défauts fins et 29 francs. Un défaut fin ne se prouve qu'en
  rapprochant 2 passages éloignés, que la vérité nomme par ses ancres ; chaque défaut porte sa finesse. Les 7 défauts
  involontaires du premier passage sont plantés, 5, ou corrigés dans leur document, 2. La cible est un rappel de Claude seul
  entre 50 et 70 %, que seul un passage mesurera.
- **Un corpus version 3 (TF-3406).** Mesurée le 24/12/2026, la version 2 rendait encore 51 défauts sur 60 à Claude seul, et 55 à
  Claude en 2 passes : seuls les manques et les calculs posés sur une hypothèse contredite résistaient. La version 3 garde les 9
  défauts manqués et 18 défauts francs, et en remplace 31. La règle BV-5 passe à 5 défauts sur au moins 3 classes, chaque
  classe présente dans le corpus, et le rappel d'une classe se rapporte à ses défauts plantés.
- **2 tirages par cas (TF-3406).** `lancer --tirage 2` joue un second tirage des tiers dans le même dossier de travail. Le bilan
  rend chaque tirage et leur écart, et la règle ne se prononce que si l'écart entre attelages dépasse l'écart entre tirages.
- **La durée mesurée (TF-3406).** `remettre` horodate la remise d'une consigne ; la durée d'une part va de cette heure au dépôt
  de son fichier. Une durée déclarée par l'agent se dit estimée.
- **Les unités de l'arbitre neuf (TF-3407).** Le Trio avec arbitre neuf reprend les fusions de l'arbitrage de la session : au
  premier passage, sans elles, il comptait 47 doublons et 125 constats à corriger contre 71.
- **La règle des groupes fondus (TF-3408).** La consigne d'arbitrage du banc et celle de `trio.mjs relire` disent en une phrase
  qu'un groupe fondu ne porte que `n` et `rejoint`. Au premier passage, 34 fichiers d'arbitrage sur 36 avaient été refusés.

`scripts/recette-banc.mjs` gagne un cas rouge puis vert pour chacun de ces comportements, constaté rouge sur le code de la
version 1.25.1.

## Version 1.26.1 : une décision de rapprochement nomme son tirage (TF-3445, stratégie STR-5)

Le fait : au second passage du banc, le 24/12/2026, `noter` a rendu 145 rapprochements douteux sur 2 tirages. L'identifiant
d'un constat de tiers, « c02:codex#5 », est le même aux 2 tirages, où il désigne 2 constats différents. `noter --decisions`
appliquait la décision aux 2 : trancher un constat du tirage 1 aurait changé la note du tirage 2, sans aucun signal.

Une décision porte maintenant `"tirage": 2` pour un constat de tiers du second tirage. Sans `tirage`, elle vise le tirage 1.
Une décision sur une passe de Claude sert les 2 tirages, qui partagent ces passes. `noter` dit le tirage de chaque douteux, et
une décision qui ne vise plus aucun constat se nomme avec son tirage. `scripts/recette-banc.mjs` rejoue les 3 formes, et le
refus d'un tirage 3.

## Version 1.27.0 : un constat ne s'écarte que démenti (TF-3451, stratégie STR-4)

Le fait date du second passage du banc, le 24/12/2026 (note 20261224g du pilot). 12 arbitrages de Claude sur les mêmes relectures
y ont écarté 23 vrais défauts plantés, de 0 à 6 par arbitrage. 19 des 23 n'étaient vus que par une source, et 21 venaient de
Gemini. Dans presque chaque cas, la preuve de l'écart confirmait les faits du constat, puis l'écartait en contestant sa portée.
La règle exigeait une preuve pour écarter, jamais que cette preuve démente le constat. Le porteur a décidé le 24/12/2026 (A8)
« une règle de tri qui garde un constat tant qu'aucune preuve relue à la source ne le dément ».

- **Le motif d'un écart.** Un groupe écarté porte `motif`, `dementi` ou `hors_consigne`. Sans lui, ou hors de ce jeu, le fichier
  d'arbitrage est refusé, et le message dit la règle et la voie.
- **La réserve d'un retenu.** Contester la portée d'un constat ne le dément pas. Un constat dont les faits tiennent se retient, à
  gravité recomptée, et `reserve` dit ce que Claude conteste. Une réserve n'est pas un désaccord avec l'arbitre neuf.
- **La phrase du tableau.** « Se recompte à la source avant d'être retenu » faisait du recompte une condition pour retenir, et de
  l'écart la voie par défaut. Elle dit maintenant que tout constat se recompte, et qu'il ne s'écarte que démenti. Le texte vit
  dans `REGLE_DEMENTI` de `confronter.mjs`, que le tableau, la consigne de `trio.mjs relire` et celle du banc importent.
- **Les comptes.** La ligne du journal d'arbitrage porte `ecartes_par_motif`, `reserves` et `tiers_reserves`. `trio.mjs bilan`
  rend sous STR-4 `retenus_sous_reserve` et `ecartes_par_motif`, et `trio.mjs clore` liste à part les groupes sous réserve. Au
  banc, `noter` et `bilan` gardent leurs comptes et rendent à côté le rappel ferme, le détail sous réserve et les écartés par motif.
- **La transition.** Une ligne d'avant se lit toujours. Un dossier du banc écrit par la version 1.26.1 se rejoue et se note : son
  arbitrage scellé n'est pas rejugé. Les cas de recette écrits avant reçoivent `motif: dementi` par une règle de transition, comme
  ils avaient reçu une preuve à l'arrivée de l'arbitre neuf.

Le texte de la règle ne cite aucun cas du banc ni aucune preuve d'écart : la mesure de l'effet se fera sur ce même banc, et un
texte accordé à ses cas la fausserait. `scripts/recette-confronter.mjs`, `recette-trio.mjs` et `recette-banc.mjs` gagnent 13 cas,
constatés rouges sur le code de la version 1.26.1.

## Version 1.28.0 : le Trio travaille par phases consolidées, puis par ISTO (D-330 (c), stratégies STR-1 et STR-4)

Le fait date du 24/12/2026 : le porteur a décrit en 4 phrases le fonctionnement qu'il attend du Trio.

- « Chaque LLM repart du postulat de départ fourni par l'utilisateur. »
- « A chaque étape, le Trio se challenge et avance avec la consolidation du meilleur produit par le Trio. »
- « Et ceci à chaque phase : Postulat de départ ⇒ Consolidation du Trio ⇒ Cadrage ⇒ Consolidation du Trio ⇒ Conception... »
- « Puis utilisation de ISTO par le Trio et consolidation pour s'assurer que la boucle est bouclée, complète, juste, exhaustive, de
  qualité, sans oubli ou incohérence, sans manquement ou incompréhension. »

L'étude 20261224j du pilot a mesuré que le skill ne portait pas ce fonctionnement. Aucune commande n'enchaînait 2 demandes. Aucun
juge sans contexte ne notait des productions. La demande d'origine ne rejoignait pas chaque phase.

L'étude recommandait une autre voie, la relecture finale armée. Sur ses 3 essais, le fonctionnement décrit n'arrive jamais seul
premier. Il obtient 44, 31 et 48 points sur 50, contre 48, 45 et 48 pour le fonctionnement d'alors. Il double aussi les demandes
aux tiers. Le porteur a retenu son fonctionnement tel quel le 28/12/2026, par la réponse « 330c » à la décision D-330.

- **La chaîne.** `trio.mjs phases` enchaîne `postulat`, `cadrage` et `conception`, puis `isto`. `--phases` donne une autre liste :
  le porteur écrit « Conception... » et laisse la suite ouverte. `isto` clôt toujours la chaîne et ne se retire pas.
- **Le départ commun.** À chaque phase, Claude et les 2 tiers reçoivent la même consigne. Elle porte la demande d'origine mot pour
  mot, la version consolidée de la phase d'avant et le brief de la phase. C'est la lecture large de « repart du postulat de
  départ » : la demande rejoint chaque phase, et pas la seule première.
- **Le scellé de Claude.** Sa production est scellée avant le lancement des tiers, et n'entre jamais dans leur dossier. L'étude
  relevait qu'un juge reconnaît sa propre production. Le scellé, le masque des noms et le juge sans contexte répondent à ce risque.
- **Le juge.** Les productions sont présentées sous A, B, C tirées au hasard. Un agent `relecteur` les note sur une rubrique scellée
  à l'ouverture. La session le lance, sans rien lui dire du travail. Le script prépare sa consigne et contrôle son jugement ; il ne
  lance aucun agent Claude.
- **La consolidation.** Elle part de la production la mieux notée et reprend des autres les éléments que le juge désigne. C'est la
  lecture large de « la consolidation du meilleur produit par le Trio » : elle couvre aussi une production gardée entière. Chaque
  reprise porte sa lettre et un extrait retrouvé dans la production d'origine. Chaque production écartée a son motif écrit :
  l'étude mesurait qu'un tri efface la proposition isolée.
- **ISTO.** La phase finale est le test du lecteur sur le livrable consolidé, tenu par les 3. Sa consigne porte la demande d'origine
  et les 9 qualités du porteur, chacune en question à rejouer. Elle réemploie la relecture, la réponse scellée de Claude et
  l'arbitrage à l'aveugle. `clore` refuse une chaîne sans elle.
- **Le fil d'ISTO.** Les étapes 4 et 5 d'ISTO, le fil suivi dans les 2 sens, restent dues par une passe à part d'un agent
  `relecteur`. `--capture` et `--fil` donnent en plus ces pièces aux tiers.
- **Le coût, dit à l'ouverture.** `ouvrir` annonce les phases, 2 demandes aux tiers par phase, et l'attente estimée depuis les
  médianes du journal. L'étude calculait 29 minutes d'attente pour 4 confrontations, contre 6 minutes pour 1.
- **Les dégradés.** Sans tiers prêt, la chaîne se joue par Claude seul, sans juge et sans erreur. Un tiers en échec après la relance
  laisse 2 productions. Le journal dit le mode et la cause.
- **Le journal.** Chaque phase écrit une ligne `type: "phase"` au journal d'arbitrage. `trio.mjs bilan` les compte sous `phases` :
  chaînes, base par membre, reprises, écartés.
- **L'indicateur des variantes.** Une production de phase n'est pas une variante de design. La chaîne marque ses demandes
  (`chaine` au journal des gestes) ; `conception_utilisable` les écarte et les compte dans `ecartees_phases`. Sans cette marque,
  une chaîne de 2 phases faisait passer l'indicateur de 0,5 à 0,17 sur le cas de la recette.

Ce que le fonctionnement ne fait pas : les tiers ne critiquent pas les productions des autres. « Le Trio se challenge » est tenu
par 3 productions séparées et un juge qui les classe, comme dans les essais de l'étude.

Une relecture demandée sur un écrit existant, des variantes demandées en nombre, l'image, l'audio et le code gardent leur parcours.
Une demande d'une seule confrontation le garde aussi : la décision dit ce retour possible.

**L'essai réel du 28/12/2026.** Une chaîne d'une phase de production et d'isto s'est jouée avec Codex et Gemini, objet `recette`,
sur une note d'une page.

- Elle a duré 15 minutes, dont 6 d'attente des tiers ; `ouvrir` en annonçait 8.
- Le juge a retenu pour base la production de Codex, à égalité de note avec celle de Claude, et 2 reprises.
- À isto, 9 constats sont sortis, dont 6 des seuls tiers ; 8 sont retenus. Le constat écarté est de Claude : l'arbitre neuf l'a
  jugé infondé.
- Une question présente dans 2 productions sur 3 a disparu à la consolidation : la base ne la portait pas, le juge ne l'a pas
  désignée. Isto l'a retrouvée.
- La note corrigée applique 7 des 8 constats retenus, dont 5 des seuls tiers ; l'oracle d'écriture la rend PASS.
- L'essai a montré 2 défauts, corrigés avant la publication. L'arbitre d'isto ne recevait pas la demande d'origine : 2 jugements
  sur 5 sont sortis « indécidable sur pièces ». Le brief par défaut de la conception citait un cadrage que la chaîne ne jouait pas.

L'effet sur le livrable n'est pas mesuré : un essai ne compare rien, et le banc ne joue pas ce fonctionnement.

**Retraits.** `SKILL.md` a un plafond de 12 000 octets et en pesait 11 989. Le fonctionnement y entre en 7 lignes, et le fichier
pèse 11 993 octets. Ce qui en sort vit ailleurs.

- Les noms d'indicateurs des 5 stratégies : `trio.mjs bilan` les rend, le contrat les dit.
- Les largeurs des captures et les livrables ressortis : au contrat.
- Le quota des tiers et la date des essais du bac à sable : dans cet historique.
- Le brief commun : la commande ne prend qu'une consigne, et la tactique TAC-2 de la cascade le dit.
- 3 redites d'une autre ligne du fichier : le verdict d'un oracle de design non joué, le dossier hors dépôt, l'objet exigé du
  lanceur seul.
- La ligne de la réunion ne garde que le contexte obligatoire ; `transcription.md` dit le reste.

`scripts/phases.mjs` porte la logique, `trio.mjs` l'aiguillage. `scripts/recette-phases.mjs` joue chaque règle en rouge et en vert,
à tiers simulés. Chacune de ses gardes, neutralisée seule sur une copie, fait échouer son cas.

## Version 1.29.0 : à chaque phase, les 3 modèles critiquent les productions des autres (D-348 (b), stratégies STR-1 et STR-4)

Le fait date du 28/12/2026. La version 1.28.0 tenait « le Trio se challenge » par 3 productions séparées et un juge sans contexte. Le
test du lecteur de sa restitution a relevé que cette lecture était plus étroite que les mots du porteur : « A chaque étape, le Trio
se challenge ». La décision D-348 lui a posé la question. Il a répondu « 348b » le jour même : ajouter la critique croisée à chaque
phase.

- **Le temps de critique.** Entre `produire` et `consolider`, `phases critiquer` fait relire à chacun des 3 les 2 productions qui ne
  sont pas la sienne, sous lettres. Claude écrit sa critique et la scelle avant le lancement des tiers. Chaque tiers relit en lecture
  seule, dans un dossier qui ne porte ni sa production, ni la clé, ni la critique d'un autre.
- **Le lot.** Une critique vise une lettre et porte une gravité, un extrait et un constat. Un extrait introuvable dans la production
  visée sort la critique du lot. Un nom de modèle écrit par un critique est masqué.
- **Le juge.** Il reçoit les critiques vérifiées sous la production qu'elles visent, sans auteur. Pour chaque critique grave ou
  majeure, il dit si elle est fondée, preuve relue dans la production.
- **La consolidation.** Chaque critique fondée qui vise la base, ou un paragraphe repris, reçoit un sort : traitée, ou écartée avec
  son motif. Sans ce sort, `consolider` refuse.
- **Le retrait.** `ouvrir --sans-critique` retire ce temps pour toute la chaîne, et l'état scellé le porte. La décision dit ce retour
  possible. La chaîne suit alors le parcours de la version 1.28.0.
- **Le coût, dit à l'ouverture.** Une phase de production compte 4 demandes aux tiers, et `isto` 2. La chaîne par défaut en annonce
  14, et 8 avec `--sans-critique`.
- **Le bilan.** La ligne de chaque phase porte le compte de ses critiques, et `trio.mjs bilan` les somme sous `phases.critiques`. Le
  journal des gestes marque une critique `temps: "critique"` : elle ne compte pas comme une relecture ouverte du porteur.

**L'essai réel du 28/12/2026.** La chaîne par défaut s'est jouée une fois de bout en bout, d'objet `recette`, sur la demande de
l'essai du matin : une note de 250 à 350 mots pour un dirigeant de PME.

- Durée : 64 minutes, de 18:42 à 19:46, sur un poste chargé par d'autres sessions. Les tiers ont fait attendre 35 minutes, pour 27
  annoncées. 14 demandes leur sont parties, comme annoncé.
- Base retenue : Claude au postulat, Codex au cadrage, Gemini à la conception.
- Critiques : 71 émises et vérifiées, 52 jugées, 47 fondées, 14 sorts dus, tous traités. Claude en a émis 17, dont 8 fondées ;
  Codex 21, dont 18 ; Gemini 33, dont 21.
- `isto` : 9 constats, chacun vu par un seul membre. 7 sont retenus, dont 5 des seuls tiers. L'arbitre neuf a jugé infondés 2 des 3
  constats majeurs.
- La note corrigée tient en 344 mots, et l'oracle d'écriture rend PASS.

L'essai a montré 2 défauts de la consigne du juge, que le juge simulé de la recette ne voyait pas. Le modèle du jugement montrait
l'extrait et l'élément dans la même valeur, et un juge a écrit « element: » dans le champ de l'extrait. Un autre juge s'est corrigé
par un second bloc json. Les 2 jugements ont été refusés, puis acceptés après un second envoi au même juge. La consigne montre
maintenant les 2 formes dans 2 entrées, et dit de corriger dans le bloc. Chaque retouche a son cas de recette, rouge sur le code
d'avant.

L'effet sur la qualité n'est pas mesuré : c'est 1 chaîne, et le banc ne joue pas ce fonctionnement. Le matin, sans critique et sur
1 phase de production, `isto` retenait 8 constats sur 9. Le soir, il en retient 7 sur 9, dont 1 majeur.

La preuve par mutation attrape 18 gardes sur 19. Le mutant qui relance tous les tiers à la reprise passe la recette : la règle qui
ne relance que le tiers manquant n'est pas prouvée.

**Retraits.** `SKILL.md` pesait 11 993 octets pour un plafond de 12 000. Le temps de critique y ajoute 180 octets, et le fichier
pèse 11 982 octets. 3 passages en sortent.

- La phrase qui disait de charger le skill quand une demande nomme Codex ou Gemini en concepteur : la description du skill le dit.
- « Claude confronte les apports à l'aveugle » dans l'introduction de la table : la section de l'arbitrage le dit.
- La reprise du mot « maquettes » dans l'exemple du compte des livrables.

## Version 1.29.1 : la recette prouve que la reprise du temps de critique ne relance que le tiers manquant (TF-3537, action A-21)

La mesure date du 28/12/2026. Sur 19 mutants du lot de la critique croisée, 18 faisaient échouer la recette. Le 19e, qui retirait la garde
de `phases critiquer --reprendre` (`aLancer` : un tiers dont la critique est rendue ne se relance pas), la laissait verte : 44 PASS, 0 FAIL.
Le porteur a demandé le 29/12/2026 de durcir ce cas : « relancer tous les tiers doit la faire échouer ».

- **Pourquoi le cas ne voyait rien.** Sous ce mutant, `phases.mjs` relance `trio.mjs relire --agent <tiers> --reprendre` pour le tiers dont la
  critique est rendue, mais `trio.mjs --reprendre` n'exécute pas une tâche finie. Le faux lanceur ne reçoit donc aucun appel de plus : le journal
  du faux lanceur, que `critiquesDe` compte, est identique avec et sans le mutant. Une assertion sur ce seul journal ne peut pas l'attraper.
- **Ce que le mutant laisse comme trace.** Il réécrit l'enregistrement de la critique rendue dans `phases-etat.json` (`rendue_le`, date de
  rendu, change à la reprise). Les octets des sorties scellées et ceux de `trio-etat.json` ne bougent pas.
- **Le cas durci.** Le cas « Critique, règle 10 ROUGE→VERT » relève avant la reprise l'enregistrement et les octets des sorties de codex, tiers
  dont la critique est rendue. Après la reprise, il exige un seul lancement du faux lanceur, pour antigravity seul ; les octets de la critique
  scellée de codex inchangés ; l'enregistrement de codex inchangé. Le message du rouge nomme le tiers relancé à tort.
- **La preuve.** Sur le code de départ, la recette rend 44 PASS, 0 FAIL. Sur une copie qui retire la garde, le cas rend FAIL et nomme codex.
  Le cas voisin de la reprise d'une phase de production reste vert sous ce mutant. Le symétrique, la reprise d'une phase de production,
  échoue déjà sous 2 mutants : sans `--reprendre` (le Trio refuse l'état existant) et en repartant de zéro (le compte des lancements dépasse).

Aucun script du lanceur ne change : seul `scripts/recette-phases.mjs` porte la retouche.

## Version 1.29.2 : la mesure par mutation est datée du 28/12/2026

La section 1.29.1 datait du 29/12/2026 la mesure des 18 mutants attrapés sur 19. Cette mesure est du 28/12/2026. Le 29/12/2026 est la
date de la demande du porteur et du cas durci. Le défaut a été relevé par le test du lecteur du lot. Aucun script ne change.
