# Bonnes pratiques HTML par axe — socle Digit-AI

Chaque pratique porte un tier : 🔴 **Obligatoire** (sans ça, livrable cassé ou hors charte) ·
🟡 **Recommandé** (gain fort) · ⚪ **Optionnel** (selon contexte).
Cibles : **Viewer** (navigateur) et **PDF** (WeasyPrint) ; les divergences sont notées.

## 1 — Structure & `<head>`

- 🔴 Ouvrir par `<!DOCTYPE html>` puis `<html lang="fr">` (lecteurs d'écran, césure, indexation). Une page rédigée dans une autre langue déclare la sienne (`lang="es"`, `lang="pt-BR"`), jamais `fr` pour passer le contrôle : la lecture d'écran prononcerait le texte dans la mauvaise langue (WCAG 3.1.1). Étiquette BCP 47 bien formée, guillemets doubles ou apostrophes (TF-1884).
- 🔴 `<meta charset="UTF-8">` **puis** `<meta name="viewport">` **en tout premier** dans le `<head>` (le charset doit tomber dans les 1024 premiers octets).
- 🔴 `<title>` descriptif et porteur de marque : `Digit-AI — {Objet} · {Client}`.
- 🟡 `<meta name="description">` : résumé clair du livrable.
- 🟡 `<head>` = couche de coordination : supprimer le legacy mort (`meta keywords`, `X-UA-Compatible`).
- ⚪ `<meta name="theme-color">` + `<meta name="color-scheme" content="light">`.
- ⚪ Favicon SVG inline (peut porter le logo).
- ⚪ `og:*` si la page est partagée (LinkedIn, mail HTML).
- ⚪ `<link rel="canonical">` uniquement si la page est servie sur une URL — inutile pour un livrable en pièce jointe.

## 2 — Sémantique

- 🔴 Structurer avec `<header> <main> <section> <footer>` (et `<nav>`/`<article>` si pertinent), pas un empilement de `<div>`.
- 🔴 **Un seul `<h1>`**, puis `<h2>…<h6>` **sans saut de niveau**. Une maquette à plusieurs écrans dans un seul fichier masque les écrans inactifs par l'attribut `hidden` : le `<h1>` d'un écran masqué ne compte pas (`check_html.py` A3, TF-2791).
- 🔴 Ne jamais simuler un titre avec du gras : si ça ressemble à un titre, c'est un `<hN>`.
- 🟡 Vraies listes (`<ul>`/`<ol>`/`<dl>`) ; `<table>` réservé aux **données** (avec `<th>`, `<caption>`).
- 🟡 Bouton = `<button>`, lien = `<a>` ; pas de `<div>` cliquable.
- 🟡 Texte de lien explicite (« Télécharger le rapport (PDF) », pas « cliquez ici »).
- 🟡 Un dépliant ou un accordéon se fait avec `<details>` et `<summary>`, sans script ; `<summary>` est le **premier** enfant de `<details>`. Un accordéon dont un seul volet reste ouvert donne le même attribut `name` à ses `<details>` et s'enveloppe dans une `<section>` nommée (`aria-labelledby` ou `aria-label`). *Adapté de Modern Web Guidance, K10 (`ATTRIBUTION.md`).*

## 3 — Typographie & charte visuelle

- 🔴 Appliquer la charte (voir `charte-et-tokens.md` : Montserrat / Inter / jamais Syne / light).
- 🔴 Centraliser **toutes** couleurs, polices, rayons en `:root` ; aucun hex ni famille en dur.
- 🔴 **Pile de repli système** derrière chaque web font (`system-ui, -apple-system, "Segoe UI", sans-serif`).
- 🔴 **Aucune requête de police au chargement** (A1, autonomie réseau) : ni `<link>` vers Google Fonts, ni `preconnect`, ni `@font-face` distant. La page nomme Montserrat, Inter (et JetBrains Mono si code) par les jetons `--head`, `--sans`, `--mono`, avec la pile de repli système ; l'export PDF pose les polices de la charte depuis un cache local, sans toucher à la page (`scripts/exporter_pdf.py`, TF-2352).
- ⚪ `line-height` corps ~1.5, lignes ≤ ~80 caractères.

### Structurer un raisonnement long — les puces sont une affordance de lecture 🔴

**Retour humain du 21/08/2026** : « pour les textes longs, favorise les puces et sous-puces pour
organiser les idées, sujets ou actions / décisions à afficher ou traiter ; cela facilite la
lecture et la compréhension ». Le constat instruit derrière : aucune des règles de lisibilité
L1-L17 ne porte sur la mise en forme d'un raisonnement. Elles couvrent la troncature, les
légendes, le barème, le sommaire, les chapeaux, la plomberie — **pas la structure du propos**.

**Le repère.** Un paragraphe qui ÉNUMÈRE est une liste écrite en prose. Les marqueurs qui le
trahissent, et qui sont le signal de conversion :

- des repères ordonnés dans le texte — « (a) … (b) … (c) », « premièrement … ensuite … enfin » ;
- une annonce chiffrée — « trois conséquences », « deux risques », « quatre conditions » ;
- une série de propositions séparées par des points-virgules sur plus de trois lignes ;
- une suite de couples *cause → effet* ou *option → conséquence*.

**La conversion.** Une liste par niveau de raisonnement, jamais plus de deux niveaux :
l'énumération d'idées en premier niveau, ce qui les qualifie (preuve, conséquence, borne) en
second. Une puce porte **une** idée ; si elle porte une phrase et sa justification, la
justification devient une sous-puce ou reste en prose sous la liste.

**Ce que ça ne remplace pas.** Un raisonnement qui ENCHAÎNE — où chaque proposition dépend de la
précédente — se lit mieux en prose : le découper en puces casse le lien logique et laisse le
lecteur reconstruire l'ordre. La liste sert l'énumération, pas la démonstration.

**Mesuré** sur la reprise d'un livrable réel le 21/08 : les blocs « Risque » et « Impacts du
changement » convertis donnent 71 listes de lecture et 243 puces, **les deux oracles restant
PASS** — la conversion ne coûte rien aux contrôles existants et change la lisibilité du
document. Une règle L en AVERTISSEMENT (un paragraphe au-delà de N lignes portant des marqueurs
d'énumération) reste à instruire : elle ne serait jamais un échec, un auteur ayant toujours
raison contre une heuristique de mise en forme.

## 4 — Accessibilité (WCAG 2.2 AA)

- 🔴 Contraste texte ≥ **4.5:1** (≥ 3:1 si large ≥ 24px ou 19px bold).
- 🟡 Un décor (rail, bande, dégradé) se peint sur un élément **frère** du texte, jamais en `::before` / `::after` sur son ancêtre : sinon le contraste de tout ce texte devient non mesurable (`composants.md`, Note d'usage ; famille `decor_sur_ancetre` de `render_page.py`, TF-1417).
- 🔴 `alt` descriptif sur image porteuse de sens ; `alt=""` si décorative.
- 🔴 La **couleur n'est jamais le seul vecteur** d'information (libellé/icône en plus).
- 🟡 États de focus visibles et contrastés (≥ 3:1) sur tout interactif.
- 🟡 Repères ARIA (`role`/`aria-label`) sur régions et composants riches (tooltips, schémas), en complément de la sémantique.
- 🟡 Valider le HTML (balises fermées, attributs valides) : base de l'a11y et de l'export.
- ⚪ `lang` sur tout segment dans une autre langue.
- 🟡 **Recouvrements : le natif d'abord** (amendement de B8, K9). Une fenêtre modale est un `<dialog>` ouvert par `showModal()`, jamais par `show()` ni par l'attribut `open` : le navigateur piège déjà le focus, grise le fond, rend le fond inerte et ferme à Échap. On n'y ajoute donc ni `role="dialog"`, ni `aria-modal`, ni piège de focus écrit à la main, ni bascule d'`inert`. Un élément non modal (menu, info-bulle, panneau flottant) prend l'attribut `popover` ; une fenêtre non modale se fait par `<dialog popover>` ou `show()`. Quand `<dialog>` ne convient pas (recouvrement sur mesure), `inert` sur le contenu de fond, dont le recouvrement n'est pas un descendant. Fermer au clic hors de la fenêtre : `closedby="any"` (⚪ à vérifier contre le navigateur visé, la prise en charge n'a pas été mesurée ici).
- 🟡 Tout recouvrement porte un **bouton de fermeture visible**, un `<button>` natif au nom accessible : un lecteur à commande vocale ne trouve pas une fermeture qui n'existe qu'au clavier ou au clic de fond. Il porte aussi un nom : `aria-labelledby` vers son titre, ou `aria-label` sans titre visible. *Adapté de Modern Web Guidance, K9 (`ATTRIBUTION.md`).*
- 🟡 **Lien d'évitement** (K16) : une page qui répète un bloc avant son contenu (en-tête et navigation longue, longue liste) place en premier élément focalisable un lien « Aller au contenu » vers `<main id="…">`, visible au focus (WCAG 2.4.1). Une fiche d'une page sans navigation n'en a pas besoin.
- 🟡 **Mode contraste forcé** (K14, viewer seulement : sans effet à l'export PDF). Ce mode remplace les couleurs de l'auteur par celles du système, retire `box-shadow` et `text-shadow`, aplatit les dégradés et peut retirer `border-image` ; une image en `url()` n'y est pas fiable. Une bordure, un séparateur ou un état ne se portent donc jamais par ces seuls moyens : doubler d'une `border` ou d'un `outline`, et dans `@media (forced-colors: active)` les écrire en mots-clés système (`CanvasText`, `LinkText`, `ButtonText`, `Highlight`, `GrayText`). `@media (prefers-contrast: more)` ne renforce que des accents discrets (filets, texte secondaire) ; il ne répare jamais un contraste par défaut qui échoue, puisqu'il n'atteint que ceux qui ont activé le réglage. Aucune de ces deux requêtes ne pilote le thème, qui reste clair (G1).
- ⚪ Les règles K2, K4, K5, K6, K7, K8, K12, K13 et K18 de Modern Web Guidance sont jouées en avertissement par `check_html.py` (voir § 9).

## 5 — Responsive & adaptation PDF

- 🔴 **Viewport de conception : Full HD (1920 px) ; responsive vérifié jusqu'au 4K (3840 px)** — règle **E5** du pilot (`references/BEST-PRACTICES-HTML.md` § E, décision humaine du 12/09/2026). Une page de bureau se CONÇOIT à 1920 px, jamais à 1280 ni 1440, et se VÉRIFIE sans bloquant à 2560 et 3840 px : `render_page.py` rend ces six largeurs par défaut (3840, 2560, 1920, 1280, 768, 390) et **V18** y juge les deux défauts propres au 4K — une prose qui s'étire au-delà de 135 caractères par ligne (plafond porté de 100 à 135 par la décision humaine du 15/09/2026, « 13a », TF-1069 ; la mesure de lecture est portée par le CONTENEUR, `.chap.lire`, E4, dont le token à 1 080 px mesure 134 caractères par ligne, sous ce plafond) et un tableau de page de données sous 85 % de la largeur offerte (L26).
- 🔴 Au moins un `@media screen and (max-width: …)` pour le confort écran — toujours sous `screen` : une règle de petit écran écrite sans `screen` se déclenche aussi à l'impression, où la largeur imprimable d'un A4 vaut ~698 px, et une fiche demandée sur une page sort sur deux (TF-1882, `scripts/check_format_a4.py`).
- 🟡 Lisible jusqu'à ~320px sans scroll horizontal (sauf objets 2D : grands tableaux, schémas).
- 🟡 **PDF** : unités absolues (`pt`, `cm`, `mm`) pour la mise en page imprimée.
- 🟡 Flexbox/Grid pour des mises en page fluides ; éviter les hauteurs fixes qui cassent en multi-page.
- 🟡 Respecter `@media (prefers-reduced-motion: reduce)` : neutraliser animations/transitions (déjà dans le boilerplate). L'a11y du mouvement, pas seulement du contraste.
- 🟡 **Pause du mouvement** (K15, WCAG 2.2.2). Un mouvement qui démarre seul, dure plus de cinq secondes et s'affiche à côté d'autres contenus (carrousel, bandeau défilant, boucle d'animation) porte une commande visible pour le suspendre, un `<button>` atteignable au clavier. `prefers-reduced-motion` ne la remplace pas : ceux qui n'ont pas activé le réglage doivent aussi pouvoir arrêter. Si le libellé du bouton alterne « Pause » et « Lecture », on n'y ajoute pas `aria-pressed` : le lecteur d'écran annoncerait un bouton « Lecture » enfoncé.
- 🔴 **Aucun clignotement au-dessus de trois par seconde** (K15, WCAG 2.3.1), quel que soit le réglage de mouvement : on ne range pas un effet qui clignote sous `@media (prefers-reduced-motion: no-preference)`. *Adapté de Modern Web Guidance, K15 (`ATTRIBUTION.md`).*
- 🟡 Tableau consulté sur mobile : le replier en cartes empilées (`data-label`) plutôt que forcer un défilement horizontal — un `<table>` large déborde le viewport même en `overflow-x:auto` (bloquant V1). Voir [composants.md](composants.md) §6.

## 6 — Export PDF / WeasyPrint (`@media print` + `@page`)

- 🔴 Fournir un `@media print` : neutraliser fonds lourds, forcer l'encre, masquer l'écran-only.
- 🔴 Contrôler les coupures : `page-break-inside: avoid` (ou `break-inside`) sur cartes/tableaux solidaires.
- 🔴 **Embarquer/sous-ensembler les fonts** : une police de CDN ne s'embarque pas en PDF, et A1 l'interdit (cf. §3) → la page garde la pile de repli système, et `exporter_pdf.py` pose les polices de la charte depuis un cache local, dans une copie de travail (TF-2352).
- 🔴 **Piège** : en PDF, `:hover`/`:focus`/`:target` n'agissent pas et le JS ne tourne pas. Tout tooltip JS doit avoir un **équivalent statique** si la page vise le PDF.
- 🔴 **Un titre de chapitre ne reste pas seul en bas de page** : `break-after: avoid` sur titres et chapeaux ne suffit pas sous Chromium devant une grille ou une carte insécable ; le boilerplate réserve `--reserve-titre` (40 mm) sous chaque `main h2` en `@media print`, et `class="garder-ensemble"` garde une section courte entière quand son premier bloc dépasse la réserve. Jugé par `scripts/check_impression.py` (titre isolé, 4 lignes sous un `h2` au moins). Limite : jusqu'à 40 mm de blanc en bas de page. Voir SKILL.md, « La page IMPRIMÉE se mesure aussi ».
- 🟡 `@page { size: A4; margin: … }` + `@page :first` pour la page de garde.
- 🟡 En-têtes/pieds via margin at-rules : `@bottom-right { content: "Page " counter(page) " / " counter(pages) }`.
- 🟡 SVG pour logos et schémas (net en PDF, contrairement au raster).
- ⚪ Expansion des liens : `@media print { a[href^="http"]::after { content: " (" attr(href) ")" } }`.
- ⚪ `base_url` absolu au rendu pour les images en chemin relatif.

## 7 — Interactivité & JavaScript

- 🔴 La page reste **lisible sans JS** (dégradation gracieuse) ; le JS enrichit, il ne porte pas le contenu essentiel.
- 🟡 Scripts en fin de `<body>` ou avec `defer` ; jamais de script bloquant dans le `<head>`.
- 🟡 JS data-driven : **échapper le HTML** des données injectées (`escapeHtml`).
- 🟡 Tooltips/composants : exposer `role`/`aria` + fallback (cf. §4, §6).
- ⚪ Recherche dans le document + compteur d'occurrences (catalogues/référentiels parcourus) : composant prêt à l'emploi, insensible aux accents, `aria-live` sur le compteur, viewer-only. Voir [composant-recherche.md](composant-recherche.md).

## 8 — Maintenabilité & livrable autonome

- 🔴 **Fichier unique auto-portant** : CSS et JS inline, aucune dépendance externe, polices comprises (A1 ; pile de repli système, cf. §3).
- 🔴 Tout le design pilotable depuis `:root`.
- 🟡 Footer normalisé : marque, année de référence (token `--annee-ref`), indice de version (cf. nommage C7).
- 🟡 Figer la convention de tokens `--head`/`--sans`/`--mono` (résorbe la dette de cohérence).

## 9 — Contrôles K : les grappes de Modern Web Guidance (avertissements)

Adaptés de Modern Web Guidance, Google Chrome, guides sous CC-BY 4.0 (`ATTRIBUTION.md` : source, commit `9eb7c28`, mention « adapté »). `python scripts/check_html.py page.html --regles K` les joue seuls ; `--regles tout` (le défaut) les joue avec le reste. **Aucun ne bloque** : un avertissement se corrige ou se dispense par `data-k-ok="K2 <raison>"` sur l'élément ou un ancêtre (le code, puis au moins un mot de raison). Ils se lisent sur le fichier, sans cascade ni spécificité : un sélecteur à pseudo-classe n'est pas jugé.

| Code | Ce qui est accusé | Correction |
|---|---|---|
| K2 | champ de saisie sans `<label for>`, sans `<label>` englobant, sans `aria-label` ni `aria-labelledby` ; le seul `placeholder` ne nomme pas | un libellé visible |
| K4a | plus d'un `main` visible | un seul `<main>` ; les écrans inactifs en `hidden` |
| K4b | plusieurs `nav` dont une sans nom | un `aria-label` distinct par `nav` |
| K4c | un élément atteignable au clavier sous `aria-hidden="true"`, ou un focalisable à `role="presentation"` | `inert`, `hidden` ou `tabindex="-1"` |
| K5a | `user-scalable=no` ou `maximum-scale` inférieur à 2 dans le viewport | les retirer |
| K5b | hauteur fixe (`height`, `block-size`) sur un élément qui porte du texte | `min-height` |
| K6a | `tabindex` positif | `0` ou `-1` |
| K6b | `tabindex="0"` sur un lien à `href`, un bouton, un champ ou un résumé | le retirer |
| K7 | `<pre>` à `overflow` auto ou scroll sans `tabindex="0"` | `tabindex="0"` et `role="region"` nommé |
| K8 | `<img>` sans `width` et `height` ni `aspect-ratio` | déclarer les dimensions |
| K12 | `content` qui produit des mots (hors `@page`) | le mot dans le DOM, ou `content: "…" / ""` |
| K13a | `<svg>` ni masqué ni nommé | `role="img"` et `<title>` ou `aria-label` ; `aria-hidden="true"` si décoratif |
| K13b | `<svg>` d'au moins douze formes sans description longue | `<figcaption>`, `aria-describedby` ou tableau voisin |
| K18 | `user-select: none` sur du texte de contenu | le réserver au chrome |

**Non jugés par ces contrôles**, et pourquoi : K1 (contraste non textuel) et K3 (cibles tactiles) se mesurent au rendu ; K5, l'espacement réel du texte, aussi ; K11 (`content-visibility`) est un essai à mesurer avec l'export PDF ; K19 (construire des nœuds plutôt que concaténer du HTML) se revoit sur les composants. K9, K10, K14, K15 et K16 sont les règles écrites des § 2, 4 et 5.
**Écartées nommément** (elles contredisent une décision du socle) : le thème sombre imposé par `color-scheme: light dark` et `prefers-color-scheme` (G1, L38), l'infobulle par `title`, la taille de police en `px`, le plafond de 80 caractères posé sur le paragraphe, le sujet de la page en tête du `<title>` (A4).
