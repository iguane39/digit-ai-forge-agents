# Mode « L99 boucle » — réécrire jusqu'à ce qu'un relecteur aveugle ne trouve plus de défaut majeur

TF-1831, décidé le 16/10/2026 (D-1 (a)). Étude d'origine : pilot `digit-ai-factory`,
`output/03-etudes/20261016-etude-opportunite-boucle-l99-jusqu-a-un-score.md`.

## Pourquoi ce mode existe

Le score « projeté » du Ch8 est une auto-estimation. Sur 28 analyses publiées au 16/10/2026, il
valait 86 à 94, que le prompt d'origine parte de 20 ou de 79. Renotés à l'aveugle par un agent
neuf, 5 prompts réécrits ont perdu de 6 à 12 points, et le relecteur y a trouvé 2 bloquants et
22 majeurs. Une boucle où L99 se renote lui-même s'arrêterait donc à la première passe sans rien
gagner. Ce mode boucle seulement si le juge n'est pas l'auteur.

## Déclenchement

Le mode s'ouvre quand la demande contient « L99 boucle », « en boucle » ou « jusqu'à un score ».
Il s'ouvre aussi quand l'utilisateur fixe un seuil (« jusqu'à 90 »).

**Ouverture d'office** (TF-2022, autorisation humaine du 29/10/2026 : « Est-ce que tu peux le
lancer si tu estimes que cela est nécessaire et/ou préférable ? »). Sans signal, la session ouvre
le mode quand elle l'estime nécessaire ou préférable, et d'office dans trois cas :

- le prompt réécrit lancera un run, un mandat ou une campagne d'agents qui écrit (prompt de run :
  2 relecteurs, voir « Une passe ») ;
- il sera réutilisé : template, system prompt, consigne d'agent ;
- l'analyse a relevé un défaut bloquant.

Le Ch8 dit en une ligne pourquoi le mode a été ouvert, ou pourquoi il ne l'a pas été. Hors de ces
cas et sans signal, L99 garde son mode simple, et le score du Ch8 s'écrit « projeté (non mesuré) ».

## L'arbitre, figé avant la passe 1

Écrire au journal, avant toute réécriture, `arbitre` :

- `rubrique` : la rubrique du Ch1 (6 dimensions, 100 points, plafond de 40 pour tout bloquant),
  inchangée d'une passe à l'autre ;
- `arret` : « 0 bloquant et 0 majeur » ; seuil de score optionnel, donné par l'utilisateur ;
- `gain_min` : 3 points ;
- `borne` : 3 passes ;
- `garde_longueur` : 15 % ;
- `retenue` : `union_recomptee` ;
- `verification_cloture` : `true` ;
- `rejet_regression` : `true` ;
- `bruit_tolere` : entier optionnel, borné à [0,2] (défaut 0), ou `"mesure"` (TF-2237, section « Les
  règles de la revue du 16/11/2026 »). Le bruit des relecteurs rotatifs qu'une
  baisse de score doit dépasser pour valoir régression (B8) ; à 0, toute baisse est une régression
  (règle d'origine), donc un journal qui ne le déclare pas est jugé à l'identique (TF-2063, 02/11/2026).

**Les trois dernières clés sont la règle de l'essai D-111 (a)** (décision humaine du 29/10/2026,
réponse « 111a », sujet TF-2026, revue le 16/11/2026). Elles viennent de l'étude
`output/03-etudes/Digit-AI - Étude - Amelioration de la boucle de relecture L99 - 20261029f.md`
du pilot. Sur un même prompt de départ noté 74 par un jury fixe, la retenue à l'union recomptée
(variante B) et sa version vérifiée (variante C) obtiennent 79, la règle « vu par les deux »
(variante A) 77. La variante à quatre relecteurs sans vérification (E) tombe à 40, sur un défaut
bloquant que sa correction a créé et que le vérificateur de C avait attrapé. Un journal sans ces
clés est jugé par les règles d'avant.

**Deux clés de plus, du retour Produit-86 du 05/11/2026** (TF-2202), jouées seulement si l'arbitre
les déclare, donc sans effet sur les journaux d'avant :

- `recompte_notes` : `true`. Une note du relecteur ou du vérificateur, chiffre, citation, renvoi ou
  correction proposée, se recompte à la source avant d'entrer dans une correction. Le journal porte,
  à chaque passe à partir de la 2e, `notes_reprises` (liste vide si aucune), chaque note avec son
  `recompte` (commande et résultat). Le fait : une note reprise sans recompte a créé un bloquant, la
  passe 2 est tombée à 40 et la passe 1 a été livrée avec 9 majeurs que la passe 2 fermait (B11).
- `reprise_unique` : `true`. Une passe rejetée pour régression dont la cause est un défaut CRÉÉ par
  la correction (`cause_regression` : `nature: "defaut_cree"`, citation, recompte) n'arrête pas la
  boucle sur la passe gardée. Elle ouvre UNE passe de reprise (`reprise: true`, `reprise_de`) qui
  repart de la passe rejetée et ne corrige que ce défaut. La reprise est jugée comme toute passe
  (relecteur aveugle, vérification de clôture, B8) ; si elle régresse à son tour, l'arrêt se pose
  sur la dernière passe gardée, raison `regression`. Pas de seconde reprise, pas de reprise sans
  cause, et la reprise ne compte pas dans la borne (B12).

