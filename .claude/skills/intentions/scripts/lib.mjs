// lib.mjs — fonctions communes du skill intentions. Aucune donnée de produit ni aucun nom réel ici :
// les tables de noms se lisent à l'exécution, chez le pilot et au canal confidentiel du poste.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** T25 (revue 20261217a) : l'environnement d'un appel à git qui vise un dépôt par son chemin (`git -C`) : sans les variables que git pose dans un hameçon
 *  (GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE, GIT_COMMON_DIR), qui dirigeraient la commande vers un autre dépôt que celui qu'on lui nomme. Source unique :
 *  `lireAuCommit` (preparer-dossier.mjs) et l'annexe du Trio (delegue-a-codex-et-gemini, scripts/annexe.mjs) l'importent, aucun ne la recopie. */
export function envGitNettoye(env = process.env) {
  const e = { ...env };
  for (const k of ['GIT_INDEX_FILE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR']) delete e[k];
  return e;
}

export const ICI = path.dirname(fileURLToPath(import.meta.url));
export const SKILLDIR = path.resolve(ICI, '..');
export const SKILLSROOT = path.resolve(SKILLDIR, '..');
export const MODELES = ['Claude', 'Codex', 'Gemini'];
export const AGENT_VERS_MODELE = { codex: 'Codex', antigravity: 'Gemini', claude: 'Claude' };
export const RANG_PRIORITE = { P1: 1, P2: 2, P3: 3 };
export const RANG_EFFORT = { S: 1, M: 2, L: 3 };
export const RANG_GRAVITE = { grave: 1, majeur: 2, mineur: 3 };
// Les 3 champs du JSON que le contrôle de présence n'exige pas dans le Markdown et le HTML (A.10).
export const CHAMPS_HORS_PRESENCE = ['defauts[].sujets', 'defauts[].lien_infere', 'sujets[].arbitrages'];

export const lireJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, ''));
export const ecrireJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n', 'utf8');
export const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
export const numero = (id) => { const m = /(\d+)$/.exec(String(id)); return m ? parseInt(m[1], 10) : 0; };
export const parPrioriteEtId = (a, b) => ((RANG_PRIORITE[a.priorite] || 9) - (RANG_PRIORITE[b.priorite] || 9)) || (numero(a.id) - numero(b.id));

/** Note au format français : 5.5 → « 5,5 ». */
export const noteFr = (n) => (n === null || n === undefined ? 'non noté' : String(Math.round(n * 10) / 10).replace('.', ','));

/** A.9 : la médiane des notes d'un rôle ; 2 notes donnent leur moyenne, 1 note se retient, aucune rend null. */
export function noteRetenue(notes) {
  const v = notes.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  if (v.length === 1) return v[0];
  if (v.length === 2) return Math.round(((v[0] + v[1]) / 2) * 10) / 10;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round(((v[m - 1] + v[m]) / 2) * 10) / 10;
}

/** Vrai si le chemin est dans un dépôt git (le dossier jetable et la table de correspondance n'y vivent jamais). */
export function dansUnDepot(chemin) {
  let d = path.resolve(chemin);
  while (!fs.existsSync(d)) d = path.dirname(d);
  const r = spawnSync('git', ['-C', d, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
  return r.status === 0 && String(r.stdout).trim() === 'true';
}

/** Les fichiers d'un dossier, chemins relatifs à barres obliques, triés. */
export function fichiersDe(dossier, base = dossier, acc = []) {
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) fichiersDe(p, base, acc);
    else acc.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return acc.sort();
}

/** L'empreinte d'un paquet : noms de fichiers, contenus et consigne assemblée (A.3). */
export function empreintePaquet(dossier, consigne) {
  const h = crypto.createHash('sha256');
  for (const rel of fichiersDe(dossier)) {
    h.update('F\0' + rel + '\0');
    h.update(fs.readFileSync(path.join(dossier, rel)));
  }
  h.update('C\0' + (consigne ? fs.readFileSync(consigne) : ''));
  return 'sha256:' + h.digest('hex');
}

const SIGNATURE_PILOT = ['oracles/oracle-conformite-projet.mjs', 'todo/TODO.jsonl', 'todo/oracle-todo.mjs', 'REGLES-PROJET.md', 'CONTRAT-INTERFACE.md'];

/** Vrai si `.git` est un fichier : une copie `git worktree` (le clone suivi a un dossier `.git`), jamais un pilot candidat (TF-3145, comme TF-3050 côté produits). */
const estArbreLie = (p) => { try { return fs.statSync(path.join(p, '.git')).isFile(); } catch { return false; } };

/** Résout le pilot sans nommer son dépôt : $PILOT_ROOT, sinon le frère unique de FORGE_ROOT qui porte sa signature (un arbre de travail lié est écarté). */
export function resoudrePilot(env = process.env) {
  if (env.PILOT_ROOT) return { chemin: env.PILOT_ROOT, voie: 'PILOT_ROOT' };
  const racine = env.FORGE_ROOT || path.resolve(SKILLSROOT, '..', '..', '..');
  let c = [];
  try {
    c = fs.readdirSync(racine, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(racine, d.name))
      .filter((p) => !estArbreLie(p) && !fs.existsSync(path.join(p, 'PERIME.md')) && SIGNATURE_PILOT.every((f) => fs.existsSync(path.join(p, f))));
  } catch { c = []; }
  if (c.length === 1) return { chemin: c[0], voie: 'signature' };
  return { chemin: null, voie: 'non résolu', candidats: c.length, motif: `pilot non résolu : ${c.length} candidat(s) sous ${racine}, poser PILOT_ROOT` };
}

/** Le dossier temporaire de la session pour un usage donné, hors de tout dépôt. */
export function dossierTemporaire(nom) {
  const d = path.join(os.tmpdir(), nom);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** Plie la casse, les accents et les espaces : sert aux contrôles de présence et d'extrait. */
export const plier = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’‘ʼ]/g, "'").replace(/[«»“”]/g, '"').replace(/\s+/g, ' ').trim();

export function options(argv, avecValeur) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { o['--'] = argv.slice(i + 1); break; }
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split(/=(.*)/s);
      if (v !== undefined) o[k] = v;
      else if (avecValeur.includes(k)) o[k] = argv[++i];
      else o[k] = true;
    } else o._.push(a);
  }
  return o;
}
