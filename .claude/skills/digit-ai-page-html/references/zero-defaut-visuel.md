# Zéro défaut visuel — checklist canonique V1–V30

**Liste unique pour toute la forge.** Les skills livrables (`digit-ai-pptx`, `digit-ai-fiches-html`,
`digit-ai-schemas`, et ce socle) **référencent cette liste sans la redéfinir**. Un défaut ajouté ici
vaut partout. Aucun livrable visuel ne part avec un défaut V1–V9 ouvert.

## La liste

**Comment lire ce tableau.** Une ligne par défaut, dans l'ordre de leur numérotation — qui est
celui de leur apparition, jamais celui de leur gravité. La colonne « critère » est **binaire** :
elle se lit réussi/raté, sans nuance à négocier. La colonne « vérification » dit **qui juge** :
*Mesuré* quand un script rend un verdict (et le nom du script est donné), *Visuel* quand la
décision reste à l'œil sur les PNG produits. Les entrées en gras sont celles nées d'un défaut
**payé sur un livrable servi** ; chacune a son paragraphe plus bas, qui raconte le fait.

| # | Défaut | Critère binaire (réussi/raté) | Vérification |
|---|---|---|---|
| V1 | Texte ou élément qui sort de son cadre / de la page | Aucun débordement horizontal du document ; aucun contenu hors de la zone de son conteneur | **Mesuré** — `render_page.py` (scrollWidth vs clientWidth, bounding boxes vs viewport). **Exception, étroite et comptée** (TF-1992, RA-2 du lot Produit-85 20261024a) : la bande de sommaire à défilement horizontal que L25 prescrit (« bande repliable sur mobile ») n'est pas un débordement. Un élément au-delà de la fenêtre, contenu par un conteneur `overflow-x: auto\|scroll` qui tient lui-même dans la fenêtre ET qui vit dans un sommaire déclaré (`nav.toc`, `nav[aria-label^=Sommaire]`, `[role=tablist]`, les sélecteurs de `sommaire_perdu` et de L25), n'est plus compté ; il l'est au **non-mesure** (`unmeasured`, avec son nombre). La même bande hors sommaire, un tableau ou une grille restent accusés — fixtures `v1-bande-sommaire-defilante.html` (0 constat, 4 avant) et `v1-bande-defilante-hors-sommaire.html` (4, inchangé). Avant : un produit contournait V1 par `flex-wrap`, c'est-à-dire en défaisant le geste de L25. **Seconde exception, même forme** (TF-3158, 07/12/2026) : une sous-navigation `<nav aria-label>` ou `<nav aria-labelledby>` (repère nommé) à `overflow-x: auto\|scroll` qui tient dans la fenêtre n'est pas un débordement ; ses liens qui sortent de la fenêtre sont comptés au `unmeasured`. Fixtures `v1-sous-navigation-defilante.html` (0 constat, 8 avant, à 390 px) et `v1-sous-navigation-sans-defilement.html` (9 : sans conteneur défilant, le débordement est réel) |
| V2 | Texte illisible — clair sur fond clair, sombre sur sombre | Ratio de contraste **≥ 4.5:1** (WCAG AA) pour le texte courant ; ≥ 3:1 pour le texte large (≥ 24px, ou ≥ 18.66px gras) | **Mesuré** — `render_page.py` (couleur effective vs fond effectif, formule WCAG). Un texte SVG (`<text>`, `<tspan>`) se juge sur son `fill` contre la forme remplie posée dessous dans son groupe, ou à défaut contre la page sous le `<svg>` ; un `fill` en `url(...)` est déclaré non mesuré (TF-1368). **La page se mesure reposée (TF-2707, TF-2700)** : une animation finie (entrée, fondu, délai compris) est menée à son terme avant toute mesure ; le ratio sous seuil d'un texte qu'une animation **infinie** fait varier (lui, un ancêtre, ou la forme sous lui, par `opacity`, une couleur, `fill`, `filter`…) est rangé au **non jugé** avec la propriété animée, jamais en bloquant — ce texte n'a pas d'état de repos ; ce qu'aucune animation ne fait varier reste jugé |
| V3 | Éléments non alignés | Les éléments frères d'un même groupe partagent leur bord d'alignement (écart ≤ 2px) | **Mesuré (avertissement)** — `render_page.py` ; l'arbitrage final reste visuel (un décalage peut être voulu) |
| V4 | Éléments qui se chevauchent | Zéro intersection non voulue de bounding boxes entre éléments frères | **Mesuré** — `render_page.py` (intersections significatives) ; **des scènes empilées** que l'animation montre une à une par l'opacité (boucle infinie) ne se jugent pas entre elles (racines animées différentes) : le compte des paires non jugées se dit au `non_juge` (TF-2706), deux éléments d'une même scène restent jugés ; les superpositions voulues se déclarent via `data-overlap-ok="<id de l'élément recouvert>"` — une **paire**, pas un interrupteur (TF-1146). La forme nue exempte encore l'élément entier, mais elle est **recensée** (famille `overlap_en_bloc`, avertissement). Une étiquette déclarée de sa marque (`data-etiquette-de`, `.etiquette-marque`) et **contenue** dans son rectangle n'est pas un chevauchement (RT-124). Une **liaison** SVG (`line`, `polyline`, `path` sans remplissage, à marqueur de flèche ou accrochée à deux boîtes) se juge par son **tracé** échantillonné tous les 2 px, plus par sa boîte englobante : elle ne traverse aucune boîte qui n'est ni son départ ni son arrivée, ne court pas sur une autre liaison au-delà de 24 px, et ne barre aucun texte ; une grille ou un axe de graphique n'est pas une liaison (TF-1369). Un **texte de premier niveau** d'un `<svg>` est aussi comparé à chaque `<text>` descendant d'un **groupe `<g>` frère sans `<title>`**, boîte contre boîte, au même seuil (10 % du plus petit des deux textes) : un libellé court recouvert par un texte long ne pesait pas 10 % du groupe entier et passait (TF-1891) ; remède : déplacer le texte, ou `data-overlap-ok="<id du libellé>"` sur le texte de premier niveau |
| V5 | Flèches ou filets qui croisent un élément | Aucun connecteur à travers un nœud ou un texte ; routage en L pur (règle `digit-ai-schemas`) | **Visuel** — rendu + inspection (boucle render-view-fix) |
| V6 | Image déformée ou débordante | Ratio d'origine préservé (contain-fit), image dans sa zone, sans cadre parasite (règle `digit-ai-pptx`) | **Visuel** — rendu + inspection ; contain-fit garanti à la source par `prepare_images.py` |
| **V8** | **Contenu ROGNÉ par un débordement masqué** | Aucun élément dont `overflow` vaut `hidden` ou `clip` ne cache du contenu : `scrollHeight` ≤ `clientHeight` et `scrollWidth` ≤ `clientWidth` (tolérance 2px) | **Mesuré (bloquant)** — `render_page.py` ; nomme le nombre d'éléments de texte invisibles et cite les trois premiers. Troncature voulue ET visible (une ligne, points de suspension) admise ; troncature assumée déclarée par `data-rognage-assume`. **Champs de saisie (TF-2886)** : la valeur numérique d'un `input`, l'option choisie d'un `select` et le `placeholder` d'un champ vide sont mesurés dans la police calculée du champ et comparés à sa largeur utile (`clientWidth` moins les marges intérieures) ; un champ de texte libre à valeur longue défile et reste exempt (TF-0847) |
| **V9** | **Actif visuel indiscernable de son fond** | Aucun `<img>` ni `<svg>` visible dont AUCUN pixel n'atteint **1,2:1** de contraste contre le fond effectivement peint derrière lui ; ni dont la surface **dominante** (≥ 70 % des pixels opaques) est sous 1,2:1 alors que son meilleur contraste plafonne sous **3:1** — l'accent minoritaire ne sauve pas (TF-1087) | **Mesuré (bloquant)** — `render_page.py` ; capture de l'élément et mesure au pixel, jamais sur le fichier source. Nomme le meilleur ratio atteint, la part et le ratio de la surface dominante |
| **V10** | **Verdict rendu sur un cadre qui ne contient pas le défaut** | Tout verdict visuel PORTANT SUR UNE PAGE s'appuie sur **au moins une capture pleine page**, et la revue **nomme ses captures avec leurs dimensions** | **Mesuré (bloquant)** — `oracle-verdict-visuel.mjs` du pilot (W1–W4) ; les captures par fenêtre jugent la ligne de flottaison et le défilement, **jamais la page** |
| **V11** | **Contrôles d'une même rangée désalignés** | Les contrôles (`input`, `select`, `textarea`, `button`) d'une même rangée de grille partagent leur bord haut à **2 px près** | **Mesuré (bloquant)** — `render_page.py` ; écart voulu déclaré par `data-alignement-ok`. **V11 ne compare que le bord haut** des enfants d'une grille ou d'une boîte flexible : la hauteur d'un champ face à son bouton est jugée par V30. Cause la plus fréquente, et nommée dans le message : une étiquette qui passe sur deux lignes parce qu'elle porte son statut dans son libellé. **Une grille de mise en page n'est pas une rangée** (TF-1663, 14/10/2026) : un enfant dont le premier contrôle vit sous un `<nav>` (le champ de recherche du sommaire latéral) ou plus haut que la fenêtre (une région de page) n'entre pas dans la rangée ; une rangée de champs imbriquée dans le contenu reste jugée — fixtures `ctrl-grille-sommaire-contenu.html` (verte, 1 constat « écart de 2 881 px » avant) et `ctrl-grille-sommaire-rangee-desalignee.html` (rouge). **Une grille de volets n'est pas une rangée** (TF-3090, 06/12/2026) : un enfant qui porte son propre cadre (une bordure, d'un côté au moins) et dont la hauteur dépasse quatre fois celle de son premier contrôle est un volet, et n'entre pas dans la rangée (`ctrl-grille-de-volets.html`, verte : 1 constat « écart de 111 px » avant) ; une cellule de champ encadrée mais basse reste comptée (`ctrl-cellules-bordees-desalignees.html`, rouge). **L'exemption `data-alignement-ok` ne couvre que les enfants directs de l'élément qui la porte** (TF-3091, 06/12/2026) : posée sur la grille ou la boîte flexible de la rangée, ou sur l'un de ses enfants, elle dispense la rangée ; posée sur un ancêtre, elle ne couvre plus ce qui est imbriqué (`ctrl-rangee-dispense-ancetre.html` et `ctrl-volets-dispense-rangee-imbriquee.html`, rouges : 0 constat avant, 1 après ; `ctrl-rangee-dispense-grille.html` et `ctrl-rangee-dispense-cellule.html`, vertes). Le message nomme l'élément qui doit la porter |
| **V12** | **Tableau rogné dans un conteneur défilant** | À partir de **1 280 px** de fenêtre, aucun conteneur `overflow-x: auto\|scroll` portant un `<table>` ne rogne son contenu | **Mesuré (bloquant)** — `render_page.py` ; nomme les pixels hors champ. Un conteneur qui défile rend un tableau *consultable*, pas *lisible* — écart assumé déclaré par `data-rognage-assume`, jamais classé « acceptable » en revue |
| **V13** | **Bloc de texte étriqué sur une page de données** | Sur une page `data-page="donnees"`, tout bloc de texte occupe **≥ 70 %** de la largeur que son conteneur lui offre | **Mesuré (bloquant)** — `render_page.py` ; colonne de lecture voulue déclarée par `data-mesure-lecture`. Complète L2, qui ne regarde que six sélecteurs et manquait `.chapo` |
| **V14** | **Sommaire perdu au défilement** | Une page de plus de trois chapitres et de plus de deux écrans garde **au moins une** de ses navigations **dans la fenêtre** après défilement | **Mesuré (bloquant)** — `render_page.py` (mesure aux 60 % de la page) ; l'existence du sommaire est jugée en amont par `L25` de `check_html.py`. **TF-1145** : la famille collecte **tous** les navs candidats, plus le premier du document — elle lisait le même que `L6`, à qui elle demandait l'inverse (des annonces de douze caractères contre une barre qui tient dans la fenêtre), et rendait bloquant aux six largeurs sur une page dont la barre restait mesurée en fenêtre après 20 000 px de défilement. Une barre en titres seuls et un sommaire annoté ne s'excluent pas : il suffit qu'**une** tienne |
| **V15** | **En-tête de tableau posé sur ses lignes** | Au repos, aucun `<th>` de `<thead>` ne recouvre une ligne du corps (2 px de tolérance) ; après défilement, un `<th>` `sticky` se tient à son `top` déclaré (4 px) tant que le corps du tableau est à l'écran | **Mesuré** — `render_page.py`, après défilement : **bloquant** pour le recouvrement au repos, **avertissement** pour le décollement (la cause est nommée, le geste appartient à la page). Complément statique : `L29` de `check_html.py` signale un script qui pose `style.position` **sans garde** alors que la feuille déclare un `<th>` collant |
| **V16** | **Deux états indiscernables l'un de l'autre** | Dans un jeu d'au moins **trois** badges d'une même classe de base portant au moins trois fonds distincts, aucune paire de fonds n'est à la fois sous **20** d'écart de couleur (Delta-E CIE76) **et** sous **0,25** d'écart de luminance relative | **Mesuré (bloquant)** — `render_page.py` ; nomme les deux libellés, les deux fonds et les deux écarts. Un jeu d'états exige en outre un **indice non colorimétrique** (WCAG 1.4.1) : la sonde le signale quand deux badges indiscernables portent le **même** libellé — la couleur est alors le seul porteur |
| **V17** | **Conteneur bridé sur une page de données** | Sur une page `data-page="donnees"`, à partir de **1 280 px** de fenêtre, le conteneur principal (`.wrap`, `main`, ou l'élément porteur de `data-page`) occupe **≥ 96 %** de la largeur de la fenêtre | **Mesuré (bloquant)** — `render_page.py` ; nomme la largeur mesurée, celle de la fenêtre et le `max-width` calculé. Troisième angle de la page de données : V12 juge le tableau dans sa boîte, V13 le bloc dans son conteneur, V17 le conteneur dans la fenêtre — un plafond de confort (`--w: clamp(75vw, 1680px, 92vw)`) rendait PASS aux deux premiers. **Navigation latérale déclarée (TF-2776, D-235 (a) du 23/11/2026) :** un `nav`, un `aside` ou un élément porteur de `data-navigation`, placé **à côté** du conteneur (même hauteur sur plus de 8 px, entièrement à sa gauche ou à sa droite), sort de la fenêtre qu'on lui oppose : le plancher de 96 % se mesure sur la fenêtre moins la largeur de la navigation, et le message le dit. Les seuils ne changent pas ; une navigation en bandeau, au-dessus ou au-dessous, ne retire rien ; une page sans navigation déclarée se mesure comme avant. Fixtures `nav-laterale-nav-accusee-a-tort.html`, `nav-laterale-aside-a-droite.html` et `nav-laterale-attribut-fixe.html` (0 constat, 1 avant), `nav-laterale-non-declaree.html` et `nav-bandeau-conteneur-bride.html` (1 constat, comme avant) |
| **V18** | **Ce que le 4K montre et que 1920 taisait** | À partir de **2 560 px** de fenêtre, **(a)** aucun paragraphe de prose que rien ne tient ne dépasse **135 caractères par ligne** (mesure : caractères du bloc ÷ lignes réellement peintes, `Range.getClientRects`) — sauf sur une page de données, où la prose est pleine largeur par défaut et sa mesure seulement publiée (TF-1622) ; **(b)** sur une page de données (`data-page="donnees"`, `data-restitution="registre|suivi"`, ou tableau dominant d'au moins 8 lignes et 4 colonnes), le tableau principal occupe **≥ 85 %** de la largeur que son conteneur lui offre (L26) | **Mesuré (bloquant)** — `render_page.py`, **uniquement aux largeurs ≥ 2 560 px** : les deux défauts n'existent pas en deçà, et la grille par défaut les couvre (3840, 2560, 1920, 1280, 768, 390). Règle amont : **E5** du pilot (`references/BEST-PRACTICES-HTML.md` § E, 12/09/2026) — une page se conçoit à 1920 et se vérifie jusqu'à 3840. **Arbitrage tranché** (décision humaine du 15/09/2026, « 13a », TF-1069) : le plafond posé le 12/09 était 100 caractères par ligne, sous le token `.chap.lire` du socle (1 080 px, E4), mesuré à **134** caractères par ligne en 16 px — condamner la forme qu'un gabarit prescrit mettait le gabarit en défaut, jamais l'auteur. L'étude d'opportunité du 14/09 (TF-1069) a arbitré entre resserrer `.chap.lire` et porter le plafond à 135 ; la décision retient la seconde option, la moins destructrice pour l'existant : `.chap.lire` reste à 1 080 px, son token (134 cpl) passe désormais SOUS le plafond. **Frontière restante** : un paragraphe TENU par un conteneur de lecture (`.lire`, `[data-mesure-lecture]`) plus large que ce token reste, lui, jamais bloqué même au-delà de 135 — sa mesure est publiée en **non mesurable**, la même frontière qu'avant l'arbitrage. **Ce qui ne corrige pas V18** (TF-2882, TF-2874) : asservir la taille de la police à la fenêtre, qui déplace le défaut au lieu de le lever (24 px à 2 560 px, 41 px à 3 840 px) ; la correction est la déclaration de la mesure de lecture, et V29 dénonce la police |
| **V15 ter** | **En-tête de tableau masqué par l'empilement des collants** | Après défilement, un `<th>` `sticky` se pose au **bas du dernier élément collant qui le surplombe**, à 4 px près | **Mesuré (bloquant)** — `render_page.py` ; nomme l'élément coupable et les pixels masqués. Troisième branche de V15 : l'en-tête se tient à son `top` déclaré (les deux autres branches rendent PASS) et reste illisible, parce que `--hh` est un **token** et non une mesure. Jugé à chaque largeur — c'est la largeur qui décide du nombre de lignes de l'en-tête |
| **V19** | **Mot coupé en deux lignes sans trait d'union** | Aucun mot d'un nœud de texte visible n'a ses rectangles (`Range.getClientRects`) répartis sur deux lignes (écart de `top` > 2px) | **Mesuré (avertissement)** — `render_page.py` ; nomme l'élément porteur et le mot coupé. Avertissement depuis la mesure de bruit du 12/10/2026 : 8 pages sur 385 existantes accusées (TF-1350, consigne « règle neuve à bruit non nul »). Complète **L19** de `check_html.py`, statique, qui ne vise que `overflow-wrap:anywhere`/`break-all` et déclarait elle-même ce contrôle de rendu absent — `break-word`, légitime sur la prose, peut casser un mot sans le signaler. Même exemption que L19 : `data-coupure-ok="<raison>"`. Portée alignée sur L19 : `code`, `pre`, `kbd`, `samp`, `a[href]` non jugés |
| **V21** | **Largeurs de contenu mélangées entre blocs frères** | Dans un même parent en flux vertical, les blocs de contenu frères (`section`, `article`, `.chap`, `[role=region]` : enfants directs, visibles, empilés, d'au moins 48 px de haut et 80 caractères) ont la **même largeur rendue** (écart ≤ max(8 px, 1,5 %)). La largeur de contenu est une propriété de la PAGE, pas du chapitre : un chapitre en pleine largeur suivi d'un chapitre bridé par `.chap.lire` est le défaut (retour humain du 11/09/2026, TF-1038) | **Mesuré (avertissement)** — `render_page.py`, famille `largeurs_melangees` ; un constat par parent, qui nomme les largeurs distinctes, leur effectif et deux blocs de chaque. Écart voulu : `data-largeur-exception="<raison>"` sur le bloc concerné. Une grille ou une boîte flexible n'est pas jugée (la largeur d'un enfant y est celle de sa piste). Complète **L2-frères**, qui compare un bloc de TEXTE à son frère empilé, et **L2-rendu**, qui compare un bloc à son conteneur : chaque chapitre pris seul est conforme, c'est leur succession qui ne l'est pas. Remède : égaliser vers le conteneur de lecture (`.chap.lire`) sur une page de lecture, vers la pleine largeur sur une page de données (`data-page="donnees"`) — jamais l'inverse sur une page de lecture, V18 jugerait la prose étirée au-delà de 2 560 px. **Réécriture neuve** (TF-1307, D-9 (b) du 17/10/2026) de la règle perdue en septembre ; **V20 reste vide** (numéro de la règle « doute invisible », déclarée perdue) |
| **V22** | **Marques d'un `<canvas>` indiscernables de leur fond** | Au moins un **aplat** de couleur d'un `<canvas>` (ECharts, Chart.js, dessin 2D) atteint **1,2:1** de contraste contre le fond que le lecteur voit : un graphique dont aucune série ne se voit est un graphique absent (cas fondateur : jetons `--cat-1` à `--cat-6` absents, barres presque blanches, légende sans pastille, `render_page.py` PASS aux 7 largeurs, clair et sombre — TF-1859, RA-14) | **Mesuré (bloquant)** — `render_page.py`, famille `v22_canvas_indiscernable`. Un `<canvas>` d'au moins 48 px est capturé (répété jusqu'à deux captures identiques, un graphique animé se pose en une seconde) ; le fond est la couleur la plus fréquente, un aplat est une couleur dont 40 pixels au moins ont un voisinage de portée 2 tout de la même couleur (une barre, une aire, une pastille — pas un trait de grille ni un glyphe). Seuil et philosophie de **V9** : à 1,2:1 il n'y a plus de jugement à rendre, entre 1,2 et 3 le contraste n'est pas jugé. Un seul aplat contrasté écarte le constat : la mesure accuse un graphique dont AUCUNE marque ne se voit. Un canvas sans aplat (courbes, traits) est déclaré **non mesurable**, jamais accusé ni passé. **Le canvas est déclaré hors mesure à CHAQUE exécution**, PASS compris, dans les deux sorties (ligne « CANVAS » du périmètre de non-mesure, qui dit combien de canvas la page porte et combien ont été mesurés) : le DOM ne voit pas son contenu, ni le texte, ni la légende, ni une série invisible à côté d'une visible, ni le contraste entre deux séries |
| **V23** | **Contenu principal sous 75 % de la fenêtre (règle E4)** | À partir de **1 100 px** de fenêtre, l'**empan horizontal** des blocs de contenu (paragraphes, listes, tableaux, figures, images et graphiques d'au moins 120 × 40 px ; hors bandeau, navigation, pied et `[data-colonne-ok]`) occupe **≥ 75 %** de la fenêtre, gouttières de la page créditées (le padding des ancêtres du plus petit conteneur commun : le token canonique `clamp(75vw, 1680px, 92vw)` rend 73,75 % de texte à 3 840 px et vaut pourtant exactement 75 % de page). Un `aside` ou une navigation latérale face au contenu compte dans l'empan ; un bandeau pleine largeur ne masque pas un corps étroit | **Mesuré (bloquant)** — `render_page.py`, famille `contenu_etroit`, tolérance de 4 px. Cas fondateur (TF-1909) : un rapport dont tous les chapitres portaient `.chap.lire` (1 080 px centrés) passait `check_html.py` (sélecteur exact du jeton) et `render_page.py` aux 7 largeurs, puis a été refusé par l'exploitant à **28 %** d'une fenêtre de 3 840 px ; récidive de TF-1622. Aucune famille ne comparait le contenu à la fenêtre : L2 compare un bloc à son conteneur (100 %), V17 le conteneur à la fenêtre mais sur une page de données seulement, V21 des frères entre eux. Trois sorties PASSENT, chacune jouée au banc : le contenu prend la largeur du conteneur du socle ; un passage de lecture (`.chap.lire`) **inséré** dans une page dont un autre bloc est large ; une colonne étroite voulue, **déclarée** par `data-colonne-ok` sur son conteneur |
| **V24** | **Prose trop verticale : la borne basse de la mesure de lecture** | À partir de **1 100 px** de fenêtre, aucun bloc de prose (`p`, `li`, `dd`, `blockquote`, `.prose`, `.chapo`, `.va`) de **plus de 3 lignes** (4 et plus) ne tombe sous **45 caractères par ligne** (mesure : les caractères des lignes pleines, toutes sauf la dernière, partielle par nature, sur les lignes réellement peintes — un `Range` par caractère). Hors périmètre, nommés : les tableaux et leurs cellules, les navigations, le code, les légendes et notes (`figcaption`, `small`, `.legende`, `.note-bas`), les infobulles et panneaux de filtre, les textes de tuile de chiffre clé (`.kpi`, `.tuile`), les boutons et résumés de détails, et une colonne étroite **déclarée** (`data-colonne-ok`, ou la mesure de lecture déclarée `data-mesure-lecture`) | **Mesuré (avertissement)** — `render_page.py`, famille `prose_verticale`, détail plafonné à 8 blocs puis total dit. Cas fondateur (TF-1917) : une demande « textes trop verticaux » a été servie par **quatre colonnes** d'environ 30 caractères par ligne ; `render_page.py` (V18 ne borne que le maximum, 135), la critique d'implémentation et la relecture d'intention passaient. Retour humain : « tu en ajoutes un de plus en largeur, alors qu'il aurait fallu en supprimer 1 pour arriver à 2 max ». **Avertissement et non bloquant** : la consigne dit « signale », `render_page.py` ne connaît pas de niveau « majeur » (bloquant, avertissement, info), et une colonne étroite est parfois voulue ; une échéance de `references/echeances.json` (clé `prose_verticale`) peut la durcir. Sorties qui PASSENT, jouées au banc : deux colonnes au plus, ou le bloc prend la largeur de son conteneur ; une colonne déclarée |
| **V25** | **Colonne large et vide face à une colonne étranglée** | Dans un tableau d'au moins 3 lignes de corps et 480 px de large, aux largeurs de bureau (dès 1 100 px), aucune colonne qui prend **25 %** de la largeur ou plus avec un contenu qui en occupe **30 %** ou moins (emprise des lignes peintes, un `Range` par cellule, rapportée à la largeur utile) ne coexiste avec une colonne **plus étroite** dont le contenu remplit **85 %** de sa place et passe sur **3 lignes** ou plus (cellule médiane) | **Mesuré (avertissement)** — `render_page.py`, famille `colonnes_desequilibrees` ; nomme les deux colonnes, leurs parts et le nombre de lignes. Cas fondateur (TF-1966, RT-15 du lot Produit-84 20261019e) : une colonne à 41 % de la largeur remplie à 10 %, une rangée de 607 px au lieu de 347 après un `colgroup` dérivé du contenu, `render_page.py` PASS. Remède : un `<colgroup>` dont les largeurs suivent l'emprise du contenu. Écart voulu : `data-colonnes-ok` sur le tableau ou un ancêtre. Un tableau replié en cartes (`display:block`) n'est pas jugé — fixtures `v25-colonne-large-et-vide.html` (1 constat) et `v25-colonnes-equilibrees.html` (0) |
| **V26** | **Panneau déplié au fond transparent ou recouvert** | Tout panneau visible (`.tf-panel`, `[role=dialog\|listbox\|menu]`, `[aria-modal]`, `dialog[open]`, `[data-panneau]`, ou bloc positionné absolute/fixed, z-index > 0, à deux contrôles au moins ; ni bandeau ni navigation ni scrim de 80 % de la fenêtre) ne laisse pas voir le texte de la page à travers lui — sur **neuf** points d'échantillon, trois au plus où la pile d'éléments n'a aucun fond opaque (alpha 0,9, image de fond ou `backdrop-filter`) jusqu'au panneau et porte du texte dessous — et ses contrôles (premier, médian, dernier) sont peints au centre par le panneau lui-même | **Mesuré (bloquant)** — `render_page.py`, famille `panneau_deplie`, dans l'état où le panneau est ouvert (`--etats-ouverts`, matrice d'états). Cas fondateur (TF-1963, RT-12 du lot Produit-84 20261019d) : une copie témoin du composant de filtres privée de ses jetons rendait cinq panneaux `rgba(0,0,0,0)`, `--etats-ouverts` PASS, défaut vu par l'utilisateur ; V4 ne compare que des boîtes de texte, un fond transparent n'en est pas une. Rejoué de bout en bout : outil d'avant et feuille d'avant PASS ; outil neuf et feuille d'avant FAIL (6 points sur 9) ; feuille neuve (repli `Canvas`, TF-1964) PASS. Un panneau sans aucune partie dans la fenêtre est compté au non-mesure — fixtures `v26-panneau-transparent.html`, `v26-panneau-recouvert.html` (1 constat chacune), `v26-panneau-opaque.html` et `v26-composant-sans-jetons.html` (0) |
| **V27** | **Filtres de colonne masqués par le repli en cartes** | Dans un tableau visible, aucun déclencheur de filtre (`.tf-btn`) n'a un ancêtre en `display:none` (le `thead` du repli en cartes, sous 900 px) | **Mesuré (bloquant)** — `render_page.py`, famille `filtres_masques_repli`. Cas fondateur (TF-1965, RT-14 du lot Produit-84 20261019d) : cinq boutons de filtre en 0 x 0 à 390 px, seule la recherche restait, `render_page.py` PASS. Remède au composant : `table-filters.css` sort les déclencheurs du `thead` masqué et les pose en **barre de puces** au-dessus des cartes. Écart voulu : `data-filtres-remplaces="<raison, 8 caractères au moins>"` sur le tableau ou un ancêtre (la recherche de la page remplace alors les filtres, et le dit). Corollaire : `entete_desaligne` ne compare plus un en-tête à une carte — fixtures `v27-filtres-masques-par-le-repli.html` (1 constat à 390 px, 0 à 1 440), `v27-filtres-en-barre-dans-le-repli.html` et `v27-recherche-remplace-les-filtres.html` (0) |
| **V28** | **Encre déséquilibrée : plus du quart du cadre vide à droite** | À partir de **1 100 px** de fenêtre, sur la capture pleine page découpée en **tranches de 40 px**, aucune suite de tranches de **plus de 600 px de haut** ne laisse à la fois **plus de 25 %** du cadre vide à droite de l'encre visible et **plus de 15 points** de plus qu'à gauche (l'encre est ce qui s'écarte du fond dominant de la tranche ; une tranche sans encre n'en fait pas partie et interrompt la suite ; un élément collant compte sur la hauteur de son parent) | **Mesuré (avertissement)** — `render_page.py`, famille `equilibre_droite`, sur la capture ; **bloquante du 16/11 au 23/11/2026, avertissante depuis la décision D-234 (a) du porteur (TF-2691), sur le modèle de V25** : le constat se rend, il ne fait plus échouer la page, et les seuils ne bougent pas. Sans image (capture manquée, `--selector`), la famille est NON JUGÉE et le dit. Cas fondateur (TF-2679, factory-digit-ai-fr, run du 14/11/2026) : une marge animée vide sur 60 % de la hauteur, un bandeau à deux colonnes dont la seconde piste, réservée, ne portait qu'une figure ; `L2` compare un conteneur à son parent, débordement, contraste et chevauchement jugent des éléments présents, aucun ne voyait une piste réservée sans contenu. Le contrôle du produit (`colonnes_vides.py`) rendait 9 pages sur 10 rouges avant correction et 84 mesures vertes après. Sorties qui passent : centrer la colonne (le blanc se répartit), porter un contenu utile dans la piste de droite, retirer la piste réservée, ou déclarer une colonne étroite voulue par `data-colonne-ok` sur son conteneur brideur (son rectangle est retiré de l'encre ; la dispense ne vaut jamais sur `<main>` ou `<body>` aussi larges que leur parent, TF-2677). Fixtures `equilibre-piste-reservee-vide.html` (1 constat à 1 280 et 1 920 px, les sept autres familles muettes) et les trois vertes `equilibre-deux-colonnes-pleines.html`, `equilibre-colonne-centree.html`, `equilibre-colonne-declaree.html` (0) ; le collant a sa paire : `equilibre-aside-collant.html` (0) et sa jumelle sans `position: sticky`, `equilibre-aside-non-collant.html` (1 constat à 1 280 px) |
| **V29** | **Texte courant agrandi, ou asservi à la fenêtre** | À partir de **2 560 px** de fenêtre, le **corps courant** (la taille qui porte le plus de caractères parmi les `p`, `li` et `dd` hors tableau, navigation et code, pour au moins 160 caractères en tout) ne dépasse pas **20 px**, et la taille de base de `html`, `:root` ou `body` n'est pas déclarée en unité de fenêtre (`vw`, `vh`, `vi`, `vb`, `vmin`, `vmax`) quand elle le fait dépasser | **Mesuré** — `render_page.py`, **uniquement aux largeurs ≥ 2 560 px** comme V18 (donc à 2 560 et à 3 840 px dans la grille par défaut), deux familles : `v29_police_asservie` (**bloquante** : taille de base asservie à la fenêtre ET corps courant au-delà du plafond ; la déclaration se lit dans les feuilles de style (media queries appliquées à la largeur jouée) et dans l'attribut `style` de `html` et `body`, un `var(--x)` est résolu d'un niveau) et `v29_texte_agrandi` (**avertissement** : corps courant au-delà du plafond sans cette cause). Cas fondateur (TF-2882, RT-12 du lot Produit-87 20261124b, et TF-2874, lot Produit-81 20261124c) : deux produits ont fait « tenir » V18 par `html{font-size:clamp(16px, calc(1.25vw - 8px), 48px)}`, soit un texte courant à 24 px à 2 560 px et à 41 px à 3 840 px ; V18 compte des caractères par ligne, agrandir la police en retire sans toucher à la largeur de la ligne, et aucun oracle ne bornait la taille du texte vers le haut. **Pourquoi deux sévérités** : la cause lisible dans le CSS est un fait sans seuil flou, donc bloquante ; une grande police sans cause est parfois voulue (affichage lu de loin), donc avertissement. **Seuil proposé : 20 px**, soit 125 % du corps de 16 px du socle ; 24 px est la signature du contournement. Il appartient au porteur de le déplacer, ou de durcir l'avertissement par une échéance (`echeances.json`). Sorties qui passent : rendre la taille de base du socle (16 px, jamais fonction de la fenêtre) et DÉCLARER la mesure de lecture (`.chap.lire`, `data-mesure-lecture`) ; une typographie fluide plafonnée à 20 px ; ou assumer la taille par `data-taille-texte-ok="<raison>"` sur `<html>` ou `<body>` (la mesure se publie alors en non mesurable, sans compter en défaut). Non jugé : une taille de base posée par le raccourci `font`, ou sur un autre élément que `html`, `:root` et `body`, échappe à la cause bloquante (l'avertissement la voit quand même) ; l'ordre de cascade entre deux déclarations n'est pas rejoué. Fixtures `v29-police-asservie-fenetre.html` (1 bloquant, V18 tenu : 0), `v29-corps-agrandi-statique.html` (1 avertissement), et les vertes `v29-police-fluide-plafonnee.html` et `v29-taille-assumee-declaree.html` (0) |
| **V30** | **Champ et bouton d'une même rangée : même haut, même hauteur** | Pour un champ de saisie visible (`input` textuel, `select`, `textarea`) et un `button` visible d'un **même formulaire ou conteneur de rangée** (le champ, ses trois premiers ancêtres, ou son `form`, jamais `body`, `html`, `main`) dont les boîtes **se recouvrent verticalement de plus de 4 px** et se tiennent **côte à côte** (recouvrement horizontal d'au plus 2 px), l'écart de **haut** et l'écart de **hauteur** ne dépassent pas **1 px** | **Mesuré (bloquant)** — `render_page.py`, famille `champ_bouton_desaligne`, à chaque largeur jugée ; un constat par conteneur, le pire couple est nommé avec ses deux hauteurs ; écart voulu déclaré par `data-alignement-ok` (sur le champ, le bouton ou un ancêtre : V30 garde la lecture par ancêtre, alors que V11 ne la lit plus que sur la grille de la rangée ou ses enfants directs, TF-3091). Cas fondateur (TF-2902, lots Produit-82 des 26 et 27/11/2026) : 14 écarts à 1920 px sur des pages jugées PASS, dont un champ de 52 px face à un bouton de 40 px. **Pourquoi V11 les laissait passer** (mesuré, 0 constat V11 sur les deux rouges) : V11 ne compare que le **bord haut** et seulement les **enfants d'une grille ou d'une boîte flexible** ; un champ de 52 px et un bouton de 40 px qui partent du même haut (`align-items:flex-start`) ont le même haut, et deux contrôles **en ligne** dans un `<form>` de bloc ne sont les enfants de rien. Ni L2 (largeurs de texte) ni L26 (page de données pleine largeur) ne mesurent un contrôle. Sorties qui passent : une variable de hauteur de contrôle commune au champ, à la liste et au bouton, ou `align-items:stretch` sur la rangée sans `height` fixe. Non jugé, par construction : un bouton incrusté dans le champ (effacement d'une recherche), un bouton empilé sous le champ, une case ou un bouton radio, un `select` à liste ouverte (`multiple`, `size`), un contrôle en `position: absolute\|fixed`, les tableaux, les navigations et les panneaux `.tf-panel` (comme V11). **Une `textarea` est jugée à la hauteur comme un champ** (lettre de la demande) : un compositeur à zone de texte qui s'agrandit face à un bouton fixe se déclare par `data-alignement-ok`. **Bruit** : 0 page accusée sur les 441 fixtures que le skill portait au départ (`mesurer_bruit.py`, 1 920 px, état initial, 441 rendus, 0 échec de rendu ; sept de ces fixtures portent à la fois un champ et un bouton, aucune n'est accusée, y compris aux 1 440 px) ; mesuré ici le 27/11/2026. Sur les 80 autres pages HTML versionnées du dépôt (assets, gabarits, fixtures des autres skills ; 1 920 px, état initial, 0 échec de rendu) : **2 pages accusées, deux vrais écarts** — `digit-ai-schemas/assets/exemple-reference.html` (champ de recherche de 42,8 px face à un bouton de 44 px ; corrigé dans ce lot par `min-height: 44px` sur le champ, digit-ai-schemas 1.0.3, parce que le self-test de digit-ai-schemas, rejoué par celui du socle, la refusait) et `make-it-better/assets/page-versions.html` (liste de 40 px face à un bouton de 42,8 px ; non corrigée, hors du périmètre du lot). Les produits consommateurs et les états ouverts n'ont pas été rejoués. Fixtures `v30-champ-bouton-flex-start.html` et `v30-champ-bouton-en-ligne.html` (rouges : 1 constat V30, 0 V11), `v30-champ-bouton-alignes.html` (verte : tout ce qui n'est pas une rangée) et `v30-champ-bouton-dispense.html` (verte : l'écart déclaré) |
| V7 | Espacement irrégulier entre éléments répétés | **Blanc entre les boîtes** constant d'un frère au suivant, dans une même série (tolérance ≤ 2px) | **Mesuré (avertissement)** — `render_page.py`, plafonné à 20 constats détaillés puis agrégé ; arbitrage final visuel |

### V9 : un actif visuel se valide dans le CONTEXTE où il est servi, jamais sur son fichier

*Le fait, du 25/08/2026, payé en production.* Un site portait deux logos vectoriels pour deux
contextes — `logo.svg` coloré pour les fonds clairs, `logo-white.svg` blanc pour le bandeau sombre.
Le contenu coloré a été écrit dans les **deux**. La vérification faite était sincère et sans rapport
avec le défaut : le SVG modifié rendu en PNG, le texte parasite bien disparu. C'était **vrai**. Mais
un logo blanc devenu bleu foncé n'est visible que **posé sur son fond sombre** — le défaut n'existait
pas dans le fichier, il existait dans le contexte d'usage. Servi : `#2d4047` sur `#2d4047`, **ratio
1,0**. Une capture du bandeau l'a fait sauter aux yeux immédiatement.

*Pourquoi V2 ne pouvait pas le voir.* V2 compare `color` au fond effectif : elle mesure du **texte**.
Un actif visuel n'a pas de `color`, il a des **pixels**. V2 était donc littéralement vraie et sans
aucune valeur sur ce cas — le défaut de portée exact que décrit la règle N-33 du pilot.

*Le seuil est bas, et c'est délibéré.* WCAG 2.2 SC 1.4.11 demande 3:1 pour un objet graphique
**porteur de sens**. Distinguer le porteur de sens du décor demande un jugement, et une sonde qui
accuserait tout aplat décoratif se ferait éteindre. V9 ne juge donc que l'**indiscernable** : aucun
pixel n'atteint 1,2 de contraste. À ce niveau il n'y a plus de jugement à rendre — l'actif n'est pas
là. Ce qui vit **entre 1,2 et 3,0 est déclaré non jugé**, jamais tu.

*V9 ne bloque plus sous `--scale 1` (TF-1143, 16/09/2026).* Même fichier, même largeur de
fenêtre : `--scale 1` rendait PASS et `--scale 0.5` rendait FAIL, avec un bloquant V9 à 1,10:1 sur
un SVG mesuré à 18,1:1 à l'échelle native (chiffres du lot). L'option est pourtant documentée
comme un réglage de **performance** — « 0.4 sur une page très haute, moins de pixels à encoder » —
et c'est pour cela qu'elle avait été employée. **Contre-mesure du socle**, page inchangée à
1280 px, capture de l'actif et meilleur contraste : **17,85:1** à l'échelle 1, **10,85:1** à 0,5,
**6,39:1** à 0,4, **3,66:1** à 0,25. Le contraste mesuré perd un facteur cinq sans qu'un pixel de
la page ait bougé : sous l'échelle 1, ce que V9 lit est la rastérisation, pas le livrable.

**Règle.** À l'échelle 1 et au-dessus — dont l'échelle 2 par défaut — V9 est inchangée, seuil
compris. **Sous** l'échelle 1, elle ne rend plus de bloquant : le constat part au **non jugé**
avec sa raison, et la sortie dit que la capture a été réduite. Ne pas lire un PASS obtenu à
`--scale 0.4` comme un contraste d'actif vérifié — rejouer à `--scale 1`. Le coût de l'ancien
comportement était direct : le premier réflexe devant un bloquant V9 est de foncer la charte du
livrable, et ce geste aurait dégradé huit schémas pour satisfaire un artefact.

**Banc** (`self_test.py`, `run_v9_echelles`) : la fixture conforme est rejouée à **chacune des
échelles documentées** (1 / 0,5 / 0,4) et ne rend aucun bloquant ; la fixture vraiment invisible
bloque toujours à l'échelle 1 — la garde n'a pas éteint V9 — et part au non jugé en dessous.

*Un accent minoritaire ne sauve plus un actif à 90 % invisible (TF-1087, 17/09/2026).* V9 retenait
le **meilleur pixel** de l'actif. Le livrable E-06 du banc des défauts échappés — un fichier de
variante blanche portant le contenu de la variante couleur — passait donc, posé sur un bandeau de
sa propre couleur dominante : 90 % de sa surface à 1,00:1, et un accent de marque à 2,16:1, assez
pour franchir le seuil de 1,2. Le témoin monocolore, lui, échouait : la règle ne marchait que sur
l'actif d'une seule couleur.

*Pourquoi juger la dominance ne suffisait pas, et la mesure qui le dit.* Le geste écrit le
14/09 — « juger la couleur dominante ou un contraste pondéré par la surface » — avait été retiré.
Mesure du 17/09/2026, capture Playwright à 1280 px, échelle 1 :

| Actif | Meilleur | Part dominante | Pondéré par surface | Part ≥ 1,2 |
|---|---|---|---|---|
| Logo monocolore sur son fond (témoin rouge) | 1,00 | 99,4 % | 1,00 | 0,0 % |
| Logo bicolore 90/10 sur son fond (E-06) | 2,16 | 90,0 % | 1,12 | 10,0 % |
| Logo blanc sur bandeau sombre (témoin vert) | 10,85 | 73,5 % | 3,09 | 25,7 % |
| Dessin au trait du gabarit multi-bandes | 9,12 | 86,7 % | 1,02 | 3,2 % |

Le dessin au trait **conforme** est plus dominant et moins contrasté en surface que le logo
**défectueux** : aucun seuil de surface ne les sépare, et c'est mécanique — un dessin au trait est
fait de fond et de traits. Ce qui les sépare est le **niveau** du contraste qui dépasse.

**Règle ajoutée.** Un actif dont la surface dominante couvre **≥ 70 %** des pixels opaques à moins
de 1,2:1, et dont le meilleur contraste reste **sous 3:1** (WCAG 2.2 SC 1.4.11), est signalé
« sauvé par un accent minoritaire ». La règle historique est inchangée et bloque toujours seule :
la clause neuve n'ajoute de constat que dans la bande **[1,2 ; 3,0[**. Bruit mesuré avant mise en
service, sur les six gabarits de `digit-ai-schemas` et son exemple de référence : **zéro constat**.

*Un bandeau collant n'est pas le fond de ce qu'il recouvre (TF-1192, 17/09/2026).* `render_page.py
--etats-ouverts` rendait FAIL à 3 840 et 2 560 px sur le premier schéma d'un guide — « actif
INDISCERNABLE de son fond, meilleur contraste 1,00:1 sur 39 494 pixels opaques » — et PASS aux
cinq autres largeurs. Le schéma n'était pas blanc : boîtes teintées, traits et textes contrastés.
La recherche remplie par `--etats-ouverts` faisait défiler la page jusqu'à son premier résultat, et
le bandeau `position: sticky` se retrouvait peint **à la hauteur du schéma** ; `el.screenshot()`
capture la région de l'écran où vit l'élément, donc le bandeau. Le verdict dépendait de la position
d'un résultat de recherche, pas de l'actif jugé — vrai sur l'image, faux sur la page.

**Règle.** Les éléments `position: sticky | fixed` qui ne sont **ni un ancêtre ni un descendant**
de l'actif sont rendus invisibles **le temps de sa capture**, puis restaurés à l'identique
(`visibility: hidden` : la boîte garde sa place, aucune mise en page ne bouge). Un actif **posé
dans** un bandeau collant garde le sien — c'est bien son fond, et c'est le cas fondateur de V9.
La neutralisation est déclarée au `non_juge` de chaque exécution. Mesure avant / après sur la
fixture `v9-schema-sous-bandeau-collant.html`, à 1 440 px : **1 constat à 1,06:1, puis 0** ; sur
`v9-schema-indiscernable-sous-bandeau-collant.html`, le même fichier à la couleur du dessin près :
**1 constat à 1,00:1 avant comme après**. Les six cas de la clause de surface dominante restent
verts.

**Banc** (`self_test.py`, `run_v9_surface_dominante`) : le logo bicolore rend un constat et son
motif est celui de la clause neuve ; le témoin monocolore rend un constat sur la règle historique ;
le témoin blanc reste vert ; le dessin au trait **et le gabarit réel `template-multi-bandes.html`**
restent verts — ce sont eux qui interdisent de rouvrir la régression du 14/09.

### V8 mérite son paragraphe : c'est le seul défaut qu'un oracle VISUEL ne peut pas voir

*Le fait, du 24/08/2026.* Une fiche de sécurité livrée à un client avait été déclarée conforme la
veille par les **deux** contrôles du socle — marquage PASS, rendu PASS. Le gabarit est une feuille A4
à hauteur **figée** (`height: 297mm; overflow: hidden`) et le contenu ajouté l'a dépassée. Mesure
exacte : boîte de **1123 px**, contenu de **1441 px**, **318 px** sous la ligne de flottaison,
**41 éléments de texte devenus invisibles** — dont la section 7 (contrat de service et
observabilité), la section 8 (FinOps) et le pied de page qui porte la référence du document.

**Aucun signal**, ni à l'écran ni à l'impression. Le défaut n'a été découvert que parce que le
destinataire a demandé un PDF et qu'on a comparé les mots : **1132 contre 1313**.

*La cause est structurelle, et c'est pourquoi cette règle ne pouvait pas naître avant d'être payée* :
un contrôle qui juge l'apparence de ce qui reste **visible** ne peut, par construction, rien dire de
ce qui a été **rogné**. `overflow: hidden` EST le mécanisme qui rend un défaut invisible à un oracle
visuel. V8 ne regarde donc pas l'apparence : elle compare la taille du **contenu** à celle de la
**boîte**.

**Corollaire pour la bibliothèque de gabarits, et il vaut plus que la règle** : *une hauteur de page
est un PLANCHER (`min-height`), jamais un plafond.* Un gabarit qui fige `height` et masque son
débordement transforme tout ajout futur de contenu en perte silencieuse. La version d'origine de la
fiche tenait à 1123 px pile : le défaut était donc **latent depuis toujours**, et le premier ajout
l'a révélé.

**Portée volontairement étroite** : `hidden` et `clip` seulement. `auto` et `scroll` laissent au
lecteur la possibilité de défiler à l'écran, et le socle prescrit lui-même leur usage pour les
tableaux larges — les juger ici condamnerait un usage recommandé.

## Sévérité et verdict

- **V1, V2, V4 = bloquants mesurés** : un FAIL du script interdit la livraison. Corriger à la
  source, relancer jusqu'au PASS.
- **V3, V7 = avertissements mesurés** : le script signale, l'inspection du rendu tranche
  (un désalignement peut être un choix de composition — alors il doit être visiblement voulu).
  V7 mesure le **blanc entre deux boîtes**, jamais le pas d'un haut de boîte au suivant :
  une colonne de paragraphes de longueurs différentes a des hauteurs différentes et un
  rythme parfaitement régulier. Mesurer le pas y voyait un défaut par bloc de prose —
  288 avertissements sur un document dense, sous lesquels les bloquants V1/V2/V4
  disparaissaient. Au-delà de 20 constats, le reste est agrégé en une ligne : à ce volume
  le défaut est dans l'échelle d'espacement du gabarit, pas dans les séries une à une.
- **V5, V6 = bloquants visuels** : pas d'oracle automatique fiable ; vérifiés sur le rendu,
  jamais sur le code seul.

### V10 : une répétition n'est pas un défaut de POINT, c'est un défaut de RELATION

*Le fait, du 26/08/2026.* Une revue d'implémentation a rendu un verdict sur une page de
réservation en s'appuyant sur une capture de **1440 × 900** — une FENÊTRE. La page mesure
**1440 × 3684**. Le défaut recherché, un surtitre en double, se trouvait à **environ 800 px sous
le bas** de la seule capture de bureau ; les deux autres captures de cette page, 375 × 780 et
1440 × 900, ne l'atteignaient pas davantage. **Le verdict portait sur un quart de la page et se
lisait comme un verdict sur la page.**

**La capacité existait, dans le même dossier** : trois autres pages avaient une capture pleine —
1440 × 7001, 1440 × 3723, 1440 × 5180. **Trois pages sur 203.** Le cadrage était choisi page par
page, à la main, sans règle : *le hasard du cadrage décidait de ce que la revue pouvait voir.*

**La raison de fond dépasse ce défaut-ci.** Une répétition n'existe **que dans le cadre qui
contient LES DEUX occurrences**. Aucun nombre de captures par fenêtre n'y supplée — ce n'est pas
une question de quantité, c'est une question de **cadre**. C'est ce qui distingue V10 de V1–V9 :
les autres règles jugent un point, celle-ci juge ce que le cadre rend jugeable.

**Corollaire opérationnel, et il est mesuré** : une revue nomme ses captures **et leurs
dimensions**, une ligne chacune — `- fichier.png — 1440 × 3684 — pleine page`. L'oracle
confronte alors la dimension écrite à l'en-tête du fichier (**une dimension recopiée de mémoire
est une preuve qui ne prouve rien**), et signale une capture *déclarée* pleine page dont la
hauteur vaut exactement une hauteur de fenêtre usuelle — c'est la signature du cas fondateur.

**Ce que V10 ne dit pas** : que la page entière tient dans la capture. Seule la page connaît sa
hauteur, et l'image ne la porte pas. La règle juge une **déclaration** et la met à l'épreuve du
seul indice disponible. `render_page.py` capture déjà en pleine page par défaut ; le défaut
fondateur venait de scripts de capture **du produit**, cadrés par fenêtre.

### V15 — rien ne mesurait le rendu APRÈS DÉFILEMENT (TF-0901, 07/09/2026)

Une page dont les **huit** en-têtes de tableau étaient posés sur leurs propres lignes a été
rendue **PASS** par trois oracles, et vue par l'humain à la première ouverture. Chacun des trois
était aveugle *pour sa propre raison*, et c'est ce cumul qui fait la leçon :

- `check_html` **L29** juge les **déclarations** de la feuille — un style en ligne posé par un
  script est invisible à la lecture du fichier ;
- `render_page` **V4** compare les enfants d'un **même parent** — le décalage vivait sur les
  `<th>`, donc sur des frères décalés **pareil**, et `thead`/`tbody` gardaient leurs boîtes
  naturelles ;
- l'oracle de câblage des filtres juge le **marquage**, qui était juste.

Et le seul défilement que cet outil pratiquait servait le sommaire (V14, à 60 % de la page).
*Trois mesures locales justes ne font pas une page juste.*

**Deux branches, deux causes.**

- **a — l'en-tête recouvre ses lignes AU REPOS (bloquant).** Page en haut, tout `<th>` de
  `<thead>` dont la boîte recouvre une ligne du corps de plus de 2 px. Un en-tête correct ne
  recouvre **rien** au repos : il est à sa place naturelle. C'est la signature d'un `top`
  appliqué à un élément **non collant** — décalage permanent, une à deux lignes mangées à chaque
  instant (TF-0899). Une cause par tableau : huit `<th>` décalés pareil font **un** défaut.
- **b — l'en-tête collant se tient hors de son `top` déclaré (constat).** Le tableau est amené
  au-dessus du bord haut de la fenêtre, son corps restant à l'écran : un `<th>` `sticky` doit se
  tenir **exactement** au `top` qu'il déclare, à 4 px près. Sinon, il colle à une **autre boîte
  de défilement** que la fenêtre — un ancêtre à `overflow` non `visible` (TF-0900).

La mesure n'a besoin d'**aucun jeton** : elle compare le `top` **rendu** au `top` **déclaré**.
Trois garde-fous, chacun né d'un faux constat mesuré le 08/09 sur une fixture verte : le
`sticky` doit avoir eu à **s'engager** (une page trop courte pour défiler n'a rien à prouver),
il doit rester de la place **sous** le seuil (un en-tête repoussé par la fin de son propre
tableau suit la spécification), et le recul se borne à la hauteur du tableau.

