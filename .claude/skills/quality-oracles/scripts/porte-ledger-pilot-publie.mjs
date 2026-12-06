#!/usr/bin/env node
// porte-ledger-pilot-publie — refuse l'envoi de digit-ai-forge-agents dont le `ledger.mjs` ne passe pas la
// recette du ledger du PILOT PUBLIÉ (TF-3086, 06/12/2026).
//
// LE FAIT. Le 05/12/2026, la moitié forge-agents d'une évolution du ledger (le type `rectification` de
// `ledger.mjs`, commit 870ed84) est partie avant sa moitié pilot (b983c843, restée dans 65 commits locaux
// non poussés). Le `gabarits/ledger.test.mjs` du pilot publié (38f0a85a) refusait alors le type, et la porte
// de version stable est restée rouge 8 888 s. Aucun contrôle ne confrontait les deux moitiés au moment de
// publier : `ledger.mjs` (forge-agents) et `ledger.py` (gabarit du pilot) sont deux écrivains du même
// registre, et leur accord se prouve par un test qui vit au pilot.
//
// CE QUE LA PORTE JUGE. Pour un envoi vers digit-ai-forge-agents qui MODIFIE `ledger.mjs`, elle joue le
// `gabarits/ledger.test.mjs` du pilot tel qu'il est PUBLIÉ (la référence `origin/main` du dépôt frère
// `digit-ai-factory`, mise à jour par `git fetch` quand le distant répond) contre le `ledger.mjs` à pousser.
// La copie de travail du pilot n'est jamais lue : elle porte les commits locaux non publiés, c'est
// justement ce qu'il ne faut pas juger. Le pilot publié et le `ledger.mjs` envoyé sont extraits dans un
// dossier jetable qui joue le rôle de racine du parc (`FORGE_ROOT`), et le test s'y joue sous sa propre
// résolution (`<racine>/digit-ai-forge-agents/.claude/skills/forge-agents/scripts/ledger.mjs`).
//
// ORDRE DES JUGEMENTS, du moins coûteux au plus coûteux :
//   1. portée : le distant déclaré (`remote.<nom>.url`, avant toute réécriture insteadOf) est
//      digit-ai-forge-agents ; sinon PASS, SANS_OBJET dit, rien n'est lu ;
//   2. l'envoi touche-t-il `ledger.mjs` ? Son empreinte à la tête envoyée est comparée à celle de la tête
//      distante ; identique ou absente de l'envoi → PASS sans jouer le test (≈ 90 s de recette évitées) ;
//   3. le pilot publié se lit : dépôt frère introuvable, référence illisible, test absent à cette référence,
//      extraction impossible → SKIP exit 2 ;
//   4. le test se joue : exit 0 → PASS ; exit non nul → FAIL exit 1, chaque `[FAIL]` nommé et le remède dit ;
//      test « NON JOUÉ » (pas de python) ou croisement « SAUTÉ » → SKIP, jamais un vert ; délai dépassé → SKIP.
//
// UN SKIP REFUSE L'ENVOI AUSSI (le hameçon l'impose, TF-1373) : un test qu'on ne peut pas jouer ne se présume pas vert.
//
// Variables : PORTE_LEDGER_REF (référence du pilot publié, `origin/main` par défaut), PORTE_LEDGER_SANS_FETCH=1
// (aucun `git fetch` du pilot : le banc n'a pas de réseau), PORTE_LEDGER_DELAI_S (borne de la recette, 600 s
// par défaut ; peut la raccourcir, jamais l'allonger).
//
// Usage : node porte-ledger-pilot-publie.mjs <dépôt> --remote <nom ou adresse> --envois "<local>:<distant> …"
// Sortie : JSON {oracle, regle, artefact, verdict, findings[], non_juge[], motif? (SKIP), sans_objet?, remede?,
// mesures?} · exit 0 PASS · 1 FAIL · 2 SKIP.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ORACLE = 'porte-ledger-pilot-publie';
const REGLE = 'TF-3086 : la moitié forge-agents d’une évolution du ledger ne part pas avant sa moitié pilot';
const CHEMIN_LEDGER = '.claude/skills/forge-agents/scripts/ledger.mjs';
const TEST_PILOT = 'gabarits/ledger.test.mjs';
const DEPOT_VISE = /(^|[/:\\])digit-ai-forge-agents(\.git)?\/?$/i;
const BORNE_DELAI_S = 600;
// Ce que le test ne lit pas : les dossiers lourds du pilot, exclus de l'extraction (47 Mo extraits au lieu de 400).
const EXCLUS = ['output', 'input', 'brag-output', 'veille', '.oracles', 'gabarits/documents', 'runs'];
const ZERO = /^0+$/;

