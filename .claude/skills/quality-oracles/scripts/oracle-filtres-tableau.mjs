#!/usr/bin/env node
/* Oracle — Filtres de colonne sur les tableaux de donnees (checklist G1-G6).
   Domaine : composants interactifs des pages HTML autonomes Digit-AI.
   Contrat : {oracle,domaine,artefact,verdict,findings[],non_juge[]} — exit 0 PASS / 1 FAIL / 2 INCONCLUSIF (usage) ou SKIP (saisie non jouee, G14).
   Regle : references/composant-filtres-tableau.md

   Portee du controle : le CABLAGE statique, et la SAISIE d'une recherche de tableau (G14, ci-dessous). Le reste du
   comportement d'execution (construction des panneaux, bascules Tous/Aucun, combinaison ET) exige un rendu
   navigateur et est declare en non_juge — le passer a render_page.py (V1-V7).

   TF-3014 (02/12/2026, Produit-82) — G14 : UNE RECHERCHE DE TABLEAU FILTRE, ET CELA SE JOUE. La regle L4 « filtre, tri
   et recherche » se disait tenue avec find-in-page.js, qui surligne sans masquer : sur une table de 45 lignes, la saisie
   d'un nom laissait 45 lignes sur 45 et affichait « 1 occurrence ». Aucun oracle ne saisissait une valeur puis ne
   comptait les lignes vues. Pour chaque couple (champ de recherche, table de 8 lignes de donnees ou plus que ce champ
   designe), l'oracle ouvre la page dans Chromium (scripts/lib/saisie_recherche_tableau.py, Playwright), compte les lignes
   vues, TAPE une valeur prise dans une ligne, recompte, EFFACE et recompte. Refuse : la saisie ne reduit pas les lignes
   vues (le champ surligne sans masquer), elle n'en laisse aucune alors que la valeur est dans une ligne, ou l'effacer ne
   rend pas toutes les lignes. Une table qui porte plusieurs recherches est jugee par chacune, a une exception : une
   recherche de document qui ne reduit pas (find-in-page sur toute la page) est dite, non refusee, quand une AUTRE
   recherche de la meme table masque correctement. Recherches reconnues par MARQUEUR : DigitAIFindInPage.init, champ
   `data-ts-for` (table-search.js), champ de saisie hors tableau dont aria-controls designe une table. Sans navigateur,
   une page qui porte un indice de recherche rend SKIP avec son motif (exit 2, comme oracle-a11y) : un PASS n'a pas joue
   la saisie. `--instance <url>` joue la page SERVIE a la place du fichier ; le fichier reste lu pour G1 a G13.

   TF-3027 (03/12/2026, Produit-82) — G14 RECONNAIT AUSSI UN CHAMP DE RECHERCHE SANS MARQUEUR. Le 02/12/2026, sur l'ecran
   /operateur/identites servi de 2 copies de Produit-82, G14 a rendu « aucune recherche de tableau reconnue — saisie non
   jouee » : le champ du produit est un `input type=search` pose au-dessus de la table, sans aucun des marqueurs ci-dessus ;
   le controle construit pour le retour de ce produit ne voyait pas son cas reel. Est desormais une recherche tout champ que
   le pan `controles` de forge-tests (forge_tests/adaptateurs/controles.py, `estRecherche`, a garder aligne) reconnait :
   `input[type=search]`, `role=searchbox`, ou un champ de texte dans un conteneur role=search, nomme `q`, ou dont l'id, le
   nom, l'indication, le libelle ou l'etiquette dit recherche, filtre, search ou query. RATTACHEMENT : la table qui le suit
   dans le conteneur le plus proche qui en porte au moins une ; une seule = rattache (« voisinage ») ; plusieurs = AMBIGU,
   dit au rapport et non joue, jamais choisi au hasard ; un champ de nav, d'en-tete ou de pied de page (recherche du site)
   n'est pas rattache. Le rapport dit, pour chaque couple joue, comment le champ a ete rattache (marqueur ou voisinage).
   LIMITE : une recherche qui ne se reconnait a aucun de ces signes (champ de texte sans nom ni libelle de recherche), ou
   dont la table n'est pas apres le champ dans le document, n'est pas vue (non_juge) ; une recherche globale posee hors
   nav, en-tete et pied de page au-dessus d'une page a une seule table y est rattachee (sortie : l'exception par chemin).

   TF-3040 (03/12/2026, Produit-82) — G14 JUGE UN ECRAN SERVI DERRIERE UNE CONNEXION, ET LA PAGE SERVIE DECIDE. Le 03/12/2026, G14
   rejoue sur /operateur/identites (derriere une connexion) n'a pu juger que le HTML enregistre : les scripts servis du
   produit ne s'y chargent pas, et la saisie a rendu « 25 lignes vues sur 25 », qui ne juge pas le produit. Trois gestes.
   (1) `--etat-session <fichier>` (avec --instance) : l'etat de stockage Playwright (`context.storage_state(path=...)` :
   cookies et stockage local) est charge dans le navigateur avant d'ouvrir l'ecran, comme render_page.py --etat-session.
   Le fichier est un SECRET : l'oracle ne l'ouvre pas, ne le copie pas au rapport et ne le journalise pas (le rapport dit
   seulement qu'un etat a ete charge) ; une instance NON LOCALE est refusee (une page distante est une donnee tierce, jamais
   authentifiee). (2) Avec --instance, le portillon ne lit plus le FICHIER : la page SERVIE decide, le navigateur est
   toujours lance, et un ecran servi sans recherche reconnue le DIT au rapport (avant, un fichier sans table ni signe de
   recherche rendait PASS sans jouer la page servie, sans le dire). (3) Une page qui n'est pas celle qu'on a demandee ne se
   juge pas : redirection vers la connexion (ou vers une autre adresse) ou reponse HTTP d'erreur rend SKIP « ecran non
   atteint », jamais PASS. LIMITE : un ecran qui affiche lui-meme une connexion a l'adresse demandee (sans redirection,
   HTTP 200) n'est pas reconnu comme tel ; une redirection que le script de la page fait plus de 300 ms apres le chargement
   n'est pas vue.

   TF-2905 (27/11/2026) : G3 suit `var|let|const x = document.getElementById('id')` ou `querySelector('#id')` jusqu'a init(x) ; le reste se dit en non_juge.

   TF-2618 (16/11/2026) : G2 (composant present) lit aussi les assets declares, comme G3 et G6 (voir `controler`).

   RS-1 (TF-0837, 05/09) : G3 (initialisation) et G6 (regle print) admettent desormais un
   asset DECLARE — <script src> / <link rel="stylesheet" href> resolu depuis le fichier
   audite — en plus du contenu inline. Une application dont la CSP est script-src 'self'
   (donc sans script inline ni nonce disponible) n'a plus a dupliquer l'init ou la regle
   print dans le document : la reference suffit, a condition que le fichier reference
   existe et porte reellement le motif — la seule presence d'un src/href ne suffit jamais
   (voir fixtures/filtres-rouge-cspexterne.html).

   TF-2296 (14/11/2026) — UNE PAGE SCELLEE N'A PLUS QU'UNE SORTIE : SON CHEMIN. La seule exemption d'avant,
   data-filterable="off" sur le tableau, MODIFIE la page, et une page scellee ne se modifie pas : son sceau de
   jugement (.jugement.json) voyage avec elle, un octet change la detache (cas du 09/11 : la maquette remise le
   15/08 garde G12 en FAIL sur « Gain /5 », 7 cellules composites sur 10). `references/exceptions-filtres-tableau.json`
   liste, par CHEMIN, les regles que l'oracle ne retient pas sur une page. Chaque entree porte `chemin`, `regles`,
   `date` et `motif` : une entree sans l'un des quatre est refusee (constat EX, bloquant sur la page qu'elle vise),
   pas appliquee. Sans entree pour le chemin, le refus reste ; une entree ne couvre que les regles qu'elle nomme ;
   chaque constat non retenu est DIT en non_juge (regle, date, motif, lieux), jamais tu, et une entree qui ne
   retient plus rien le dit aussi (elle est perimee). Le chemin d'une entree s'ecrit depuis la racine du depot qui
   garde la page (« output/... ») : il vaut pour tout chemin d'artefact qui se TERMINE par lui, a une frontiere de
   dossier. `--exceptions <fichier>` lit une autre liste (la recette).

   TF-2783 (22/11/2026) : les lignes `tr[data-detail]` et `tr[data-tf-empty]` du <tbody> ne sont ni comptees ni jugees, comme le
   composant les ecarte (`corps()` de table-filters.js) : G1 et G11 a G13 ne lisent que les lignes de donnees. */

