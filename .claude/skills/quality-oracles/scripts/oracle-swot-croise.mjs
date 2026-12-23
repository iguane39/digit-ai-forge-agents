#!/usr/bin/env node
// oracle-swot-croise — Domaine « SWOT croisé et sa liste d'actions (matrice en Markdown) ».
// Standard §3 : déterministe, checklist canonique, artefact réel, non_juge déclaré,
// sortie localisante, autoportant, prouvé par fixtures.
//
// Né le 23/12/2026 du diagnostic « SWOT Actions de la Factory » du pilot (mandat du porteur du 22/12/2026,
// prompt `output/04-plans/Digit-AI - Prompt - SWOT Actions de la Factory - 20261222g.md`, étape 1). Le fait :
// un SWOT croisé tient par ses liens (une entrée cite une mesure, une stratégie croise un facteur interne et
// un facteur externe, une action sert une stratégie), et aucun oracle du registre ne les jugeait : la revue
// L99 du prompt a compté ce manque parmi ses défauts majeurs. Un lien qu'on relit à l'œil se perd dès que la
// matrice dépasse 3 entrées par case.
//
// LA FORME LUE (une matrice sur le principe de la matrice TOWS, en un tableau Markdown de 3 lignes sur 3 colonnes) :
//   · la case du coin nomme « Facteurs internes » et « Facteurs externes » ; les 2 autres en-têtes s'ouvrent par
//     « Forces (S) » et « Faiblesses (W) » ; les 2 lignes s'ouvrent par « Opportunités (O) » et « Menaces (T) » ;
//     les 4 cases du croisement par « Stratégies S-O », « Stratégies W-O », « Stratégies S-T », « Stratégies W-T » ;
//   · dans une case, les entrées se suivent, séparées par `<br>` : `S1 — texte (M-01, M-02)` pour une entrée,
//     `SO.1 — phrase (S1, S2 × O1)` pour une stratégie ;
//   · une entrée de trop pour la matrice vit sous un titre qui contient « hors matrice », en puce : `- S8 — texte (M-09)` ;
//   · une faiblesse ou une menace sans stratégie se dit en puce : `- T3 — acceptée, sans action : raison` ;
//   · le tableau des mesures a une première colonne d'identifiants `M-nn` et des colonnes Valeur, Unité, Date, Source ;
//   · le tableau des actions a une première colonne d'identifiants `ACT-nn` et les colonnes de la règle K10.
//
// CHECKLIST CANONIQUE :
//   K1  la matrice existe et porte ses 9 cases dans l'ordre, chaque famille 1 à N entrées (N = 7, `--max-entrees`),
//       chaque croisement au moins 1 stratégie, chaque entrée dans la case de sa famille.
//   K2  dans chaque famille (matrice et hors matrice), chaque croisement et la liste des actions, les numéros
//       sont uniques et se suivent depuis 1.
//   K3  chaque entrée S, W, O, T cite au moins une mesure, et toute mesure citée existe au tableau des mesures.
//   K4  chaque stratégie cite au moins un facteur de chacune des 2 familles qu'elle croise, et ces facteurs existent.
//   K5  le tableau des actions existe ; chaque action cite au moins une stratégie qui existe ; chaque stratégie
//       est servie par au moins une action.
//   K6  chaque faiblesse et chaque menace est citée par une stratégie, ou dite « acceptée, sans action » avec sa raison.
//   K7  le tableau des mesures existe ; chaque mesure porte valeur, unité, date et source ; une mesure « non mesuré »
//       nomme le capteur qui manque.
//   K8  aucun identifiant orphelin : tout `M-nn`, `ACT-nn` ou `SO.n`, `WO.n`, `ST.n`, `WT.n` écrit dans le document existe.
//   K9  budget de mots : ouverture (première section) de 60 mots et 3 phrases au plus, entrée de 12 mots au plus,
//       action de 25 mots au plus (`--mots-ouverture`, `--mots-entree`, `--mots-action`).
//   K10 chaque action porte toutes ses colonnes remplies (action, type, cible, stratégie, gain, effort, score, qui
//       décide, preuve de fin, registre) ; le type est du jeu fermé ; le registre vaut `TF-nnnn` ou `neuve` ; le score
//       s'écrit « gain G × preuve P ÷ effort E = V » avec V = G × P ÷ E, G et P de 1 à 5, E de 1 à 3. Un sujet déjà au
//       registre garde son score : effort 4 admis, et valeur admise à moins de 1 de la formule (le registre l'a parfois tronquée).
//
// Usage : node oracle-swot-croise.mjs <document.md> [--max-entrees 7] [--mots-ouverture 60] [--mots-entree 12] [--mots-action 25]
//         node oracle-swot-croise.mjs --self-test     (chaque règle prouvée à double sens sur la fixture verte mutée)
// Contrat JSON commun {oracle, domaine, artefact, verdict, findings[], non_juge[]} · exit 0 PASS, 1 FAIL, 2 SKIP.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const AVEC_VALEUR = ['--max-entrees', '--mots-ouverture', '--mots-entree', '--mots-action'];
const file = args.find((a, i) => !a.startsWith('--') && !AVEC_VALEUR.includes(args[i - 1]));
const nombre = (nom, defaut) => { const i = args.indexOf(nom); const v = i >= 0 ? Number(args[i + 1]) : defaut; return Number.isFinite(v) && v > 0 ? v : defaut; };
const DOM = "SWOT croisé et sa liste d'actions (matrice en Markdown)";
const NJ = [
  "la justesse d'une mesure, d'une entrée ou d'une stratégie : seuls les liens et la forme se jugent",
  "que la mesure citée fonde réellement l'entrée, et que l'action réalise la stratégie qu'elle cite : le lien est vérifié, jamais sa pertinence",
  "l'ordre des entrées (les plus lourdes d'abord) et le poids donné à chacune",
  "la raison d'une faiblesse ou d'une menace acceptée : sa présence se juge, pas son bien-fondé",
  "les sections du document hors du SWOT, et toute page dérivée (HTML) : seule la source Markdown est lue",
];
const out = (verdict, findings, code, motif) => {
  const o = { oracle: 'oracle-swot-croise', domaine: DOM, artefact: file || null, verdict, findings, non_juge: NJ };
  if (motif) o.motif = motif;
  process.stdout.write(JSON.stringify(o, null, 1) + '\n');
  process.exit(code);
};

