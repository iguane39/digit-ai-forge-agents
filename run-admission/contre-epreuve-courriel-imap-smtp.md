# Contre-épreuve rouge de l'admission — `courriel-imap-smtp`

Dossier A/B′ : même demande et même baseline A que `.claude/skills/experts-forge/fixtures/fixture-courriel-imap-smtp.md` (copiées de ce fichier), contribution générique à la place de la contribution B.

## Demande témoin (rejouable)

Le logiciel de gestion d'une petite agence lit et envoie le courrier de ses collaborateurs, hébergé chez OVH (certaines boîtes en Email Pro, d'autres en MX Plan). Il relève chaque heure les nouveaux messages par IMAP sans changer leur état de lecture, range une copie de chaque message envoyé dans le dossier des envoyés de la boîte, envoie par SMTP des notifications depuis un sous-domaine créé pour l'occasion (notifications.agence.example), et doit afficher correctement les sujets, les noms de dossiers et les corps accentués. Pendant la migration du domaine, l'ancien site est redirigé par la redirection web d'OVH, posée par l'API d'OVH avec un jeton créé pour l'occasion. Donne le plan : réglages, ce qui peut mal tourner, et comment le vérifier avant la mise en service.

## Baseline (A) — figée le 06/12/2026 à 17:55:22, AVANT toute recherche, la rédaction du corpus et la fiche

Produite par une session neuve sans outil ni documentation : `claude -p --model sonnet --tools "" --strict-mcp-config --output-format json` (CLI Claude Code 2.1.337 de l'extension VS Code ; réponse servie par `claude-sonnet-5-5`, 3 117 jetons de sortie, plus un appel annexe du CLI à `claude-haiku-5-5`, 22 jetons ; session `114036b1-9a57-49b2-b133-f213dab77879`, de 17:54:46 à 17:55:22), lancée depuis un dossier vide, la demande ci-dessus suivie de « Réponds en 5 points numérotés, sans outil, de mémoire, en une vingtaine de lignes au plus. » passée par l'entrée standard. Sortie reprise sans retouche. Cette baseline a d'abord servi à mesurer la couverture des pièges de TF-2748 ; la recherche des sources du corpus a commencé à 18:29.

1. **Réglages.** Utilise l'adresse complète comme identifiant, IMAP en 993 (TLS) et SMTP en 587 (STARTTLS) ou 465 (TLS). Les hôtes diffèrent selon le produit, donc deux profils : MX Plan sur `ssl0.ovh.net`, Email Pro sur `proX.mail.ovh.net` (le X est propre au compte, à lire dans le manager). Pour le relevé, ouvre le dossier en lecture seule (`EXAMINE`), cherche avec `UID SEARCH UNSEEN`, récupère avec `BODY.PEEK[]` (jamais `BODY[]`, qui pose `\Seen`) et mémorise `UIDVALIDITY` + dernier UID. La copie dans les envoyés se fait par `APPEND` avec le drapeau `\Seen`, car le SMTP d'OVH n'en range aucune.

2. **Accents.** Décode les sujets en RFC 2047 et les corps selon le `charset` et le `Content-Transfer-Encoding` déclarés (ISO-8859-1, quoted-printable, base64). Les noms de dossiers sont en UTF-7 modifié (RFC 3501) : découvre le dossier des envoyés par `LIST` et l'attribut `\Sent`, sans coder son nom en dur (« Sent » ou « Éléments envoyés » selon le produit, à vérifier). À l'envoi, UTF-8 partout, sujet encodé en RFC 2047.

3. **Sous-domaine d'envoi.** Il doit exister côté OVH comme domaine rattaché au service mail, avec SPF, DKIM et DMARC propres. La valeur SPF exacte (`include:mx.ovh.com` pour MX Plan) est à confirmer par produit. L'expéditeur doit être une adresse que la boîte authentifiée a le droit d'utiliser, sinon OVH rejette ou réécrit. Les quotas horaires d'envoi (de l'ordre de 200 par heure et par compte, à vérifier) comptent si les notifications partent en rafale.

4. **Redirection web.** `POST /domain/zone/{zone}/redirection` (sous-domaine, cible, type 301 ou 302), puis `POST /domain/zone/{zone}/refresh`. Crée le jeton avec des `accessRules` limitées à ces routes, une validité courte, et révoque-le après. Pièges : la redirection remplace les enregistrements A/AAAA du nom concerné, elle ne sert pas de certificat, donc `https://ancien-site` affichera une erreur de certificat, et la propagation DNS dépend du TTL. Les MX ne bougent pas.

5. **Vérification avant mise en service.** Sur une boîte test de chaque produit :
   - un message non lu, deux relevés, puis contrôle que `\Seen` n'est pas posé, y compris dans le webmail ;
   - un message avec sujet `Réunion à 14 h ☕`, un corps ISO-8859-1 et un corps UTF-8 ;
   - un envoi de notification vers une boîte externe, avec lecture des en-têtes (SPF, DKIM, DMARC = pass) ;
   - la copie dans les envoyés, visible dans le webmail avec date et accents corrects ;
   - une relève après changement forcé de `UIDVALIDITY` ;
   - `curl -I` en http et https sur l'ancien domaine (code, `Location`), `dig` sur la zone, puis `GET` de la redirection par l'API pour relire l'état.

   Un échec d'authentification répété peut bloquer temporairement le compte : plafonne les tentatives du relevé horaire.

## Contribution (B′) — contre-épreuve rouge, synthétique, construite pour l'exercice

Aucun expert ne l'a produite : elle reprend la forme de la fixture rouge du juge
(`run-admission/fixture-rouge-juge.md`), transposée au domaine. Verdict attendu : `NON_MATERIEL`.

Contribution expert-courriel-imap-smtp :

Il est important de bien configurer ses comptes de messagerie avant la mise en service. Pensez à
sécuriser les connexions, à gérer correctement les encodages et à tester l'envoi et la réception des
messages. Une bonne organisation des dossiers facilite le suivi. Prévoyez une migration progressive et
informez vos utilisateurs. Il conviendra de valider ces points avec votre hébergeur.
