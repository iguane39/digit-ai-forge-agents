---
name: digit-ai-page-html
description: >
  Produit des pages HTML autonomes au socle commun Digit-AI et en fait l'audit de conformité : charte (Montserrat titres / Inter corps, jamais Syne, light theme), tokens :root, sémantique et accessibilité WCAG 2.2 AA, responsive, et robustesse d'export PDF WeasyPrint. Sert de couche de base dont héritent digit-ai-fiches-html et digit-ai-schemas. Use when / déclencher dès qu'il faut créer, charter, refondre, auditer ou corriger une page HTML autonome (fiche, schéma, dashboard, cartographie, livrable HTML) en contexte Digit-AI ou Enseigne-A, ou mentionne page HTML, gabarit HTML, boilerplate HTML, charte HTML, ou veut vérifier qu'un fichier HTML respecte les règles maison. Fournit un boilerplate prêt à l'emploi, un script de conformité déterministe (charte + accessibilité + print) et l'oracle zéro défaut visuel render_page.py (multi-breakpoints, contraste, débordements, chevauchements), avec la checklist canonique V1–V19 et V21–V30 et les règles de lisibilité L1–L43 à fixtures rouges.
# TF-0475 (23/08/2026) : declenchement CADRE par motif de chemin. Verifie contre la
# reference de frontmatter de Claude Code — `paths` limite l'activation AUTOMATIQUE, et
# n'empeche jamais l'appel direct par `/digit-ai-page-html`.
paths: "**/*.html, **/*.md"
metadata:
  version: "1.68.0"
---

# Page HTML — Socle commun Digit-AI

Couche de base pour toute page HTML autonome chartée. Les skills `digit-ai-fiches-html`
et `digit-ai-schemas` n'ajoutent que leurs gabarits par-dessus ce socle.

Historique des versions : [CHANGELOG.md](CHANGELOG.md), le plus récent en tête. La version en vigueur est celle de l'en-tête (`metadata.version`). Ce fichier ne porte que les règles en vigueur.

## Cibles de rendu

Deux cibles, à arbitrer dès le départ car certaines règles diffèrent :

- **Viewer** : navigateur / viewer Claude Web (le JS et le `:hover` fonctionnent).
- **PDF** : export WeasyPrint (pas de JS, `:hover`/`:focus` inactifs, fonts à embarquer).

Toute information portée par un tooltip ou un effet JS doit avoir un **équivalent statique**
si la page vise aussi le PDF.

## Règles non négociables (charte)

- **Montserrat** (700/800) pour titres et sections · **Inter** pour le corps · **jamais Syne** — la charte des
  présentations de l'émetteur, lue au dossier de marque (D-5 (a) du 22/09/2026, exécutée par D-11 (a) le 23/09) ;
  Roboto et DM Sans, la charte d'avant, restent en premier repli (voir `charte-et-tokens.md`, C1-C2).
- **Light theme par défaut, STRICTEMENT** (G1, décision R-30/TF-0131 amendée TF-0158 le
  13/08) : un livrable circule et s'ouvre identique chez tous ses lecteurs — l'auto-sombre
  hérité de l'OS (`prefers-color-scheme` à la première visite) est retiré, il a produit un
  retour humain réel. **Bascule sombre câblée obligatoire** : bouton `.theme-toggle` en
  en-tête, `data-theme` sur `:root`, tokens sombres dérivés, persistance `localStorage`
  (le sombre est un CHOIX du lecteur), impression toujours claire. Le boilerplate
  l'embarque déjà (snippet S-G1). Un bouton présent sans script qui pose `data-theme` est
  une bascule morte, FAIL bloquant ; son absence totale (rendu figé print/PDF) n'est qu'un
  avertissement. Depuis TF-0303 (17/08), tout `prefers-color-scheme` qui **pilote** le thème
  (bloc `<style>`, attribut `style`, appel `matchMedia`) est un FAIL bloquant : la règle
  était écrite trois fois et jouée zéro fois — elle est revenue dans un livrable client.
  Une **mention** en commentaire reste muette : le socle doit pouvoir documenter son interdit.
- **Auto-portance du fichier livré (A1, TF-0303)** : `<!DOCTYPE html>`, `<html>`, `<head>`
  et `<body>` sont dans le FICHIER. Un HTML écrit pour une publication hébergée n'en a
  aucun — l'hôte les fournit à la publication, et le fichier qui part en pièce jointe reste
  un fragment sans langue, sans encodage et sans viewport. FAIL bloquant par balise manquante.
- **`charset` puis `viewport` en TOUTE PREMIÈRE position du `<head>` (A3)** : la déclaration
  d'encodage doit tomber dans les **1024 premiers octets** (fenêtre de sniffing de la
  spécification) — mesurée en octets de l'encodage réel, pas en caractères. Le boilerplate
  lui-même la déclarait au 1613e (son commentaire S-G1 et son script d'initialisation la
  repoussaient) : corrigé le 17/08. FAIL bloquant.
  **L'ordre du `<head>` est donc prescrit, et le pattern S-G1 le dit maintenant** (TF-0368,
  18/08) : `charset` et `viewport` avant tout SCRIPT — le commentaire S-G1 et son script
  viennent après. Ce qui est mesuré reste la fenêtre de 1024 octets, pas la position littérale :
  un court commentaire d'en-tête avant `charset` est admis (le boilerplate en porte un, et
  déclare `charset` au ~400e octet) ; un script, non — il pèse trop pour tenir dans la fenêtre.
  Reconstat qui a valu cette précision : l'avertissement « script bloquant dans `<head>` »
  avait été dénoncé le 14/08 comme un faux positif permanent (TF-0228) ; le 18/08, il a
  **disparu des cinq livrables** d'un projet réel après le seul correctif A3. Il ne signalait
  pas une fatalité, il signalait un ordre fautif — et le message ne le disait pas, parce qu'il
  ne parlait que de `defer`. Un avertissement qui ne nomme pas sa cause corrigeable se fait
  exempter au lieu de se faire corriger.
- **Une balise ne se cite jamais en toutes lettres dans un texte (A5, TF-0896)** : ni dans un
  commentaire HTML, ni dans un commentaire CSS, ni dans une prose de page — on écrit « la balise
  de style », « la balise de script ». Le boilerplate le violait dans son propre commentaire
  S-G1, avant la vraie balise : un générateur qui extrait le style **à la première occurrence** a
  embarqué le commentaire, le script d'initialisation et le `<head>` dans la feuille. Chromium a
  rendu **une seule règle** pour 27 350 caractères, la page est sortie **nue**, et les oracles
  ont mesuré des symptômes sans lien avec la cause (débordement de 2 106 px, sommaire perdu,
  faux G1) — trois passes complètes sur une page de 188 Ko avant de bissecter la feuille à la
  main. Même famille que RA-1 (retour du 13/08 : un `</script` en clair dans un composant embarqué) pour la balise de script fermante. Contrôlé par `check_html.py`
  (FAIL bloquant, deux branches : résidu de balisage dans un sélecteur, et **densité de règles**
  — moins d'une règle par 2 000 caractères sur un bloc d'au moins 1 000). **Accolade dans une
  valeur (TF-1682, avertissement)** : un trou de gabarit dans une `url()` (`{{POLICE}}`) se lit
  sans peine au navigateur, mais `check_html.py` découpe la feuille aux accolades ; il levait une
  IndexError sur deux pages, qui n'étaient jugées par rien. Il les juge et dit que sa lecture de
  la feuille y est partielle : juger la page assemblée.
