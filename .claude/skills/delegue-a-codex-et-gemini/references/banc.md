---
lecteur: la session Claude Code qui joue le banc du Trio, et le développeur qui maintient le skill
---

# Le banc du Trio

Le banc dit ce que le Trio trouve de plus que Claude seul, et à quel prix. Il sert la stratégie STR-5 de `CASCADE.json` : une
évolution du Trio se prouve par une mesure. Il mesure ce que STR-1 (des apports que Claude seul n'aurait pas eus) et STR-4 (un
jugement juste) promettent. Origine : levier L1 de l'étude « Leviers de progrès du Trio » du 22/12/2026 du pilot (TF-3310).

## Le corpus

Le corpus compte 12 documents en français, sous `banc/cas/<cas>/document.md`. Ils couvrent 4 types de livrable : une étude
d'opportunité, une synthèse de mandat, une proposition commerciale et une consigne d'agent. Chaque type a 3 auteurs : Claude,
Codex et Gemini. Codex et Gemini ont écrit les leurs le 23/12/2026 par le geste `concevoir` du lanceur, objet `banc`.

Chaque document porte 5 défauts plantés à la main, un par classe : chiffre faux, contradiction interne, source détournée, saut
logique et manque. Chaque cas a au moins un défaut grave, un majeur et un mineur. Il porte aussi 2 pièges, des passages justes
d'apparence suspecte : un constat posé sur un piège est un faux constat. Le contenu est fictif : organisations inventées, aucune
personne nommée.

La vérité de chaque cas vit sous `banc/verite/<cas>.json`, jamais dans le dossier du cas. Elle porte, pour chaque défaut, sa
classe, sa gravité, sa ligne, le texte planté, le texte sain et les conditions de son retrait. Elle porte aussi les pièges et
les zones hors banc. La version saine du document est le document où chaque texte planté reprend son texte sain. Une zone hors
banc est un passage ambigu de l'auteur : un constat posé dessus ne compte ni comme trouvé, ni comme faux.

`banc.mjs verifier` juge le corpus par 12 règles, nommées dans chaque constat qu'il rend :

| Règle | Contrôle |
|---|---|
| BV-1 | le corpus porte `cas/`, `verite/` et `attelages.json` |
| BV-2 | 12 cas nommés c01 à c12, chacun avec son seul `document.md` |
| BV-3 | la grille 4 types × 3 auteurs, 1 cas par case |
| BV-4 | l'en-tête de la vérité et l'empreinte SHA-256 du document concordent |
| BV-5 | 5 défauts, les 5 classes, les 3 gravités |
| BV-6 | chaque texte planté se trouve 1 fois, à la ligne que la vérité dit ; ses conditions de retrait se lisent |
| BV-7 | le document planté ne tient aucune condition de retrait, la version saine en tient une par défaut |
| BV-8 | 2 pièges, chacun à sa ligne, sa garde présente dans la version saine |
| BV-9 | un seul élément de la vérité par ligne |
| BV-10 | chaque défaut a son explication, chaque piège la preuve qu'il est juste |
| BV-11 | le document ne porte aucun marqueur du banc |
| BV-12 | les 6 attelages de l'étude sont décrits, chacun cohérent |

## Les 6 attelages

Les attelages vivent dans `banc/attelages.json`, une donnée datée et sourcée : un attelage neuf s'y ajoute sans code.

| Attelage | Sources | Arbitre |
|---|---|---|
| `claude-seul` | la passe 1 de Claude | aucun : tout est retenu |
| `claude-2-passes` | les passes 1 et 2 de Claude, indépendantes | aucun |
| `claude-codex` | la passe 1 et Codex | la session |
| `claude-gemini` | la passe 1 et Gemini | la session |
| `trio` | la passe 1, Codex et Gemini | la session |
| `trio-arbitre-neuf` | les mêmes, sur la confrontation du Trio | un Claude neuf ; la session pour les groupes qu'il ne juge pas |

Un seul tirage des tiers se fait par cas : `trio.mjs relire --objet banc` lance Codex et Gemini ensemble, comme une demande réelle.
Les 4 attelages à tiers combinent les mêmes sorties. L'écart entre 2 attelages ne mesure donc que leur différence.

## Jouer le banc

1. `node scripts/banc.mjs verifier` : le corpus doit rendre PASS.
2. `node scripts/banc.mjs preparer --travail <dossier hors dépôt>` monte un dossier par cas, avec le seul document et la consigne
   de relecture commune.
3. `node scripts/banc.mjs lancer --attelage <nom> --travail <dossier>` joue l'attelage sur chaque cas. Il rend ATTENTE (code 3)
   tant qu'une part de Claude manque, et nomme chaque consigne écrite et chaque fichier attendu. La session donne chaque consigne
   à un agent Claude neuf, puis rejoue la commande. Un fichier se passe aussi par `--reponse-claude`, `--arbitrage` ou `--avis`,
   avec `--cas`.
4. `node scripts/banc.mjs noter --travail <dossier>` rapproche les constats de la vérité et liste les rapprochements douteux.
5. Pour mesurer les régressions, la session fait corriger chaque cas par un agent Claude, selon `consigne-correction.md`. Elle
   note ensuite par `node scripts/banc.mjs corriger-noter --travail <dossier>`.
6. `node scripts/banc.mjs bilan --travail <dossier> --md <bilan.md>` rend le tableau par attelage, les écarts et la règle de
   décision.

Les parts de Claude suivent 4 règles :

