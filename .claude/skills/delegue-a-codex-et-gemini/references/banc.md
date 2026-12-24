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

Chaque document porte 5 défauts plantés à la main, sur au moins 3 des 5 classes : chiffre faux, contradiction interne, source
détournée, saut logique et manque. Toutes les classes paraissent dans le corpus, et un cas peut porter 2 défauts d'une même
classe depuis la version 3. Un cas a au moins un défaut grave, un majeur et un mineur. Il porte aussi 2 pièges, des passages justes
d'apparence suspecte : un constat posé sur un piège est un faux constat. Le contenu est fictif : organisations inventées, aucune
personne nommée.

La vérité de chaque cas vit sous `banc/verite/<cas>.json`, jamais dans le dossier du cas. Elle porte, pour chaque défaut, sa
classe, sa gravité, sa ligne, le texte planté, le texte sain et les conditions de son retrait. Elle porte aussi les pièges et
les zones hors banc. La version saine du document est le document où chaque texte planté reprend son texte sain. Une zone hors
banc est un passage ambigu de l'auteur : un constat posé dessus ne compte ni comme trouvé, ni comme faux.

Chaque défaut porte aussi sa finesse, `franc` ou `fin`. Un défaut franc se voit à la relecture d'une ligne : un calcul faux sur
la ligne même, 2 nombres qui se contredisent dans une phrase. Un défaut fin ne se prouve qu'en rapprochant 2 passages éloignés,
que la vérité nomme : la ligne du texte planté et ses ancres. Il reste prouvable par le seul texte du document. Ses modèles
sont les 7 défauts que les auteurs avaient laissés sans le vouloir au premier passage. Ce sont un calcul juste sur une hypothèse
que le document contredit, un critère de verdict défini nulle part, un terme hors de l'échelle posée ou une date de chapeau
contredite par le corps.

## Les versions du corpus

Un passage du banc se joue sur un corpus figé : le dossier de travail garde son empreinte, et `bilan` la recopie.

| Corpus | Empreinte | Commit de forge-agents | Défauts | Passage |
|---|---|---|---|---|
| version 1 | `4c960e2483c8` | `22ea0bd` | 60 francs | premier passage, 23/12/2026, skill 1.25.0 : Claude seul 56 sur 60 |
| version 2 | `065d8c494dbc` | `aa223b1` | 29 francs, 31 fins | mesure du 24/12/2026 : Claude seul 51 sur 60, Claude en 2 passes 55 |
| version 3 | `312cbeca977e` | celui qui la porte, skill 1.26.0 | 21 francs, 39 fins, dont 19 manques | à jouer, sur 2 tirages (D-323 (a)) |

La version 2 plante 5 des 7 défauts involontaires du premier passage ; les 2 autres sont corrigés dans leur document (c04 et
c06). Aucun vrai défaut connu ne reste donc hors de la vérité. Sa mesure du 24/12/2026 a lu 5 relectures de Claude neuves : les
défauts fins n'y étaient pas plus durs que les francs, 25 trouvés sur 31 contre 26 sur 29. Seules résistaient les absences, 7
manques trouvés sur 12, et les calculs justes posés sur une hypothèse que le document contredit ailleurs.

La version 3 vise toujours 50 à 70 % pour Claude seul. Elle garde tels quels les 9 défauts que la première passe avait manqués,
garde 18 défauts francs trouvés, et en remplace 31 par des défauts de ces 2 familles ou d'un ordre de difficulté voisin. Pour un
manque, la vérité cite le passage qui rend l'élément nécessaire ou l'annonce. La règle BV-5 s'assouplit pour cela : un défaut
par classe ne laissait qu'un manque par cas. Une version ancienne se relit par `git show <commit>:<chemin>`.

`banc.mjs verifier` juge le corpus par 12 règles, nommées dans chaque constat qu'il rend :

| Règle | Contrôle |
|---|---|
| BV-1 | le corpus porte `cas/`, `verite/` et `attelages.json` |
| BV-2 | 12 cas nommés c01 à c12, chacun avec son seul `document.md` |
| BV-3 | la grille 4 types × 3 auteurs, 1 cas par case |
| BV-4 | l'en-tête de la vérité et l'empreinte SHA-256 du document concordent |
| BV-5 | 5 défauts sur au moins 3 classes, chaque classe présente dans le corpus, les 3 gravités |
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