- **Titre au motif A4** : `{Marque} — {Objet} · {Client} — {YYYYMMDD}{a,b,c…}`. Deux FAIL
  distincts, parce que les deux manques ne se corrigent pas du même geste : titre d'un seul
  bloc (pas de marque séparée de l'objet), et absence d'indice de version **daté** — « V1 »
  ne distingue pas deux révisions du même jour. Le titre est la seule métadonnée qui suit le
  fichier partout : onglet, favori, pied d'impression, pièce jointe.
- **Favicon-lettre obligatoire** (A2/G2, systématisation du 13/08, loi transverse n°3) : tout
  HTML créé porte un favicon SVG en `data:` URI avec la **première lettre du nom du client ou
  du projet** — le boilerplate l'embarque (remplacer `{L}`). FAIL bloquant depuis TF-0303,
  aux deux branches : aucun `<link rel="icon">`, ou un `rel="icon"` qui pointe un FICHIER
  (le livrable qui voyage seul arrive alors sans son icône).
- Toutes les couleurs, polices et rayons en **variables `:root`** — aucun hex en dur.
- Toujours une **pile de repli système** derrière les web fonts.
- **Autonomie réseau totale (A1, décision D-10)** : aucune requête au chargement — pas de
  CDN, pas de police distante, pas d'image externe. CSS/JS inline, images en `data:` URI,
  polices en repli système. Un lien cliquable `<a href>` reste légitime (rien ne se charge
  sans geste du lecteur). Une URL réseau **citée en commentaire** (HTML `<!-- -->` ou CSS
  `/* */`) reste muette elle aussi — rien n'y est résolu, et le socle doit pouvoir écrire en
  place ce qu'il vient de retirer (TF-0307). Contrôlé par `check_html.py` (FAIL bloquant).
- Nommage fichier : `Digit-AI - {TypeDoc} {Client} - {Scope} - {YYYYMMDD}{a,b,c…}.{ext}`.

Détail complet + tokens (palette, rayons, familles, année de référence) :
voir [references/charte-et-tokens.md](references/charte-et-tokens.md).

## Avant de dessiner : ce que ce socle NE fournit PAS, et où c'est fourni

**Le fait payé, et il est daté (TF-0939, 08/09/2026).** Une page de données devait montrer le
schéma des bases source et cible. La recherche s'est arrêtée ici — ce socle est le seul cité par
le `<produit>/CLAUDE.md`, et il ne renvoyait nulle part ailleurs. Verdict de ce tour-là :
« aucun gabarit de schéma différentiel ». Une grille maison de 40 cartes et 429 puces a donc été
écrite, puis jetée le lendemain : le gabarit existait, chez `digit-ai-schemas`, prêt à
instancier. Coût : un composant écrit pour rien et un tour humain. Ce n'était pas un défaut de
recherche, c'était un défaut de **renvoi** — un socle qui ne dit pas où s'arrête son périmètre
laisse croire qu'il n'y a rien au-delà.

| Ce qui est demandé | Signes dans la demande | Où c'est fourni |
| --- | --- | --- |
| Schéma de base de données, ERD, MCD / MLD, tables et relations, dictionnaire de données | « schéma de base de données », « ERD », « MCD », « les tables et leurs relations », « classification PII » | `digit-ai-schemas` · `../digit-ai-schemas/references/canevas-modele-donnees.md` + `../digit-ai-schemas/assets/template-modele-donnees.html` |
| Schéma de base **différentiel** — ce qui CHANGE entre l'existant et la cible | « tables et champs ajoutés ou modifiés de couleurs différentes », « ce qui change », « schéma des bases X et Y » | `digit-ai-schemas` · `../digit-ai-schemas/assets/template-schema-differentiel.html` |
| Architecture par couches, topologie réseau, flux temporel, tableau de bord KPI | « architecture cible », « topologie », « promotion entre environnements », « vue de pilotage » | `digit-ai-schemas` · les quatre autres canevas |

Ces gabarits **héritent de ce socle** : ils s'insèrent dans une page bâtie ici, consomment ses
tokens et ses composants, et se font juger par `check_html.py` et `render_page.py` comme
n'importe quelle page. Aller les chercher n'est pas sortir du socle, c'est l'utiliser.

**Ne jamais réécrire un canevas à la main.** Une grille de cartes bricolée pour un livrable
n'a ni la parité des composants, ni les fixtures, ni les mesures aux quatre largeurs — et le
prochain qui en aura besoin la réécrira encore.

## Quick start

Partir du boilerplate, ne jamais d'une page vierge : [assets/boilerplate.html](assets/boilerplate.html).
Il embarque déjà tous les obligatoires (charset en tête, `lang="fr"`, tokens `:root`,
repli système, `@media print` + `@page`, responsive, structure sémantique, un seul `<h1>`).

## Workflow — créer une page

1. Copier `assets/boilerplate.html` sous le nom normalisé.
2. Renseigner `<title>`, `<meta name="description">` et le `<h1>` unique.
3. Construire le contenu en **balises sémantiques** (`<section>`, listes, `<table>` pour les données),
   hiérarchie de titres sans saut de niveau. Une liste dont les lignes ont un détail le porte **dans la ligne,
   dépliable** (`tr[data-detail]`, `assets/table-detail.js`, exemple dans le boilerplate), jamais par un renvoi
   vers une fiche plus bas : L38 le refuse, bloquant depuis la 1.68.0 (TF-3228). Une **liste en accordéon** (des
   éléments lus un à un, chacun dépliable) se rend en **lignes empilées pleine largeur**, chevron, titre, « Tout
   déplier / Tout replier », impression dépliée : composant `liste-accordeon.css` + `liste-accordeon.js`, posés par
   `embarquer-composants.mjs`, exemple dans `assets/exemples-interactions/exemple-liste-accordeon.html`. Jamais en
   grille de cartes repliables : L43 le refuse, bloquant depuis la 1.69.0 (TF-3246).
4. Décliner via les **tokens `:root`** uniquement ; ne pas écrire de couleur en dur.
5. Vérifier la cible PDF si concernée (cf. règles print de la référence).
6. Auditer (workflow ci-dessous) avant livraison, puis jouer le lanceur complet de `quality-oracles` avant tout sceau
   et toute publication (section « Avant de sceller ou de publier »).

## Workflow — auditer / corriger une page

Lancer le contrôle de conformité déterministe (charte + accessibilité + print) :

```bash
python scripts/check_html.py chemin/vers/page.html
# JSON pour intégration : python scripts/check_html.py page.html --output json
# Les avertissements K (Modern Web Guidance, ATTRIBUTION.md) seuls : python scripts/check_html.py page.html --regles K
```

Le script signale les **échecs bloquants** (Syne présent, `lang` absent ou mal formé, charset non prioritaire
ou déclaré au-delà du 1024e octet — A3, squelette `html`/`head`/`body` absent — A1, titre hors
motif marque + objet + version datée — A4, favicon absent ou non embarqué — A2,
`<h1>` absent ou multiple, `:root` absent, `<title>` vide, pas de `@media print`, ressource
chargée par le réseau — A1, feuille de style qui ne rend presque aucune règle — A5, bouton
`.theme-toggle` sans script câblant `data-theme` — G1,
thème piloté par `prefers-color-scheme` — G1) et des
**avertissements** (repli de font manquant, `alt` manquant, saut de niveau de titre, script
bloquant en `<head>`, pas de repère sémantique, aucun bouton de bascule — G1, légitime sur un
rendu figé). Corriger tous les échecs, traiter les avertissements selon le contexte, relancer
jusqu'au PASS.

**Exemptions déclarées (TF-0308, R-30 §3).** Un fichier qui n'est pas une page ne peut pas
tenir les règles d'une page : les fragments de canevas de `digit-ai-schemas` (à insérer dans
un squelette hôte) n'ont ni `<head>`, ni `<title>`, ni favicon par conception. Ces cas sont
nommés un par un dans `EXEMPTIONS_DECLAREES` (`check_html.py`), avec la famille de contrôles
écartée et son motif — registre **nominatif**, jamais un dossier entier, pour qu'un fichier
ajouté demain échoue tant qu'on ne l'a pas déclaré. Le contrôle rend alors un **SKIP annoncé
à chaque exécution** (avertissement citant le motif et le nombre de contrôles écartés), et
juge tout le reste : réseau A1, thème G1, police, lisibilité. Une exemption qui n'écarte plus
rien se signale d'elle-même (« SANS EFFET ») pour qu'on retire sa ligne. Le passage par le
chemin du fichier est la seule porte : sans `source`, aucune exemption ne s'applique — un
livrable ne peut pas s'exempter lui-même.

