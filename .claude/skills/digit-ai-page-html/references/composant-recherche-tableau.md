# Composant — Recherche d'un tableau (elle masque les lignes)

Composant **obligatoire** du socle pour tout tableau de données parcouru (règle L4 : « filtre, tri et
**recherche** »). Une saisie dans le champ retire de la vue les lignes qui ne correspondent pas ; le
compteur dit combien il en reste ; effacer la saisie les rend. La recherche se **combine** aux filtres
de colonne : une ligne est vue quand la recherche ET les filtres la laissent voir.

Asset : [`assets/table-search.js`](../assets/table-search.js) (JS seul, aucune feuille). Il s'embarque
avec [`assets/visibilite-lignes.js`](../assets/visibilite-lignes.js) et
[`assets/table-filters.js`](../assets/table-filters.js) (références
[composant-filtres-tableau.md](composant-filtres-tableau.md)).

## Pourquoi un composant à part de la recherche de document

Le 02/12/2026, un produit (Produit-82, TF-3014) a remonté que la règle L4 se disait tenue avec
`find-in-page.js`, qui **surligne sans masquer**. Chez lui, 10 tables portaient ce champ. Sur une
table de 45 lignes, la saisie d'un nom laissait 45 lignes sur 45 et affichait « 1 occurrence » : le
porteur a jugé la recherche cassée. Aucun oracle ne saisissait une valeur puis ne comptait les lignes
vues, et `render_page.py --etats-ouverts` remplit la recherche avec « a » pour mesurer la mise en
page seulement.

| Composant | Fait | Pour |
|---|---|---|
| `find-in-page.js` ([composant-recherche.md](composant-recherche.md)) | surligne les occurrences d'un conteneur et les compte | un document parcouru (catalogue, référentiel, fiche) |
| `table-search.js` (ce fichier) | **masque** les lignes qui ne correspondent pas, et compte les lignes vues | un tableau de données |

Un tableau de 8 lignes ou plus se cherche avec `table-search.js`. `find-in-page.js` peut rester sur la
même page pour le texte courant : l'oracle `oracle-filtres-tableau` (G14) juge chaque table sur la
recherche qui la masque, et dit celle du document sans la refuser.

## Câblage

```html
<label for="rech">Rechercher un agent</label>
<input id="rech" type="search" data-table-search="agents" autocomplete="off">

<table id="agents" data-filterable> … </table>
<div class="tf-count" data-tf-count-for="agents" aria-live="polite"></div>

<script src="visibilite-lignes.js"></script>
<script src="table-filters.js"></script>
<script src="table-search.js"></script>
<script>
  DigitAITableFilters.initAll(document);
  DigitAITableSearch.initAll(document);
</script>
```

`DigitAITableSearch.init(champ, table [, { compteur }])` câble un couple à la main et rend
`{ appliquer, effacer, requete, detruire }`. L'ordre d'initialisation entre ce composant et celui des
filtres est indifférent. Règle d'impression du livrable (viewer-only : le JS ne s'exécute pas à
l'export PDF, les lignes masquées doivent y revenir) :

```css
@media print { tr[hidden], tr[data-rech-cache] { display: table-row !important; } }
```

## Comportement

- **Casse et accents ignorés** : `eleonore` trouve `Éléonore`. **Plusieurs mots se lisent ET** :
  `caron hugo` trouve `Hugo Caron`.
- **Le texte d'une commande ne se cherche pas** : le libellé d'un `<button>`, d'un `<select>`, d'une
  `<option>` ou d'un `<label>` d'une ligne n'entre pas dans le texte comparé (même règle que
  `find-in-page.js`, TF-3014). Chercher « ouvrir » ne trouve pas toutes les lignes qui portent un
  bouton « Ouvrir ».
- **Un même champ peut servir `find-in-page.js` et plusieurs tables** : `find-in-page.js` surligne
  le document pendant que `DigitAITableSearch.init(champ, table)` masque les lignes de chaque table
  (une fois par table). Le champ publie alors la liste des identifiants dans `data-ts-for`
  (`"agents agents2"`). Les nœuds texte d'une même cellule se collent avant la comparaison : un
  surlignage coupe « Hugo » en « Hug » et « o », et la cellule reste trouvable (c'est le cas du plan
  rendu par `plan-d-amelioration`).