**Complément statique.** `check_html` L29 signale désormais un script embarqué qui pose
`style.position` alors que la feuille déclare un `<th>` collant — **avertissement**, et
seulement si la pose n'est **pas gardée** : le geste sûr lit la position calculée et ne pose que
sur un `static`. Fixtures `l29t-pose-nue.html` / `l29t-pose-gardee.html`, qui ne diffèrent que
par cette garde ; la verte existe pour verrouiller que l'avertissement **n'accuse pas le
correctif**.

Bruit mesuré avant mise en bloquant : **0 constat** sur les 159 documents HTML du skill, hors
les deux fixtures rouges qui le portent par construction.

### V16 — le défaut vit ENTRE deux mesures, pas dans une mesure (TF-0910, 08/09/2026)

Les cinq teintes d'état du socle — `--green-fill` #DCFCE7, `--teal-fill`, `--amber-fill`
#FEF3C7, `--red-fill` #FEE2E2, plus `--surface` — vivent toutes entre **L\* 93 et 97** : des
pastels de même clarté séparés par une pointe de teinte. Le texte encré dessus tient 4,5:1, donc
**V2 rendait PASS sur chaque badge pris un par un**. Retour humain sur le livrable servi : « les
bulles des statuts ne sont pas suffisamment différentes pour être différenciées ». Le produit a
refait la palette **hors socle**.

