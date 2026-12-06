#!/usr/bin/env node
// preparer-dossier.mjs — le dossier de lecture d'une revue (A.2, A.3) : chaque fichier de la liste autorisée est
// copié depuis le commit figé (git show <commit>:<chemin>), jamais depuis l'arbre de travail, puis pseudonymisé
// dans son contenu et dans son nom par l'anonymiseur du pilot (tables du canal confidentiel) et par les noms que
// le produit déclare. Les numéros de ligne ne bougent pas : un nom se remplace dans sa ligne.
//
//   node preparer-dossier.mjs --produit <racine> --commit <sha> --liste <fichiers.txt> --dossier <jetable>
//        --table <correspondance.json> [--noms-produit <noms.txt>]
//
// --liste : un chemin relatif au produit par ligne. --noms-produit : une ligne « nom réel => nom d'emprunt ».
// Le dossier jetable et la table de correspondance vivent hors de tout dépôt git et hors de output\ : le script
// le vérifie et refuse sinon (exit 2). La table de correspondance (noms et chemins d'emprunt vers les originaux)
// n'est jamais écrite ailleurs. La sortie ne cite aucun nom : des comptes seulement.
// Exit 0 dossier prêt, 1 occurrence laissée en place ou fichier absent au commit, 2 usage ou refus.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { options, dansUnDepot, resoudrePilot, SKILLDIR } from './lib.mjs';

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

async function main() {
  const o = options(process.argv.slice(2), ['produit', 'commit', 'liste', 'dossier', 'table', 'noms-produit']);
  for (const k of ['produit', 'commit', 'liste', 'dossier', 'table']) if (!o[k]) refus(`--${k} manquant`);
  const dossier = path.resolve(o.dossier); const table = path.resolve(o.table);
  for (const [nom, p] of [['dossier jetable', dossier], ['table de correspondance', table]]) {
    if (dansUnDepot(p)) refus(`le ${nom} est dans un dépôt git (${p}) : il vit hors de tout dépôt`);
    if (/[\\/]output([\\/]|$)/i.test(p)) refus(`le ${nom} est sous output\\ : il n'y entre jamais`);
    if (path.resolve(p).startsWith(SKILLDIR)) refus(`le ${nom} est sous le skill : il n'y entre jamais`);
  }
  const { anonymiser } = await chargerAnonymiseur().catch((e) => refus(`anonymiseur du pilot indisponible : ${e.message}`));
  const pseudo = fabriquePseudonymiseur(anonymiser, lireNomsProduit(o['noms-produit']));
  const liste = fs.readFileSync(o.liste, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  fs.mkdirSync(dossier, { recursive: true });
  const corresp = { commit: o.commit, chemins: {}, noms: {} };
  let laisses = 0; let absents = 0; let lignes = 0; const tousRemplaces = new Set();
  for (const rel of liste) {
    const r = spawnSync('git', ['-C', o.produit, 'show', `${o.commit}:${rel.replace(/\\/g, '/')}`], { encoding: 'utf8', maxBuffer: 128e6 });
    if (r.status !== 0) { absents++; console.error(`absent au commit ${o.commit} : un fichier de la liste (rang ${liste.indexOf(rel) + 1})`); continue; }
    const c = pseudo(r.stdout);
    const n = pseudo(rel.replace(/\\/g, '/'));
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
