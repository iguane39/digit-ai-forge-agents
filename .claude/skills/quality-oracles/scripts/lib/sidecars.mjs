// sidecars.mjs — OÙ UN SIDECAR S'ÉCRIT, ET CE QU'IL A LE DROIT DE NOMMER (TF-2521).
//
// LE FAIT (14 et 15/11/2026). Le contrôle de lisibilité que le hook `qo-gate-write` joue après l'édition d'un
// .md lance run-oracles, qui écrivait trois fichiers à côté du document : `<doc>.oracles.json`,
// `<doc>.oracles-cache.json`, `<doc>.oracles-historique.jsonl`. Deux défauts :
//   · dans une FORGE (dépôt `digit-ai-forge-*`), ces trois fichiers apparaissaient non suivis à la racine après CHAQUE
//     édition d'un .md ; une forge n'a aucune raison de les enregistrer, et chacune n'en ignorait qu'une partie ;
//   · dans un ARBRE LIÉ (`git worktree add`, `.claude\worktrees\agent-…`), le sidecar inscrivait le chemin de cet arbre
//     (`cible` absolu, `file`, `release` et clés d'empreinte relatifs au dossier courant : `..\_wt-x\doc.md`). Commité à la
//     fusion, il cite un dossier qui n'existera plus, et ses clés ne se résolvent plus depuis la racine du dépôt.
//
// CE QUI EST FAIT, et ce qui ne l'est pas :
//   · FORGE → le sidecar s'écrit sous `.oracles/` de la racine du dépôt, en rejouant le chemin relatif du dossier de la
//     cible (même doctrine que TF-0501 sous output/). Le dossier `.oracles/` porte son propre `.gitignore` (`*`) : la
//     forge n'a rien à déclarer, et rien n'y apparaît non suivi quel que soit son `.gitignore`.
//   · PRODUIT et PILOT → inchangés : ils enregistrent leurs sidecars, à côté du document comme avant. La règle vise les
//     forges, pas les produits (noté le 14/11/2026 : « ne rien écrire hors du pilot » les retirerait aux produits).
//   · ARBRE LIÉ (n'importe quel dépôt) → les chemins inscrits sont relatifs à la racine de l'arbre, donc à celle du dépôt
//     principal (même disposition), et `cible` redevient le chemin absolu du dépôt PRINCIPAL. C'est la forme que
//     `oracle-sidecars-arbre-lie --corriger` du pilot produit après coup : le sidecar naît déjà corrigé.
//
// UNE FORGE se reconnaît au nom de la racine du dépôt principal (`digit-ai-forge-*`), ou à celui de son remote `origin`
// quand le clone porte un autre nom. Limite déclarée : un clone d'une forge, sans remote, sous un autre nom, n'est pas
// reconnu et garde l'ancien comportement.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const cle = (p) => { const r = path.resolve(p); return process.platform === 'win32' ? r.toLowerCase() : r; };
const git = (dossier, ...a) => spawnSync('git', ['-C', dossier, ...a], { encoding: 'utf8', timeout: 20000 });
const NOM_FORGE = /^digit-ai-forge-/i;

/** Ce dépôt est-il une forge ? Fonction pure : le nom de la racine principale, sinon celui du remote. */
export function estForge(racinePrincipale, urlOrigine) {
  if (NOM_FORGE.test(path.basename(String(racinePrincipale || '')))) return true;
  const fin = String(urlOrigine || '').trim().replace(/\.git$/i, '').split(/[\\/:]/).pop() || '';
  return NOM_FORGE.test(fin);
}

/** Le contexte de dépôt d'une cible : `{ arbre, principal, lie, forge }` (chemins natifs, absolus), ou null hors dépôt git.
 *  `arbre` = racine de l'arbre qui contient la cible ; `principal` = premier arbre de `git worktree list` ; `lie` = les deux diffèrent. */
export function contexteDepot(cible) {
  const abs = path.resolve(cible);
  let dossier = path.dirname(abs);
  try { if (fs.statSync(abs).isDirectory()) dossier = abs; } catch { /* cible absente : on part du dossier parent */ }
  const haut = git(dossier, 'rev-parse', '--show-toplevel');
  if (haut.status !== 0 || !haut.stdout.trim()) return null;
  const arbre = path.normalize(haut.stdout.trim());
  let principal = arbre;
  // `--path-format=absolute` date de git 2.31 ; plus ancien, la sortie est relative au dossier interrogé.
  let commun = git(dossier, 'rev-parse', '--path-format=absolute', '--git-common-dir').stdout.trim();
  if (!commun) {
    const brut = git(dossier, 'rev-parse', '--git-common-dir');
    if (brut.status === 0 && brut.stdout.trim()) commun = path.resolve(dossier, brut.stdout.trim());
  }
  if (commun) {
    const c = path.normalize(commun);
    if (path.basename(c).toLowerCase() === '.git') principal = path.dirname(c);
  }
  const lie = cle(arbre) !== cle(principal);
  const origine = git(dossier, 'config', '--get', 'remote.origin.url');
  return { arbre, principal, lie, forge: estForge(principal, origine.status === 0 ? origine.stdout : '') };
}

/** Le dossier où une FORGE écrit les sidecars d'un dossier donné : `<arbre>/.oracles/<chemin relatif>`. Null si le dossier est hors de l'arbre. */
export function dossierSidecarsForge(ctx, dossier) {
  const r = path.relative(ctx.arbre, path.resolve(dossier));
  if (r.startsWith('..') || path.isAbsolute(r)) return null;
  return path.join(ctx.arbre, '.oracles', r);
}

/** Crée le dossier des sidecars d'une forge, et pose `.oracles/.gitignore` (`*`) s'il manque : le dossier ne se déclare jamais non suivi. */
export function preparerDossierForge(ctx, dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  const ignore = path.join(ctx.arbre, '.oracles', '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n', 'utf8');
}

/** Le chemin d'un fichier tel que le sidecar l'inscrit : relatif à la racine de l'arbre (`.` pour la racine elle-même). */
export function relatifArbre(ctx, f) {
  return path.relative(ctx.arbre, path.resolve(f)) || '.';
}

/** `cible` du journal : dans un arbre lié, le même chemin sous le dépôt PRINCIPAL ; ailleurs, tel que reçu. */
export function cibleInscrite(ctx, cible) {
  if (!ctx || !ctx.lie) return cible;
  const r = path.relative(ctx.arbre, path.resolve(cible));
  if (r.startsWith('..') || path.isAbsolute(r)) return cible;
  return r ? path.join(ctx.principal, r) : ctx.principal;
}