*Ce que cette famille ajoute au catalogue :* V1 à V14 jugent une **propriété d'un élément** —
un ratio, un débordement, une intersection, une largeur. V16 juge une **distance entre deux
éléments**. Aucune somme de mesures individuelles justes ne la porte, et c'est pourquoi trois
oracles verts laissaient passer un codage de couleur illisible. *Une palette dont deux registres
ne se distinguent pas n'a pas deux registres.*

Seuils **cumulatifs** à dessein : deux teintes éloignées en teinte mais de même clarté restent
séparables, et deux clartés éloignées aussi — il faut perdre **les deux** pour perdre le lecteur.
Le cas payé tenait 0 sur les deux axes (jusqu'à 7,3 d'écart de couleur entre le vert et le
turquoise). Bruit mesuré avant mise en bloquant : **0 constat sur les 155 documents HTML du
skill**. Le geste de sortie est écrit dans `charte-et-tokens.md` : les `*-solid` à encre blanche,
un glyphe par palier, une légende couleur + forme + libellé.

### Une capture qui échoue est un CONSTAT, jamais une panne (TF-0897, 07/09/2026)

La branche d'échec de capture était écrite, mesurée et rendue au JSON — `capture.faite` à
`False`, `png` à `None`, largeur portée à `captures_manquees` — et la sortie **texte** la
traversait quand même en `Path(None)` : `TypeError`, `exit 1`, traceback dans le journal R-32,
et **aucun verdict pour la largeur concernée**, alors que toutes les familles lues dans le DOM
étaient déjà mesurées. Mesuré le 07/09 sur une page de 188 Ko (~13 500 px de haut) à 768 px et
échelle 2, reproduit deux fois ; le même appel en échelle 1 rendait PASS. Deux exécutions
perdues pour un verdict qui existait.

