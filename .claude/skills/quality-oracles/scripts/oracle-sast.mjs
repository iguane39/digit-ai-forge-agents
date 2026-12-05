#!/usr/bin/env node
// oracle-sast — Domaine « Sécurité : SAST (injection / exécution dangereuse) ».
// Analyse statique du code source. Utilise semgrep / bandit s'ils sont installés
// (autorité) ; sinon, jeu de règles INTÉGRÉES déterministes (injection SQL par
// concaténation/f-string/.format(), eval/exec, shell=True, os.system, child_process.exec
// interpolé, désérialisation non sûre, innerHTML dynamique…). Verdict FAIL si motif
// bloquant. Complète oracle-secrets (secrets) et oracle-sca (dépendances).
// Contrat : JSON {oracle,domaine,artefact,verdict,findings[],non_juge[]} ; exit 0/1/2.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ecrivainDeContrat } from './lib/contrat.mjs';
import { borneVersionnee } from './lib/perimetre.mjs';
// TF-1447 : le motif d'un SKIP a une place fixe, le champ `motif` (lib/contrat.mjs) ; ici, son domicile.
const contratJSON = ecrivainDeContrat({ info: true });

const target = process.argv[2];
const DOM = 'Sécurité : SAST (injection / exécution dangereuse)';
const NJ = ['analyse de flux (taint) inter-fichiers', 'faux négatifs des patterns indirects', 'logique métier'];
let direPerimetre = () => {};   // TF-1729 : les fichiers hors du périmètre versionné se nomment au non_juge, avant toute sortie
function emit(verdict, findings = [], non_juge = NJ) {
  direPerimetre(); direPerimetre = () => {};
  process.stdout.write(contratJSON({ oracle: 'oracle-sast', domaine: DOM, artefact: target || null, verdict, findings, non_juge }));
  process.exit(verdict === 'FAIL' ? 1 : verdict === 'SKIP' ? 2 : 0);
}
if (!target || !fs.existsSync(target)) emit('SKIP', [{ sev: 'info', msg: 'cible absente' }]);
const have = c => spawnSync(process.platform === 'win32' ? 'where' : 'which', [c], { encoding: 'utf8' }).status === 0;

const CODE = ['.py', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx'];
function listFiles(p) {
  const st = fs.statSync(p);
  if (st.isFile()) return [p];
  const out = [];
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (['node_modules', '.git', '.venv', 'dist', 'build', '__pycache__'].includes(e.name)) continue;
    const fp = path.join(p, e.name);
    if (e.isDirectory()) out.push(...listFiles(fp)); else out.push(fp);
  }
  return out;
}
// TF-1729 — `--versionne` (ou QO_PERIMETRE=versionne, posé par run-oracles --versionne) : seul le code
// que git suit ou suivrait est jugé, comme oracle-secrets depuis TF-1702 ; les règles intégrées comme
// les constats de semgrep et de bandit. Un fichier ignoré par git est nommé au non_juge, jamais jugé.
const borne = borneVersionnee(target, NJ);
direPerimetre = borne.dire;
const codeFiles = listFiles(target).filter(f => CODE.includes(path.extname(f).toLowerCase())).filter(borne.dans);
if (!codeFiles.length) emit('SKIP', [{ sev: 'info', msg: 'aucun fichier de code source' + (borne.actif ? ' dans le périmètre versionné' : '') }]);
const horsBorne = f => borne.actif && f && !borne.dans(path.resolve(String(f)));   // constat d'un outil hors du périmètre