- **Lignes ignorées** : `tr[data-detail]` (le dépliant suit sa ligne mère) et `tr[data-tf-empty]`
  (l'état vide du composant de filtres) ne sont pas des données.
- **Masquage** : une ligne qui ne correspond pas porte `data-rech-cache` (l'attribut que
  `kpi-filter.js` connaît déjà sous le nom de « recherche »), et son masquage passe par l'arbitrage
  partagé `visibilite-lignes.js` : `tr.hidden` est la disjonction de TOUS les attributs déclarés
  (recherche, filtres de colonne, tuiles KPI, pliage d'arbre). Sans l'arbitrage chargé, la ligne
  reçoit `hidden` : la recherche masque et démasque encore.
- **Effacer** rend les lignes que la recherche masquait, jamais celles qu'un filtre de colonne masque
  encore (mesuré : 30 lignes avec « hors Nord » actif, pas 45).
- **Compteur** : « 4 lignes sur 45 ». Quand le tableau porte le composant de filtres, c'est son compteur
  `data-tf-count-for` (`aria-live="polite"`, G5) : la recherche lui redonne la main et il recompte avec
  la disjonction. Sans lui, l'élément `data-ts-count-for="<id>"` ou `opts.compteur`, en `aria-live`.
- **« Tout réafficher »** de l'état vide du composant de filtres (« Aucune ligne ne correspond aux
  filtres ») vide aussi la saisie, sinon il proposerait un bouton sans effet.
- **Marques lisibles** : le champ publie `data-ts-for="<id de la table>"` et la table
  `data-ts-ready="1"` ; c'est ce que lit `oracle-filtres-tableau` (G14) pour savoir que cette table
  porte une recherche.

## Ce que l'oracle juge, et ce qu'il ne juge pas

`oracle-filtres-tableau.mjs` (skill `quality-oracles`) joue **G14** dans Chromium : pour chaque couple
(champ de recherche, table de 8 lignes de données ou plus que ce champ désigne), il compte les lignes
vues, **tape** une valeur prise dans une ligne, recompte, **efface** et recompte. Il refuse : une saisie
qui ne réduit pas les lignes vues (la recherche surligne sans masquer), une saisie qui n'en laisse
aucune alors que la valeur est dans une ligne, un effacement qui ne les rend pas toutes.

```
node <skills>/quality-oracles/scripts/oracle-filtres-tableau.mjs <page.html> [--instance <url de la page servie> [--etat-session <état de stockage Playwright>]]
```

Avec `--instance`, la page SERVIE (adresse `http(s)`) se joue à la place du fichier ; le fichier reste
lu pour G1 à G13. Un écran derrière une connexion se joue avec `--etat-session` (voir plus bas). Sans navigateur (Playwright et Chromium), une page qui porte une recherche rend `SKIP`
avec son motif : un PASS n'aurait pas joué la saisie. Recherches reconnues par marqueur :
`DigitAIFindInPage.init`, un champ `data-ts-for` et un champ hors tableau dont `aria-controls` désigne
une table. Les tables exemptées (`data-filterable="off"`), sous le seuil de 8 lignes de L4 ou non
visibles à l'ouverture ne sont pas jouées, et le disent.

### Un champ sans marqueur est reconnu à ce qu'il est (TF-3027, 03/12/2026)

Le 02/12/2026, G14 a rendu « aucune recherche de tableau reconnue » sur l'écran d'identités de
Produit-82 : son champ est un `input type=search` posé au-dessus de la table, sans aucun marqueur du
socle. G14 reconnaît donc aussi un champ qui se dit recherche : `input[type=search]`, `role=searchbox`,
ou un champ de texte placé dans un conteneur `role=search`, nommé `q`, ou dont l'id, le nom,
l'indication, le titre ou l'étiquette dit recherche, filtre, search ou query. La liste est celle du pan
`controles` de forge-tests (`forge_tests/adaptateurs/controles.py`, `estRecherche`) : les deux se
tiennent alignées.

Son rattachement à une table suit le voisinage : G14 remonte du champ jusqu'au conteneur le plus
proche qui porte au moins une table placée après lui dans le document.

- une seule table : le champ lui est rattaché, et le rapport écrit « voisinage » avec le conteneur ;
- plusieurs tables : le rattachement est **ambigu**, G14 le dit au `non_juge` et ne joue pas la saisie,
  plutôt que de choisir. Le geste qui lève le doute est de déclarer la cible, `data-ts-for="<id>"`
  (`DigitAITableSearch`) ou `aria-controls="<id>"` sur le champ ;
- un champ dans `nav`, `header` de page, `footer` ou `role=navigation` est la recherche du site, pas
  d'une table : il n'est pas rattaché.

Pour chaque couple joué, le rapport dit comment le champ a été rattaché, par marqueur ou par voisinage.

**Limite.** Un champ de texte sans nom ni étiquette de recherche, ou dont la table précède le champ
dans le document, n'est pas vu. Une recherche globale posée hors de `nav` et d'`header` au-dessus d'une
page à une seule table lui est rattachée : si elle ne filtre pas cette table, G14 la refuse, et la
sortie est l'exception par chemin (`references/exceptions-filtres-tableau.json` de `quality-oracles`).
Un champ reconnu qui ne peut pas être rempli (lecture seule, élément non éditable) se dit au
`non_juge`, il ne fait pas tomber les autres.

### Un écran derrière une connexion se joue connecté (TF-3040, 03/12/2026)

Le 03/12/2026, G14 rejoué sur l'écran `/operateur/identites` de Produit-82, derrière une connexion, n'a
pu juger que le HTML enregistré : les scripts servis du produit ne s'y chargent pas, et la saisie a
rendu « 25 lignes vues sur 25 », qui ne juge pas le produit. Trois gestes en découlent.

- **`--etat-session <fichier>`**, avec `--instance` : l'état de stockage Playwright (cookies et stockage
  local, enregistré par `context.storage_state(path=...)` dans le script de connexion du produit) est
  chargé dans le navigateur avant d'ouvrir l'écran. Le fichier est un secret : l'oracle ne l'ouvre pas,
  ne le copie pas au rapport, ne le journalise pas, et le motif d'un refus du navigateur ne cite rien
  de son contenu. Une instance non locale (hors `localhost`, `127.0.0.1`, `::1`) est refusée : une page
  distante est une donnée tierce, jamais authentifiée.
