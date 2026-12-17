#!/usr/bin/env node
// preparer-dossier.mjs — le dossier de lecture d'une revue (A.2, A.3) : chaque fichier de la liste autorisée est
// copié depuis le commit figé (git show <commit>:<chemin>), jamais depuis l'arbre de travail, puis pseudonymisé
// dans son contenu et dans son nom par l'anonymiseur du pilot (tables du canal confidentiel) et par les noms que
// le produit déclare. Les numéros de ligne ne bougent pas : un nom se remplace dans sa ligne.
//
//   node preparer-dossier.mjs --produit <racine> --commit <sha> --liste <fichiers.txt> --dossier <jetable>
//        --table <correspondance.json> [--noms-produit <noms.txt>]
//   node preparer-dossier.mjs --depot <chemin>=<commit> [--depot <chemin>=<commit> ...] --liste <fichiers.txt> ...
//
// --liste : un chemin relatif au produit par ligne. --noms-produit : une ligne « nom réel => nom d'emprunt ».
// Plusieurs dépôts (TF-3108) : chaque --depot nomme un dépôt et son commit figé ; la liste porte alors, par ligne,
// `<nom du dossier du dépôt>/<chemin relatif>`, et le dossier de lecture range chaque dépôt sous un préfixe, le nom
// du dossier du dépôt pseudonymisé comme tout autre nom. La table de correspondance porte `commits`
// { préfixe : sha } : c'est le champ `commits` de la revue. --produit et --commit ne se mêlent pas à --depot.
// Le dossier jetable et la table de correspondance vivent hors de tout dépôt git et hors de output\ : le script
// le vérifie et refuse sinon (exit 2). La table de correspondance (noms et chemins d'emprunt vers les originaux)
// n'est jamais écrite ailleurs. La sortie ne cite aucun nom : des comptes seulement.
// Exit 0 dossier prêt, 1 occurrence laissée en place ou fichier absent au commit, 2 usage ou refus.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { options, dansUnDepot, resoudrePilot, envGitNettoye, SKILLDIR } from './lib.mjs';