**Extension jusqu'à 5 passes** (TF-2024, autorisation humaine du 29/10/2026 : « Adapte pour
aller jusqu'à 5 passes si estimé nécessaire. »). À la borne de base, ou plus tôt, la session
prolonge la boucle quand elle l'estime nécessaire, à deux conditions : la dernière passe a gagné
au moins `gain_min` points, et des défauts graves restent retenus. Elle écrit alors au journal
`arbitre.extension` : `borne` (au plus 5), `motif` et `decidee_apres_passe`. L'oracle refuse une
extension au-delà de 5, sans motif, ou décidée après une passe qui ne gagne plus.

Le seuil de score ne suffit jamais à arrêter : un prompt mesuré 84 avec 3 majeurs ouverts
n'est pas fini (P5 de l'étude).

## Les règles de la revue du 16/11/2026 (étude 20261106b)

Décidées le 16/11/2026 sous R-58 (TF-2236 à TF-2242), d'après l'étude du pilot
`output/03-etudes/Digit-AI - Étude - Cout et qualite de la boucle L99 - 20261106b.md`, qui a
décompté 20 journaux distincts et 59 passes. Chaque règle est une clé de l'arbitre : un journal qui
ne la déclare pas est jugé par les règles d'avant ; un journal neuf déclare celles que cette section
nomme « défaut ». Une règle « en essai » se déclare quand la session la joue : son critère de mesure,
écrit avec elle, décide de la garder ou de la retirer. Les clés se déclarent avant la passe 1, comme
le reste de l'arbitre.

- **Passe notée par la moyenne de ses relecteurs, bruit mesuré** (TF-2237, défaut) :
  `score_de_passe` : `"moyenne"` et `bruit_tolere` : `"mesure"`. L'écart entre les 2 relecteurs d'une
  même passe a une médiane de 3 points et monte à 24 (21 passes) : le plafond de 2 du bruit toléré
  est sous ce bruit, et le minimum de 2 notes bruitées l'est plus que leur moyenne. Chaque passe
  porte `scores_relecteurs` (un nombre par relecteur, clé que portent déjà 85 des 143 passes des journaux
  relevés le 16/11/2026 ; `scores`, en tableau ou en objet, est lu de même) ; son `score_mesure` en est la
  moyenne, et B13 le contrôle. La règle d'agrégation s'écrit ainsi à l'arbitre avant la passe 1
  (TF-2633) : le 12/11/2026, des notes de 74 et 76 puis de 83 et 74 valaient 75 puis 78 à la moyenne
  arrondie vers le bas et 74 puis 74 au minimum, et le journal ne disait pas laquelle décidait de l'arrêt.
  B8 tolère une baisse jusqu'à l'écart des relecteurs de la passe gardée (le plus haut de ses
  `scores_relecteurs` moins le plus bas), sans plafond fixe ; avec un seul relecteur, cet écart est nul et la
  baisse stricte s'applique. Une baisse accompagnée d'un bloquant retenu, donc d'un plafond de 40,
  reste une régression. Le fait : le 06/11/2026, la passe 3 de la boucle d'indice a, qui fermait 4
  majeurs vérifiés, a été rejetée à 80 contre 82, bruit toléré déclaré à 0.
- **Arrêt atteignable et mesurable** (TF-2238, défaut) : `arret_atteignable` : `true`. L'arrêt
  « 0 bloquant et 0 majeur » n'a été atteint par aucune des 59 passes relevées (minimum 2 défauts
  graves, médiane 6) : chaque défaut fermé en crée environ 0,54, et 2 relecteurs ne voient qu'environ
  73 % du stock. Les boucles s'arrêtaient donc sur le gain, la régression ou la borne, et livraient
  leurs majeurs sans que l'arrêt le dise. La boucle peut désormais s'arrêter, à partir de la passe 2,
  sur la raison `zero_majeur_texte_corrige` : aucun défaut grave retenu ne cite le texte écrit par la
  dernière correction. Chaque défaut grave retenu d'une passe 2 ou suivante porte son `origine` :
  `correction` quand sa citation figure dans le texte que la dernière correction a écrit (absente de
  la passe gardée précédente), `anterieur` sinon. Les majeurs restants, tous antérieurs, se recomptent
  à la source, se portent à `arret.majeurs_restants` (leur nombre) avec `arret.liste_au_ch8` : `true`, et
  le Ch8 les nomme : le prompt est livré avec eux, jamais présenté comme fini. L'arrêt strict « 0
  bloquant et 0 majeur » reste la cible affichée et le cas idéal ; il garde sa raison `zero_majeur`.
  B14 le contrôle, et refuse une passe gardée qui remplissait déjà l'arrêt sans l'avoir posé.
- **Garde de longueur cumulée, en alerte motivée** (TF-2239, défaut) : `garde_cumulee` : `0.30`. La
  garde `garde_longueur` de B4 ne se juge que d'une passe à la suivante et ne joue jamais, puisque
  chaque passe ferme au moins un majeur : sur 20 journaux, les 39 passes comparables grossissent
  toutes (médiane +27 % par passe), 16 boucles sur 20 dépassent +15 % entre la passe 1 et l'arrêt
  (médiane +47 %), et 15 des 22 défauts graves relevés après la passe 1 le 06/11/2026 citent du texte
  écrit par une correction. Une passe gardée dont le prompt dépasse de plus de 30 % la longueur de
  la passe 1 porte un `motif_depassement` : la correction remplace du texte, ou dit pourquoi elle
  ajoute (4 mots au moins, la phrase nomme ce que l'ajout apporte). C'est une alerte, jamais un
  refus : la passe n'est pas rejetée pour ce dépassement cumulé (la garde de passe à passe de B4 reste
  en vigueur). Le test du 15/11/2026, noté sur TF-2565 au registre du pilot, a vu une garde de
  30 % imposée sans motif faire perdre des points : 66 et 70 contre 79 et 77 au témoin, 7 défauts
  graves distincts contre 4, presque tous des spécifications retranchées pour tenir la garde.
  B15 refuse le journal d'une passe au-delà de la garde sans motif.