- **La page servie décide.** Avec `--instance`, le fichier ne sert plus de portillon : le navigateur est
  toujours lancé, et un écran servi où aucune recherche n'est reconnue le dit au rapport (avant, un
  fichier sans table ni signe de recherche rendait PASS sans jouer la page servie, et sans le dire).
- **Une page qui n'est pas celle qu'on a demandée ne se juge pas.** Une redirection vers la connexion
  (adresse qui dit connexion, ou page à champ mot de passe) ou vers une autre vue, ou une réponse HTTP
  d'erreur, rend `SKIP` « écran non atteint » avec l'adresse atteinte (hôte et chemin, jamais la requête),
  jamais PASS. Joué avec un état que le serveur refuse, le motif dit « session expirée ou refusée ».

Le rapport d'un couple joué dit les lignes vues avant la saisie, après, et après l'effacement.

**Limite.** Un écran qui affiche lui-même sa connexion à l'adresse demandée (HTTP 200, sans redirection),
ou une redirection que le script de la page déclenche plus de 300 ms après le chargement, n'est pas
reconnu comme écran non atteint.

## Recette

`run_recherche_tableau` de `scripts/self_test.py`, sur `fixtures/tf-recherche-tableau.html` (45 lignes,
l'asset réel chargé dans Chromium) : la saisie (45 → 1, casse, accents, ordre des mots, bouton non
cherché, effacement), la combinaison avec un filtre de colonne dans les deux ordres, « Tout réafficher »,
le repli sans arbitrage, `detruire()`, et le témoin `__effacerNaif()` (sens rouge : un effacement sans
arbitrage rendrait 45 lignes au lieu de 30). Côté oracle, la paire `filtres-recherche-rouge.html` /
`filtres-recherche-verte.html` du banc de `quality-oracles` (la rouge : 45 lignes sur 45 après la saisie),
et la paire `filtres-recherche-voisine-rouge.html` / `filtres-recherche-voisine-verte.html` pour un champ
sans marqueur (TF-3027 : 45 sur 45 après la saisie, contre 1 sur 45 puis 45 à l'effacement). Pour un
écran protégé, le self-test de `quality-oracles` lance un serveur local (cookie de session, 302 vers la
connexion) et joue la rouge et la verte sans puis avec `--etat-session` (TF-3040).
