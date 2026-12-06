# Fiche expert — `seo-web`

Version 1.0.0 — 24/07/2026 — Statut registre : **ok** — admise le 24/07/2026 (verdict MATERIEL, oracle-judge en session S′ ; dossier A/B : `fixtures/fixture-seo-web.md`).

**Corpus relu et complété le 05/12/2026 (TF-2749, L-12)** : points 1 à 3 relus sur trois pages de Google Search Central citées par
adresse (canonical en adresse absolue et signal fort, `noindex` explorable et `X-Robots-Tag` pour le non-HTML, API Indexing réservée
aux offres d'emploi et aux diffusions en direct, affirmation C-113 confirmée), et dix constats de quatre produits (C-104 à C-113) passés
au corpus avec leur nature. Points 4 à 7 non relus. Mise à jour du corpus source uniquement — rubrique, frontière et verdict
d'admission du 24/07/2026 non rejugés. La part forge-seo-geo (référentiels datés) n'est pas touchée ici.

**Corpus relu le 06/12/2026 (TF-2749, reprise au lot h4)** : les points 3 à 6 relus sur quatre pages de Google Search
Central et le rapport d'indexation de la Search Console : redirections permanentes gardées au moins un an et jamais vers l'accueil,
sitemap de 50 000 URL ou 50 Mo, `priority` et `changefreq` ignorés, robots.txt qui ne retire pas une page de l'index, HTTPS préféré
comme canonique, listes d'exemples bornées à 1 000 URL, canonique non testé par l'inspection en direct. Aucun énoncé remplacé. Point 7
(méthode) non relu. Mise à jour du corpus source uniquement — rubrique, frontière et verdict d'admission du 24/07/2026 non rejugés.

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : 3 chantiers (Produit-09 Montbrelle canonical/og en dur + indexabilité env Azure, digit-ai.fr 400 URLs / 10 indexées, landing APDLB)
2. Corpus disponible : checklist propre constituée (canonicals, indexabilité recette, redirections, sitemap/robots, GSC, duplicate, mesure post-bascule)
3. Non-recouvrement : l'oracle parite-migration mesure la parité mécanique — la fiche explique et priorise, et page-html porte le rendu jamais le référencement

## 1. domaine
`seo-web` — indexabilité et référencement : canonicals et og, indexabilité des environnements, plans de redirections, sitemap/robots, diagnostic Search Console, duplicate content, hygiène et mesure des migrations SEO.

## 2. declencheurs
- `content_patterns` : `\bSEO\b|référencement|indexation|canonical|sitemap|robots.txt|Search Console|migration de site|redirection 301|duplicate content|noindex`
- Types de demandes : recette SEO d'une migration, diagnostic d'indexation, hygiène canonical/sitemap/robots d'un site
- Ne pas router : parité mécanique route par route (→ oracle parite-migration), rendu et charte des pages (→ digit-ai-page-html), contenu éditorial (hors périmètre).

## 3. corpus
Chemins résolus (test d'existence exécuté le 23/07/2026 par scaffold-expert) :
- `.claude/skills/experts-forge/references/corpus-seo-web.md`
- La checklist propre EST le corpus ci-dessus (7 points, `corpus-seo-web.md`) — constituée pour ce domaine le 23/07/2026.

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-seo-web» ; 1 à 3 annotations
actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Canonicals et og — génération depuis l'hôte courant, vérification après chaque build. (corpus §1)
2. Indexabilité par environnement — noindex de la recette, et sa non-propagation en prod. (corpus §2)
3. Continuité des URLs — plan de 301 unitaire, sitemap et robots régénérés. (corpus §3-§4)
4. Diagnostic factuel — lecture Search Console (couverture, requêtes, inspection d'URL). (corpus §5-§6)
5. Mesure — baseline avant bascule, fenêtre de surveillance, attribution des écarts. (corpus §7)

## 5. frontiere
N'exécute pas, ne juge pas, ne réécrit pas, ne chiffre rien. L'oracle `parite-migration` mesure — la fiche explique et priorise (complémentarité déclarée de l'inventaire P2 E8) ; le rendu → `digit-ai-page-html`.

## 6. fixture_valeur
- Demande témoin : recette avant bascule d'une migration de site vitrine vers Azure (détail : `fixtures/fixture-seo-web.md`).
- Baseline : section A de `fixtures/fixture-seo-web.md` — baseline reconstituée figée le 23/07/2026 AVANT rédaction de la présente fiche (recette Vendôme du 21/07 inaccessible depuis le repo, écart documenté du brief §4).
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge` armé de `rubrique-juge-experts.md`.