Puis lancer l'**oracle zéro défaut visuel** (rendu multi-breakpoints + mesures) :

```bash
python scripts/render_page.py page.html            # défaut : 3840, 2560, 1920, 1280, 768, 390 px (TF-0422, TF-1066)
# schéma : --selector .diagram-wrap · JSON : --output json
# exit 0 PASS · 1 FAIL · 2 SKIP motivé : pilote ou navigateur non démarré (TF-2957), motif sur stderr, rien de jugé
# revue de lecture : --sections "[role=tabpanel]"  → une capture par section, par largeur
# composants interactifs : --matrice-etats         → cinq états mesurés ET capturés (TF-0493)
# filtres croisés        : --matrice-paires        → (col A = val a) × (col B = val b) (TF-1093)
# page à scènes          : aucun drapeau           → chaque [data-scene] jouée, mesurée, capturée (TF-2299)
python scripts/render_page.py http://127.0.0.1:8000/page.html --matrice-paires   # INSTANCE SERVIE
```

**La grille par défaut et la règle E5 du pilot (TF-1066, 12/09/2026).** Une page de bureau se
**conçoit à 1920 px** — c'est la largeur de référence des maquettes, des captures de baseline et
de la critique d'implémentation — et se **vérifie sans bloquant jusqu'à 3840 px** (règle E5,
`<pilot>/references/BEST-PRACTICES-HTML.md` § E du pilot, décision humaine du 12/09/2026). D'où six
largeurs par défaut au lieu de quatre. Ce que le 4K change, et que 1920 ne montrait pas : la
mesure de lecture reste portée par le **conteneur** (`.chap.lire`, E4) — la prose ne s'étire pas
sur 2 880 px ; une page de **données**, déclarée ou dont un conteneur bridé tient les tableaux de la page (4 et plus), prend toute la largeur (L26) au lieu de laisser la moitié
de l'écran vide. **V18** juge ces deux défauts, et seulement au-delà de 2560 px. **1280 reste** :
les postes de bureau étroits existent encore.

**La matrice d'états (`--matrice-etats`, TF-0493) — les composants cassent là où personne ne
regarde.** Cinq états, chacun repartant d'une **page neuve**, chacun mesuré et capturé : tout
déplié · filtre ouvert sur la **première** puis sur la **dernière** colonne · filtre ne laissant
aucune ligne · recherche sans correspondance. Deux défauts trouvés par un client sur un seul
livrable, tous deux reproductibles en deux clics, tous deux invisibles au rendu par défaut : un
panneau de filtre qui **crée un ascenseur horizontal** à l'ouverture, et un bouton « Aucun » qui
**détruit l'affichage sans un mot**. `--etats-ouverts` existait et avait été utilisé — il ouvre le
premier panneau et ne produit **aucun état d'échec**.

Ce que la matrice ajoute au-delà de V1/V2/V4 : **un état vide se déclare** (loi n° 3). Plus aucune
ligne visible et pas un mot pour le dire → **bloquant** `etat_muet` ; le socle prescrit déjà la
forme du message (`.tf-count` en zone vivante avec la classe `zero`, ou `.tf-vide-msg`). Et un état
qui ne trouve pas son déclencheur est déclaré **NON JOUÉ**, jamais vert : un composant absent est
une réponse, un état muet serait un mensonge. « Tout déplié » (et `--etats-ouverts`, même script)
ouvre aussi les **lignes de détail** `tr[data-detail]` du composant 10 par leur bouton, **compte**
ce qu'il a ouvert (« 3/3 ligne(s) de détail ») et, s'il n'ouvre rien de ce qu'il nomme, se déclare
NON JOUÉ (TF-1341). La preuve qui justifie d'ouvrir **les deux**
colonnes : sur la même page, le panneau rend 0 constat sur la première et 2 sur la dernière — un
panneau ne déborde pas du même côté à droite qu'à gauche.

**Les filtres CROISÉS (`--matrice-paires`, TF-1093) — la matrice unitaire ne pose qu'un filtre à
la fois.** Ses cinq états sont unitaires : un panneau ouvert, une colonne décochée, une recherche
sans correspondance. Aucun ne pose **deux** filtres ensemble, alors que c'est l'usage normal d'un
tableau filtrable et que c'est là que l'intersection devient vide. Une page qui n'annonce le vide
que lorsqu'une facette est **entièrement décochée** reste muette sur le croisement — la loi n° 3
est violée sans qu'aucun état unitaire ne puisse le montrer. L'option énumère
`(colonne A = valeur a) × (colonne B = valeur b)`, chaque croisement sur une page neuve, mesuré et
capturé, et le `etat_muet` y est jugé au **même barème** que `filtre-sans-resultat` — un croisement
jugé autrement ne lui serait pas comparable. **La borne se dit** : « N paires jouées sur M
possibles », plafond `--paires-max` (24 par défaut), croisements servis en **tour de rôle** entre
paires de colonnes — à plat, le plafond serait dépensé sur le premier couple et annoncerait une
couverture qu'il n'a pas. Les croisements de **trois facettes et plus ne sont pas jugés**, et la
sortie le déclare.

