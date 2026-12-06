# Corpus propre — SEO et hygiène de migration web (checklist)

Constitué le 23/07/2026 pour la fiche `expert-seo-web` (inventaire P2 §5 E8). Ancré dans les chantiers Produit-09 Montbrelle (canonical/og en dur détectés au fetch du 21/07), digit-ai.fr (400 URLs / 10 indexées), landing APDLB. Complémentaire de l'oracle `parite-migration` : **l'oracle mesure, la fiche explique et priorise.**

1. **Canonical et og:url : le piège des URL en dur** — un canonical absolu recopié de la prod sur l'environnement migré dit aux moteurs « la vraie page est ailleurs » ; générer les canonicals depuis l'hôte courant ou en relatif au build, et vérifier après CHAQUE build (cas Vendôme : en dur des deux côtés).
2. **Indexabilité de l'environnement de recette** — un env de recette indexable crée du duplicate content contre sa propre prod : noindex ou authentification sur la recette, MAIS vérifier que le noindex ne part pas en prod à la bascule (les deux sens du même défaut).
3. **Plan de redirections** — toute URL qui change = 301 unitaire (jamais tout-vers-accueil) ; conserver la carte ancienne URL → nouvelle, y compris querystrings significatifs ; les 404 post-bascule se lisent dans la Search Console dès J+1.
4. **Sitemap et robots.txt** — régénérer le sitemap avec les URLs finales, le déclarer en Search Console ; vérifier que robots.txt ne bloque pas les assets critiques (CSS/JS) ni des sections entières héritées de la recette.
5. **Search Console : le diagnostic factuel** — couverture (indexées vs explorées non indexées : cas digit-ai.fr 400/10 = problème structurel, pas éditorial), performances par requête avant/après bascule, inspection d'URL pour vérifier le rendu réel de Google.
6. **Hygiène du contenu dupliqué interne** — variantes www/non-www, http/https, trailing slash : un seul hôte canonique, redirections systématiques des autres ; les hreflang/pagination si le site en a.
7. **Mesure post-bascule** — figer un point de référence avant bascule (positions, pages indexées, trafic organique) et une fenêtre de surveillance (2-4 semaines) ; sans baseline, impossible d'attribuer une chute à la migration.

## Relecture du 05/12/2026 — sources citées par adresse et constats des produits (TF-2749, lot L-12 du plan du 21/11/2026)

Le corpus du 23/07/2026 ne citait aucune adresse. Les points 1, 2 et 3 sont relus le 05/12/2026 sur trois
pages de Google Search Central, qui n'affichent aucune date de mise à jour ; les points 4 à 7 n'ont pas
été relus. Dix constats de quatre produits (C-104 à C-113) passent au corpus ; ceux qui ne viennent que
d'un produit le disent. Les phrases entre guillemets sont des citations, en anglais comme elles sont
publiées.

Sources lues le 05/12/2026 entre 16:40 et 16:42 :
- https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls ;
- https://developers.google.com/search/docs/crawling-indexing/block-indexing ;
- https://developers.google.com/search/apis/indexing-api/v3/quickstart.

1. **Complément au point 1 — le canonical se vérifie sur l'instance servie.** Google demande « absolute
   paths rather than relative paths » dans `rel="canonical"`, et y voit « A strong signal », comme une
   redirection. Constat d'un produit (C-105, SP-1, fait constaté) : une page a passé tous ses tests
   unitaires en portant `localhost` dans le canonical, `og:url`, le sitemap et le JSON-LD ; seul un audit
   de l'instance servie l'a vu. Constat d'un produit (C-110, Produit-02, fait constaté) : des canoniques
   pointaient vers des adresses redirigées en 301, et aucun contrôle ne vérifiait qu'une URL déclarée
   (canonique, sitemap, lien interne) répond 200.
2. **Complément au point 2 — un `noindex` ne se voit que si la page est explorable.** « the page or
   resource must not be blocked by a robots.txt file » ; pour une ressource non HTML, l'en-tête suffit :
   « A response header can be used for non-HTML resources ». Constat d'un produit (C-109, Produit-61,
   fait constaté) : une page 404 au gabarit HTML servie aux ressources non HTML, sans `noindex`, est un
   défaut d'indexation ; la parade est un 404 nu selon l'extension ou l'en-tête `Accept`, avec
   `X-Robots-Tag: noindex`.
3. **Révision — l'API Indexing ne sert pas une page de service.** « The Indexing API can only be used to
   crawl pages with either JobPosting or BroadcastEvent embedded in a VideoObject ». L'affirmation d'un
   produit (C-113, SP-2) est confirmée : notifier des pages ordinaires n'a aucune garantie de
   réindexation.