// ---------------------------------------------------------------------------------------------- lecture
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[*`_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const mots = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/[*`_|]/g, ' ').split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
const phrases = (s) => (String(s || '').replace(/\s+/g, ' ').trim().match(/[.!?…](?=\s|$)/g) || []).length;
const cellules = (ligne) => ligne.trim().replace(/^\|/, '').replace(/\|\s*$/, '').split(/(?<!\\)\|/).map((c) => c.trim());
const FAMILLES = { S: 'Forces (S)', W: 'Faiblesses (W)', O: 'Opportunités (O)', T: 'Menaces (T)' };
const CROISEMENTS = { SO: ['S', 'O'], WO: ['W', 'O'], ST: ['S', 'T'], WT: ['W', 'T'] };
const TYPES = ['correction', 'amelioration', 'optimisation', 'nouvelle fonctionnalite'];
const COLONNES_ACTION = [['action', 'action'], ['type', 'type'], ['cible', 'cible'], ['strategie', 'stratégie'], ['gain', 'gain'], ['effort', 'effort'], ['score', 'score'], ['decide', 'qui décide'], ['preuve de fin', 'preuve de fin'], ['registre', 'registre']];

/** Les tableaux du document, hors blocs de code : { debut (ligne, base 1), lignes: [{ n, cellules }] } sans la ligne de séparation. */
function lireTableaux(L) {
  const T = []; let cur = null; let code = false;
  L.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) code = !code;
    if (!code && /^\s*\|/.test(l)) { (cur ??= { debut: i + 1, lignes: [] }).lignes.push({ n: i + 1, cellules: cellules(l) }); }
    else if (cur) { T.push(cur); cur = null; }
  });
  if (cur) T.push(cur);
  for (const t of T) t.lignes = t.lignes.filter((r, k) => !(k === 1 && r.cellules.every((c) => /^:?-{2,}:?$/.test(c))));
  return T;
}
/** Une entrée `S1 — texte (M-01)` ou une stratégie `SO.1 — phrase (S1 × O2)` : le texte, et la parenthèse finale de citations. */
function decouper(brut) {
  const t = brut.replace(/\*\*/g, '').trim();
  const m = t.match(/^(.*\S)\s*\(([^()]*)\)\s*\.?$/s);
  return m ? { texte: m[1].trim(), citations: m[2] } : { texte: t, citations: '' };
}

