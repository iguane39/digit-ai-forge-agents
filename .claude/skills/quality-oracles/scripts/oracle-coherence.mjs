#!/usr/bin/env node
// oracle-coherence — Domaine « Cohérence inter-documents » (v2, déterministe).
// v2 (TF-1352, 24/09/2026) — LE FOND, PAS SEULEMENT LES GRANDEURS. Un « oui, ces documents sont
// cohérents » a été rendu sur la foi d'un grep de noms, et démenti le lendemain par 6 écarts de
// fond qu'aucun chiffre ne portait. Quatre formes s'y ajoutent, déléguées à lib/coherence-fond.mjs :
// CF1 contradiction intra-ligne (statut d'une ligne nié par son propre texte), CF2 affirmation
// absolue démentie (« 0 colonne inventée » contre une ligne « source introuvable »), CF3 compte
// figé (« 9 notions » contre une table qui en porte 10), CF4 préséance non déclarée entre deux
// documents qui décrivent les mêmes objets. CF1-CF3 se jugent AUSSI sur une cible fichier : un
// document peut se contredire seul, et c'est le signal le moins cher. CF4 et les grandeurs
// restent des jugements de dossier.
// v1 — Détecte qu'une même grandeur diverge entre les livrables d'un même DOSSIER :
// affirmations labellisées « Libellé : valeur + unité » hors tables (lib/claims-extract,
// unités €/k€/%/j/j.h) + lignes de total de tables (lib/tables : clé = libellé du total
// enrichi de l'en-tête de colonne). Divergence sur une même clé entre ≥ 2 fichiers → BLOQUANT,
// where = « fichierA:ligneA ↔ fichierB:ligneB ».
// Versions successives (piège principal) : parmi les fichiers matchant la convention de
// nommage du profil et ne différant que par le bloc {AAAAMMJJ}{suffixe}, seule la plus
// récente est comparée ; les écartées sont tracées en non_juge. Fichiers hors convention :
// tous comparés (conservateur). ignore_patterns du profil respectés.
// Verdicts : FAIL = ≥ 1 constat bloquant (divergence de grandeur ou CF1-CF4) · PASS = ≥ 1
// rapprochement vérifié, 0 bloquant · SKIP = rien de comparable (ni grandeur commune, ni ligne
// classée, ni affirmation, ni compte, ni paire de documents). Contrat JSON commun · exit 0/1/2.
import fs from 'node:fs';
import path from 'node:path';
import { extractLabelled, normLabel } from './lib/claims-extract.mjs';
import { parseNum, uniteOf, isTotalLabel, isGrandTotalLabel } from './lib/num.mjs';
import { extractTables } from './lib/tables.mjs';
import { jugerFond, NON_JUGE_FOND } from './lib/coherence-fond.mjs';
import { ecrivainDeContrat } from './lib/contrat.mjs';
import { argumentsOuRefus } from './lib/arguments.mjs';
// TF-1447 : le motif d'un SKIP a une place fixe, le champ `motif` (lib/contrat.mjs) ; ici, son domicile.
const contratJSON = ecrivainDeContrat({ dernier: true });

// TF-3183 : la valeur de `--profil` n'est jamais prise pour la cible ; option inconnue ou valeur absente = refus d'usage (exit 2).
const A = argumentsOuRefus(process.argv.slice(2), { valeurs: ['--profil'] }, 'node oracle-coherence.mjs <fichier|dossier> [--profil <nom|chemin>]');
const target = A.positionnels[0];
const pArg = A.valeur('--profil');
const DOM = 'Cohérence inter-documents';
const NJ_BASE = [
  'cohérence des binaires (pptx, xlsx) — extension possible après couverture des tables OOXML',
  'divergences sémantiques hors des quatre formes CF1-CF4 (formulations, engagements textuels)',
  'libellés de total d\'un seul mot : rapprochés au sein du fichier seulement (anti-collision)',
  ...NON_JUGE_FOND
];
const out = (verdict, findings, nj, code) => { process.stdout.write(contratJSON({ oracle: 'oracle-coherence', domaine: DOM, artefact: target || null, verdict, findings, non_juge: nj })); process.exit(code); };
if (!target || !fs.existsSync(target)) out('SKIP', [], ['cible absente'], 2);
const estFichier = fs.statSync(target).isFile();

