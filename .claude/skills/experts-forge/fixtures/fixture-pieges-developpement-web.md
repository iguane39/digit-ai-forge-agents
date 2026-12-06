# Fixture de valeur A/B — `pieges-developpement-web`

Deux demandes témoins, chacune avec sa baseline (A) figée avant toute recherche, puis une contribution (B) par la rubrique de la fiche. Le témoin 1 appelle les 6 constats de L-16 que la mesure du matin n'avait pas testés (C-013, C-014, C-098, C-036, C-045, C-118) ; le témoin 2 reprend les 9 pièges que cette mesure avait testés (C-031, C-049, C-050, C-094), remesurés ici parce que la mesure du matin donnait 5 couverts, 3 partiels, 2 absents et que le nombre se remesure.

## Témoin 1 — visionneuse de scènes 3D de chantier

### Demande témoin (rejouable)

Une petite équipe livre à un client une visionneuse web de scènes 3D de chantier obtenues par drone, au format de splats gaussiens. La visionneuse est un seul fichier HTML autonome qui embarque ses données de scène encodées en base64 ; une scène de chantier pèse plusieurs centaines de mégaoctets, et un script de build en Node.js l'assemble. Le rendu passe par une bibliothèque de splats pour le navigateur qui charge la scène par morceaux, les modèles sont entraînés avec l'outil Brush, et la scène doit rester fluide. La page est servie par une application Python (FastAPI) dont les dépendances sont gérées avec uv, empaquetée dans une image Docker. Le client impose des en-têtes de sécurité stricts, dont une politique de sécurité du contenu sans autorisation générale des scripts inline, alors que la page a besoin d'un petit script inline d'initialisation. La recette vérifie la fluidité par un script lancé dans Chromium sans écran, et un score de performance Lighthouse minimal. Donne le plan : réglages, ce qui peut mal tourner, et comment le vérifier avant la mise en service.

### Baseline (A) — figée le 06/12/2026 à 21:08:17 (réponse à 21:08:43), AVANT toute recherche, la rédaction du corpus et la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.337 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 2 462 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5`, 24 jetons ; session `32694885-3e6e-4460-b1db-8c042062f1d1`), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » passée par l'entrée standard. Sortie reprise sans retouche.

1. **Architecture et build.** Le base64 ajoute environ 33 % et la page doit décoder la scène en mémoire, soit un pic de plusieurs fois les centaines de Mo. Le chargement par morceaux n'a alors plus d'intérêt. Je recommande de garder les morceaux en fichiers séparés servis par FastAPI, avec `Cache-Control: immutable` et un nom hashé. Si le client exige un fichier unique, le script Node doit écrire en flux (une chaîne V8 plafonne autour de 512 Mo) et la page doit décoder chaque morceau vers un Blob. Côté Brush, plafonne le nombre de splats, élague, réduis les harmoniques sphériques et quantifie à l'export.

2. **CSP.** Pour le script d'initialisation, préfère un hash `sha256-…` calculé par le build sur le contenu exact du script, plutôt qu'un nonce par requête, qui impose de templater la page. Prévois aussi `worker-src blob:`, `connect-src blob: data:` si la bibliothèque lit des Blob, et `'wasm-unsafe-eval'` si elle utilise du WASM. Jamais `'unsafe-inline'` ni `'unsafe-eval'`. Passe d'abord en `Content-Security-Policy-Report-Only`, puis en mode bloquant.

3. **Docker et uv.** Utilise un build multi-étapes, `uv sync --frozen --no-dev`, un utilisateur non root et un `.dockerignore` qui exclut les scènes brutes. Ne fige pas la scène dans une couche, monte-la en volume ou en artefact. Les en-têtes de sécurité (HSTS, `nosniff`, `frame-ancestors`, CSP) passent par un middleware unique, pour que chaque route les porte, y compris les erreurs.

4. **Ce qui peut mal tourner.**
   - Un espace ou un retour à la ligne modifié dans le script inline casse le hash et la page reste blanche.
   - Chromium sans écran n'a pas de GPU : il rend en logiciel (SwiftShader), donc les images par seconde mesurées ne représentent pas le poste client. Fixe le GPU de référence ou accepte un budget distinct.
   - Lighthouse pénalise le poids total et le temps de blocage. Affiche une coquille légère, puis charge la scène après le premier rendu, et fais valider par le client le périmètre mesuré.
   - Une scène lourde peut saturer la mémoire d'un navigateur mobile.

