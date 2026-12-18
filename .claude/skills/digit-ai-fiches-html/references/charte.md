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
| `--line-2`, `--blue-700`, `--blue-50`, `--blue-100` | `#d6def0`, `#1d4ed8`, `#eff6ff`, `#ffffff` | Filet marqué, texte bleu, fond bleu clair, bordure des zones |
| `--crm` (+ `-fill`, `-line`) | `#2563EB` | Destination CRM (schéma fonctionnel) |
| `--voile`, `--ombre-ia` | `rgba(15,23,42,.22)`, `rgba(37,99,235,.55)` | Étiquette sur le moteur IA et ombre du moteur (schéma fonctionnel) |

Les valeurs de `--amber`, `--teal`, `--muted` et `--faint` sont celles du socle, sans variante de fiche.
Pour du texte, `--faint` (2,5:1 sur `--bg`) ne convient pas : le texte secondaire se pose sur `--muted`.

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

Nommer chaque SVG à la copie : `aria-hidden="true"` quand le texte voisin dit déjà le flux (`.fl`, `.looplabel`),
`role="img"` et `aria-label="puis"` (ou « alimente », « est traité par ») pour une flèche de séquence (`.parr`, `.varrow`).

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

- Largeur libre : `.wrap{max-width:var(--w)}` avec `--w:clamp(75vw,1680px,92vw)` (règle L2 du socle), padding body `40px 24px 64px`. Jamais un `max-width` en px sur le conteneur.
- Sommaire : `<nav class="toc colle" aria-label="Sommaire">` avec une entrée et une annonce `.toc-d` par chapitre (L25), chaque chapitre dans une `<section id>` qui ouvre sur un `.ch-apprend` (L7).
- Responsive : `@media (max-width:760px)` — les `.parr` passent en colonne (la flèche pivote seule, jamais son bloc), les `.pipe` aussi ; les tableaux se replient en cartes sous 900 px (`repli-cartes`, un `data-label` par cellule).
- Print : `@media print` avec `break-inside:avoid` sur cartes/zones/tableaux — toute fiche doit être imprimable en PDF propre.
- Couleurs : jamais en dur dans un attribut `style` ni dans une règle ; les pastilles de légende sont des classes (`.sw-*`), le texte ambre ou teal se pose sur `--amber-solid` ou `--teal-solid` (les `--amber` et `--teal` du socle sont des fonds, des filets et des puces, trop clairs pour du texte).
- SVG : un SVG décoratif porte `aria-hidden="true"`, un SVG qui informe (flèche de séquence) porte `role="img"` et un `aria-label` (K13a).
- Aucune requête réseau au chargement (règle A1 du socle) : tout (CSS, JS) vit dans le fichier. Les polices de la charte (Montserrat, Inter) s'affichent si elles sont installées, Roboto et DM Sans restent en premier repli, puis la pile système : comme le boilerplate du socle, les gabarits ne portent ni `@font-face` ni lien vers un service de polices.
- Les deux gabarits sont à trous : `{{INDICE_VERSION}}` au titre (A4) et les `{{PLACEHOLDER}}` (L11) sont exemptés par nom de fichier au registre `EXEMPTIONS_DECLAREES` de `check_html.py` ; la fiche produite n'est pas exemptée et se juge en entier.
