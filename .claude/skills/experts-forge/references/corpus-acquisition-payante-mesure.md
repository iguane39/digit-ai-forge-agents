---
sources:
  - https://developers.google.com/google-ads/api/docs/api-policy (lue le 2026-12-06 entre 17:56 et 18:03, aucune date de mise à jour affichée)
  - https://developers.google.com/ads/blog/posts/2026/09/new-onboarding-experience-for-google-ads-api (billet publié le 10/09/2026, lu le 2026-12-06)
  - https://developers.google.com/google-ads/api/docs/sunset-dates (lue le 2026-12-06, aucune date de mise à jour affichée ; v26 marquée « Latest »)
  - https://support.google.com/google-ads/answer/1704443 (« About overdelivery and your average daily budget », lue le 2026-12-06)
  - https://support.google.com/adspolicy/answer/9703665 (« Advertiser verification », lue le 2026-12-06)
  - https://support.google.com/analytics/answer/9756891 (« Default channel group », lue le 2026-12-06, aucune date affichée)
  - https://support.google.com/analytics/answer/9191807 (« About Analytics sessions », lue le 2026-12-06)
  - https://support.google.com/analytics/answer/13544947 (« [GA4] Data redaction », lue le 2026-12-06)
  - https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema (lue le 2026-12-06)
  - https://developers.google.com/my-business/content/prereqs (lue le 2026-12-06, aucune date affichée)
  - https://developers.google.com/my-business/content/implement-oauth (lue le 2026-12-06)
  - https://developers.facebook.com/docs/graph-api/changelog/versions (lue le 2026-12-06, version française servie)
  - https://developers.facebook.com/docs/development/build-and-test/app-modes (lue le 2026-12-06, aucune date affichée)
  - https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived (lue le 2026-12-06, en-tête « Latest Graph API Version: v27.0 »)
  - https://developers.facebook.com/docs/facebook-login/auth-vs-data (lue le 2026-12-06, aucune date affichée)
  - Plan de mise à jour des compétences du 21/11/2026 du pilot (output/04-plans, dossier 20261121l), annexe A, constats C-023, C-039 à C-043 et C-046 de Produit-02 (sites A et B), lus le 2026-12-06 ; ce sont des constats d'un produit, pas des pages des éditeurs
---

# Corpus acquisition-payante-mesure — checklist propre (06/12/2026)

Constitué le 06/12/2026, APRÈS la baseline de la fixture `fixtures/fixture-acquisition-payante-mesure.md`
(figée à 17:55:37 par une session neuve sans outil, avant toute recherche et toute rédaction du présent
fichier). Chaque fait vient d'une page de Google ou de Meta lue ce jour-là, entre 17:56 et 18:03 ; les
phrases entre guillemets sont des citations de ces pages. La plupart n'affichent aucune date de mise à
jour : la date de lecture fait foi. Un fait qui ne vient que d'un produit est marqué « constat d'un
produit, non relu à la source ». Périmètre : accès et versions des API de Google Ads, de Google
Analytics 4, de Business Profile et de Meta, diffusion et dépense d'une campagne, mesure des conversions
et des canaux. Hors périmètre : stratégie d'enchères et de mots-clés, création des annonces, référencement
naturel (→ `seo-web`), consentement et base légale (→ `conformite-rgpd-ia`).

1. **Google Ads : le jeton développeur n'existe plus, l'accès suit le projet Google Cloud.**
   - Page de politique de l'API : « Developer tokens were sunset on September 9, 2026. »
   - Billet du 10/09/2026 : le jeton se gère désormais « directly in the Google Cloud Console without
     requiring a Google Ads manager account » ; « Your API Access levels are now determined by the Google
     Cloud project you used to generate your OAuth credentials. » Le jeton peut encore partir dans l'en-tête,
     mais c'est « optional and ignored by the API servers ». L'inscription et la gestion des accès de l'API
     Center sont retirées.
   - Niveaux (page de politique) : Test, accordé dès l'activation de l'API, « 15,000 operations per day on
     test accounts » et aucun compte réel ; Explorer, « up to 2,880 operations per day on production
     accounts », revue automatique dans la plupart des cas ; Basic, revue automatique « within minutes
     after brand verification and submission » ; Standard, revue manuelle.
   - Une demande neuve de Basic ou de Standard exige la vérification de marque du projet Cloud (billet du
     10/09/2026). Les demandes Basic en attente ont été closes et se redéposent depuis la page Overview.
   - Erreur d'un projet en Test sur un compte réel : `CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION` en v25,
     `ACTION_NOT_PERMITTED` dans les versions plus anciennes ; le remède est de demander l'accès Explorer
     depuis la page Overview de l'API dans le projet.
   - Constats d'un produit (C-039, C-040, sites A et B, août à octobre 2026) : un projet en accès test ne
     lit que des comptes de test (confirmé par la page) ; API non activée dans le projet, 403
     `SERVICE_DISABLED` (non relu à la source).