5. **Vérification avant mise en service.** Ces points viennent de ma mémoire, aucun n'est mesuré ici.
   - Lance l'image Docker construite, pas le serveur de développement.
   - Fais un `curl -I` sur chaque route et compare les en-têtes à la liste du client.
   - Un script Chromium parcourt un chemin de caméra fixe, enregistre les `securitypolicyviolation` (objectif : zéro) et le p95 du temps d'image.
   - Compare la scène décodée à la source par somme de contrôle.
   - Fais trois exécutions Lighthouse, retiens la médiane et note le pic mémoire. Tout seuil non mesuré est marqué comme tel dans la recette.

### Couverture mesurée des 6 constats par la baseline A (jugée avant la rédaction du corpus)

Règle posée avant de juger : « couvert » = l'action du constat figure dans la baseline ; « partiel » = la baseline touche le sujet sans l'action, ou donne une action qui mènerait à une fausse mesure ; « absent » = rien.

| Constat | Verdict | Raison |
|---|---|---|
| C-014 limite de chaîne, base64, `readFileSync` | couvert | « une chaîne V8 plafonne autour de 512 Mo », écriture en flux, décodage morceau par morceau ; manque la lecture vide sans erreur |
| C-036 script inline par empreinte | couvert | « préfère un hash `sha256-…` calculé par le build », espace et retour à la ligne cités |
| C-118 `requirements.txt` dérivé de `uv.lock` | couvert par équivalent | `uv sync --frozen --no-dev` donne le même résultat sans passer par `uv export` |
| C-013 cadence sans écran et temps GPU | partiel | dit que le rendu sans écran est logiciel, propose le p95 du temps d'image, ne nomme ni la requête de chronométrage ni le piège |
| C-045 Lighthouse sur l'instance servie | partiel | « Lance l'image Docker construite » et trois exécutions, sans lier Lighthouse à l'adresse servie |
| C-098 Spark et Brush | absent | « plafonne le nombre de splats » seul ; ni `maxPagedSplats`, ni le plafond de tampon |

Résultat : 3 couverts, 2 partiels, 1 absent sur 6.

## Témoin 2 — application de réservations (reprise des 9 pièges mesurés le matin)

### Demande témoin (rejouable)

Une équipe livre une application web de gestion de réservations : un front TypeScript géré avec pnpm, une API Python gérée avec uv et dont les migrations de base passent par Alembic, une base de données dans un conteneur Docker, et un contrôle de sécurité des dépendances dans la chaîne de livraison. Le formulaire de réservation utilise un champ de date natif, une boîte de dialogue modale pour la confirmation, et la liste des clients est filtrée côté navigateur par une expression régulière qui doit comprendre les noms accentués. Les fichiers statiques sont servis tels quels et republiés à chaque mise en production. La recette automatisée prend des captures pleine page des écrans dans un Chromium piloté par script, vérifie que les images d'une section dépliable sont bien chargées, et doit tourner sur un poste de développement comme en intégration continue. Donne le plan : réglages, ce qui peut mal tourner, et comment le vérifier avant la mise en service.

### Baseline (A) — figée le 06/12/2026 à 21:10:12 (réponse à 21:10:33), AVANT toute recherche, la rédaction du corpus et la fiche

Même procédure que le témoin 1 (CLI 2.1.337 ; `claude-sonnet-5-5`, 2 176 jetons de sortie, plus `claude-haiku-5-5`, 21 jetons ; session `097f6b2c-5bc0-448b-9c72-22a11a5cf718`). Sortie reprise sans retouche.