const NON_JUGE = [
  'la copie de travail du pilot : seule sa référence publiée est lue, les commits locaux non publiés ne comptent pas (c’est le but)',
  'un `ledger.mjs` envoyé vers une autre branche que celle qui porte la moitié pilot : la porte juge l’empreinte envoyée contre le pilot publié, pas l’intention',
  'les autres tests du pilot : seule la recette du ledger (`gabarits/ledger.test.mjs`) est jouée, pas la recette entière',
  'un `git fetch` du pilot qui échoue : la porte juge alors la dernière référence publiée connue localement, et le dit',
  'un `git push --no-verify` ne passe pas par la porte : c’est le contournement explicite de tous les hameçons du parc',
];

const args = process.argv.slice(2);
const val = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : undefined; };
const depot = args.find((a) => !a.startsWith('--') && a !== val('--remote') && a !== val('--envois')) || '';
const remote = val('--remote') || 'origin';
const envois = (val('--envois') || '').split(/\s+/).filter(Boolean).map((x) => { const [loc, dist] = x.split(':'); return { loc, dist: dist || '' }; });

const sortie = (verdict, extra = {}, findings = [], motif) => {
  const o = { oracle: ORACLE, regle: REGLE, artefact: depot, verdict, findings,
    non_juge: motif ? [motif, ...NON_JUGE] : NON_JUGE, ...extra };
  if (motif) o.motif = motif;
  process.stdout.write(JSON.stringify(o));
  process.exit(verdict === 'PASS' ? 0 : verdict === 'FAIL' ? 1 : 2);
};

const git = (cwd, a, opt = {}) => spawnSync('git', ['-C', cwd, '-c', 'core.quotepath=false', ...a], { encoding: opt.binaire ? null : 'utf8', timeout: opt.delai || 30000, maxBuffer: 512 * 1024 * 1024 });

if (!depot || !fs.existsSync(depot)) sortie('SKIP', {}, [], `dépôt introuvable : ${depot || '(aucun argument)'}`);

// 1. portée — l'adresse que le dépôt DÉCLARE, avant toute réécriture insteadOf
const declaree = (git(depot, ['config', '--get', `remote.${remote}.url`]).stdout || '').trim() || remote;
if (!DEPOT_VISE.test(declaree)) sortie('PASS', { sans_objet: `le distant « ${declaree} » n’est pas digit-ai-forge-agents : la porte ne juge que ce dépôt`, mesures: { envois: envois.length } });

// 2. l'envoi touche-t-il ledger.mjs ? (empreinte à la tête envoyée contre celle de la tête distante)
const empreinte = (sha) => {
  if (!sha || ZERO.test(sha)) return null;
  const r = git(depot, ['rev-parse', '--verify', '-q', `${sha}:${CHEMIN_LEDGER}`]);
  return r.status === 0 ? (r.stdout || '').trim() : null;
};
const aLeCommit = (sha) => !!sha && !ZERO.test(sha) && git(depot, ['cat-file', '-e', `${sha}^{commit}`]).status === 0;
const aJouer = new Map(); // empreinte -> tête locale
for (const e of envois) {
  const locale = empreinte(e.loc);
  if (!locale) continue;
  const distante = aLeCommit(e.dist) ? empreinte(e.dist) : null;
  if (distante === locale) continue;
  if (!aJouer.has(locale)) aJouer.set(locale, e.loc);
}
if (!aJouer.size) sortie('PASS', { sans_objet: 'cet envoi ne modifie pas ledger.mjs : la recette du ledger du pilot n’est pas jouée', mesures: { envois: envois.length, ledger_modifie: 0 } });