let profil = {}; if (pArg) { try { profil = JSON.parse(fs.readFileSync(pArg, 'utf8')); } catch {} }
const IGNORE_RX = (profil.ignore_patterns || []).map(p => { try { return new RegExp(p); } catch { return null; } }).filter(Boolean);
const nommageRx = profil.nommage && profil.nommage.regex ? (() => { try { return new RegExp(profil.nommage.regex); } catch { return null; } })() : null;

const TEXT_EXT = new Set(['.md', '.html', '.htm', '.txt']);
const IGNORE_DIRS = new Set(['node_modules', '.git', '.venv', 'dist', 'build', 'old', 'Old', '__pycache__', 'fixtures']);
function walk(p) {
  const outF = [];
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(e.name) || e.name.startsWith('.oracles') || e.name.startsWith('_oracles') || IGNORE_RX.some(rx => rx.test(e.name))) continue;
    const fp = path.join(p, e.name);
    if (e.isDirectory()) outF.push(...walk(fp));
    else if (TEXT_EXT.has(path.extname(e.name).toLowerCase()) && !/\.oracles[.-]/.test(e.name)) outF.push(fp);
  }
  return outF;
}
let files = estFichier ? [target] : walk(target);
if (estFichier && !TEXT_EXT.has(path.extname(target).toLowerCase())) out('SKIP', [], ['cible fichier d\'extension non gérée : ' + path.extname(target)], 2);

// ---- exclusion des versions antérieures d'un même livrable (convention du profil) ------------
const nj = [...NJ_BASE];
if (estFichier) nj.push('cible fichier : grandeurs inter-documents et préséance (CF4) se jugent sur un dossier — seules CF1-CF3 sont jouées');
const VERBLOC = /(\d{8})([a-z])(?=(?: [^.]*)?\.[A-Za-z0-9]+$)/;
if (nommageRx) {
  const groups = new Map();                              // clé = nom sans bloc version → [{f, date, suf}]
  for (const f of files) {
    const b = path.basename(f);
    const m = nommageRx.test(b) ? b.match(VERBLOC) : null;
    if (!m) continue;
    const key = b.replace(VERBLOC, '@VER@');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ f, date: m[1], suf: m[2] });
  }
  const excluded = [];
  for (const [, occ] of groups) {
    if (occ.length < 2) continue;
    occ.sort((a, b) => (a.date + a.suf).localeCompare(b.date + b.suf));
    for (const old of occ.slice(0, -1)) excluded.push(old.f);
  }
  if (excluded.length) {
    files = files.filter(f => !excluded.includes(f));
    nj.push('versions antérieures exclues de la comparaison : ' + excluded.map(f => path.basename(f)).join(' · '));
  }
}

