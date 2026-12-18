#!/usr/bin/env node
// oracle-secrets — Domaine « Sécurité / secrets ».
// Scanne un fichier (ou dossier) à la recherche de secrets exposés : clés privées,
// clés AWS/GCP, tokens GitHub/Slack, PAT, chaînes de connexion, affectations
// mot de passe/clé avec valeur réelle. Scanner intégré (sans dépendance) ; utilise
// gitleaks en complément s'il est installé. NE COUVRE PAS les vulnérabilités de
// dépendances (SCA : pip-audit / npm audit / OSV) → déclaré en non_juge.
// Contrat : JSON {oracle,domaine,artefact,verdict,findings[],non_juge[]} ; exit 0/1/2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ecrivainDeContrat } from './lib/contrat.mjs';
import { perimetreVersionneDemande, fichiersVersionnes, cleDeChemin } from './lib/perimetre.mjs';
// TF-1447 : le motif d'un SKIP a une place fixe, le champ `motif` (lib/contrat.mjs) ; ici, son domicile.
const contratJSON = ecrivainDeContrat({ info: true });

const target = process.argv[2];
const DOM = 'Sécurité / secrets';
const NJ = ['vulnérabilités de dépendances (SCA : pip-audit / npm audit / OSV)', 'affectation (TF-3265) : une valeur capturée qui commence par un opérateur ou une ponctuation suivie d\'une espace est lue comme du code entre 2 chaînes (avertissement), et « do-not-use », « do-not-log », « do-not-commit », « do-not-share », « do-not-ship », « do-not-store » comme des valeurs factices : un vrai secret écrit sous ces formes n\'est pas bloquant', 'secrets dans l\'historique git (scanner le dépôt, pas seulement le fichier)', 'clé privée (TF-3256) : un en-tête dont le corps n\'est pas lu comme tel (moins de 64 caractères base64 après les en-têtes RFC 1421, les \\n littéraux et la décoration de ligne lue : >, |, #, *, //, guillemets, virgule, point-virgule) est un avertissement ; un corps décoré autrement n\'est donc pas reconnu', 'gitleaks (TF-2628) : une valeur placée sur la ligne SUIVANTE d\'une affectation vide `NOM=` n\'est pas lue comme sa valeur (dotenv et shell ne la lisent pas), et la forme `curl -uadmin:mdp`, collée, que curl accepte, est rétrogradée avec les phrases où `-u` est collé au mot suivant : rien dans le texte ne la distingue de `-utilisateur:`'];
function emit(verdict, findings = [], non_juge = NJ) {
  process.stdout.write(contratJSON({ oracle: 'oracle-secrets', domaine: DOM, artefact: target || null, verdict, findings, non_juge }));
  process.exit(verdict === 'FAIL' ? 1 : verdict === 'SKIP' ? 2 : 0);
}
if (!target || !fs.existsSync(target)) emit('SKIP', [{ sev: 'info', msg: 'cible absente' }]);
// TF-1702 (lot Produit-82 20261014b, RA-3) — `--versionne` (ou QO_PERIMETRE=versionne, posé par
// run-oracles) : seul le contenu que git suit ou suivrait est jugé (lib/perimetre.mjs). Un `.env`
// ignoré n'est pas une fuite du dépôt ; il reste nommé au non_juge. Hors dépôt git : disque entier, dit.
let PERIMETRE = null;
if (perimetreVersionneDemande()) {
  const p = fichiersVersionnes(target);
  if (p.fichiers) PERIMETRE = p.fichiers;
  else NJ.push('périmètre VERSIONNÉ demandé, mais ' + p.motif + ' : le DISQUE entier est jugé (TF-1702)');
}
const horsPerimetre = [];
const dansPerimetre = f => { if (!PERIMETRE || PERIMETRE.has(cleDeChemin(f))) return true; horsPerimetre.push(f); return false; };