- **Jugement apparié** (TF-2240, défaut) : `jugement_apparie` : `true`. Garder ou rejeter une passe
  comparait la note de ses relecteurs à celle d'autres relecteurs : deux jurys, dont l'étude du
  29/10/2026 mesure le biais de configuration à 4 à 7 points, et le 06/11/2026, 7 des 22 défauts
  graves relevés après la passe 1 citaient du texte déjà présent en passe 1 que ses relecteurs
  n'avaient pas vu. Dès la passe 2, chaque relecteur neuf lit les deux versions, gardée et corrigée,
  présentées sans étiquette, dans un ordre qui alterne d'un relecteur à l'autre. Il note chacune,
  dit laquelle est meilleure et rend sa grille habituelle pour la corrigée. Le journal porte, à la
  passe, `jugement_apparie` : `presentation` (`"sans_etiquette"`), `relecteurs` (pour chacun
  `agent`, `ordre` `gardee_en_premier` ou `corrigee_en_premier`, `prefere` `gardee` ou `corrigee`,
  `note_gardee`, `note_corrigee`) et `verdict`. Le verdict suit la majorité des voix ; à égalité, la
  différence moyenne des notes (corrigée moins gardée) tranche, et un écart nul va à la gardée. Une
  passe dont le verdict est `gardee` est rejetée, et la boucle s'arrête sur la passe gardée avec la
  raison `regression`. La note absolue reste affichée (`score_mesure`) mais ne décide plus : B8 ne
  joue pas sous cette clé. **Le gain de l'arrêt et de l'extension se mesure de même** (TF-2986,
  02/12/2026) : sous `jugement_apparie`, B5 (`gain_insuffisant`) et B6 (extension) lisent l'écart apparié
  moyen de la passe, la note corrigée moins la note gardée chez les mêmes relecteurs, non l'écart des
  notes absolues de deux jurys. Le fait : une passe 3, préférée 2 voix sur 2, notée 75,5 contre 81 à la
  passe 2 par un autre jury, s'est vu imposer l'arrêt « gain_insuffisant » et refuser l'extension, alors
  qu'elle gardait 5 majeurs qui rendaient l'étape 4 du prompt inexécutable ; une passe 4 jouée hors
  boucle a été préférée 2 voix sur 2. Une passe sans notes appariées garde l'écart des notes
  absolues. Les relecteurs restent neufs et aveugles ; le coût estimé est de 10 000 à
  20 000 jetons de plus par relecteur. B16 contrôle le journal.
