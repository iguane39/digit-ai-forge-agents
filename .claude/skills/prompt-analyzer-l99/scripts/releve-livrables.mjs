#!/usr/bin/env node
// releve-livrables — garde de la fiche des prémisses (TF-2236, D-278 (c) du 07/12/2026) : relève, par commande, l'existence
// du livrable qu'un prompt va écrire et les livrables voisins du même sujet déjà présents. Chaque relevé porte sa commande, sa
// sortie, son heure et son état (`present` ou `absent`) : un fait mesuré, jamais un jugement sur le prompt.
//
// Le fait : au troisième banc de TF-2236 (06/12/2026), le prompt P1 demandait une étude d'opportunité dont une version du même
// sujet existait déjà au pilot. Les 4 relecteurs sans fiche l'ont trouvée en cherchant et l'ont notée bloquante ; la fiche ne
// relevait pas ce que le prompt allait écrire, les 4 relecteurs avec fiche n'ont pas cherché, et aucun ne l'a notée bloquante.
//
// Usage : node releve-livrables.mjs --racine <dossier où le prompt s'exécute> --livrable "<chemin>" [--livrable …]
//                                  [--sujet "<expression>"]… [--passe <n>]
//   <chemin>  : relatif à la racine, tel que le prompt le nomme ; une part variable s'écrit entre chevrons (`<jour><indice>`).
//   --sujet   : une expression du prompt qui dit le sujet du livrable (un objet que le livrable définit ou propose), cherchée
//               dans le contenu des fichiers du dossier de destination. Sans elle, seuls les noms sont relevés.
//   --passe   : la passe dont le texte nomme le livrable (1 par défaut, la fiche d'avant la passe 1).
// Relevés, par livrable : `existence` (le chemin exact, ou la part fixe du nom cherchée dans le dossier de destination et ses
// sous-dossiers) ; `voisins` par le nom (l'objet d'un nom « <Projet> - <Type> - <Objet> - … » cherché dans les noms du dossier,
// quand il diffère de la part fixe) ; `voisins` par le contenu (chaque --sujet). Un dossier de destination absent rend `absent`.
// Sortie : JSON, la liste des relevés à ajouter à `fiche_premisses` (`commande`, `dossier`, `sortie`, `heure`, `passe`,
// `livrable`, `garde`, `etat`). exit 0 relevés rendus (présent ou absent) · 2 usage · 3 prérequis absent (bash introuvable).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const valeurs = (k) => args.flatMap((a, i) => (a === k && i + 1 < args.length ? [args[i + 1]] : []));
const racine = valeurs('--racine')[0];
const livrables = valeurs('--livrable');
const sujets = valeurs('--sujet');
const passe = valeurs('--passe').length ? Number(valeurs('--passe')[0]) : 1;
if (!racine || !livrables.length || !(Number.isInteger(passe) && passe >= 1)) {
  process.stderr.write('usage : node releve-livrables.mjs --racine <dossier> --livrable "<chemin>" [--livrable …] [--sujet "<expression>"]… [--passe <n>]\n');
  process.exit(2);
}
if (!fs.existsSync(racine)) { process.stderr.write(`releve-livrables : racine absente (${racine})\n`); process.exit(2); }

const BORNE = 2500;
const heure = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const dec = -d.getTimezoneOffset(), s = dec >= 0 ? '+' : '-', a = Math.abs(dec);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${s}${p(Math.trunc(a / 60))}:${p(a % 60)}`;
};
// Un argument entre guillemets doubles pour bash : seuls « " », « \ », « $ » et l'accent grave y gardent un sens.
const q = (s) => `"${String(s).replace(/(["\\$`])/g, '\\$1')}"`;
const jouer = (commande) => {
  const h = heure();
  const r = spawnSync('bash', ['-c', commande], { cwd: racine, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error && r.error.code === 'ENOENT') { process.stderr.write('releve-livrables : PRÉREQUIS ABSENT, bash introuvable\n'); process.exit(3); }
  const out = (r.stdout || '').replace(/\r/g, '').trimEnd();
  const err = (r.stderr || '').replace(/\r/g, '').trimEnd();
  let sortie = [out, err].filter(Boolean).join('\n');
  const lignes = sortie ? sortie.split('\n').length : 0;
  if (sortie.length > BORNE) sortie = `${sortie.slice(0, BORNE)}\n[sortie coupée à ${BORNE} caractères ; ${lignes} lignes au total]`;
  return { heure: h, sortie: sortie || '(sortie vide)', present: out.length > 0 && r.status === 0 };
};

const releves = [];
const ajouter = (livrable, garde, objet, commande) => {
  const r = jouer(commande);
  releves.push({ objet, commande, dossier: path.resolve(racine).split(path.sep).join('/'), sortie: r.sortie, heure: r.heure, passe, livrable, garde, etat: r.present ? 'present' : 'absent' });
};
const EXCLURE = '-not -path "*/.git/*" -not -path "*/node_modules/*"';
for (const brut of livrables) {
  const chemin = brut.replace(/\\/g, '/').replace(/^\.\//, '');
  const dossier = path.posix.dirname(chemin);
  const nom = path.posix.basename(chemin);
  const variable = /<[^>]*>/.test(nom);
  // La part fixe du nom : la plus longue part hors chevrons, sans l'extension ni les séparateurs qui la bordent.
  const parts = nom.replace(/\.[A-Za-z0-9]{1,6}$/, '').split(/<[^>]*>/).map((x) => x.replace(/^[\s\-_.]+|[\s\-_.]+$/g, '')).filter(Boolean);
  const fixe = parts.sort((a, b) => b.length - a.length)[0] || '';
  if (!variable) ajouter(chemin, 'existence', `existence du livrable que le prompt écrit : ${chemin}`, `ls -1d -- ${q(chemin)}`);
  else if (fixe) ajouter(chemin, 'existence', `existence du livrable que le prompt écrit, part variable du nom ignorée : fichiers de ${dossier} dont le nom porte « ${fixe} »`, `find ${q(dossier)} -type f ${EXCLURE} | grep -i -F -- ${q(fixe)}`);
  else ajouter(chemin, 'existence', `existence du dossier de destination du livrable : ${dossier} (nom sans part fixe)`, `ls -1d -- ${q(dossier)}`);
  // L'objet d'un nom « <Projet> - <Type> - <Objet> » (R-4 et R-25 de la Factory), cherché seul : un voisin peut porter un autre type.
  const segments = fixe.split(' - ').map((x) => x.trim()).filter(Boolean);
  const objetNom = segments.length >= 3 ? segments.slice(2).join(' - ') : '';
  if (objetNom && objetNom !== fixe) ajouter(chemin, 'voisins', `livrables voisins par le nom : fichiers de ${dossier} dont le nom porte l'objet « ${objetNom} »`, `find ${q(dossier)} -type f ${EXCLURE} | grep -i -F -- ${q(objetNom)}`);
  for (const sujet of sujets) ajouter(chemin, 'voisins', `livrables voisins par le contenu : fichiers de ${dossier} qui citent « ${sujet} »`, `grep -r -l -i -F --exclude-dir=.git --exclude-dir=node_modules -- ${q(sujet)} ${q(dossier)}`);
}
process.stdout.write(JSON.stringify(releves, null, 1) + '\n');