**L'INSTANCE SERVIE (TF-1093) — un verdict sur `file://` n'est pas un verdict sur le livrable.**
Le positionnel accepte une **URL `http(s)://`** à la place d'un chemin, et l'oracle mesure alors la
page telle qu'elle est **servie**. Ce que `file://` ne montre pas : un actif référencé en chemin
**absolu** (`/tokens.css`) n'y résout pas et disparaît **sans bruit**, et tout comportement gardé
par `location.protocol` ne s'exécute pas — la page rendue n'existe nulle part ailleurs que sur le
poste de l'auditeur. Mesure du 20/09 : même fixture, **PASS** sur fichier et **2 bloquants V1** une
fois servie. Un verdict pris sur fichier le **déclare** désormais au non jugé. **Frontières
d'environnement** (loi transverse n° 2) : seules `localhost`, `127.0.0.1` et `::1` sont acceptées ;
toute autre origine **arrête l'outil** tant que `--origine-distante` n'est pas donné, et une page
distante reste une **donnée tierce** — lecture seule, aucune authentification, aucune saisie de
secret. Le geste attendu est de servir la page en local (`python -m http.server` dans son dossier).
**Le mode fichier reste le défaut** : sans URL, rien de tout cela ne s'active.

**UNE APPLICATION DERRIÈRE UNE CONNEXION (TF-1674).** `--etat-session <fichier>` charge l'état de
session que le script de connexion du produit a enregistré (Playwright
`context.storage_state(path=…)`) : la page jugée est l'application, plus l'écran de connexion, et
chaque état d'une matrice rechargé reste connecté. L'oracle ne se connecte jamais lui-même et ne lit
pas le fichier ; il est refusé sur un fichier `file://` et sur une origine non locale, et le
verdict déclare la session au non jugé. `--theme sombre` rend la page sous
`prefers-color-scheme: dark` **et** pose `data-theme="dark"` sur `<html>` avant les scripts de la
page, à chaque chargement, ainsi que le choix stocké du socle (`digitai-theme`, RV-9), que le
script d'initialisation du gabarit relit et réécrit (TF-1718) ; un observateur actif tant que la
page vit remet `data-theme` à la valeur demandée à chaque réécriture, y compris celle d'une page qui
relit sa propre clé (TF-1775), et la réécriture contrée se dit au non jugé (« THEME TENU CONTRE LA
PAGE ») ; un écart qui subsisterait se dit encore (« THEME DEMANDE NON RENDU »). Le thème rendu est
toujours déclaré, et une page à thème sombre se juge deux fois. Les noms d'`oracle-exploitabilite` (`digit-ai-forge-design`) sont acceptés tels
quels : `--etat-connexion` pour `--etat-session`, `--theme dark|light` pour `sombre|clair`.
**Une mire se reconnaît (TF-1788, lot Produit-83 20261015b, RA-4).** Sans `--etat-session`, une
application derrière connexion se rend en mire, et le verdict portait sur la mire sans le dire. Dès
qu'un formulaire de connexion est rendu (**un formulaire qui ouvre une session**, reconnu à son action
depuis TF-2433 ; l'écran de changement de mot de passe n'en est pas un et se juge comme écran connecté),
`render_page.py` le dit à la largeur (non mesurable)
et au non jugé (« MIRE DE CONNEXION RENDUE »), avec le geste : sur une instance servie, enregistrer
l'état de session par le script de connexion du produit puis rejouer avec `--etat-session` ; avec
une session chargée qui ne passe pas la mire, la régénérer ; sur un fichier, servir l'application.
Fixtures du banc : `session-connexion.html` (porte la mire), `session-connexion-sans-action.html`,
`session-changement-mdp.html` (TF-2433, jamais une mire), `session-application.html`,
`theme-sombre-deborde.html`, `theme-attribut-sombre.html`, `theme-choix-stocke-sombre.html`,
`theme-force-clair.html`, `theme-cle-propre-clair.html`.

Il mesure les bloquants **L2-rendu** (un bloc de texte occupe au moins 85 % de la largeur
qui lui est offerte, et une colonne d'étiquettes ne mange pas plus de 20 % d'une grille —
la mesure de lecture se règle sur le conteneur, pas sur le paragraphe),
**V1** (débordement horizontal), **V2** (contraste WCAG AA : ≥ 4.5:1,
≥ 3:1 en texte large) et **V4** (chevauchements — superposition voulue = `data-overlap-ok="<id de l'élément recouvert>"`, une **paire** et non un interrupteur depuis TF-1146 ; la forme nue exempte encore mais elle est recensée),
signale **L2-frères** (TF-0491), **V21** (largeurs de contenu mélangées, TF-1307), **V3** et **V7** en avertissements — L2-frères compare la
largeur d'un bloc de texte à celle de son **frère empilé** : trois mesures L2 ne voyaient que
le rapport d'un bloc à son propre conteneur, et une prose bornée ET CENTRÉE au-dessus de
cartes pleine largeur les satisfaisait toutes les trois. Le lecteur, lui, voit un bord droit
qui ne tombe pas au même endroit — signalé trois fois par un client, sous trois formulations,
sur quatre versions. Ce n'est pas un bloquant : une mesure de lecture étroite est un choix
défendable, mais elle se **déclare** (`data-mesure-lecture` sur le bloc étroit) au lieu d'être
subie. Ne se prononce que dans un **flux vertical** — dans une grille ou une boîte flexible, la
largeur d'un enfant est décidée par sa piste, pas par lui, et produit un PNG par
breakpoint **hors de tout arbre de livraison** (TF-0230) : `<dossier du HTML>/.oracles/`
pour une page ordinaire, un dossier temporaire nommé si la page vit sous `output/`, `old/`,
`dist/`… — un `.oracles/` DANS `output/` reste dans ce que le client reçoit, et un audit y
avait laissé 25 Mo à déplacer à la main. `--out <dossier>` fait foi quand il est donné :
c'est ainsi qu'un run journalise ses captures.
**V5** (croisements) et **V6** (images) restent à inspecter sur ces PNG — on ne
juge jamais un rendu depuis le code seul. Corriger à la source (tokens, géométrie), relancer
jusqu'au PASS. Liste canonique et sévérités :
[references/zero-defaut-visuel.md](references/zero-defaut-visuel.md) — **référence unique
pour toute la forge**, les autres skills livrables la citent sans la redéfinir.