import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePython } from './lib/python.mjs';

const LISTE_EXCEPTIONS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'references', 'exceptions-filtres-tableau.json');
const SAISIE = resolve(dirname(fileURLToPath(import.meta.url)), 'lib', 'saisie_recherche_tableau.py');
const SEUIL_LIGNES = 8;
/* TF-3014 : ce qui, dans la page ou ses assets declares, annonce une recherche de tableau — sans indice, aucun navigateur n'est lance. */
const INDICE_RECHERCHE = /DigitAIFindInPage|DigitAITableSearch|data-table-search|find-in-page\.js|table-search\.js|<input\b[^>]*\b(?:aria-controls|type\s*=\s*["']?search)/i;
/* TF-3027 : les signes d'un champ de recherche sans marqueur (liste du pan `controles` de forge-tests). Ce n'est qu'un
   PRE-FILTRE statique, pour ne pas lancer de navigateur sur une page sans champ de ce genre : le navigateur tranche. */
const MOTS_RECHERCHE = /(recherch|search|filtr|cherch|query)/i;
const OUT = { oracle: 'filtres-tableau', domaine: 'Composant filtres de tableau', artefact: null, verdict: 'INCONCLUSIF', findings: [], non_juge: [] };

const add = (regle, severite, message, ou) => OUT.findings.push({ regle, severite, message, ou });

/* ---------- exceptions par chemin (TF-2296) ---------- */

let EXCEPTIONS = [];

/* La liste absente est une liste vide ; illisible, elle ne se devine pas : l'oracle ne conclut pas (exit 2). */
function lireExceptions(fichier, explicite) {
  let brut;
  try { brut = readFileSync(fichier, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT' && !explicite) return []; throw new Error(`liste d'exceptions illisible (${fichier}) : ${e.message}`); }
  let liste;
  try { liste = JSON.parse(brut); } catch (e) { throw new Error(`liste d'exceptions illisible (${fichier}) : ${e.message}`); }
  if (!liste || !Array.isArray(liste.exceptions)) throw new Error(`liste d'exceptions sans tableau « exceptions » (${fichier})`);
  return liste.exceptions;
}

const enMinuscules = (s) => (process.platform === 'win32' ? s.toLowerCase() : s);
const cheminArtefact = (p) => enMinuscules(resolve(p).split(sep).join('/'));
const cheminEntree = (p) => enMinuscules(String(p).replace(/\\/g, '/').replace(/^\.?\//, ''));
const avecChemin = (e) => e && typeof e === 'object' && typeof e.chemin === 'string' && e.chemin.trim() !== '';
const vise = (e, artefact) => avecChemin(e) && (artefact === cheminEntree(e.chemin) || artefact.endsWith('/' + cheminEntree(e.chemin)));
/* Ce qui manque a une entree pour valoir : les regles (G<n>), la date (AAAA-MM-JJ), le motif. */
const manquesDEntree = (e) => [
  !(Array.isArray(e.regles) && e.regles.length && e.regles.every(r => /^G\d+$/.test(r))) && 'regles (une liste de G<n>)',
  !(typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date)) && 'date (AAAA-MM-JJ)',
  !(typeof e.motif === 'string' && e.motif.trim() !== '') && 'motif',
].filter(Boolean);

/* Retire des constats ceux que les entrees valides visant ce chemin ne retiennent pas, et le DIT. */
function appliquerExceptions(chemin) {
  const artefact = cheminArtefact(chemin);
  for (const e of EXCEPTIONS.filter(x => vise(x, artefact))) {
    const manques = manquesDEntree(e);
    if (manques.length) {
      add('EX', 'bloquant', `Exception de "${e.chemin}" sans ${manques.join(' ni ')} : une exception sans regles, sans date ou sans motif est un echec, pas une exception — elle se complete dans references/exceptions-filtres-tableau.json.`, 'exceptions-filtres-tableau.json');
      continue;
    }
    const retenus = OUT.findings.filter(f => e.regles.includes(f.regle));
    const identite = `Exception du ${e.date} sur ${e.chemin} (${e.regles.join(', ')})`;
    if (!retenus.length) { OUT.non_juge.push(`${identite} : aucun constat a ne pas retenir — l'entree est perimee, a retirer de references/exceptions-filtres-tableau.json.`); continue; }
    OUT.findings = OUT.findings.filter(f => !e.regles.includes(f.regle));
    OUT.non_juge.push(`${identite} — motif : ${e.motif} — ${retenus.length} constat(s) non retenu(s) : ${retenus.map(f => `${f.regle} (${f.ou})`).join(' ; ')}.`);
  }
  const sansChemin = EXCEPTIONS.filter(x => !avecChemin(x)).length;
  if (sansChemin) OUT.non_juge.push(`${sansChemin} entree(s) de la liste d'exceptions sans chemin : non appliquee(s).`);
}

/* ---------- extraction ---------- */

function attrs(balise) {
  const a = {};
  for (const m of balise.matchAll(/([\w-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[m[1].toLowerCase()] = m[3] ?? m[4] ?? '';
  for (const m of balise.matchAll(/(?:^|\s)([\w-]+)(?=\s|$|>)/g)) if (!(m[1].toLowerCase() in a) && m[1].toLowerCase() !== 'table') a[m[1].toLowerCase()] = '';
  return a;
}

function texte(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function tables(html) {
  const out = [];
  for (const m of html.matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi)) {
    const a = attrs(m[1]);
    const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead>/i.exec(m[2]);
    const tbody = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(m[2]);
    const ths = thead ? [...thead[1].matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/gi)].map(t => ({ attrs: attrs(t[1]), texte: texte(t[2]) })) : [];
    /* TF-2158 : les cellules BRUTES de chaque rangee d'en-tete (colonne i = cellule i de chaque rangee). */
    const rangeesEntete = thead ? [...thead[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map(r => [...r[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)].map(c => ({ attrs: attrs(c[1]), brut: c[2], texte: texte(c[2]) }))) : [];
    /* TF-2196 : la VALEUR DE FACETTE d'une cellule est `data-tf-valeur` quand elle existe (comme le composant,
       TF-2195), sinon son texte. `cellules` garde le marquage brut de chaque cellule du corps. */
    /* TF-2783 (22/11/2026) : le composant ne compte ni ne filtre une ligne `tr[data-detail]` (le depliant pleine
       largeur de la ligne qui la precede, TF-0175) ni la ligne d'etat vide `tr[data-tf-empty]` (TF-0430) : `corps()` de
       table-filters.js les ecarte. L'oracle les ecarte de meme, pour G1 et G11 a G13 : une page a 21 fiches depliables
       rendait G12 sur sa premiere colonne (21 cellules composites sur 42, toutes des `td colspan` de detail). */
    const rangees = tbody ? [...tbody[1].matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)]
      .filter(r => { const a = attrs(r[1]); return a['data-detail'] === undefined && a['data-tf-empty'] === undefined; })
      .map(r => [...r[2].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)].map(c => ({ attrs: attrs(c[1]), brut: c[2] }))) : [];
    const lignes = rangees.map(r => r.map(c => (c.attrs['data-tf-valeur'] !== undefined ? c.attrs['data-tf-valeur'].trim() : texte(c.brut))));
    out.push({ attrs: a, ths, rangeesEntete, lignes, cellules: rangees, ligne: html.slice(0, m.index).split('\n').length });
  }
  return out;
}

/* Colonne categorielle : valeurs repetees (cardinalite < nb lignes). */
function colonnesCategorielles(t) {
  const n = t.lignes.length, cols = [];
  const largeur = Math.max(0, ...t.lignes.map(l => l.length));
  for (let i = 0; i < largeur; i++) {
    const forcee = t.ths[i]?.attrs['data-filter-col'];
    if (forcee === 'off') continue;
    const distinctes = new Set(t.lignes.map(l => l[i] ?? ''));
    if (forcee !== undefined || (distinctes.size > 1 && distinctes.size < n)) cols.push(i);
  }
  return cols;
}

/* TF-2158 (lot Produit-86 20261104a, RP-7) — DEUX DEFAUTS D'ERGONOMIE QUE LE PORTEUR A VUS D'EMBLEE, apres
   une critique PASS et des filtres PASS : des filtres DOUBLES, et un filtre sur une colonne de 55 valeurs
   pour 3 etats. G1-G6 jugeaient le cablage, jamais l'USAGE du filtre.

   G10 — UNE COLONNE, UN SEUL CONTROLE DE FILTRE. Le composant pose une facette dans l'en-tete de CHAQUE
   colonne d'un tableau data-filterable, sauf `data-filter-col="off"`. Un second controle sur la meme colonne
   — une liste ou un champ DANS l'en-tete (autre cellule de la meme colonne, dans une rangee d'en-tete), ou
   un controle HORS du tableau qui le designe (aria-controls | data-table = id du tableau)
   et nomme la colonne (aria-label, name, data-col, data-colonne, ou son <label for>) —
   fait deux filtres pour une colonne. La sortie est l'une des deux : retirer le controle manuel, ou
   declarer la colonne hors facette (`data-filter-col="off"` + motif) quand le controle manuel est le bon.
   LIMITE DITE : un filtre pose par un script, sans controle dans le HTML source ou sans aria-controls /
   data-table vers l'id du tableau, n'est pas vu (non_juge).

   G11 — PAS DE FACETTE SUR UNE COLONNE AUX VALEURS PRESQUE TOUTES UNIQUES. Au-dela de 15 valeurs distinctes
   (la forme « recherche » du composant, references/composant-filtres-tableau.md G7) et quand au moins 90 %
   des lignes portent une valeur distincte, la facette est une liste de cases que personne ne parcourt. Le
   composant n'admet qu'une sortie, deja declaree : `data-filter-col="off"` + `data-filter-reason`. Les deux
   SEUILS (15 et 90 %) sont ceux de l'agent de TF-2158, non fondes sur une mesure du parc : le seul fait est
   le cas du porteur (55 valeurs). Sous 15 valeurs, TF-0782 s'applique : une colonne cle de 8 valeurs sur 8
   lignes GARDE sa facette. */
const SEUIL_VALEURS_UNIQUES = 15;
const PART_VALEURS_UNIQUES = 0.9;
/* G12 (TF-2196, Produit-86 RP-16 du 05/11/2026) — LE FILTRE SERT-IL A QUELQUE CHOSE ? Quatre PASS avaient
   couvert des filtres a une valeur par ligne (84 sur 84, 67 pour 3 agents) : l'oracle jugeait la PRESENCE du
   composant, pas l'UTILITE de ses valeurs. Une cellule COMPOSITE — au moins deux fragments de texte separes
   par du marquage (pastille + nom + reference) — donne au composant son texte entier pour valeur de facette,
   donc une valeur par ligne. Elle porte `data-tf-valeur` (TF-2195), ou sa colonne sort de la facette
   (`data-filter-col="off"` + motif). Une cellule a UN fragment (un badge « Clos ») n'est pas composite.
   G13 (avertissement) — autant de valeurs distinctes que de lignes dans une colonne facettee de 8 a 15 lignes
   (au-dela de 15, G11 refuse) : une facette qui ne regroupe rien. Le seuil de 8 est SEUIL_LIGNES. */
const fragmentsDeTexte = (brut) => brut.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/<[^>]*>/g, '\u0001').replace(/&nbsp;/g, ' ').split('\u0001').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
const estComposite = (brut) => fragmentsDeTexte(brut).length >= 2;
const TYPES_NON_FILTRE =/^(hidden|checkbox|radio|button|submit|reset|image|file)$/i;

const normaliser = (s) => texte(String(s ?? '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/* Un controle de saisie qui peut filtrer : select, champ de saisie (hors case, bouton, cache), role combobox. */
function controlesDeFiltre(htmlFragment) {
  const trouves = [];
  for (const m of htmlFragment.matchAll(/<select\b([^>]*)>/gi)) trouves.push({ balise: 'select', attrs: attrs(m[1]) });
  for (const m of htmlFragment.matchAll(/<input\b([^>]*)>/gi)) {
    const a = attrs(m[1]);
    /* TF-3005 : sur le DOM APRES execution du script, le panneau que le composant pose dans l'en-tete (div.tf-panel) porte son
       champ de recherche (input.tf-search) : c'est la facette elle-meme, pas un second controle. Ses cases (input.tf-opt) sont
       deja des cases a cocher. Un champ ou une liste ecrits a la main n'ont pas ces classes et restent comptes. */
    if (/(?:^|\s)tf-(?:search|opt)(?:\s|$)/.test(a.class || '')) continue;
    if (!TYPES_NON_FILTRE.test(a.type || 'text')) trouves.push({ balise: 'input', attrs: a });
  }
  for (const m of htmlFragment.matchAll(/<(?!select\b|input\b)[a-z]+\b([^>]*\brole\s*=\s*["']combobox["'][^>]*)>/gi)) trouves.push({ balise: 'combobox', attrs: attrs(m[1]) });
  return trouves;
}

/* Les controles HORS tableau qui designent la table `id` : { colonne (libelle normalise ou '') , balise }. */
function controlesExternes(html, id) {
  const hors = html.replace(/<table\b[\s\S]*?<\/table>/gi, '');
  const libelles = new Map();
  for (const m of hors.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) { const a = attrs(m[1]); if (a.for) libelles.set(a.for, texte(m[2])); }
  const out = [];
  for (const c of controlesDeFiltre(hors)) {
    const a = c.attrs;
    const vise = a['aria-controls'] ?? a['data-table'] ?? a['data-filtre-table'] ?? a['data-tf-table'];
    if (vise === undefined || vise.trim() !== id) continue;
    const nom = [a['aria-label'], a['data-col'], a['data-colonne'], a['name'], libelles.get(a.id)].find(v => v && v.trim());
    out.push({ colonne: nom ? normaliser(nom) : '', balise: c.balise });
  }
  return out;
}

/* RS-1 (TF-0837) : assets externes declares par le document (script src / link href
   stylesheet), lus depuis le dossier du fichier audite. Une URL distante (http/https)
   est hors de portee d'un controle statique local et n'est pas lue. Une reference dont
   le fichier n'existe pas sur disque est nommee dans non_juge, jamais silencieuse. */
function referencesExternes(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map(m => attrs(m[1])).filter(a => a.src).map(a => a.src);
  const styles = [...html.matchAll(/<link\b([^>]*)>/gi)].map(m => attrs(m[1])).filter(a => (a.rel || '').toLowerCase() === 'stylesheet' && a.href).map(a => a.href);
  return [...scripts, ...styles];
}

/* Un commentaire n'est pas du cablage : sans ce nettoyage, l'en-tete de doc de
   table-filters.js ("...la regle @media print du livrable doit reafficher
   tr[data-tf-hidden]...") satisferait G6 par sa seule PROSE sur toute page qui
   reference la librairie — constate en fixture rouge pendant le durcissement de RS-1. */
function sansCommentaires(texte) {
  return texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
}

/* RS-1 bis (TF-0837, 08/09) : DEUX formes de reference qu'une application SERVIE emploie
   ordinairement echappaient encore a RS-1, et leur effet etait exactement le defaut que
   RS-1 corrige — la page devait dupliquer l'init inline sous nonce. Mesure du 08/09 sur
   banc jetable : une page dont les assets sont declares « /assets/init.js » (forme
   racine-relative, celle d'une application servie depuis sa racine web) rendait G3 ET G6
   bloquants ; idem avec un suffixe de cache « init.js?v=3 ».
   RIEN N'EST ASSOUPLI : le fichier doit toujours EXISTER et porter reellement le motif hors
   commentaire. Seule sa LOCALISATION est corrigee. La racine du document n'est pas
   connaissable d'un controle statique sur fichier : une reference racine-relative est donc
   cherchee en REMONTANT depuis le dossier de la page, premiere resolution existante gagne.
   Sans resolution, la reference reste « manquante » et G3/G6 restent bloquants. */
const REMONTEE_MAX = 8;

function cheminsCandidats(dossier, url) {
  const propre = url.split('#')[0].split('?')[0];      // ancre et suffixe de cache-busting
  if (!propre) return [];
  if (!propre.startsWith('/')) return [resolve(dossier, propre)];
  const candidats = [];
  let courant = dossier;
  for (let i = 0; i <= REMONTEE_MAX; i++) {
    candidats.push(resolve(courant, '.' + propre));
    const parent = dirname(courant);
    if (parent === courant) break;                     // racine du systeme de fichiers
    courant = parent;
  }
  return candidats;
}

function corpusExterne(html, cheminPage) {
  if (!cheminPage) return { texte: '', lues: [], manquantes: [] };
  const dossier = dirname(cheminPage);
  const lues = [], manquantes = [];
  let texte = '';
  for (const url of referencesExternes(html)) {
    if (/^(https?:)?\/\//i.test(url)) continue;
    let contenu = null;
    for (const candidat of cheminsCandidats(dossier, url)) {
      try { contenu = readFileSync(candidat, 'utf8'); break; } catch { /* on tente le parent */ }
    }
    if (contenu === null) { manquantes.push(url); continue; }
    texte += '\n' + sansCommentaires(contenu);
    lues.push(url);
  }
  return { texte, lues, manquantes };
}

/* TF-2905 (27/11/2026, retour Produit-82 20261127c) — G3 SUIT UNE VARIABLE LOCALE JUSQU'A L'ID DU TABLEAU. Le fait :
   `var t = document.getElementById('t-detail'); DigitAITableFilters.init(t);` etait rendu « jamais initialise » alors que
   les facettes se construisaient : l'oracle ne lisait que l'id ecrit DANS l'appel init(). Il lit desormais l'affectation
   directe `var|let|const x = document.getElementById('id')` ou `document.querySelector('#id')`, puis l'appel
   `init(x)` / `init(x, options)`. RIEN N'EST ASSOUPLI : une variable qui designe un autre id, ou qu'aucune affectation
   ne rattache, ne vaut pas init() ; elle reste G3 et se DIT en non_juge. Hors portee (dit en non_juge, jamais devine) :
   une variable recue en parametre, tiree d'une liste (querySelectorAll, forEach), reaffectee, ou construite a partir
   d'une autre chaine que l'id litteral. */
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function variablesDuTableau(code, id) {
  const i = echapper(id);
  const motif = new RegExp(`\\b(?:var|let|const)\\s+([\\w$]+)\\s*=\\s*document\\s*\\.\\s*(?:getElementById\\s*\\(\\s*(["'])${i}\\2\\s*\\)|querySelector\\s*\\(\\s*(["'])#${i}\\3\\s*\\))`, 'g');
  return [...code.matchAll(motif)].map(m => m[1]);
}

function initParVariable(code, id) {
  return variablesDuTableau(code, id).some(v => new RegExp(`DigitAITableFilters\\s*\\.\\s*init\\s*\\(\\s*${echapper(v)}\\s*[,)]`).test(code));
}

/* Les arguments d'init() qui sont un identifiant nu : ce que l'oracle n'a pas su suivre quand G3 reste ouvert. */
function argumentsInitHorsPortee(code) {
  return [...new Set([...code.matchAll(/DigitAITableFilters\s*\.\s*init\s*\(\s*([A-Za-z_$][\w$]*)\s*[,)]/g)].map(m => m[1]))];
}

/* ---------- G14 : la saisie d'une recherche de tableau (TF-3014) ---------- */

/* TF-3027 : la page porte-t-elle un champ qui ressemble a une recherche, sans marqueur ? role=searchbox, champ de texte
   nomme q, dans un conteneur role=search, ou dont l'id, le nom, l'indication, le titre ou l'etiquette dit recherche. */
function porteChampDeRecherche(html) {
  const nu = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  if (/\brole\s*=\s*["']?searchbox/i.test(nu)) return true;
  const etiquettes = new Map();
  for (const m of nu.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) {
    const a = attrs(m[1]);
    if (a.for) etiquettes.set(a.for, texte(m[2]));
    if (/<input\b/i.test(m[2]) && MOTS_RECHERCHE.test(texte(m[2]))) return true;   // champ enveloppe par son etiquette
  }
  const dansRecherche = /\brole\s*=\s*["']?search\b|<search\b/i.test(nu);
  for (const m of nu.matchAll(/<input\b([^>]*)>/gi)) {
    const a = attrs(m[1]);
    const type = (a.type ?? '').toLowerCase();
    if (type === 'search') return true;
    if (type !== '' && type !== 'text') continue;
    if (dansRecherche || a.name === 'q') return true;
    if ([a.id, a.name, a.placeholder, a['aria-label'], a.title, etiquettes.get(a.id)].some(v => MOTS_RECHERCHE.test(v || ''))) return true;
  }
  return false;
}

/* TF-3040 : vrai quand la page demandee n'a pas ete atteinte (redirection, HTTP d'erreur) : le SKIP le dit, ce n'est pas un navigateur absent. */
let ECRAN_NON_ATTEINT = false;

/* Rend null quand la saisie a ete jouee (les constats sont poses), sinon le MOTIF pour lequel elle ne l'a pas ete.
   `etatSession` (TF-3040) : le chemin du fichier d'etat de stockage Playwright, passe tel quel au navigateur — jamais ouvert ici. */
function jouerSaisie(cible, etatSession) {
  const py = resolvePython();
  if (!py) return 'aucun interpreteur Python utilisable';
  const r = spawnSync(py[0], [...py.slice(1), SAISIE, cible, '--seuil', String(SEUIL_LIGNES), ...(etatSession ? ['--etat-session', etatSession] : [])], { encoding: 'utf8', timeout: 120000, env: { ...process.env, PYTHONUTF8: '1' } });
  let j = null;
  try { j = JSON.parse(r.stdout); } catch { /* sortie illisible : dit ci-dessous */ }
  if (!j) return `la saisie n'a rendu aucune mesure (exit ${r.status}${r.error ? ', ' + r.error.message : ''}${r.stderr ? ' : ' + r.stderr.split('\n').filter(Boolean).pop().slice(0, 160) : ''})`;
  if (j.non_atteint) { ECRAN_NON_ATTEINT = true; return j.non_atteint; }
  if (j.indisponible) return j.indisponible;

  if (instance) OUT.non_juge.push(etatSession
    ? "G14 (TF-3040) : la page SERVIE a ete jouee avec un etat de session charge dans le navigateur — le fichier d'etat n'est ni lu par l'oracle ni recopie ici (secret)."
    : "G14 (TF-3040) : la page SERVIE a ete jouee SANS etat de session — un ecran derriere une connexion se joue avec --etat-session <fichier>.");
  for (const n of j.notes || []) OUT.non_juge.push(`G14 (TF-3014) : ${n}`);
  if (!j.recherches) OUT.non_juge.push('G14 (TF-3014, TF-3027) : aucune recherche de tableau reconnue sur ' + (instance ? 'la page SERVIE (TF-3040 : le fichier ne decide pas)' : 'cette page') + ' — ni par marqueur (DigitAIFindInPage.init, champ data-ts-for, champ dont aria-controls designe une table), ni par voisinage (input[type=search], role=searchbox, ou champ de texte dont le nom, l\'etiquette ou l\'indication dit recherche, filtre, search ou query, avec une table qui le suit dans son conteneur) — saisie non jouee.');

  const parTable = new Map();
  for (const m of j.mesures || []) { if (!parTable.has(m.table)) parTable.set(m.table, []); parTable.get(m.table).push(m); }
  for (const [nom, ms] of parTable) {
    const bonne = (m) => m.apres < m.avant && m.apres >= 1 && m.retour === m.avant;
    const uneAutreBonne = ms.some(bonne);
    for (const m of ms) {
      const champ = `${m.champ} (${m.composant})`;
      const ou = `table ${nom}`;
      const saisie = `la saisie « ${m.valeur} », prise dans une ligne,`;
      if (m.apres >= m.avant) {
        if (uneAutreBonne) { OUT.non_juge.push(`G14 (TF-3014) : ${ou} : ${saisie} dans le champ ${champ} laisse ${m.apres} lignes sur ${m.avant} — recherche de document, dite et non refusee : une autre recherche de la meme table masque correctement.`); continue; }
        add('G14', 'bloquant', `Table ${nom} (${m.total} lignes) : ${saisie} dans le champ ${champ} laisse ${m.apres} lignes vues sur ${m.avant} — la recherche surligne sans masquer, elle ne filtre pas la table (L4 : « filtre, tri et recherche »). Geste : DigitAITableSearch.init(champ, table) du socle (assets/table-search.js, champ data-table-search="id-de-la-table"), qui masque les lignes et se combine aux filtres de colonne.`, ou);
      } else if (m.apres < 1) {
        add('G14', 'bloquant', `Table ${nom} (${m.total} lignes) : ${saisie} dans le champ ${champ} ne laisse AUCUNE ligne vue sur ${m.avant} — la recherche masque la ligne qui porte la valeur. Geste : comparer la saisie au texte de la ligne sans tenir compte de la casse ni des accents (DigitAITableSearch du socle).`, ou);
      } else if (m.retour !== m.avant) {
        add('G14', 'bloquant', `Table ${nom} (${m.total} lignes) : effacer la saisie « ${m.valeur} » du champ ${champ} laisse ${m.retour} lignes vues au lieu de ${m.avant} — une ligne masquee par la recherche ne revient pas. Geste : demasquer par l'arbitrage partage (DigitAIRowVisibility.demasquer, assets/visibilite-lignes.js) ou par DigitAITableSearch du socle.`, ou);
      }
    }
  }
  if (!parTable.size) { OUT.non_juge.push('G14 (TF-3014) : aucune saisie jouee sur cette page (motifs ci-dessus).'); return null; }
  /* TF-3027 : comment chaque champ joue a ete rattache a sa table (marqueur ou voisinage). */
  /* TF-3040 : les comptes de lignes vues (sans la valeur saisie, prise dans les donnees de la page) disent ce que la saisie a fait, PASS compris. */
  for (const m of j.mesures || []) OUT.non_juge.push(`G14 (TF-3027) : rattachement du champ ${m.champ} a la table ${m.table} — ${m.lien || 'non dit'} ; lignes vues : ${m.avant} avant la saisie, ${m.apres} apres, ${m.retour} apres l'effacement.`);
  OUT.non_juge.push(`G14 (TF-3014) : saisie jouee dans Chromium sur ${[...parTable.keys()].length} table(s) de ${SEUIL_LIGNES} lignes de donnees ou plus (${(j.mesures || []).length} couple(s) champ/table) — une valeur prise dans une ligne vue, tapee puis effacee ; la valeur est choisie par l'oracle, jamais par la page ; l'etat est celui de l'ouverture de la page ; les tables exemptees, sous le seuil ou non visibles a l'ouverture ne sont pas jouees (dit ci-dessus) ; une recherche sans marqueur n'est jouee que si le champ se reconnait a ce qu'il est (input[type=search], role=searchbox, nom ou libelle de recherche) et que la table qui le suit dans son conteneur est unique (TF-3027).`);
  return null;
}

/* ---------- controles ---------- */

function controler(html, chemin, instance) {
  OUT.artefact = chemin;

  const { texte: externe, lues, manquantes } = corpusExterne(html, chemin);
  const corpus = html + externe;

  /* TF-2618 (16/11/2026) : G2 lit le composant comme G3 et G6 lisent l'init et la regle print — dans le
     document ET dans les assets declares. Un portail qui assemble le composant dans actifs/portail.js
     (script src, hors commentaires) le porte : 6 pages de portail rendaient FAIL G2 alors que leurs tables
     portaient les filtres. Rien n'est assoupli : sans actif, ou avec un actif qui ne porte ni la definition
     (`DigitAITableFilters =`) ni une reference a table-filters.js, G2 reste bloquant. */
  const assetPresent = /<script[^>]+src\s*=\s*["'][^"']*table-filters\.js/i.test(html) || /DigitAITableFilters\s*=/.test(corpus) || /table-filters\.js/i.test(externe);
  const initAll = /DigitAITableFilters\s*\.\s*initAll\s*\(/.test(corpus);
  const printOk = /@media\s+print[\s\S]{0,600}?tr\s*\[\s*data-tf-hidden\s*\]/i.test(corpus);

  const toutes = tables(html);
  let enPerimetre = 0, exemptees = 0, filtrables = 0;

  for (const t of toutes) {
    const oue = `ligne ${t.ligne}`;
    const cols = colonnesCategorielles(t);
    const dansPerimetre = t.lignes.length >= SEUIL_LIGNES && cols.length > 0;
    const marque = t.attrs['data-filterable'];

    if (marque === 'off') {
      exemptees++;
      if (!t.attrs['data-filterable-reason']) add('G1', 'bloquant', 'Exemption data-filterable="off" sans data-filterable-reason : une exemption sans motif est un echec, pas une exemption.', oue);
      continue;
    }
    if (!dansPerimetre && marque === undefined) continue;

    if (dansPerimetre) enPerimetre++;
    if (marque === undefined) { add('G1', 'bloquant', `Tableau de ${t.lignes.length} lignes avec ${cols.length} colonne(s) categorielle(s) sans data-filterable ni exemption motivee.`, oue); continue; }

    filtrables++;
    const id = t.attrs['id'];

    if (!id) add('G4', 'bloquant', 'Tableau data-filterable sans attribut id : le composant ne peut ni etre initialise ni relie a son compteur.', oue);
    if (!t.ths.length) add('G4', 'bloquant', 'Tableau data-filterable sans <thead> porteur de <th> : prerequis du composant.', oue);

    /* G11 (TF-2158) : une facette sur une colonne aux valeurs presque toutes uniques. */
    const premiere = t.rangeesEntete[0] || [];
    for (let i = 0; i < premiere.length; i++) {
      if (premiere[i].attrs['data-filter-col'] === 'off') continue;
      const valeurs = t.lignes.map(l => l[i] ?? '');
      const distinctes = new Set(valeurs).size;
      if (valeurs.length >= SEUIL_LIGNES && distinctes > SEUIL_VALEURS_UNIQUES && distinctes / valeurs.length >= PART_VALEURS_UNIQUES) {
        add('G11', 'bloquant', `Colonne "${premiere[i].texte}" : ${distinctes} valeurs distinctes sur ${valeurs.length} lignes (${Math.round(100 * distinctes / valeurs.length)} %) — sa facette est une liste de ${distinctes} cases que personne ne parcourt. Geste : data-filter-col="off" avec data-filter-reason sur ce <th> (la recherche de page couvre l'identifiant), seule sortie du composant (G7).`, oue);
      }
    }

    /* G12 / G13 (TF-2196) : la valeur de facette est utile. */
    for (let i = 0; i < premiere.length; i++) {
      if (premiere[i].attrs['data-filter-col'] === 'off') continue;
      const cellules = t.cellules.map(r => r[i]).filter(Boolean);
      const composites = cellules.filter(c => c.attrs['data-tf-valeur'] === undefined && estComposite(c.brut));
      /* SEUIL POSE PAR L'AGENT (TF-2196), non fonde sur une mesure du parc : la moitie des cellules de la colonne.
         Mesure du 06/11 sur les 26 pages a data-filterable du depot : sans seuil, une page (digit-ai-schemas,
         exemple-reference) bascule PASS -> FAIL sur 5 colonnes de prose dont 1 a 3 cellules portent un <code> ;
         avec, aucune ; le cas du porteur (3 fragments dans CHAQUE cellule) est refuse dans les deux cas. */
      if (composites.length && composites.length * 2 >= cellules.length) {
        add('G12', 'bloquant', `Colonne "${premiere[i].texte}" : ${composites.length} cellule(s) composite(s) sur ${cellules.length} (plusieurs fragments de texte balises, par exemple "${fragmentsDeTexte(composites[0].brut).join(' | ').slice(0, 60)}") sans data-tf-valeur — le composant prend leur texte entier pour valeur de facette, soit une valeur par ligne. Geste : data-tf-valeur="<la valeur a filtrer>" sur chaque cellule, ou data-filter-col="off" avec data-filter-reason sur ce <th>.`, oue);
      }
      const valeurs = t.lignes.map(l => l[i] ?? '');
      const distinctes = new Set(valeurs).size;
      if (valeurs.length >= SEUIL_LIGNES && valeurs.length <= SEUIL_VALEURS_UNIQUES && distinctes === valeurs.length) {
        OUT.findings.push({ regle: 'G13', severite: 'avertissement', sev: 'warn', message: `Colonne "${premiere[i].texte}" : ${distinctes} valeurs distinctes pour ${valeurs.length} lignes — la facette ne regroupe rien. Si la colonne est une cle, la recherche de page suffit (data-filter-col="off" avec data-filter-reason) ; sinon declarer la valeur a filtrer (data-tf-valeur).`, ou: oue });
      }
    }

    if (!initAll && id) {
      const initCible = new RegExp(`DigitAITableFilters\\s*\\.\\s*init\\s*\\([^)]*${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(corpus)
        || initParVariable(sansCommentaires(corpus), id);
      if (!initCible) {
        add('G3', 'bloquant', `Tableau "${id}" jamais initialise : ni initAll(), ni init() le designant (document ou asset externe declare).`, oue);
        const horsPortee = argumentsInitHorsPortee(sansCommentaires(corpus));
        if (horsPortee.length) OUT.non_juge.push(`G3 (TF-2905) : init(${horsPortee.join('), init(')}) — l'argument est une variable que l'oracle n'a pas pu rattacher a l'id "${id}" par une affectation directe (var|let|const x = document.getElementById('${id}') ou document.querySelector('#${id}')) ; une variable passee par parametre, tiree d'une liste ou reaffectee n'est pas suivie.`);
      }
    }

    if (id) {
      const cpt = new RegExp(`<[^>]+data-tf-count-for\\s*=\\s*["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i').exec(html);
      if (!cpt) add('G5', 'bloquant', `Aucun compteur data-tf-count-for="${id}" : l'utilisateur ne peut pas savoir combien de lignes sont masquees.`, oue);
      else if (!/aria-live\s*=\s*["']polite["']/i.test(cpt[0])) add('G5', 'bloquant', `Compteur de "${id}" sans aria-live="polite" : le changement n'est pas annonce aux lecteurs d'ecran.`, oue);
    }
  }

  /* G10 (TF-2158) : une colonne, un seul controle de filtre. Jugee sur TOUT tableau portant un controle manuel
     ou une facette du composant — un tableau exempte (data-filterable="off") n'a pas de facette, mais deux
     controles manuels sur la meme colonne restent un doublon. */
  for (const t of toutes) {
    const premiere = t.rangeesEntete[0] || [];
    const id = t.attrs['id'];
    const facette = t.attrs['data-filterable'] !== undefined && t.attrs['data-filterable'] !== 'off';
    const externes = id ? controlesExternes(html, id) : [];
    premiere.forEach((cellule, i) => {
      const manuels = [];
      for (const rangee of t.rangeesEntete) if (rangee[i]) manuels.push(...controlesDeFiltre(rangee[i].brut).map(c => ({ ...c, lieu: "dans l'en-tete" })));
      const libelle = normaliser(cellule.texte);
      if (libelle) for (const c of externes) if (c.colonne === libelle) manuels.push({ ...c, lieu: 'hors du tableau' });
      const composant = facette && cellule.attrs['data-filter-col'] !== 'off' ? 1 : 0;
      if (composant + manuels.length >= 2) {
        add('G10', 'bloquant', `Colonne "${cellule.texte}"${id ? ` du tableau "${id}"` : ''} : ${composant + manuels.length} controles de filtre pour une seule colonne (${[composant ? 'la facette du composant' : null, ...manuels.map(c => `un ${c.balise} ${c.lieu}`)].filter(Boolean).join(' + ')}). Geste : retirer le controle manuel, ou declarer la colonne hors facette (data-filter-col="off" avec data-filter-reason) quand c'est le controle manuel qui est le bon.`, `ligne ${t.ligne}`);
      }
    });
  }

  if (filtrables > 0 && !assetPresent) add('G2', 'bloquant', 'Aucune reference a table-filters.js ni a DigitAITableFilters : le composant est declare mais absent.', 'document');
  if (filtrables > 0 && !printOk) add('G6', 'bloquant', 'Aucune regle @media print reaffichant tr[data-tf-hidden] (document ou asset externe declare) : un PDF exporte apres filtrage sortirait tronque.', 'document');

  OUT.non_juge.push('Comportement d\'execution : construction des panneaux, bascules Tous/Aucun, recherche accent-insensible du panneau, combinaison ET entre colonnes — exige un rendu navigateur (render_page.py) ; seule la saisie d\'une recherche de tableau se joue ici (G14, TF-3014).');
  OUT.non_juge.push("G3 (TF-2905) : l'initialisation se lit dans l'appel init() qui nomme l'id, ou dans init(x) quand une affectation directe (var|let|const x = document.getElementById('id') ou document.querySelector('#id')) rattache x a l'id — une variable recue en parametre, tiree d'une liste ou reaffectee n'est pas suivie.");
  OUT.non_juge.push('Pertinence des colonnes retenues comme categorielles : heuristique de cardinalite, non validee metier.');
  OUT.non_juge.push(`G10 (TF-2158) : seuls les controles ECRITS dans le HTML source sont vus (liste ou champ dans l'en-tete, ou controle hors tableau qui porte aria-controls / data-table = id du tableau ET nomme la colonne) — un filtre pose par un script, une tuile KPI (data-kpi-table) ou un controle qui ne designe pas le tableau ne sont pas comptes.`);
  OUT.non_juge.push(`ETAT DE LA PAGE JUGEE (TF-3005) : l'oracle juge le fichier qu'on lui donne ; sa reference est le HTML SOURCE, avant tout script. Joue sur un DOM APRES execution (page enregistree depuis le navigateur), le panneau que le composant a pose dans l'en-tete (input.tf-search et input.tf-opt de div.tf-panel) ne compte pas pour un second controle de G10 ; un champ ou une liste ecrits a la main restent comptes.`);
  OUT.non_juge.push(`G11 (TF-2158) : seuils de ${SEUIL_VALEURS_UNIQUES} valeurs distinctes et de ${Math.round(PART_VALEURS_UNIQUES * 100)} % de lignes distinctes — poses par l'agent de TF-2158, non fondes sur une mesure du parc ; seules les lignes du premier <tbody> sont comptees.`);
  OUT.non_juge.push(`G12/G13 (TF-2196) : G12 refuse une colonne dont la moitie au moins des cellules sont composites (seuil pose par l'agent) ; une cellule est composite quand elle porte au moins deux fragments de texte separes par du marquage — un script qui remplit les cellules apres le chargement n'est pas vu ; G13 s'arrete a ${SEUIL_VALEURS_UNIQUES} lignes (au-dela, G11 refuse) et signale une valeur par ligne, pas la pertinence d'un regroupement.`);
  if (exemptees) OUT.non_juge.push(`${exemptees} tableau(x) exempte(s) par data-filterable="off" — non juge(s).`);
  if (lues.length) OUT.non_juge.push(`Assets externes lus pour G2/G3/G6 (RS-1, TF-2618) : ${lues.join(', ')}.`);
  if (manquantes.length) OUT.non_juge.push(`Assets externes references mais illisibles depuis le dossier de la page — G2/G3/G6 juges sans leur contenu : ${manquantes.join(', ')}.`);

  /* TF-3014 : la saisie d'une recherche de tableau se JOUE (G14), avant les exceptions par chemin qui peuvent la retenir. */
  let saisieNonJouee = null;
  /* TF-3040 : avec --instance, la page SERVIE decide — le portillon (une table et un signe de recherche dans le fichier) ne
     sert qu'a eviter de lancer un navigateur sur un FICHIER sans recherche ; un fichier enregistre n'est pas la page servie. */
  if (instance) saisieNonJouee = jouerSaisie(instance, etatSession);
  else if (/<table\b/i.test(html) && (INDICE_RECHERCHE.test(corpus) || porteChampDeRecherche(html))) saisieNonJouee = jouerSaisie(chemin, null);

  /* TF-2296 : une page scellee ne se modifie pas — ses exceptions se lisent par chemin, avant le verdict. */
  appliquerExceptions(chemin);

  /* Un bloquant prime sur tout : un PASS portant un finding bloquant serait un oracle qui ment
     (cas des exemptions non motivees, qui sortent de la boucle avant les compteurs). */
  const bloquants = OUT.findings.filter(f => f.severite === 'bloquant').length;
  if (bloquants) OUT.verdict = 'FAIL';
  else if (saisieNonJouee) {
    /* Un PASS qui n'a pas joue la saisie annoncerait une recherche juste qu'aucun navigateur n'a vue (TF-3014). */
    OUT.verdict = 'SKIP';
    if (ECRAN_NON_ATTEINT) {
      /* TF-3040 : la page demandee n'a pas ete atteinte — le motif est celui de la mesure, pas d'un navigateur absent. */
      OUT.motif = saisieNonJouee;
      OUT.non_juge.push(`G14 (TF-3040) : saisie NON JOUEE — ${saisieNonJouee}. Le cablage statique (G1 a G13, lu sur le fichier) ne rend aucun constat bloquant, mais l'ecran demande n'a pas ete vu : le verdict reste SKIP, jamais PASS.`);
    } else {
      OUT.motif = `la page porte une recherche de tableau et sa saisie n'a pas pu etre jouee : ${saisieNonJouee}`;
      OUT.non_juge.push(`G14 (TF-3014) : saisie NON JOUEE — ${saisieNonJouee}. Le cablage statique (G1 a G13) ne rend aucun constat bloquant ; rejouer l'oracle sur un poste ou Playwright et Chromium sont installes.`);
    }
  }
  else if (enPerimetre === 0 && filtrables === 0) { OUT.verdict = 'PASS'; OUT.non_juge.push('Aucun tableau en perimetre (seuil : >= 8 lignes et >= 1 colonne categorielle).'); }
  else OUT.verdict = 'PASS';

  return OUT.verdict === 'PASS' ? 0 : (OUT.verdict === 'FAIL' ? 1 : 2);
}

/* ---------- entree ---------- */

const argv = process.argv.slice(2);
const ie = argv.indexOf('--exceptions');
const listeExplicite = ie >= 0 ? argv.splice(ie, 2)[1] : null;
const ii = argv.indexOf('--instance');
const instance = ii >= 0 ? argv.splice(ii, 2)[1] : null;
/* TF-3040 : l'etat de session (secret) n'est ouvert nulle part ici — on verifie qu'il existe, que l'instance est servie et LOCALE. */
const ie2 = argv.indexOf('--etat-session');
const etatSession = ie2 >= 0 ? (argv.splice(ie2, 2)[1] ?? '') : null;
const chemin = argv[0];
const HOTES_LOCAUX = ['localhost', '127.0.0.1', '::1', '[::1]'];
function refusSession() {
  if (etatSession === null) return null;
  if (!instance) return '--etat-session n\'a de sens que sur une INSTANCE SERVIE : ajouter --instance <url http(s) locale> (un fichier ouvert en file:// n\'a pas de session)';
  let hote = '';
  try { hote = new URL(instance).hostname.toLowerCase(); } catch { /* adresse illisible : refusee ci-dessous */ }
  if (!HOTES_LOCAUX.includes(hote)) return `--etat-session refuse sur une origine NON LOCALE (${hote || 'adresse illisible'}) : une page distante est une donnee tierce, lue, jamais authentifiee — servir l'application en local et rejouer`;
  let estFichier = false;
  try { estFichier = etatSession !== '' && statSync(etatSession).isFile(); } catch { /* absent */ }
  if (!estFichier) return 'etat de session introuvable : le fichier donne a --etat-session n\'existe pas (l\'enregistrer par la connexion du produit, Playwright : context.storage_state(path=...))';
  return null;
}
const refus = refusSession();
if (!chemin || (ii >= 0 && !/^https?:\/\//i.test(instance || '')) || refus) { OUT.verdict = 'INCONCLUSIF'; add('—', 'bloquant', refus ? `Usage : ${refus}` : 'Usage : node oracle-filtres-tableau.mjs <page.html> [--exceptions <liste.json>] [--instance <url http(s) de la page servie> [--etat-session <etat de stockage Playwright, secret>]]', 'cli'); console.log(JSON.stringify(OUT, null, 2)); process.exit(2); }

let code = 2;
try { EXCEPTIONS = lireExceptions(listeExplicite ? resolve(listeExplicite) : LISTE_EXCEPTIONS, listeExplicite !== null); code = controler(readFileSync(chemin, 'utf8'), chemin, instance); }
catch (e) { OUT.verdict = 'INCONCLUSIF'; add('—', 'bloquant', `Lecture impossible : ${e.message}`, chemin); code = 2; }

console.log(JSON.stringify(OUT, null, 2));
process.exit(code);