const SQLKW = /\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|WHERE|FROM)\b/i;
// TF-1705 (lot Produit-82 20261014c, RA-4) — `%s` et `%(nom)s` écrits DANS le littéral sont les
// marqueurs des paramètres liés de psycopg (`execute("… ANY(%s)", (ids,))`) : ce n'est pas un
// formatage. La règle « concaténée/formatée » se confirme donc sur la ligne aux littéraux VIDÉS :
// seul un `%` ou un `+` posé HORS de la chaîne (`"…'%s'" % nom`, `"…'" + nom`, `sql + "…"`) reste
// une injection. Les littéraux d'une ligne sont vidés, triples guillemets d'abord, échappements tenus.
const sansLitteraux = ln => ln.replace(/("""|''')[\s\S]*?\1|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
const SQL_FORMATEE_HORS_LITTERAL = /\bexecute(?:script)?\s*\([^)]*(?:%\s*[A-Za-z_(\[{]|\+\s*[A-Za-z_("']|[A-Za-z0-9_)\]"']\s*\+)/i;
// règles intégrées : [regex, sévérité, message, langs]
// TF-1730 (15/10/2026, constat de TF-1705) — deux formes que la règle f-string ne voyait pas : la
// chaîne formatée par `.format()` passée à execute() (`execute("… '{}'".format(nom))`, ce que bandit
// B608 accuse et la règle intégrée non), et la f-string à préfixe `rf`/`fr` ou entre triples
// guillemets. Le littéral doit porter une accolade et être suivi de `.format(` : une requête
// paramétrée (`execute("… %s", (nom,))`) et un `.format()` hors d'execute() ne sont pas accusés.
const RULES = [
  [/\b(?:cursor\.)?execute(?:script)?\s*\(\s*(?:f[rb]?|[rb]f)("""|'''|"|')(?:(?!\1)[^\\]|\\.)*?\{/i, 'bloquant', 'injection SQL : f-string dans execute()', 'py'],
  [/\bexecute(?:script)?\s*\(\s*[rbu]?("""|'''|"|')(?:(?!\1)[^\\]|\\.)*?\{[^}]*\}(?:(?!\1)[^\\]|\\.)*?\1\s*\.\s*format\s*\(/i, 'bloquant', 'injection SQL : chaîne formatée par .format() dans execute()', 'py'],
  [/\b(?:cursor\.)?execute(?:script)?\s*\([^)]*(?:%|\+)\s*[A-Za-z_]/i, 'bloquant', 'injection SQL : chaîne concaténée/formatée dans execute()', 'py'],
  [/\b(?:query|execute|raw)\s*\(\s*`[^`]*\$\{/i, 'bloquant', 'injection SQL : template literal ${} dans une requête', 'js'],
  [/\b(?:query|execute)\s*\([^)]*\+[^)]*/i, 'warn', 'requête construite par concaténation (vérifier paramétrage)', 'js'],
  [/\beval\s*\(/, 'bloquant', 'exécution dynamique : eval()', 'any'],
  [/\bnew\s+Function\s*\(/, 'bloquant', 'exécution dynamique : new Function()', 'js'],
  [/\bexec\s*\(/, 'warn', 'exec() — exécution dynamique (contexte à vérifier)', 'py'],
  [/subprocess\.[A-Za-z_]+\([^)]*shell\s*=\s*True/i, 'bloquant', 'subprocess shell=True (injection de commande)', 'py'],
  [/\bos\.system\s*\(/, 'bloquant', 'os.system() (injection de commande)', 'py'],
  [/child_process\.\w*exec\w*\s*\(\s*[`'"][^`'"]*(?:\$\{|"\s*\+|'\s*\+)/i, 'bloquant', 'child_process.exec interpolé (injection de commande)', 'js'],
  [/yaml\.load\s*\((?![^)]*Safe)/i, 'warn', 'yaml.load sans SafeLoader', 'py'],
  [/\bpickle\.loads?\s*\(/, 'warn', 'désérialisation pickle (source non fiable ?)', 'py'],
  [/dangerouslySetInnerHTML/, 'warn', 'dangerouslySetInnerHTML (XSS potentiel)', 'js'],
  [/\.innerHTML\s*=\s*(?!['"`])/, 'warn', 'affectation innerHTML dynamique (XSS potentiel)', 'js']
];
const langOf = ext => ext === '.py' ? 'py' : 'js';

const findings = [];
for (const f of codeFiles) {
  let txt; try { txt = fs.readFileSync(f, 'utf8'); } catch { continue; }
  const lang = langOf(path.extname(f).toLowerCase());
  const lines = txt.split(/\r?\n/);
  lines.forEach((ln, i) => {
    for (const [re, sev, msg, rl] of RULES) {
      if (rl !== 'any' && rl !== lang) continue;
      if (re.test(ln)) {
        if (/injection SQL/.test(msg) && !SQLKW.test(ln) && !SQLKW.test(lines[i + 1] || '')) continue; // exiger un mot-clé SQL proche
        if (/concaténée\/formatée/.test(msg) && !SQL_FORMATEE_HORS_LITTERAL.test(sansLitteraux(ln))) continue; // TF-1705
        findings.push({ sev, msg, where: path.relative(process.cwd(), f) + ':' + (i + 1) });
      }
    }
  });
}
// outils faisant autorité si présents (complètent le repli)
// TF-1349 (24/09/2026) — L'ÉCHELLE DE RÉSOLUTION DE SEMGREP : le PATH, puis `uvx semgrep`. Mesuré chez
// un produit : semgrep, absent du PATH mais joignable par uvx, a trouvé un constat réel que cet oracle
// rendait PASS sur ses seules règles intégrées. Une voie qui échoue (téléchargement, sortie hors JSON)
// se DIT au non_juge, elle ne se tait plus.
// TF-3022 (lot Produit-89 20261201a) — LE BARREAU CONTENEUR. Le 01/12/2026, `uvx --from semgrep semgrep` échouait sur un poste
// (os error 4551, stratégie de contrôle des applications) : l'oracle rendait PASS sur ses règles intégrées et déclarait une
// couverture moindre, alors que semgrep 1.140.0 en conteneur Docker, sur le même poste, jouait 267 règles sur 88 fichiers et
// trouvait 1 constat réel (AES-GCM sans authTagLength) que les règles intégrées n'avaient pas vu. L'échelle devient : semgrep du
// PATH, puis `uvx semgrep`, puis semgrep EN CONTENEUR (image ÉPINGLÉE, montée en lecture seule) ; la voie suivante n'est tentée que
// si la précédente n'a rendu aucun JSON, et chaque voie qui échoue se DIT au non_juge. Le conteneur n'est tenté que si l'image
// épinglée est DÉJÀ sur le poste (`docker image inspect`) : l'oracle ne tire jamais 1,4 Go de lui-même, il dit la commande à jouer.
// QO_SAST_SEMGREP, QO_SAST_UVX et QO_SAST_DOCKER désignent l'outil à la place de la commande du PATH (recette : outil simulé ; un
// chemin injouable simule l'absence), comme QO_SCA_UVX chez oracle-sca.
const IMAGE_SEMGREP = 'semgrep/semgrep:1.140.0';
const outilSast = (nom, variable) => {
  const force = process.env[variable];
  if (!force) return { cmd: nom, pre: [] };
  return /\.(mjs|cjs|js)$/i.test(force) ? { cmd: process.execPath, pre: [force] } : { cmd: force, pre: [] };
};
const repond = (o, args) => { try { const r = spawnSync(o.cmd, [...o.pre, ...args], { encoding: 'utf8', timeout: 30000 }); return r.error === undefined && r.status === 0; } catch { return false; } };
const voiesSemgrep = [];
const oSemgrep = outilSast('semgrep', 'QO_SAST_SEMGREP'), oUvx = outilSast('uvx', 'QO_SAST_UVX'), oDocker = outilSast('docker', 'QO_SAST_DOCKER');
const dispo = (variable, nom, o) => (process.env[variable] ? repond(o, ['--version']) : have(nom));
if (dispo('QO_SAST_SEMGREP', 'semgrep', oSemgrep)) voiesSemgrep.push({ cmd: oSemgrep.cmd, args: [...oSemgrep.pre, '--quiet', '--json', '--config', 'auto', target], voie: 'semgrep (PATH)', delai: 300000 });
if (dispo('QO_SAST_UVX', 'uvx', oUvx)) voiesSemgrep.push({ cmd: oUvx.cmd, args: [...oUvx.pre, 'semgrep', '--quiet', '--json', '--config', 'auto', target], voie: 'uvx semgrep', delai: 300000 });
const cibleEstDossier = fs.statSync(target).isDirectory();
const montage = path.resolve(cibleEstDossier ? target : path.dirname(target));
const cibleConteneur = cibleEstDossier ? '/src' : '/src/' + path.basename(target);
let conteneurAbsent = null;
if (dispo('QO_SAST_DOCKER', 'docker', oDocker)) {
  if (repond(oDocker, ['image', 'inspect', IMAGE_SEMGREP])) voiesSemgrep.push({ cmd: oDocker.cmd, args: [...oDocker.pre, 'run', '--rm', '-v', montage + ':/src:ro', '-w', '/src', IMAGE_SEMGREP, 'semgrep', '--quiet', '--json', '--config', 'auto', cibleConteneur], voie: 'semgrep en conteneur (' + IMAGE_SEMGREP + ')', delai: 600000, conteneur: true });
  else conteneurAbsent = 'image ' + IMAGE_SEMGREP + ' absente du poste (docker pull ' + IMAGE_SEMGREP + ' pour ouvrir la voie conteneur)';
}
if (voiesSemgrep.length) {
  const echecs = [];
  let joue = null;
  for (const v of voiesSemgrep) {
    const g = spawnSync(v.cmd, v.args, { encoding: 'utf8', timeout: v.delai });
    let lu = null; try { lu = JSON.parse(g.stdout || ''); } catch { /* sortie illisible : dite plus bas */ }
    if (!lu) { echecs.push(v.voie + ' injoignable (exit ' + g.status + (g.error ? ', ' + g.error.code : '') + ')'); continue; }
    // En conteneur, le chemin d'un constat est celui du montage (/src/...) : il se ramène au chemin de la cible, comme les autres voies.
    const vers = r => (v.conteneur && typeof r.path === 'string' && r.path.startsWith('/src') ? path.join(montage, r.path.slice('/src'.length)) : r.path);
    (lu.results || []).filter(r => !horsBorne(vers(r))).forEach(r => findings.push({ sev: 'bloquant', msg: 'semgrep ' + (r.check_id || '').split('.').pop(), where: (vers(r) || '') + ':' + (r.start && r.start.line) }));
    joue = v;
    break;
  }
  for (const e of echecs) NJ.push(e + (joue ? ' — voie suivante jouée' : ' — règles intégrées seules (couverture moindre)'));
  if (joue && joue.conteneur) NJ.push('semgrep joué EN CONTENEUR (' + IMAGE_SEMGREP + ', cible montée en lecture seule) : les voies du poste ont échoué ou manquent (TF-3022)');
  if (!joue && conteneurAbsent) NJ.push('voie conteneur non tentée : ' + conteneurAbsent);
} else NJ.push('semgrep non installé et uvx absent' + (conteneurAbsent ? ' ; voie conteneur : ' + conteneurAbsent : '') + ' — règles intégrées utilisées (couverture moindre)');
if (have('bandit') && codeFiles.some(f => f.endsWith('.py'))) {
  const b = spawnSync('bandit', ['-r', target, '-f', 'json'], { encoding: 'utf8', timeout: 120000 });
  try { (JSON.parse(b.stdout || '{}').results || []).filter(r => !horsBorne(r.filename)).forEach(r => { if (/HIGH|MEDIUM/i.test(r.issue_severity)) findings.push({ sev: r.issue_severity === 'HIGH' ? 'bloquant' : 'warn', msg: 'bandit ' + r.test_id + ' ' + r.issue_text.slice(0, 60), where: r.filename + ':' + r.line_number }); }); } catch {}
}

const blocking = findings.filter(f => f.sev === 'bloquant');
if (blocking.length) emit('FAIL', findings);
emit('PASS', findings.length ? findings : [{ sev: 'info', msg: 'aucun motif d\'injection / exécution dangereuse détecté (' + codeFiles.length + ' fichier[s])' }]);