export function juger(text, nomFichier, opts = {}) {
  const maxEntrees = opts.maxEntrees ?? 7, motsOuverture = opts.motsOuverture ?? 60, motsEntree = opts.motsEntree ?? 12, motsAction = opts.motsAction ?? 25;
  const L = text.split(/\r?\n/);
  const F = [];
  const dire = (regle, msg, n) => F.push({ sev: 'bloquant', regle, msg: `${regle} — ${msg}`, where: nomFichier + (n ? ':' + n : '') });
  const tableaux = lireTableaux(L);
  const entrees = new Map();      // id -> { famille, n, texte, mesures, lieu }
  const strategies = new Map();   // id -> { croisement, n, texte, facteurs }
  const mesures = new Map();      // id -> ligne
  const actions = new Map();      // id -> { n, strategies }

  // --- K1 : la matrice ------------------------------------------------------------------------
  const matrice = tableaux.find((t) => t.lignes[0] && /facteurs internes/.test(norm(t.lignes[0].cellules[0])) && /facteurs externes/.test(norm(t.lignes[0].cellules[0])));
  if (!matrice) dire('K1', 'aucune matrice : aucun tableau dont la case du coin nomme « Facteurs internes » et « Facteurs externes »', 0);
  else {
    const R = matrice.lignes;
    if (R.length !== 3) dire('K1', `la matrice a ${R.length} ligne(s) au lieu de 3 (les en-têtes, les opportunités, les menaces)`, matrice.debut);
    if (R.some((r) => r.cellules.length !== 3)) dire('K1', `la matrice n'a pas 3 colonnes sur chaque ligne (${R.map((r) => r.cellules.length).join(', ')})`, matrice.debut);
    const PLAN = [[0, 1, 'forces (s)', 'S'], [0, 2, 'faiblesses (w)', 'W'], [1, 0, 'opportunites (o)', 'O'], [1, 1, 'strategies s-o', 'SO'], [1, 2, 'strategies w-o', 'WO'], [2, 0, 'menaces (t)', 'T'], [2, 1, 'strategies s-t', 'ST'], [2, 2, 'strategies w-t', 'WT']];
    for (const [r, c, titre, cle] of PLAN) {
      const cell = R[r] && R[r].cellules[c];
      const n = R[r] ? R[r].n : matrice.debut;
      if (cell === undefined) { dire('K1', `la case « ${titre} » manque (ligne ${r + 1}, colonne ${c + 1} de la matrice)`, n); continue; }
      const parts = cell.split(/<br\s*\/?>/i).map((x) => x.trim()).filter(Boolean);
      if (!norm(parts[0]).startsWith(titre)) dire('K1', `la case de la ligne ${r + 1}, colonne ${c + 1} s'ouvre par « ${String(parts[0] || '').slice(0, 40)} » au lieu de « ${titre} » : les 9 cases suivent l'ordre de la matrice`, n);
      let compte = 0;
      for (const p of parts.slice(1)) {
        const brut = p.replace(/\*\*/g, '');
        const estStrategie = cle.length === 2;
        const m = estStrategie ? brut.match(/^(SO|WO|ST|WT)\.(\d+)\s+[—–-]\s+(.+)$/s) : brut.match(/^([SWOT])(\d+)\s+[—–-]\s+(.+)$/s);
        if (!m) { dire('K1', `dans la case « ${titre} », « ${brut.slice(0, 50)} » n'a pas la forme « ${estStrategie ? cle + '.1' : cle + '1'} — texte (citations) »`, n); continue; }
        if (m[1] !== cle) { dire('K1', `« ${m[1]}${estStrategie ? '.' : ''}${m[2]} » est rangé dans la case « ${titre} », qui n'est pas la sienne`, n); continue; }
        compte++;
        const id = estStrategie ? `${m[1]}.${m[2]}` : `${m[1]}${m[2]}`;
        const d = decouper(m[3]);
        if (estStrategie) {
          if (strategies.has(id)) dire('K2', `la stratégie ${id} est écrite 2 fois`, n);
          strategies.set(id, { croisement: cle, num: +m[2], n, texte: d.texte, facteurs: d.citations.match(/\b[SWOT]\d+\b/g) || [] });
        } else {
          if (entrees.has(id)) dire('K2', `l'entrée ${id} est écrite 2 fois`, n);
          entrees.set(id, { famille: cle, num: +m[2], n, texte: d.texte, mesures: d.citations.match(/\bM-\d+\b/g) || [], lieu: 'matrice' });
        }
      }
      if (compte === 0) dire('K1', `la case « ${titre} » ne porte aucune ${cle.length === 2 ? 'stratégie' : 'entrée'}`, n);
      if (cle.length === 1 && compte > maxEntrees) dire('K1', `la case « ${titre} » montre ${compte} entrées, plus que les ${maxEntrees} admises : le surplus va sous « Entrées hors matrice »`, n);
    }
  }

  // --- entrées hors matrice, acceptations -------------------------------------------------------
  const acceptees = new Map();
  let horsMatrice = false; let code = false;
  L.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) code = !code;
    if (code) return;
    const h = l.match(/^#{1,6}\s+(.*)$/);
    if (h) { horsMatrice = /hors matrice/.test(norm(h[1])); return; }
    const acc = l.match(/^\s*[-*]\s+\**([WT]\d+)\**\s+[—–-]\s+(.*)$/);
    if (acc && /^acceptee, sans action\s*:/.test(norm(acc[2]))) {
      const raison = acc[2].split(':').slice(1).join(':').trim();
      if (mots(raison) < 3) dire('K6', `${acc[1]} est dite acceptée sans raison écrite (3 mots au moins après « acceptée, sans action : »)`, i + 1);
      acceptees.set(acc[1], i + 1);
      return;
    }
    if (!horsMatrice) return;
    const e = l.match(/^\s*[-*]\s+\**([SWOT])(\d+)\**\s+[—–-]\s+(.+)$/);
    if (!e) return;
    const id = e[1] + e[2]; const d = decouper(e[3]);
    if (entrees.has(id)) dire('K2', `l'entrée ${id} est écrite 2 fois (matrice et hors matrice)`, i + 1);
    entrees.set(id, { famille: e[1], num: +e[2], n: i + 1, texte: d.texte, mesures: d.citations.match(/\bM-\d+\b/g) || [], lieu: 'hors matrice' });
  });

  // --- K7 : le tableau des mesures ---------------------------------------------------------------
  const tMesures = tableaux.find((t) => t.lignes.slice(1).some((r) => /^M-\d+$/.test(r.cellules[0].replace(/[*`]/g, ''))));
  if (!tMesures) dire('K7', 'aucun tableau des mesures : aucun tableau dont la première colonne porte des identifiants `M-nn`', 0);
  else {
    const H = tMesures.lignes[0].cellules.map(norm);
    const col = { valeur: H.findIndex((h) => /valeur/.test(h)), unite: H.findIndex((h) => /unite/.test(h)), date: H.findIndex((h) => /date/.test(h)), source: H.findIndex((h) => /source/.test(h)) };
    for (const [k, v] of Object.entries(col)) if (v < 0) dire('K7', `le tableau des mesures n'a pas de colonne « ${k} »`, tMesures.debut);
    for (const r of tMesures.lignes.slice(1)) {
      const id = r.cellules[0].replace(/[*`]/g, '');
      if (!/^M-\d+$/.test(id)) { dire('K7', `ligne du tableau des mesures sans identifiant \`M-nn\` : « ${id.slice(0, 30)} »`, r.n); continue; }
      if (mesures.has(id)) dire('K7', `la mesure ${id} est définie 2 fois`, r.n);
      mesures.set(id, r.n);
      const nonMesure = col.valeur >= 0 && /non mesure/.test(norm(r.cellules[col.valeur]));
      for (const [k, v] of Object.entries(col)) { if (v < 0 || (k === 'unite' && nonMesure)) continue; if (!String(r.cellules[v] || '').replace(/[—–-]/g, '').trim()) dire('K7', `la mesure ${id} n'a pas de ${k === 'unite' ? 'unité' : k}`, r.n); }
      if (col.date >= 0 && r.cellules[col.date] && !/\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(r.cellules[col.date])) dire('K7', `la date de la mesure ${id} (« ${r.cellules[col.date].slice(0, 30)} ») n'est pas une date JJ/MM/AAAA ou AAAA-MM-JJ`, r.n);
      if (nonMesure && !/capteur/.test(norm(r.cellules.join(' ')))) dire('K7', `la mesure ${id} est « non mesuré » sans nommer le capteur qui manque`, r.n);
    }
  }

  // --- K5, K10 : le tableau des actions ----------------------------------------------------------
  const tActions = tableaux.find((t) => t.lignes.slice(1).some((r) => /^ACT-\d+$/.test(r.cellules[0].replace(/[*`]/g, ''))));
  if (!tActions) dire('K5', 'aucune liste des actions : aucun tableau dont la première colonne porte des identifiants `ACT-nn`', 0);
  else {
    const H = tActions.lignes[0].cellules.map(norm);
    const col = {};
    for (const [cle, nom] of COLONNES_ACTION) { col[cle] = H.findIndex((h, k) => k > 0 && h.includes(cle)); if (col[cle] < 0) dire('K10', `la liste des actions n'a pas de colonne « ${nom} »`, tActions.debut); }
    for (const r of tActions.lignes.slice(1)) {
      const id = r.cellules[0].replace(/[*`]/g, '');
      if (!/^ACT-\d+$/.test(id)) { dire('K10', `ligne de la liste des actions sans identifiant \`ACT-nn\` : « ${id.slice(0, 30)} »`, r.n); continue; }
      if (actions.has(id)) dire('K2', `l'action ${id} est écrite 2 fois`, r.n);
      const c = (cle) => (col[cle] >= 0 ? String(r.cellules[col[cle]] || '') : '');
      const cites = c('strategie').match(/\b(?:SO|WO|ST|WT)\.\d+\b/g) || [];
      actions.set(id, { n: r.n, num: +id.slice(4), strategies: cites });
      for (const [cle, nom] of COLONNES_ACTION) if (col[cle] >= 0 && !c(cle).replace(/[—–-]/g, '').trim()) dire('K10', `l'action ${id} n'a pas de « ${nom} »`, r.n);
      if (col.strategie >= 0 && !cites.length) dire('K5', `l'action ${id} ne cite aucune stratégie`, r.n);
      if (col.type >= 0 && c('type').trim() && !TYPES.includes(norm(c('type')))) dire('K10', `le type de l'action ${id} (« ${c('type').slice(0, 30)} ») n'est pas du jeu fermé : correction, amélioration, optimisation, nouvelle fonctionnalité`, r.n);
      const reg = c('registre').replace(/[*`]/g, '').trim();
      if (col.registre >= 0 && reg && !/^(TF-\d{4}\b|neuve\b)/.test(reg)) dire('K10', `le registre de l'action ${id} (« ${reg.slice(0, 30)} ») ne vaut ni \`TF-nnnn\` ni \`neuve\``, r.n);
      if (col.score >= 0 && c('score').trim()) {
        const s = norm(c('score')).match(/gain (\d+) [×x] preuve (\d+) [÷/] effort (\d+) = (\d+(?:[.,]\d+)?)/);
        if (!s) dire('K10', `le score de l'action ${id} n'a pas la forme « gain G × preuve P ÷ effort E = V »`, r.n);
        else {
          const [g, p, e, v] = [+s[1], +s[2], +s[3], +s[4].replace(',', '.')];
          const effortMax = /^TF-/.test(reg) ? 4 : 3;
          if (g < 1 || g > 5 || p < 1 || p > 5 || e < 1 || e > effortMax) dire('K10', `le score de l'action ${id} sort des échelles (gain et preuve de 1 à 5, effort de 1 à ${effortMax})`, r.n);
          // Un sujet déjà au registre garde la valeur que le registre a enregistrée, parfois tronquée à l'entier : écart toléré de moins de 1.
          else if (/^TF-/.test(reg) ? Math.abs(v - g * p / e) >= 1 : Math.abs(v - Math.round(10 * g * p / e) / 10) > 0.051) dire('K10', `le score de l'action ${id} annonce ${s[4]} alors que ${g} × ${p} ÷ ${e} vaut ${String(Math.round(10 * g * p / e) / 10).replace('.', ',')}`, r.n);
        }
      }
      if (col.action >= 0 && mots(c('action')) > motsAction) dire('K9', `l'action ${id} tient en ${mots(c('action'))} mots, plus que les ${motsAction} admis`, r.n);
    }
  }

  // --- K2 : numérotation ----------------------------------------------------------------------
  const suite = (libelle, nums, n) => { const s = [...nums].sort((a, b) => a - b); const attendu = s.map((_, k) => k + 1); if (s.length && s.join(',') !== attendu.join(',')) dire('K2', `${libelle} : les numéros ${s.join(', ')} ne se suivent pas depuis 1`, n); };
  for (const f of Object.keys(FAMILLES)) suite(`famille ${FAMILLES[f]}`, [...entrees.values()].filter((e) => e.famille === f).map((e) => e.num), matrice ? matrice.debut : 0);
  for (const c of Object.keys(CROISEMENTS)) suite(`stratégies ${c}`, [...strategies.values()].filter((s) => s.croisement === c).map((s) => s.num), matrice ? matrice.debut : 0);
  suite('liste des actions', [...actions.values()].map((a) => a.num), tActions ? tActions.debut : 0);

  // --- K3 : une entrée cite une mesure qui existe -----------------------------------------------
  for (const [id, e] of entrees) {
    if (!e.mesures.length) dire('K3', `l'entrée ${id} ne cite aucune mesure (une parenthèse finale « (M-nn) » est attendue)`, e.n);
    for (const m of e.mesures) if (tMesures && !mesures.has(m)) dire('K3', `l'entrée ${id} cite ${m}, absente du tableau des mesures`, e.n);
    if (mots(e.texte) > motsEntree) dire('K9', `l'entrée ${id} tient en ${mots(e.texte)} mots, plus que les ${motsEntree} admis`, e.n);
  }
  // --- K4 : une stratégie croise ----------------------------------------------------------------
  for (const [id, s] of strategies) {
    const [interne, externe] = CROISEMENTS[s.croisement];
    for (const f of [interne, externe]) if (!s.facteurs.some((x) => x[0] === f)) dire('K4', `la stratégie ${id} ne cite aucun facteur de la famille ${FAMILLES[f]} : elle ne croise pas`, s.n);
    for (const x of s.facteurs) if (!entrees.has(x)) dire('K4', `la stratégie ${id} cite ${x}, qui n'existe ni dans la matrice ni hors matrice`, s.n);
  }
  // --- K5 : actions et stratégies se répondent --------------------------------------------------
  const servies = new Set();
  for (const [id, a] of actions) for (const s of a.strategies) { if (!strategies.has(s)) dire('K5', `l'action ${id} cite la stratégie ${s}, qui n'existe pas dans la matrice`, a.n); else servies.add(s); }
  if (tActions) for (const [id, s] of strategies) if (!servies.has(id)) dire('K5', `la stratégie ${id} n'est servie par aucune action`, s.n);
  // --- K6 : chaque faiblesse et chaque menace a une suite ----------------------------------------
  const croises = new Set([...strategies.values()].flatMap((s) => s.facteurs));
  for (const [id, e] of entrees) if ((e.famille === 'W' || e.famille === 'T') && !croises.has(id) && !acceptees.has(id)) dire('K6', `${id} n'est citée par aucune stratégie et n'est pas dite « acceptée, sans action »`, e.n);
  for (const [id, n] of acceptees) { if (!entrees.has(id)) dire('K6', `${id} est dite acceptée mais n'existe ni dans la matrice ni hors matrice`, n); else if (croises.has(id)) dire('K6', `${id} est à la fois dite acceptée, sans action, et citée par une stratégie`, n); }
  // --- K8 : identifiants orphelins ---------------------------------------------------------------
  code = false;
  L.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) code = !code;
    if (code) return;
    for (const m of l.match(/\bM-\d+\b/g) || []) if (tMesures && !mesures.has(m)) dire('K8', `${m} est cité mais absent du tableau des mesures`, i + 1);
    for (const a of l.match(/\bACT-\d+\b/g) || []) if (tActions && !actions.has(a)) dire('K8', `${a} est cité mais absent de la liste des actions`, i + 1);
    for (const s of l.match(/\b(?:SO|WO|ST|WT)\.\d+\b/g) || []) if (matrice && !strategies.has(s)) dire('K8', `${s} est cité mais absent de la matrice`, i + 1);
  });
  // --- K9 : l'ouverture ---------------------------------------------------------------------------
  const iOuv = L.findIndex((l) => /^##\s+/.test(l));
  if (iOuv < 0) dire('K9', "aucune section d'ouverture : le document n'a pas de titre de niveau 2", 0);
  else {
    const corps = []; for (let i = iOuv + 1; i < L.length && !/^#{1,6}\s+/.test(L[i]); i++) corps.push(L[i]);
    const texte = corps.join(' ');
    if (!mots(texte)) dire('K9', "la section d'ouverture est vide", iOuv + 1);
    if (mots(texte) > motsOuverture) dire('K9', `l'ouverture tient en ${mots(texte)} mots, plus que les ${motsOuverture} admis`, iOuv + 1);
    if (phrases(texte) > 3) dire('K9', `l'ouverture compte ${phrases(texte)} phrases, plus que les 3 admises`, iOuv + 1);
  }
  // un même constat écrit par 2 règles sur la même ligne ne se dit qu'une fois
  const vus = new Set();
  return F.filter((f) => { const k = f.msg.replace(/^K\d+ — /, '') + '|' + f.where; if (vus.has(k)) return false; vus.add(k); return true; });
}

// ---------------------------------------------------------------------------------------------- recette à double sens
function selfTest() {
  const ICI = path.dirname(fileURLToPath(import.meta.url));
  const verte = path.join(ICI, '..', 'fixtures', 'swot-croise-green.md');
  if (!fs.existsSync(verte)) { console.log('[SKIP] fixture verte absente : ' + verte); process.exit(2); }
  const V = fs.readFileSync(verte, 'utf8');
  const rem = (a, b) => (s) => { if (!s.includes(a)) throw new Error('motif absent de la fixture verte : ' + a); return s.replace(a, b); };
  const CAS = [
    ['K1', 'une case de la matrice a perdu son titre', rem('**Stratégies W-O**', '**Autres idées**')],
    ['K1', 'une entrée est rangée dans la case d\'une autre famille', rem('<br>S2 — Atelier équipé', '<br>W9 — Atelier équipé')],
    ['K1', 'une famille dépasse le nombre d\'entrées admis', rem('<br>S2 — Atelier équipé d\'une presse neuve (M-02)', '<br>S2 — Atelier équipé d\'une presse neuve (M-02)<br>S4 — a (M-01)<br>S5 — b (M-01)<br>S6 — c (M-01)<br>S7 — d (M-01)<br>S8 — e (M-01)<br>S9 — f (M-01)')],
    ['K2', 'un numéro manque dans une famille', rem('- S3 — Clientèle fidèle', '- S5 — Clientèle fidèle')],
    ['K3', 'une entrée ne cite aucune mesure', rem('O2 — Subvention régionale à la formation (M-06)', 'O2 — Subvention régionale à la formation')],
    ['K3', 'une entrée cite une mesure absente du tableau', rem('T1 — Hausse du prix du cuir (M-07)', 'T1 — Hausse du prix du cuir (M-70)')],
    ['K4', 'une stratégie ne cite qu\'un facteur interne', rem('(S1 × O1)', '(S1, S2)')],
    ['K4', 'une stratégie cite un facteur qui n\'existe pas', rem('(W1 × O2)', '(W1 × O7)')],
    ['K5', 'une action cite une stratégie inconnue', rem('| WO.1 ; M-03 |', '| WO.9 ; M-03 |')],
    ['K5', 'une stratégie n\'est servie par aucune action', rem('| ST.1 ; M-01 |', '| SO.1 ; M-01 |')],
    ['K6', 'une faiblesse n\'a ni stratégie ni acceptation', rem('(W2 × T2)', '(W1 × T2)')],
    ['K6', 'une menace est acceptée sans raison', rem('- T1 — acceptée, sans action : le prix du cuir ne dépend pas de l\'atelier.', '- T1 — acceptée, sans action : voilà.')],
    ['K7', 'une mesure n\'a pas de source', rem('| 03/11/2026 | carnet de commandes |', '| 03/11/2026 |  |')],
    ['K7', 'une mesure « non mesuré » ne nomme pas son capteur', rem('| non mesuré | — | 03/11/2026 | capteur manquant : aucun registre des retours |', '| non mesuré | sans | 03/11/2026 | à voir |')],
    ['K8', 'une mesure citée dans le texte n\'existe pas', rem('Chaque entrée cite une mesure du tableau final.', 'Chaque entrée cite une mesure, comme M-99.')],
    ['K9', 'une entrée dépasse 12 mots', rem('S1 — Délai de livraison tenu sur 9 commandes sur 10', 'S1 — Délai de livraison tenu sur 9 commandes sur 10 depuis le début de cette année civile')],
    ['K9', 'l\'ouverture dépasse 3 phrases', rem('Chaque entrée cite une mesure du tableau final.', 'Chaque entrée cite une mesure. Le tableau est en fin. Il est court. Il est fictif.')],
    ['K10', 'le score annoncé n\'est pas le produit', rem('gain 3 × preuve 4 ÷ effort 1 = 12', 'gain 3 × preuve 4 ÷ effort 1 = 14')],
    ['K10', 'le type n\'est pas du jeu fermé', rem('| amélioration | atelier | WO.1', '| chantier | atelier | WO.1')],
    ['K10', 'le registre ne vaut ni TF-nnnn ni neuve', rem('| 2 contrats signés | neuve |', '| 2 contrats signés | à voir |')],
  ];
  let ko = 0;
  // Un sujet déjà au registre garde sa valeur enregistrée : la même troncature passe pour `TF-nnnn` et échoue pour `neuve`.
  const tronque = (cible) => rem(cible, cible.replace('gain 3 × preuve 2 ÷ effort 1 = 6', 'gain 5 × preuve 4 ÷ effort 3 = 6'));
  const ligneTF = V.split(/\r?\n/).find((l) => l.startsWith('| ACT-04 '));
  if (!ligneTF) { ko++; console.log('[FAIL] ligne ACT-04 absente de la fixture verte'); }
  else {
    const fTF = juger(tronque(ligneTF)(V), 'mutation.md');
    if (fTF.some((x) => x.regle === 'K10')) { ko++; console.log('[FAIL] K10 refuse la valeur tronquée d\'un sujet déjà au registre'); } else console.log('[ok] K10 admet la valeur enregistrée d\'un sujet déjà au registre (6 pour 6,7)');
    const fNeuve = juger(tronque(ligneTF)(V).replace(ligneTF.replace('gain 3 × preuve 2 ÷ effort 1 = 6', 'gain 5 × preuve 4 ÷ effort 3 = 6'), ligneTF.replace('gain 3 × preuve 2 ÷ effort 1 = 6', 'gain 5 × preuve 4 ÷ effort 3 = 6').replace('| TF-0001 |', '| neuve |')), 'mutation.md');
    if (fNeuve.some((x) => x.regle === 'K10')) console.log('[ok] K10 sait échouer : la même valeur tronquée sur une action neuve'); else { ko++; console.log('[FAIL] K10 n\'a rien dit : valeur tronquée sur une action neuve'); }
  }
  const f0 = juger(V, 'swot-croise-green.md');
  if (f0.length) { ko++; console.log('[FAIL] la fixture verte rend ' + f0.length + ' constat(s) : ' + f0[0].msg); } else console.log('[ok] fixture verte : 0 constat');
  for (const [regle, nom, muter] of CAS) {
    let f; try { f = juger(muter(V), 'mutation.md'); } catch (e) { ko++; console.log(`[FAIL] ${regle} ${nom} : ${e.message}`); continue; }
    if (f.some((x) => x.regle === regle)) console.log(`[ok] ${regle} sait échouer : ${nom}`); else { ko++; console.log(`[FAIL] ${regle} n'a rien dit : ${nom} (constats : ${f.map((x) => x.regle).join(', ') || 'aucun'})`); }
  }
  console.log(ko ? `SELF-TEST FAIL — ${ko} cas en échec sur ${CAS.length + 3}` : `SELF-TEST PASS — ${CAS.length + 3} cas, 10 règles prouvées à double sens`);
  process.exit(ko ? 1 : 0);
}

const lanceEnDirect = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (lanceEnDirect) {
  if (args.includes('--self-test')) selfTest();
  if (!file || !fs.existsSync(file)) out('SKIP', [], 2, 'fichier absent : ' + (file || '(aucun argument)'));
  if (path.extname(file).toLowerCase() !== '.md') out('SKIP', [], 2, 'extension non gérée : ' + path.extname(file) + ' (attendu .md)');
  const findings = juger(fs.readFileSync(file, 'utf8'), path.basename(file), { maxEntrees: nombre('--max-entrees', 7), motsOuverture: nombre('--mots-ouverture', 60), motsEntree: nombre('--mots-entree', 12), motsAction: nombre('--mots-action', 25) });
  if (findings.length) out('FAIL', findings, 1);
  out('PASS', [{ sev: 'info', msg: 'matrice complète, liens tenus, budgets de mots tenus (K1 à K10)', where: path.basename(file) }], 0);
}