**Règle.** Ce qui n'a pas pu être capturé se **dit** — l'en-tête de largeur porte
« capture NON FAITE » et le motif est imprimé — et le reste du verdict se **rend** : les
familles du DOM (V1, V2, V4, V3, V7, L2) sont jugées et comptent, V5/V6 sont déclarées non
jugées à cette largeur. Levier connu quand la capture ne passe pas : `--timeout` plus grand, ou
`--scale` plus petit (une page très haute × échelle 2 dépasse la limite d'encodage du
navigateur). Preuve à double sens dans `self_test.py` (`run_capture_manquee`) : la même page
jouée au délai normal puis à **1 ms**, et le banc exige qu'aucun traceback ne sorte et que le
verdict soit rendu dans les deux cas.

### Mesurer le bruit d'une règle sur tout le parc, en une commande (TF-1225, 12/10/2026)

Une règle neuve du rendu se mesure chez les pages qui existent déjà, avant d'entrer (TF-0965). À
30 s par page, les mesures du 14/09 s'étaient contentées de 79 et 82 pages sur 471.
`scripts/mesurer_bruit.py` rend chaque page **une fois** par version de l'outil et compte toutes
les familles de ce seul rendu ; il garde chaque rendu en **cache par empreinte** (octets de la
page, de `render_page.py` et de `check_html.py`, largeurs) et joue les rendus **en parallèle**.
`--avant-ref <révision git>` joue en plus le socle de cette révision : la sortie donne, par
famille, les pages accusées avant et après, le taux d'accusation et les pages nouvellement
accusées.