// 3. le pilot publié
const racine = process.env.FORGE_ROOT || path.resolve(depot, '..');
const pilote = path.join(racine, 'digit-ai-factory');
const ref = process.env.PORTE_LEDGER_REF || 'origin/main';
if (!fs.existsSync(path.join(pilote, '.git'))) sortie('SKIP', {}, [], `le dépôt frère digit-ai-factory est introuvable (${pilote}) : la recette du ledger du pilot publié ne peut pas être jouée`);
const notes = [];
if (!process.env.PORTE_LEDGER_SANS_FETCH) {
  const f = git(pilote, ['fetch', '--quiet', 'origin'], { delai: 60000 });
  if (f.status !== 0) notes.push(`git fetch du pilot en échec (${(f.stderr || f.error || '').toString().trim().slice(0, 120)}) : la référence ${ref} est celle de la dernière récupération`);
}
if (git(pilote, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]).status !== 0) sortie('SKIP', {}, [], `la référence ${ref} du pilot est illisible (${pilote}) : le pilot publié ne se lit pas`);
const empreinteRef = (git(pilote, ['rev-parse', '--short', ref]).stdout || '').trim();
if (git(pilote, ['cat-file', '-e', `${ref}:${TEST_PILOT}`]).status !== 0) sortie('SKIP', {}, [], `le pilot publié (${ref}, ${empreinteRef}) ne porte pas ${TEST_PILOT} : il n’y a rien à confronter à ledger.mjs`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'porte-ledger-'));
const nettoyer = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* zone temporaire */ } };
const finir = (verdict, extra, findings, motif) => { nettoyer(); sortie(verdict, extra, findings, motif); };
try {
  const dest = path.join(tmp, 'digit-ai-factory');
  fs.mkdirSync(dest, { recursive: true });
  const archive = git(pilote, ['-c', 'core.autocrlf=false', 'archive', '--format=tar', ref, '--', '.', ...EXCLUS.map((x) => `:(exclude)${x}`)], { binaire: true, delai: 120000 });
  if (archive.status !== 0 || !archive.stdout || !archive.stdout.length) finir('SKIP', {}, [], `l’extraction du pilot publié (${ref}) a échoué : ${(archive.stderr || '').toString().trim().slice(0, 200)}`);
  const tar = spawnSync('tar', ['-x', '-C', dest], { input: archive.stdout, timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  if (tar.status !== 0) finir('SKIP', {}, [], `le dépaquetage du pilot publié a échoué (tar exit ${tar.status}) : ${(tar.stderr || '').toString().trim().slice(0, 200)}`);

  const delai = Math.min(Number(process.env.PORTE_LEDGER_DELAI_S) || BORNE_DELAI_S, BORNE_DELAI_S);
  const echecs = [];
  for (const [empr, tete] of aJouer) {
    const blob = git(depot, ['show', `${tete}:${CHEMIN_LEDGER}`], { binaire: true });
    if (blob.status !== 0) finir('SKIP', {}, [], `ledger.mjs illisible à la tête ${tete.slice(0, 8)}`);
    const cible = path.join(tmp, 'digit-ai-forge-agents', ...CHEMIN_LEDGER.split('/'));
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.writeFileSync(cible, blob.stdout);
    const r = spawnSync(process.execPath, [TEST_PILOT], { cwd: dest, encoding: 'utf8', timeout: delai * 1000, maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, FORGE_ROOT: tmp, PYTHONUTF8: '1' } });
    const texte = `${r.stdout || ''}\n${r.stderr || ''}`;
    if (r.error && r.error.code === 'ETIMEDOUT') finir('SKIP', {}, [], `la recette du ledger du pilot publié n’a pas fini dans ${delai} s : elle ne se présume pas verte`);
    if (/NON JOUÉ/.test(texte)) finir('SKIP', {}, [], `la recette du ledger du pilot publié ne s’est pas jouée (« NON JOUÉ » : pas d’interpréteur python) : elle ne se présume pas verte`);
    if (/\[SAUT[ÉE]\][^\n]*ledger\.mjs/.test(texte)) finir('SKIP', {}, [], `la recette du ledger du pilot publié n’a pas lu ledger.mjs (croisement « SAUTÉ ») : le ledger.mjs envoyé n’a pas été jugé`);
    if (r.status !== 0) {
      const lignes = texte.split('\n').filter((l) => /\[FAIL\]/.test(l));
      for (const l of (lignes.length ? lignes : [texte.trim().split('\n').slice(-3).join(' | ')]).slice(0, 8))
        echecs.push({ regle: 'TF-3086', where: `ledger.mjs ${empr.slice(0, 8)} (tête ${tete.slice(0, 8)}) contre ${TEST_PILOT} du pilot publié ${empreinteRef}`, msg: l.replace(/\s+/g, ' ').trim().slice(0, 400) });
    }
  }
  if (echecs.length) finir('FAIL', { pilote_publie: `${ref} ${empreinteRef}`, notes,
    remede: 'La moitié pilot de cette évolution du ledger n’est pas publiée : publier d’abord le pilot (gabarits/ledger.py, gabarits/ledger.test.mjs et ce qu’ils lisent), relancer ensuite ce git push. Contournement explicite : git push --no-verify' }, echecs);
  finir('PASS', { pilote_publie: `${ref} ${empreinteRef}`, notes, mesures: { envois: envois.length, ledger_modifie: aJouer.size } });
} catch (err) {
  finir('SKIP', {}, [], `la porte n’a pas pu juger : ${String(err && err.message).slice(0, 300)}`);
}