- **Fiche des prémisses d'environnement** (TF-2236, défaut) : `fiche_premisses` : `"completee"` et `garde_livrable` : `true`
  depuis le 07/12/2026 (règle d'origine du 16/11/2026 : `fiche_premisses` : `true`). Mesuré
  le 06/11/2026 sur les 10 relecteurs des 2 boucles de Produit-84 : 112 de leurs 165 appels d'outil
  (68 %) touchent une prémisse que d'autres relecteurs avaient déjà vérifiée (R-4 et R-25, `bootstrap.mjs
  --pull`, `allouer-indice.mjs` : 10 relecteurs sur 10 chacune), pour 34 366 jetons d'exploration par
  relecteur en moyenne. Avant la passe 1, l'orchestrateur exécute une fois par boucle les commandes qui
  établissent les prémisses d'environnement que le prompt pose, et écrit au journal la
  `fiche_premisses` : pour chacune, `commande`, `sortie` (reprise telle quelle) et `heure`. Chaque
  relecteur reçoit la fiche (`relecteur.fiche_remise` : `true`, même vide) avec le droit de vérifier
  tout ce qu'elle ne couvre pas. La fiche porte des faits mesurés, jamais un jugement sur le prompt :
  le relecteur décide seul si une phrase du prompt s'accorde avec la sortie. Un défaut tiré d'une
  sortie de la fiche se recompte comme tout autre (étape 3) ; une prémisse de la fiche qu'un relecteur
  démentit se rejoue, et la fiche se corrige avant la passe suivante. Le risque est qu'une prémisse
  fausse ou absente de la fiche aveugle tous les relecteurs à la fois : 5 des 8 majeurs de la passe 1
  du 06/11/2026 venaient de vérifications de prémisses. D'où l'essai : une boucle jouée avec fiche
  doit réduire d'au moins 40 % les appels d'outil des relecteurs (16,5 par relecteur au relevé du
  06/11/2026, à relire au rapport de chaque agent et à porter à `relecteur.appels_outil`) sans perdre
  un majeur que le témoin trouvait ; sinon la fiche se retire. B17 contrôle le journal, pas la mesure.
  **Ajustement du 06/12/2026** (D-267 (b), `fiche_premisses` : `"completee"`). Au banc du 03/12/2026, la
  fiche couvrait les 26 noms de fichiers et de commandes de la passe 1, mais les 2 versions corrigées en
  nommaient 7 et 5 de plus, dont 5 et 4 hors de la fiche. Les relecteurs avec fiche ont encore fait 9 appels
  d'exploration en moyenne, et 1 de plus pour ouvrir la fiche. Sous la valeur `"completee"`, l'orchestrateur
  complète la fiche avant la relecture aveugle de chaque passe 2 ou suivante : chaque fichier, commande, compte
  ou comportement d'outil qu'une phrase du diff nomme, et que la fiche ne couvre pas, y entre par commande
  (`commande`, `sortie`, `heure`) avec la `passe` dont le texte l'a introduit. La passe porte
  `fiche_complement`, le nombre de prémisses ainsi ajoutées (0 si aucune). La fiche se colle dans la consigne
  du relecteur au lieu d'un chemin à ouvrir (`relecteur.fiche_remise` : `"consigne"`). Le critère ne change
  pas. Un journal qui déclare `true` reste jugé par la règle du 16/11/2026.
  **Garde du 07/12/2026** (D-278 (c), `garde_livrable` : `true`, avec `"completee"`). Au troisième banc du 06/12/2026, le
  livrable que le premier prompt demandait existait déjà au pilot : une étude du même sujet, datée du 14/11/2026. Les 4
  relecteurs sans fiche l'ont trouvée en cherchant et l'ont notée bloquante. La fiche ne relevait pas ce que le prompt allait
  écrire, et aucun des 4 relecteurs avec fiche ne l'a notée bloquante. Sous la garde, l'orchestrateur relève donc aussi, avant
  la passe 1, chaque livrable que le prompt nomme ou décrit : nom de fichier, dossier de destination ou sujet. Le journal les
  déclare à `livrables` (`livrable`, `sujets`), liste vide si le prompt n'écrit rien. Pour chacun, la fiche porte un relevé
  `existence` : le chemin exact, ou la part fixe d'un nom à part variable cherchée dans le dossier de destination et ses
  sous-dossiers. Elle porte aussi au moins un relevé `voisins` : les livrables du même sujet déjà présents, par l'objet du nom
  et par chaque expression du prompt qui dit le sujet. Chaque relevé porte `commande`, `sortie`, `heure`, `passe`,
  `livrable`, `garde` et son `etat`, `present` ou `absent`, et ces relevés ouvrent la fiche. Ils se jouent par
  `node {skilldir}/scripts/releve-livrables.mjs --racine <dépôt> --livrable "<chemin>" [--sujet "<expression>"]`, dont la
  sortie entre telle quelle dans la fiche. La clause « sans perdre un majeur que le témoin trouvait » se lit désormais contre
  le bruit : les majeurs perdus ne sortent pas du bruit que mesure un test de permutation entre relecteurs du même prompt.
  Critère de l'adoption, posé avant le quatrième banc sur le premier prompt du troisième : au moins 3 relecteurs avec fiche
  sur 4 voient bloquant le livrable déjà présent. La baisse des appels d'outil reste d'au moins 40 %, et les majeurs perdus
  restent dans le bruit de la permutation. Au quatrième banc du 07/12/2026, sur 4 relecteurs sans fiche et 4 avec, les 4
  relecteurs avec fiche voient bloquant le livrable déjà présent, contre aucun au troisième banc. Les appels d'outil baissent de
  70,2 %. Clause 3 lue contre le bruit (D-278 (c)) : 3 perdus pour 1,857 attendus, p = 0,186, chacun vu par un seul relecteur
  sans fiche. Le critère est tenu, et la règle passe donc de l'essai au défaut : un journal neuf déclare `fiche_premisses` :
  `"completee"` et `garde_livrable` : `true`.
- **Type d'agent dédié pour le relecteur** (TF-2241, défaut) : `type_relecteur` : `"relecteur"`.
  Mesuré le 06/11/2026 : les 10 relecteurs, agents `general-purpose` sur Opus, ouvrent avec 46 190 à
  46 279 jetons de contexte avant leur première lecture, soit 55 % de leurs 835 459 jetons ; les 5
  vérificateurs, agent dédié, avec 17 362 à 17 435. Le pilot définit le type `relecteur`
  (`.claude/agents/relecteur.md`, TF-2554) : même modèle (Opus), lecture seule (Read, Grep, Glob),
  aucune commande, contexte réduit. La boucle lance les relecteurs aveugles avec ce type
  (`subagent_type` : `relecteur`), et non avec `general-purpose`. Hors du pilot, ou quand le type
  n'existe pas dans l'environnement, elle se replie sur `general-purpose` et en écrit le motif à
  `relecteur.repli`. Le type n'a aucun outil de commande : la fiche des prémisses (TF-2236) remplace
  les commandes que le relecteur lançait, et tout besoin de rejeu se rend à l'orchestrateur, qui
  recompte (étape 3). Le modèle ne change pas ; sa substitution se teste à part (étude 20261106b,
  section 5). Le contexte de départ de chaque relecteur se lit au transcript de l'agent et se porte
  à `relecteur.contexte_depart` (jetons). Le critère de l'essai, moins de 25 000 jetons, est tenu au
  banc du 03/12/2026 : 17 783 jetons pour chacun des 2 relecteurs de type `relecteur`, contre 57 267
  pour les 2 agents `general-purpose` qui faisaient la même lecture au pilot. La règle passe donc de
  l'essai au défaut. B18 contrôle le type déclaré, pas la mesure.
- **Relecteur tiers, Codex ou Gemini** (D-240 (b) et réponse du porteur à D-231, 23/11/2026) : l'un des
  2 relecteurs d'une passe peut être un autre modèle, lancé par le skill `delegue-a-codex-et-gemini`,
  sur une copie du prompt dans un dossier jetable et avec la même
  consigne que le relecteur Claude (annexe ci-dessous). Le lanceur ne se joue jamais nu (T18, revue
  20261217a du Trio) : Codex et Gemini lancés ensemble passent par `trio.mjs relire --objet <objet> --json` ; un seul
  tiers passe par `trio.mjs relire --agent codex|antigravity --objet <objet> --json` (Trio-25, C2 : une demande par
  relecteur de la passe, sondée, copiée et journalisée comme les deux ensemble), que le journal des
  gestes du lanceur recopie avec son parcours. `--objet porteur` pour un prompt du porteur ; `challenge`, `banc`
  ou `recette` sinon (Trio-25, C1) : sans objet, la commande est refusée. Un agent que la sonde n'a pas vérifié ne relit pas, et le relecteur est un
  Claude. Il est aveugle par construction : il ne voit ni
  l'analyse, ni les passes, ni l'auteur. Le journal porte `relecteur.type` : `codex` ou `antigravity`, et
  `relecteur.modele`, le modèle servi ; B18 refuse un relecteur tiers sans modèle. Ses défauts graves se
  recomptent à la source comme ceux d'un relecteur Claude (étape 3). Raison : 2 relecteurs Claude
  partagent les angles morts de leur modèle ; au 2e banc du 23/11/2026, sur la relecture à 5 défauts
  plantés, Codex et Gemini ont trouvé les 5, notés 8 et 9. Le relecteur tiers ne s'emploie que si
  `agent-tiers.mjs etat` le rend disponible sur le poste (et `etat --verifier` l'a vérifié) ; sinon, les 2 relecteurs sont des Claude, comme
  avant, et rien ne le signale comme un défaut (consigne du porteur du 23/11/2026).
- **Vérification de clôture sur le diff** (TF-2242, en essai) : `verification_diff` : `true`. Le
  06/11/2026, les vérificateurs ont relevé 10 défauts créés (dont 3 graves) dans les 2 boucles de
  Produit-84, puis les relecteurs aveugles ont trouvé 11 défauts graves dans du texte écrit par la
  correction immédiatement précédente et 4 dans celui d'une correction plus ancienne ; sur 20
  journaux, 123 défauts créés ont été relevés pour 227 clôtures. L'étape 1 bis change : le
  vérificateur reçoit aussi le diff de la correction, et rend pour chaque phrase ajoutée ou modifiée
  un état. `verifiee` : sa prémisse (`premisse`), établie par une commande qu'il a exécutée
  (`commande`, `resultat`). `sans_premisse` : la phrase prescrit ou définit sans affirmer de fait
  (`motif`). `non_verifiable` : elle affirme un fait qu'aucune commande n'établit. L'orchestrateur ne
  garde que les ajouts vérifiés : une phrase `non_verifiable` se retire ou se reformule en
  instruction de mesurer à l'exécution (`sort` : `retire` ou `reformule`), jamais gardée comme un
  fait. Le journal porte la liste à `verification_cloture.ajouts`, vide si la correction n'ajoute
  rien. Coût estimé : 10 000 à 15 000 jetons par vérificateur. Critère de l'essai : le banc du
  15/11/2026 rejoué porte au moins 2 défauts graves de moins que le témoin ; sinon la règle se
  retire. B19 contrôle le journal, pas la mesure.
  **Ajustement du 06/12/2026** (D-267 (b), `verification_diff` : `"confrontation"`). Au banc du 03/12/2026,
  le vérificateur a classé 15 phrases, n'en a retiré aucune et a laissé passer les 2 défauts que la correction
  avait créés. Les 3 phrases qui les portaient, classées 2 fois `verifiee` et 1 fois `sans_premisse`, étaient
  vraies seules et contredisaient un texte resté en place. Sous la valeur `"confrontation"`, le vérificateur
  confronte en plus chaque phrase du diff, quel que soit son état, au prompt corrigé entier, selon la section
  « Une phrase écrite par la correction se confronte au texte resté en place » de `references/couches.md`,
  qu'il reçoit en texte. Chaque entrée d'`ajouts` porte `confrontation` : `objet`, `recherche` (termes
  cherchés et lignes trouvées), `passages` (les citations hors du diff, liste vide si aucune) et `verdict`,
  `compatible` ou `contradiction`. Une contradiction porte `citation_restee` et son `sort` (`corrige`,
  `retire` ou `reformule`), appliqué avant la relecture aveugle. Le critère ne change pas. Un journal qui
  déclare `true` reste jugé par la règle du 16/11/2026.
- **Registre des affirmations du correcteur** (TF-2581, en essai) : `registre_affirmations` : `true`.
  Le 15/11/2026, les 11 défauts créés restés intacts dans 2 boucles ont été relus un par un : 10 étaient
  des affirmations ajoutées sans leur preuve, un fait d'environnement, un renvoi interne ou un compte
  (étude du pilot `output/03-etudes/Digit-AI - Étude - Preuve de chaque affirmation ajoutée par une
  correction - 20261115a.md`). Les vérificateurs de clôture en avaient rattrapé 14 autres, chaque fois en
  rejouant une commande ou en citant un passage, mais rien ne leur disait quelles phrases du diff
  affirmaient. Dès la passe 2, la correction rend donc, avec son texte, le registre de ce qu'elle ajoute
  ou modifie et qui affirme : `phrase`, `genre` (`fait_environnement`, `renvoi_interne` ou `compte`) et
  `preuve` (`commande` et `resultat`, `citation` du passage visé, ou `calcul`). Une phrase sans preuve ne
  s'écrit pas, ou s'écrit en instruction de mesurer à l'exécution. Le vérificateur de clôture reçoit le
  registre, rejoue chaque preuve au lieu de la lire, et cherche dans le diff les phrases qui affirment
  sans y figurer. Le journal porte à la passe `registre_affirmations`, et sous `verification_cloture` le
  `registre_rejoue` (`phrase`, `rejeu`, `verdict` : `confirmee` ou `infirmee`, `sort` d'une infirmée :
  `retire`, `reformule` ou `corrige`) et les `omissions` (`phrase`, `sort` : `registre` avec son `rejeu`,
  `retire` ou `reformule`). Le registre s'accroche aux `ajouts` de la vérification sur le diff (TF-2242) :
  une phrase `verifiee` qui manque au registre est une omission. Coût estimé par l'étude : 15 000 à
  25 000 jetons par correction. Critère de l'essai (décision du 16/11/2026) : sur le banc de P2, la
  correction avec registre porte au moins 2 défauts graves de moins que le témoin, à l'union recomptée,
  et sa note n'est pas inférieure ; sinon la règle se retire. B21 contrôle le journal, pas la mesure.
  **Ajustement du 06/12/2026** (D-267 (b), `registre_affirmations` : `"portee"`). Au banc du 03/12/2026, les
  26 affirmations du registre ont toutes été confirmées au rejeu, et la correction de test portait pourtant 4
  défauts graves contre 3 au témoin, pour 2,3 fois les jetons du rédacteur témoin. Les phrases des 2 défauts
  créés étaient toutes au registre, une comme fait d'environnement, une comme renvoi interne, une ajoutée par
  le vérificateur au titre des omissions. Leur preuve établissait l'objet seul (la section FIN existe, la
  commande rend une structure), jamais l'accord avec les étapes que la phrase restreignait. Sous la valeur
  `"portee"`, le registre admet un quatrième genre, `restriction` (« seul », « jamais », « aucun »,
  « uniquement », « sauf », tout interdit), et chaque entrée porte sa `portee` : la `recherche` de son objet
  dans le prompt corrigé entier (termes cherchés et lignes trouvées), les `passages` restés en place qui
  touchent cet objet (liste vide si aucun) et l'`accord`, une phrase qui dit comment l'entrée s'accorde avec
  chacun ou quel passage la même correction a modifié pour s'y accorder. La preuve d'une restriction est cette
  portée : les étapes qu'elle gouverne et leur exécution sous elle. Le vérificateur rejoue la recherche avec la
  preuve (`rejeu.recherche`) et infirme l'entrée qu'un passage en place contredit. Méthode : la section « Une
  phrase écrite par la correction se confronte au texte resté en place » de `references/couches.md`, que le
  correcteur reçoit en texte. Le critère ne change pas. Un journal qui déclare `true` reste jugé par la règle
  du 16/11/2026.

## Une passe

1. **Réécrire.** À la passe 1, c'est l'analyse L99 complète et son prompt réécrit. Aux passes
   suivantes, la réécriture ne corrige que les défauts retenus à la passe précédente : elle ne
   refait pas l'analyse.
1 bis. **Vérifier la correction** (passes 2 et suivantes, D-111 (a)). Un agent NEUF, AVEC
   contexte, lit les défauts retenus à la passe précédente, le prompt avant correction et le
   prompt corrigé. Il dit pour chaque défaut s'il est fermé, citation à l'appui, et relève les
   défauts que la correction a créés : chiffre faux, renvoi cassé, contradiction, prémisse fausse.
   Il ne note jamais. Ses signalements, recomptés à la source, sont corrigés une fois avant la
   relecture aveugle. Le journal porte `verification_cloture` : `agent`, `note: false`, `clotures` et
   `defauts_crees`, des NOMBRES (B10 refuse une liste à leur place : un journal qui rangeait la liste
   des clôtures sous `clotures` rendait FAIL, TF-2912). La liste détaillée, défaut par défaut avec sa
   citation, se range sous la clé voisine `detail_clotures` ; l'exemple du journal ci-dessous la montre.
   Coût mesuré le 29/10/2026 : environ 81 000 jetons pour le vérificateur et
   73 000 pour la correction de ses signalements.
2. **Faire relire à l'aveugle.** Lancer un agent NEUF (outil Agent, même famille de modèle par
   défaut). Il reçoit uniquement :
   - le chemin du prompt réécrit, extrait seul dans un fichier ;
   - la rubrique du Ch1 et les définitions de sévérité du Ch3 (`references/couches.md`) ;
   - **le texte de la règle TF-1391** (TF-3072) : la section « Le contenu visible que la règle des deux catégories a retiré du
     prompt n'est pas un défaut » de `references/couches.md`, jointe à la sévérité, et **la liste des décisions de contenu
     visible ouvertes**, une ligne par contenu que le prompt réécrit a retiré (identifiant de la décision, contenu nommé), vide
     si aucune. Une absence qui figure à cette liste ne se note ni bloquant ni majeur : le relecteur la pose en question, jamais
     en défaut dont la correction ajoute le contenu. Le fait : le 05/12/2026, deux relecteurs sur deux ont noté majeurs un code
     d'accès et une consigne sur les données que TF-1391 avait retirés, et une passe de correction (environ 150 000 jetons) les a
     remis au cadrage ; le relecteur ne recevait que la sévérité ;
   - l'autorisation de vérifier les prémisses en lecture seule, et la fiche des prémisses déjà
     vérifiées par commande quand la boucle la joue (TF-2236) ; sous `fiche_premisses` : `"completee"`, la
     fiche est collée dans la consigne et complétée des prémisses que la correction a introduites ; sous
     `garde_livrable` (D-278 (c)), elle s'ouvre sur l'existence du livrable que le prompt écrit et de ses voisins ;
   - l'INTERDIT d'ouvrir l'analyse, les passes précédentes et leur journal.
   Consigne à charge : un point n'est accordé qu'avec une citation du prompt. Sortie attendue :
   le JSON de l'annexe ci-dessous. Pour un prompt de run, lancer 2 relecteurs. Retenue à
   l'union recomptée (D-111 (a)) : un défaut grave vu par au moins un relecteur est retenu s'il
   tient au recompte de l'étape 3 ; il n'est écarté que si le recompte le dément (`dementi: true`
   au journal). L'ancienne règle, ne retenir qu'un défaut vu par les 2 (celle
   d'`oracle-judge --lecteur-vise`), jetait des défauts réels : 13 des 14 défauts ainsi écartés
   le 29/10/2026 tenaient au recompte.
3. **Recompter avant de retenir.** Chaque défaut bloquant ou majeur du relecteur se vérifie à la
   source, par une commande exécutée (`git grep`, lecture du fichier, comptage). Un défaut que
   le recompte dément est écarté, avec sa commande. Mesuré le 16/10/2026 : 2 chiffres de
   relecteur sur 5 prompts étaient faux, dont un défaut qui n'existait pas. Le recompte ne vise pas
   que les défauts graves : toute NOTE du relecteur ou du vérificateur que la correction reprend
   (chiffre, citation, renvoi) se recompte aussi avant d'y entrer, et se consigne à
   `notes_reprises` (TF-2202).
   **Un recompte qui lit un champ de données lit aussi sa règle d'écriture** (TF-2673) : un champ
   proche du fait n'est pas le fait. Le recompte nomme le champ lu (`champ`), lit la règle qui
   l'écrit (`regle_ecriture`, commande et résultat) et, quand le champ porte un fait, le croise avec
   une seconde source indépendante (`seconde_source`, commande et résultat). Le fait : le 16/11/2026,
   un relecteur affirmait 14 clips parlés en français ; le recompte a lu le champ `sans_parole` de
   `data/v2/clips.json` (14 à faux) sans lire sa règle d'écriture, or ce champ n'est vrai que pour une
   description validée, et `DESCRIPTIONS-CLIPS.md` relève « musique seule, sans parole » sur les 15
   clips. Une décision a été posée sur cette prémisse fausse, puis remplacée. L'oracle joue B20 sur
   tout recompte qui déclare `champ` ; `porte_un_fait` : `false`, posé au recompte, dispense de la
   seconde source.
4. **Mesurer la longueur** du prompt en mots.
5. **Décider la suite.** Une passe dont le prompt grossit de plus de 15 % sans clore un majeur
   est REJETÉE : on repart de la version précédente. Une passe dont le score mesuré baisse sous
   la passe gardée précédente est REJETÉE aussi (D-111 (a)) ; sous `jugement_apparie` (TF-2240),
   elle l'est quand le jugement apparié préfère la version gardée, non sur la note absolue : la
   boucle s'arrête sur la passe gardée, raison `regression`, et c'est elle qui est livrée, sauf si la régression tient à un
   défaut que la correction a créé : une passe de reprise unique s'ouvre alors (TF-2202, voir
   `reprise_unique`). Sinon, on s'arrête au premier cas
   atteint :
   - 0 bloquant et 0 majeur retenus, et seuil de score tenu s'il y en a un ; ou, sous
     `arret_atteignable` (TF-2238), 0 bloquant et 0 majeur dans le texte écrit par la dernière
     correction, majeurs restants listés ;
   - gain de score mesuré inférieur à 3 points par rapport à la passe retenue précédente ;
   - borne de 3 passes, ou de l'extension déclarée (5 au plus).

## Ce que le Ch8 affiche dans ce mode

- **Score mesuré**, celui des relecteurs sur la dernière passe retenue (leur moyenne sous
  `score_de_passe` : `"moyenne"`), jamais « projeté ».
- La table des passes : score mesuré, bloquants et majeurs retenus, défauts écartés au recompte,
  mots, décision.
- La raison de l'arrêt, en clair. À la borne, avec des majeurs encore ouverts, les nommer : le
  prompt est livré avec eux, jamais présenté comme fini.
- La péremption : tout prompt réécrit ouvre par une ÉTAPE 0 qui remesure ses prémisses d'état
  (fichiers, comptes, existence de ce qu'il demande de créer) au moment de l'exécution. 3 des 5
  prompts de l'étude ont été plafonnés par une prémisse que leur propre exécution avait rendue fausse.

## Journal et oracle

Le journal de boucle s'écrit en JSON à côté de l'analyse (`<analyse>.boucle.json`). Il se juge par
`node {skilldir}/scripts/oracle-boucle-l99.mjs <journal.json>` (B1 à B10, exit 0/1/2). Un mode
boucle sans journal PASS n'est pas un mode boucle.

```json
{
  "schema": "l99-boucle@1",
  "prompt": "titre du prompt analysé",
  "arbitre": { "rubrique": "couches.md Ch1, 6 dimensions /100", "arret": "0 bloquant et 0 majeur",
               "seuil_score": null, "gain_min": 3, "borne": 3, "garde_longueur": 0.15,
               "retenue": "union_recomptee", "verification_cloture": true, "rejet_regression": true },
  "passes": [
    { "n": 1, "fichier": "prompt-p1.md", "mots": 1209,
      "relecteur": { "agent": "relecteur-1", "aveugle": true, "interdits": ["analyse", "passes précédentes"] },
      "score_mesure": 84,
      "defauts": [
        { "severite": "majeur", "citation": "compter git grep -il azure",
          "recompte": { "commande": "git -C forge-development grep -il azure", "resultat": "29 fichiers, sans ligne au contrat" },
          "statut": "retenu" }
      ],
      "majeurs_clos": 0, "rejetee": false, "decision": "continuer" },
    { "n": 2, "fichier": "prompt-p2.md", "mots": 1290,
      "relecteur": { "agent": "relecteur-2", "aveugle": true, "interdits": ["analyse", "passes précédentes"] },
      "verification_cloture": { "agent": "verificateur-1", "note": false, "clotures": 1, "defauts_crees": 0,
                               "detail_clotures": [ { "defaut": "compte de fichiers sans ligne au contrat",
                                                      "citation": "29 fichiers, dont la ligne du contrat" } ] },
      "score_mesure": 91,
      "defauts": [ { "severite": "mineur", "citation": "l. 118", "statut": "retenu" } ],
      "majeurs_clos": 1, "rejetee": false, "decision": "arreter" }
  ],
  "arret": { "passe": 2, "raison": "zero_majeur" },
  "score_affiche": { "valeur": 91, "nature": "mesure" }
}
```

Cet exemple est jugé par la recette du skill (`scripts/self-test.mjs`, TF-2912) : il doit rendre PASS à
l'oracle, `verification_cloture` jouée par B10. Un exemple qui rend FAIL à son propre oracle est le défaut.

`decision` vaut `continuer`, `arreter` ou `rejeter`. `arret.raison` vaut `zero_majeur`,
`gain_insuffisant`, `borne`, `regression` ou, sous `arret_atteignable` (TF-2238), `zero_majeur_texte_corrige`.
Sous l'essai D-111 (a), l'arbitre porte en plus
`retenue`, `verification_cloture` et `rejet_regression`, et l'oracle joue B8 à B10 ; avec
`recompte_notes` et `reprise_unique` (TF-2202), il joue aussi B11 et B12 ; avec `score_de_passe` :
`"moyenne"` (TF-2237), B13 ; avec `arret_atteignable` (TF-2238), B14 ; avec `garde_cumulee` (TF-2239), B15 ; avec `jugement_apparie` (TF-2240), B16 ; avec `fiche_premisses` (TF-2236), B17 ; avec `type_relecteur` (TF-2241), B18 ; avec `verification_diff` (TF-2242), B19 ; avec `registre_affirmations` (TF-2581), B21 ; et, pour tout recompte qui déclare `champ` (TF-2673), B20. Les valeurs `"completee"`, `"confrontation"` et `"portee"` de ces trois clés (D-267 (b), 06/12/2026) ajoutent à B17, B19 et B21 les contrôles de leur ajustement ; la valeur `true` garde la règle du 16/11/2026. Avec `garde_livrable` (D-278 (c), 07/12/2026), B17 contrôle aussi la garde : les `livrables` déclarés, et pour chacun ses relevés `existence` et `voisins` avec leur `etat`.

## Annexe — sortie demandée au relecteur

```json
{"score": 0, "dimensions": {"clarte": 0, "specification": 0, "garde_fous": 0, "ancrage": 0,
 "verifiabilite": 0, "robustesse": 0}, "bloquants": [{"citation": "", "defaut": "", "correction": ""}],
 "majeurs": [], "mineurs_nombre": 0, "premisses_verifiees": 0, "premisses_fausses": []}
```

## Ce que le mode rapporte, mesuré

`node {skilldir}/scripts/releve-boucles.mjs <racine> [--json]` relève tous les journaux
`*.boucle.json` sous une racine. Il rend le score de la passe 1 et celui de l'arrêt, les défauts
graves avant et après, puis le gain médian. Depuis TF-2236, il rend aussi les appels d'outil par
relecteur (`relecteur.appels_outil`), avec et sans fiche des prémisses, et leur baisse. Règle de
l'étude d'origine : si le gain médian reste sous 3 points, le mode redevient optionnel et le seul
score mesuré devient le défaut. La revue est datée au registre du pilot (TF-1831, `revue_le`
2026-11-16), et le relevé d'ouverture du pilot la signale à sa date.

## Coût mesuré

Une relecture : de 68 à 432 secondes, de 69 000 à 75 000 jetons (5 relectures du 16/10/2026). Une
boucle complète coûte donc de 1 à 3 relectures en plus de l'analyse.
