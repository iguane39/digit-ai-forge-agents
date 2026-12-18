# Historique des versions — digit-ai-page-html

Déplacé de `SKILL.md` le 07/12/2026 (TF-3093), sans perte et dans l'ordre d'origine : le plus récent en tête. Les règles en vigueur sont dans [SKILL.md](SKILL.md) et dans `references/`.

**1.69.1 (18/12/2026)** — **Le remède d'une page trop haute dit : vues d'un fichier unique (onglets `tabs.js`, règle D11), jamais des fichiers séparés (TF-3292) ; les deux gabarits de `digit-ai-fiches-html` se jugent sur le socle (TF-3277).** Version corrective : aucune règle neuve, aucun seuil ne bouge.
*TF-3292, `render_page.py`, `zero-defaut-visuel.md` (retour RA-91 du lot Produit-81 20261217f).* Le fait : au-delà de 50 000 px, le message disait « le remède est de découper la page (un document par chapitre ou par vue) » ; suivi à la lettre, un produit a livré 4 fichiers HTML reliés, contraires à D11 ; refaite en un fichier à 4 vues, la page tient sous 16 000 px par vue et rend PASS. Les quatre messages (motif de la capture, constat CAP-1, ligne « HAUTEUR » du non jugé, aide de `--hauteur-max`) lisent désormais la constante `REMEDE_DECOUPE_COURT`. Recette : 3 cas neufs de `run_capture_tuiles` (le libellé dans le motif, dans CAP-1 et dans le non jugé : vues d'un fichier unique, `tabs.js`, D11, « jamais en fichiers separes », sans l'ancienne formule) ; l'ancien code n'en porte aucun des quatre marqueurs.
*TF-3277, `check_html.py`.* Le registre `EXEMPTIONS_DECLAREES` reçoit `digit-ai-fiches-html/templates/architecture.html` et `schema-fonctionnel-roi.html` pour A4 et L11, même arbitrage que le gabarit de rapport de `digit-ai-propale-review` : les trous `{{…}}` sont l'objet d'un gabarit, la fiche produite n'est pas exemptée.