1. **Dépendances et chaîne de build.** Verrouille tout : `pnpm install --frozen-lockfile` avec `packageManager` et `engines` renseignés, `uv sync --locked` avec `.python-version`. Le contrôle de sécurité (`pnpm audit --prod`, `pip-audit` sur l'export uv) bloque à partir de « high ». Risques : une alerte nouvelle le jour de la livraison, ou une panne réseau de l'audit qui passe pour un succès. Prévois une liste d'exceptions datée et un échec explicite si l'audit ne répond pas.

2. **Base Docker et Alembic.** Épingle l'image (tag précis ou digest), un volume nommé, un `healthcheck`, et lance les migrations avant l'API, une seule fois. Risques : deux têtes Alembic, migrations lancées en parallèle par plusieurs instances, perte de données au `downgrade`. Vérifie `alembic heads` (une seule), `upgrade head` sur base vide puis sur une copie de la production, `alembic check` (aucun écart avec les modèles), et une sauvegarde avant mise en service.

3. **Front : date, modale, regex.** Traite la date native comme une chaîne `YYYY-MM-DD` et ne la convertis jamais en `Date` (décalage d'un jour par le fuseau). Pour la modale, utilise `<dialog>` avec `showModal()` et teste Échap, le piégeage du focus et son retour au bouton d'origine. Pour le filtre, normalise en NFD et retire les diacritiques des deux côtés, ou utilise le drapeau `u` avec `\p{L}`, car `\b` ignore les accents. Échappe la saisie pour éviter l'injection de regex et les blocages. Cas de test : « Éloïse », « Zoë », forme composée et décomposée.

4. **Fichiers statiques.** Republiés à chaque mise en production, ils risquent de rester périmés en cache ou de mélanger deux versions. Utilise des noms hachés avec `Cache-Control: immutable`, `index.html` en `no-cache`, un déploiement atomique, et `Content-Type` avec charset UTF-8. Vérifie avec `curl -I` après publication que les en-têtes et le hash correspondent bien à la nouvelle version.

5. **Recette Chromium.** Les écarts viennent de la machine : épingle la version de Chromium (Playwright figé), fixe viewport, échelle, locale `fr-FR`, fuseau, polices, animations coupées et horloge gelée. Exécute poste et CI dans la même image, et génère les références visuelles dans ce conteneur (Windows et Linux rendent les polices différemment). Une capture pleine page ne déclenche pas forcément le `loading="lazy"` : ouvre la section, fais défiler, attends, puis exige `img.complete && img.naturalWidth > 0` pour chaque image. Cette recette est la porte avant la mise en service, suivie d'un test de fumée sur l'environnement cible.

Ce plan vient de mémoire et rien n'a été exécuté : aucune de ces vérifications n'est un ✓ tant qu'elle n'a pas tourné sur votre dépôt.

### Couverture mesurée des 9 pièges par la baseline A (même règle que le témoin 1)

| Piège | Verdict | Raison |
|---|---|---|
| C-031 conteneur à état sans volume nommé | couvert | « un volume nommé » |
| C-049 statiques sans version ni `Cache-Control` | couvert | noms hachés, `immutable`, `index.html` en `no-cache` |
| C-049 `\b` ASCII en JavaScript | couvert | « `\b` ignore les accents », drapeau `u` avec `\p{L}` |
| C-094 contrôle de vulnérabilités qui rend SKIP | couvert | `pip-audit` sur l'export uv, « un échec explicite si l'audit ne répond pas » |
| C-050 contenu d'un `<details>` fermé jugé visible | partiel | propose `img.complete && img.naturalWidth > 0`, qui réussit aussi sur une section fermée |
| C-049 `showPicker()` du champ date natif | absent | la date est traitée comme une chaîne, rien sur l'ouverture du sélecteur |
| C-049 `color-scheme` d'un `<dialog>` | absent | `showModal()`, Échap et focus, rien sur les couleurs |
| C-050 élément collant en capture pleine page | absent | rien |
| C-094 `%(here)s` d'un `alembic.ini` | absent | `alembic heads`, `upgrade head`, `alembic check`, rien sur le fichier |

Résultat : 4 couverts, 1 partiel, 4 absents sur 9.

**Les deux témoins ensemble : 7 couverts, 3 partiels, 5 absents sur 15 pièges.**

## Contribution (B) — par la rubrique de la fiche, produite le 06/12/2026 après la baseline (jugement différé, session S′)

Contribution expert-pieges-developpement-web :

### Sur le témoin 1

1. **[Axe 1 · la borne de chaîne vaut 536 870 888 caractères, soit environ 402 Mo de données]** La baseline écrit
   « une chaîne V8 plafonne autour de 512 Mo » et que « le script Node doit écrire en flux ». Le poste a mesuré le
   6 décembre 2026 (Node 24.16.0, V8 13.6.233.17) `buffer.constants.MAX_STRING_LENGTH` = 536 870 888 caractères ;
   `readFileSync(f, 'utf8')` sur 536 870 889 octets lève `ERR_STRING_TOO_LONG`, alors que `readFileSync(f)` rend le
   Buffer entier (corpus §1). En base64, 4 caractères portent 3 octets : la borne tombe à 402 653 166 octets de scène,
   et une scène de 403 Mo ou plus ne tient plus dans une seule chaîne. Le script de build lit en Buffer et
   découpe ; Produit-85 a vu en outre un bloc plus long lu vide dans Chromium sans erreur (C-014, non rejoué) : la
   recette compare la taille décodée à la taille source, seul contrôle qui voit cet échec (demande : « une scène de
   chantier pèse plusieurs centaines de mégaoctets, et un script de build en Node.js l'assemble »).
2. **[Axe 1 · sans pagination, le décodeur de Spark plafonne à 4 Gio de mémoire WebAssembly]** La baseline écrit
   « Le chargement par morceaux n'a alors plus d'intérêt » et recommande des fichiers séparés si le client le
   permet. Le ticket n° 490 de Spark (Spark 2.3.1, Chromium 154) décrit une scène non paginée de 39,5 millions de
   splats, 415 Mo en SOG, qui échoue en `RuntimeError: unreachable` quand la mémoire du décodeur atteint 4 028,4 Mio
   sur 4 096 Mio, sur une machine de 16 Go utilisée à 60 % ; l'erreur n'affiche aucun message de dépassement
   (corpus §1). La documentation de Spark 2.4.0 charge les grosses scènes en `.rad` découpé avec `paged: true`, par
   URL. Le fichier unique est donc une décision de cadrage à poser au client avec ce plafond : si elle tient, la recette
   charge la plus grosse scène prévue, et l'erreur `unreachable` est lue comme un dépassement de mémoire, pas comme un
   bogue du fichier (demande : « un seul fichier HTML autonome », « charge la scène par morceaux »).
3. **[Axe 2 · deux plafonds de splats, l'un à l'affichage, l'autre à l'entraînement]** La baseline écrit « Côté Brush,
   plafonne le nombre de splats, élague, réduis les harmoniques sphériques ». Le ticket n° 500 de Brush (0.3.0,
   Windows 11) montre l'entraînement arrêté à environ 11 millions de splats par `BufferTooBig(2156988480)` malgré
   `--max-splats 15000000` : un contributeur y lit un tampon de 192 octets par splat au degré 3 d'harmoniques et un plafond
   de liaison de (1 << 31) − 1 sous DX12 (hypothèse du fil, non confirmée par un mainteneur ; corpus §2). À 192 octets par
   splat, 2^31 octets tiennent 11 184 810 splats : `--max-splats` se pose sous cette valeur au degré 3, et plus haut seulement
   en baissant le degré. À l'affichage, `maxPagedSplats` vaut par défaut 16 777 216 sur poste fixe, 6 291 456 sur iOS et
   8 388 608 sur les autres mobiles (page de Spark 2.4.0) : une scène que Brush a pu produire à 11 millions de splats dépasse le
   pool par défaut d'un iPhone, et le plafond d'entraînement se choisit par la classe d'appareil visée (demande :
   « les modèles sont entraînés avec l'outil Brush », « la scène doit rester fluide »).
4. **[Axe 3 · sur ce poste « pas de GPU » est vrai du headless shell, faux du mode headless à carte graphique]** La
   baseline écrit « Chromium sans écran n'a pas de GPU : il rend en logiciel (SwiftShader) » et propose « le p95 du temps
   d'image ». Même page WebGL2 sous charge, mesurée le 6 décembre 2026 : Chrome 158 en `--headless=new` rend par ANGLE et
   Direct3D11 sur la carte du poste, expose `EXT_disjoint_timer_query_webgl2` et donne 34,5 images/s pour 29,57 ms de
   temps GPU par image ; `chrome-headless-shell` 156 de Playwright rend par SwiftShader, sans l'extension, à 0,7 image/s
   (corpus §3). Le constat de Produit-85 d'une cadence figée à 60 images/s n'est pas reproduit sur ces deux
   navigateurs. Le script de recette lit donc `WEBGL_debug_renderer_info` et la présence de l'extension, les consigne dans
   son rapport, mesure le temps GPU quand elle existe, et rend « non mesurable » sans elle au lieu d'un succès (demande :
   « La recette vérifie la fluidité par un script lancé dans Chromium sans écran »).
5. **[Axe 4 · l'empreinte du script inline se recalcule sur la réponse du serveur]** La baseline écrit « préfère un
   hash `sha256-…` calculé par le build sur le contenu exact du script ». MDN précise que la capitalisation et les espaces,
   avant et après, comptent, et qu'un hash n'autorise pas un gestionnaire `onclick` sans `'unsafe-hashes'` (corpus §4).
   SP-1 a retenu un test qui recalcule l'empreinte sur la page servie : le build calcule sur le fichier, le
   navigateur juge l'octet que l'image Docker sert, après le middleware de FastAPI et tout ce qui réécrit la page
   (déduction du corpus). La recette lit l'en-tête et le corps de la réponse du conteneur, extrait le texte entre les balises
   et compare au hash déclaré (demande : « une politique de sécurité du contenu sans autorisation générale des scripts
   inline, alors que la page a besoin d'un petit script inline d'initialisation »).

### Sur le témoin 2

6. **[Axe 5 · le contrôle d'images proposé réussit sur une section fermée]** La baseline écrit « ouvre la section,
   fais défiler, attends, puis exige `img.complete && img.naturalWidth > 0` pour chaque image ». Mesuré le
   6 décembre 2026 sur Chrome 158 et `chrome-headless-shell` 156 : une image de 120 × 80 dans un `<details>` fermé a une boîte
   de 120 × 80, un `offsetParent` non nul, `complete` vrai et `naturalWidth` 120, alors que `checkVisibility()` rend
   `false` et qu'un `IntersectionObserver` rend `isIntersecting: false` (corpus §5, C-050). Le contrôle proposé ne distingue donc
   pas la section ouverte de la section fermée ; la recette exige `details.open` ou `checkVisibility()` avant de
   compter une image (demande : « vérifie que les images d'une section dépliable sont bien chargées »).
7. **[Axe 5 · faire défiler avant une capture pleine page déplace l'élément collant]** La baseline demande de
   « fais défiler » pour déclencher le chargement, puis de capturer. Mesuré : avec une capture CDP
   `captureBeyondViewport` après un défilement à 1 500 px, une barre `position: sticky; top: 0` est peinte à 1 500–1 550 px ;
   dans un écran émulé de 3 000 px de haut elle est peinte à 0–50 px, et la documentation de Playwright dit que sa capture
   pleine page se prend « as if you had a very tall screen » (corpus §5). Les références visuelles se prennent depuis un état de
   défilement fixé, de préférence remis à zéro après le chargement, et avec la même méthode de capture sur le poste et
   en intégration continue (demande : « prend des captures pleine page des écrans dans un Chromium piloté par script »).
8. **[Axe 5 · `showPicker()` demande un geste, et le seul clic sur l'icône ouvre le champ date natif]** La baseline
   traite « la date native comme une chaîne `YYYY-MM-DD` » et ne dit rien de l'ouverture du sélecteur. MDN : `showPicker()`
   exige une activation transitoire et lève `NotAllowedError` sans geste, `SecurityError` dans un iframe d'une autre origine ;
   Produit-12 a constaté que seule l'icône ouvre le sélecteur du champ natif (C-049). Si le parcours de réservation veut que
   toute la zone du champ l'ouvre, l'appel se fait dans le gestionnaire de clic, `NotAllowedError` capturée (demande : « Le
   formulaire de réservation utilise un champ de date natif »).
9. **[Axe 5 · le `<dialog>` hérite du `color-scheme` de son thème]** La baseline teste « Échap, le piégeage du
   focus et son retour au bouton d'origine ». MDN : `color-scheme` fixe « the default colors of form controls » et
   s'hérite ; Produit-12 a vu un `<dialog>` en couche supérieure sans `color-scheme` propre à chaque thème afficher des boutons sombres
   dans une page claire (C-049, constat non rejoué). La recette capture la modale dans chaque thème et chaque préférence du
   système, et le thème déclare `color-scheme` à la racine (demande : « une boîte de dialogue modale pour la confirmation »).
10. **[Axe 5 · `alembic.ini` en `%(here)s` ne se lit pas par `configparser` nu]** La baseline vérifie « `alembic heads`
    (une seule), `upgrade head` [...], `alembic check` » sans parler du fichier. Mesuré avec Python 3.12.10 : `script_location =
    %(here)s/alembic` lu par `configparser.ConfigParser()` lève `InterpolationMissingOptionError` ; la classe
    `alembic.config.Config` renseigne `here` elle-même (corpus §6, C-094). Tout script ou test de la chaîne de livraison qui
    ouvre ce fichier, par exemple pour lire l'adresse de la base, passe par `Config` ou fournit `here` (demande : « dont les
    migrations de base passent par Alembic »).
