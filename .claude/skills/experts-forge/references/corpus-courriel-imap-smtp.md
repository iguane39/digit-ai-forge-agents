---
sources:
  - https://encoding.spec.whatwg.org/ (norme Encoding du WHATWG, « Last Updated » du 20/11/2026, lue le 2026-12-06 à 18:29)
  - https://docs.ovhcloud.com/fr/guides/web-cloud/domains/redirect-domain-name (« Rediriger un nom de domaine géré par OVHcloud », mise à jour le 18/11/2026, lue le 2026-12-06 à 18:30)
  - https://docs.ovhcloud.com/en/guides/manage-and-operate/api/first-steps (« First Steps with the OVHcloud APIs », mise à jour le 18/11/2026, lue le 2026-12-06 à 18:30)
  - https://docs.ovhcloud.com/en/guides/web-cloud/email-and-collaborative-solutions/mx-plan/email-generalities (réglages MX Plan, mise à jour le 18/11/2026, lue le 2026-12-06 à 18:31)
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-024 (Produit-02, site A, 25/08/2026), C-025 (Produit-12, 30/09/2026) et C-026 (SP-3, 15/08/2026), lus le 2026-12-06 ; ce sont des constats de produits, pas des pages des éditeurs
---

# Corpus courriel-imap-smtp — checklist propre (06/12/2026)

Constitué le 06/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-courriel-imap-smtp.md` (figée à
17:55:22 par une session neuve sans outil, avant toute recherche et toute rédaction du présent fichier).
Les faits viennent de quatre pages lues entre 18:29 et 18:31 ; les phrases entre guillemets en sont des
citations. Un fait qui ne vient que d'un produit est marqué « constat d'un produit, non relu à la source ».
Périmètre : lecture et envoi de courrier par IMAP et SMTP chez un hébergeur mutualisé (OVHcloud MX Plan et
Email Pro rencontrés), jeux de caractères des messages, redirection web et jetons d'API d'OVHcloud pendant
une migration de domaine. Hors périmètre : délivrabilité et réputation d'envoi (SPF, DKIM, DMARC au-delà
de leur présence), messagerie Exchange ou Microsoft 365, serveurs de courrier auto-hébergés.

1. **Un message déclaré ISO-8859-1 se décode en windows-1252.**
   - La norme Encoding du WHATWG range les étiquettes « iso-8859-1 », « latin1 », « us-ascii » et
     « ascii » sous l'encodage windows-1252 : c'est ainsi qu'un navigateur, et tout logiciel qui suit la
     norme, lit un contenu ainsi étiqueté.
   - Constat d'un produit (C-025, Produit-12, 30/09/2026, fait constaté) : un corps déclaré ISO-8859-1 se
     lisait correctement en Windows-1252. Un décodeur qui applique le Latin-1 strict (le codec `latin-1`
     de Python) affiche autre chose que le client de messagerie du destinataire pour les mêmes octets.
   - Les en-têtes encodés selon la RFC 2047 et les noms de dossiers en UTF-7 modifié se décodent à part ;
     ils ne suivent pas le jeu de caractères du corps.

2. **Le dossier des envoyés n'a ni nom ni séparateur imposés.**
   - Constat d'un produit (C-025, non relu à la source) : chez OVHcloud, le séparateur de hiérarchie vaut
     « / » en Email Pro et « . » en MX Plan, et `INBOX` est parfois répété dans le chemin du dossier.
   - Conséquence : un chemin de dossier écrit en dur (`INBOX.Sent`, `Sent`, `Éléments envoyés`) casse
     d'une offre à l'autre ; le séparateur se lit dans la réponse à `LIST`, et le dossier se choisit par
     son attribut d'usage quand le serveur en publie un, sinon par une table par offre vérifiée sur une
     boîte de test de chaque offre.
   - Lecture sans changer l'état « lu » : sélection en lecture seule (`EXAMINE`) et `BODY.PEEK[]` (constat
     C-025, même produit).

3. **Envoi SMTP : le domaine de l'expéditeur doit exister dans le DNS public.**
   - Réglages publiés pour MX Plan : « Server (outgoing): smtp.mail.ovh.net or ssl0.ovh.net », port 465,
     SSL/TLS ; « Server (incoming): imap.mail.ovh.net or ssl0.ovh.net », port 993, SSL/TLS. La page ne cite
     pas le port 587 et ne publie pas de plafond d'envoi.
   - Constat d'un produit (C-025, non relu à la source) : l'envoi vers OVHcloud a été refusé en 450
     « Domain not found » tant que le domaine de l'expéditeur n'avait ni enregistrement MX ni enregistrement
     A. Un sous-domaine créé pour les notifications reçoit donc au moins l'un des deux avant le premier
     envoi, en plus de ses enregistrements SPF et DKIM.
   - Constat d'un produit (C-026, SP-3, 15/08/2026) : un test de formulaire au transport bouchonné ne
     prouve pas l'acheminement ; l'envoi se valide après déploiement, vers une adresse réelle.

4. **La redirection web d'OVHcloud ne sert pas le HTTPS.**
   - Page « Rediriger un nom de domaine » (18/11/2026) : la redirection créée depuis l'espace client « ne
     permet pas de rediriger une URL en `https://` vers un autre nom de domaine ou une autre URL » ; ses
     options « vont modifier la configuration de votre zone DNS ».
   - Constat d'un produit (C-024, Produit-02, site A, 25/08/2026) : la redirection posée par l'API n'écoute
     pas le port 443, HTTP seulement. Tout visiteur et tout lien en `https://` vers l'ancien site échoue ;
     la redirection d'un site déjà servi en HTTPS se fait par un hébergement qui porte un certificat.

5. **Jetons de l'API d'OVHcloud : les droits sont ceux qu'on déclare, et se vérifient par l'API.**
   - Guide des premiers pas (18/11/2026) : toute application est « declared in advance » sur la page de
     création de jeton (`https://api.eu.ovhcloud.com/createToken/?GET=/me` en exemple) ; les droits se
     déclarent par méthode HTTP, `*` ouvrant toutes les API pour une méthode ; une durée de validité se
     choisit ; `GET /me/api/application` liste les clés et `DELETE /me/api/application/{applicationId}` en
     révoque une.
   - Constats d'un produit (C-024, non relus à la source, la page lue n'en dit rien) : sur la page de
     création, seuls les droits ajoutés par le bouton « + » sont accordés ; le joker d'un chemin traverse les
     barres obliques ; un jeton borné à une zone ne couvre pas `nameServer` ; `GET /auth/currentCredential`
     est la seule vérification fiable des droits réellement accordés.