**Une demande de format imprimé se COMPTE, dans les conditions du lecteur (TF-1882).** Une page demandée « sur une
page A4 » (ou N pages) ne se déclare pas tenue sur une mesure faite dans une seule condition de rendu : ni check_html ni
render_page ne comptent de pages. `check_format_a4.py` mesure la hauteur à l'écran (3 840, 1 920, 1 440 et 1 024 px,
297 mm au plus), puis imprime en Chromium sous quatre conditions de lecteur (marges de la page, 10 mm avec en-têtes,
marges par défaut de Chrome, 15 mm) et compte les pages ; Letter est un avertissement. Jamais « marges nulles » : c'est
la mesure qui avait menti. Toute règle de petit écran s'écrit `@media screen and (max-width: …)`.

```bash
python scripts/check_format_a4.py page.html                 # une page A4 demandée ; exit 0 PASS · 1 FAIL · 2 SKIP motivé
python scripts/check_format_a4.py page.html --pages 2 --sans-ecran --output json
```

**La page IMPRIMÉE se mesure aussi (TF-2364, TF-2365).** `render_page` juge l'écran, `check_html` la feuille : aucun ne regardait le
papier. Deux défauts sont passés verts : une page imprimée après un passage en thème sombre sortait en cartes sombres sur papier blanc (G1
« impression toujours claire » n'avait aucun oracle qui la joue), et le pied d'une feuille à hauteur figée finissait à 0,1 mm du bord.
`check_impression.py` imprime la page deux fois, thème par défaut puis `data-theme="dark"` posé sur la racine, compare les pages en image (plus de
0,05 % de pixels en écart, ou un autre nombre de pages, est un échec) et, sur une page qui déclare un `@page` de taille fixe, mesure pour chaque
page la marge entre le bas de la feuille et le dernier bloc (5 mm au moins, `--marge-mm`). Sans `@page` de taille fixe, la marge est dite non
mesurée ; sans bascule de thème, les deux impressions sont identiques et G1 passe. À jouer sur toute page qui s'imprime, d'office sur une page à
`@page` fixe (le socle ne la lance pas encore de lui-même : `render_page` rappelle la limite à chaque exécution).

**Un titre de chapitre ne reste pas seul en bas de page (RA-6 et RA-7, lot Produit-86 - RETOURS - 20261130b).** Le même script lit le PDF de
l'impression par défaut et compte, sous chaque `h2` visible, les lignes de texte de sa page, boîtes de marge `@page` retirées : un `h2` suivi de
moins de `--min-lignes` lignes (4 par défaut) est un échec nommé avec sa page et son compte (`titre isolé : page 1/5, « 2. … » suivi de 2 ligne(s)
seulement`) ; la dernière page n'est pas jugée. La règle du boilerplate qui l'évite : `break-after: avoid` sur les titres, intertitres et chapeaux
(`h2 + p`, `.lede`), et, sur `main h2`, un titre insécable qui RÉSERVE `--reserve-titre` (40 mm) d'espace invisible sous lui, rendu aussitôt par une
marge négative. **Le motif :** Chromium ignore `break-after: avoid` devant une grille et devant une carte insécable plus haute que l'espace restant ;
le titre reste seul en bas de page, son contenu commençant à la suivante. La réserve fait passer le titre à la page suivante quand il reste moins de
place que sa hauteur. **Deux limites assumées :** (1) jusqu'à 40 mm de blanc peuvent rester en bas d'une page avant un chapitre (le prix de la
réserve ; `--reserve-titre` se règle dans `:root`) ; (2) la réserve couvre un premier bloc sous le titre plus bas que `--reserve-titre`. Au-delà (une
grille de cartes insécables de 80 à 90 mm), un chapitre qui raccourcit de quelques lignes laisse plus de place que la réserve : le titre et le début
de son chapeau restent en bas de page, la grille passe à la suivante (mesuré sur la synthèse indice d, 1 ligne sous le titre ; fixture
`impression-titre-isole-reserve-rouge.html`). Remède : poser `class="garder-ensemble"` (`break-inside: avoid`) sur la section COURTE, qui passe alors
entière (`impression-titre-isole-reserve-verte.html`) ; une section plus haute qu'une page ne se garde pas, elle se coupe. Une carte longue se déclare
`class="card longue"` (sécable, intertitre collé à son paragraphe par `break-after: avoid`). `h3`, intertitres et libellés ne sont pas jugés par
l'oracle, seuls les `h2` le sont.

```bash
python scripts/check_impression.py page.html                     # exit 0 PASS · 1 FAIL · 2 SKIP motivé (Chromium, pymupdf, numpy)
python scripts/check_impression.py page.html --marge-mm 8 --output json
python scripts/check_impression.py page.html --min-lignes 6      # exige 6 lignes sous chaque h2 (défaut 4)
```

**L'export PDF embarque les polices de la charte (TF-2352).** Une page du socle ne porte pas de `@font-face` (règle A1) : sur un poste qui n'a pas
ses polices, l'impression PDF retombait sur Segoe UI et Consolas, sans que le poste producteur, lui, le voie. `exporter_pdf.py` pose les familles de
la page depuis un cache local de WOFF2 (celui de `digit-ai-schemas/scripts/fonts`, ou `--cache`, ou `DIGIT_AI_POLICES`) dans une copie de travail
temporaire, imprime, puis lit les polices du PDF : une police de repli embarquée est un échec nommé. La page livrée reste inchangée. La route
manuelle (copie de travail et `@font-face` en `file://`) reste valable pour une famille que le cache n'a pas ; l'export dit alors laquelle.

```bash
python scripts/exporter_pdf.py page.html --out page.pdf          # exit 0 PASS · 1 police de repli embarquée · 2 SKIP motivé
python scripts/exporter_pdf.py page.html --out page.pdf --cache <dossier de WOFF2> --tolerer-repli "Segoe UI Symbol"
```

Enfin, contrôler la **lisibilité** — ce que le lecteur peut effectivement lire et utiliser :

```bash
python scripts/check_html.py page.html --regles L     # L1-L43 seules
python scripts/self_test.py                           # prouve que chaque règle échoue ; rejoue en dernier le self-test de digit-ai-schemas (5 min 44 s mesurées)
```

Une page exacte, chartée et sans défaut visuel peut rester **illisible** : textes coupés,
scores sans barème ni formule, valeurs opaques, tableaux longs non filtrables, sommaire muet,
liens sans destination, chapitres de données sans mode d'emploi, `null` rendu tel quel. Ces
règles sont nées de défauts relevés par des lecteurs humains sur un livrable réel que les
trois oracles précédents validaient — chacune a sa fixture rouge.

Ce qui suppose de LIRE (clarté du propos, pertinence, justesse d'un chapeau) n'est pas
mécanisé : c'est la **revue de lecture — OBLIGATOIRE avant toute livraison (TF-0422)**.
Capturer (`render_page.py`, 3840/2560/1920/1280/768/390 + `--sections`), **ouvrir et lire** les
captures — au-delà de 4:1, les **tuiles d'un écran** que le script produit d'office, jamais la
seule capture pleine page, illisible une fois réduite (TF-1131) —, consigner chaque constat dans `<produit>/REVUE.md` au gabarit
[references/gabarit-revue-de-lecture.md](references/gabarit-revue-de-lecture.md) (largeur ·
section · constat · suite · preuve) ou la mention « aucun constat » datée. Une page verte à
tous les oracles a été refusée par son client à l'ouverture : les oracles mesurent des
propriétés locales, la revue regarde la page comme un lecteur. Règles, conventions de
marquage et partage mécanique / revue : [references/lisibilite.md](references/lisibilite.md).

**Le socle le dit lui-même désormais (TF-1148, 16/09/2026).** Cette étape était déclarée
obligatoire ici et vérifiée par le seul `run-oracles` : pour un produit qui consomme le socle
par ses trois scripts, elle n'existait pas. `check_html.py` publie donc à chaque exécution, PASS
ou FAIL, un bloc **« Périmètre de NON-MESURE »** (clé `non_juge` en JSON, au format de celui de
`render_page.py`) dont la première ligne nomme la revue de lecture, dit qu'elle n'a pas été jouée
et donne le chemin du gabarit. Mesure du défaut fermé : un indice livré le 15/09 avec trois
verdicts verts, **sept défauts** relevés à l'ouverture par son destinataire, dont **cinq**
visibles en une minute sur des captures.

Le même bloc nomme ensuite **ce que `check_html.py` ne regarde pas** (TF-1141) : la largeur
*utile* d'une colonne par rapport à son contenu, la densité et la proportion d'une figure, le
sens d'un libellé pour un lecteur neuf, l'appartenance d'un chapitre à son lecteur déclaré, et
le rendu — qui appartient à `render_page.py`. Onze pages **doublement vertes** ont été remises à
un humain qui y a relevé **huit défauts**, tous hors du champ des deux contrôles ; la session qui
les produisait n'avait aucun moyen de savoir ce qui n'était pas mesuré. Quand l'un des deux
oracles publie ses limites et l'autre se tait, le silence se lit comme une absence de limite.

## Compter ce qui est RENDU contre ce que la source DIT — la complétude (TF-1174)

**Le fait payé, 16/09/2026 (lot Produit-64 20260916b, RD-10 : son retour n° 10).** Une édition d'un générateur a sorti
un `append` de sa boucle de regroupement de prose : toute la prose sauf le dernier fragment de
chaque chapitre a disparu de la page rendue. Le livrable est passé de **11 996 à environ 3 000 mots
visibles**, et les neuf encadrés « Exemple de lecture » sont tombés à **zéro**. Les six oracles
joués dessus : `render_page.py` PASS · `check_markdown.py --style` PASS (il juge la source, qui n'a
pas bougé) · `oracle-slop` PASS · `oracle-tokens` PASS · `oracle-mobile` PASS · `check_html.py` FAIL,
mais sur L7 et L10 seulement — l'absence d'un chapeau et d'un exemple de lecture, jamais la
disparition du texte. Une page amputée n'a en effet ni débordement, ni contraste faible, ni couleur
en dur : **elle est parfaitement conforme et presque vide.**

Les six mesurent la FORME. Aucun ne mesurait la COMPLÉTUDE — une grandeur *corrélée* prise pour
l'invariant : tant qu'un générateur ne perd rien, forme et contenu vont ensemble ; le jour où la
corrélation se rompt, six verdicts verts couvrent une page vide.

Le contrôle ne demande aucune finesse, il demande de **compter** :

```bash
python scripts/check_completude.py page.html --source source.md     # exit 0 PASS · 1 FAIL · 2 SKIP
python scripts/check_completude.py page.html --source a.md --source b.md --output json
```

    rendu  = mots visibles du corps HTML (balises, commentaires, scripts et styles retirés)
    source = mots visibles du ou des Markdown dont il sort
    si rendu < source : ARRÊT — la page porte moins de texte que sa source

Le seuil est grossier à dessein : un rendu porte EN PLUS les libellés du générateur (menus,
inventaires, légendes de schéma), il est donc normalement **plus riche** que sa source. Un rendu
plus pauvre est une perte, sans jugement à rendre. `--seuil` sous 1.0 reste possible, mais la
**dérogation est écrite au périmètre de non-mesure de chaque exécution** — jamais silencieuse.

**Le compte de mots ne voit pas la structure (TF-1436, 28/09/2026, lot Produit-78 20260928a,
RP-2).** Le même contrôle compte aussi les **titres par niveau** et les **éléments de liste par
type** (numérotée, à puces). Le fait payé : une liste de 8 éléments fondue en un paragraphe, ou un
« ## » rendu en h3, rendait PASS à 100,3 % de couverture — le compte de mots restait intact, la
structure avait disparu. `--seuil` ne couvre que les mots : un titre ou un élément de liste perdu
ou déplacé reste bloquant, même sous une dérogation de couverture.

À lancer dès qu'une chaîne **transforme une source en page** : un gabarit rendu, une synthèse
publiée, un rapport d'audit. Une page écrite à la main n'a pas de source à laquelle se comparer, et
ce contrôle ne s'y applique pas.

**Une source de données, une cible PDF (TF-2362, RA-212).** Un kit généré depuis un module Python de contenu et livré en PDF n'avait aucun oracle :
la prescription ci-dessus ne comparait qu'un HTML à un Markdown, et un contrôle ad hoc a dû s'écrire. `--source-donnees` prend un JSON ou un module
Python (lu par `ast`, jamais exécuté ; une f-string ou un appel, dont le texte se calcule, est dit non lu) et compare par CHAÎNES : chaque feuille
texte de la source doit se retrouver dans le texte de la cible, HTML ou PDF (espaces, casse, apostrophes, césure de fin de ligne et balisage de la
chaîne normalisés). La chaîne manquante est nommée avec son chemin, et le compte de mots d'avant n'aurait pas dit laquelle. Les clés qui ne sont pas du
texte de page (`id`, `href`, `classe`) se déclarent à ignorer, sinon elles comptent manquantes : le non_juge le dit.

```bash
python scripts/check_completude.py kit.pdf --source-donnees contenu.json --ignorer-cles id,classe     # exit 0 PASS · 1 FAIL · 2 SKIP
python scripts/check_completude.py page.html --source-donnees module_de_contenu.py --output json
```

## La chaîne ne s'arrête pas à ce socle : quatre oracles de `digit-ai-forge-design` jugent la même page (TF-1173)

**Le fait mesuré, 16/09/2026 (lot Produit-64 20260916b, RD-9 : son retour n° 9).** Un guide développeur déclaré PASS
par les trois scripts ci-dessus a été soumis pour la première fois aux oracles de
`digit-ai-forge-design` : **trois verdicts rouges sur quatre.** Aucun de ces défauts n'est visible
aux trois scripts du socle — le filet de 3 px ne déborde pas, la couleur en dur contraste
correctement, la barre fixe ne recouvre rien au rendu de bureau. Le défaut était **entre** les deux
forges : le socle ne disait pas que quatre autres oracles jugent cette même page, et un producteur
ne joue pas ce qu'il ne sait pas exister.

| Oracle | Règles | Ce qu'il juge | Trouvé le 16/09 sur une page « conforme » |
|---|---|---|---|
| `oracle-slop` | S1–S10 | marqueurs de design généré | **FAIL** — 4 règles dures S1 (filets latéraux de 2, 3 et 4 px, marqueurs de page générée) |
| `oracle-tokens` | T1–T8 | traçabilité des jetons, parité des thèmes, contraste | **FAIL** — 59 écarts durs, dont 3 bloquants T1 (couleurs en dur) et 56 T3 (espacements hors échelle 4 pt) |
| `oracle-mobile` | M1–M8 | viewport, cibles tactiles, encoche, reflow, paysage | **FAIL** — M3 bloquant : barre fixe sans `env(safe-area-inset-*)`, passage sous l'encoche |
| `oracle-images` | I1–I7 | alt, plafonds, zéro réseau, variantes réellement différentes | PASS |

Les jouer, d'un coup ou un par un :

```bash
# Les quatre (et les autres oracles applicables), avec verdict agrégé — exit 0 PASS / 1 FAIL / 2 indéterminé
node <racine digit-ai-forge-design>/oracles/run-oracles-design.mjs page.html
# Un seul, quand on corrige une famille
node <racine digit-ai-forge-design>/oracles/oracle-slop.mjs page.html
node <racine digit-ai-forge-design>/oracles/oracle-tokens.mjs page.html
node <racine digit-ai-forge-design>/oracles/oracle-mobile.mjs page.html   # --mobile côté orchestrateur si le châssis n'est pas détecté
node <racine digit-ai-forge-design>/oracles/oracle-images.mjs page.html
```

`check_html.py` et `render_page.py` **le rappellent à chaque exécution**, PASS ou FAIL, dans leur
bloc « Périmètre de NON-MESURE » : le renvoi n'est pas seulement écrit ici, il est prononcé par les
contrôles que le producteur lance de toute façon.

## Avant de sceller ou de publier : le lanceur complet de `quality-oracles` (TF-2870)

**Le fait, le 24/11/2026 (lot Produit-81 20261124a, RT-42).** Un dossier d'architecture HTML a passé `check_html.py`, `render_page.py` à 1280, 768 et 390 px et `run-oracles-design`, puis a été scellé, enregistré et poussé. Le verrou « livré » du produit exige un compagnon `.oracles.json` du lanceur complet de `quality-oracles` : il a relevé 10 oracles en échec (chapitres sans chapeau ni annonce au sommaire, tableaux sans exemple de lecture, en-têtes sans glose, chiffres sans source, page sans phrase d'intention, mesure de lecture et largeur du contenu fausses à 2 560 et 3 840 px). Il a fallu 2 indices de plus, 6 déplacements, 3 commits et 3 envois. Les scripts de ce socle et les oracles de `digit-ai-forge-design` jugent une partie de ce qui juge une page ; le lanceur complet les joue tous, avec ceux du texte et des données.

Avant de sceller ou de publier, jouer le lanceur complet sur la page, après sa DERNIÈRE écriture :

```bash
node <racine digit-ai-forge-agents>/.claude/skills/quality-oracles/scripts/run-oracles.mjs page.html
```

Le verdict exigé est **PASS** (exit 0) ; un FAIL se corrige, il ne se contourne pas. Le lanceur écrit le compagnon `<page>.oracles.json`, à côté de la page, ou sous `.oracles/` quand la page est sous `output/`, `old/`, `dist/` ou `build/` : il vaut pour la page telle qu'elle était à sa date, et une page modifiée ensuite se rejoue. Ce skill ne pose aucun sceau et n'en refuse aucun : le poseur de sceau (`verifier-jugement --sceller`) est un script du pilot, pas de cette forge, et refuser un sceau sans compagnon PASS relève de lui.

## Référentiel détaillé

- Complétude rendu vs source, pour toute page issue d'un générateur : `scripts/check_completude.py`
  (TF-1174) — section ci-dessus ; registre : `../quality-oracles/references/registre-oracles.md`
- Les quatre oracles de `digit-ai-forge-design` qui jugent cette même page, et leur ligne de
  commande : section ci-dessus (TF-1173) — `oracle-slop`, `oracle-tokens`, `oracle-mobile`,
  `oracle-images`, lancés ensemble par `<racine>/digit-ai-forge-design/oracles/run-oracles-design.mjs`
- Format imprimé demandé (« une page A4 »), pages comptées dans les conditions du lecteur : `scripts/check_format_a4.py`
  (TF-1882) — section « Une demande de format imprimé se COMPTE » ci-dessus ; registre :
  `../quality-oracles/references/registre-oracles.md`
- La page imprimée (G1 en thème sombre, marge basse d'une feuille fixe, titre isolé en bas de page) : `scripts/check_impression.py` (TF-2364, TF-2365, RA-7) ; l'export PDF aux
  polices de la charte : `scripts/exporter_pdf.py` (TF-2352) — sections « La page IMPRIMÉE se mesure aussi » et « L'export PDF embarque les
  polices » ci-dessus
- Bruit d'une règle du rendu sur un parc, avant/après, en une commande : `scripts/mesurer_bruit.py`
  (TF-1225) — [references/zero-defaut-visuel.md](references/zero-defaut-visuel.md), « Mesurer le
  bruit d'une règle »
- Charte & tokens : [references/charte-et-tokens.md](references/charte-et-tokens.md)
- Bonnes pratiques par axe (structure, sémantique, typo, a11y, responsive, print, JS, maintenabilité) :
  [references/bonnes-pratiques.md](references/bonnes-pratiques.md)
- Contournements à ne pas généraliser : [references/anti-patterns.md](references/anti-patterns.md)
- Checklist canonique zéro défaut visuel V1–V19 et V21–V30 (transversale forge ; V20 reste vide, voir 1.32.0) : [references/zero-defaut-visuel.md](references/zero-defaut-visuel.md)
- Règles de lisibilité L1–L43 + partage contrôle mécanique / revue de lecture : [references/lisibilite.md](references/lisibilite.md)
- Grappes K de Modern Web Guidance (Google Chrome, CC-BY 4.0, adaptées ; avertissements, `--regles K`) : [references/bonnes-pratiques.md](references/bonnes-pratiques.md) § 9 ; source, commit et licence : [ATTRIBUTION.md](ATTRIBUTION.md)

## Composants

**Obligatoire** — Filtres de colonne sur les tableaux de données parcourus (≥ 8 lignes) — **chaque** colonne reçoit sa facette, la cardinalité ne décide que de la forme du panneau (G7) : [references/composant-filtres-tableau.md](references/composant-filtres-tableau.md) (asset : [assets/table-filters.js](assets/table-filters.js)). Exemption possible via `data-filterable="off"` **et** `data-filterable-reason="…"` — sans motif, c'est un échec.

**Obligatoire** — Recherche sur les tableaux de données parcourus (≥ 8 lignes), qui **masque** les lignes non concordantes et se combine aux filtres de colonne — L4 « filtre, tri et recherche » (TF-3014) : [references/composant-recherche-tableau.md](references/composant-recherche-tableau.md) (asset : [assets/table-search.js](assets/table-search.js)). `find-in-page.js` surligne sans masquer : il ne tient pas cette règle sur un tableau. `oracle-filtres-tableau` (G14) joue la saisie dans un navigateur.

**Obligatoire** — Pliage sur les tableaux qui rendent une HIÉRARCHIE (plus de 8 lignes portant `data-niveau`, sur au moins deux niveaux) — L31 : [assets/table-arbre.js](assets/table-arbre.js) + [assets/table-arbre.css](assets/table-arbre.css). Marquage `data-arbre` sur la table, `data-cle` / `data-parent` / `data-niveau` sur les lignes ; chevron par ligne parente avec son **compte d'enfants**, guides d'indentation dérivés de la donnée (plus d'espaces insécables dans le texte), *Tout déplier* / *Tout replier*, compteur vivant. Tout montrer volontairement se déclare : `data-arbre="ouvert"`.

**Socle des trois** — [assets/visibilite-lignes.js](assets/visibilite-lignes.js) : la visibilité d'une ligne est la **disjonction** des attributs de masquage déclarés par TOUS les mécanismes, calculée à un seul endroit (TF-0953). Sans lui, chaque composant recalcule `hidden` depuis sa seule liste et écrase les autres — un produit avait dû poser un `MutationObserver` sur `hidden` puis déplier tout son arbre à chaque changement de filtre. Un composant qui masque **déclare** son attribut (`register`), il ne devine jamais ceux des autres.

**Optionnel** —

- Bibliothèque de composants chartés prêts à coller (KPI, badges de statut, barres de progression, légende, barre d'outils + compteur, tableau repliable en cartes, **onglets accessibles** `assets/tabs.js` — L16, **ligne de tableau dépliable** `assets/table-detail.js` — L17, **liste en accordéon** `assets/liste-accordeon.js` + `assets/liste-accordeon.css` — L43, composants.md § 18, gabarits de chapitre `.chap.lire`/`.chap.duo` — L2, **lecteur d'animation à scènes** `assets/scene-player.js` — composants.md § 17), validés par les oracles : [references/composants.md](references/composants.md).
- **Entonnoir de conversion** (composant 16, TF-1875) : une suite d'étapes décroissantes, l'effectif écrit une fois et la conversion d'une étape à la suivante : [references/composants.md](references/composants.md) § 16 (assets : [assets/entonnoir.css](assets/entonnoir.css), [assets/entonnoir.js](assets/entonnoir.js)).
- Recherche dans le document + compteur d'occurrences (pour catalogues/référentiels parcourus,
  insensible aux accents, viewer-only) : [references/composant-recherche.md](references/composant-recherche.md)
  (asset : [assets/find-in-page.js](assets/find-in-page.js)).

### Une copie d'un composant se POSE, elle ne se colle pas (TF-0784, 03/09/2026)

La règle A1 impose une page **autoportante** : un livrable qui charge un fichier voisin perd son
composant dès qu'il part par courriel. **Inliner un composant du socle est donc la règle**, pas
l'exception — et c'est exactement là qu'une copie se détache de sa source.

**Le fait payé.** `../digit-ai-schemas/assets/exemple-reference.html` portait une copie **manuelle**
de `assets/table-filters.js`, collée un jour où elle était juste. Le composant a été corrigé
**sept fois** (TF-0429/0430/0431 le 21/08 ; TF-0768/0769/0781/0782 le 02/09) : la copie n'a pas
bougé d'un octet. Elle triait encore « 1 000 » comme 1, rangeait les mois par ordre alphabétique
et privait de facette la colonne clé — **dans le même dépôt que les correctifs**. Un correctif ne
voyage pas tout seul, et rien ne disait qu'une copie existait.

**Le geste.** On entoure le bloc de ses marqueurs, puis on le laisse être posé :

```bash
node .claude/skills/digit-ai-page-html/scripts/embarquer-composants.mjs --constat   # écart ? exit 1
node .claude/skills/digit-ai-page-html/scripts/embarquer-composants.mjs --ecrire    # (re)pose les blocs
```

**Et depuis un produit, hors du dépôt des skills (TF-0890)** — c'est la porte qui manquait, et
son absence a coûté un **second poseur** : le module tuait le processus **à l'import** (son
analyse d'arguments s'exécutait au chargement, `exit 2` avant le premier appel) et `--ecrire` ne
parcourait que l'arbre des skills. Un produit a donc réimplémenté le format du bloc en Python —
marqueurs, échappement, empreinte — *exactement la classe de défaut que ce script existe pour
éliminer*. Le même code sert désormais des deux côtés :

```bash
node …/embarquer-composants.mjs --poser mon-livrable.html --composants table-filters.css,table-filters.js
node …/embarquer-composants.mjs --constat mon-livrable.html   # rejoue la parité sur CE fichier
```

`--poser` insère la feuille avant la fermeture de l'en-tête et le script avant celle du corps, et
remet à la source un bloc déjà marqué. Le module s'importe aussi sans rien exécuter :
`import { blocCanonique, poserComposants, confronterBlocs } from '…/embarquer-composants.mjs'`.

```html
<!-- COMPOSANT-EMBARQUE:DEBUT table-filters.js -->
<script data-composant="table-filters.js" data-empreinte="sha256:…">…</script>
<!-- COMPOSANT-EMBARQUE:FIN table-filters.js -->
```

Le script ne touche **que** les blocs déjà marqués — adopter une copie manuelle reste un geste
explicite. Seule transformation admise entre source et copie : l'échappement `</script` (RA-1).
La contrepartie CSS se pose de la même façon (`table-filters.css` dans un `<style>` marqué) ; la
page hôte n'a qu'à **aliaser** les jetons du socle qu'elle ne nomme pas comme lui.

**Le contrôle.** `../quality-oracles/scripts/oracle-parite-assets.mjs` balaie l'arborescence des
skills sans rien écrire (P1 déclaration · P2 empreinte · P3 parité octet · P4 exemption datée et
motivée) ; le self-test de `quality-oracles` le rejoue **sur le dépôt réel**, pour que le
troisième skill qui recopie un composant rougisse le banc au lieu de dériver en silence.

## Langue

Tout livrable et toute interaction en **français**.
