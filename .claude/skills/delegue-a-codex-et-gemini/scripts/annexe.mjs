#!/usr/bin/env node
/**
 * annexe.mjs — l'annexe `projet/` du geste relire (TF-3253, étude « Accès des tiers du Trio au projet » 20261216b du pilot, option O2 ;
 * décision du porteur D-295 (b) du 16/12/2026 : une annexe tirée d'un produit client privé est permise, sous la porte des noms et
 * l'oracle des secrets).
 *
 * LE FAIT. Dans l'essai de l'étude, Codex et Gemini, le dépôt de forge-agents à portée, ont ouvert 13 et 26 fichiers sur 1 750 et trouvé
 * 5 faits que le dossier choisi par Claude ne laissait pas voir. Le dossier jetable reste la règle ; l'annexe s'y ajoute, consultable et
 * non à relire, pour le seul geste relire.
 *
 * CE QUE FAIT LE MODULE. `resoudreAnnexe` lit la racine du dépôt et le commit figé (HEAD sans --commit). `extraireAnnexe` liste les
 * fichiers SUIVIS à ce commit (`git ls-tree`), écarte et compte chaque exclusion avant toute lecture quand le chemin, le mode ou la taille
 * suffisent, puis lit les contenus par `git show <commit>:<chemin>` : la fonction `lireAuCommit` du skill intentions
 * (preparer-dossier.mjs), importée et jamais recopiée, plusieurs chemins par appel, la sortie découpée sur les tailles de `git ls-tree -l`
 * (un `git show` par fichier coûtait 42 ms, 73 s pour les 1 747 fichiers de forge-agents ; par lots, quelques appels). Jamais l'arbre de
 * travail : un fichier non suivi, ou modifié sans commit, n'entre pas tel qu'il est sur le disque.
 * Exclusions, chacune comptée (`exclus`), dans cet ordre, un fichier compté une fois : `.git` (un segment du chemin), `output/` à la
 * racine, `node_modules/`, `dist/`, `build/` et `.venv/` à toute profondeur (T7 : l'oracle des secrets ne lit pas ces 3 derniers), `.env` et `.env.*`, les motifs de --exclure, les liens symboliques (mode 120000), les
 * sous-modules (160000), le nom réservé `INDEX-ANNEXE.txt` à la racine, plus de 5 Mo, binaire (octet nul dans les 8 premiers Ko), deux
 * chemins qui ne diffèrent que par la casse (le second ; Windows les confond), un nom que le système de fichiers refuse.
 * `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md` et `GEMINI.md`, à toute profondeur et sans égard à la casse, deviennent
 * `<nom>.donnee.txt` : un agent lit `AGENTS.md` comme une consigne (documentation de Codex), et le pilot en porte un qui ordonne une
 * installation à sa ligne 8.
 * Les fichiers s'écrivent dans `<zone>/annexe/projet/`, la zone du lanceur : rien ne se pose dans le dossier jetable avant la porte des
 * noms et l'oracle des secrets (T12).
 * Non jugé : un chemin suivi qui n'est pas de l'UTF-8 (lu tel que Node le décode), les attributs `export-ignore` (sans effet ici : seul
 * `git archive` les lit), les fichiers de Git LFS (leur pointeur entre, pas l'objet).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DOSSIER_ANNEXE = "projet";
export const INDEX_ANNEXE = "INDEX-ANNEXE.txt";
export const TAILLE_MAX_ANNEXE = 5 * 1024 * 1024;
export const CATEGORIES_EXCLUS = ["git", "output", "node_modules", "dist", "build", "venv", "env", "motifs", "liens", "sous_modules", "reserves", "taille", "binaires", "collisions", "ecriture_impossible"];
const INSTRUCTIONS = /^(?:agents|agents\.override|claude|gemini)\.md$/i;
const SUFFIXE_DONNEE = ".donnee.txt";
// Le skill intentions, frère de ce skill : son extraction depuis un commit figé est importée, jamais recopiée (consigne du lot, point 2).
const PREPARER_DOSSIER = join(dirname(dirname(dirname(fileURLToPath(import.meta.url)))), "intentions", "scripts", "preparer-dossier.mjs");
// Un lot de `git show` : la ligne de commande de Windows plafonne à 32 767 caractères, et la sortie se lit en mémoire.
const LOT_CARACTERES = 24000, LOT_OCTETS = 64 * 1024 * 1024, LOT_FICHIERS = 400;

const LIBELLES_EXCLUS = { git: ".git", output: "output/", node_modules: "node_modules/", dist: "dist/", build: "build/", venv: ".venv/", env: ".env et .env.*", motifs: "motifs de --exclure", liens: "liens symboliques",
  sous_modules: "sous-modules", reserves: "nom réservé INDEX-ANNEXE.txt", taille: "plus de 5 Mo", binaires: "binaires", collisions: "chemins qui ne diffèrent que par la casse",
  ecriture_impossible: "noms refusés par le système de fichiers" };
/** Les exclusions non nulles, en clair : « output/ 1, binaires 2 », ou « aucun ». */
export function resumeExclus(exclus) {
  const l = CATEGORIES_EXCLUS.filter((k) => exclus && exclus[k] > 0).map((k) => `${LIBELLES_EXCLUS[k]} ${exclus[k]}`);
  return l.length ? l.join(", ") : "aucun";
}