```
python scripts/mesurer_bruit.py <pages|dossiers>… --avant-ref HEAD --widths 1440 --jobs 5
```

Mesure du 12/10/2026, 385 pages existantes (79 du pilot et des forges, 306 de dossiers de
livrables produits), 1 440 px, 5 rendus en parallèle, deux versions : 658 rendus effectifs
(112 repris du cache) en 37 min, soit 3,3 s de mur par rendu. Une seconde passe sur 79 pages inchangées a pris 1 s, tout venant du cache.
Résultats qui ont fixé la sévérité des règles du jour :

| Règle | Avant | Après | Décision |
|---|---|---|---|
| V19 mot coupé (TF-1350) | — | 8 pages, 76 constats | bruit non nul : **avertissement** |
| V21 largeurs de contenu mélangées (TF-1307) | — | 8 pages sur 52, 16 constats (2 largeurs) | mesure du 17/10/2026 sur les pages livrables du pilot (`output/` 18 pages, `gabarits/documents/` 34), 1 440 et 1 920 px : les 8 pages sont les études d'opportunité de `output/03-etudes/2026-09/`, qui mêlent des `section.chap.lire` (1 080 px) à des `section` nues (1 277 px) ; 0 des 34 gabarits ; vrai positif vérifié sur une page : **avertissement** |
| V23 contenu principal sous 75 % de la fenêtre (TF-1909) | — | **bloquant** : 0 page accusée sur 10 (gabarits et exemples du dépôt), 6 sur 54 (11,1 %) pages livrables du pilot (`output/` et `gabarits/documents/`), 42 sur 412 (10,2 %) fixtures du socle | mesure du 21/10/2026, `render_page.py` à 1 440 et 1 920 px, famille `contenu_etroit`. Pilot : 4 versions archivées (`old/` : 3 schémas dont le dessin de 1 400 px tient dans 1 920, soit 73 %, et une maquette de rapport à 58 %) et 2 gabarits du guide de référence (`INSTANCE.html`, `SQUELETTE.html` : 998 px dans 1 440, soit 69 %) — tous des contenus réellement sous 75 %, aucun cas légitime écarté ; fixtures : des pages minimales à conteneur fixe (`.wrap` de ~1 100 px) écrites pour une autre règle. La sévérité suit la consigne (« refuse sous 75 % ») ; une exception se déclare par `data-colonne-ok` |
| V24 prose de plus de 3 lignes sous 45 caractères par ligne (TF-1917) | — | **avertissement** : 0 page accusée sur 10 (gabarits et exemples du dépôt), 0 sur 54 pages livrables du pilot, 0 sur 412 fixtures du socle | mesure du 21/10/2026, `render_page.py`, famille `prose_verticale`, 1 280, 1 920 et 3 840 px (gabarits), 1 440 et 1 920 px (pilot, fixtures). Le parc ne porte pas le défaut : la mesure établit l'absence de bruit, la sensibilité vient des fixtures rouges (quatre cartes de 270 px : 4 constats à chaque largeur de bureau). Un seul cas légitime a été accusé à la première passe, 1 fixture sur 412 (`v4-inline-freres-interligne.html`, une colonne de 34 ch dont la mesure de lecture est déclarée par `data-mesure-lecture`) : **exclu explicitement** (colonne déclarée), d'où 0 sur 412. Les légendes, tuiles de chiffre clé et colonnes de tableau sont exclues par construction et jouées au banc (`v24-textes-courts-et-legendes.html` : 0 constat) |
| V25 colonne large et vide face à une colonne étranglée (TF-1966) | — | **avertissement** : 0 page accusée sur 49 | mesure du 29/10/2026, `mesurer_bruit.py`, 1 440 px, état initial, sur les 49 pages livrables du pilot (`output/` et `gabarits/documents/`), famille `colonnes_desequilibrees`, 0 échec de rendu. Le parc du pilot ne porte pas le défaut : la sensibilité vient de la fixture rouge (1 constat : colonne à 41 % remplie à 15 %, colonne à 12 % sur 10 lignes). Avertissement parce qu'une répartition de colonnes imposée est parfois voulue (`data-colonnes-ok`) |
| V26 panneau déplié au fond transparent ou recouvert (TF-1963) | — | **bloquant** : 0 page accusée sur 49 | même mesure, famille `panneau_deplie`. Cette commande ne joue que l'état initial : un panneau ouvert à la main ou par `--etats-ouverts` n'y est pas mesuré, et c'est dit. Les pages du pilot n'ont aucun panneau visible à l'ouverture. Cas fondateur rejoué de bout en bout : outil d'avant sur feuille d'avant PASS, outil neuf sur feuille d'avant FAIL (6 points sur 9), feuille neuve PASS. Défaut certain (texte illisible à l'ouverture) : bloquant |
| V27 filtres de colonne masqués par le repli en cartes (TF-1965) | — | **bloquant** : 0 page accusée sur 49 à 1 440 px, **10 sur 49 (20,4 %, 20 constats) à 390 px**, 0 échec de rendu | même mesure, famille `filtres_masques_repli`. Les 10 pages sont toutes des études du pilot (`output/03-etudes/2026-09/`, 8 pages) et deux gabarits du guide de référence (`INSTANCE.html`, `SQUELETTE.html`) : un tableau `repli-cartes` dont les déclencheurs du composant de filtres sont en `display:none` à 390 px — **vrais défauts**, aucun cas légitime écarté (page vérifiée : 3 déclencheurs masqués dans `#tab-1`). Défaut certain, sévérité alignée sur V23 (11 % de vrais accusés à l'entrée) : bloquant, écart voulu `data-filtres-remplaces`. Reste pour le pilot : reposer la feuille du composant dans ces 10 pages (`embarquer-composants.mjs --ecrire`) |
| V28 encre déséquilibrée (TF-2679) | — | **avertissement depuis le 23/11/2026 (D-234 (a), TF-2691)**, bloquant du 16 au 23/11/2026 : 1 page accusée sur 126 pages mesurées, qui est la fixture rouge | mesure du 16/11/2026, `render_page.py` à 1 440 px, échelle 1, famille `equilibre_droite`, sur les 127 premières pages (ordre alphabétique) des `.html` des skills de la forge : 2 gabarits et exemples de `digit-ai-page-html/assets` et 125 fixtures de `digit-ai-page-html/fixtures` (de `a1-` à `l19-`), dont 1 sans rapport lisible (`a1-cdn-au-chargement.html`, page qui charge un CDN). **Mesure partielle, dite : le reste des pages des skills (les fixtures de `l2` à `z`) n'a pas été rendu**, la machine étant saturée par la recette de la forge, et les pages livrables du pilot ne sont pas dans ce dépôt. Le seul constat est la fixture rouge `equilibre-piste-reservee-vide.html` ; aucun cas légitime accusé parmi les 125 autres pages mesurées. Les seuils sont ceux de la décision du 16/11/2026, non calibrés sur le parc : à mesurer par `mesurer_bruit.py` sur les pages livrées avant de les tenir pour établis ; l'échéance (`echeances.json`) ne pourra que durcir. **Mesure sur les pages livrées, le 22/11/2026 (TF-2691)** : `mesurer_bruit.py --familles equilibre_droite --widths 1440 --jobs 3`, 117 pages `.html` sans fixtures ni dossiers `old` (49 du pilot sous `output/` et `gabarits/`, 34 de `digit-ai-marketing`, 2 de `digit-ai-prospection`, 32 de `factory.digit-ai.fr` sous `templates/`, `output/` et `docs/`), 117 mesurées, 0 échec de rendu. **23 pages accusées (19,7 %), 23 constats** : 11 gabarits de documents du pilot (`gabarits/documents/*/SQUELETTE.html` et `INSTANCE.html`), 2 pages de `docs/projet` de `factory.digit-ai.fr`, et 10 gabarits Jinja de `factory.digit-ai.fr/templates/` — ces dix-là ne sont pas des pages rendues (tous portent des balises `{% … %}`, de 7 à 34 chacun ; la capture d'`accueil.html` les montre en clair), ils sortent du compte utile : **13 accusées sur 107 pages rendues (12,1 %)**, aucune des 34 pages de `digit-ai-marketing` ni des 2 de `digit-ai-prospection`. Une capture lue, `gabarits/documents/fiche-produit/INSTANCE.html` (constat « de 80 à 960 px, 89 % du cadre vide à droite contre 6 % à gauche ») : la mise en page est un sommaire à gauche et une colonne de lecture qui occupe la largeur, sans défaut que le lecteur verrait ; le constat n'y correspond pas. **Rejouée avec l'outil du lot fag (page mesurée reposée, TF-2707), la même mesure accuse 22 pages sur 117** : seule cette page cesse d'être accusée, sans qu'aucune règle de V28 ait bougé et sans `@keyframes` dans la page ; l'accusation dépendait donc de l'état de la page à l'instant de la mesure, et **la cause exacte n'est pas établie** (transitions en cours, non vérifié) ; les 22 autres sont à examiner une à une. **Avant/après du lot sur les mêmes 117 pages, toutes familles, `mesurer_bruit.py --avant-ref`** : aucune page nouvellement accusée en V2 (2 pages, 6 constats, inchangés), V4 (1 page, 3 constats), V9 (0), ni dans les huit autres familles comptées ; une page de plus au non jugé (`gabarits/documents/compte-rendu/INSTANCE.html`, 192 constats non jugés contre 191). **Les seuils ne se tiennent donc pas pour établis**, et le porteur a tranché le 23/11/2026 (D-234 (a), TF-2691) : V28 **avertit au lieu de bloquer, comme V25**. Cette mesure reste la référence de la décision (22 pages accusées sur 117 après rejeu, 23 avant ; 13 sur 107 pages rendues) ; les seuils ne sont pas recalibrés, et l'échéance (`echeances.json`) pourra encore la durcir |
| V29 texte courant agrandi ou asservi à la fenêtre (TF-2882, TF-2874) | — | **bloquant (base asservie) et avertissement (grande police)** : 0 page accusée sur 346 pages versionnées jugées (0 illisible) ; **2 sur 326 avant le garde-fou des 160 caractères** | mesure du 25/11/2026, le script de mesure de `render_page.py` (`mesure_large_js`) joué à 2 560 px, état initial, sur toutes les pages `.html` suivies par git, hors fixtures, de 11 dépôts : pilot (62), forge-agents (12), forge-audit (1), forge-design (13), forge-development (3), forge-ops (9), forge-tests (33), digit-ai.fr (7), factory.digit-ai.fr (110), digit-ai-marketing (94), digit-ai-prospection (2). Les 2 pages de la première passe n'avaient que 54 et 52 caractères de prose (un deck de composition à 46 px, une maquette à 21,3 px) : sous les 160 caractères de V18, une page n'a pas de texte courant, le compte minimal l'écarte. Cette commande n'est pas `mesurer_bruit.py` (qui rend à 1 440 px par défaut, là où V18 et V29 ne se jouent pas) ; 0 page accusée ne prouve pas que la règle voit juste, les fixtures rouges le prouvent |
| V30 champ et bouton d'une même rangée (TF-2902) | — | **bloquant** : 0 page accusée sur 441 fixtures du skill, 0 échec de rendu | mesure du 27/11/2026, `mesurer_bruit.py` à 1 920 px, état initial, sur les fixtures que le skill portait avant le lot (famille `champ_bouton_desaligne`) ; sept d'entre elles portent un champ et un bouton, aucune n'est accusée à 1 440 ni à 1 920 px ; les deux rouges neuves (`v30-champ-bouton-flex-start.html`, `v30-champ-bouton-en-ligne.html`) sont accusées, les deux vertes non. Les 80 autres pages HTML versionnées du dépôt (même mesure) : **2 accusées, de vrais écarts** (`digit-ai-schemas/assets/exemple-reference.html`, 42,8 px face à 44 px, corrigée ; `make-it-better/assets/page-versions.html`, 40 px face à 42,8 px, non corrigée). Les produits consommateurs et les états ouverts n'ont pas été rejoués |
| V1 bande de sommaire défilante (TF-1992) | 390 px : 4 pages, 7 constats | 390 px : 4 pages, 7 constats, **0 page sortie ni entrée** ; 1 440 px : 0 | même mesure à 390 px : l'exception étroite n'a rien changé sur les 49 pages du pilot (aucune ne porte de bande de sommaire défilante) ; son effet se prouve par les fixtures (4 constats avant, 0 après pour la bande dans un sommaire déclaré, 4 inchangés hors sommaire). `entete_desaligne` : 0 page avant et après, à 390 et 1 440 px |
| V22 marques d'un canvas (TF-1859) | — | 0 canvas accusé sur 54 mesurés (4 rendus, 3 pages) | mesure du 18/10/2026, `render_page.py` à 1 440 px, sur les 3 pages des `output\` du parc qui peignent un `<canvas>` (tableau de bord Apache ECharts de Produit-79, versions 20261017e, 20261017y et 20261018s, cette dernière en clair ET en sombre ; 20261018s remplace 20261018h, déplacée pendant la campagne) : 58 canvas rencontrés, 54 mesurés, 4 courbes sans aplat déclarées non mesurables, **0 indiscernable** ; les autres pages du parc (176 au 18/10/2026) n'ont aucun canvas. Les 13 autres fichiers du parc qui écrivent `<canvas` sont des gabarits d'application ou des archives, pas des pages rendues. Cas rouge : la fixture à repli quasi blanc (1,08:1). Bruit nul sur le parc, défaut certain (contenu invisible) : **bloquant**, au seuil de V9 |
| Décor sur l'ancêtre (TF-1417) | — | 6 pages, 31 constats | bruit non nul : **avertissement** |
| V2 texte SVG sur sa forme (TF-1368) | 185 pages, 2 406 | 192 pages, 2 566 | correction d'une règle bloquante : 7 pages nouvellement accusées, dont 2 canevas sans feuille de style, réellement noir sur noir rendus seuls ; échantillon vérifié : vrais écarts de 4,05 à 4,31:1 |
| V4 texte de premier niveau sur un libellé de groupe sans titre (TF-1891) | 47 pages, 8 563 constats | 47 pages, 8 563 constats : **0 page nouvellement accusée**, 0 fausse accusation | mesure du 19/10/2026, `mesurer_bruit.py`, 1 440 px, état initial, sur les 174 pages du parc (15 dépôts sous `C:\dev`, fichiers `.html` contenant un `<text>` ou construisant un SVG à l'exécution ; 174 mesurées, 0 échec de rendu) : le compte V4 de chaque page est identique avant et après ; la règle reste bloquante sans bruit mesuré, le défaut est certain (deux textes qui se recouvrent) |
| V4 liaisons par leur tracé (TF-1369) | 58 pages, 4 431 | 59 pages, 3 013 | correction d'une règle bloquante, mesurée après son dernier réglage (306 pages produits et 81 du pilot et des forges) : 1 418 constats de boîte englobante disparus ; une page nouvellement accusée, `exemple-reference.html` de `digit-ai-schemas`, où une flèche barre le titre d'une bande |

Ce que la commande ne juge pas : l'état initial seul (aucun `--etats-ouverts`, aucune matrice),
les seules largeurs demandées ; une page dont le rendu échoue est comptée à part ; elle ne découvre
pas les consommateurs, on lui donne le parc. Une liste longue passée par `xargs` se découpe en
plusieurs appels, donc en plusieurs rapports : `--liste <fichier>` lit les chemins dans un fichier,
un par ligne. Une entrée introuvable est listée, jamais écartée sans un mot, et `--avant-ref` se fige
en sha au lancement : un commit fait pendant la mesure ne change pas l'« avant ».

### Seuil de hauteur : au-delà, la page n'est plus jugeable visuellement (TF-1139, 15/09/2026)

**Le seuil est `50 000 px` de `scrollHeight` CSS**, mesuré **avant** toute tentative de capture,
à chaque largeur. Au-delà, `render_page.py` ne tente rien et rend immédiatement un constat nommé
et chiffré — « page trop haute pour etre jugee visuellement a `<largeur>` px : `N` px de haut,
seuil `M` px ». Les familles lues au DOM (V1, V2, V4, V3, V7, L2, V18) restent jugées et comptent
dans le verdict ; V5 et V6 sont déclarées non jugées. Le seuil employé et la hauteur mesurée
sortent dans le bloc `non jugé` **à chaque exécution**, seuil atteint ou non : un auteur doit
pouvoir lire la marge qui lui reste, pas la découvrir.

**Le geste de remède est de DÉCOUPER la page en VUES d'un fichier unique** : les onglets du socle
(`assets/tabs.js`, règle D11 des gabarits de documents du pilot), jamais des fichiers séparés — un
produit qui a suivi « découper la page » à la lettre a livré 4 fichiers HTML reliés, contraires à D11
(RA-91, lot Produit-81 20261217f ; la même page refaite en un fichier à 4 vues tient sous 16 000 px
par vue et rend PASS). Ce n'est pas un réglage d'échelle : sur le cas fondateur, six échelles ont été essayées (0,4 / 0,35 / 0,3
/ 0,25 / 0,2 / 0,12) et aucune n'a produit d'image. `--hauteur-max` déplace la borne pour tenter
quand même, et la valeur employée est publiée.

**Le fait payé.** Page de référence de 15 228 mots. Hauteurs relevées par l'oracle lui-même :
**54 793 px** à 2560 px de large, **62 127** à 1280, **98 079** à 768, **123 822** à 390. Quatre
exécutions successives, six échelles, délais de 45 s à 300 s : **aucune n'a produit d'image**, et
**deux ont tourné plus de trente minutes** avant d'être arrêtées à la main — pour un verdict
d'image jamais rendu. L'oracle se comportait honnêtement ; ce qui manquait était la borne, et
qu'elle soit publiée.

**Où le seuil est posé, et sur quelles mesures.** Sous le plus bas **échec** mesuré (54 793 px)
et au-dessus du plus haut **succès** mesuré (22 740 px CSS — la capture 780 × 45 480 de TF-1131,
à 390 px et échelle 2). Entre 22 740 et 50 000 px, aucune mesure : la tentative a donc bien lieu,
délibérément — un seuil posé trop bas retirerait la capture à des pages qui l'obtiennent.

**Preuve à double sens** dans `self_test.py` (`run_capture_tuiles`) : `capture-page-au-dela-du-seuil.html`
(60 210 px à 1280) rend le constat **sans tenter**, et `capture-page-tres-haute.html` (12 381 px)
reste capturée avec ses tuiles. Le banc mesure aussi la **durée** — c'est elle, pas le message,
qui prouve qu'aucune tentative n'a eu lieu : **2,4 s** contre les dizaines de minutes payées.

### `data-overlap-ok` est une PAIRE DÉCLARÉE, plus un interrupteur (TF-1146, 16/09/2026)

**Le fait payé.** Dans le schéma des trois couches, le libellé de flèche « expose ses sorties à »
était imprimé **à l'intérieur de la boîte voisine**, sous son sous-titre : un lecteur y lisait une
troisième ligne de légende de la couche, pas le sens d'une flèche. Le défaut a traversé **deux
livraisons** et quatre exécutions des trois oracles, et a été trouvé **en regardant une capture**.

**Aucun contrôle ne pouvait le voir.** V1 ne voit rien — le texte est dans le cadre du SVG. V2 ne
voit rien — le texte est lisible, c'est sa *place* qui est fausse. L1 ne voit rien — c'est du
texte SVG, hors du modèle de prose. Et V4 ne voyait rien parce que le `<text>` portait
`data-overlap-ok` et était exempté **en bloc**.

**L'invariant mesuré n'était pas le bon.** V4 mesure « deux rectangles se recouvrent », grandeur
*corrélée* ; l'invariant est « un libellé appartient à l'élément qu'il annote ». Tant que la
corrélation tient, V4 a raison ; le jour où un libellé change d'élément **sans changer de
géométrie**, elle est muette. L'exemption reste indispensable — un libellé posé sur sa boîte la
recouvre par construction, et sans elle V4 crierait sur chaque boîte de chaque schéma — mais elle
s'appliquait à l'**élément**, donc elle couvrait aussi le recouvrement *non voulu*.

**La forme.** `data-overlap-ok="<id de l'élément recouvert>"`, plusieurs identifiants séparés par
des espaces. Un recouvrement avec un **autre** élément que ceux déclarés redevient un constat.
Coût : un attribut à renseigner là où le schéma le pose déjà.

**Le calque : un jeton partagé (TF-1281, lot Produit-64 20260921a).** La forme par paire ne sait
pas dire « ces éléments-là se recouvrent entre eux » : vingt traits de branche qui se croisent
tous demandaient vingt identifiants et quatre cents déclarations pour une figure. Deux éléments
qui déclarent le **même jeton** s'exemptent mutuellement : `data-overlap-ok="calque-traits"` sur
chaque trait. Un élément qui ne déclare pas ce jeton (le numéro d'un moment posé sur un
croisement) reste jugé. Preuve à double sens : `v4-calque-declare.html` (trois traits croisés,
**1 constat puis 0**) et `v4-calque-recouvre-numero.html` (les mêmes traits sur un numéro : les
constats du numéro restent). Pour un nœud de schéma (sa boîte et ses textes), le geste préférable
reste le groupe `<g>` portant un `<title>` (TF-0424) : il supprime l'exemption au lieu de la
déclarer.

**Le logo : une figure unique (TF-1628, lot Produit-79 20261007f).** Un logo SVG inline rendait
**120 constats bloquants** : V4 lisait ses tracés comme des blocs de mise en page. Un
`<svg role="img">` qui porte un nom accessible (`aria-label`, `aria-labelledby` ou `<title>`) et
**aucun `<text>`** est désormais une image unique : ses formes internes ne sont plus jugées entre
elles. La condition « aucun `<text>` » protège les schémas, qui portent tous `role="img"` et dont
les libellés restent jugés (TF-1146). Preuve à double sens : `v4-logo-figure-unique.html`
(**5 constats puis 0**) et `v4-logo-sans-nom.html` (même logo sans rôle ni nom : constats
maintenus) ; `v4-libelle-dans-la-boite-voisine.html` reste rouge.

**La forme nue continue d'exempter, et n'est plus silencieuse.** **1 716 occurrences** de
`data-overlap-ok=""` mesurées le 16/09 dans dix pages HTML de deux dépôts du parc : les rendre
bloquantes d'un coup rougirait tout ce qui existe. Elles sont donc **recensées** — famille
`overlap_en_bloc`, **avertissement**, une ligne agrégée par page qui donne le compte, trois
exemples et le geste de migration. Une exemption qui ne se voit pas est un angle mort qui ne se
corrige jamais.

**Preuve à double sens** : `v4-libelle-dans-la-boite-voisine.html` (paire déclarée, libellé dans
l'autre boîte → **constat**, mesure avant / après : **0 puis 1**), `v4-libelle-sur-sa-boite.html`
(même fichier, une coordonnée près → **aucun constat** : apparier n'a pas rendu l'exemption
inopérante), `v4-exemption-en-bloc-recensee.html` (forme nue → toujours exemptée, **recensée**).

### L'étiquette écrite DANS sa marque n'est pas un chevauchement (RT-124, D-55 (a) du 03/10/2026)

**Le fait payé.** Deux règles du socle étaient inconciliables. Le skill dataviz prescrit
l'**étiquetage direct** — la part écrite dans le segment d'une barre empilée, plutôt qu'une légende
à aller chercher — et V4 le jugeait en chevauchement : « `rect.seg × text.dans`, intersection
100 % du plus petit », **sept constats** sur une page servie de Produit-02, contournés en reportant
la part après le total, c'est-à-dire en dégradant la lecture pour faire taire l'oracle.

**La forme.** Même invariant que la paire déclarée ci-dessus : un libellé **appartient** à la
marque qu'il annote. Un `<text>` se déclare étiquette de sa marque par
`data-etiquette-de="<id de la marque>"` (plusieurs ids séparés par des espaces), ou par la classe
`etiquette-marque` — la marque est alors celle qui le contient. Il est exempté **s'il est contenu**
dans le rectangle de sa marque, à 1 px près. Le composant barres empilées du socle pose
l'attribut, et n'écrit l'étiquette que si elle tient dans son segment.

**Ce qui reste un constat.** Une étiquette qui **déborde** de sa marque — sur le segment voisin,
hors de la barre : le lecteur ne sait plus à quel segment elle appartient. Une étiquette contenue
dans une **autre** marque que celle qu'elle déclare. Tout recouvrement avec un élément qui n'est
pas sa marque.

**Preuve à double sens** : `v4-etiquette-dans-sa-marque.html` (trois étiquettes contenues, les deux
formes de déclaration → **0 constat** ; l'ancienne version en rendait **3**),
`v4-etiquette-deborde-sa-marque.html` (même fichier, un segment trop mince → **2 constats**, avant
comme après : l'exemption n'a pas éteint V4).

### V11 à V14 : quatre angles morts nommés par un lecteur, pas par un oracle (02/09/2026)

Les quatre familles ajoutées ce jour ont une origine commune, et elle mérite d'être écrite : **ce
sont des retours humains directs sur un livrable servi**, pas des défauts trouvés par un contrôle.
Chacune vit dans l'angle mort *déclaré* d'une famille existante :

- **V11** — « textbox pas alignés ». V3 juge des séries de **blocs** et V7 leur espacement ; une
  rangée de formulaire n'est ni l'un ni l'autre, et le décalage venait d'un **libellé** trop long.
- **V12** — « les pages doivent profiter de toute la largeur de l'écran ». V1 se tait dès qu'un
  ancêtre défile — c'est délibéré, le socle prescrit le défilement sous 1 280 px. La revue avait
  donc classé un rognage mesuré « acceptable » **sans mesure** : c'est le classement qui manquait
  de preuve, pas la mesure.
- **V13** — un chapô bridé à 90ch, « répété des dizaines de fois ». L2 ne regarde que
  `p, dd, li, blockquote, .va, .prose` : un `.chapo` en `<div>` n'en est aucun.
- **V14** — un sommaire qui existe et qui défile hors de l'écran. Rien n'est faux dans le
  marquage ; seul le rendu peut le dire.

**Bruit mesuré avant mise en bloquant** : les quatre familles rejouées sur les **153 documents
HTML du dépôt** (fixtures des skills, gabarits de `digit-ai-schemas`, pages de référence) rendent
**0 constat** hors de leurs propres fixtures rouges. Un contrôle qui accuserait à côté se
publierait en avertissant avec son taux ; celui-ci n'accuse personne à tort.

## Application par type de livrable

Tous les livrables visuels partagent cette liste, mais pas les mêmes outils pour l'exécuter : ce
tableau dit, pour chaque type, ce qui est **mesuré par un script** et ce qui reste à lire sur les
images produites. Une case vide n'existe pas — quand l'outil manque, il est nommé comme
manquant.

| Livrable | Oracle mesuré (V1/V2/V4 + avertissements V3/V7) | Reste visuel (V5/V6 + composition) |
|---|---|---|
| Page / fiche HTML | `scripts/render_page.py <page.html>` — rendu multi-breakpoints + mesures | Lecture des PNG produits — déposés dans `<dossier du HTML>/.oracles/`, ou dans `--out <dossier>` |
| Schéma SVG (page hôte) | Idem — `render_page.py` accepte `--selector .diagram-wrap` | Boucle render-view-fix de `digit-ai-schemas` |
| Deck PPTX | Contrôles équivalents portés par `check_pptx.py` (contraste et positions depuis le XML — *à créer, cf. plan de fermeture E2*) ; en attendant : rasterisation + inspection de **chaque** slide contre cette liste | Passe QA `digit-ai-pptx` §Workflow 6 |

## Règles d'usage

1. **Jamais de ✓ sur V1–V7 sans preuve** : sortie du script citée (mesuré) ou capture lue (visuel) —
   conforme à l'arbitrage à charge de `la-boucle`.
2. **Corriger à la source, jamais masquer** : un contraste insuffisant se corrige dans les tokens
   `:root`, pas par une ombre portée ; un chevauchement se corrige dans la géométrie, pas en
   déclarant `data-overlap-ok` (réservé aux superpositions par construction : badges, rubans,
   libellé posé sur sa propre boîte de schéma). **Cette exemption est une PAIRE, pas un
   interrupteur** — voir ci-dessous.
3. **Cette liste s'étend ici et seulement ici.** Un nouveau défaut récurrent constaté sur un
   livrable = une ligne V8+ ajoutée dans ce fichier, jamais une règle locale dans un autre skill.
