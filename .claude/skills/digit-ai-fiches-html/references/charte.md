# Charte Digit-AI — fiches HTML

## Tokens et typographie : ceux du socle

Les fiches héritent du socle `digit-ai-page-html`. Les familles de polices (`--head`, `--sans`,
`--mono`), les couleurs de marque, d'encre et d'accent (`--blue`, `--bg`, `--surface`, `--ink`,
`--muted`, `--faint`, `--amber`, `--teal`, `--green`, `--red` et leurs `-fill` / `-line`), le thème
clair et les contrastes se lisent dans `digit-ai-page-html/references/charte-et-tokens.md`
(principes C1 à C8 et bloc `:root`). Rien de cela n'est recopié ici.

Rôle des tokens dans une fiche :

| Token | Usage |
|---|---|
| `--blue` | Accent principal, moteur IA, titres accentués |
| `--bg` / `--surface` | Fond de page, cartes et nœuds |
| `--ink` / `--muted` / `--faint` | Hiérarchie de texte |
| `--amber` | **Humain** : validation, arbitrage, risques |
| `--teal` | Boucle d'apprentissage, restitutions, mitigations |
| `--green` | Phase 2 (toujours en `dashed`), recommandations |

Tokens propres aux fiches, absents du socle (à déclarer dans le `:root` de la fiche) :

| Token | Valeur | Usage |
|---|---|---|
| `--ink-2` | `#334155` | Texte courant, un cran sous `--ink` |
| `--indigo` (+ `-fill`, `-line`) | `#5b53d6` | Famille fonctionnelle supplémentaire |

Interdits : Syne, autres palettes que celle du socle, thème sombre imposé.

## Catalogue des composants

| Classe | Rôle | Fiche |
|---|---|---|
| `header` + `.brand`/`.meta` | En-tête charté (logo, client, type de doc, version) | Les deux |
| `.sec-head` (`.n` numéro) | Tête de section numérotée | Les deux |
| `.node-source` → `.varrow` → `.ia-hub` → `.dests` | Flux vertical source → moteur → destinations | Schéma |
| `.card c-{couleur}` + `.pill`/`.dir` | Famille de fonctionnalités | Schéma |
| `.gband .gstat[.alt]` | Bandeau de chiffres-clés (1 plein bleu + 2 alt max) | Schéma |
| `.vcard` + `.tag2 tag-{q,c,k}` | Carte de gain avec tag de nature | Schéma |
| `.hypwrap .hyp input` | Hypothèses ROI éditables | Schéma |
| `.phase .ph[.build]` | Frise de montée en charge | Schéma |
| `table.roi` + `.roi-stats` | Tableau 3/6/12/24 mois + stats | Schéma |
| `.principle .pchip` ×3 | Piliers du principe directeur | Architecture |
| `.zone z-ws / z-gcp / z-ext` | Zones haute (existant) / cœur (bleu) / basse (externe, dashed) | Architecture |
| `.pipe .pnode[.ai/.human/.learn]` + `.parr[.bi/.loopa]` | Pipelines internes avec flèches | Architecture |
| `.loopwrap` + `.looplabel` | Boucle d'apprentissage (optionnelle) | Architecture |
| `.infra .ichip` | Bande de composants transverses | Architecture |
| `.flowband .fl[.down/.up]` | Flux étiquetés entre zones | Architecture |
| `.acard` + `.reco` + `.out` | Arbitrage (recommandé vert / écartés) | Architecture |
| `.objection` | Encadré quotable (objection ou question d'ouverture RDV) | Architecture |
| `table.dec` | Tableau des décisions | Architecture |
| `.risk .rn` | Risque numéroté ambre, mitigation en teal (`<em>`) | Architecture |
| `.pitch` | Argumentaire dirigeant, 3 paragraphes | Architecture |
| `.disclaimer` | Note de méthode / sans engagement | Les deux |

## SVG réutilisables (stroke `currentColor`)

Flèche bas (varrow/flowband) :
```html
<svg width="11" height="13" viewBox="0 0 11 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 1v10"/><path d="m1.5 7.5 4 4 4-4"/></svg>
```
Flèche haut (`.fl.up`) : `<path d="M5.5 12V2"/><path d="m1.5 5.5 4-4 4 4"/>` (mêmes attributs).

Flèche droite (`.parr`) :
```html
<svg width="22" height="14" viewBox="0 0 22 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1 7h17"/><path d="m14 2.5 5 4.5-5 4.5"/></svg>
```
Bidirectionnelle (`.parr.bi`, width 24) : ajouter `<path d="m7 11.5-5-4.5 5-4.5"/>` et `M4 7h16`.

Boucle (`.looplabel`) : `<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>` (viewBox 24, stroke-width 2.2).

Enveloppe / document (icône `.node-source .ic`) : rect+chevron mail ou feuille+lignes — voir fiches canoniques.

## Règles de mise en page

- Une seule échelle de page : `.wrap{max-width:1120px}`, padding body `40px 24px 64px`.
- Responsive : `@media (max-width:760px)` — les `.parr` pivotent à 90°, les `.pipe` passent en colonne.
- Print : `@media print` avec `break-inside:avoid` sur cartes/zones/tableaux — toute fiche doit être imprimable en PDF propre.
- Aucune requête réseau au chargement (règle A1 du socle) : tout (CSS, JS) vit dans le fichier, les polices
  retombent sur la pile système. Écart connu : les gabarits embarquent encore un lien Google Fonts (Roboto, DM Sans), à retirer à la prochaine révision des gabarits.
