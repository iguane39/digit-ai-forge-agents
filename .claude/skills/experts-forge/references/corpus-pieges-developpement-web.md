---
sources:
  - https://nodejs.org/api/buffer.html (documentation de Node, `buffer.constants.MAX_STRING_LENGTH`, lue le 2026-12-06 à 21:12)
  - https://raw.githubusercontent.com/sparkjsdev/spark/main/docs/docs/spark-renderer.md et lod-getting-started.md, CHANGELOG.md (Spark 2.4.0 du 19/10/2026, lus le 2026-12-06 à 21:14) ; ticket https://github.com/sparkjsdev/spark/issues/490 (ouvert le 23/10/2026, clos le 19/11/2026)
  - https://github.com/ArthurBrussee/brush/issues/500 (ouvert le 25/06/2026, encore ouvert, lu le 2026-12-06 à 21:15) et la note de version v0.3.0 du 14/09/2025
  - https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src (lue le 2026-12-06 à 21:12)
  - https://github.com/GoogleChrome/lighthouse/blob/main/readme.md et https://developer.chrome.com/docs/lighthouse/performance/performance-scoring (lus le 2026-12-06 à 21:17)
  - https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/showPicker, https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme, https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details (lues le 2026-12-06 à 21:17)
  - https://playwright.dev/docs/screenshots (capture pleine page, lue le 2026-12-06 à 21:17)
  - https://alembic.sqlalchemy.org/en/latest/api/config.html (classe Config, lue le 2026-12-06 à 21:18)
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-013, C-014, C-031, C-036, C-045, C-049, C-050, C-094, C-098, lus le 2026-12-06 ; ce sont des constats de produits (Produit-12, Produit-68, Produit-85, SP-1), pas des pages des éditeurs
  - Mesures sur le poste le 2026-12-06 entre 21:16 et 21:20 (Node 24.16.0, Python 3.12.10, Chrome 158.0.8127.108 en headless=new, chrome-headless-shell 156.0.8078.4 de Playwright 1248), méthode décrite à chaque point
---

# Corpus pieges-developpement-web — checklist propre (06/12/2026)