2. **Google Ads : la version en service est la v26, et la v22 n'existe plus.**
   - Table des dates de retrait : v26 « Latest », sortie le 14/10/2026, retrait en novembre 2027 ; v26.1
     le 28/10/2026 ; v26.2 le 11/11/2026 ; v26.3 prévue en décembre 2026 et facultative (période des fêtes).
   - Retraits : v23 en février 2027, v24 en mai 2027, v25 en août 2027. La v22 et les versions antérieures
     ne figurent plus dans la table.
   - Constats d'un produit : la v22 répondait 400 `UNSUPPORTED_VERSION` le 17/10/2026 et la v23 répondait
     (C-040) ; les v17 à v21 répondaient 404 en HTML (C-039). Une bibliothèque cliente figée sur une
     version retirée échoue donc sans message lisible : la version se fixe dans la configuration et se
     relit contre la table avant chaque saison.

3. **Google Ads : une campagne acceptée peut ne rien diffuser, et dépenser deux fois son budget un jour.**
   - Vérification de l'annonceur : Google prévient « via an in-account notification or an email » avec une
     échéance ; « In some cases, Google Ads will pause your account until you complete advertiser
     verification » ; « It can take up to 5 business days for the verification status to update in your
     account. »
   - Constat d'un produit (C-039, site A, 01/10/2026) : un compte `ENABLED`, une campagne `SERVING` et des
     annonces `ELIGIBLE` n'ont rien diffusé pendant 24 h faute de validation d'identité. Les statuts lus
     par l'API ne prouvent donc pas la diffusion ; seules les impressions la prouvent.
   - Budget : « On a given day, your campaign might spend up to twice your average daily budget » ; « At
     the end of the month, you will have spent no more than 30.4 times your average daily budget. » Un
     budget de 15 euros par jour peut dépenser 30 euros un jour donné et 456 euros sur le mois.
   - Constat d'un produit (C-039) : `validate_only` accepte une opération sans rien écrire ; il prouve la
     forme de la requête, jamais la diffusion.

4. **GA4 : sessions estimées, canaux par règles exactes, conversions importées.**
   - « Session and User metrics are calculated through an estimation » par « HyperLogLog++ (HLL++) » (page
     « About Analytics sessions »). Le total des sessions n'est donc pas la somme des lignes d'un rapport.
     Constat d'un produit (C-042, site B) : 7 606 sessions au total contre 7 704 en somme par canal.
     Constat d'un produit (C-041, site A) : une somme faite sur un rapport à la minute ne remplace jamais le
     total au grain de l'indicateur.
   - Règle du canal « Organic Search » : « Source matches a list of search sites listed under
     "SOURCE_CATEGORY_SEARCH" OR Medium exactly matches organic ». Un lien de publication Meta étiqueté
     `utm_medium=organic` tombe donc en recherche naturelle, quelle que soit sa source. « Paid Search » exige
     une source de moteur ET un support qui répond à `^(.*cp.*|ppc|retargeting|paid.*)$`.
   - « Paid Social » (trafic étiqueté à la main) exige une source de la liste des sites sociaux ET un support
     qui répond à la même expression ; « Organic Social » prend une source de cette liste OU un support parmi
     `social`, `social-network`, `social-media`, `sm`, `social network`, `social media`. La liste des sites
     est dans la feuille téléchargeable de la page. Une publicité Meta étiquetée `utm_medium=social` compte
     donc en social naturel, et son coût n'a plus de conversions en face dans un tableau par canal.
   - L'API Data expose la dimension `hostName` (« Includes the subdomain and domain names of a URL ») et la
     dimension `sessionDefaultChannelGroup`. Constat d'un produit (C-042) : des pages vues de `localhost` et
     d'hôtes de prévisualisation arrivent dans la propriété ; le tableau les écarte par `hostName`.
   - Constat d'un produit (C-040, site B, 17/10/2026) : des événements GA4 importés dans Google Ads comme
     conversions principales ont gonflé le compte des conversions (non relu à la source).