- La passe 1 se scelle avant le tirage des tiers de son cas, comme la réponse de Claude d'une demande réelle.
- La passe 2 ne lit pas la passe 1. Une passe scellée après le tirage le dit par `tiers_vus`.
- L'arbitrage d'un attelage revient à un agent qui n'a vu aucun autre attelage du cas.
- Chaque fichier de Claude se juge avant d'être scellé ; modifié après son sceau, il est refusé (code 2).

La durée d'une part de Claude est le champ `duree_s` que la session ajoute à la racine du fichier. Sans lui, le banc l'estime
par l'heure des fichiers et le dit (`estimee`).

## Le rapprochement d'un constat et de la vérité

C'est le point dur du banc : un constat rendu doit se relier au défaut qu'il vise, sans le lire comme un humain. Le constat porte
`fichier`, `ligne` et `extrait`, comme l'exige le lanceur. Le banc lit 2 signaux :

- le recouvrement : un fragment de l'extrait d'au moins 10 caractères contenu dans le texte de l'élément, ou une sous-chaîne
  commune d'au moins 12 caractères et de 60 % du texte visé dans la limite de 25, ou la marque du défaut citée ;
- le lieu : la ligne du constat à 2 lignes près d'une ligne de l'élément ou de l'une de ses ancres, ces lignes hors du texte
  planté qu'un constat juste peut citer.

Recouvrement et lieu sur un seul élément donnent « sûr ». Sans le lieu, seul un recouvrement fort donne « probable » : un fragment
contenu, la marque citée, ou une sous-chaîne commune de 80 % du texte visé. Le lieu seul, un recouvrement faible sans lieu, ou
plusieurs éléments au même niveau donnent « douteux ». Sans aucun signal, le constat est un faux constat. L'essai réel du
23/12/2026 a fixé la règle du recouvrement fort : un constat qui partageait « retours par semaine » avec un texte planté, à
33 lignes de lui, s'y était rattaché.

Une unité est un groupe de la confrontation, ou un constat pour un attelage sans tiers. Un groupe qui en rejoint un autre
(`rejoint`) se fond dans sa cible et prend sa décision : 2 titres pour un même défaut font une seule unité.

Un douteux se tranche par `--decisions <f.json>`, avec un motif d'au moins 15 caractères :
`{"decisions": [{"constat": "c03:codex#2", "rattache": "D4", "motif": "…"}]}`. Le rattachement vaut D1 à D5, P1, P2, H<n>,
`faux` ou `hors_banc`. La sortie de `noter` trace chaque décision appliquée et nomme celles qui ne visent plus aucun constat.
La même voie corrige la note d'une correction : `{"corrections": [{"cas", "attelage", "element", "statut", "motif"}]}`.

Le rapprochement a 3 limites :

- Il juge le lieu, pas le diagnostic : un constat posé sur le bon passage pour une autre raison compte comme trouvé. `noter`
  liste les constats rattachés qui ne citent pas la marque du défaut (`a_revoir`).
- Un vrai défaut de l'auteur, que la vérité ne porte pas, compte comme faux constat tant qu'une décision ne le range pas
  `hors_banc`.
- Les unités se forment par le regroupement de `confronter.mjs`, refait par ses fonctions exportées et contrôlé contre la
  confrontation écrite. Un regroupement imparfait laisse 2 unités sur un même défaut : c'est un doublon, compté à part.

## Les indicateurs du bilan

| Indicateur | Définition |
|---|---|
| `rappel` | défauts plantés trouvés par une unité retenue ÷ défauts plantés des cas joués |
| `rappel_brut` | défauts trouvés par un constat rendu, avant l'arbitrage |
| `faux_retenus`, `faux_par_cas` | unités retenues qui ne visent aucun défaut, pièges compris |
| `pieges_mordus` | pièges visés par une unité retenue, sur 2 par cas |
| `vrais_ecartes` | défauts trouvés par un constat et perdus à l'arbitrage |
| `duree_mediane_s` | chemin d'un cas : la plus longue passe de Claude, plus le plus long tiers, plus l'arbitrage |
| `duree_cumulee_mediane_s` | somme des durées de toutes les parts, le prix du cas |
| `correction.part_retiree` | défauts plantés absents de la version corrigée, selon leurs conditions de retrait |
| `correction.regressions` | pièges réécrits, plus les régressions qu'une décision ajoute |

Le bilan donne aussi le rappel par classe, par gravité et par auteur du document. Le rappel de Claude sur ses propres documents
se lit donc à part. Les écarts entre 2 attelages se calculent sur leurs seuls cas communs : un plan apparié.

## La règle de décision

L'étude du 22/12/2026 propose cette règle : le Trio complet reste la voie par défaut s'il retrouve au moins 10 points de rappel
de plus que Claude et un seul tiers. `bilan` la juge sur les cas communs au Trio, à Claude et Codex et à Claude et Gemini, contre
le meilleur des 2. Sinon, il nomme cet attelage à un seul tiers.

Le verdict n'est prononcé que sur les 12 cas, sans rapprochement douteux non tranché. Avant, il reste provisoire et dit pourquoi.
Le seuil vit dans `banc/attelages.json` (`regle_de_decision`). Avec 60 défauts plantés, 10 points font 6 défauts.

## Non jugé

- Qu'un agent Claude doté d'outils de fichiers lise la vérité dans le dépôt : sa consigne le lui interdit, rien ne le prouve.
- Une régression hors des pièges : seule la part des lignes saines modifiées la signale.
- La variance d'un tirage : un tirage par cas et par dossier de travail ; une mesure répétée se joue dans un dossier neuf.