// T25 (revue 20261217a) : l'environnement git nettoyé est UNE fonction, celle du skill intentions (lib.mjs) que `lireAuCommit` emploie aussi : importée ici, jamais
// recopiée. Absente (skill intentions absent ou plus ancien), `resoudreAnnexe` le dit et `git` échoue sans rien lancer.
const LIB_INTENTIONS = join(dirname(PREPARER_DOSSIER), "lib.mjs");
let envGitNettoye = null;
try { ({ envGitNettoye } = await import(pathToFileURL(LIB_INTENTIONS).href)); } catch { /* jugé par resoudreAnnexe */ }

/** git sans les variables qui le dirigeraient vers un autre dépôt que celui de l'annexe (`envGitNettoye` du skill intentions). */
function git(racine, args, options = {}) {
  if (typeof envGitNettoye !== "function") return { status: null, error: new Error("envGitNettoye du skill intentions est absent"), stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
  return spawnSync("git", ["-C", racine, ...args], { env: envGitNettoye(), windowsHide: true, maxBuffer: 256 * 1024 * 1024, ...options });
}
const memeChemin = (a, b) => {
  const n = (p) => resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" ? n(a).toLowerCase() === n(b).toLowerCase() : n(a) === n(b);
};

/**
 * La racine du dépôt de l'annexe et le commit figé, SHA complet. `depot` doit être la racine d'un arbre de travail git (un sous-dossier
 * élargirait l'annexe à tout le dépôt sans le dire) ; `commit` absent : HEAD. Rend { depot, commit } ou { message }.
 */
export function resoudreAnnexe(depot, commit) {
  if (typeof envGitNettoye !== "function") return { message: `--annexe : l'environnement git nettoyé du skill intentions est absent (${LIB_INTENTIONS}) ; ce skill le porte et ce module ne le recopie pas` };
  const d = resolve(depot);
  const haut = git(d, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (haut.status !== 0) return { message: `--annexe : ${d} n'est pas l'arbre de travail d'un dépôt git (git rev-parse --show-toplevel en échec)` };
  const racine = String(haut.stdout).trim();
  if (!memeChemin(racine, d)) return { message: `--annexe attend la racine du dépôt git, pas un de ses sous-dossiers : ${d} est sous ${resolve(racine)}` };
  const voulu = commit || "HEAD";
  const sha = git(d, ["rev-parse", "--verify", "--quiet", `${voulu}^{commit}`], { encoding: "utf8" });
  const v = String(sha.stdout || "").trim();
  if (sha.status !== 0 || !/^[0-9a-f]{40,64}$/.test(v)) return { message: commit ? `--commit : « ${String(commit).slice(0, 60)} » ne désigne aucun commit du dépôt de l'annexe` : "--annexe : le dépôt n'a aucun commit (HEAD ne se résout pas)" };
  return { depot: d, commit: v };
}

/**
 * T7 (revue 20261217a) : le nom sous lequel les réglages de l'annexe (references/reglages-annexe.json, `depots`) connaissent un dépôt : le nom du dossier du
 * dépôt PRINCIPAL, celui qui porte `.git`, même quand `depot` est un arbre de travail lié (`_wt-…`) dont le dossier porte un autre nom. Repli : le nom du
 * dossier de `depot`. Rend une chaîne.
 */
export function identifiantDepot(depot) {
  const c = git(depot, ["rev-parse", "--git-common-dir"], { encoding: "utf8" });
  const brut = c.status === 0 ? String(c.stdout || "").trim() : "";
  const commun = brut ? resolve(depot, brut) : null;
  const principal = commun ? (basename(commun) === ".git" ? dirname(commun) : commun) : resolve(depot);
  return basename(principal);
}

/**
 * Les motifs de --exclure, compilés : `*` dans un segment, `**` à travers les segments, `?` un caractère, sans égard à la casse. Un motif sans
 * « / » vise un nom de fichier ou de dossier à toute profondeur (`*.log`, `fixtures`) ; avec « / », un chemin depuis la racine du dépôt
 * (`docs/archive/**`, `scripts/*.py`) ; un « / » final vise un dossier et tout ce qu'il contient. Rend [{ motif, re }] ou { message }.
 */
export function compilerMotifs(motifs) {
  const sortie = [];
  for (const brut of motifs) {
    const m = String(brut || "").trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
    if (!m || m === "/" || /^\*+\/?$/.test(m)) return { message: `--exclure : motif vide ou qui exclut tout (« ${String(brut).slice(0, 40)} »)` };
    const dossier = m.endsWith("/"), corps = m.replace(/\/+$/, "");
    let re = "";
    for (let i = 0; i < corps.length; i++) {
      const c = corps[i];
      if (c === "*" && corps[i + 1] === "*") { re += corps[i + 2] === "/" ? "(?:.*/)?" : ".*"; i += corps[i + 2] === "/" ? 2 : 1; }
      else if (c === "*") re += "[^/]*";
      else if (c === "?") re += "[^/]";
      else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
    const ancre = corps.includes("/");
    sortie.push({ motif: m, re: new RegExp(`${ancre ? "^" : "(?:^|/)"}${re}${dossier ? "/" : "(?:/|$)"}`, "i") });
  }
  return sortie;
}

/** La première exclusion qui vise un fichier, d'après son chemin, son mode et sa taille ; null s'il reste candidat. */
function exclusionAvantLecture(rel, mode, taille, motifs) {
  const segments = rel.split("/"), base = segments[segments.length - 1];
  if (segments.includes(".git")) return { cat: "git" };
  if (segments[0] === "output" && segments.length > 1) return { cat: "output" };
  if (segments.slice(0, -1).includes("node_modules")) return { cat: "node_modules" };
  // T7 (revue 20261217a) : dist/, build/ et .venv/, à toute profondeur, ne sont pas lus par l'oracle des secrets (sa liste de dossiers écartés) : un fichier
  // qu'il ne lit pas ne part pas chez un tiers sans contrôle. Même règle de dossier que node_modules, nom exact et casse comprise, comme l'oracle.
  const dossiers = segments.slice(0, -1);
  if (dossiers.includes("dist")) return { cat: "dist" };
  if (dossiers.includes("build")) return { cat: "build" };
  if (dossiers.includes(".venv")) return { cat: "venv" };
  if (/^\.env(\..*)?$/i.test(base)) return { cat: "env" };
  const m = motifs.find((x) => x.re.test(rel));
  if (m) return { cat: "motifs", motif: m.motif };
  if (mode === "120000") return { cat: "liens" };
  if (mode === "160000") return { cat: "sous_modules" };
  if (rel === INDEX_ANNEXE) return { cat: "reserves" };
  if (taille > TAILLE_MAX_ANNEXE) return { cat: "taille" };
  return null;
}

/**
 * L'annexe d'un dépôt au commit figé, écrite sous `<zone>/annexe/projet/`. `motifs` : la liste brute de --exclure.
 * Rend { depot, commit, entrees: [{ rel: "projet/…", chemin, annexe: true }], fichiers, octets, exclus, motifs, renommes } ou { message }.
 */
export async function extraireAnnexe({ depot, commit, motifs = [], zone }) {
  const compiles = compilerMotifs(motifs);
  if (compiles.message) return compiles;
  let lireAuCommit;
  try { ({ lireAuCommit } = await import(pathToFileURL(PREPARER_DOSSIER).href)); } catch { /* jugé ci-dessous */ }
  if (typeof lireAuCommit !== "function") return { message: `extraction de l'annexe impossible : lireAuCommit du skill intentions est absent (${PREPARER_DOSSIER}) ; ce skill l'importe et ne le recopie pas` };
  const ls = git(depot, ["ls-tree", "-r", "-z", "-l", "--full-tree", commit]);
  if (ls.status !== 0) return { message: `extraction de l'annexe impossible : git ls-tree en échec au commit ${commit.slice(0, 12)}` };
  const exclus = Object.fromEntries(CATEGORIES_EXCLUS.map((k) => [k, 0]));
  const parMotif = Object.fromEntries(compiles.map((x) => [x.motif, 0]));
  const candidats = [];
  for (const ligne of ls.stdout.toString("utf8").split("\0")) {
    if (!ligne) continue;
    const tab = ligne.indexOf("\t");
    if (tab < 0) return { message: "extraction de l'annexe impossible : une ligne de git ls-tree est illisible" };
    const [mode, , , tailleBrute] = ligne.slice(0, tab).trim().split(/\s+/);
    const rel = ligne.slice(tab + 1), taille = Number(tailleBrute);
    const x = exclusionAvantLecture(rel, mode, Number.isFinite(taille) ? taille : 0, compiles);
    if (x) { exclus[x.cat]++; if (x.motif) parMotif[x.motif]++; continue; }
    if (!Number.isFinite(taille)) { exclus.sous_modules++; continue; }
    candidats.push({ rel, taille });
  }
  // Les contenus, par lots de `git show` ; la sortie d'un lot fait exactement la somme des tailles, ou le lot est refusé.
  const lots = [];
  let lot = [], car = 0, oct = 0;
  for (const c of candidats) {
    const longueur = commit.length + c.rel.length + 4;
    if (lot.length && (car + longueur > LOT_CARACTERES || oct + c.taille > LOT_OCTETS || lot.length >= LOT_FICHIERS)) { lots.push(lot); lot = []; car = 0; oct = 0; }
    lot.push(c); car += longueur; oct += c.taille;
  }
  if (lot.length) lots.push(lot);
  const racineAnnexe = join(zone, "annexe", DOSSIER_ANNEXE);
  const entrees = [], vus = new Set();
  let octets = 0, renommes = 0;
  for (const l of lots) {
    const sortie = lireAuCommit(depot, commit, l.map((c) => c.rel));
    const attendu = l.reduce((n, c) => n + c.taille, 0);
    if (!sortie || sortie.length !== attendu) return { message: `extraction de l'annexe impossible au commit ${commit.slice(0, 12)} : git show a ${sortie ? `rendu ${sortie.length} octets pour ${attendu} attendus` : "échoué"} sur un lot de ${l.length} fichier(s) ; rien n'est parti` };
    let pos = 0;
    for (const c of l) {
      const contenu = sortie.subarray(pos, pos + c.taille); pos += c.taille;
      if (contenu.subarray(0, 8192).includes(0)) { exclus.binaires++; continue; }
      const segments = c.rel.split("/"), base = segments[segments.length - 1];
      const instruction = INSTRUCTIONS.test(base);
      const rel = instruction ? `${c.rel}${SUFFIXE_DONNEE}` : c.rel;
      const cle = rel.toLowerCase();
      if (vus.has(cle)) { exclus.collisions++; continue; }
      const chemin = join(racineAnnexe, ...rel.split("/"));
      try { mkdirSync(dirname(chemin), { recursive: true }); writeFileSync(chemin, contenu); }
      catch { exclus.ecriture_impossible++; continue; }
      vus.add(cle);
      if (instruction) renommes++;
      octets += contenu.length;
      entrees.push({ rel: `${DOSSIER_ANNEXE}/${rel}`, chemin, annexe: true });
    }
  }
  // Un renommage qui tombe sur un fichier suivi du même nom : le second venu a été compté en collision, jamais écrasé.
  return { depot, commit, entrees, fichiers: entrees.length, octets, exclus, motifs: parMotif, renommes };
}

/**
 * T3 (revue 20261217a) : l'annexe au commit figé, pour juger les extraits d'une réponse qui cite `projet/<chemin>` (la réponse de Claude, que
 * `confronter.mjs` passe à `verifier-extraits`). Rien ne s'écrit : `fichiers` est la liste des fichiers suivis que l'extraction retiendrait avant lecture
 * (mêmes exclusions de chemin, de mode et de taille qu'`extraireAnnexe`, sauf les motifs --exclure, que l'appelant peut donner), sous le nom que l'agent leur
 * voit (`projet/AGENTS.md.donnee.txt` pour un fichier d'instructions), et `lire(nom)` rend le texte d'un fichier lu par `lireAuCommit` du skill intentions
 * (`git show <commit>:<chemin>`, jamais l'arbre de travail), ou null quand git refuse ou que la taille lue n'est pas celle du commit.
 * Rend { depot, commit, fichiers: Map(nom → { rel, taille }), lire } ou { message }.
 */
export async function ouvrirAnnexeAuCommit({ depot, commit, motifs = [] }) {
  const compiles = compilerMotifs(motifs);
  if (compiles.message) return compiles;
  let lireAuCommit;
  try { ({ lireAuCommit } = await import(pathToFileURL(PREPARER_DOSSIER).href)); } catch { /* jugé ci-dessous */ }
  if (typeof lireAuCommit !== "function") return { message: `lecture de l'annexe impossible : lireAuCommit du skill intentions est absent (${PREPARER_DOSSIER}) ; ce skill l'importe et ne le recopie pas` };
  const ls = git(depot, ["ls-tree", "-r", "-z", "-l", "--full-tree", commit]);
  if (ls.status !== 0) return { message: `lecture de l'annexe impossible : git ls-tree en échec au commit ${commit.slice(0, 12)}` };
  const fichiers = new Map();
  for (const ligne of ls.stdout.toString("utf8").split("\0")) {
    if (!ligne) continue;
    const tab = ligne.indexOf("\t");
    if (tab < 0) return { message: "lecture de l'annexe impossible : une ligne de git ls-tree est illisible" };
    const [mode, , , tailleBrute] = ligne.slice(0, tab).trim().split(/\s+/);
    const rel = ligne.slice(tab + 1), taille = Number(tailleBrute);
    if (!Number.isFinite(taille) || exclusionAvantLecture(rel, mode, taille, compiles)) continue;
    const base = rel.split("/").pop();
    fichiers.set(`${DOSSIER_ANNEXE}/${INSTRUCTIONS.test(base) ? `${rel}${SUFFIXE_DONNEE}` : rel}`, { rel, taille });
  }
  const lire = (nom) => {
    const e = fichiers.get(nom);
    if (!e) return null;
    const sortie = lireAuCommit(depot, commit, [e.rel]);
    return sortie && sortie.length === e.taille ? sortie.toString("utf8") : null;
  };
  return { depot, commit, fichiers, lire };
}