**1.69.0 (15/12/2026)** — **Ce que le socle imprime déplié s'imprime déplié : la règle d'impression des onglets et des lignes de détail porte `!important`, et L16 et L17 refusent celle qui perd contre la garde `[hidden]` (TF-3236) ; une liste en accordéon se rend en lignes empilées, jamais en grille de cartes repliables : composant `liste-accordeon` et règle L43, bloquante (TF-3246).** Sujets décidés au registre du pilot le 15/12/2026 ; retour RT-67 du lot Produit-84 20261215e. Version MINEURE : un composant et une règle neufs, deux contrôles renforcés.
*TF-3236, L16 et L17 (`check_html.py`), `tabs.js`, `table-arbre.css`.* La garde `[hidden] { display: none !important; }` de L23 bat toute déclaration normale ; les messages de L16 et L17, composants.md § 9 et l'en-tête de `tabs.js` prescrivaient une règle d'impression sans `!important` : mesuré dans Chromium sous media print, le panneau masqué restait `display: none`. L16 et L17 prescrivent désormais la règle avec `!important` et échouent quand la garde est posée et qu'aucune règle d'impression du composant ne le porte (limite publiée : la spécificité entre deux `!important` n'est pas comparée). `table-arbre.css` réaffiche lui-même ses lignes repliées, en `!important` ; composants.md § 9 porte la table des règles d'impression de chaque composant imprimé déplié. Mesure du parc versionné du pilot et des 13 forges (1 048 pages) : 3 pages passent de PASS à FAIL, les deux gabarits du guide de référence du pilot (L16, la règle de la modale du lecteur de source) et la page témoin du plan d'amélioration de forge-design du 12/10/2026 (L17 : 0 détail sur 9 imprimé, mesuré dans Chromium).
*TF-3246, L43 (`check_html.py`) et composant 18 (`liste-accordeon.css`, `liste-accordeon.js`).* Le fait : 12 `<details>` en grille de 2 à 4 colonnes, PASS de tous les oracles, refusés par le porteur (« la liste accordéon n'est pas là »). Le composant : des `<details class="acc-item">` empilés dans `[data-accordeon]`, chevron, numéro, titre, thème, « Tout déplier / Tout replier » câblés par le script (masqués sans lui), `#hash` qui ouvre son élément, impression dépliée par `::details-content` et par `beforeprint`. La liste se tient à la mesure de lecture du socle, centrée, et prend la largeur sur une page de données. Choix motivé contre une variante de `table-detail.js` : la forme écrite par la session était le `<details>`, et `table-detail.js` est scellé dans 4 gabarits du pilot et 1 page témoin de forge-design. L43 refuse un conteneur qui range côte à côte au moins trois repliables (`<details>`, `li > details`, carte à bouton `aria-expanded`), en grille, boîte flexible en ligne ou multi-colonne, lue hors impression et hors requête de largeur maximale ; sortie `data-grille-ok="<raison>"`. **Bloquante** : décision du porteur, et l'avertissement de L38 en 1.67.0 n'avait pas arrêté une page refusée (TF-3228). Bruit mesuré : 0 page accusée sur 1 048 ; au rendu dans Chromium à 1 280 px, 0 conteneur côte à côte sur les 108 pages du parc qui portent un repliable.
*Recette.* `CAS` de `scripts/self_test.py` : 167 cas dont 90 rouges après TF-3236, 171 dont 92 après TF-3246. Bancs neufs : `run_impression_depliee` (15 cas : la règle lue dans le message de L16 et L17 jouée sur la rouge, impression dans Chromium des rouges, des vertes et de l'arbre sous la garde, sens rouge compris) et `run_l43_liste_accordeon` (14 cas : message et commande, 10 jouets de pistes, 12 de dispositions, remède joué, exemple du socle, rendu côte à côte des rouges, lignes empilées de la verte, commandes, `#hash`, impression et son sens rouge). 8 mutants de L43 tués. Exemple : `assets/exemples-interactions/exemple-liste-accordeon.html`, `check_html` PASS, `render_page --etats-ouverts` PASS, `run-oracles-design --rendu` PASS. Consommateur : plan-d-amelioration 1.1.0 (TF-3237, la page rendue ne se tronque plus sur un `<main>` cité en commentaire du gabarit).

**1.68.0 (15/12/2026)** — **Une liste dont les lignes ont un détail le porte dans la ligne : L38 devient bloquant et le gabarit en porte l'exemple (TF-3228) ; L7 lit le chapeau dans la section qu'ouvre le titre visé (TF-3231) ; le repli en cartes neutralise le colgroup (TF-3232) ; `tabs.js` garde l'ancre reçue d'un lien (TF-3233).** Retours RT-7 du lot Produit-90 20261215d, RA-245 et RA-246 du lot digit-ai-marketing 20261215a, RA-247 du lot 20261215b. Version MINEURE : un avertissement devient un échec, mesuré sur le parc avant la bascule (une page passe de PASS à FAIL) ; aucun autre verdict ne change.
*TF-3228, L38 (`check_html.py`) et gabarit.* Le fait : une fiche de 15 lignes dont chacune renvoyait à une fiche plus bas, L38 en avertissement (« 6 ligne(s) »), refusée par le porteur : « fais une liste avec accordéon pour le détail. Ce principe devrait être automatique avec la Factory lorsque les listes ont des détails. » Sa demande vaut décision : L38 est un **échec**, et son message donne le remède à jouer, `node embarquer-composants.mjs --poser <page.html> --composants table-detail.js` puis `DigitAITableDetail.initAll()` après le bloc posé, avec l'exemple du gabarit. `assets/boilerplate.html` porte une liste à lignes dépliables : deux lignes, composant posé et scellé (`--ecrire` le tient à la parité), initialisation, règle d'impression. Celle-ci s'écrit `tr[data-detail][hidden] { display: table-row !important; }` : sans `!important`, la garde `[hidden]` de L23 l'emporte et le détail ne s'imprime pas (mesuré sous `media print` dans Chromium). `composants.md` § 10 corrigé de même, le composant 10 passe 🔴 « dès qu'une liste a des détails », et `SKILL.md` le dit à l'étape 3 du flux de création. Piège évité en route : un commentaire CSS du gabarit qui citait la balise `main` entre chevrons faisait tronquer la page dérivée par le générateur du pilot (18 824 octets au lieu de 28 813), qui cherche cette balise par motif ; le commentaire n'en porte plus. *Mesure :* parc versionné du pilot et des 13 forges, 1 047 pages, 1.67.0 contre 1.68.0 : **1 page passe de PASS à FAIL** par L38 seul, `digit-ai-factory/gabarits/documents/guide-de-reference/INSTANCE.html` (3 lignes de `table#standards-t03` vers les fiches `STD-R01` et suivantes) ; les 3 fixtures rouges de L38, déjà en échec ailleurs, prennent l'échec ; aucun autre échec ni avertissement ne change.
*TF-3231, L7 (`check_html.py`).* Un sommaire visait les titres h2 : L7 cherchait le chapeau sous le titre et rendait 4 échecs alors que chaque section portait son `.ch-apprend`. Le chapitre est désormais la section qu'ouvre le titre visé (ancêtre `section` ou `article` dont il est le premier titre), résolu une fois à la construction des cibles : L7, L10 et L30 (chapitre) lisent le même chapitre, par `_propres_a_la_cible`. Un titre à plat, ou un sous-titre sans section propre, reste son propre chapitre. Le message de L7 dit où il a cherché et nomme les deux remèdes d'un titre qui n'ouvre aucune section. *Mesure :* même parc, aucun verdict ni compte d'échecs ou d'avertissements ne change, le texte de l'échec L7 s'allonge du lieu cherché sur 19 pages.
*TF-3232, gabarit.* Un `colgroup` en pourcentages s'appliquait encore aux cartes à 390 px (57 152 px de page au lieu de 45 621 chez le produit, au-delà du seuil de capture). La règle de repli porte `table.repli-cartes colgroup { display: none; }`, répercutée dans les copies de la règle (exemple des tuiles et barres empilées, feuille de la page servie, fixtures V26 et V27) et dans les paliers de `composants.md` § 6. *Mesure* (`render_page.py`, 390 px) : la fixture neuve `v1-repli-cartes-colgroup.html` mesure 2 508 px comme sa référence sans colgroup ; sans la règle, 3 847 px.
*TF-3233, `assets/tabs.js`.* Un lien vers `#p3-g12` ouvrait l'onglet puis l'adresse devenait `#p3` : l'écouteur `hashchange` garde désormais l'ancre reçue, comme au chargement (TF-3119) ; seuls le clic et le clavier sur un onglet écrivent l'adresse. La réécriture datait du composant d'origine (TF-0425), pas de TF-3119. 9 copies embarquées reposées (digit-ai-schemas, intentions).
*Recette.* Fixtures neuves : `l7-sommaire-vise-les-titres.html` (verte, 4 échecs L7 en 1.67.0), `l7-titre-vise-section-sans-chapeau.html` et `l7-titre-vise-sans-section.html` (rouges), aux tables `CAS` (161 cas dont 86 rouges avant, 164 dont 88 après) ; `l38-listing-detail-depliable.html` (le remède de L38, sur lequel le banc joue la commande du message) ; `v1-repli-cartes-colgroup.html`. Bancs neufs `run_l7_cible_titre` (6 cas) et `run_l38_bloquant` (5 cas, dont l'exemple du gabarit joué dans Chromium et son sens rouge sans `!important`) ; `run_tabs_hash` (4 cas de plus), `run_repli_cartes` (2 de plus), `run_avertissements_15_10` (L38 attendu en échec). 9 mutants tués (5 pour L7, 4 pour L38). Recette complète du socle sur l'état livré : **1332/1332** ; quality-oracles PASS (1023 contrôles) ; consommateurs : digit-ai-schemas PASS (39), plan-d-amelioration PASS (39), intentions 15/15. — **L30 (chapitre) se satisfait de l'annonce du sommaire ou d'un chapeau en tête, sans la phrase « Ce chapitre contient » (D-288 (a) du 15/12/2026, TF-3221) ; retour RA-244 du lot digit-ai-marketing 20261214f.** Version MINEURE : un avertissement qui se tait sur deux cas de plus, aucun échec ne change.
*Le fait.* Une relectrice du produit de communication a jugé sans apport les 13 phrases `.contenu` d'un guide d'apprenant, à côté de son sommaire et de son lexique ; retirées en 20261214d, L30 avertissait 13 fois. La règle était née de la demande du porteur du 08/09 (TF-0932) ; l'arbitrage lui a été posé sous D-288, il a répondu (a).
*La règle.* La première moitié de L30 (chapitre) est satisfaite par l'un des trois : un `.contenu` d'au moins 40 caractères (inchangé), une annonce `.toc-d` d'au moins 12 caractères (le seuil de L6) sur un lien de n'importe quel sommaire qui mène au chapitre, ou un chapeau `.ch-apprend` / `.ch-st` d'au moins 40 caractères placé avant le premier tableau ou la première liste. Que le chapeau nomme le contenu n'est pas jugé : la relecture en juge. La seconde moitié (jargon) ne bouge pas. Le gabarit garde son `.contenu`, déclaré facultatif dans son commentaire.
*Mesure.* Guide du fait (20261214d) : 13 avertissements avec la 1.66.0, 0 avec la 1.67.0, 0 échec dans les deux cas. Parc versionné du pilot et des 13 forges, 1 033 pages : 211 avertissements L30 de contenu sur 42 pages avant, 28 sur 12 pages après ; 0 page dont les échecs ou les autres avertissements changent.
*Recette.* `CAS_AVERT` de `scripts/self_test.py` : rouge `l30-chapitre-ni-decrit-ni-annonce.html` (chapitre décrit nulle part, chapeau après sa liste) ; vertes `l30-annonce-au-sommaire.html` (seule l'annonce le sauve), `l30-chapeau-en-tete.html` (seul le chapeau le sauve) et `l30-chapitre-sans-contenu.html`, rouge jusqu'à la 1.66.0. 3 mutants tués : sans la voie du sommaire, sans la voie du chapeau, chapeau accepté après la liste.

**1.66.0 (14/12/2026)** — **Un lien qui change d'onglet alors que son onglet porte la même cible ne passe plus sans un mot de l'oracle (L42, neuve, TF-3220) ; retour RA-243 du lot digit-ai-marketing 20261214f.** Version MINEURE : une règle neuve en avertissement, aucun seuil existant ne bouge, aucun verdict d'échec ne change.
*Le fait.* Dans un guide à onglets (`tabs.js`), le tableau de choix renvoyait les lignes P2 à P5 vers des fiches de l'onglet P1, alors que chaque parcours portait sa propre fiche du même numéro ; `check_html`, `render_page` et 17 oracles de design rendaient PASS, une relectrice l'a vu. *Rejoué sur les versions du guide :* la version du fait (20261214c) rend 35 liens accusés (aucun avant), la version corrigée (20261214d) 0.
*Définitions (lues dans `tabs.js` avant d'écrire).* `tabs.js` ne préfixe aucun identifiant : le préfixe d'onglet (`p1-g19`, `p2-g19`) est une convention de la page. « Même suffixe » = deux `id` dont les jetons (séparés par `-` ou `_`) finissent par la même suite et dont les têtes restantes sont non vides, différentes, et servent chacune au moins deux `id` de leur onglet. Le porteur d'un lien est le panneau qui le contient, sauf dans une ligne de tableau dont la première cellule nomme un seul onglet du groupe (code en mot entier, casse comprise, ou libellé) : c'est le cas du tableau de choix, posé hors de l'onglet dont il porte une ligne.
*Ce qui n'est pas accusé.* Un lien vers une cible sans jumelle dans son onglet, un lien qui nomme l'onglet visé (texte, `title`, `aria-label`) sans nommer aussi l'onglet porteur, un lien vers un onglet ou un panneau lui-même, un lien d'un groupe d'onglets à un autre. Deux faux constats trouvés en mesure sur le guide du fait et levés avant livraison : une infobulle qui liste tous les parcours (« parcours : P1, P2, P3 ») ne dit pas où le lien mène (elle rendait la version du fait muette), et une ligne de planning qui cite « celle de P5 » en prose n'est pas la ligne de P5 (la première cellule seule nomme le parcours).
*Sévérité : avertissement.* Bruit mesuré : 0 page avertie sur 1 035 pages versionnées des forges et du pilot (30 portent des onglets, 0 changement de verdict ni d'autre avertissement) et sur 1 915 pages versionnées de 15 dépôts de produits (49 portent des onglets, comparées en entier avant et après : 0 changement ; les 1 866 autres n'ont aucun panneau d'onglets, la règle n'y lit rien) ; 36 des 79 pages à onglets portent des identifiants de même suffixe entre onglets (tableaux de bord, audits) et aucune n'est avertie. Les deux versions du guide du fait qui portent le défaut rendent 35 liens chacune, la version corrigée 0. Le porteur d'une ligne est inféré et un renvoi voulu non nommé est accusé : la bascule en échec est une décision sur cette mesure.
*Recette.* `run_lot_v7_onglets` de `scripts/self_test.py` : 31 cas (3 fixtures, 28 jouets : jumelle, ligne, onglet nommé, séparateurs, tête de hasard, groupes d'onglets) ; 10 mutants du code tués (ligne, exemption, garde de tête côté porteur et côté cible, groupes distincts, séparateurs, ligne entière, condition sur le porteur, suffixe maximal, mot entier). Rouge `l42-lien-change-d-onglet.html`, vertes `l42-lien-vers-son-onglet.html` et `l42-renvoi-vers-cible-unique.html`.

**1.65.0 (14/12/2026)** — **Trois défauts que le porteur a vus sur un guide d'apprenant et qu'aucun oracle du socle ne disait : une page à tableaux bridée qui ne se déclare pas (L26, TF-3217), des liens sans infobulle (L41, TF-3218), une suite de codes en prose (L12 (codes), TF-3219) ; retours RA-240 à RA-242 du lot digit-ai-marketing 20261214e, ledger seq 1581 à 1583.** Version MINEURE : un volet de L26 qui accuse des pages qui passaient (échec), une règle neuve L41 et un volet neuf de L12 (avertissements), aucun seuil existant ne bouge.
*TF-3217, `check_html.py` (L26).* Un guide de 9 tableaux bridé à 900 px par une feuille recopiée (avec un `data-colonne-ok` recopié lui aussi) passait `check_html`, `render_page` et 17 oracles de design ; déclaré page de données, il sortait FAIL à L26. Choix : mesurer la colonne de contenu effective plutôt que présumer la page de données (la présomption ferait juger L27 et L28, des règles de définition de colonne, quand le défaut est une largeur). L26 juge sans déclaration un conteneur bridé qui porte au moins 4 tableaux et la moitié de ceux de la page ; `data-colonne-ok` ne dispense pas ; une bride sous `@media print` ou `max-width`, une boîte de dialogue et un élément `hidden` ne sont pas la colonne. La borne « la moitié » est née de la mesure du bruit (le gabarit de rapport de pentest du pilot, 16 tableaux en chapitres de lecture, et la boîte de dialogue du guide de référence du pilot étaient accusés à tort) : 0 page accusée sur 1 030. Rouges `l26-page-a-tableaux-bridee.html` et `l26-page-a-tableaux-bridee-en-ligne.html` (PASS avant, FAIL après), vertes `l26-page-a-tableaux-pleine-largeur.html`, `l26-page-a-trois-tableaux.html`, `l26-page-de-texte-deux-tableaux.html`, `l26-page-a-tableaux-bride-sous-media.html`, `l26-document-a-chapitres-de-lecture.html`, `l26-boite-de-dialogue-a-tableaux.html`.
*TF-3218, `check_html.py` (L41, neuve).* Un guide de 265 liens sans `title` passait tout. L41 compte les liens sans `title` ni `aria-describedby` résolu, renvoie au composant `infobulle.js` (qui ne pose aucun marqueur par lien : il lit le `title`) et exempte les liens d'un `nav` ou d'onglets, les liens d'évitement, les liens dont le texte est l'adresse, `href` vide ou `#`. **Avertissement, pas échec** : 81 pages sur 1 030 seraient rouges (dont 29 fixtures du socle) ; la bascule est une décision sur cette mesure. Rouge `l41-liens-sans-infobulle.html`, verte `l41-liens-avec-infobulle.html`.
*TF-3219, `check_html.py` (L12 (codes), volet neuf).* Une phrase de 12 codes d'exercice (`G4, G17, G6, …`) dans cinq onglets : L12 (virgules) ne lit que `p`, `li` et `dd` et ne dit pas le remède d'un code. L12 (codes) lit tout bloc de texte (hors cellule, `pre`, `data-cite`), signale 4 codes ou plus à la suite (une à cinq majuscules, un à cinq chiffres ; les normes de L18 et les intervalles `Q1…Q4` exclus), et dit le remède : une liste numérotée, chaque code suivi de son titre. Avertissement ; L12 (virgules) ne double plus la même phrase. Rouge `l12-codes-en-prose.html`, verte `l12-codes-en-liste.html` (le remède joué). Bruit : 6 pages sur 1 030, toutes de vraies suites.
*Recette.* `run_lot_v6_page` de `scripts/self_test.py` : 46 cas (seuils, messages, remèdes joués, 16 jouets pour L41, 16 pour L12 (codes), 9 pour L26) ; huit cas L26 aux tables `CAS` (150 cas dont 84 rouges avant, 158 dont 86 après).

**Correctif du 07/12/2026, lot n17 de la campagne du 07/12/2026 (version 1.64.0 inchangée : le manifeste `versions-livrees.json` se pose à la livraison, par la session)** — **V1 écarte les liens d'une sous-navigation nommée qui défile par choix (TF-3158), et la recette compare le CSS cité de `mark.find-hit` à la référence (TF-3161).** *V1 :* à 390 px, la fixture verte d'`oracle-entete-balayage` (forge-design) rendait 8 débordements pour des liens d'une sous-navigation `overflow-x: auto` ; un `<nav>` nommé (`aria-label` ou `aria-labelledby`) dont le conteneur défilant tient dans la fenêtre voit désormais ses liens comptés au `unmeasured` (1 entrée, 0 débordement). La bande dans un `<div>` ordinaire, la table dans un conteneur muet et le débordement sans conteneur défilant restent accusés. *TF-3161 :* le commentaire de `assets/find-in-page.js` disait `color: inherit` quand la référence disait `color: var(--ink, …)` (V2, TF-3148, TF-3157) et aucun contrôle ne comparait les deux ; `self_test.py` compare désormais les déclarations de `mark.find-hit` (3 cas rouges : copie qui dérive, copie sans `color`, référence qui dérive).

**Correctif du 07/12/2026, lot n15 de la campagne du 07/12/2026 (version 1.64.0 inchangée : le manifeste `versions-livrees.json` se pose à la livraison, par la session)** — **Trois faux constats de `render_page.py --etats-ouverts` sur l'exemple de référence de `digit-ai-schemas` se lèvent, et le commentaire de `find-in-page.js` rejoint la référence (TF-3157).** *V4, deux tspans qui se suivent :* deux `<tspan>` d'un même `<text>` sans position propre (ni `x`, `y`, `dx`, `dy` ni `rotate`) sont posés l'un après l'autre par le moteur de texte et ne se recouvrent pas ; « PaaS », dont les deux « a » sont surlignés, rendait « tspan « a » × tspan « a », 2×3 px » à 390 px. Deux tspans positionnés qui tombent l'un sur l'autre restent un constat. *V4, deux enfants en ligne de lignes voisines :* la tolérance de TF-0559 supposait une boîte de 1,15 em ; elle prend la hauteur mesurée des boîtes (au plus 1,5 em, plancher 1,15 em conservé). Le titre de l'exemple mesure 52 px pour 42 px de corps et 46,2 px d'interligne (1,24 em) ; mesure par pixels : 0 pixel d'encre de la ligne du dessus dans la bande recouverte, le fond du `<mark>` ne couvrait que du vide. Un enfant en ligne tiré sur son voisin dans la même ligne reste un constat. *V26, un contrôle que le panneau rogne :* un panneau borné (`max-height`, `overflow: auto`) fait défiler sa liste ; le dernier contrôle de l'exemple était à y = 887 px pour un bas de panneau à 737 px, une cellule de tableau au centre, et V26 l'accusait d'être recouvert. Le contrôle est ramené dans la zone visible du panneau (défilement instantané du panneau, remis en place) avant la mesure ; un bandeau qui couvre le panneau reste accusé. Six fixtures et six cas du banc (`CAS_LOT_A_RENDU`) : `v4-tspans-consecutifs-en-flux`, `v4-inline-lignes-voisines-boite-haute`, `v26-panneau-defilant-controles-rognes` (1 constat avant, 0 après) ; `v4-tspans-recouverts-par-position`, `v4-inline-meme-ligne-chevauche`, `v26-panneau-defilant-recouvert` (1 avant et après). *`find-in-page.js`, ligne 72 :* le CSS attendu pour `mark.find-hit` recommande `color: var(--ink, #1a1a1a)` comme `references/composant-recherche.md`, au lieu de `color: inherit` (cause du V2 levé par TF-3148) ; les cinq copies embarquées sont reposées par `embarquer-composants.mjs --ecrire`, parité de 100 copies relue par `--constat`.

**Correctif du 07/12/2026, lot n4 de la campagne du 07/12/2026 (version 1.64.0 inchangée : le manifeste `versions-livrees.json` se pose à la livraison, par la session)** — **V11 cesse de mesurer un contrôle invisible (TF-3123), `render_page.py` nomme un chemin de capture trop long (TF-3118), `tabs.js` ouvre au chargement l'onglet visé par le hash (TF-3119) ; retours du lot Produit-82 RT-170 et suivants.** *TF-3123 (V11, `controles_desalignes`) :* le premier contrôle d'une cellule est choisi hors des `details` fermés (la case cachée d'un filtre en `details` fermé, dotée d'une boîte, était comparée au bouton voisin : 101 px mesurés pour 0 px au `summary` visible) ; `summary` compte comme contrôle ; la garde de TF-2162 (une case d'un menu ou d'un panneau déplié n'est pas une rangée) se pose sur le premier contrôle, non sur la cellule ; un groupe titré (`legend`, `h1` à `h6` ou `role="heading"` avant son premier contrôle) se reconnaît comme un volet, sans cadre ni hauteur exigés. Une rangée de champs dans un groupe titré reste jugée, et une `label` n'est pas un titre. Six fixtures `ctrl-details-ferme-case-masquee`, `ctrl-menu-cases-colonne-deplie`, `ctrl-groupe-titre-fieldset` (vertes : 1 constat avant, 0 après), `ctrl-summary-compte-comme-controle` (0 avant, 1 après), `ctrl-menu-cases-colonne-hors-panneau` et `ctrl-groupe-titre-rangee-imbriquee` (rouges conservées : 1 avant et après). *TF-3114, non clos :* le verdict CAP-1 de `render_page.py` au-delà de `--hauteur-max` (FAIL, exit 1, comme `run-oracles-design.mjs`) a été écrit (commit ee039cb) puis retiré par un commit d'annulation : `exemple-reference.html` de `digit-ai-schemas` mesure 71 642 px à 390 px (seuil 50 000), et le self-test de ce consommateur exige PASS de `render_page.py` sur cet exemple. Rendre le verdict demande de découper l'exemple ou de décider du sort de ce cas ; aucune assertion n'a été assouplie. *TF-3118 :* les PNG et le dossier temporaire portent un nom court (40 caractères au plus ; au-delà, 31 caractères et un CRC32 du nom entier) ; un chemin d'écriture de 260 caractères ou plus (limite Windows) est nommé (`CHEMIN TROP LONG`, longueur mesurée, remède : raccourcir `--out`) au lieu du conseil d'augmenter `--timeout` (avant : « FileNotFoundError … Augmenter --timeout »). *TF-3119 :* à l'init, l'onglet initial réécrivait le hash avant que le hash soit lu, et l'onglet visé ne s'ouvrait jamais ; le hash d'un onglet, d'un panneau ou d'un élément d'un panneau ouvre l'onglet au chargement et l'adresse reste telle que reçue. Les 8 copies embarquées de `tabs.js` du skill `intentions` sont reposées (`embarquer-composants.mjs --ecrire`, 99 copies à la parité). Banc : `run_chemin_capture_long`, `run_tabs_hash`, six fixtures V11 au `CAS_RENDU`, `tabs-hash-onglet-vise.html`.

**Correctif du 07/12/2026 (version 1.64.0 inchangée : le manifeste `versions-livrees.json` se pose à la livraison, par la session)** — **L'historique des versions quitte `SKILL.md` pour `CHANGELOG.md` (TF-3093, lot m2 de la campagne du 07/12/2026).** Correctif de structure : aucune règle, aucun seuil, aucun script, aucune fixture ne change. *Le fait* : `SKILL.md` portait 821 lignes d'historique avant sa première instruction, la section « Cibles de rendu » à la ligne 840 sur 1 414. Dans l'essai Harness² du 06/12/2026 sur ce skill (`mesure-reference.json`), 4 exécutions de la référence sur 6 ont lu `SKILL.md` en entier ou par décalage à partir de la ligne 832. Rejeu du 07/12/2026 sur l'abonnement, skill d'avant la coupe, 3 tâches sur 6 (T1 à T3, une passe) : 3 réussites sur 3, 3,2 à 3,9 millions de jetons relus en cache par exécution ; chaque exécution a lu `SKILL.md` en entier (« 0+tout »), deux ont relu ensuite à partir de la ligne 838. Le rejeu après la coupe n'a pas été joué : le quota de l'abonnement a atteint 0,80 à la première exécution, seuil de pause du protocole de l'essai. *Ce qui change* : les 821 lignes passent à l'identique dans ce fichier, dans leur ordre d'origine (le plus récent en tête), et `SKILL.md` garde son en-tête, sa version, une ligne qui renvoie ici, puis les règles en vigueur. *Mesure, `SKILL.md`, avant puis après* : 170 298 puis 49 397 caractères, 1 414 puis 594 lignes, première section à la ligne 840 puis à la ligne 20. *Lecteurs de l'historique cherchés, aucun n'a dû changer* : `run_perimetre_non_mesure` (les quatre oracles de `digit-ai-forge-design` et leur commande sont nommés dans les règles en vigueur, dès la ligne 1 225 d'origine, pas seulement dans l'historique ; vérifié sur le texte coupé), `run_compte_regles_en_prose` (les trois annonces de la plage L1–L40 de `SKILL.md` sont dans la description et dans les règles en vigueur), `maj-versions-livrees.mjs` (ne lit que l'en-tête). Aucune assertion n'est modifiée.

**1.64.0 (06/12/2026)** — **Une règle de lisibilité neuve, `L40` : le budget de mots d'une section de contenu, mesuré par `check_html.py` (TF-2813, lot h2 de la campagne du 06/12/2026).** Le 14/11/2026, une page publiée faisait lire 1 910 mots à son visiteur, dont la définition d'un mot du commanditaire, et aucun gabarit ne bornait le texte par section (récidive de TF-1142, TF-1283, TF-1751, TF-2346). `prompt-analyzer-l99` prescrit le budget au prompt (22a4235) ; L40 le mesure sur la page. La page ou son gabarit le déclare : `data-budget-mots="N"` (mots par section) sur `<html>`, `<body>`, `<main>` ou un conteneur, sans valeur pour le défaut du socle, `data-budget-mots-total="N"` pour la page entière. **Défaut : 250 mots par section**, le 90e centile de 300 sections des gabarits de documents du pilot (médiane 95, 75e centile 193, 90e centile 248, mesure du 06/12/2026, rapportée : les gabarits ne se rejouent pas depuis le socle). Comptés comme `wc -w`, hors table, pre, nav, svg, script et sous-sections. Une section relève son budget par `data-budget-mots` ET `data-budget-mots-motif` (8 caractères au moins). Échec, sur déclaration seulement : aucune page existante ne rougit ; `assets/boilerplate.html` porte `data-budget-mots` sur son `<main>`, donc toute page née du gabarit est jugée. Huit fixtures `l40-*` (4 rouges, 4 vertes, dont l'exemption motivée et le tableau non compté) et `run_l40_budget_de_mots` au banc, qui vérifie le compte cité contre un compte indépendant ; les 4 rouges échouent sur l'ancien `check_html.py` (8 échecs au banc, dont les 4 cas de messages).

**1.63.2 (06/12/2026)** — `render_page.py --etats-ouverts` ne plante plus sur un champ de recherche replié (TF-3019, moitié socle), et la cause de l'écart de largeur de table de TF-3067 est mesurée (lot h2 de la campagne du 06/12/2026). *TF-3019 :* le champ `input[type=search]` d'un panneau fermé (`hidden`, bouton `aria-expanded="false"`) faisait lever un `TimeoutError` de 30 s à `fill`, sans rapport JSON. Le premier champ visible se remplit (délai de 3 s) ; un champ replié, ou qui refuse la saisie, se déclare au `non_juge` (« champ(s) de recherche replié(s) … non rempli(s) »). Fixtures `etats-ouverts-champ-replie.html` (plantage avant, rapport et déclaration après) et `etats-ouverts-champ-visible.html` (champ rempli, rien de déclaré). *TF-3067 :* sur une même page, au même viewport, police embarquée chargée, `render_page` et Playwright nu mesurent la même table à 1 px près (2293 px de table, 1232 px de conteneur à 1280 px) ; la police absente ou `font-display: optional` donne le même repli aux deux (2337 px). L'écart de 1102 contre 1351 px n'est donc pas une mesure de table de `render_page` : dans son message de rognage, « disponibles » est la largeur du conteneur et « de contenu » celle de la table. Fixture `largeur-table-police-chargee.html` et un cas de concordance au banc (`run_fa6_polices`). La page du produit n'étant pas dans le socle, sa cause propre reste non établie.

**1.63.1 (06/12/2026)** — Le message de L2 de `check_html.py` cite les trois sorties que `render_page.py` accepte (TF-3102, RETOURS 20261206a de digit-ai-marketing, RP-238) : la colonne centrée (`.chap.lire`, `margin-inline:auto`) ou un voisin utile à sa droite, la page de données (`data-page="donnees"`, bride retirée), la colonne étroite déclarée (`data-colonne-ok` sur le conteneur brideur). Il conseillait de « borner la prose en ch », ce que le rendu refuse ensuite, puis il refusait le conteneur borné : trois allers-retours entre les deux oracles sur deux pages. Il dit maintenant de ne borner ni la prose ni le conteneur. Aucune règle ne change, seul le texte du constat : `l2-largeur-bridee.html` et `l2-conteneur-renomme.html` gardent leur constat L2 unique, et le banc porte 3 cas de plus sur le message.

**1.63.0 (06/12/2026)** — V11 de `render_page.py` reconnaît une grille de volets par la géométrie, et son exemption `data-alignement-ok` ne couvre plus que les enfants directs de l'élément qui la porte (TF-3090, RT-150, et TF-3091, RT-151, de Produit-82, lot e2 de la campagne du 06/12/2026). *TF-3090 :* un volet de mise en page devenu `section` pour lever NS1 faisait comparer ses boutons à ceux du volet voisin (10 px d'écart, bloquant de 1440 à 3840 px, un rejeu de 25 minutes pour le comprendre). Un enfant de la grille qui porte son propre cadre (une bordure, d'un côté au moins) et dont la hauteur dépasse quatre fois celle de son premier contrôle (la mesure de V30 pour une grille de panneaux) n'entre plus dans la rangée ; une cellule de champ encadrée mais basse reste comptée. *TF-3091 :* V11 cherchait l'exemption par `closest`, et posée sur la grille des volets elle faisait taire toute rangée de champs imbriquée. Elle dispense désormais la rangée dont la grille ou la boîte flexible la porte, ou dont un enfant la porte ; posée sur un ancêtre, elle ne couvre plus ce qui est imbriqué, et le message de V11 nomme l'élément qui doit la porter. V30 garde sa dispense par ancêtre. Fixtures : `ctrl-grille-de-volets.html` (verte : 1 constat avant, 0 après), `ctrl-rangee-dispense-grille.html` et `ctrl-rangee-dispense-cellule.html` (vertes), `ctrl-cellules-bordees-desalignees.html`, `ctrl-rangee-dispense-ancetre.html` et `ctrl-volets-dispense-rangee-imbriquee.html` (rouges : les deux dernières rendaient 0 constat avant, 1 après). **Rupture de lecture :** une page qui posait `data-alignement-ok` sur un ancêtre de sa rangée (le `main`, un `form`) voit sa rangée jugée de nouveau ; la pose se déplace sur la grille de la rangée.

**1.62.1 (05/12/2026)** — L2-filet de `render_page.py` ne juge plus une réponse mise en forme comme une colonne étroite (TF-3075, RT-139 de Produit-82). Un bloc qui contient un titre, une puce ou une cellule compte ses mots et ses lignes sur son seul texte courant ; à 3840 px, une réponse large de 18 % rendait 33 lignes pour 8 mots, et l'élargir faisait sonner L2-largeur. Un bloc sans titre, sans liste ni tableau garde la mesure d'avant. Fixtures `l2f-reponse-mise-en-forme.html` (1 constat avant, 0 après) et `l2f-colonne-prose-ecrasee.html` (vrai positif, 1 avant et après). Correctif écrit par l'agent du lot fd3 et appliqué par la session pilote.

**1.62.0 (05/12/2026)** — **Lot fa6 de la campagne du 05/12/2026 : `render_page.py` n'accuse plus le conteneur défilant que le socle prescrit pour une table large (TF-3066), et il mesure police chargée en le disant (TF-3067) ; retours du lot Produit-82 20261205h, RT-135 et RT-136.** *TF-3066 :* à 1024 px, une table de 1052 px dans un conteneur de 911 px qui défile et prend le focus ne fait pas déborder la page, et V1 l'accusait (la table et ses descendants), sous le seuil où le défilement est la parade prescrite (`composants.md` §6). V1 exclut désormais un élément de `<table>` dont le premier ancêtre à défilement horizontal tient dans la fenêtre, prend le focus (`tabindex` ≥ 0) et porte un nom accessible (`aria-label`, ou `aria-labelledby` vers un texte non vide) ; l'exclusion se compte et se dit en `unmeasured`. Un conteneur sans nom, sans focus, ou qui sort lui-même de la fenêtre reste accusé. Fixtures `v1-table-conteneur-defilant-nomme.html` (1 constat V1 avant, 0 après, 1 ligne non mesurée) et les trois rouges `-sans-nom`, `-sans-focus`, `-hors-fenetre` (accusées avant et après). *TF-3067 :* une table mesurait 1102 px pour `render_page` et 1351 px pour Playwright, police chargée, sans que la cause soit établie. L'attente de `document.fonts.ready` existait mais ne laissait aucune trace : elle se fait désormais dans le navigateur (borne 10 s) et se dit (`polices` du rapport de chaque largeur et ligne `[polices]` de la sortie : faces déclarées, chargées, en erreur, en cours) ; une face en erreur ou encore en cours, ou une attente qui atteint sa borne, se range en `unmeasured` (« police de repli »), sans ajouter de bloquant. Fixtures `polices-chargees.html` (face réelle embarquée : chargée, aucun doute), `polices-en-erreur.html` (fichier absent : un doute, avant : aucun bilan). Cause de l'écart de 249 px : non établie, déclarée.

**1.61.1 (05/12/2026)** — Le compte de cas de lisibilité que `references/lisibilite.md` annonce passe de 137 cas dont 78 rouges à 142 dont 80, le nombre que le banc mesure après les cas du lot fa1 (lot fa5). Aucune règle ne change.

**1.61.0 (05/12/2026)** — **Lot fa1 de la campagne du 05/12/2026 « Traite tous les TODOs & retours » : dix sujets d'oracles qui accusaient à tort, corrigés (TF-2809, TF-2817, TF-2839, TF-2987, TF-2816, TF-2814, TF-2825, TF-2992, TF-3012, TF-3026), chacun avec sa fixture verte et la rouge du vrai positif conservée.** Version MINEURE : trois déclarations neuves (`contenu: site`, `titres-imposes`, `--ecart-feuilles-mm`), dix retraits d'accusations à tort, aucun seuil existant ne bouge, aucune règle neuve.
*TF-2809 et TF-2817, `render_page.py` (V4, V7).* Une animation SVG figée par phase rendait 33 à 42 V4 et 2 V7 par mesure, tous sur des calques d'autres phases. Cause : `visible` ne lisait que l'opacité de l'élément ; l'opacité d'un groupe cache ses enfants, et un trait dont `stroke-dasharray` et `stroke-dashoffset` laissent tout le chemin dans un blanc n'est pas peint. L'élément est désormais hors mesure quand l'opacité effective (produit de celle des ancêtres) vaut 0, ou quand son tracé est masqué par ses tirets (`pathLength` pris en compte) ; la passe des flèches (V4, tracé) et ses formes de fond suivent la même règle. Une cible locale peut porter une requête ou un fragment (`banc.html?phase=2`, `page.html#chap3`) : `cibler` garde le fichier, un fichier qui existe tel quel reste prioritaire. Recette : `calques-phases-figees-verte.html` (`?phase=2`, 0 V4 et 0 V7 ; avant : 2 V4 et 2 V7), son témoin `?phase=1` (le calque 1 montré : 1 V4, 1 V7) et `calques-phases-figees-rouge.html` (défauts peints : 3 V4, 1 V7), `run_calques_phases_figees` (8 cas) de `scripts/self_test.py`. Chaque mécanisme (opacité effective, tirets) est nécessaire seul : retirer l'un laisse la verte à 2 V4.
*TF-2839, `check_format_a4.py`.* La borne d'écran vaut `--pages` feuilles : N × 297 mm plus N × 20 mm d'espace d'écran entre les feuilles dès N ≥ 2 (`--ecart-feuilles-mm`, valeur choisie ici), et reste 297 mm exactement pour une page (TF-1882 ne s'assouplit pas). Une affiche de 5 feuilles à 1 565,5 mm contre 297 mm en 4 largeurs FAIL passe à la borne de 1 585 mm. Recette : `format-a4-trois-feuilles.html` (verte, 933 mm pour 951 mm admis ; avant : 4 largeurs FAIL), la même page avec `--pages 1` (rouge, 297 mm) et `format-a4-trois-feuilles-ecran-haut.html` (rouge, bandeau d'écran de 300 mm : 1 247 mm pour 951 mm).
*TF-2987, `check_html.py` (L19, L5).* L19 ne juge plus un sélecteur dont le sujet ne désigne aucun élément de la page (18 maquettes refusées sur la feuille commune d'un portail) ; un sujet illisible reste jugé. L5 lisait `.brand-mark` comme un surlignage (le tiret est une frontière de mot) : le jeton `mark` est l'élément `<mark>` ou la classe `.mark`. Fixtures : `l19-selecteur-sans-element-rendu.html` et `l5-marque-de-logo-flex.html` (vertes), `l19-coupure-en-prose.html` et `l5-surlignage-casse-mot.html` restent rouges.
*TF-2816, `check_html.py` (A5, EC-8).* `:root` lu dans une feuille liée relève déjà de la classe `page-servie` (TF-2543, fixture `page-servie-accueil`) : rien à ajouter, ce point était fait. A5 compte la taille d'une feuille sans ses commentaires (une feuille de jetons documentée, 37 Ko dont l'essentiel en commentaire et 17 règles, était « non parsable » : `a5-feuille-jetons-commentee.html`) ; `a5-feuille-ecrasee.html` (du texte, pas du commentaire) reste rouge. Un titre imposé par un contrat se déclare dans la page, `<meta name="titres-imposes" content="titre | titre">` et `<meta name="titres-imposes-par" content="le contrat">` (le second exigé, comme dans le Markdown source, TF-1974) : EC-8 le reçoit en en-tête (`ec8-titre-impose-par-contrat.html` : 0 constat ; avant : 1 ; `ec8-titre-annonce-sans-contrat.html`, sans déclaration : reste refusée).
*TF-2814, `check_markdown.py` (M10).* Un texte de site se déclare en en-tête (`contenu: site`, ou `titres_imposes:` ET `titres_imposes_par:`) : M10 n'exige plus de mode d'emploi sous un tableau de plus de 12 lignes, et le dit en avertissement. Le même texte sans déclaration reste refusé (`m10-tableau-long-rouge.md`, `m10-titres-imposes-sans-contrat-rouge.md`). *Écart au libellé du registre* : la proposition citait `lecteur:` au frontmatter ; `lecteur` est déjà exigé de tout document par la règle D11 de l'oracle d'écriture, il exempterait M10 partout : la déclaration est `contenu: site`.
*TF-2825, `check_html.py` (L3) et `render_page.py` (V24).* Un marqueur décoratif (classe réservée, `aria-hidden="true"` lui-même ou sur un ancêtre, aucun texte) n'est plus une valeur à légender : `l3-pastille-decorative.html` (verte) ; `l3-pastille-sans-legende.html` (couleur seule non déclarée décorative) et `l3-pastille-texte-sans-legende.html` (la pastille qui montre « 12 ») restent rouges. V24 (prose étroite d'une page de données) lit `data-colonne-ok` valide comme `data-mesure-lecture` : une mesure étroite voulue se déclare une fois (`donnees-prose-colonne-declaree.html` : 0 ; avant : 1 ; `donnees-prose-etroite.html` reste à 1).
*TF-2992, `render_page.py` (V30).* V30 ne juge un champ et un bouton que dans un conteneur de rangée : une boîte au plus quatre fois plus haute que la plus haute des deux. Une grille de page à deux panneaux n'en est pas une (`v30-champ-bouton-grille-de-page.html` : 0 ; avant : 1) ; `v30-champ-bouton-flex-start.html` et `v30-champ-bouton-en-ligne.html` gardent leur 1. Le facteur 4 est choisi ici, non calibré sur le parc.
*TF-3012, `render_page.py` (V28).* Une tranche qui croise une colonne `data-colonne-ok` n'est plus jugée : le remède que le message nomme lève V28 comme V23 (`equilibre-rail-colonne-declaree.html`, rail de navigation et colonne déclarée : 0 à 1 280 et 1 920 px ; avant : 1) ; `equilibre-rail-colonne-non-declaree.html` reste à 1.
*TF-3026, `digit-ai-schemas/assets/exemple-reference.html` (1.0.6).* Les 6 tables de 8 lignes ou plus portaient la recherche de page (`find-in-page.js`), qui surligne sans masquer : G14 (`oracle-filtres-tableau`) refusait 6 tables sur 6. Chaque table porte son champ `data-table-search`, `visibilite-lignes.js` et `table-search.js` sont embarqués (`embarquer-composants.mjs --poser`), l'impression réaffiche les lignes masquées. G14 : 6 constats puis 0, verdict FAIL puis PASS (les 16 constats G13 de facettes, antérieurs, restent).
*Non traité* : TF-2880 et TF-2881 visent `client-a-page-html` et `client-a-schemas`, qui ne sont ni dans ce dépôt ni sur le poste (voir le rapport de la campagne).

**Correctif du 03/12/2026 (version 1.60.0 inchangée : le manifeste `versions-livrees.json` se pose à la livraison, par la session)** — **`render_page.py` ferme toujours son pilote Playwright et son navigateur, et un démarrage qui échoue ou traîne sort en SKIP motivé (exit 2), jamais en traceback ni en processus pendu (TF-2957, constat de forge-design du 30/11/2026).** Correctif : aucune règle, aucun seuil, aucune famille ne bouge. *Le fait* : le 30/11/2026, sur un poste chargé, 3 critiques sur 8 de `run-oracles-design --rendu` se sont arrêtées après 300 s sans calcul, dont 2 avec un rendu en SKIP « PlaywrightContextManager sans _playwright » ; forge-design 17be65a borne désormais chaque enfant, la cause côté `render_page.py` n'était pas diagnostiquée. *Ce qui a été mesuré* (faux pilote posé par `sitecustomize`, le vrai pilote n'a pas été pris en défaut) : (1) `with sync_playwright() as p` n'a aucun délai, un pilote vivant mais muet suspend `__enter__` à l'infini, à 0 % de processeur (sorti de lui-même : jamais, 47 s de mesure puis arrêt par la recette) ; (2) un pilote mort ou qui coupe sa connexion pendant `__enter__` fait lever « no attribute '_playwright' » sans que `__exit__` se joue, donc sans que le pilote soit arrêté ; (3) `browser.close()` n'était pas dans un `finally`. *Ce qui change* : `pilote_playwright` et `navigateur_chromium` (deux gestionnaires de contexte, fermeture dans un `finally`) ; le démarrage est borné (`RENDER_PAGE_PILOTE_DEMARRAGE_S`, 90 s) et l'arrêt aussi (`RENDER_PAGE_PILOTE_ARRET_S`, 30 s) par un garde qui arrête le pilote et ses descendants par son PID ; un pilote ou un navigateur qui ne démarre pas sort sur stderr en « SKIP : rendu NON JOUE », exit 2, sortie standard vide (les consommateurs qui lisent le JSON rendent déjà SKIP sur une sortie illisible). Une erreur en cours de rendu reste un traceback, exit 1, comme avant. *Recette* : `run_cycle_de_vie_playwright` de `scripts/self_test.py`, 6 cas : pilote mort, pilote muet (démarrage borné à 5 s, faux pilote arrêté), navigateur introuvable (vrai pilote), fermeture quand le corps lève et arrêt borné (doublures de Playwright), rendu normal inchangé. Sur le code d'avant : 1 cas sur 6 passe (le rendu normal).

**1.60.0 (02/12/2026)** — **La recherche d'un tableau masque les lignes (`table-search.js`, TF-3014, retour Produit-82 du 02/12/2026), et `find-in-page.js` ne surligne plus le texte d'une commande.** Version MINEURE : un composant neuf, un comportement de composant resserré, aucune règle de `check_html.py` ni seuil ne bouge. *Le fait* : la règle L4 « filtre, tri et recherche » se disait tenue avec `find-in-page.js`, qui surligne sans masquer ; sur une table de 45 lignes, la saisie d'un nom laissait 45 lignes sur 45 et affichait « 1 occurrence », et le porteur a jugé la recherche cassée (10 tables du produit portaient ce champ). *`assets/table-search.js`* : la saisie masque les lignes qui ne correspondent pas (casse et accents ignorés, plusieurs mots en ET, le texte d'un bouton ou d'une liste non cherché), par l'arbitrage partagé `visibilite-lignes.js` sous l'attribut `data-rech-cache` : une ligne est vue quand la recherche ET les filtres de colonne la laissent voir ; compteur tenu par le composant de filtres ; « Tout réafficher » vide aussi la saisie ; documenté à côté de L4 dans [references/composant-recherche-tableau.md](references/composant-recherche-tableau.md). *`assets/find-in-page.js`* : le texte d'un `<button>`, d'un `<select>`, d'une `<option>` et d'un `<label>` n'est plus enveloppé ni compté ; la table du produit débordait de 20 px à 1024 px. *Recette* : `run_recherche_tableau` (`fixtures/tf-recherche-tableau.html`, 45 lignes, l'asset réel dans Chromium : saisie, combinaison avec un filtre dans les deux ordres, état vide, repli sans arbitrage, témoin du sens rouge) et `run_recherche_commandes` (paire `recherche-libelles-commandes.html` verte et `recherche-libelles-commandes-ancienne.html` rouge, la copie gelée du composant d'avant) de `scripts/self_test.py` ; les copies embarquées de `find-in-page.js` sont reposées (`embarquer-composants.mjs --ecrire`, digit-ai-schemas 1.0.5). La fixture `recherche-bouton-inline-flex.html` garde ses 16 attendus d'avant, mot pour mot : son « bouton » est désormais un lien `role="button"` en `inline-flex`, seule forme flexible dont le texte reste fouillé. Côté `quality-oracles` : G14 d'`oracle-filtres-tableau` joue la saisie dans un navigateur (quality-oracles 2.48.0).

**1.59.0 (30/11/2026)** — **Les grappes de Modern Web Guidance que le socle ne jugeait pas entrent en avertissement, avec leur attribution CC-BY 4.0 (A-1, réponse « A1 » du porteur le 30/11/2026, étude 20261130h, option O3).** Version MINEURE : quatorze règles neuves, toutes en avertissement, aucun échec nouveau, aucun seuil existant ne bouge ; `--regles` reçoit une famille `K`.
*Les contrôles, `scripts/check_html.py` (bloc K, `check_modern_web_guidance`).* Chaque code reformule une prescription du guide en règle sur un fichier statique : **K2** champ sans libellé (le `placeholder` seul ne nomme pas) · **K4a** plus d'un `main` visible · **K4b** `nav` multiples dont une sans nom · **K4c** focalisable sous `aria-hidden="true"` ou à rôle `presentation` · **K5a** zoom bloqué par le viewport · **K5b** hauteur fixe sur du texte · **K6a** `tabindex` positif · **K6b** `tabindex="0"` sur un élément déjà focalisable · **K7** `<pre>` défilant sans `tabindex` · **K8** `<img>` sans dimensions ni `aspect-ratio` · **K12** mots produits par `content` (hors `@page`, hors texte alternatif posé) · **K13a** `<svg>` ni masqué ni nommé · **K13b** graphique d'au moins douze formes sans description longue · **K18** `user-select: none` sur du texte de contenu. Sortie déclarative : `data-k-ok="K2 <raison>"` (le code, puis au moins un mot de raison). `check()` les joue avec `regles="tout"` (le défaut) et `"K"`, pas avec `"L"` ni `"charte"` ; le jeu de règles publie les 14 codes (l'empreinte change, une règle s'ajoute) ; le non-jugé dit ce qui reste hors du jeu. La lecture est celle de la feuille sans cascade ni spécificité : un sélecteur à pseudo-classe ou à combinateur `+` `~` n'est pas jugé. Les seuils de K13b (douze formes) et de K18 (quarante caractères de texte) sont des propositions de ce lot ; le porteur peut les déplacer.
*Ce qui ne se mécanise pas sur un fichier statique, et n'a pas été forcé* : K1 (contraste non textuel) et K3 (cibles tactiles), qui se mesurent au rendu ; l'espacement réel du texte (K5) ; K11 (`content-visibility`), un essai à mesurer avec l'export PDF ; K19 (revue de quatre composants). Les règles écrites sans contrôle de l'étude (`prefers-reduced-motion` : treize règles, indicateur de focus : cinq) restent à mécaniser : la consigne de ce lot ne les nommait pas.
*Les règles écrites, `references/bonnes-pratiques.md`.* K9 (recouvrements natifs : `dialog`, `popover`, fermeture visible, nom accessible), K10 (`details` et `summary`), K14 (mode contraste forcé), K15 (pause du mouvement, trois clignotements par seconde au plus) et K16 (lien d'évitement) y entrent, ainsi qu'une section 9 qui tient la table des contrôles K. **Correction au passage** : le § 3 recommandait une requête Google Fonts et un `preconnect`, ce que l'autonomie réseau (A1) interdit ; il prescrit maintenant l'absence de requête de police et renvoie à `exporter_pdf.py` pour l'embarquement au PDF. Deux mentions voisines du même défaut (§ 6, « Embarquer les fonts », et § 8, « hormis web fonts ») sont corrigées dans le même geste.
*Écartées nommément* : les onze prescriptions de l'étude classées en contradiction avec cinq décisions du socle (dont `color-scheme: light dark` et `prefers-color-scheme`, le socle reste en thème clair, G1 et L38), et les 549 hors périmètre. **Attribution** : `ATTRIBUTION.md` (source, adresse, commit `9eb7c28`, licence des guides, mention « adapté »).
*Bruit mesuré* (`check(regles="K")`, 30/11/2026, sur 873 pages HTML versionnées de 8 dépôts : digit-ai-forge-agents, -design, -audit, -development, -ops, -organization, -tests et le pilot ; 0 erreur de lecture, aucun échec) : **94 pages accusées**, dont 77 sur 780 fixtures de recette (beaucoup sont des rouges d'autres règles) et 17 sur 93 autres pages. Par code : K5b 43, K8 23, K13b 18, K2 9, K7 4, K12 3, K13a 2, K4b 2, K4a 2, K5a 1 ; K4c, K6a, K6b et K18 : 0 page. Sur les 93 pages hors fixtures : K13b sur 11 pages (quatre gabarits de `digit-ai-schemas` et sept schémas ou rapports du pilot et de forge-development : des diagrammes sans légende longue, de vrais cas), K7 sur 4 pages (vrais cas), K12 sur 2 gabarits du pilot (« Étape » écrit par `content`, vrai cas), K8 sur 2 pages témoins, K4a sur 2 gabarits de documents du pilot qui basculent leurs vues par une classe CSS que la lecture statique ne voit pas (faux positifs, dispensables par `data-k-ok`). **K5b est le plus bruyant** : 43 pages, dont 4 hors fixtures ; deux motifs justes ont été retirés de la règle après la première mesure (53 pages), `.sr-only` à 1 px et les éléments de tableau, où `height` vaut un minimum. Rien ne passe en bloquant tant qu'une mesure sur les pages livrées des produits n'a pas été faite : les produits consommateurs n'ont pas été rejoués.
*Recette* : `run_modern_web_guidance` de `scripts/self_test.py`, 50 cas : 28 fixtures (une rouge et une verte par code, `k2-champ-sans-libelle.html` et `k2-champ-libelle.html` jusqu'à `k18-user-select-chrome.html` ; la rouge n'émet que son code, la verte aucun), la ligne de commande (exit 0, `--regles L` muet), 13 jouets (dispense motivée, héritée, sans raison, d'un autre code ; `nav` unique ; `label` vide ; `aria-labelledby` fantôme ; `template` ; `@page` ; viewport `user-scalable=yes` ; `.sr-only` ; cellule de tableau ; hauteur fixe qui reste accusée), les 14 codes publiés au jeu de règles, l'attribution (cinq mentions), et l'absence dans les références du thème sombre imposé comme de la requête Google Fonts recommandée (3 jouets, 2 fichiers).

**1.58.0 (30/11/2026)** — **Lot Produit-86 - RETOURS - 20261130b, RA-7 puis RA-6 (ordre du porteur « A5 », 30/11/2026) : `check_impression.py` juge un titre de chapitre isolé en bas de page imprimée, et le boilerplate porte la règle d'impression qui l'évite.** Version MINEURE : une règle neuve dans un script existant (elle accuse des pages qui passaient), une règle d'impression neuve dans le gabarit (elle ne change que l'impression), aucun seuil existant ne bouge.
*RA-7, `scripts/check_impression.py`.* Le fait : une synthèse de direction de 5 pages (`run-oracles-design --rendu` PASS, `check_html` PASS) fermait sa page 1 sur le titre « 2. Ce que nous demandons à la direction » suivi de 2 lignes ; le porteur l'a vu à l'œil. Ce qui change : le script lit, sur le PDF de l'impression par défaut (Chromium, média print, `@page` de la page), le texte de chaque page, localise chaque `h2` visible à l'impression (texte et taille de police lus au DOM, position lue au PDF, une occurrence de sommaire se départage par la taille) et accuse un `h2` suivi de moins de `--min-lignes` lignes (4 par défaut, seuil choisi ici) sur sa page, la dernière page exceptée. Les lignes des boîtes de marge `@page` (en-tête, pied « Page N / M ») sont retirées du compte, par leur contenu déclaré dans la feuille ou par leur répétition au même endroit sur plusieurs pages. Un titre que le PDF ne permet pas de retrouver est compté et dit, jamais un PASS muet. Lecteur du PDF : pymupdf, la dépendance que le script déclarait déjà (SKIP motivé, exit 2, sans lui ; le prototype de la session, lui, lisait le PDF avec pypdf). Recette : quatre fixtures de trois pages (`impression-titre-isole-rouge.html`, `-verte.html`, `-reserve-rouge.html`, `-reserve-verte.html`) et onze cas de `run_fa4_titre_isole` (self-test). Preuve rouge puis verte sur les pages du produit : indice b, « 2. Ce que nous demandons… » page 1/5 suivi de 2 lignes (FAIL) ; indices c et d, 12 lignes au moins sous chaque titre jugé (PASS).
*RA-6, `assets/boilerplate.html`.* Sous `@media print` : `h2, h3, h4, .lede, h2 + p` en `break-after: avoid` (alias `page-break-after`) ; `main h2` insécable avec une réserve d'espace (`main h2::after { height: var(--reserve-titre); margin-bottom: calc(-1 * var(--reserve-titre)) }`, jeton `--reserve-titre: 40mm` dans `:root`) ; `.card.longue` sécable (les cartes courtes restent solidaires) ; `.garder-ensemble` insécable. Voir « La page IMPRIMÉE se mesure aussi » pour le motif et les limites. Les `.card` du boilerplate ne changent pas ; une page qui part du gabarit reçoit la règle, une page déjà livrée ne la reçoit pas.

**1.57.0 (28/11/2026)** — **Lot de la campagne du 28/11/2026 sur les lots Produit-82 (RT-75) et Produit-86 (RA-3, RA-4) du 27/11 : la recherche ne change plus la mise en page d'une boîte flexible (TF-2919), L18 voit l'identifiant à tiret et les codes CWE et OWASP (TF-2920), L38 reconnaît une fiche qui porte l'identifiant de la ligne (TF-2921).** Version MINEURE : trois corrections qui accusent plus de pages ou en retirent un défaut de mise en page ; aucune règle neuve, aucun seuil ne bouge.
*TF-2919, `find-in-page.js`.* Dans un bouton `inline-flex` ou une rangée `display: flex`, le texte nu et le `<mark>` deviennent des éléments à part de la boîte : les espaces en bordure disparaissent et le libellé perd ses retours à la ligne (un tableau de 1027 px dans une fenêtre de 1024 chez un produit, contourné par un `<span>` autour du libellé). Le texte trouvé dans une boîte flexible ou en grille est enveloppé, surlignage compris, dans UN `<span class="find-run">` que la frappe suivante retire : un seul élément de la boîte, comme le texte nu qu'il remplace ; hors de ces boîtes, rien ne change. Recette : `recherche-bouton-inline-flex.html`, 16 cas dans `run_recherche_mise_en_page` de `scripts/self_test.py` (dimensions du bouton, du tableau et de la rangée avant, pendant, après ; occurrences comptées ; DOM identique ; témoin : le `<mark>` nu du mécanisme d'avant change la hauteur du bouton). Sur le code d'avant : 10 cas sur 16 passent, les 3 mesures de dimensions pendant la recherche et les 3 comptes d'enveloppes échouent. Les copies embarquées du composant (`fixtures/recherche-composants.html`, `digit-ai-schemas/assets/exemple-reference.html`) sont reposées par `embarquer-composants.mjs --ecrire` (digit-ai-schemas 1.0.4).
*TF-2920, L18 (`check_html.py`, `RE_RENVOI`).* Une page de rapport de pentest citait 41 identifiants de constat (`EL-02`, `MO-01`) et des codes `CWE-798`, `A07:2021`, `API2:2023` sans lien ni infobulle : PASS à `check_html`, PASS à `run-oracles-design`. Le motif lit désormais `[A-Z]{2,3}-\d{2,3}` (hors préfixes de normes de trois lettres au plus : `SHA-256`, `UTF-16`, `AES-256`), `CWE-\d+`, `A\d{2}:\d{4}` et `API\d+:\d{4}` ; échec bloquant comme les formes d'origine, `data-codes` et `data-code-glose` inchangés, L18 bis compte aussi ces préfixes (`data-legende-codes="EL-"`). `T4` reste une famille déclarée par `data-codes`. **Bruit mesuré** : voir `references/lisibilite.md`, L18 (jeton) (3,1 % des pages du parc changent de constat L18 ou L38, tous identifiants de livrable). Deux fixtures du skill (`l4-exemption-facette-*`) citaient `REF-001`… nus : elles portent maintenant le remède (légende et glose), leur règle attendue ne change pas. Fixtures : `l18-identifiants-tiret-et-codes.html` (rouge), `l18-identifiants-tiret-et-codes-glose.html`, `l18-normes-a-tiret-hors-motif.html`, `l18bis-identifiants-tiret-sans-legende.html` (rouge) et `l18bis-identifiants-tiret-explique.html` (vertes).
*TF-2921, L38.* La section visée par une ligne de listing est aussi reconnue quand la première cellule est un identifiant seul et que la cible le porte dans son `id` ou dans son en-tête (début ou non) ; un identifiant plus long n'est pas le sien (`el-020`). Avertissement, seuil de 15 mots et `data-renvoi-ok` inchangés. Fixtures : `l38-identifiant-seul-fiche-par-id.html` et `l38-identifiant-seul-fiche-par-entete.html` (rouges), `l38-identifiant-seul-fiche-autre-constat.html` (verte).
*Écart au libellé du registre* : la charte `client-a-page-html` (L18, L17 et L38 à y porter) n'est pas dans ce dépôt ni sur le poste ; la partie « charte Client-A » de TF-2920 et de TF-2921 reste ouverte (voir le rapport de la campagne).

**1.56.0 (27/11/2026)** — **Lot de la campagne du 27/11/2026 sur les lots Produit-82 des 26 et 27/11 : un champ et son bouton se jugent à la hauteur (V30, TF-2902), la gouttière d'étiquettes ne juge plus du contenu et lit sa dispense (L2, TF-2898), un dépliant de filtre sort de L9 (TF-2903), la capture pleine page met les éléments collants à plat (TF-2904).** Version MINEURE : une famille neuve (`champ_bouton_desaligne`, bloquante), trois corrections qui retirent des accusations à tort ; aucun seuil existant ne bouge.
*(TF-2902 d'abord, V30.* Le fait : 14 écarts à 1920 px sur des pages jugées PASS, dont un champ de 52 px face à un bouton de 40 px. Pourquoi V11 (`controles_desalignes`) les laissait passer, mesuré sur deux fixtures : V11 ne compare que le **bord haut**, et seulement les **enfants d'une grille ou d'une boîte flexible** ; un champ de 52 px et un bouton de 40 px qui partent du même haut (`align-items:flex-start`) ont le même haut, et un champ et un bouton **en ligne** dans un `<form>` de bloc ne sont les enfants de rien (0 constat V11 sur les deux, verdict PASS). L2 et L26 ne mesurent ni l'un ni l'autre (largeurs de texte ; page de données pleine largeur). Ce qui change : pour un champ de saisie visible (`input` textuel, `select`, `textarea`) et un `button` visible d'un même formulaire ou conteneur de rangée (le champ, ses trois premiers ancêtres, ou son `form`, jamais `body`, `html`, `main`), dont les boîtes se recouvrent verticalement de plus de 4 px et se tiennent côte à côte, un écart de **haut ou de hauteur supérieur à 1 px** est un constat bloquant, un par conteneur. Dispense : `data-alignement-ok` (celle de V11). Hors rangée, non jugé : bouton incrusté dans le champ, bouton empilé, case ou radio, `select` à liste ouverte, contrôle en `position: absolute|fixed`, tableaux, navigations et panneaux `.tf-panel` (comme V11). **Bruit mesuré** : 0 page accusée sur les 441 fixtures que le skill portait au départ (`mesurer_bruit.py`, 1 920 px, état initial, 441 rendus, 0 échec de rendu ; sept de ces fixtures portent à la fois un champ et un bouton, aucune n'est accusée, y compris aux 1 440 px) ; mesuré ici le 27/11/2026. Sur les 80 autres pages HTML versionnées du dépôt (assets, gabarits, fixtures des autres skills ; 1 920 px, état initial, 0 échec de rendu) : **2 pages accusées, deux vrais écarts** — `digit-ai-schemas/assets/exemple-reference.html` (champ de recherche de 42,8 px face à un bouton de 44 px ; corrigé dans ce lot par `min-height: 44px` sur le champ, digit-ai-schemas 1.0.3, parce que le self-test de digit-ai-schemas, rejoué par celui du socle, la refusait) et `make-it-better/assets/page-versions.html` (liste de 40 px face à un bouton de 42,8 px ; non corrigée, hors du périmètre du lot). Les produits consommateurs et les états ouverts n'ont pas été rejoués. Recette : `v30-champ-bouton-flex-start.html` et `v30-champ-bouton-en-ligne.html` (rouges, 1 constat V30 et 0 V11), `v30-champ-bouton-alignes.html` et `v30-champ-bouton-dispense.html` (vertes, 0).
*TF-2898, L2.* Une grille à deux pistes qui porte deux sections de contenu, la première avec peu de texte, rendait « colonne d'étiquettes » bloquant, et `data-colonne-ok` n'en dispensait pas. La mesure de la grille ne juge plus une piste dont l'enfant contient un titre (h2 à h6) ou porte au moins deux blocs de contenu visibles (`p`, `ul`, `ol`, `dl`, `table`, `figure`, `section`, `article`, `div`, `form`, `pre`, `blockquote`, `details` : des liens ou du texte en ligne n'en font pas, une colonne de liens non déclarée comme navigation reste accusée, `nav-laterale-non-declaree.html`), et lit `data-colonne-ok` (valide, TF-2677) sur la grille ou un ancêtre. Rouges d'origine inchangées (`l2g-gouttiere-etiquettes.html` : 1), contre-épreuve `l2g-etiquette-un-seul-enfant.html` (1) ; vertes `l2g-pistes-de-contenu.html` (2 constats avant, 0 après) et `l2g-etiquettes-dispensees.html` (1 avant, 0 après).
*TF-2903, L9 (`check_html.py`).* Un `<details>` dont le contenu est un groupe de contrôles de formulaire (au moins deux `input` checkbox ou radio, ou un `fieldset`) sort de L9 : « détail vide » et « cache trop peu » le visaient comme un dépliant d'explication. Une seule case ne fait pas un groupe. Les trois `l9-*` d'origine restent rouges ; `l9-depliant-filtre-cases.html` (verte, 2 constats avant, 0 après) et `l9-depliant-une-case.html` (rouge, 1).
*TF-2904, capture pleine page.* La page était défilée au moment de la capture (un lien d'ancre, la recherche) et un en-tête `position: sticky` ou `fixed` était peint à l'endroit de la fenêtre : bande vide en tête, en-tête à 880 px CSS. Le temps de la seule capture pleine page, `render_page.py` (`capturer_pleine_page`, cinq sites d'appel) met `sticky` à `static` et `fixed` à `absolute` (le `static` d'un élément hors flux allongerait la page de sa hauteur), puis rétablit valeur et priorité en ligne, même si la capture échoue. Les constats de 14 fixtures à éléments collants sont identiques avant et après (mesuré à 1 440 px). Fixtures `capture-collant-defile.html` et `capture-fixe-defile.html` : la bande de l'en-tête était à 880 px, elle est à 0 ; la recette lit les pixels du PNG.)*

**1.55.0 (26/11/2026)** — **La valeur rognée d'un champ de saisie ne passe plus (V8, famille `contenu_rogne`, TF-2886, RT-55 du lot Produit-82 20261125g).** Version MINEURE : la famille existante mesure un objet de plus, aucune famille neuve, aucun seuil déplacé.
*Le fait* : un champ numérique large de `9ch` affichait « 10000( » au lieu de « 100000 » sous une police plus large que celle qui avait servi au calcul du `ch` (un `ch` se résout dans la police de l'élément qui porte la largeur, pas dans celle du champ qu'elle borne). `render_page` rendait PASS aux 7 largeurs, `contenu_rogne` vide, `run-oracles-design` 16/16 ; seule la capture l'a montré. *La cause* : TF-0847 avait retiré `input` et `select` de la mesure parce qu'un champ de texte libre défile nativement ; il ne restait aucune mesure du tout pour une valeur qui doit se lire d'un coup.
*Ce qui change* : pour chaque `input` et `select` visible, `render_page.py` mesure la largeur du texte affiché dans la police **calculée** du champ (une copie hors écran stylée pareil : famille, corps, graisse, chasse, crénage, interlettrage, variantes, `text-transform`) et la compare à la largeur utile (`clientWidth` moins les marges intérieures et le retrait de première ligne). Un dépassement de plus de 1 px est un constat `contenu_rogne` localisé (sélecteur, valeur, largeurs mesurées), à chaque largeur jugée, bloquant comme le reste de la famille. Portée : la valeur d'un champ n'est jugée que si elle est **numérique par nature** (`type=number` ou `tel`, `inputmode` `numeric`, `decimal` ou `tel`, ou un nombre écrit en texte) ; l'option choisie d'un `select` et le `placeholder` d'un champ vide le sont toujours. Un champ de texte libre à valeur longue reste exempt (TF-0847). Sortie : `data-rognage-assume` sur le champ, comme ailleurs dans la famille.
*Ce que la mesure ne voit pas* : la flèche d'un `select` et le bouton d'un `type=number` ne sont pas retranchés de la largeur utile (la mesure peut se taire sur une valeur qui touche la flèche, jamais accuser un champ qui montre sa valeur en entier) ; les champs de date et d'heure, dont l'affichage est localisé, et les `textarea`, dont le texte se replie, ne sont pas mesurés.
Recette : `rogne-champ-valeur-rognee.html` (rouge, 9ch, 5 champs : 0 constat sur l'ancien code, 5 ensuite) et `rogne-champ-valeur-entiere.html` (verte, 24ch, 0) dans `CAS_RENDU` de `scripts/self_test.py` ; `rogne-champ-saisie.html` garde 0. Bruit mesuré : 0 constat `contenu_rogne` sur les 29 autres fixtures du skill qui portent un `input` ou un `select`, à 1 440 px (mesuré ici ; le parc des dépôts consommateurs n'a pas été rejoué).

**1.54.1 (25/11/2026)** — **Le skill prescrit le lanceur complet de `quality-oracles` avant tout sceau et toute publication (TF-2870, RT-42 du lot Produit-81 20261124a).** Version CORRECTIVE : une section neuve de prescription, aucune règle ni verdict ne change.
*Le fait* : un dossier d'architecture HTML a passé `check_html.py`, `render_page.py` et `run-oracles-design`, a été scellé, enregistré et poussé ; le verrou « livré » du produit a exigé ensuite le compagnon `.oracles.json` du lanceur complet, qui a relevé 10 oracles en échec (chapitres sans chapeau, tableaux sans exemple de lecture, en-têtes sans glose, chiffres sans source, page sans phrase d'intention, mesure de lecture et largeur du contenu fausses à 2 560 et 3 840 px). Coût : 2 indices de plus, 6 déplacements, 3 commits et 3 envois. La section « Avant de sceller ou de publier » nomme la commande, le verdict exigé et le compagnon daté après la dernière écriture. **Ce que cette forge ne porte pas** : le poseur de sceau (`verifier-jugement --sceller`) est un script du pilot ; le refus du sceau sans compagnon PASS relève de lui, pas de ce skill. Recette : `run_prescription_lanceur_complet` de `scripts/self_test.py` (verte, et deux rouges jouets).

**1.54.0 (25/11/2026)** — **Lot de la campagne du 25/11/2026 : la taille du texte courant est bornée vers le haut (V29, TF-2882, TF-2874), et le message de V18 met la déclaration en tête.** Version MINEURE : une famille neuve, un message réécrit, aucun verdict existant ne change (0 page accusée sur 346 pages versionnées de 11 dépôts, mesuré à 2 560 px).
*Le fait* : deux produits (lots Produit-87 20261124b et Produit-81 20261124c) ont fait passer V18 (135 caractères par ligne à 2 560 et 3 840 px) en asservissant la police à la fenêtre, `html{font-size:clamp(16px, calc(1.25vw - 8px), 48px)}`, soit un texte courant à 24 px à 2 560 px et à 41 px à 3 840 px. V18 compte des caractères par ligne : agrandir la police en retire sans toucher à la largeur de la ligne, et aucun oracle ne bornait la taille du texte vers le haut.
**(1) V18 dit la correction d'abord** : le message de `v18_prose_etiree` commence par « CORRECTION : DÉCLARER la mesure de lecture » (`.chap.lire`, `data-mesure-lecture` sur le conteneur) et exclut l'agrandissement de la police, en nommant V29. **(2) V29**, deux familles à partir de 2 560 px : `v29_police_asservie` (**bloquante**, taille de base de `html`, `:root` ou `body` déclarée en unité de fenêtre ET corps courant au-delà de 20 px) et `v29_texte_agrandi` (**avertissement**, corps courant au-delà de 20 px sans cette cause). Deux sévérités parce que deux certitudes : la cause lisible dans le CSS n'a pas de seuil flou, une grande police sans cause est parfois voulue. **Le seuil de 20 px est une proposition** (125 % du corps de 16 px du socle) ; le déplacer ou durcir l'avertissement revient au porteur. Ce qui assume une grande taille se déclare : `data-taille-texte-ok="<raison>"` sur `<html>` ou `<body>`, mesure publiée en non mesurable. Fixtures `v29-police-asservie-fenetre.html` (rouge, V18 tenu à 0 par la police), `v29-corps-agrandi-statique.html` (rouge, avertissement), `v29-police-fluide-plafonnee.html` et `v29-taille-assumee-declaree.html` (vertes) ; la mesure de bruit est dans `zero-defaut-visuel.md` (§ V29).

**1.53.0 (23/11/2026)** — **Lot fag2 de la campagne du 23/11/2026 : V28 avertit au lieu de bloquer (TF-2691, D-234 (a)), et une navigation latérale déclarée sort de la mesure de V17 et L2 (TF-2776, D-235 (a)) ; décisions du porteur : exécutées.**
*(TF-2691 d'abord :* le porteur a répondu « 234a » : `equilibre_droite` (V28, piste de droite vide) passe de bloquante à **avertissement**, sur le modèle exact de V25 : une ligne de la
table `FAMILLES` de `render_page.py`, sévérité `avertissement`. Le constat se rend toujours, avec son détail ; la page ne fait plus échouer le verdict. Les seuils ne bougent pas, une échéance
de `echeances.json` pourra encore la durcir, et la mesure publiée (22 pages accusées sur 117, 13 sur 107 pages rendues) reste dans `zero-defaut-visuel.md`. Au banc, la rouge
`equilibre-piste-reservee-vide.html` garde son compte de constats et les sept familles muettes, et rend maintenant PASS sans cause bloquante au lieu de FAIL.
*TF-2776 ensuite :* le porteur a répondu « 235a » : un `nav`, un `aside` ou un élément porteur de `data-navigation`, **à côté** d'un bloc (même hauteur sur plus de 8 px, entièrement à
sa gauche ou à sa droite), sort de la mesure ; les règles et les seuils ne changent pas. V17 compare le conteneur à la fenêtre moins la navigation (et le dit dans le message) ; L2 ne juge
pas le texte d'une navigation déclarée, ne prend pas sa piste pour une colonne d'étiquettes (`l2_gouttiere`) et ne la compte pas dans le cadre d'un conteneur de lecture (`l2_conteneur`).
Trois verts, rouges sur l'outil d'avant (`nav-laterale-nav-accusee-a-tort.html`, `-aside-a-droite.html`, `-attribut-fixe.html`), et trois contre-épreuves qui restent accusées : la même
page sans déclaration (`nav-laterale-non-declaree.html`), une navigation en bandeau (`nav-bandeau-conteneur-bride.html`) et une colonne de lecture calée à gauche à côté d'une
navigation (`nav-laterale-colonne-calee-a-gauche.html`, que l'outil d'avant n'accusait pas à 1 280 et 1 440 px : la largeur de la navigation y comptait comme une marge de gauche).)*

**1.52.0 (22/11/2026)** — **Lot fag de la campagne du 22/11/2026 : la page se mesure reposée (TF-2707, TF-2700, TF-2706), `check_html` ne compte pas le `<h1>` d'un écran masqué (TF-2791), le lecteur d'animation à scènes entre au socle (TF-2300), et V28 est mesurée sur les pages livrées (TF-2691) ; décisions R-58 : exécutées.**
*(TF-2707, TF-2700, TF-2706 d'abord :* `render_page.py` chargeait la page et mesurait 250 ms plus tard, à l'instant où elle se trouvait : une encre sombre à 1,01:1
sur un papier clair (libellé en fondu d'entrée), « agent » à 1,76:1 (animation CSS infinie), 34 à 35 chevauchements V4 bloquants par largeur entre les scènes
empilées d'une animation SVG. Une animation **finie** est désormais menée à son terme avant toute mesure ; ce qu'une animation **infinie** fait varier
(`opacity`, couleurs, `fill`, `filter`…) n'a pas d'état de repos : le ratio V2 sous seuil d'un tel texte, et le contraste V9 d'un tel actif, sont rangés au
`non_juge` avec la propriété animée, jamais en bloquant ; V4 ne compare pas deux éléments dont les racines animées en boucle par opacité diffèrent (des scènes
empilées, montrées une à une) et dit le compte des paires non jugées. Ce qu'aucune animation ne fait varier reste jugé. Six fixtures `animation-*` : chaque
verte (PASS) a sa rouge conservée (encre pâle au repos, paragraphe statique pâle, deux libellés superposés dans une scène : FAIL), rouges sur HEAD intact.
*TF-2791 ensuite :* A3 refusait « 2 balises `<h1>` » sur une maquette à deux écrans dont l'un est masqué ; le compte ne retient plus un `<h1>` que la lecture du
fichier établit comme masqué (`hidden`, `display: none` en ligne ou par une règle à sélecteur simple sans règle d'affichage plus spécifique, `<template>`,
`<dialog>` fermé) — un sélecteur non évaluable ne masque rien ; le refus propose `hidden`, et le remède est joué au banc. *TF-2300 :* `assets/scene-player.js` et
`scene-player.css`, composant n° 17 de `composants.md` : manifeste JSON de scènes, lecture et pause, clavier, segments, mouvement réduit, impression, jugé dans un
navigateur puis scène par scène par `render_page.py`. *TF-2691 :* la mesure de bruit de V28 sur 117 pages livrées donne 23 pages accusées (19,7 %), dont 10 gabarits
Jinja non rendus ; 13 sur 107 pages rendues, et la capture lue ne montre pas le défaut annoncé : les seuils ne sont pas tenus pour établis, la décision de les
recalibrer ou de déclasser V28 revient au porteur ; `zero-defaut-visuel.md` porte la mesure.)*

**1.51.0 (16/11/2026)** — **La dispense `data-colonne-ok` ne vaut que sur le conteneur brideur (TF-2677), et `render_page` gagne V28, l'équilibre
horizontal de l'encre (TF-2679) ; `oracle-filtres-tableau` lit les actifs déclarés pour G2 (TF-2618, quality-oracles) ; décisions R-58 : exécutées.**
*(TF-2677 d'abord :* sur `factory-digit-ai-fr`, la v2 d'une page avait posé `data-colonne-ok` sur `<main>`, avec un motif écrit par l'agent ; `closest`
laissait la dispense remonter et éteignait L2 « conteneur calé à gauche » pour toute la page, l'humain a vu la moitié vide à droite sur une capture.
Elle ne vaut plus que sur le conteneur brideur lui-même : posée sur `<main>`, `<body>`, `<html>` ou `[role=main]` aussi larges que leur parent, ou sur un
ancêtre du brideur, elle ne dispense rien (V23 et V24 la lisent de la même façon) ; chaque dispense rencontrée se dit au `non_juge` avec son motif, ou
« SANS MOTIF ». Fixture rouge `l2c-dispense-sur-main.html` : PASS avant, FAIL après ; les trois verts du banc, dont `session-changement-mdp.html` (le
`<main>` de 420 px est sa propre bride), restent PASS. TF-2679 ensuite :* une piste de grille réservée sans contenu, une marge animée vide, un bandeau à
une seule figure : aucune famille ne jugeait ce que le lecteur voit. La famille `equilibre_droite` (V28, bloquante) découpe la capture pleine page en
tranches de 40 px et refuse une suite de plus de 600 px dont l'encre laisse plus de 25 % du cadre vide à droite avec plus de 15 points d'écart avec la
gauche ; un élément collant compte sur la hauteur de son parent, une colonne déclarée n'est pas jugée, une tranche sans encre interrompt la suite ; sans
image la famille est non jugée et le dit. Fixture rouge `equilibre-piste-reservee-vide.html` (PASS avant, 1 constat après, les sept autres familles
muettes), trois vertes, et la paire du collant (aside court `sticky` : 0 ; le même sans `sticky` : 1). Les seuils sont ceux de la décision, non calibrés ici sur le parc : le bruit est à mesurer (`mesurer_bruit.py`).

**1.50.0 (14/11/2026)** — **Lot fa de la seconde campagne du 14/11/2026 : `L18` et `L27` qualifiés, les renvois `L30` nus soldés, une classe
`page-servie`, les quatre cas de scènes indépendants de la police du poste (TF-2531, TF-2533, TF-2543 ; décision R-58 : exécutée).**
· **TF-2531.** `check_html.py` émet `L18 (jeton)` (identifiant muet, code de règle sans glose), `L18 bis` (système d'identifiants non expliqué),
`L27 (colonne)` (colonne sans définition) et `L27 bis` (en-têtes de ligne) ; le contrôle de TF-2492 les juge, et ne nomme plus que `L15` parmi les
numéros à section nue. Les renvois `L30` nus de `check_html.py`, de `jargon-a-gloser.json` et d'une fixture disent `L30 (chapitre)` ou
`L30 (couverture)` ; `composant-filtres-tableau.md` documente la liste d'exceptions par chemin de TF-2296. Rouge avant : le référentiel qualifié contre
l'ancien `check_html` donne 6 écarts ; vert après : 0. Un consommateur qui lit le premier mot d'un message lit encore « L18 » ou « L27 » ; celui qui
lit le préfixe entier lit le qualificatif. · **TF-2533.** Les quatre cas de scènes (TF-2299, TF-2391) rouges sur HEAD intact dépendaient de la police
à chasse fixe du poste : l'adresse insécable de `scenes-rouge.html` (126 caractères) ne débordait à 1 280 px que sous Courier New (scrollWidth 1 290),
pas sous Consolas, Cascadia Mono ni le `monospace` du Chromium de ce poste (1 280). Elle compte 222 caractères dans les deux fixtures (1 951 px sous
Consolas) et trois cas statiques gardent le seuil. Le rouge S6 du self-test de `digit-ai-schemas` (1.0.2) est un écart étroit déclaré avec son motif,
refus de forge-design rapporté au pilot. · **TF-2543.** **Une page servie avec ses fichiers se déclare `page-servie`** (`--classe=page-servie`, ou
`<meta name="classe-artefact" content="page-servie">`, avec `--racine-servie` pour les chemins absolus) : les feuilles liées locales sont **lues** et leur
CSS jugé comme s'il était en ligne ; A2 « favicon non embarqué », « `@media print` absent » et « `:root` absent » (quand une feuille liée n'a pas pu
être lue) ne s'appliquent pas, et le verdict le dit, avec les feuilles lues et non lues. Tout le reste est jugé, A4 et L25 compris. Rouge avant : 3
échecs sous `page-lue` sur `page-servie-accueil.html` ; vert après : 0 sous `page-servie`. Recette : 890 cas (872 au départ du lot, +18), `references/lisibilite.md`,
section « Classes d'artefact ».

**1.49.0 (14/11/2026)** — **`check_html.py` qualifie chaque règle émise sous L12 et L29, et le banc refuse l'identifiant nu (TF-2508,
campagne du 14/11/2026, décision R-58 : exécutée).** La 1.48.0 avait distingué les deux règles L30 ; « L12 » restait émis pour quatre règles
et « L29 » pour trois, et le contrôle de TF-2492 ne les jugeait pas, faute de sections toutes qualifiées : leur section nue côtoyait des
volets qualifiés. Les sections nues du référentiel deviennent `L12 (données)` et `L29 (collision)`, et chaque message ouvre par
l'identifiant de sa section : `L12 (données)` (l'énumération « clé — valeur » en prose), `L12 (virgules)`, `L12 (cellules)`,
`L12 (cellules, suite)` (les virgules d'une cellule et la colonne aux formes mêlées), `L29 (collision)` (le `thead` collant derrière
l'en-tête, `--hh` non déclaré) et `L29 ter` (le script qui pose `style.position`) ; les attendus des fixtures et des paires suivent. Le banc
compte les ordinaux latins (`bis`, `ter`, `quater`) comme des qualificatifs, refuse l'identifiant nu d'un numéro dont toutes les sections
sont qualifiées, exige chaque section qualifiée émise sauf celles qu'il déclare jugées hors de `check_html` (`L29 bis` et `L29 quater`,
déclaration qui se périme si un message les ouvre), et nomme les numéros à section nue qu'il ne juge pas (`L15`, `L18`, `L27` : la borne se dit
au lieu de se taire). Rouge avant : le référentiel qualifié contre l'ancien `check_html` donne 8 écarts, et 7 cas de la recette rouges ; vert
après : 0 écart, 233 cas lus sans rendu verts. Un consommateur qui lit le premier mot d'un message lit encore « L12 » ou « L29 » ; celui qui
lit le préfixe entier lit le qualificatif. Le renvoi à `L30` nu de `digit-ai-schemas` (TF-2509) est qualifié dans la même livraison.

**1.48.1 (14/11/2026)** — **Le cas de jonction de TF-2478 ne dépend plus de la console qui lance la recette (TF-2510, campagne du
14/11/2026, décision R-58 : exécutée).** Recette seule : le comportement du skill ne change pas. Le pilot avait mesuré 863/864 au
rejeu de la recette puis 3/3 OK au rejeu du cas seul, et l'attribuait à la charge du poste. Mesuré le 14/11/2026, la cause est
ailleurs : `cmd /c mklink` écrit dans la page de code de la console qui lance la recette. Lancée depuis Git Bash (page 850), il écrit
`cr\x82\x82e` et l'ancienne forme (`text=True`) lève l'exception que le rouge attend ; lancée depuis PowerShell (page 65001), il écrit
de l'UTF-8, rien ne se lève et le rouge rend « aucune exception ». Quarante processus occupés sur vingt cœurs n'ont rien changé
(10 cas sur 10 OK). `run_jonction_sortie_oem` rejoue donc la forme d'avant et `_creer_jonction` sur un flux d'octets imposé, celui que
`cmd` écrit en page 850, que `subprocess.run` rend à la place de `cmd` dans le sous-processus : le rouge (UnicodeDecodeError sur
0x82) et le vert (flux lu sans exception, sous `-X utf8` et `-X utf8=0`) tiennent dans toute console. Le cas avec le vrai `cmd`
reste, comme vert. Contre-épreuve : `_creer_jonction` remise à `text=True` rend ECHEC sur le flux imposé depuis PowerShell, là où le
vert réel rendait OK.

**1.48.0 (13/11/2026)** — **`check_html.py` émet un identifiant distinct pour chacune des deux règles L30 (TF-2492, campagne du
13/11/2026, décision R-58 : exécutée).** Il émettait « L30 » pour deux règles que `references/lisibilite.md` distingue depuis la
1.47.0 : un chapitre qui dit ce qu'il contient et glose son jargon, et une page de couverture qui affiche son dénominateur. Le
numéro seul ne disait pas laquelle avait mordu. Les messages ouvrent désormais par `L30 (chapitre)` (le `.contenu` attendu, le
terme technique non glosé) et `L30 (couverture)` (le dénominateur, les manquants, la carte de chiffre clé qui renvoie hors page),
tels que les sections du référentiel s'appellent ; les renvois des messages, les attendus des fixtures et les préfixes retirés par
`--classe=source-machine` suivent. Le banc compare désormais aussi les identifiants émis aux sections publiées
(`ecarts_identifiants_partages`) : quand toutes les sections d'un numéro portent un qualificatif, l'identifiant nu est refusé et
chaque section doit être émise sous son propre identifiant, avec des textes jouets rouges et verts avant le référentiel réel. Un
consommateur qui lit le premier mot d'un message lit encore « L30 » ; celui qui lit le préfixe entier lit le qualificatif.
Les numéros qui gardent une section nue (« L12 » et ses volets, « L29 » et ses suites) ne changent pas.

**1.47.1 (13/11/2026)** — **La recette du socle rejoue le self-test de `digit-ai-schemas`, et n'imprime plus d'exception de fil
de lecture (TF-2474 et TF-2478, campagne du 13/11/2026, décision R-58 : exécutée).** Recette seule : le comportement du skill ne
change pas. **(1) TF-2474.** Le 3e rouge SC4 de forge-design en trois jours (TF-2406 le socle, TF-2448 forge-tests, TF-2459 les
schémas) était visible au self-test de `digit-ai-schemas` depuis TF-2384, mais aucune recette ne le jouait quand le socle changeait.
`scripts/self_test.py` rejoue en dernier (`run_consommateurs_du_socle`, `rejouer_consommateur`) `digit-ai-schemas/scripts/self-test.mjs`
et échoue sur son exit non nul : un rouge du consommateur bloque la livraison du socle. Trois consommateurs jetables prouvent les deux
sens (exit 1 rend ECHEC, exit 0 rend OK, script absent rend NON_JOUE, jamais un vert). Les consommateurs à rejouer se déclarent dans
`CONSOMMATEURS_DU_SOCLE`. **(2) TF-2478.** L'exception `UnicodeDecodeError` (octet 0x82, position 11) venait de
`cmd /c mklink /J`, qui écrit « Jonction créée » en cp850 (« é » = 0x82), lu par `text=True` comme de l'UTF-8 sous `PYTHONUTF8=1` ;
sans cette variable cp1252 décode 0x82 sans rien dire. La création de la jonction (`_creer_jonction`) ne lit plus que le code de retour,
la sortie restant en octets ; `run_jonction_sortie_oem` joue l'ancienne forme (rouge) et la nouvelle sous `-X utf8` et `-X utf8=0` (verts).
Recette : 853/853 avant, 861/861 après (3 cas pour la jonction, 5 pour les consommateurs).

**1.47.0 (13/11/2026)** — **`references/lisibilite.md` publie une section par règle que `check_html.py` juge, sans doublon
(TF-2469, campagne du 13/11/2026, décision R-58 : exécutée).** La règle `L23` (attribut `hidden`, TF-0733) était jugée
sans section ; deux sections s'appelaient `L30` et deux `L29 ter` ; le compte des cas datait du 23/08. La section `L23` est
écrite, les deux `L30` deviennent `L30 (chapitre)` et `L30 (couverture)` (usage de `L12 (virgules)`), la section de TF-0929
devient `L29 quater` (ses fixtures s'appellent déjà `l29q-*`), le compte est mesuré le 13/11 (130 cas, 75 rouges). Le banc
joue désormais `run_sections_lisibilite_publiees` de `scripts/self_test.py` : les numéros de règle émis par `check_html.py`
(lus à l'arbre syntaxique) sont comparés aux sections publiées, un identifiant répété et un compte périmé sont refusés, avec
des textes jouets rouges et verts avant le référentiel réel. Aucune règle de `check_html.py` ne change.

**1.46.1 (12/11/2026)** — **La recette du gabarit multi-bandes de `digit-ai-schemas` instancie le pied avec
la signature de la fixture (TF-2458, campagne du 12/11/2026 dans la nuit, décision R-58 : exécutée).**
`run_gabarit_multi_bandes` de `scripts/self_test.py` lit `{{ANNEE_REF}}` et `{{MARQUE_FOOTER}}` dans
`digit-ai-schemas/fixtures/signature` par `lire-signature.mjs`, sans valeur de marque en dur ; recette 845/847
avant, 847/847 après. Recette seule : le comportement du skill ne change pas.

**1.46.0 (12/11/2026)** — **`render_page.py` reconnaît une mire de connexion à son action, plus à la seule présence d'un champ mot de passe
(TF-2433, retour RT-21 du 10/11/2026 ; campagne du 12/11/2026, décision R-58 : exécutée).** L'écran connecté de changement de mot de passe (champs
actuel, nouveau, confirmation, action `/espace/mot-de-passe`) était pris pour une mire : la ligne « MIRE DE CONNEXION RENDUE » disait que le verdict portait
sur la mire, alors que l'écran était bien l'application. La sonde `MIRE_JS` juge désormais le formulaire qui porte chaque champ mot de passe visible.
**Changement, donc pas une mire** : un champ `autocomplete="new-password"`, ou deux champs mot de passe visibles (confirmation, création de compte), ou une
action dont le chemin nomme le mot de passe sans nommer la connexion. **Connexion, donc une mire** : une action dont le chemin nomme la connexion, ou un
bouton « Se connecter », ou un champ `autocomplete="current-password"`, ou un identifiant (champ `username`, e-mail) à côté d'un seul mot de passe. Sans
attribut `action`, le formulaire part vers l'adresse de la page : sur une instance servie, c'est elle qui se lit (sur un fichier, aucune adresse ne
compte, seuls le bouton et les champs parlent). **Un champ mot de passe seul, sans aucun de ces indices, se juge comme un écran connecté** : l'écart avec
la lettre de TF-1788 (tout champ mot de passe visible) est voulu, et la ligne ne se dit plus que d'un formulaire qui ouvre une session. Fixtures :
`session-changement-mdp.html` (le défaut d'origine, jugé sans ligne MIRE) et `session-connexion-sans-action.html` (la mire sans `action`, toujours dite) ;
8 sondes en ligne au self-test (`run_mire_a_son_action`) dont 4 rouges sur l'ancienne sonde, et 2 cas en mode fichier dans `run_session_et_theme`.

**1.45.0 (10/11/2026)** — **six retours du produit marketing (RA-202, RA-203, RA-212, RA-214, RA-215 et un reste de TF-2299) : l'export PDF aux
polices de la charte, la page imprimée mesurée, la complétude d'une source de données, deux contrôles qui cessent de se tromper (TF-2352, TF-2353,
TF-2362, TF-2364, TF-2365, TF-2391 ; campagne du 10/11/2026, lot FA4, décisions R-58 : exécutées).** Chaque règle a sa fixture rouge et sa fixture verte,
jouées avant et après ; 26 cas neufs au self-test (`run_lot_fa4`). **(1) `scripts/exporter_pdf.py` (TF-2352).** Une page du socle déclare ses polices sans
`@font-face` (règle A1) ; sur un poste qui ne les a pas, l'impression PDF retombait sur Segoe UI et Consolas. L'export pose les familles de la page depuis un
CACHE LOCAL (les WOFF2 de `../digit-ai-schemas/scripts/fonts`, ou `--cache`, ou `DIGIT_AI_POLICES`) en `@font-face` data: dans une copie de travail
temporaire, la page et le dépôt restant intacts, puis LIT les polices que le PDF embarque : une police de repli embarquée est un échec (exit 1), avec son
nom. Rejouer l'ancien geste (cache sans Montserrat) rend `AAAAAA+SegoeUI-Bold` ; le cache du socle rend `MontserratThin-Bold`, `Inter-Regular`,
`JetBrainsMono-Regular`. **(2) `check_html.py` ne juge plus le repli dans un `@font-face` (TF-2353).** Un bloc `@font-face` nomme une famille embarquée
(règle A1), un repli n'y a pas de sens : l'avertissement « font-family sans repli système » en sortait 1 à 4 par livrable, à lire et à écarter. Les règles
d'usage sont jugées comme avant (la rouge en garde un, sur elle seule). **(3) `check_completude.py --source-donnees` (TF-2362).** Une source JSON ou un
module Python (lu par `ast`, jamais exécuté) et une cible HTML ou PDF, comparées par CHAÎNES : chaque chaîne de la source doit se retrouver dans le texte de
la cible, la manquante est nommée avec son chemin (`$.sections[1].items[2]`). Un compte de mots ne dit pas quelle phrase a disparu. **(4)
`scripts/check_impression.py` (TF-2364, TF-2365).** G1 s'écrivait « impression toujours claire » sans oracle qui la joue : le contrôle imprime la page deux
fois, thème par défaut puis `data-theme="dark"` sur la racine, et compare les pages en image (la fixture rouge diffère de 99,94 % des pixels ; le remède
`@media screen` donne 0). Sur une page à `@page` de taille fixe, il mesure aussi la marge basse du dernier bloc de chaque page (seuil 5 mm, `--marge-mm`) et
nomme la page fautive (0,9 mm sur la fixture). `render_page.py` dit désormais à chaque exécution que la page imprimée n'est pas mesurée par lui.
**(5) `mesurer_bruit.py` compte les défauts de scène (TF-2391).** Depuis 1.44.0 les familles d'une scène vivent sous `scenes.scenes[nom].issues` ; le compte
ne lisait que l'état initial. Sur `scenes-rouge.html` le taux de `v1_overflow` passe de 0 à 1 page sur 2, ventilé « dont 1 en scène ». **Version MINEURE :**
quatre scripts ou options neufs, aucune règle existante ne durcit (G1 et la marge basse sont des contrôles à jouer, pas une porte de `check_html`).

**1.44.0 (09/11/2026)** — **`render_page.py` rend et mesure chaque scène d'une page à scènes déclarées, aux largeurs du socle (TF-2299, RA-04 ; lot
Produit-81 du 09/11/2026, décision R-58 : exécutée).** Sur cinq animations de sept ou huit scènes, 32 scènes sur 37 n'étaient jamais rendues ni mesurées
(`non_juge` : « seul l'état initial »), et une planche de captures écrite à la main y a trouvé deux défauts que tous les juges avaient laissés passer.
Désormais, tout élément `[data-scene]` autre que `html` et `body` (le corps porte la scène *courante*, pas une scène) est une scène : sur une page neuve,
par largeur, `render_page` l'atteint par les gestes d'un lecteur (flèche droite jusqu'à ce qu'elle se voie, puis le sommaire `[data-aller]`), mène les
animations d'entrée à leur terme, la mesure comme la page (V1 à V4, V9, V18, canvas) et la capture (`<page>-w<largeur>-scene<NN>.png`). Sans drapeau :
une page sans scène déclarée n'est pas touchée. Un défaut de scène compte dans le verdict. **Une scène qu'aucun geste n'affiche est NON JOUÉE**, nommée
au `non_juge` avec ses gestes essayés, jamais couverte par un vert. Le `non_juge` dit aussi ce qui reste non mesuré : les images intermédiaires d'une
animation, le minuteur du lecteur (lecture automatique), les états « pause » et « fin », un état ouvert à l'intérieur d'une scène, un autre geste que
ceux-ci, une scène déclarée autrement que par `[data-scene]`. Fixtures `scenes-rouge.html` (sept scènes, adresse insécable en scène 4 : l'état initial
rend PASS, le parcours rend FAIL à 390 et 1 280 px, scène 4 seule), `scenes-verte.html` (sept scènes, PASS) et `scenes-inatteignables.html` (deux scènes
cachées, nommées non jouées) : 3 cas échouent sur la version d'avant, 3 passent après.

**1.43.0 (06/11/2026)** — **le composant de filtres lit la valeur déclarée d'une facette et sa saisie filtre (TF-2195) ; un panneau fermé n'est plus
jugé à la largeur de son résumé (TF-2220) ; Produit-86, lots 20261105b RP-15 et 20261105h RP-40, décisions R-58 : exécutées.** *(TF-2220 d'abord :
`render_page` ne juge plus la prose d'un `<details>` fermé, que sa mise en page réduit à la largeur du résumé, 42 px sur la fixture, 154 px sur le
livrable fautif contre 1 376 ouvert ; les quatre mesures de largeur de texte `l2_filet`, `l2_width`, `prose_etroite` et `prose_verticale` l'ignorent,
`--etats-ouverts` ouvre le panneau et le juge à sa largeur réelle. Fixtures `details-ferme-resume-etroit.html` : 2 constats avant, 0 après, et
`details-ouvert-etroit.html`, le même panneau ouvert et borné à 260 px, garde ses 2 constats.)* TF-2195 : des filtres à une valeur par ligne (84 sur 84, 67 pour 3 agents) venaient d'une cellule composite
dont le texte entier servait de valeur. `data-tf-valeur` sur la cellule dit la valeur de facette ; `table-filters.css` respecte `[hidden]` (la
règle `display: flex` des cases annulait la recherche) ; la saisie du panneau masque les cases et les lignes qui ne correspondent pas. Fixture
`tf-valeur-composite.html` : 6 échecs sur le composant d'avant, 7 cas verts après ; 15 copies embarquées (10 pages) scellées de nouveau. Détail :
`references/composant-filtres-tableau.md`, section « La valeur d'une facette se déclare, et la saisie filtre ».

**1.42.0 (29/10/2026)** — **neuf retours de produits corrigés à la cause (TF-1962 à TF-1967, TF-1969, TF-1970, TF-1992 ; lots Produit-84 des
19/10 et Produit-85 du 24/10, décisions R-58 : exécutées).** Chaque règle a sa fixture rouge et sa verte, jouées avant et après ; 29 cas
neufs au self-test (`run_lot_a_check_html`, `run_lot_a_composants`, `run_lot_a_rendu`), 20 rouges sur la version d'avant, 29 verts après.
**(1) L3 nomme la classe réservée qui le déclenche (TF-1962).** Une classe de mise en page `pv` a produit 95 échecs « valeur sans légende »
sans que l'auteur sache que la CLASSE les déclenchait ; le message dit désormais « classe réservée « pv » » et publie la liste
(`badge, chip-val, kpi, pastille, pv, stat` ; scores `jauge, sc, score`, et « note » suivie d'un chiffre), `lisibilite.md` § L3 la publie aussi.
**(2) Les composants lisent des jetons AVEC repli, et l'hôte qui n'en déclare pas le sait (TF-1964).** `table-filters.css` lisait
`--surface`, `--muted`, `--r-sm` et `--sans` nus : une page écrite à la main rendait cinq panneaux de filtre au fond `rgba(0,0,0,0)`. Chaque
`var()` de la feuille porte un repli, MOT-CLÉ DE COULEUR SYSTÈME (`Canvas`, `CanvasText`, `GrayText`, `LinkText`), jamais une couleur en dur ;
`embarquer-composants.mjs --constat` refuse un bloc CSS embarqué qui lit sans repli un jeton absent de la page, et `--poser` le dit à la
pose. **(3) Les filtres de colonne ont une place dans le repli en cartes (TF-1965).** Le repli masquait le `thead` et ses cinq déclencheurs
(0 x 0 à 390 px) : sous 900 px, `table-filters.css` les pose en barre de puces au-dessus des cartes ; la famille `filtres_masques_repli`
(V27, bloquante) refuse un tableau replié dont un déclencheur est en `display:none`, écart voulu `data-filtres-remplaces="<raison>"` ;
bruit mesuré : 10 pages sur 49 livrables du pilot l'accusent à 390 px, toutes de vrais défauts (0 à 1 440 px).
**(4) Un panneau déplié se mesure (TF-1963).** `panneau_deplie` (V26, bloquante) : neuf points d'échantillon par panneau visible (fond opaque
dans la pile, texte dessous), et le centre de trois contrôles. Cas fondateur rejoué de bout en bout : outil d'avant et feuille d'avant,
PASS ; outil neuf et feuille d'avant, FAIL (fond `rgba(0,0,0,0)`, 6 points sur 9) ; feuille neuve, PASS. **(5) Colonnes déséquilibrées
(TF-1966).** `colonnes_desequilibrees` (V25, avertissement) : une colonne à 25 % du tableau ou plus, remplie à 30 % ou moins, face à une
colonne plus étroite, pleine et sur 3 lignes ou plus ; écart voulu `data-colonnes-ok`. **(6) Trois règles de forme, toutes en avertissement
(TF-1967, TF-1970, TF-1969).** L12 lit les virgules d'une cellule (4 éléments) et la colonne qui mêle listes et prose ; L27 bis juge aussi les
`<th scope="row">` d'une page qui n'est pas déclarée de données (écart voulu `data-entetes-ok`) ; L18 (jeton) signale un code de règle en lettres puis
chiffres (`ADR0501`, `OSP0901`, `GDE0202-R05`) cité nu, hors préfixes de normes (ISO, SHA, HTTP…) : avertissement, parce que la
mesure du parc y trouve des noms de sentier et de fichier (`GR223`, `WRD0000`), pas des codes de règle. **(7) V1 ne compte plus la bande de sommaire
défilante que L25 prescrit (TF-1992).** Un élément au-delà de la fenêtre, dans un conteneur `overflow-x` qui tient dans la fenêtre ET dans un
sommaire déclaré (`nav.toc`, `aria-label` Sommaire, `[role=tablist]`), n'est plus un débordement : il est compté au non-mesure ; la même bande
hors sommaire reste accusée (4 constats avant et après). Un correctif voisin : `entete_desaligne` ne compare plus un en-tête à une carte.
Bruit mesuré et décisions de sévérité : `references/lisibilite.md` et `references/zero-defaut-visuel.md`. **Version MINEURE** : trois familles
de rendu et trois règles de forme entrent, un composant change de feuille.

**1.41.0 (21/10/2026)** — **V24 : `render_page.py` signale un bloc de prose de plus de 3 lignes sous 45 caractères par ligne, aux largeurs de
bureau (TF-1917, RT-134 du lot Produit-02 20261018d, décision R-58 option (a)).** Une demande « textes trop verticaux » a été servie
par quatre colonnes de cartes d'environ 30 caractères par ligne, tous contrôles verts : V18 ne borne que le maximum (135). Nouvelle
famille `prose_verticale`, **en avertissement** : `render_page.py` ne connaît pas de niveau « majeur », la consigne dit « signale »,
et une colonne étroite est parfois voulue. Mesure : les caractères des lignes pleines (la dernière est partielle) sur les lignes
réellement peintes, dès 1 100 px, 4 lignes et plus sous 45 ; exclus et nommés : tableaux et cellules, navigations, code, légendes
et notes, infobulles, tuiles de chiffre clé, boutons, et une colonne déclarée (`data-colonne-ok`, `data-mesure-lecture`). Taux
mesuré (`mesurer_bruit.py`) : 0/10 gabarits et exemples du dépôt, 0/54 pages du pilot, 0/412 fixtures du socle — une fixture sur 412
accusée à la première passe, une colonne de 34 ch dont la mesure de lecture est déclarée, exclue explicitement. Fixtures :
`v24-cartes-de-texte-etroites.html` (HEAD : 0 signalement ; après : 4 à 1 280, 1 440 et 1 920 px), trois vertes, et le bord de la
lettre (3 lignes passent, 4 sont signalées). **Version MINEURE** : une famille entre dans `render_page.py`.

**1.40.0 (21/10/2026)** — **V23 : `render_page.py` refuse un contenu qui occupe moins de 75 % de la fenêtre aux largeurs de bureau
(TF-1909, retour d'un produit du 18/10/2026, décision R-58 option (a) ; récidive de TF-1622).** Un rapport dont tous les chapitres
portaient `.chap.lire` (1 080 px centrés) passait `check_html.py` (sélecteur exact du jeton) et `render_page.py` aux sept largeurs
sur deux thèmes, puis a été refusé par l'exploitant : le contenu occupait 28 % d'une fenêtre de 3 840 px, la règle E4 du socle en
exige 75 à 100. Aucune famille ne comparait le contenu à la fenêtre. Nouvelle famille `contenu_etroit` (bloquante) : l'empan
horizontal des blocs de contenu (paragraphes, listes, tableaux, figures, images et graphiques), hors bandeau, navigation et pied,
gouttières de la page créditées, contre la fenêtre, dès 1 100 px, tolérance 4 px ; une barre latérale face au contenu compte dans
l'empan. Trois sorties passent, chacune jouée au banc : le token du socle (qui vaut exactement 75 % à 2 560 et 3 840 px), un passage
`.chap.lire` inséré dans une page dont un autre bloc est large, une colonne étroite déclarée `data-colonne-ok`. Fixtures
`v23-contenu-etroit-centre.html` (HEAD : verdict PASS, 0 bloquant à 1 920 et à 3 840 px ; après : 1 constat à 1 920, 2 560 et
3 840 px, 0 à 1 280) et trois vertes. Taux mesuré : 0/10 sur les gabarits et exemples du dépôt, 6/54 sur les pages livrables du
pilot, 42/412 sur les fixtures du socle (`references/zero-defaut-visuel.md`, § mesure de bruit). **Version MINEURE** : une famille
bloquante entre dans `render_page.py`.

**1.39.0 (21/10/2026)** — **L13 : l'exemption `data-kpi-hors-page` posée sur le conteneur vaut pour ses tuiles (TF-1905, retour
d'un produit du 18/10/2026, décision R-58 option (a)).** L'attribut posé sur une rangée de quatre tuiles était sans effet sur
l'avertissement L13 (KPI non cliquables au-dessus d'une liste de 8 lignes ou plus) : il a fallu le répéter sur chaque tuile.
`check_html.py` lit désormais l'attribut sur la tuile ET sur ses ancêtres, comme le barème de groupe de L3 (TF-0231) ; un motif
vide ne déclare rien, à aucun niveau. Trois fixtures de même page (`l13-kpi-exemption-du-conteneur.html` : HEAD 4 tuiles
signalées, après 0 ; `l13-kpi-sans-exemption.html` : 4, la règle mord encore ; `l13-kpi-exemption-vide.html` : 4).
**Version MINEURE** : un verdict de `check_html.py` change (moins d'avertissements).

**1.38.0 (21/10/2026)** — **L3 ne lit plus une date « JJ/MM » en cellule comme une note « N/M » (TF-1904, retour d'un produit du
18/10/2026, décision R-58 option (a)).** Un rapport HTML a reçu 16 échecs bloquants L3 sur des dates de semaine (`12/10`,
`19/10`), levés par une légende de colonne qui n'apprenait rien au lecteur. `check_html.py` exempte deux preuves, jamais la
forme seule (`5/10` est aussi une note) : un `<time datetime>` sur la valeur, un de ses ancêtres ou un de ses descendants ; ou
un JJ/MM plausible (jour 1-31, mois 1-12) sous un en-tête de colonne qui nomme une date (date, semaine, jour, période,
échéance, début, fin, livraison ; « du » et « au » seulement en en-tête entier) et ne nomme pas une note (note, score, sur,
indice, taux, rang, niveau). Une valeur déclarée score par classe (`sc`, `score`, `note`, `jauge`) reste un score. Le message du
refus nomme ces deux remèdes, et la fixture verte les joue (TF-1013). Fixtures `l3-date-jjmm-colonne-date.html` (HEAD : 9
échecs L3 ; après : 0) et `l3-date-jjmm-colonne-resultat.html` (les 6 notes restent refusées). **Version MINEURE** : un verdict de
`check_html.py` change (moins de refus).

**1.37.1 (21/10/2026)** — **le contrôle statique « règle de largeur sans `screen` » juge aussi le skill `digit-ai-schemas`
(TF-1895, décision humaine D-41 (a) du 19/10/2026).** Le skill de schémas écrivait neuf règles `@media (max-width` ou
`(min-width` sans `screen` dans cinq fichiers (`exemple-reference.html`, `template-modele-donnees.html`,
`template-multi-bandes.html`, `template-schema-differentiel.html`, `references/conventions-communes.md`) : le banc de 1.37.0
ne jugeait que les `assets/` du socle. Le contrôle de `run_format_a4` couvre désormais `assets/` et `references/*.md` du
skill de schémas (13 fichiers), reconnaît `min-width` comme `max-width`, et rejoue le sens rouge sur le vrai gabarit
multi-bandes (forme d'avant rétablie en mémoire : refusée). Aucun verdict de `check_html.py` ni de `render_page.py` ne
change. **Version PATCH** : le banc s'étend, aucun script livré ne change.

**1.37.0 (19/10/2026)** — **un oracle de format A4 compte les pages dans les conditions du lecteur, et le boilerplate écrit
ses règles de petit écran sous `screen` (TF-1882, RT-1 du lot Produit-84 20261016a, décision R-58 option (a)).** Une fiche
demandée « sur une page A4 » passait `check_html.py`, `render_page.py` aux sept largeurs et `run-oracles-design`, mesurait
374 mm de haut à l'écran et sortait sur 2 pages imprimée. Deux causes : aucune feuille bornée à 297 mm à l'écran, et une règle
`@media (max-width: 720px)` sans `screen`, déclenchée aussi à l'impression (largeur imprimable d'un A4 : ~698 px) ; le
boilerplate écrivait lui aussi ses quatre règles de petit écran sans `screen`. **(1) `scripts/check_format_a4.py`** (nouveau,
point de départ : la pièce jointe du lot, relue et réécrite sans ses hypothèses de gabarit — ni `.zone` ni pied de page
supposés) : hauteur à l'écran aux largeurs 3 840, 1 920, 1 440 et 1 024 px (297 mm au plus), puis une génération de PDF par
condition d'impression du lecteur, comptée page par page (marges de la page `@page`, 10 mm avec en-têtes du navigateur, marges
par défaut de Chrome 0,4 pouce, 15 mm ; Letter en avertissement). **Aucune condition n'est « marges nulles »** : c'est la
mesure qui avait menti, et le banc le rejoue (la fixture rouge sort sur 1 page à marges nulles). Exit 0 PASS, 1 FAIL, 2 SKIP
motivé ; `--pages N`, `--sans-ecran`, `--output json` ; le non jugé nomme les autres navigateurs, la mise à l'échelle du
lecteur, les marges plus larges et la lisibilité d'un corps réduit. **(2) `screen` au boilerplate** :
`@media screen and (max-width: …)` pour ses quatre règles de petit écran (et l'exemple d'interactions qui en dérive) ; les
extraits de `references/composants.md` suivent. Trois fixtures `format-a4-*` jouées dans les deux sens (neuf cas,
`run_format_a4`) : la verte tient sur une page dans les quatre conditions ; la rouge « règle mobile sans screen » tient à
l'écran et sort sur 2 pages dans trois conditions sur quatre, pour la bonne raison (aucun échec d'écran) ; la rouge « trop
haute » rend 478 mm à l'écran et 2 pages. Un contrôle statique du banc refuse toute `@media (max-width` sans `screen` dans le
boilerplate (sens rouge : la forme d'avant). **Version MINEURE** : un script s'ajoute, aucun verdict existant ne change.

**1.36.0 (19/10/2026)** — **quatre défauts des composants de graphique corrigés, et un composant d'entonnoir (TF-1875,
retour du constructeur de TF-1855 du 18/10/2026, décision R-58 option (a)).** Chaque défaut a sa fixture rouge et sa verte.
**(1) V4 ne prend plus une ligne de grille pour une liaison** : douze colonnes à 390 px, totaux extrêmes à 3 px d'une
graduation, la grille « traversait » les dix barres du milieu (9 constats à 390 px, 0 à 1 440) ; une liaison s'éloigne de sa
boîte de départ et s'arrête contre sa boîte d'arrivée, une grille passe à côté (produit scalaire du tracé avec le vecteur
extrémité vers centre de boîte) ; l'oracle n'est pas adouci, `v4-fleche-traverse-boite.html` garde ses constats. Bruit mesuré : 174 pages du parc à 1 440 px, compte V4 identique page par page avant et après (8 563 constats, 0 échec de rendu) ; le défaut ne se voit qu'à 390 px.
**(2) La vue tableau à cinq colonnes ou plus se replie en cartes sous 560 px** (bord droit à 394 px pour 390 avec cinq séries,
jusqu'à 460 px de viewport avec six ; `data-label` posé par le composant). **(3) À 33 mois, l'étiquette du dernier mois**
(« sept. 2026 », 13 px hors du viewBox) **et la graduation la plus haute** (2 px) **ne sont plus rognées** : les étiquettes de
catégorie s'écrivent une sur k en partant de la dernière, la marge droite suit la demi-largeur de cette étiquette, la marge
haute tient la graduation. **(4) Sans totaux, la dernière graduation horizontale** (« 20 000 », 6 px) **n'est plus rognée** :
la marge droite suit sa demi-largeur. **(5) Un composant d'entonnoir**, `assets/entonnoir.css` et `assets/entonnoir.js`, au
modèle des barres empilées (donnée JSON déclarée, dessin dérivé, voie navigateur et `--injecter`, vue tableau, infobulle en
complément) : chaque étape écrit son effectif UNE fois (la barre horizontale à une série l'écrit deux fois, mesuré), puis sa
conversion « x % de l'étape précédente · y % du départ » ; une étape plus grande que la précédente est refusée. Composant
n° 16 de `references/composants.md`. Fixtures `barres-5-series*`, `barres-33-mois*`, `barres-horizontal-sans-totaux*`,
`barres-grille-liaison`, `entonnoir` et `barres-empilees-ancien.css` (la feuille d'avant, figée) ; 27 cas au self-test
(`run_graphiques_tf1875`) ; le rognage se mesure (chaque `<text>` d'un graphe tient dans son `<svg>`). **Version MINEURE** : un composant s'ajoute, les trois autres défauts sont correctifs.

**1.35.0 (19/10/2026)** — **V4 compare un texte de premier niveau aux libellés d'un groupe frère sans titre (TF-1891,
RT-10 du lot Produit-84 20261019b, décision R-58 option (a)).** Le retour : « Sources lues au 19/10/2026 », texte SVG de
premier niveau ancré à droite, posé sur le dernier libellé d'une légende `<g transform>` sans `<title>` ; `render_page.py
--selector .diagram-wrap` rendait PASS, 0 V4, et le défaut ne s'est vu que sur la capture. Le jugement par boîte compare le
texte au groupe ENTIER, dont la boîte est large : un libellé court recouvert par un texte long ne pèse pas 10 % du plus
petit des deux et passe. `render_page.py` compare maintenant ce texte à CHAQUE `<text>` descendant d'un groupe frère sans
titre, boîte contre boîte, au même seuil et avec la même grammaire d'exemption (`data-overlap-ok="<id du libellé>"`, nommée
dans le message) ; un groupe titré reste un nœud jugé par sa boîte. Trois fixtures `v4-texte-sur-libelle-de-groupe-*` jouées
dans les deux sens : la rouge rendait PASS (0 constat), elle rend 1 ; la verte (texte sous la légende) et celle à paire
déclarée en rendent 0. **Bruit mesuré avant de durcir** : 174 pages du parc (15 dépôts, 1 440 px), 0 page nouvellement
accusée, compte V4 identique page par page avant et après (47 pages déjà accusées, 8 563 constats), 0 échec de rendu
(`references/zero-defaut-visuel.md`). Écart au retour : la page de Produit-84 n'est pas dans ce dépôt ; la fixture reproduit
le mécanisme (texte long sur un libellé court), pas la page. **Version MINEURE** : une famille bloquante juge plus juste,
aucun verdict de la recette existante ne change.

**1.34.1 (19/10/2026)** — **la langue déclarée d'une page se lit et se juge pour ce qu'elle est, et aucun script du
skill ne plante en console Windows (TF-1884, RT-3 du lot Produit-84 20261016b, décision R-58 option (a)).** Une fiche
demandée en espagnol était refusée sur le seul motif de `lang`, et le script plantait en `cp1252` en affichant l'échec.
**(1) A3 lit `lang` sous ses trois écritures HTML** (guillemets doubles, apostrophes, valeur nue) et le juge **bien formé**
(étiquette BCP 47 : `es`, `es-419`, `fil-PH`, `zh-Hans`). Avant : `lang='es-419'` et `lang=fil-PH` échouaient comme
« absents », et `lang="es_ES"` échouait pour la mauvaise raison (« absent » alors que la langue est déclarée). Après : les
deux premiers passent avec l'avertissement TF-0241, le dernier échoue en « invalide » avec les formes qui passent ; l'absence
reste bloquante et son message dit de déclarer SA langue, jamais « fr » pour passer (WCAG 3.1.1). Ce que le contrôle ne
juge pas est publié au non jugé : l'existence de la langue au registre IANA et la langue réelle du texte. **(2) UTF-8
forcé** dans `check_completude.py` et `mesurer_bruit.py`, les deux scripts qui ne le faisaient pas : le premier plantait en
`UnicodeEncodeError` sur « → » (reproduit avant correction, exit 1) dès qu'on le lançait depuis une console Windows ; le
banc masquait le défaut parce qu'il joue ses sous-processus en `-X utf8`. Cas du banc : `run_console_cp1252`, qui impose
`cp1252` sans `-X utf8` (rouge : un script jouet qui ne s'en soucie pas échoue). Fixtures `charte-lang-es`,
`charte-lang-apostrophes`, `charte-lang-trois-lettres`, `charte-lang-invalide`. **Version CORRECTIVE** : aucune règle neuve,
aucun verdict de la recette existante ne change. Écart au libellé du registre : la variante `client-a-page-html` citée par
le retour n'est pas dans ce dépôt, et `lang="es"` entre guillemets doubles passait déjà ici (mesuré, fixture `charte-lang-es`).

**1.34.0 (18/10/2026)** — **le canvas est déclaré hors mesure, et ses aplats sont mesurés : une règle de rendu neuve,
`V22` (TF-1859, RA-14 du lot Produit-79 20261017c), bloquante.** Un graphique Apache ECharts aux séries presque
blanches (jetons `--cat-1` à `--cat-6` absents, légende sans pastille) rendait `render_page.py` PASS en clair et en sombre
aux 7 largeurs : le contenu d'un `<canvas>` n'est pas dans le DOM, et le périmètre de non-mesure ne le disait pas.
Deux apports. **(1) Le périmètre de non-mesure** porte à chaque exécution, PASS compris, texte et JSON, une ligne
« CANVAS » : ce qu'un canvas soustrait aux mesures du DOM, ce que V22 mesure, ce qu'elle ne mesure pas, et combien de canvas
CETTE exécution a rencontrés, mesurés, jugés indiscernables ou non mesurables. **(2) V22** (famille
`v22_canvas_indiscernable`) capture chaque `<canvas>` d'au moins 48 px, relève ses aplats de couleur et les compare au fond
vu par le lecteur, au seuil de V9 (1,2:1) ; sans dépendance nouvelle (Pillow, déjà requis par V9). Un canvas sans aplat
(courbes) est déclaré non mesurable. Bruit mesuré sur le parc : 0 accusation sur 54 canvas mesurés
(`references/zero-defaut-visuel.md`). Trois fixtures `canvas-*` et huit cas au self-test (`run_canvas_v22`) : la rouge
rendait PASS avant, FAIL à 1,08:1 après. **Version MINEURE** : une famille bloquante s'ajoute pour un défaut certain (contenu
invisible) ; aucun verdict de la recette existante ne change.

**1.33.1 (18/10/2026)** — **le composant « barres empilées » tient à douze catégories (TF-1858, RA-13 du
lot Produit-79 20261017c).** Avec 12 catégories, `render_page.py` rendait V4 « 0 » × « oct. 2025 » à toutes
les largeurs et des totaux « 9 158 sessions » × « 9 984 sessions » qui se chevauchent dès que l'unité est un
mot ; les fixtures du composant n'avaient que 2 à 5 catégories. `assets/barres-empilees.js` : l'étiquette
« 0 » de l'axe vertical se pose au-dessus de sa ligne, les totaux ne s'écrivent que s'ils tiennent (bande de
la colonne en vertical, viewBox en horizontal, où ils étaient rognés : « 9 984 sess ») et passent sinon à
l'infobulle (« Total de la colonne »). Banc : `fixtures/barres-12-categories-ancien-rendu.html` (rendu gelé de
l'ancien composant : 17 constats V4 à 1440 px) et `fixtures/barres-12-categories.html` (composant actuel, par
référence : 0 constat à 1440 et 390 px), jugés par `render_page.py` ; `exemple-tuiles-et-barres-empilees.html`
et sa copie embarquée du composant sont réécrits. **Version CORRECTIVE** : un défaut de composant, aucune règle
neuve.

**1.33.0 (18/10/2026)** — **une règle de lisibilité neuve, `L39` : une forme que le socle couvre ne se
réalise pas à la main (TF-1857, RA-12 du lot Produit-79 20261017c), en avertissement.** Classe
`graphique-maison-hors-composant-du-socle`. Un tableau de bord de six graphiques SVG écrits à la main
et d'une rangée de sept chiffres clés en `div.kpi` est passé sous tous les contrôles du socle, alors que
`composants.md` § 14 et § 15 déclaraient les composants obligatoires. `check_html.py` mesure maintenant
la structure : une rangée d'au moins trois blocs de chiffre clé sans la structure du composant
(`.tuile-valeur`) ni `data-kpi-filtre`, et un `<svg>` hors composant qui trace au moins quatre barres
(même épaisseur, pas régulier, même arête, longueurs variables). Écart voulu :
`data-hors-composant="<raison, 8 caractères au moins>"`. Bruit mesuré sur les 176 pages des `output\` du
parc : 101 pages accusées (57 %), 98 pour la rangée, 8 pour les barres, zéro fausse accusation relevée
(`references/lisibilite.md`, § L39) — d'où l'avertissement, non le blocage. Douze cas dans
`self_test.py` (`run_l39_graphique_maison`), onze fixtures `l39-*`. Ce que L39 ne voit pas (barres en
`<div>`, canvas, courbes) est publié au périmètre de non-mesure. **Version MINEURE** : une famille
d'avertissement s'ajoute, aucun verdict existant ne change.

**1.32.0 (17/10/2026)** — **une règle de rendu neuve, `V21` : les largeurs de contenu mélangées
(TF-1307, décision D-9 option (b) du 17/10/2026), en avertissement.** Réécriture comme candidature
NEUVE de la règle écrite en septembre sur un poste et perdue avant publication (elle s'appelait V19 ;
ce numéro est pris depuis par « mot coupé », d'où un numéro neuf). Famille `largeurs_melangees` de
`render_page.py` : des blocs de contenu frères (`section`, `article`, `.chap`, `[role=region]`,
enfants directs d'un même parent en flux vertical) dont les largeurs RENDUES diffèrent de plus de
max(8 px, 1,5 %) — un chapitre en pleine largeur suivi d'un chapitre bridé par `.chap.lire` (retour
humain TF-1038). Exception déclarée : `data-largeur-exception="<raison>"` sur le bloc. Quatre
fixtures `v21-*` jouées dans les deux sens ; taux d'accusation mesuré sur le parc livrable du pilot
avant entrée (`references/zero-defaut-visuel.md`, § V21). **V20 reste vide** : le numéro appartenait à
la règle « doute invisible », déclarée perdue le 17/10/2026 et non réécrite ; le réutiliser ferait
désigner autre chose à tout « V20 » déjà écrit au registre. **Version MINEURE** : une famille
d'avertissement s'ajoute, aucun verdict existant ne change.

**1.31.0 (15/10/2026)** — **neuf retours de produits corrigés à la cause ; les deux règles neuves
entrent en avertissement.** · **L38** : une ligne de listing qui renvoie, par une ancre, vers une
section d'un autre chapitre qui reprend son objet et le complète (TF-1742, classe
`page-html-liste-renvoi-sans-detail`). · **L3 bis** juge le `<title>` d'un groupe SVG et le `title`
d'un élément de ligne de tableau ligne par ligne contre le texte de SON groupe ou de SA ligne,
préfixe de code retiré (TF-1763) ; la paraphrase et l'inclusion plus large sont publiées au
périmètre de non-mesure. · « Indice » sur des numéros de version AAAAMMJJ<lettre> n'est plus une
colonne calculée (TF-1743). · `assets/boilerplate.html` pose les six jetons `*-solid` que V16
prescrit, dans ses trois projections (TF-1744). · `render_page.py` reconnaît une **mire de
connexion** (champ mot de passe visible) et nomme `--etat-session` (TF-1788) ; les messages L2
nomment les trois sorties qui passent, dont `data-page="donnees"`, chacune jouée au banc (TF-1799) ;
`entete_desaligne` ne mesure plus un en-tête réservé au lecteur d'écran (TF-1800) ; sous `--theme`,
le thème demandé tient contre une page qui réécrit `data-theme` depuis sa propre clé (TF-1775) ;
V2 lit un fond écrit en `oklch()` (ou tout autre espace de couleur) au lieu de le sauter et de
juger le texte sur un blanc supposé : une maquette sombre de la forge design rendait 2 faux
constats à 2,14:1 à chaque largeur, 0 après (fixtures `v2-svg-panneau-oklch-clair.html` et
`-sombre.html`) ; V4 lit de même le fond d'une barre collante, et une barre opaque écrite en
`oklch()` survole sans être accusée (fixtures `v4-sticky-oklch-opaque.html` et `-translucide.html`).

**1.30.0 (14/10/2026)** — **`check_html.py` ne plante plus sur une accolade dans une valeur de la
feuille** : un trou de gabarit dans une `url()` levait une IndexError, la page est jugée et A5
avertit que la lecture de la feuille y est partielle (TF-1682). · **L37 bloque** : une ligne en
statut défavorable sans action échoue, sur décision humaine prise au vu de son bruit (8 pages du
parc, toutes de vrais cas ; 2 passent de PASS à FAIL — TF-1688, `references/lisibilite.md`). ·
La plage des règles L annoncée en prose (description comprise) dit **L1–L37**, et la recette la
compare à la dernière règle écrite (TF-1689).

**1.29.0 (14/10/2026)** — **cinq retours de produits corrigés à la cause ; les deux règles neuves
entrent en avertissement.** · **L37** : une ligne en statut défavorable (Écart, Partiel, Non
conforme…) porte son action, colonne d'action ou lien interne (TF-1664, RT-58). · **L12 en
cellule** : deux faits ou plus enchaînés par des points-virgules dans une cellule de tableau
(TF-1665, RT-33). · **L28** ne juge plus une colonne sur le seul mot « date » de son en-tête : une
cellule au moins doit porter du temps (TF-1677). · **`controles_desalignes`** ne prend plus la
grille sommaire latéral + contenu pour une rangée de formulaire (TF-1663, RT-8). ·
**`render_page.py --etat-session` et `--theme`** : une application derrière une connexion se juge
connectée, matrices comprises, et un thème sombre se rend sur demande (TF-1674, RD-1). · Le
gabarit multi-bandes de `digit-ai-schemas`, **instancié**, passe `check_html.py` et
`render_page.py` aux six largeurs, rejoué par le self-test (TF-1660, RT-5). Détail et bruit mesuré :
`references/lisibilite.md` (L12 en cellule, L28, L37), `references/zero-defaut-visuel.md` (V11).

**1.28.1 (13/10/2026)** — **une page lue par une machine se déclare, au lieu d'être exemptée à la
main.** · `check_html.py --classe=source-machine`, ou `<meta name="classe-artefact"
content="source-machine">` dans la page : L7, L25 et le `.contenu` de L30 (chapitre) ne sont pas mesurés, et
sont nommés au périmètre de non-mesure ; tout le reste est jugé, dont le dénominateur de couverture
de L30 (couverture) (TF-1589, RT-115 ; `references/lisibilite.md`, classes d'artefact).

**1.28.0 (13/10/2026)** — **six retours humains sur des pages rendues corrigés à la cause, et leurs
règles neuves entrent en avertissement.** · **L25 / L6 / `sommaire_perdu`** reconnaissent une barre
`role="tablist"` comme sommaire : plus de menu latéral exigé en plus des onglets (TF-1626, RA-6).
· **Page de données** : prose pleine largeur par défaut, `.chap.lire` en option déclarée, V18 (a)
ne la compte plus (TF-1622, RA-3). · Le composant de filtres aligne l'en-tête d'une colonne
alignée à droite (`th.tf-num`, déclencheur à gauche du libellé) et la famille
**`entete_desaligne`** mesure l'écart libellé / valeurs, en avertissement (TF-1623, RA-4).
· `--matrice-etats` ne joue plus un déclencheur de filtre MASQUÉ : il ouvre d'abord l'onglet qui
le porte (TF-1618, RA-1). · En avertissement : **L12** sur une énumération de quatre noms ou plus
par virgules (TF-1621, RA-2), **L35** typographie française aux coupures de ligne (TF-1384),
**L36** contenu d'auteur livré au lecteur (TF-1283), et `check_html.py` joue l'oracle d'écriture
du pilot sur le **texte visible** de la page (`--sans-style` pour s'en passer ; TF-1624, RA-5).

**1.27.0 (12/10/2026)** — **le rendu juge le tracé d'une flèche et l'encre d'un texte SVG, et une
règle neuve se mesure sur tout le parc avant d'entrer.** · **V2** juge un `<text>` SVG sur son
`fill`, contre la forme remplie posée dessous, plus sur l'encre héritée de la page (TF-1368 :
28 libellés sur 35 d'un schéma remis à 1:1, V2 muet). · **V4** juge une liaison SVG par son tracé
échantillonné : traversée d'une boîte intermédiaire et flèches confondues sont vues, la boîte
englobante d'une flèche coudée n'accuse plus ses voisines (TF-1369 : 4 431 constats V4 ramenés à
3 013 sur 387 pages existantes, une seule page nouvellement accusée). · Famille
**`decor_sur_ancetre`**, en avertissement : un décor en `::before` / `::after` sur l'ancêtre d'un
texte aveugle son contraste (TF-1417), règle d'auteur dans `composants.md`. · **V19 passe en
avertissement** : 8 pages sur 385 existantes accusées (TF-1350). · **`scripts/mesurer_bruit.py`**
(TF-1225) : un rendu par page partagé entre familles, cache par empreinte, rendus parallèles,
avant/après par `--avant-ref`. · Badge **`ko`** au catalogue, sur le rouge du gabarit (TF-1263) ;
le poseur de composants n'accuse plus une page en CRLF (TF-1486) ; chemins cités résolus (C1,
TF-1222) et références conformes à `check_markdown` (TF-1269). **Version MINEURE** : deux familles
bloquantes jugent plus juste, aucune ne disparaît.

**1.26.0 (28/09/2026)** — **`check_completude.py` compte aussi la structure.** TF-1436 (lot
Produit-78 20260928a, RP-2) : une liste numérotée fondue en un paragraphe, ou un titre rétrogradé
d'un niveau, rendait PASS à 100,3 % de couverture de MOTS — la structure disparaissait sans
qu'aucun contrôle ne le voie. Le contrôle compte désormais aussi les titres par niveau et les
éléments de liste par type (numérotée, à puces) ; `--seuil` ne couvre que les mots, jamais la
structure, qui reste bloquante sans dérogation possible. Fixtures `structure-source.md` /
`structure-verte.html` / `structure-rouge.html`.

**1.25.0 (23/09/2026)** — **la charte de police des pages est celle des présentations de
l'émetteur.** Décision humaine D-5 (a) du 22/09 (« la charte des présentations fait foi, les pages
s'y alignent »), exécutée par D-11 (a) le 23/09 (TF-1023). La marque Digit-AI était portée par deux
chartes depuis le 11/09 : Roboto / DM Sans pour les pages, Montserrat / Inter pour les
présentations. · Le gabarit ouvre désormais ses piles par **Montserrat** (titres) et **Inter**
(corps), les familles que `../digit-ai-pptx/scripts/lire-marque.mjs` lit au dossier de marque ;
**Roboto et DM Sans restent en premier repli**, si bien qu'une page livrée avant l'alignement n'est
pas fautive. · La recette de `quality-oracles` **relit la charte à la source** et refuse un gabarit
dont une pile ne commence pas par les familles de la charte (non jugé, motif écrit, quand le dossier
de marque n'est pas sur le poste). · Les juges qui exemptent les polices de la charte suivent :
`oracle-slop` (forge-design) lit la paire dans ce gabarit installé, le profil `digit-ai` et le gate
d'écriture reconnaissent Montserrat et Inter. · Les composants embarqués (`infobulle.css` et ses
voisins) ne changent **pas** : leur empreinte scelle chaque page qui les porte, et leur repli « DM
Sans » reste une famille de la pile. **Version MINEURE** : les jetons et leurs noms ne changent pas,
seules les familles de tête des piles.

**1.24.0 (20/09/2026)** — **l'oracle cesse de juger une page qui n'existe que sur le poste de
l'auditeur, et il croise enfin deux filtres.** Restes archivés de TF-0480 et TF-0493, rouverts par
TF-1093. · **Mode INSTANCE SERVIE** : une URL `http(s)://` se donne à la place d'un chemin, et
c'est la page **telle qu'elle est servie** qui est mesurée. Ce que `file://` ne peut pas voir, et
qui est mesuré ici : un actif référencé en chemin **absolu** (`/tokens.css`) n'y résout pas et
disparaît sans bruit — fixture `servi-actif-absolu.html`, **PASS sur fichier, 2 bloquants V1 une
fois servie** (`scrollWidth 4284 px > viewport 1440 px`) ; sa corrigée passe des deux côtés. Le
mode n'accepte que `localhost` / `127.0.0.1` / `::1` ; toute autre origine **arrête l'outil** sans
`--origine-distante`, et une page distante reste une **donnée tierce** — lecture seule, aucune
authentification, aucun secret saisi. Un verdict pris sur fichier **dit désormais** qu'il ne juge
pas le livrable servi. · **`--matrice-paires`** : les **filtres croisés**, énumérés par paires
(colonne A = valeur a) × (colonne B = valeur b), chaque croisement sur une page neuve. La matrice
de TF-0493 ne pose qu'**un** filtre à la fois : une intersection vide que chaque facette prise
seule ne montre pas lui échappe entièrement. Fixture `paires-croisement-muet.html` : **PASS** sous
`--matrice-etats` seule — c'est la preuve du trou —, **FAIL** avec 2 `etat_muet` sous
`--matrice-paires` ; sa corrigée passe. La **borne est affichée**, toujours : « N paires jouées sur
M possibles », plafond `--paires-max` (24), croisements servis en **tour de rôle** entre paires de
colonnes pour qu'un plafond ne soit jamais dépensé sur un seul couple. · **La mesure se publie
PRÊTE** (`mesure_js()`, `mesure_large_js()`) : `MEASURE_JS` est un **gabarit** — il porte
`__ALIGN_TOL__`, `__L2_MIN_VIEWPORT__`… que `run()` remplaçait chez lui. Un consommateur qui
importe le module pour ne **pas** recopier la formule recevait le gabarit, et son évaluation levait
`ReferenceError: __ALIGN_TOL__ is not defined` — mesuré le 20/09 sur le pan `plancher` de
forge-tests, dont chaque route devenait « visitée mais non mesurée ». La constante reste exportée ;
la préparation devient une **porte publique**, comme `--familles`. · Le banc sert lui-même ses
fixtures (serveur HTTP de la bibliothèque standard, port libre, fermé en `finally`) : **21 cas
neufs**, aucune dépendance ajoutée, aucun accès réseau externe. **Version MINEURE** : le mode
fichier reste le défaut et son comportement ne change pas.

**1.22.0 (14/09/2026)** — **le socle cesse d'accuser ce qu'il impose, et ses composants disent ce
qu'ils font.** · Trois règles de `check_html` jugeaient le mauvais objet : A5 comptait les polices
embarquées que A1 exige (TF-0984), la police Syne se cherchait dans le texte au lieu des
déclarations (TF-1049), L30 (chapitre) trouvait « gate » dans `aggregate_type` (TF-0969). · Deux règles de
STRUCTURE naissent : **S2** refuse un même ensemble énuméré deux fois, en tableau et en fiches
(TF-1036), **S3** exige qu'une colonne déclarée relevée porte sa source par ligne et que la page
cite son garde-fou (TF-1053). · `render_page` sépare l'en-tête bridé par la fin de son tableau
(informatif) de l'en-tête recouvert (bloquant), sans désarmer le tableau vide (TF-0968, TF-0973,
TF-1060), laisse survoler une barre collante opaque (TF-1061) et n'accuse plus un champ de saisie
(TF-0847). · Les composants : une carte ne filtre que son tableau (TF-0970), une colonne à valeur
unique le dit dans son en-tête et sa forme se lit sur le `<th>` (TF-1051, TF-1052), plus aucune
balise fermante en clair dans un asset inlinable (TF-1062), zéro couleur en dur, espacement hors
échelle ou focus improvisé dans les feuilles des composants (TF-1059). **Version MINEURE** : jouée
contre 301 pages des dépôts consommateurs, **zéro accusation nouvelle**, six faux positifs retirés.

**1.20.0 (08/09/2026, soir)** — **six items d'une seconde campagne, et une seule leçon : ce que
personne ne RENDAIT, personne ne le mesurait.** · **Deux gabarits du parc échouaient aux quatre
largeurs sans que rien ne le dise**, parce qu'ils sont des fragments ou des pages que la recette
ne rendait pas : le canevas de schéma différentiel (1 bloquant V2 à chacune des quatre largeurs —
l'ambre du socle à **3,08:1** sur un glyphe de légende, sous les 4,5:1 d'un texte) et le canevas
ERD (**11, 12, 12 et 18** bloquants). Les deux sont désormais POSÉS par la recette dans une page
hôte **générée depuis eux**, jamais recopiée ; après correction, **0 bloquant aux quatre
largeurs**, et le sens rouge en rend 4 et 47. Le canevas ERD pose lui-même ses déclarations
(`data-overlap-ok` sur les **arêtes seules**, `data-rognage-assume` sur son point de montage,
repli du dictionnaire sous 900 px, `.dd-mono`) au lieu de les faire repayer à chaque
instanciation, et ses points de montage deviennent des **paramètres** — deux schémas sur une page
étaient impossibles. · **La visibilité d'une ligne se calcule enfin à UN SEUL endroit**
(`assets/visibilite-lignes.js`) : elle est la **disjonction** des attributs déclarés par tous les
mécanismes. Avant, chaque composant la recalculait depuis sa seule liste et écrasait les autres
sans un mot — un produit avait dû poser un `MutationObserver` sur `hidden` puis déplier tout son
arbre à chaque changement de filtre. · **Le socle sait plier une hiérarchie** (`table-arbre.js` +
`.css`, **L31**) : mesuré sur 48 lignes et 3 niveaux, **3 visibles à l'arrivée** au lieu de 48, et
le pliage **survit** au passage des filtres. · **Deux règles ferment la porte à l'explication qui
n'explique rien** : L3 bis lit désormais `data-definition` et juge aussi la définition d'un
`<th>` qui répète son propre libellé ; **L18 bis** exige la légende d'un SYSTÈME d'identifiants
avant son premier tableau — la page fondatrice était **verte à L18 (jeton)**, glosée jeton par jeton, et
son lecteur ne savait toujours pas ce qu'est un repère S. · **Le socle dit où s'arrête son
périmètre** : un tableau, avant le quick start, renvoie les schémas de base de données, ERD et
schémas différentiels vers `digit-ai-schemas` — leur absence de renvoi avait fait écrire puis
jeter un composant de 40 cartes.
**Version MINEURE, et c'est mesuré, pas supposé** : tout est ajout compatible. Les trois règles
neuves ont été jouées contre les dépôts qui CONSOMMENT le socle avant d'être posées —
**357 à 362 pages HTML suivies de huit dépôts du parc, zéro constat nouveau** à chaque fois. Le
seul changement de comportement d'un composant existant (le composant de filtres cesse de forcer
`display:''` sur une ligne qu'un autre mécanisme masque encore) est sans effet quand l'arbitrage
n'est pas chargé, et les deux composants gardent leur repli à l'identique.

**1.19.0 (08/09/2026)** — **huit items d'une campagne, et une seule leçon : le socle se
contredisait lui-même, ou mesurait à côté du défaut que l'humain voyait à la première
ouverture.** · **Deux lignes du même gabarit se défaisaient l'une l'autre** : `table-filters.js`
posait `position: relative` **en ligne** sur chaque `<th>` (TF-0899) et `.table-hote
{ overflow-x: auto }` faisait du conteneur la boîte de défilement du `thead` collant (TF-0900).
Chacune, seule, suffisait à défaire le geste L29 posé vingt lignes plus bas — `<th>` à 441 px
pour 337 attendus, une à deux lignes recouvertes **en permanence**, `<th>` à **-96 px** après
200 px de défilement. L'ancrage ne se pose plus que sur un `<th>` dont la position **calculée**
vaut `static` ; le conteneur ne défile plus qu'**en dessous de 900 px**, là où le repli en cartes
masque déjà le `thead`. · **Rien ne mesurait le rendu APRÈS DÉFILEMENT** (TF-0901) : huit
en-têtes posés sur leurs lignes, **trois oracles PASS**, l'humain seul détecteur — L29 juge des
déclarations, V4 compare des frères tous décalés pareil, l'oracle de filtres juge le marquage.
**V15** mesure au repos (recouvrement = bloquant) puis après défilement (un `sticky` hors de son
`top` déclaré = constat), sans aucun jeton : elle compare le **rendu** au **déclaré**. ·
**Le défaut vit ENTRE deux mesures** (TF-0910) : les cinq teintes d'état pastel du socle vivent
entre L\* 93 et 97, chaque badge tenait 4,5:1, et le lecteur ne les distinguait pas. **V16**
mesure la **distance** entre fonds d'états (Delta-E CIE76 **et** luminance, seuils cumulatifs) ;
la charte fournit des `*-solid` à encre blanche. · **Une balise citée en toutes lettres**
(TF-0896) : le commentaire S-G1 du boilerplate a fait embarquer le `<head>` dans la feuille d'une
page générée — **une** règle CSS pour 27 350 caractères, page nue, trois passes d'oracles à
mesurer des symptômes. **A5** juge une feuille sur sa **densité de règles** et sur les résidus de
balisage. · **Une capture qui échoue rendait un traceback au lieu d'un verdict** (TF-0897) : la
branche d'échec existait, la sortie texte la traversait en `Path(None)`. · **Une page de
couverture doit dire sur combien elle porte** (TF-0909) : 47 lignes de mapping, trois PASS, et
38 colonnes + 22 mesures orphelines trouvées en recette le soir même — **L30 (couverture)**. · **Le poseur de
composants s'importe enfin** (TF-0890) : son analyse d'arguments s'exécutait au chargement et
tuait tout importateur ; un produit avait réimplémenté le format du bloc dans un autre langage,
*la classe de défaut que ce script existe pour éliminer*. `--poser` et `--constat <page>`
rendent la parité jouable des deux côtés. **Bruit mesuré avant chaque mise en bloquant : 0
constat sur les 159 documents HTML du skill.** Recette 173 → 208 cas ; jeu de règles 36 → 38,
empreinte `c16177d42a88` → `9dffeac5d60f`.

**1.17.0 (02/09/2026)** — **huit retours d'un lot produit, et une seule famille de cause : le
socle DÉCRIVAIT sans EXIGER, ou mesurait à côté du défaut.** · **Le composant de filtres lisait un
TEXTE là où il fallait lire une VALEUR** (TF-0768/0769/0781/0782) : `parseFloat("1 000")` vaut
**1** — l'espace insécable de milliers arrête l'analyse — donc *toute page en français triait
faux, en silence*, et le produit a dû réarmer son propre tri. Même lecture naïve pour les
facettes, rangées par ordre alphabétique (« août 2025, avr. 2026, déc. 2025 »), et une heuristique
`1 < n < lignes` qui **privait de facette la colonne clé** — huit marchés distincts sur huit
lignes. Tri et facettes lisent désormais `data-v`/`data-sort`, sinon un nombre **après** retrait
des espaces ; un même comparateur sert aux deux, donc une date ISO se range chronologiquement
(G8) ; **chaque** en-tête porte sa facette, la cardinalité ne décide que de la FORME
(`data-tf-forme`), et la seule sortie est une exemption **déclarée avec motif** (G7). L'état se
lit et se rejoue — `api.etat()`, `api.rafraichir()`, `init(table, { etat })` — au lieu d'être
relu dans le DOM par la page hôte. Trois fixtures jouées **dans Chromium** sur l'asset réel : deux
calculent dans la page l'ordre qu'aurait rendu l'ancienne lecture et exigent qu'il DIFFÈRE.
· **Cinq règles de lisibilité neuves**, chacune née d'un retour humain direct : **L25** un
sommaire visible en permanence au-delà de trois chapitres (« fournis un menu sur la gauche ») ;
**L26** une page de données se DÉCLARE et prend toute la largeur, la colonne de lecture reste pour
la prose — l'arbitrage manquait, et le même défaut a été signalé « des dizaines de fois » ;
**L27 (colonne)** un `<th>` définit sa colonne, avec son **unité** (une hypothèse en euros/an était
multipliée par un nombre de séjours) ; **L28** le temps s'affiche comme du temps, valeur d'ordre
obligatoire ; **L29** l'arbitrage `header` collant / `thead` collant, tranché au socle par le
token `--hh` — un **produit** avait dû le trancher seul. · **Quatre familles de rendu**
(V11–V14) : contrôles d'une même rangée alignés à 2 px (« textbox pas alignés »), tableau rogné
dans un conteneur défilant **bloquant** au-delà de 1 280 px (le débordement était relevé, puis
classé « acceptable » sans mesure), bloc de texte sous 70 % de son conteneur, sommaire perdu au
défilement. **Bruit mesuré avant mise en bloquant : 0 constat sur les 153 documents HTML du
dépôt.** · **`--red` / `--red-fill` / `--red-line`** entrent à la palette (TF-0755) : le livrable
conforme de la maison les employait déjà, la documentation ne les portait pas — *une palette dont
un registre entier n'est écrit nulle part se fait réinventer*. Recette 141 → 171 cas.

**1.16.0 (02/09/2026)** — **trois défauts d'une seule famille : un contrôle qui décrit son cas
et ne le voit pas.** · **Le balisage d'emphase cesse d'être du texte** (TF-0720) :
`**RD-23** *(glose)*` était refusé par M18 comme identifiant muet — le contrôle prenait les
quatre caractères suivant le jeton et y trouvait les astérisques de fermeture du gras. Quatre
refus à l'écriture d'un seul lot, dont deux sur du contenu conforme ; et la MÊME cause avait
déjà été signalée le 22/08 sur un autre oracle, une cellule `**90**` non lue comme un nombre
(re-somme à 189 au lieu de 99). `check_markdown.py` expose désormais `neutraliser_emphase()`,
qui blanchit les marqueurs **en préservant les positions**, et la fenêtre de glose se prend sur
le **paragraphe reflué**, plus sur la ligne physique — la coupure à 95 colonnes ne porte aucun
sens. Mesure : la fixture verte rendait FAIL sur deux faux positifs, elle rend PASS ; la rouge
mord toujours sur les deux jetons vraiment muets. · **L24** (neuve, BLOQUANTE) : un badge de
statut engageant est **résolvant** (TF-0719). Un `span.badge.acte` de titre « Décision prise le
22 août 2026 par la direction… » a été posé sur une décision **jamais prise**, sur cinq
emplacements d'un livrable client — et il est passé, parce que L3 n'exige d'un badge qu'une
légende, et elle était là. *Le vocabulaire était bon, la discipline absente.* Un badge de statut
est l'affirmation de rang la plus visible de la page : il porte désormais un lien, un
`aria-describedby` ou un `data-decision` vers une trace **qui se déclare décision**. Règle de
dégradation à sens unique, écrite dans `lisibilite.md` : sans cible, `propose` — jamais
l'inverse. · **`l2_gouttiere` regarde enfin les `<table>`** (TF-0694) : la règle décrivait ce
défaut au mot près et au seuil exact, et rendait PASS dessus — elle commençait par
`if (cs.display !== 'grid') continue`. *Une mise en page `intitulé | contenu` en `<table>` n'est
pas un tableau de données : c'est la même intention avec l'autre outil.* Elle n'avait pas
échoué, **elle n'avait pas été appelée**, et rien ne le disait : sur la fiche fautive (intitulés
à 32 %), verdict PASS et zéro constat sur les treize familles, après deux fiches livrées et
trois régénérations. On mesure la largeur **rendue** de la première colonne, avec les mêmes
garde-fous ; seuil 20 % inchangé, et une fixture verte garantit qu'un vrai tableau de données à
deux colonnes comparables reste PASS. Recette 127 → 141 cas.

**1.15.0 (24/08/2026)** — **quatre frictions d'un lot client, dont deux contradictions du socle avec
lui-même.** · **L19 n'accuse plus le repli en cartes** : `composants.md` §6 impose
`overflow-wrap: anywhere` sur les cellules comme palier OBLIGATOIRE, et L19 traitait `td` comme de la
prose — huit livrables PASS le 19/08 rendaient douze FAIL le 24/08 sans qu'un octet ait bougé. La
cause profonde était que `regles_css` APLATISSAIT la feuille sans garder le contexte d'at-rule : un
sélecteur écrit sous `@media` était jugé comme s'il s'appliquait partout. Le contexte est désormais
porté, et l'exemption exige DEUX conditions cumulatives (sous media query ET signature de repli) —
un `anywhere` sur un `p` sous media query reste jugé. · **Le calibrage du repli est MÉCANISÉ** : il
était écrit en prose, donc retraduit par chaque émetteur, et mal — repli réglé à 900 px quand un
tableau de huit colonnes débordait jusque vers 1 400 (16 débordements bloquants, invisibles cinq
jours). Trois paliers lisent le nombre de colonnes dans le marquage ; plus rien à calibrer. Deux
défauts trouvés en l'écrivant : un jeton `--replier` qui ne déclenchait RIEN (une propriété
personnalisée n'active aucune règle — une affordance non câblée dans le document qui l'enseigne), et
`width: 100%` sans `box-sizing` qui débordait de son propre remplissage. · **V4 tolère la géométrie
de police entre inline frères** : la boîte d'un inline vaut la hauteur d'em, pas l'interligne, donc
deux surlignages de lignes voisines se recouvrent sans qu'un pixel peint ne se superpose — mesuré sur
1 246 surlignages : 5 px à interligne 1,22, rien à 1,45. · **L'encre du surlignage se POSE** :
`composant-recherche.md` prescrivait `color: inherit`, ce qui rendait un badge à texte clair
illisible en recherche active — 21 constats de contraste bloquants, ratio 1,04:1. Recette 116 → 119.

**1.14.0 (24/08/2026)** — **V8 « contenu rogné »** (neuve, BLOQUANTE) : le seul défaut qu'un oracle
VISUEL ne peut pas voir. Une fiche livrée, déclarée conforme la veille par les DEUX contrôles, avait
perdu deux sections entières et son pied de page — feuille A4 à hauteur FIGÉE, contenu 1441 px pour
une boîte de 1123 px, 41 éléments de texte invisibles, aucun signal ni à l'écran ni à l'impression.
Découvert par comparaison des mots d'un PDF (1132) à ceux de la page (1313). `overflow: hidden` EST
le mécanisme qui rend un défaut invisible à un contrôle d'apparence : V8 compare donc la taille du
CONTENU à celle de la BOÎTE, nomme le nombre d'éléments invisibles et cite les trois premiers.
Portée étroite — `hidden` et `clip` seulement ; `auto`/`scroll` laissent le lecteur défiler, et le
socle prescrit leur usage. Échappatoires : troncature d'une ligne à points de suspension (admise
d'office, le lecteur la voit) ou `data-rognage-assume`. *Corollaire pour la bibliothèque : une
hauteur de page est un PLANCHER (`min-height`), jamais un plafond — sinon tout ajout futur devient
une perte silencieuse.* · **Message de remédiation de L2-largeur complété** : il prescrivait la
moitié du geste, et la correction prescrite créait une seconde violation. Mesuré deux fois le même
jour — premier passage « poser la mesure sur le conteneur », second passage « rupture d'alignement
entre frères », dont la levée exige `data-mesure-lecture` que le premier message ne nommait pas. Le
geste complet est désormais nommé en une fois. Recette 114 → 116 cas.

**1.13.0 (23/08/2026)** — **L22** (neuve, bloquante) : une promesse écrite en COMMENTAIRE est
tenue. Un schéma livré annonçait « un `<title>` par forme » et n'en portait qu'un, celui du
diagramme entier : l'infobulle promise n'existait pas et quatre chevauchements V4 bloquants en
découlaient, après quatre versions et trois relectures qu'un commentaire avait dispensées de
vérifier. Les annonces QUANTIFIÉES sont jugées porteur par porteur — le premier jet comptait des
totaux et se trompait dans les deux sens, accusant les gabarits du socle et laissant passer sa
propre fixture rouge. Échappatoire : `promesse-ok`, ou la négation écrite. Recette 112 → 114 cas.
· **`render_page.py --familles`** : les familles de mesure, leur libellé et leur sévérité sont
désormais PUBLIÉES par le socle sous `digit-ai/familles-mesure@1`, et ses trois consommateurs
(plancher de forge-tests, rendu comparatif de forge-design, vérificateur d'instances du pilot) les
LISENT au lieu d'en tenir chacun une copie. Une table recopiée trois fois divergeait déjà.

**1.12.0 (23/08/2026)** — **lecteur de source embarquee** (composant 12) : le composant que la
regle A1 rendait necessaire et qui n'existait pas. Une page autoportante ne peut pas renvoyer a des
fichiers du depot — elle EMBARQUE les documents cites, et un bloc brut de 67 Ko est illisible. Rendu
DIFFERE au premier depliage (douze documents rendus d'avance : DOM de 7 000 a plus de 25 000
noeuds), liens NON cliquables avec leur cible en infobulle (un lien mort ment davantage qu'une
absence de lien), et sous-ensemble de Markdown borne — ce qui n'est pas reconnu sort en paragraphe,
jamais en HTML brut.

**1.11.0 (23/08/2026)** — **`--matrice-etats`** (neuve) : cinq états mesurés et capturés, et le
bloquant **`etat_muet`** — un état vide qui ne se déclare pas. Deux défauts qu'un client avait
trouvés en deux clics sur un livrable « tous oracles verts ».

**1.10.0 (23/08/2026)** — **L2-frères** (neuve, avertissement) : la rupture d'alignement entre
frères EMPILÉS, invisible aux trois mesures L2 existantes qui comparent chaque bloc à son propre
conteneur. Mesuré : un même défaut signalé TROIS FOIS par un client en quatre versions, sous
trois formulations. Écart légitime → `data-mesure-lecture`. Trouvé en la jouant sur nos propres
pages : deux instances de gabarit passaient l'audit statique et échouaient au rendu (contraste
2,48:1 sur la ligne pédagogique, bride de lecture posée sur le paragraphe, quatre chevauchements
V4 dans un schéma dont les nœuds n'avaient pas le `<title>` que son propre commentaire
promettait). Trois causes, un même aveuglement : le contrôle statique ne rend pas la page.

**1.9.0 (23/08/2026)** — **L21** (neuve) : une classe de composant de la charte présente dans le
marquage est visée par au moins une règle CSS. Deux squelettes portaient un sommaire annoncé et
non stylé : L6 passait, le rendu passait, et le sommaire se rendait en liste nue. Un oracle de
marquage trouve la classe et s'arrête là ; un oracle de rendu ne voit rien tant que rien ne
déborde. En entrant, la règle a trouvé le même défaut dans HUIT fixtures du socle — complétées.
Recette 101/101 → 102/102.

**1.8.0 (22/08/2026)** — deux retours clients de plus, et une PORTE ouverte.
**L20** (neuve) : au-dela de 4 Ko ou 80 lignes, un bloc de texte brut offre une alternative de
lecture ou declare `data-brut-fait-foi`. Un document de 67 Ko embarque en brut passait TOUS les
oracles ; le client a du le redemander deux fois. « Le contenu est la » ne veut pas dire « le
contenu est lisible ».
**`scripts/check_markdown.py`** (neuf) : les regles independantes du rendu s'appliquent enfin aux
`.md` — `M7`, `M10`, `M14`, `M18`. Le Markdown est le format de livraison dominant des runs de
conseil, et aucun controle de lisibilite ne l'atteignait. Domaine enregistre au registre des
oracles. Recette 96/96 -> 101/101.

**1.7.0 (22/08/2026)** — trois retours clients fermés.
**L1** : le SUJET d'un sélecteur est son DERNIER composant, plus son premier —
`a.kpi .kpi-label{display:flex}` faisait de tout lien un élément de bloc, et six phrases
correctes échouaient d'un coup ; le message nomme désormais le sélecteur fautif.
**L18 (jeton)** (neuve) : un identifiant du vocabulaire du livrable — `E2`, `H3`, `ADR 0009` — RÉSOUT à
sa première occurrence (`title`, `aria-describedby`, ancre interne). Retour direct du client :
« je ne sais pas ce qu'est E2 ».
**L19** (neuve) : `overflow-wrap: anywhere` sur un sélecteur de PROSE est refusé — nécessaire sur
un chemin, ravageur sur du texte courant (« Utilisabl/e », « 231 occurrenc/es »).
Recette 91/91 → 95/95.