4. **Point 5 — la Search Console se lit par API.** Constat d'un produit (C-112, Produit-02, fait constaté,
   non relu à la source) : un compte propriétaire complet du domaine a lu `sites.list` et
   `searchAnalytics.query` en 200, sans export manuel. Affirmation d'un produit (C-111, non relue) : la
   Search Console ne compte que les résultats naturels, et les annonces payantes n'influencent pas le
   classement naturel ; relier la Search Console à Google Ads est un préalable à la vue « naturel et
   payant » (C-110).
5. **Pages traduites — comparer chaque page à sa source.** Constats d'un produit (C-107, C-108, SP-2,
   faits constatés) : un contrôle de langue limité au texte visible ne voit ni titre, ni description, ni
   `og:*`, ni mots-clés du JSON-LD ; une analyse qui compare les pages entre elles ne voit pas un défaut
   commun à toutes (pied de page non traduit), seule la comparaison de chaque page à sa source, champ par
   champ, le montre.
6. **Point 7 — ce qui ne se mesure qu'après la mise en ligne.** Affirmation d'un produit (C-106, SP-3, non
   relue) : l'INP de terrain (CrUX) et l'EcoIndex ne se mesurent qu'avec du trafic réel ; une mesure de
   laboratoire ne les remplace pas.
7. **`llms.txt`.** Affirmation d'un produit (C-104, SP-3, non relue) : `llms.txt` sert de carte du site aux
   agents d'IA et doit rester cohérent avec le sitemap ; un lien mort y est un défaut. Aucune source
   officielle n'a été lue sur ce fichier le 05/12/2026.

### Historique

- Aucun énoncé du 23/07/2026 n'est remplacé ; la révision 3 ci-dessus porte sur une affirmation de
  produit, pas sur le corpus.

## Relecture du 06/12/2026 — points 3 à 6 (TF-2749, reprise au lot h4)

Les points 3 à 6, laissés non relus le 05/12/2026, sont relus le 06/12/2026 sur quatre pages de Google
Search Central et une page d'aide de la Search Console. Aucun énoncé du 23/07/2026 n'est remplacé ; le
point 7 est une méthode de mesure, sans page à relire.

Sources lues le 06/12/2026 entre 18:15 et 18:36 (aucune date de mise à jour affichée) :
- https://support.google.com/webmasters/answer/7440203 (« Page indexing report ») ;
- https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes ;
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap ;
- https://developers.google.com/search/docs/crawling-indexing/robots/intro ;
- https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls.

1. **Point 3 confirmé et daté — redirections.** « We recommend server side permanent redirects from the old
   URLs to the new URLs as you indicated in your mapping » (301 ou 308) ; « Don't redirect many old URLs to
   one irrelevant single URL destination, such as the home page of the new site », traité comme une soft
   404 ; « Keep the redirects for as long as possible, generally at least 1 year ». La carte des URL sert
   aussi à mettre à jour les liens internes et à construire le nouveau sitemap.
2. **Complément au point 4 — sitemap et robots.txt.** « All supported formats limit a single sitemap to
   50MB (uncompressed) or 50,000 URLs » ; URL absolues ; `lastmod` est utilisé s'il est exact de façon
   vérifiable, `priority` et `changefreq` sont ignorés ; déclaration par la Search Console, son API ou une
   ligne `Sitemap:` du robots.txt. robots.txt « is not a mechanism for keeping a web page out of Google » :
   une recette se ferme par `noindex` ou par mot de passe (point 2), jamais par robots.txt seul. Bloquer des
   CSS ou des JS nécessaires au rendu nuit à l'analyse de la page.
3. **Point 6 confirmé — signaux de canonique.** Redirections et `rel="canonical"` sont des signaux forts,
   l'inscription au sitemap un signal faible, et ils se cumulent ; « Google prefers HTTPS pages over
   equivalent HTTP pages as canonical ». Entre www et sans www, la page ne tranche pas : en choisir un et
   rediriger l'autre. Sans indication, Google choisit lui-même la version canonique.
4. **Complément au point 5 — ce que le rapport d'indexation montre, et ce qu'il tait.** Le rapport « shows
   how many URLs on your site have been crawled and indexed by Google » et range les pages non indexées
   par motif. « Crawled - currently not indexed » « is a common message for many sites » : un grand nombre
   de pages explorées et non indexées appelle une analyse, il ne prouve pas seul un défaut structurel. Les
   listes d'exemples sont « limited to 1,000 items », sans garantie de montrer toutes les URL d'un statut ;
   le test en direct de l'inspection d'URL ne couvre pas tout, et « duplicate or canonical conditions are
   not tested in the live test » : un défaut de canonique se lit dans le rapport, pas dans le test en direct.

Frontière du corpus : la parité mécanique route par route → oracle `parite-migration` ; le rendu et la charte → `digit-ai-page-html` ; le contenu éditorial → hors périmètre.
