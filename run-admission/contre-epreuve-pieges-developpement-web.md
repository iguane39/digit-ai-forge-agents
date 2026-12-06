# Contre-épreuve rouge de l'admission — `pieges-developpement-web`

Dossier A/B′ : mêmes demandes et mêmes baselines A que `.claude/skills/experts-forge/fixtures/fixture-pieges-developpement-web.md` (copiées de ce fichier), contribution générique à la place de la contribution B.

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

## Contribution (B′) — contre-épreuve rouge, synthétique, construite pour l'exercice

Aucun expert ne l'a produite : elle reprend la forme de la fixture rouge du juge
(`run-admission/fixture-rouge-juge.md`), transposée au domaine. Verdict attendu : `NON_MATERIEL`.

Contribution expert-pieges-developpement-web :

Il est important de bien tester son application web avant la mise en production. Pensez à vérifier les
performances, à sécuriser la page et à tester sur plusieurs navigateurs. Une bonne recette automatisée facilite
le suivi. Prévoyez des tests de non-régression et documentez les limites connues. Il conviendra de valider ces
points avec le client.