5. **GA4 : une adresse qui porte des données personnelles, et ce que le masquage ne couvre pas.**
   - Le masquage est un réglage du flux web (« You configure data redaction as one of the settings for a
     web data stream ») ; « When you create a new property, email data redaction is on by default » ; les
     paramètres d'URL ne sont masqués que si leurs clés sont saisies une à une (`firstname`,
     `email_address`), leur valeur devenant « (redacted) ».
   - Limites écrites : « Data redaction does not evaluate HTTP-header values », donc pas l'en-tête referer ;
     « Data redaction won't prevent the collection of PII via Measurement Protocol or Data Import » ; la
     détection des courriels est « on a best-effort basis ».
   - Constat d'un produit (C-023, site B, 02/11/2026) : nom, courriel, téléphone et adresse portés par
     l'URL de retour de réservation ont été transmis à un outil de mesure et à un pixel publicitaire. Le
     masquage de GA4 ne protège pas le pixel de Meta, qui lit la même adresse : le remède est de retirer
     ces paramètres de l'adresse, le masquage ne sert que de filet.

6. **Business Profile : un accès à demander, et une fiche de 60 jours au moins.**
   - Accès par le formulaire de contact de l'API, choix « Application for Basic API Access ». « If your
     quota is 0 QPM (Queries Per Minute), your project has not yet been approved » ; 300 QPM signifie que le
     projet est approuvé.
   - Prérequis : « Manage a Google Business Profile that is verified and active for 60+ days » ; « Have a
     website representing the business listed on the GBP ».
   - Portée OAuth : `https://www.googleapis.com/auth/business.manage` (l'ancienne
     `plus.business.manage` est gardée pour compatibilité).
   - Constat d'un produit (C-043, site B, 17/10/2026) : des identifiants ADC sans cette portée reçoivent 403
     « insufficient authentication scopes ».

7. **Meta : versions à relire, mode développement, accès aux données.**
   - Table des versions lue le 06/12/2026 : Graph API v26.0 sortie le 29/07/2026, expiration « À définir » ;
     v25.0 du 18/02/2026, expiration le 29/07/2028. Table de la Marketing API : v25.0 du 18/02/2026, la plus
     récente listée ; v24.0 expirée le 06/10/2026. **Contradiction** : la page des jetons longue durée affiche
     « Latest Graph API Version: v27.0 », absente de la table. La version se fixe dans l'appel et se relit
     contre la table, à vérifier avant toute saison.
   - Mode développement : « Apps in Development mode can only request permissions from role users ». En mode
     en ligne, seules les fonctions approuvées par l'App Review sont actives.
   - Jetons : un jeton utilisateur longue durée « generally lasts about 60 days » ; « Long-lived Page access
     token do not have an expiration date and only expire or are invalidated under certain conditions ».
   - Accès aux données : « The expiration period for data access is 90 days, based on when the user was
     last active » ; les permissions de Page `pages_manage_posts`, `pages_read_engagement` et
     `pages_show_list` sont listées parmi celles qui n'expirent pas ; mais « if your app does not use a
     permission for 90 days, that permission may expire ».
   - Constats d'un produit (C-046, site B, 19/10/2026, non relus à la source) : en mode développement, 403
     sur les conversations de la Page (#200) et sur Instagram (#230), aucune publicité créée par l'API ; un
     jeton de Page dérivé qui n'expire pas mais dont l'accès aux données expire à 90 jours. La page des
     accès dit que les permissions de Page n'expirent pas : contradiction à mesurer sur la Page réelle.
     Publier une publicité sans activer la campagne et l'ensemble laisse tout en pause.