// ---- extraction par fichier : labellisés hors tables + lignes de total de tables -------------
const claims = [];                                       // { key, v, file, line, brut }
let carriers = 0;
// Les grandeurs se comparent ENTRE fichiers : sur une cible fichier, l'extraction ne sert à rien
// (et elle coûtait jusqu'à l'emballement sur une page HTML de 479 Ko, 24/09/2026).
for (const f of estFichier ? [] : files) {
  let text; try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
  const ext = path.extname(f).toLowerCase();
  text = text.replace(/```[\s\S]*?```/g, m => m.replace(/[^\n]/g, ' '));
  // Suites d'espaces repliées (numéros de ligne conservés) : une table masquée sur une seule ligne
  // y laissait des centaines de milliers d'espaces, et l'extraction devenait quadratique.
  const lines = ((ext === '.html' || ext === '.htm')
    ? text.replace(/<table[\s\S]*?<\/table>/gi, m => m.replace(/[^\n]/g, ' ')).replace(/<[^>]+>/g, ' ').split('\n')
    : text.split('\n')).map(l => l.replace(/[ \t]{2,}/g, ' '));
  const isTableLine = l => /^\s*\|/.test(l);
  const before = claims.length;
  for (const e of extractLabelled(lines, isTableLine)) claims.push({ ...e, file: path.basename(f) });
  const rawText = fs.readFileSync(f, 'utf8');
  for (const t of extractTables(rawText, ext)) {
    const header = t.rows[0].cells;
    for (const row of t.rows.slice(1)) {
      if (!isTotalLabel(row.cells[0]) && !isGrandTotalLabel(row.cells[0])) continue;
      for (let c = 1; c < row.cells.length; c++) {
        const v = parseNum(row.cells[c]);
        if (v == null) continue;
        const labelRaw = (String(row.cells[0]) + ' ' + String(header[c] || '')).trim();
        const oneWord = normLabel(labelRaw).split(' ').length < 2;
        const key = (oneWord ? path.basename(f) + '#' : '') + normLabel(labelRaw) + '|' + (uniteOf(row.cells[c]) || uniteOf(header[c]));
        claims.push({ key, v, line: row.line, brut: (labelRaw + ' = ' + row.cells[c]).trim(), file: path.basename(f) });
      }
    }
  }
  if (claims.length > before) carriers++;
}
// ---- rapprochement inter-fichiers (dossier seulement) ----------------------------------------
const findings = []; let concord = 0;
if (!estFichier && carriers < 2) nj.push(`grandeurs : moins de 2 fichiers porteurs d'affirmations comparables (${carriers})`);
if (!estFichier && carriers >= 2) {
  const byKey = new Map();
  for (const c of claims) { if (!byKey.has(c.key)) byKey.set(c.key, []); byKey.get(c.key).push(c); }
  for (const [, occ] of byKey) {
    const filesOf = [...new Set(occ.map(o => o.file))];
    if (filesOf.length < 2) continue;                    // intra-document → oracle-claims
    const vals = [...new Set(occ.map(o => o.v))];
    if (vals.length > 1) {
      const a = occ[0], b = occ.find(o => o.v !== a.v) || occ[occ.length - 1];
      findings.push({ sev: 'bloquant', msg: `divergence inter-documents « ${a.brut} » vs « ${b.brut} » (${vals.join(' ≠ ')})`, where: `${a.file}:${a.line} ↔ ${b.file}:${b.line}` });
    } else concord++;
  }
  if (!concord && !findings.length) nj.push('grandeurs : aucune grandeur commune entre les fichiers du dossier');
}

// ---- le fond (v2, TF-1352) -------------------------------------------------------------------
const fond = jugerFond(files, { profil, dossier: !estFichier });
findings.push(...fond.findings);
if (findings.some(f => f.sev === 'bloquant')) out('FAIL', findings, nj, 1);
// TF-1447 : ce SKIP ne disait pas sa raison ; elle ferme désormais le non_juge, où l'écrivain la prend.
if (!concord && !fond.verifies) out('SKIP', findings, [...nj, 'rien de jugeable : aucune grandeur commune concordante entre fichiers, et aucun contrôle de fond vérifié'], 2);
const d = fond.detail;
const bilan = (concord ? concord + ' grandeur(s) commune(s) concordante(s) entre ' + carriers + ' fichiers, 0 divergence ; ' : '')
  + `fond : ${d.cf1_lignes} ligne(s) classée(s) confrontée(s) à leur statut (CF1), ${d.cf2_affirmations} affirmation(s) absolue(s) tenue(s) (CF2), `
  + `${d.cf3_comptes} compte(s) recalculé(s) juste(s) (CF3)` + (estFichier ? '' : `, ${d.cf4_paires} paire(s) de documents à préséance déclarée (CF4)`) + ', 0 bloquant';
out('PASS', [...findings, { sev: 'info', msg: bilan, where: path.basename(target) }], nj, 0);