Chaque cas reçoit 2 tirages indépendants des tiers, dans le même dossier de travail (D-323 (a) du 24/12/2026). Un tirage est un
appel de `trio.mjs relire --objet banc`, qui lance Codex et Gemini ensemble, comme une demande réelle. Les 4 attelages à tiers
combinent les sorties d'un même tirage : l'écart entre 2 attelages ne mesure donc que leur différence. L'écart entre les 2
tirages d'un même attelage mesure le bruit d'un tirage, que la règle de décision lit. Le tirage 2 vit sous
`cas/<cas>/tirage-2/`, avec ses propres arbitrages, et sert les mêmes passes de Claude.

Le Trio avec arbitre neuf forme les mêmes unités que le Trio arbitré par la session (TF-3407). Il reprend toutes les fusions
`rejoint` de cet arbitrage, et seule la décision de l'arbitre les distingue. L'arbitrage de la session est donc dû même quand
l'arbitre neuf juge tous les groupes. Une unité prend le jugement de l'arbitre neuf sur sa cible ; s'il ne juge que l'un des
groupes fondus, elle prend ce jugement, et sinon la décision de la session. Au premier passage, sans ces fusions, l'attelage
comptait 47 doublons.

## Jouer le banc

1. `node scripts/banc.mjs verifier` : le corpus doit rendre PASS.
2. `node scripts/banc.mjs preparer --travail <dossier hors dépôt>` monte un dossier par cas, avec le seul document et la consigne
   de relecture commune.
3. `node scripts/banc.mjs lancer --attelage <nom> --travail <dossier>` joue l'attelage sur chaque cas. Il rend ATTENTE (code 3)
   tant qu'une part de Claude manque, et nomme chaque consigne écrite, chaque fichier attendu et la commande `remise` de chacune.
   La session joue cette commande au moment où elle donne la consigne à un agent Claude neuf, puis rejoue `lancer` quand le
   fichier est écrit. Un fichier se passe aussi par `--reponse-claude`, `--arbitrage` ou `--avis`, avec `--cas`. Pour un attelage
   à tiers, `--tirage 2` joue le second tirage ; sans l'option, c'est le premier.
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

La durée d'une part de Claude est mesurée par le banc (TF-3406). `node scripts/banc.mjs remettre --travail <dossier> --consigne <f>`
horodate la remise de la consigne dans `banc-etat.json`, et le sceau relève l'heure d'écriture du fichier déposé. La durée va de
l'une à l'autre, `source: "mesuree"`. Sans ces 2 heures, elle se dit `estimee` : le champ `duree_s` du fichier s'il existe
(`declaree`), sinon l'écart entre l'écriture de la consigne et celle du fichier. Une remise après le dépôt est refusée. Au premier
passage, chaque agent déclarait lui-même sa durée.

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
(`rejoint`) se fond dans sa cible et prend sa décision : 2 titres pour un même défaut font une seule unité. La consigne
d'arbitrage du banc et celle du parcours le disent en une phrase (TF-3408) : un groupe qui en rejoint un autre ne porte que `n`
et `rejoint`. Au premier passage, 34 fichiers d'arbitrage sur 36 portaient une preuve ou une gravité sur un groupe fondu.

Un douteux se tranche par `--decisions <f.json>`, avec un motif d'au moins 15 caractères :
`{"decisions": [{"constat": "c03:codex#2", "rattache": "D4", "motif": "…"}]}`. Le constat d'un tiers au second tirage porte en plus
`"tirage": 2` : le même identifiant y désigne un autre constat, et sans `tirage` la décision vise le tirage 1 (TF-3445). Une
décision sur une passe de Claude sert les 2 tirages. Le rattachement vaut D1 à D5, P1, P2, H<n>,
`faux` ou `hors_banc`. La sortie de `noter` trace chaque décision appliquée et nomme celles qui ne visent plus aucun constat.
La même voie corrige la note d'une correction : `{"corrections": [{"cas", "attelage", "element", "statut", "motif"}]}`.

Le rapprochement a 3 limites :

- Il juge le lieu, pas le diagnostic : un constat posé sur le bon passage pour une autre raison compte comme trouvé. `noter`
  liste les constats rattachés qui ne citent pas la marque du défaut (`a_revoir`).
- Un vrai défaut de l'auteur, que la vérité ne porte pas, compte comme faux constat tant qu'une décision ne le range pas
  `hors_banc`.
- Les unités se forment par le regroupement de `confronter.mjs`, refait par ses fonctions exportées et contrôlé contre la
  confrontation écrite. Un regroupement imparfait laisse 2 unités sur un même défaut : c'est un doublon, compté à part.