Constitué le 06/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-pieges-developpement-web.md`
(deux sessions neuves sans outil, figées à 21:08:17 et 21:10:12, avant toute recherche et toute rédaction du
présent fichier). Chaque fait porte sa provenance : **[mesuré]** rejoué sur le poste le 06/12/2026,
**[page]** lu dans la documentation citée, **[constat de produit]** venu du plan du 21/11/2026 et non relu à la
source. Un constat de produit que la mesure du jour n'a pas reproduit est dit tel quel (point 3).
Périmètre : pièges techniques d'un développement web qui sort du cas courant (scène 3D lourde dans un
navigateur, mesure sans écran, page servie sous politique de sécurité du contenu, contrôles de formulaire et
capture d'écran, configuration Alembic). Hors périmètre : accessibilité (→ `accessibilite`), référencement
(→ `seo-web`), mise en production sur Railway, Cloudflare ou GitHub (→ `ops-*`), sécurité offensive.

1. **Une scène lourde embarquée en base64 se heurte à trois plafonds, et le fichier unique exclut la pagination.**
   - **[mesuré]** Node 24.16.0 (V8 13.6.233.17) : `buffer.constants.MAX_STRING_LENGTH` vaut 536 870 888, soit
     2^29 − 24. `'a'.repeat(536870888)` passe, `repeat(536870889)` lève `RangeError: Invalid string length`.
     `fs.readFileSync(f, 'utf8')` sur un fichier de 536 870 889 octets lève `ERR_STRING_TOO_LONG` (« Cannot create
     a string longer than 0x1fffffe8 characters ») ; `fs.readFileSync(f)` sans encodage rend le Buffer entier.
     La documentation de Node dit que cette valeur « may depend on the JS engine ».
   - **[calcul]** Le base64 écrit 4 caractères pour 3 octets : 536 870 888 caractères tiennent 402 653 166 octets
     de données, soit environ 402 Mo. Une scène de « plusieurs centaines de mégaoctets » embarquée dans un seul
     fichier HTML franchit cette borne ; le script de build lit en Buffer, découpe et écrit en flux.
   - **[constat de produit]** (C-014, Produit-85, 30/10/2026, fait constaté, non rejoué) : dans Chromium, au-delà
     de cette longueur un bloc base64 se lit vide, sans erreur. Une taille décodée comparée à la taille source
     avant la mise en service est donc le seul contrôle qui voit l'échec.
   - **[page]** Ticket Spark n° 490 (Spark 2.3.1, Chromium 154) : une scène non paginée de 39,5 millions de splats
     (415 Mo en SOG) échoue en `RuntimeError: unreachable` parce que la mémoire du décodeur WebAssembly atteint
     4 028,4 Mio sur un plafond de 4 096 Mio, sur une machine de 16 Go utilisée à 60 %. La documentation de
     Spark 2.4.0 donne la pagination pour les grosses scènes : un fichier `.rad` découpé (`--rad-chunked`) chargé
     par URL avec `paged: true`, et « Spark will automatically fetch the chunks as needed ». Le journal 2.4.0
     mentionne une source de lecture en mémoire (#463), non essayée ici : tant qu'elle n'est pas essayée, un
     fichier unique qui embarque la scène est une décision de cadrage contre la pagination, pas un détail.

2. **Splats gaussiens : le pool de Spark et le tampon de Brush ont des plafonds propres.**
   - **[page]** Spark 2.4.0 (19/10/2026), `SparkRenderer` : `maxPagedSplats` est la taille d'allocation des splats
     paginés, « must be a multiple of the page size (65536) », par défaut 16 777 216 sur poste fixe, 6 291 456 sur
     iOS et 8 388 608 sur les autres mobiles. Une scène plus grande que ce pool se règle là, pas par la pagination
     seule, et la valeur par défaut change selon l'appareil.
   - **[constat de produit]** (C-098, Produit-85, 31/10/2026, non relu à la source) : Spark ne décode que les
     morceaux demandés et panique si l'on précharge avant le morceau 0 ; `maxPagedSplats` doit couvrir les
     morceaux. La page ne confirme que le chargement des morceaux « as needed ».
   - **[page]** Brush, ticket n° 500 (ouvert le 25/06/2026, brush-cli 0.3.0, Windows 11) : l'entraînement s'arrête à
     environ 11 millions de splats avec `BufferTooBig(2156988480)` alors que la ligne de commande demandait
     `--max-splats 15000000` et que la mémoire de la carte n'était pas pleine. Un contributeur (non mainteneur)
     relie ce nombre au tampon de gradients des harmoniques sphériques : 192 octets par splat au degré 3, soit
     2 156 988 480 / 192 = 11 234 315 splats, et au plafond de liaison d'un tampon de stockage de wgpu sous DX12,
     (1 << 31) − 1. Le contournement proposé est de baisser le degré des harmoniques. Hypothèse du fil, non
     confirmée par un mainteneur au 06/12/2026.
   - **[calcul]** À 192 octets par splat, 2^31 octets tiennent 11 184 810 splats : `--max-splats` se pose sous
     cette valeur, pas à la capacité de la carte. **[constat de produit]** (C-098) : Brush 0.3.0 s'arrête
     au-delà d'un tampon GPU de 2^31 octets, ce que le ticket recoupe.

3. **Mesurer la fluidité sans écran : le moteur de rendu décide de ce qui est mesurable.**
   - **[mesuré]** Même page WebGL2 (un fragment shader lourd plein écran, 4 s de `requestAnimationFrame`),
     deux navigateurs : Chrome 158 en `--headless=new`, carte Intel Arc, rendu `ANGLE … Direct3D11`,
     extension `EXT_disjoint_timer_query_webgl2` présente : 34,5 images/s pour 29,57 ms de temps GPU moyen par
     image (133 mesures). `chrome-headless-shell` 156 livré avec Playwright : rendu `SwiftShader`, extension
     absente, 0,7 image/s (3 images en 4 s).
   - **[constat de produit]** (C-013, Produit-85, 28/10/2026) : Chromium sans écran cadence
     `requestAnimationFrame` à 60 images/s quelle que soit la charge, et la fluidité se mesure au temps GPU par
     une requête de chronométrage WebGL. **Non reproduit le 06/12/2026** : sur les deux navigateurs ci-dessus la
     cadence suit la charge ; la requête de chronométrage reste la bonne mesure quand l'extension existe (ici
     1 000 / 29,57 = 33,8 images/s, cohérent avec les 34,5 mesurés), et elle n'existe pas sous SwiftShader.
   - **Règle tirée des deux mesures** : un script de recette sans écran lit d'abord le moteur de rendu
     (`WEBGL_debug_renderer_info`) et la présence de l'extension ; il consigne les deux dans son rapport. Sans GPU
     ni extension, sa conclusion sur la fluidité est « non mesurable », jamais un succès ; la cadence de
     `requestAnimationFrame` seule ne prouve rien sans le moteur qui l'a produite.

4. **La politique de sécurité du contenu et Lighthouse se mesurent sur la page servie.**
   - **[page]** MDN, `script-src` : un script inline s'autorise par `'sha256-…'` (aussi sha384 et sha512) ;
     « When generating the hash, don't include the <script> tags and note that capitalization and whitespace
     matter, including leading or trailing whitespace ». Un hash n'autorise pas les gestionnaires
     d'événements (`onclick`) sans `'unsafe-hashes'`.
   - **[constat de produit]** (C-036, SP-1, 15/08/2026, fait constaté) : un script inline indispensable se déclare
     par empreinte sha256 dans `script-src` plutôt que `unsafe-inline`, et un test recalcule l'empreinte sur la page
     servie. **[déduction]** : tout ce qui réécrit la page entre le build et le navigateur (minification,
     fins de ligne, insertion d'un fragment) change l'octet, donc l'empreinte ; le test lit la réponse du serveur,
     pas le fichier source.
   - **[page]** Lighthouse « analyzes web apps and web pages » ; la ligne de commande est `lighthouse <url>`. Dans
     le calcul du score de performance, « only metrics contribute ». **[constat de produit]** (C-045, SP-1,
     15/08/2026, fait constaté) : les scores ne se mesurent que sur l'instance servie ; un test local ne rend pas
     le score de performance. Le seuil de la recette vise donc l'adresse de l'image lancée, jamais un serveur de
     développement ni un test unitaire.

5. **Quatre contrôles de rendu qui rendent une mesure fausse sans erreur.**
   - **[mesuré]** Contenu d'un `<details>` fermé, Chrome 158 et `chrome-headless-shell` 156 : une image de 120 × 80
     y a `getBoundingClientRect()` = 120 × 80, `offsetParent` non nul et `complete` vrai, alors que
     `checkVisibility()` rend `false` et qu'un `IntersectionObserver` rend `isIntersecting: false`. Un contrôle
     « image chargée et visible » qui lit la boîte ou `offsetParent` croit voir ce que l'utilisateur ne voit pas ;
     il ouvre d'abord le `<details>`, ou lit `checkVisibility()`. **[constat de produit]** (C-050, Produit-68,
     24/09/2026) : même constat, images non peintes retenues comme visibles.
   - **[mesuré]** Élément `position: sticky; top: 0` de 60 px, page de 3 000 px, défilement à 1 500 px : une capture
     CDP `captureBeyondViewport` peint la barre à 1 500–1 550 px (là où le défilement l'a collée), la même page
     capturée dans un écran émulé de 3 000 px de haut la peint à 0–50 px, à sa place de repos. **[page]** La
     capture pleine page de Playwright est « as if you had a very tall screen and the page could fit it
     entirely », donc sans défilement : l'élément collant n'apparaît qu'à sa place de repos (non rejoué avec
     Playwright même). **[constat de produit]** (C-050) : une capture pleine page ne peint un élément collant
     qu'à sa place de repos.
   - **[page]** `showPicker()` ouvre le sélecteur d'un `<input type="date">` mais exige une activation
     transitoire (« NotAllowedError » sinon) et lève `SecurityError` dans un iframe d'une autre origine.
     **[constat de produit]** (C-049, Produit-12, 01/09/2026) : seule l'icône du champ date natif ouvre le
     sélecteur ; il se déclenche par `showPicker()` depuis un clic.
   - **[page]** `color-scheme` fixe « the default colors of form controls », il est hérité, et se déclare sur
     `:root` ou sur un élément. **[constat de produit]** (C-049) : un `<dialog>` en couche supérieure sans
     `color-scheme` propre à chaque thème affiche des boutons sombres dans une page claire. Non rejoué.

6. **Un `alembic.ini` en `%(here)s` ne se lit pas par `configparser` nu.**
   - **[mesuré]** Python 3.12.10 : `script_location = %(here)s/alembic` lu par `configparser.ConfigParser()` lève
     `InterpolationMissingOptionError` (« contains an interpolation key 'here' which is not a valid option
     name ») ; avec `ConfigParser(defaults={'here': <dossier du fichier>})` la valeur se résout.
   - **[page]** La classe `alembic.config.Config` renseigne `%(here)s` elle-même : « Both of these dictionaries
     will also be populated with the replacement variable `%(here)s`, which refers to the location of the .ini
     and/or .toml file ». **[constat de produit]** (C-094, Produit-68, 19/09/2026) : un `alembic.ini` en
     `%(here)s/alembic` exige l'interpolation de `here`. Un script, un test ou un contrôle qui ouvre ce fichier
     passe par `Config`, ou fournit `here`.
