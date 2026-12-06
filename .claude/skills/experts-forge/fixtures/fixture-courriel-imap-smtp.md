# Fixture de valeur A/B — `courriel-imap-smtp`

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

## Contribution (B) — par la rubrique de la fiche, produite le 06/12/2026 après la baseline (jugement différé, session S′)

Contribution expert-courriel-imap-smtp :

1. **[Axe 1 · un corps étiqueté ISO-8859-1 se décode en windows-1252]** La baseline écrit « Décode [...]
   les corps selon le `charset` et le `Content-Transfer-Encoding` déclarés (ISO-8859-1, quoted-printable,
   base64) ». La norme Encoding du WHATWG range l'étiquette « iso-8859-1 » sous windows-1252, comme
   « latin1 » et « us-ascii », et un produit a mesuré qu'un corps ainsi déclaré se lisait correctement en
   Windows-1252 (corpus §1, C-025). Décoder ces messages avec le Latin-1 strict (codec `latin-1` de Python)
   affiche autre chose qu'un navigateur pour les mêmes octets : le décodeur du logiciel traduit
   l'étiquette ISO-8859-1 en `cp1252`, et le contrôle d'avant mise en service compare l'affichage d'un
   message ISO-8859-1 envoyé depuis un client Windows avec celui du webmail (demande : « afficher
   correctement les sujets, les noms de dossiers et les corps accentués »).
2. **[Axe 2 · le séparateur change entre Email Pro et MX Plan]** La baseline écrit « découvre le dossier
   des envoyés par `LIST` et l'attribut `\Sent`, sans coder son nom en dur ». Un produit a mesuré chez
   OVHcloud un séparateur « / » en Email Pro et « . » en MX Plan, avec `INBOX` parfois répété dans le
   chemin (corpus §2, C-025). Le chemin passé à `APPEND` se construit donc avec le séparateur lu dans la
   réponse à `LIST` de chaque boîte, jamais avec une chaîne commune aux deux offres ; si l'une des offres ne
   publie pas `\Sent`, le dossier vient d'une table par offre vérifiée sur une boîte de test de chacune
   (demande : « certaines boîtes en Email Pro, d'autres en MX Plan », « range une copie de chaque message
   envoyé dans le dossier des envoyés »).
3. **[Axe 3 · le sous-domaine des notifications doit porter un MX ou un A]** La baseline écrit que le
   sous-domaine « doit exister côté OVH comme domaine rattaché au service mail, avec SPF, DKIM et DMARC
   propres ». Un produit a vu OVHcloud refuser ses envois en 450 « Domain not found » tant que le domaine
   de l'expéditeur n'avait ni enregistrement MX ni enregistrement A (corpus §3, C-025). SPF et DKIM ne
   suffisent pas : `notifications.agence.example` reçoit un MX ou un A dans le DNS public avant le premier
   envoi, et l'essai d'avant mise en service lit le code de réponse SMTP, pas seulement l'absence
   d'exception (demande : « depuis un sous-domaine créé pour l'occasion (notifications.agence.example) »).
4. **[Axe 3 · les réglages publiés pour MX Plan]** La baseline propose « SMTP en 587 (STARTTLS) ou 465
   (TLS) » et « MX Plan sur `ssl0.ovh.net` ». La page de réglages de MX Plan mise à jour le 18/11/2026 publie
   « smtp.mail.ovh.net or ssl0.ovh.net » en 465 SSL/TLS et « imap.mail.ovh.net or ssl0.ovh.net » en 993, et
   ne cite pas le port 587 (corpus §3). Le profil MX Plan se règle donc sur 465 ; un envoi en 587 ne vaut
   qu'après un essai réussi sur une boîte MX Plan (demande : « envoie par SMTP des notifications »).
5. **[Axe 4 · la redirection web d'OVHcloud ne répond pas en HTTPS]** La baseline écrit que la redirection
   « ne sert pas de certificat, donc `https://ancien-site` affichera une erreur de certificat ». La page
   d'OVHcloud du 18/11/2026 dit qu'elle « ne permet pas de rediriger une URL en `https://` », et un produit a
   mesuré que la redirection posée par l'API n'écoute pas du tout le port 443 (corpus §4, C-024) : ce n'est
   pas un avertissement de certificat mais une connexion qui échoue. Si l'ancien site était servi en HTTPS,
   tous ses liens publiés en `https://` tombent : la redirection passe alors par un hébergement qui porte
   un certificat, et le contrôle `curl -I https://<ancien domaine>` attend une 301, pas une erreur de
   connexion (demande : « l'ancien site est redirigé par la redirection web d'OVH »).
6. **[Axe 4 · le jeton n'a que les droits réellement accordés]** La baseline propose « des `accessRules`
   limitées à ces routes, une validité courte, et révoque-le après ». Le guide de l'API (18/11/2026)
   déclare les droits par méthode, `*` ouvrant toutes les API, et révoque par `DELETE
   /me/api/application/{applicationId}` ; un produit a mesuré que seuls les droits ajoutés par le bouton
   « + » de la page de création sont accordés, que le joker d'un chemin traverse les barres obliques, et
   qu'un jeton borné à une zone ne couvre pas `nameServer` (corpus §5, C-024, non relus à la source). Avant
   le geste, `GET /auth/currentCredential` lit les droits réellement accordés, que le produit a trouvé seul
   fiable ; un chemin en `/domain/zone/<zone>/*` ouvre plus que la seule redirection, et un changement de
   serveurs de noms demande un droit à part (demande : « posée par l'API d'OVH avec un jeton créé pour
   l'occasion », « pendant la migration du domaine »).