## La règle du démenti au banc

La consigne d'arbitrage du banc porte la règle du parcours, dans ses mots (TF-3451, STR-4). Un constat ne s'écarte que si la source
relue le dément, ou s'il sort de la consigne de relecture. Un constat dont les faits tiennent se retient, et sa réserve dit ce qui est contesté.
Le texte vient de `confronter.mjs`, importé : la mesure juge la règle que l'arbitre lit dans une demande réelle.

Dans `retenus.json`, une unité retenue sous réserve porte `reserve: true`, et une unité écartée par la session porte son `motif`. Un retenu
sous réserve reste un retenu : les comptes d'avant ne changent pas, et le bilan rend à côté ce que les réserves apportent et coûtent.

Un arbitrage se juge à sa remise, par la règle de la version qui le reçoit, puis se scelle. Scellé, il ne se rejuge plus. Un dossier de
travail écrit par la version 1.26.1 se rejoue et se note donc toujours ; ses écartés se comptent sans motif.

## Les indicateurs du bilan

| Indicateur | Définition |
|---|---|
| `rappel` | défauts plantés trouvés par une unité retenue ÷ défauts plantés des cas joués |
| `rappel_ferme` | défauts plantés trouvés par une unité retenue sans réserve ÷ défauts plantés ; `rappel` compte aussi les retenus sous réserve |
| `sous_reserve` | unités retenues sous réserve ; défauts trouvés seulement sous réserve ; faux retenus sous réserve, pièges compris ; pièges mordus seulement sous réserve |
| `ecartes_par_motif` | unités écartées par motif : démenti, hors consigne, par l'arbitre neuf, sans motif (arbitrage remis avant la version 1.27.0) |
| `rappel_brut` | défauts trouvés par un constat rendu, avant l'arbitrage |
| `faux_retenus`, `faux_par_cas` | unités retenues qui ne visent aucun défaut, pièges compris |
| `pieges_mordus` | pièges visés par une unité retenue, sur 2 par cas |
| `vrais_ecartes` | défauts trouvés par un constat et perdus à l'arbitrage |
| `duree_mediane_s` | chemin d'un cas : la plus longue passe de Claude, plus le plus long tiers, plus l'arbitrage |
| `duree_cumulee_mediane_s` | somme des durées de toutes les parts, le prix du cas |
| `correction.part_retiree` | défauts plantés absents de la version corrigée, selon leurs conditions de retrait |
| `correction.regressions` | pièges réécrits, plus les régressions qu'une décision ajoute |

Le bilan donne aussi le rappel par classe, par gravité et par auteur du document. Le rappel d'une classe se rapporte à ses
défauts plantés, puisqu'une classe peut paraître 0, 1 ou 2 fois dans un cas. Le rappel de Claude sur ses propres documents
se lit donc à part. Les écarts entre 2 attelages se calculent sur leurs seuls cas communs : un plan apparié.

## La règle de décision

L'étude du 22/12/2026 propose cette règle : le Trio complet reste la voie par défaut s'il retrouve au moins 10 points de rappel
de plus que Claude et un seul tiers. `bilan` la juge sur les cas communs au Trio, à Claude et Codex et à Claude et Gemini, contre
le meilleur des 2. Sinon, il nomme cet attelage à un seul tiers. Chaque rappel est la moyenne des 2 tirages.

Le bilan rend aussi la valeur de chaque tirage et leur écart, attelage par attelage (`tirages`), et une ligne `<attelage>@t2`
par attelage à tiers. Le verdict n'est prononcé que sur les 12 cas, sans rapprochement douteux non tranché, sur 2 tirages, et
quand l'écart entre attelages dépasse le plus grand écart entre tirages des 3 attelages de la règle. Avant, il reste provisoire
et dit chaque motif ; la lecture dit toujours si l'écart sort du bruit d'un tirage. Le seuil vit dans `banc/attelages.json`
(`regle_de_decision`). Avec 60 défauts plantés, 10 points font 6 défauts.

## Non jugé

- Qu'un agent Claude doté d'outils de fichiers lise la vérité dans le dépôt : sa consigne le lui interdit, rien ne le prouve.
- Une régression hors des pièges : seule la part des lignes saines modifiées la signale.
- La variance des passes de Claude : les 2 tirages ne redonnent que les tiers, sur les mêmes passes de Claude.
- La justesse d'un défaut fin au-delà de sa preuve écrite : la vérité nomme les passages à rapprocher, et seul un passage du
  banc dit si un relecteur soigneux les rapproche.