const refus = (m) => { console.error(`REFUS : ${m}`); process.exit(2); };
const bordé = (nom) => new RegExp(`(?<![\\p{L}\\p{N}_])${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'giu');

export async function chargerAnonymiseur() {
  const p = resoudrePilot();
  if (!p.chemin) throw new Error(p.motif);
  const { anonymiser } = await import(pathToFileURL(path.join(p.chemin, 'todo', 'anonymiser-entrant.mjs')).href);
  return { anonymiser, pilot: p };
}

/** Lit les noms que le produit déclare : « nom réel => emprunt », une paire par ligne ; # commente. */
export function lireNomsProduit(f) {
  if (!f) return [];
  return fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('=>').map((x) => x.trim())).filter(([a, b]) => a && b)
    .sort((x, y) => y[0].length - x[0].length);
}

/** Pseudonymise un texte : tables du poste par l'anonymiseur du pilot, puis noms déclarés par le produit. */
export function fabriquePseudonymiseur(anonymiser, nomsProduit) {
  return (texte) => {
    const r = anonymiser(texte, { code: true });
    let t = r.texte;
    const remplaces = [...r.remplaces];
    for (const [reel, emprunt] of nomsProduit) {
      const re = bordé(reel);
      if (re.test(t)) { t = t.replace(bordé(reel), emprunt); remplaces.push(reel); }
    }
    return { texte: t, remplaces, refuses: r.refuses };
  };
}

/** Le contenu des chemins au commit figé, lu par `git show <commit>:<chemin>` (A.2), jamais dans l'arbre de travail : la sortie brute de git,
 *  les contenus des chemins mis bout à bout sans séparateur, ou null quand git refuse (un chemin absent au commit fait échouer l'appel entier).
 *  Exporté pour l'annexe du Trio (delegue-a-codex-et-gemini, TF-3253), qui lit plusieurs chemins par appel et découpe la sortie sur leurs tailles. */
export function lireAuCommit(racine, commit, chemins) {
  const r = spawnSync('git', ['-C', racine, 'show', ...chemins.map((c) => `${commit}:${c}`)], { maxBuffer: 128e6, env: envGitNettoye() });
  return r.status === 0 ? r.stdout : null;
}

/** Les valeurs de --depot, répétées : `options` ne garde que la dernière. */
export function lireDepots(argv) {
  const r = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--') break;
    if (argv[i] === '--depot') r.push(argv[++i]);
    else if (argv[i].startsWith('--depot=')) r.push(argv[i].slice('--depot='.length));
  }
  return r;
}

async function main() {
  const o = options(process.argv.slice(2), ['produit', 'commit', 'liste', 'dossier', 'table', 'noms-produit', 'depot']);
  const depotsBruts = lireDepots(process.argv.slice(2));
  if (depotsBruts.length && (o.produit || o.commit)) refus('--depot ne se mêle pas à --produit ni à --commit : un seul dépôt par --produit, plusieurs par --depot');
  if (depotsBruts.some((d) => typeof d !== 'string' || !d.includes('='))) refus('--depot attend <chemin>=<commit>');
  for (const k of depotsBruts.length ? ['liste', 'dossier', 'table'] : ['produit', 'commit', 'liste', 'dossier', 'table']) if (!o[k]) refus(`--${k} manquant`);
  const dossier = path.resolve(o.dossier); const table = path.resolve(o.table);
  for (const [nom, p] of [['dossier jetable', dossier], ['table de correspondance', table]]) {
    if (dansUnDepot(p)) refus(`le ${nom} est dans un dépôt git (${p}) : il vit hors de tout dépôt`);
    if (/[\\/]output([\\/]|$)/i.test(p)) refus(`le ${nom} est sous output\\ : il n'y entre jamais`);
    if (path.resolve(p).startsWith(SKILLDIR)) refus(`le ${nom} est sous le skill : il n'y entre jamais`);
  }
  const { anonymiser } = await chargerAnonymiseur().catch((e) => refus(`anonymiseur du pilot indisponible : ${e.message}`));
  const pseudo = fabriquePseudonymiseur(anonymiser, lireNomsProduit(o['noms-produit']));
  const liste = fs.readFileSync(o.liste, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Les sources : un dépôt sans préfixe (--produit), ou chaque --depot sous le préfixe de son nom pseudonymisé.
  const sources = new Map();
  if (!depotsBruts.length) sources.set('', { racine: o.produit, commit: o.commit, prefixe: '', sha: o.commit });
  for (const brut of depotsBruts) {
    const i = brut.lastIndexOf('=');
    const racine = path.resolve(brut.slice(0, i)); const commit = brut.slice(i + 1);
    const nom = path.basename(racine);
    if (sources.has(nom)) refus(`deux dépôts portent le même nom de dossier (rang ${sources.size + 1}) : la liste ne peut pas les distinguer`);
    const v = spawnSync('git', ['-C', racine, 'rev-parse', '--verify', '--short', `${commit}^{commit}`], { encoding: 'utf8' });
    if (v.status !== 0) refus(`un dépôt de --depot (rang ${sources.size + 1}) ne résout pas son commit : ${String(v.stderr).trim().split('\n')[0]}`);
    const prefixe = pseudo(nom).texte;
    if ([...sources.values()].some((s) => s.prefixe === prefixe)) refus(`deux dépôts se pseudonymisent sous le même préfixe (rang ${sources.size + 1})`);
    sources.set(nom, { racine, commit, prefixe, sha: v.stdout.trim() });
  }
  fs.mkdirSync(dossier, { recursive: true });
  const corresp = { commit: [...sources.values()][0].sha, chemins: {}, noms: {} };
  if (depotsBruts.length) corresp.commits = Object.fromEntries([...sources.values()].map((s) => [s.prefixe, s.sha]));
  let laisses = 0; let absents = 0; let lignes = 0; const tousRemplaces = new Set();
  for (const [rang, rel] of liste.entries()) {
    let src = sources.get(''); let relDepot = rel.replace(/\\/g, '/');
    if (depotsBruts.length) {
      const cut = relDepot.indexOf('/');
      src = cut > 0 ? sources.get(relDepot.slice(0, cut)) : undefined;
      if (!src) { absents++; console.error(`la ligne de la liste (rang ${rang + 1}) ne commence pas par le nom du dossier d'un dépôt de --depot`); continue; }
      relDepot = relDepot.slice(cut + 1);
    }
    const contenu = lireAuCommit(src.racine, src.commit, [relDepot]);
    if (contenu === null) { absents++; console.error(`absent au commit ${src.commit} : un fichier de la liste (rang ${rang + 1})`); continue; }
    const c = pseudo(contenu.toString('utf8'));
    const n = pseudo((src.prefixe ? `${src.prefixe}/` : '') + relDepot);
    laisses += c.refuses.length + n.refuses.length;
    for (const x of [...c.remplaces, ...n.remplaces]) tousRemplaces.add(x);
    const cible = path.join(dossier, ...n.texte.split('/'));
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.writeFileSync(cible, c.texte, 'utf8');
    corresp.chemins[n.texte] = rel.replace(/\\/g, '/');
    lignes += c.texte.split('\n').length;
  }
  for (const reel of tousRemplaces) corresp.noms[pseudo(reel).texte] = reel;
  fs.mkdirSync(path.dirname(table), { recursive: true });
  fs.writeFileSync(table, JSON.stringify(corresp, null, 1), 'utf8');
  const sortie = { verdict: laisses || absents ? 'FAIL' : 'PRET', fichiers: Object.keys(corresp.chemins).length, lignes, noms_remplaces: tousRemplaces.size, occurrences_laissees: laisses, absents_au_commit: absents, chemins_emprunt: Object.keys(corresp.chemins) };
  console.log(JSON.stringify(sortie, null, 1));
  process.exit(laisses || absents ? 1 : 0);
}

if (process.argv[1] && path.basename(process.argv[1]) === 'preparer-dossier.mjs') main();