// TF-3256 (note 20261216c) — UN EN-TÊTE PEM SANS CORPS N'EST PAS UNE CLÉ. Une expression régulière qui cherche l'en-tête, une mention dans une
// doc et une fixture au corps de 6 caractères rendaient FAIL : 2 faux bloquants sur 6 à la relecture du commit 90c64d7. L'en-tête reste bloquant
// quand il est SUIVI D'UN CORPS : au moins 64 caractères base64, espaces et retours retirés, avant l'en-tête de fin ou la fin du texte. Sans ce
// corps, le constat devient un avertissement qui le dit. Le corps se lit après les en-têtes RFC 1421 (`Proc-Type:`, `DEK-Info:`), les échappements
// littéraux `\n` des chaînes JSON ou JS (doublés ou plus : `\\n`) et la décoration de ligne (préfixe de citation `>`, `|`, `#`, `*`, `//`, guillemet ouvrant,
// guillemet, virgule ou point-virgule fermant) ; la lecture s'arrête 4096 caractères après l'en-tête (64 suffisent pour juger).
const EN_TETE_CLE_PRIVEE = /-----BEGIN (?:RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY-----/g;
const CORPS_CLE_MIN = 64;
function aCorpsDeCle(txt, finEnTete) {
  const reste = txt.slice(finEnTete, finEnTete + 4096);
  const fin = reste.indexOf('-----END');
  const lignes = (fin >= 0 ? reste.slice(0, fin) : reste).replace(/\\+[nrt]/g, '\n').split(/\r?\n/)
    .map(l => l.replace(/^[\s>|#*"'`,;]*(?:\/\/[\s>|#*"'`,;]*)*/, '').replace(/[\s"'`,;\\)\]}]+$/, ''));
  while (lignes.length && (/^\s*$/.test(lignes[0]) || /^\s*[A-Za-z][A-Za-z0-9-]*:\s/.test(lignes[0]))) lignes.shift();
  const corps = /^[A-Za-z0-9+/=]*/.exec(lignes.join('').replace(/\s+/g, ''))[0];
  return corps.length >= CORPS_CLE_MIN;
}
// Le numéro de ligne (à partir de 1) d'un index du texte ; les index arrivent presque toujours dans l'ordre, le décompte reprend alors où il s'est arrêté.
function numeroteur(txt) {
  let pos = 0, ligne = 1;
  return i => {
    if (i < pos) { pos = 0; ligne = 1; }
    for (let k = txt.indexOf('\n', pos); k !== -1 && k < i; k = txt.indexOf('\n', pos)) { ligne++; pos = k + 1; }
    return ligne;
  };
}
const HIGH = [
  [/\bAKIA[0-9A-Z]{16}\b/, 'clé d\'accès AWS'],
  [/\bghp_[A-Za-z0-9]{36}\b/, 'token GitHub (ghp_)'],
  [/\bgithub_pat_[A-Za-z0-9_]{22,}\b/, 'GitHub fine-grained PAT'],
  [/\bAIza[0-9A-Za-z\-_]{35}\b/, 'clé API Google'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, 'token Slack'],
  [/(?:AccountKey|SharedAccessKey)=[A-Za-z0-9+/=]{20,}/, 'chaîne de connexion (clé)'],
  [/\bBearer\s+[A-Za-z0-9\-_.]{24,}\b/, 'jeton Bearer en clair']
];
const ASSIGN = /\b(pass(?:word|wd)?|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret)\b\s*[:=]\s*['"]([^'"]{6,})['"]/gi;
// F-01 (œil critique du 15/12/2026) — LA VALEUR FACTICE SE JUGE SUR LA VALEUR ENTIÈRE. L'ancienne expression, non ancrée, cherchait
// `todo`, `example`, `x{3,}`, `env[:.]`… N'IMPORTE OÙ dans la valeur : `password: "Prod-example-9fK2!xQ"` et `token = "mastodonR3alS3cret9"`
// (mas-TODO-n) rendaient PASS, rétrogradés en « valeur non réelle ». Désormais, une valeur est factice quand elle est : 1) EXACTEMENT un
// mot factice (`changeme`, `example`, `xxxx`, `****`…) ; 2) une référence d'environnement EN TÊTE (`process.env…`, `os.environ…`,
// `getenv…`, `env:…`, `env.…`) ; 3) faite de gabarits (`${…}`, `{{…}}`, `<…>`) dont le RESTE ne ressemble pas à un secret ; 4) un mot
// factice entre frontières de mot, dans une valeur qui ne RESSEMBLE PAS à un secret (`RESSEMBLE_A_UN_SECRET`, plus bas). Le reste est lu
// comme une vraie valeur : bloquant, ou rétrogradé par les autres règles de `scanText`.
const FACTICE_ENTIER = /^(?:changeme|example|redacted|placeholder|todo|x{3,}|\*{3,})$/i;
const FACTICE_BORNE = /(?<![A-Za-z0-9])(?:changeme|example|redacted|placeholder|todo|x{3,})(?![A-Za-z0-9])|\*{3,}/i;
const REFERENCE_ENV = /^(?:process\.env|os\.environ|getenv|env[:.])/i;
const GABARIT = /\$\{[^}]*\}|\{\{[^}]*\}\}|<[^>]+>/g;
// TF-3265 (annexe du pilot refusée le 17/12/2026) : « do-not-use », « do-not-log »… sont des consignes écrites pour être lues, pas des secrets.
// Liste FERMÉE d'un seul mot (revue du Trio du 17/12/2026) : « do-not-forget-me » est une phrase de passe possible, elle reste jugée.
const FACTICE_INTERDIT = /^do-not-(?:use|log|commit|share|ship|store)$/;
function estFactice(val) {
  const v = val.trim();
  if (FACTICE_ENTIER.test(v) || REFERENCE_ENV.test(v) || FACTICE_INTERDIT.test(v)) return true;
  const sansGabarit = v.replace(GABARIT, '');
  if (sansGabarit !== v) return !RESSEMBLE_A_UN_SECRET.test(sansGabarit);
  return FACTICE_BORNE.test(v) && !RESSEMBLE_A_UN_SECRET.test(v);
}

// TF-1349 (24/09/2026) — DONNÉES DE TEST ET LIBELLÉS. Mesuré chez un produit : 4 constats bloquants sur
// 5, tous faux — des mots de passe de FIXTURES et un libellé d'interface (« password: 'Mot de passe' »).
// Une affectation dans un fichier de test (dossier tests/, fixtures/, __tests__/, spec/, e2e/,
// testdata/ ; fichier *.test.*, *.spec.*, test_*.py, conftest.py) est RÉTROGRADÉE en avertissement,
// jamais retirée : elle reste nommée. Une valeur faite de mots séparés par des espaces est un libellé,
// pas un secret. Les FORMATS de jeton reconnus (HIGH : clé AWS, PAT GitHub, clé privée…) restent
// bloquants partout, fichiers de test compris : un vrai jeton dans une fixture est une fuite.
const FICHIER_DE_TEST = /(?:^|[\\/])(?:tests?|__tests__|spec|specs|fixtures?|e2e|testdata)[\\/]|(?:^|[\\/])(?:[^\\/]+\.(?:test|spec)\.[a-z0-9]+|test_[^\\/]+\.py|[^\\/]+_test\.(?:py|go)|conftest\.py)$/i;
const LIBELLE = /^[\p{L}'’.,!?:\-]+(?:\s+[\p{L}'’.,!?:\-]+)+$/u;
// TF-2988 (lot Produit-82 20261201c, RT-92, récidive de TF-1056 à 1061) — LE MOT « token » EST AUSSI L'UNITÉ DE MESURE D'UN MODÈLE DE LANGAGE.
// Une maquette d'interface de modèle a été refusée sur un libellé « premier token : "Bonjour" », sans aucun secret. Le mot `token`, seul, suivi
// de `:` ou `=` et d'une valeur entre guillemets, est rétrogradé en avertissement (nommé, jamais retiré) quand il est PRÉCÉDÉ, sur la même
// ligne, d'un mot qui le prend pour une unité : un rang (premier, dernier, prochain, suivant, précédent, 1er, first, last, next, previous), une
// quantité (chaque, par, each, per, « nombre de », un nombre) ou un coût (« coût du », « prix d'un »). « le token » ou « ce token » ne sont pas
// dans la liste : en prose ils peuvent introduire un vrai secret. Une valeur qui RESSEMBLE à un secret (12 caractères ou plus sans espace, avec
// chiffre et lettre) reste bloquante dans tous les cas : un vrai jeton collé derrière « premier token » est une fuite.
const UNITE_DE_MESURE = /(?:premier|premiers|dernier|prochain|suivant|précédent|precedent|first|last|next|previous|chaque|each|par|per|nombre\s+de|(?:coût|cout|prix)\s+(?:du|d'un|d’un)|\d+(?:er|e|ème|eme|ᵉ)?)\s+$/i;
const RESSEMBLE_A_UN_SECRET = /^(?=.*\d)(?=.*[A-Za-z])\S{12,}$/;
// TF-3265 (annexe du pilot refusée le 17/12/2026, 2 constats sur `"… pas PASS : " + JSON.stringify(f)`) : l'expression ASSIGN est insensible à la casse,
// et le verdict PASS suivi de « : » puis de la fin d'une chaîne s'y lit comme une affectation. La « valeur » capturée est alors le CODE entre 2 chaînes :
// elle commence par un opérateur ou une ponctuation suivie d'une espace (` + JSON…`, `), x`). Un mot de passe réel ne s'écrit pas ainsi.
const CODE_ENTRE_CHAINES = /^\s*[+),;]\s/;
const ligneAvant = (txt, i) => txt.slice(txt.lastIndexOf('\n', i - 1) + 1, i);
function scanText(txt, file, findings) {
  // TF-3256 : chaque constat du scanner intégré porte `ligne` (numéro à partir de 1) ; `where` garde sa forme (le fichier seul).
  const ligneDe = numeroteur(txt);
  let cleAvecCorps = null;
  for (const m of txt.matchAll(EN_TETE_CLE_PRIVEE)) {
    if (aCorpsDeCle(txt, m.index + m[0].length)) { cleAvecCorps = m; break; }
    findings.push({ sev: 'warn', msg: 'en-tête de clé privée SANS corps de clé (moins de ' + CORPS_CLE_MIN + ' caractères base64 avant l\'en-tête de fin ou la fin du texte) : une expression, une mention ou une fixture, pas une clé — rétrogradée (TF-3256)', where: file, ligne: ligneDe(m.index) });
  }
  if (cleAvecCorps) findings.push({ sev: 'bloquant', msg: 'secret probable : clé privée', where: file, ligne: ligneDe(cleAvecCorps.index) });
  for (const [re, label] of HIGH) { const m = re.exec(txt); if (m) findings.push({ sev: 'bloquant', msg: 'secret probable : ' + label, where: file, ligne: ligneDe(m.index) }); }
  // Le chemin jugé est RELATIF À LA CIBLE scannée : un dossier de test du produit compte, le dossier
  // où la cible elle-même est rangée ne compte pas (une cible fichier n'est jugée que sur son nom).
  const rel = fs.statSync(target).isDirectory() ? path.relative(target, file) : path.basename(file);
  const deTest = FICHIER_DE_TEST.test(rel);
  let m;
  while ((m = ASSIGN.exec(txt))) {
    const val = m[2], ligne = ligneDe(m.index);
    if (estFactice(val) || /^(true|false|null|none|)$/i.test(val)) findings.push({ sev: 'warn', msg: 'affectation « ' + m[1] + ' » à valeur non réelle (placeholder/env) — OK', where: file, ligne });
    // La capture a pu courir jusqu'au guillemet OUVRANT d'une vraie affectation qui suit (revue du Trio du 17/12/2026, grave) : la recherche reprend
    // juste après le mot-clé, et la zone capturée est jugée à son tour.
    else if (CODE_ENTRE_CHAINES.test(val)) { findings.push({ sev: 'warn', msg: 'affectation « ' + m[1] + ' » : la valeur capturée est du CODE entre 2 chaînes (elle commence par un opérateur), pas une valeur — rétrogradée (TF-3265)', where: file, ligne }); ASSIGN.lastIndex = m.index + m[1].length; }
    else if (LIBELLE.test(val.trim())) findings.push({ sev: 'warn', msg: 'affectation « ' + m[1] + ' » à un LIBELLÉ (mots séparés par des espaces), pas à un secret — rétrogradée (TF-1349)', where: file, ligne });
    else if (/^token$/i.test(m[1]) && UNITE_DE_MESURE.test(ligneAvant(txt, m.index)) && !RESSEMBLE_A_UN_SECRET.test(val.trim())) findings.push({ sev: 'warn', msg: 'affectation « ' + m[1] + ' » : le mot désigne ici l\'UNITÉ DE MESURE d\'un modèle de langage (« premier token », « par token »), pas un jeton d\'accès — rétrogradée (TF-2988)', where: file, ligne });
    else if (deTest) findings.push({ sev: 'warn', msg: 'valeur en clair dans un fichier de TEST : affectation « ' + m[1] + ' » — rétrogradée en avertissement (TF-1349) ; vérifier qu\'elle n\'ouvre aucun service réel', where: file, ligne });
    // `regle` (TF-3256) : le nom stable de la règle, lu par un appelant qui accepte un constat nommé (delegue-a-codex-et-gemini, --secrets-acceptes).
    else findings.push({ sev: 'bloquant', msg: 'secret en clair : affectation « ' + m[1] + ' »', where: file, ligne, regle: 'affectation-en-clair' });
  }
}
function listFiles(p) {
  const st = fs.statSync(p);
  if (st.isFile()) return [p];
  const out = [];
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (['node_modules', '.git', '.venv', 'dist', 'build'].includes(e.name)) continue;
    const fp = path.join(p, e.name);
    if (e.isDirectory()) out.push(...listFiles(fp));
    else out.push(fp);
  }
  return out;
}

const findings = [];
// F-05 (œil critique du 15/12/2026) — UN FICHIER NON LU N'EST PAS UN FICHIER PROPRE. Un fichier illisible (droits, verrou, lien
// cassé) et une erreur de scan disparaissaient sans trace : le verdict PASS valait aussi pour ce qui n'avait pas été jugé. Les deux
// sont désormais comptés et NOMMÉS au non_juge (le verdict ne change pas : le constat est dit, pas inventé).
const illisibles = [], erreursScan = [];
const nomRelatif = f => path.relative(fs.statSync(target).isDirectory() ? target : path.dirname(target), path.resolve(f)).split(path.sep).join('/');
for (const f of listFiles(target).filter(dansPerimetre)) {
  let buf; try { buf = fs.readFileSync(f); } catch { illisibles.push(f); continue; }
  if (buf.includes(0)) continue; // binaire
  try { scanText(new TextDecoder('utf-8', { fatal: false }).decode(buf), f, findings); } catch { erreursScan.push(f); }
}
for (const [liste, quoi] of [[illisibles, 'illisible(s)'], [erreursScan, 'en erreur de scan']]) {
  if (!liste.length) continue;
  const noms = liste.map(nomRelatif);
  NJ.push(noms.length + ' fichier(s) ' + quoi + ', NON jugé(s) (F-05) : ' + noms.slice(0, 5).join(', ') + (noms.length > 5 ? ' (+' + (noms.length - 5) + ')' : ''));
}
// gitleaks en complément si présent
// TF-1701 (lot Produit-82 20261014b, RA-2) — SES CONSTATS SE LISENT UN PAR UN. Le verdict ne lisait
// que le code de sortie de gitleaks : sa règle `generic-api-key` prenait pour des clés les empreintes
// SHA-256 d'un journal d'oracles (`"scripts/masquer_secrets.py": "<64 hex>"`), et l'oracle rendait
// FAIL sur la preuve d'un run. Le rapport JSON de gitleaks est lu : une valeur qui est EXACTEMENT
// une empreinte hexadécimale (16 ou 64 caractères), dans un fichier nommé comme un journal de
// run-oracles, est rétrogradée en avertissement et reste nommée ; tout autre constat, y compris dans
// un journal, reste bloquant et se localise (fichier:ligne, règle). Rapport illisible : bloquant.
const JOURNAL_ORACLES = /^(?:_oracles-journal(?:-historique)?\.jsonl?|.+\.oracles(?:-historique)?\.jsonl?|(?:.+)?\.oracles-cache\.json)$/i;
const EMPREINTE = /^(?:[0-9a-f]{16}|[0-9a-f]{64})$/;
// TF-2628 (lot Produit-82 20261112g, RT-36) — DEUX AUTRES FAUX BLOQUANTS DE GITLEAKS, rétrogradés de la même
// façon (avertissement nommé, jamais retirés). 1) `generic-api-key` : sa classe `[\s...]{0,3}` franchit la fin de
// ligne, donc `API_KEY=` VIDE suivi d'une ligne `AUTRE_VARIABLE=` capture le NOM de la variable suivante comme valeur
// (CRLF ou LF). Un constat dont la première ligne se termine par `=` seul (ni `:`, ni `=>`, ni `:=`) est une affectation
// vide : en syntaxe dotenv ou shell, la ligne d'après n'est jamais sa valeur. Une valeur ouvrant sur la ligne suivante
// après `:` (YAML) reste bloquante. 2) `curl-auth-user` : `-u` y est admis COLLÉ au mot suivant, donc « curl … -user:xyz »
// ou « -utilisateur:xyz » dans une phrase passe pour des identifiants. Une option réelle est isolée : `-u` ou `--user`
// précédé d'un blanc, suivi d'un blanc ou de `=`. La forme collée `-uadmin:mdp`, que curl accepte, est rétrogradée avec
// le reste : dit au non_juge, car rien dans le texte ne la distingue de `-utilisateur:`.
const relatifACible = f => fs.statSync(target).isDirectory() ? path.relative(target, f) : path.basename(f);
const AFFECTATION_VIDE = /^[^\r\n:>|?,=]*=[ \t]*\r?\n/;
const OPTION_CURL = /[ \t\r\n](?:-u|--user)(?:=|[ \t]+)/;
if (spawnSync(process.platform === 'win32' ? 'where' : 'which', ['gitleaks'], { encoding: 'utf8' }).status === 0) {
  const rapport = path.join(os.tmpdir(), `qo-gitleaks-${process.pid}-${Date.now()}.json`);
  const g = spawnSync('gitleaks', ['detect', '--no-git', '--no-banner', '-s', target, '--report-format', 'json', '--report-path', rapport], { encoding: 'utf8' });
  let lus = null; try { lus = JSON.parse(fs.readFileSync(rapport, 'utf8')); } catch { /* illisible : bloquant ci-dessous */ }
  try { fs.rmSync(rapport, { force: true }); } catch { /* rapport temporaire : rien à garder */ }
  // F-04 (œil critique du 15/12/2026) — SEUL `status === 1` était lu : un gitleaks qui ne se lance pas (`g.error`, statut null : binaire
  // bloqué, délai, signal) ou qui sort sur un autre code laissait le verdict PASS sans dire que le complément n'avait rien jugé. Il
  // est maintenant dit au non_juge, avec le code seul (ni sortie ni message : ils peuvent citer un fichier ou une valeur).
  if (g.status !== 0 && g.status !== 1) NJ.push('gitleaks installé mais en échec : ' + (g.error ? (g.error.code || 'erreur de lancement') : g.status !== null ? 'code ' + g.status : 'signal ' + g.signal) + ' — le complément gitleaks n\'a RIEN jugé (F-04), seul le scanner intégré a jugé');
  // TF-3301 (18/12/2026) : gitleaks sort AUSSI en 1 sur une erreur fatale (« FTL », cible illisible, rapport non écrivable), sans rapport.
  // Le code 1 sans rapport lisible était lu comme « gitleaks a détecté des secrets », bloquant sans emplacement : un faux REFUS sous charge.
  // Seule l'annonce de gitleaks lui-même (« leaks found: N », N ≥ 1) garde ce cas bloquant ; sans elle, il se dit au non_juge comme F-04.
  const annonceFuites = /leaks found:\s*[1-9]/i.test(String(g.stdout || '') + String(g.stderr || ''));
  if (g.status === 1 && (!Array.isArray(lus) || !lus.length) && !annonceFuites) NJ.push('gitleaks installé mais en échec : code 1 sans rapport lisible ni fuite annoncée (erreur fatale de gitleaks, TF-3301) — le complément gitleaks n\'a RIEN jugé, seul le scanner intégré a jugé');
  else if (g.status === 1) {
    if (!Array.isArray(lus) || !lus.length) findings.push({ sev: 'bloquant', msg: 'gitleaks annonce des fuites mais son rapport est illisible : emplacement inconnu, à rejouer (TF-3301)', where: (g.stdout || g.stderr || '').split('\n').filter(l => /leaks found/i.test(l)).slice(0, 1).join(' ').replace(/\x1b\[[0-9;]*m/g, '').trim() || '?' });
    else for (const x of lus) {
      if (x.File && !dansPerimetre(String(x.File))) continue;     // TF-1702 : hors du contenu versionné
      const ou = String(x.File || '?') + ':' + (x.StartLine ?? '?');
      if (JOURNAL_ORACLES.test(path.basename(String(x.File || ''))) && EMPREINTE.test(String(x.Secret || ''))) findings.push({ sev: 'warn', msg: 'gitleaks ' + (x.RuleID || '?') + ' sur une EMPREINTE SHA-256 d\'un journal d\'oracles, pas un secret — rétrogradée (TF-1701)', where: ou });
      else if (x.RuleID === 'generic-api-key' && AFFECTATION_VIDE.test(String(x.Match || ''))) findings.push({ sev: 'warn', msg: 'gitleaks generic-api-key sur une AFFECTATION VIDE (« ' + String(x.Match).split(/\r?\n/)[0].trim() + ' ») : la valeur capturée est le nom de la variable de la ligne suivante, pas une valeur — rétrogradée (TF-2628)', where: ou });
      else if (x.RuleID === 'curl-auth-user' && !OPTION_CURL.test(String(x.Match || ''))) findings.push({ sev: 'warn', msg: 'gitleaks curl-auth-user sur une PHRASE où `-u` / `--user` n\'est pas une option isolée (collé au mot qui suit) — rétrogradée (TF-2628)', where: ou });
      // TF-3256 : `generic-api-key` dans un fichier de TEST (même règle de chemin que l'affectation du scanner intégré, TF-1349) : avertissement nommé,
      // jamais retiré. Le chemin se juge relatif à la cible, comme dans scanText. Les autres règles de gitleaks restent bloquantes partout.
      else if (x.RuleID === 'generic-api-key' && FICHIER_DE_TEST.test(relatifACible(String(x.File || '')))) findings.push({ sev: 'warn', msg: 'gitleaks generic-api-key dans un fichier de TEST : valeur de fixture, rétrogradée en avertissement (TF-3256, comme TF-1349) ; vérifier qu\'elle n\'ouvre aucun service réel', where: ou, ligne: x.StartLine });
      else findings.push({ sev: 'bloquant', msg: 'gitleaks ' + (x.RuleID || '?') + ' : secret probable', where: ou, ...(Number.isInteger(x.StartLine) ? { ligne: x.StartLine } : {}), ...(x.RuleID ? { regle: x.RuleID } : {}) });
    }
  }
} else NJ.push('gitleaks non installé — scanner intégré utilisé (couverture moindre)');
if (PERIMETRE) {
  const noms = [...new Set(horsPerimetre.map(f => path.relative(fs.statSync(target).isDirectory() ? target : path.dirname(target), path.resolve(f)).split(path.sep).join('/')))];
  NJ.push('périmètre VERSIONNÉ (git ls-files -co --exclude-standard, TF-1702) : ' + noms.length + ' fichier(s) du disque ignoré(s) par git et NON jugé(s)'
    + (noms.length ? ' — ' + noms.slice(0, 5).join(', ') + (noms.length > 5 ? ' (+' + (noms.length - 5) + ')' : '') : ''));
}

const blocking = findings.filter(f => f.sev === 'bloquant');
if (blocking.length) emit('FAIL', findings);
emit('PASS', findings.length ? findings : [{ sev: 'info', msg: 'aucun secret détecté' }]);
