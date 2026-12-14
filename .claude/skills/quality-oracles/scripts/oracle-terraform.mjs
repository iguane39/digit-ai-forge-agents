#!/usr/bin/env node
// oracle-terraform — Domaine « Configuration d'infrastructure (Terraform) » (TF-1492, 01/10/2026).
// Scaffoldé par write-an-oracle, puis durci.
//
// LE FAIT (lot Produit-03 - RETOURS - 20260929a, RA-48). Le fichier de variables de production
// portait budget_start_date = "2026-08-01T00:00:00Z", écrit pour une mise en production prévue le
// 26/08. Appliqué le 29/09, il a été refusé (400, « Start date for monthly time grain should not be
// prior to current month ») : 10 ressources créées sur 11, le budget absent. La valeur était juste
// le jour où elle a été écrite ; rien ne l'a rejugée contre la date d'application. Même défaut en
// juillet sur la qualification, et mesuré chez 3 produits voisins sur 4. Aucun oracle du registre ne
// jugeait une configuration d'infrastructure, et les contrôles de la chaîne (fmt -check, validate,
// plan relu) ne jugent pas une valeur contre la date où elle s'appliquera. Deuxième fait du même
// tour : la première écriture du correctif rendait fmt -check à 3, un commentaire ayant coupé le
// groupe d'alignement ; seul un passage local du contrôle standard l'a arrêtée.
//
// DEUX ÉTAPES, les standards avant la maison (R3) :
//   standard  T1 `terraform fmt -check` (le fichier, ou -recursive sur un dossier), localisé à la
//             première ligne que fmt réécrirait ; T2 `terraform validate -json` sur le dossier de
//             configuration, SANS `terraform init` : l'oracle n'écrit rien dans la cible et ne
//             télécharge rien. Fournisseur ou module non installé : T2 non jouée sur le poste, et c'est dit
//             — puis rejouée en conteneur quand docker répond (TF-3210, ci-dessous).
//             Terraform absent du poste : l'étape rend SKIP, son motif à l'appui ;
//   maison    D1 toute valeur datée écrite en dur (une chaîne qui EST une date ISO 8601, hors des
//             blocs tags et labels) dont le MOIS précède le mois d'application est refusée — la
//             plateforme refuse une date de début antérieure au mois courant. Banc du lot, joué le
//             29/09 : août au 29/09 refusée, septembre au 29 et au 30/09 acceptée, septembre au 01/10
//             refusée ; étalonné sur 4 faits d'Azure (juin refusé en juillet, juin et juillet acceptés
//             à leur mois). Date d'application : `--date-application AAAA-MM-JJ`, sinon le jour du
//             poste. Le remède prescrit, joué au banc : la date calculée à la création,
//             formatdate("YYYY-MM-01'T'00:00:00'Z'", timestamp()) avec lifecycle { ignore_changes }.
//
// T2 EN CONTENEUR (TF-3210, 14/12/2026). Le fournisseur microsoft/azuredevops 1.16.0 est bloqué sur le poste
// d'un produit de déploiement (Produit-90) par la stratégie de contrôle d'application : terraform validate n'y
// pouvait pas jouer, l'oracle rendait PASS avec T2 « non jouée », alors que la même configuration, dans l'image
// hashicorp/terraform:1.12.2, rendait « valide ». Quand T2 ne se joue pas sur le poste (fournisseur ou module non
// installé, version de Terraform hors de required_version, sortie illisible) ET que `docker version` répond, T2
// est jouée dans un conteneur de l'image de même version que le Terraform du poste (celle que required_version
// exige quand le poste n'y satisfait pas), sur une COPIE du module montée en lecture seule : le conteneur en tire
// sa propre copie de travail, y joue `terraform init -backend=false` puis `terraform validate -json`, et disparaît.
// La cible n'est jamais écrite. La copie exclut .terraform, .git, node_modules, les fichiers d'environnement
// (.env, .env.*), les états (*.tfstate*) et les fichiers de variables (*.tfvars, *.tfvars.json) : validate n'en lit
// aucun. Le verdict dit « T2 jouée en conteneur <image> ». Docker absent ou arrêté : comportement d'avant, la
// raison s'ajoute au non_juge. Un échec d'init dans le conteneur (réseau, registre, module hors de la copie) est
// dit « non jouée » avec sa cause, jamais imputé à la configuration.
//
// Usage : node oracle-terraform.mjs <fichier.tf|.tfvars|dossier> [--date-application AAAA-MM-JJ]
// Contrat JSON commun · exit 0 PASS / 1 FAIL / 2 SKIP · `etapes` porte le verdict de chaque étape,
// et tout SKIP, d'étape ou d'ensemble, porte son motif (TF-1447).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ecrivainDeContrat } from './lib/contrat.mjs';

const contratJSON = ecrivainDeContrat({ premier: true });
const args = process.argv.slice(2);
const iDate = args.indexOf('--date-application');
const dateArg = iDate >= 0 ? args[iDate + 1] : null;
const cible = args.find((a, i) => !a.startsWith('--') && !(iDate >= 0 && i === iDate + 1));
const DOM = "Configuration d'infrastructure (Terraform)";
const LIMITES = [
  'le plan et l application : l oracle ne contacte aucun fournisseur, ne lance jamais terraform init sur le poste et n écrit rien dans la cible ; seul T2 en conteneur joue init, dans le conteneur et sur une copie',
  'T2 sur une configuration dont les fournisseurs ou modules ne sont pas installés sur ce poste : jouée en conteneur quand docker répond (la version du fournisseur est celle que les contraintes résolvent le jour du jeu, hors du poste), sinon non jouée, et dite',
  'D1 : une date écrite autrement qu en chaîne ISO (horodatage numérique, date dans un texte libre), celles des blocs tags et labels, et la règle propre à chaque ressource (une fin après le début, une planification à quelques minutes dans le futur) — seul le mois est jugé contre le mois d application',
  'les fichiers .tf.json et .tfvars.json',
];
const out = (verdict, findings, nonJuge, code, extra = {}) => {
  process.stdout.write(contratJSON({ oracle: 'oracle-terraform', domaine: DOM, artefact: cible || null, verdict, findings, non_juge: nonJuge, ...extra }));
  process.exit(code);
};
const skip = (motif, extra = {}) => out('SKIP', [], [motif, ...LIMITES], 2, { motif, ...extra });

if (!cible || !fs.existsSync(cible)) skip('fichier absent');
const estDossier = fs.statSync(cible).isDirectory();
if (!estDossier && !/\.(tf|tfvars)$/i.test(cible)) skip(`extension non gérée (${path.extname(cible) || 'aucune'}) : .tf, .tfvars, ou un dossier de configuration`);
if (dateArg && !/^\d{4}-\d{2}-\d{2}$/.test(dateArg)) skip(`date d application illisible : ${dateArg} (attendu AAAA-MM-JJ)`);
const aujourdhui = new Date();
const dateApp = dateArg || [aujourdhui.getFullYear(), String(aujourdhui.getMonth() + 1).padStart(2, '0'), String(aujourdhui.getDate()).padStart(2, '0')].join('-');
const [anApp, moisApp] = dateApp.split('-').map(Number);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const ECARTES = new Set(['.terraform', '.git', 'node_modules']);
const fichiers = [];
const marcher = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!ECARTES.has(e.name)) marcher(p); }
    else if (/\.(tf|tfvars)$/i.test(e.name)) fichiers.push(p);
  }
};
if (estDossier) marcher(cible); else fichiers.push(cible);
const findings = [], nonJuge = [];
const rel = (p) => path.relative(estDossier ? cible : path.dirname(cible), p).split(path.sep).join('/') || path.basename(p);

// Ce que validate dit du POSTE et non de la configuration : fournisseurs ou modules absents ou abîmés, version de
// Terraform hors de required_version. Mesuré le 01/10/2026 sur les 33 dossiers Terraform du poste : les seuls
// constats T2 étaient de cette sorte — T2 n'est alors pas jouée sur le poste, et le motif est dit, plutôt qu'un
// faux défaut imputé à la configuration. Depuis TF-3210, elle se rejoue en conteneur quand docker répond.
const NON_INIT = /Missing required provider|Module not installed|Required plugins are not installed|missing or corrupted provider plugins|there is no package for|Backend initialization required|Inconsistent dependency lock file|terraform init/i;
const VERSION = /Unsupported Terraform Core version/i;
const DIAG_POSTE = new RegExp(`${NON_INIT.source}|${VERSION.source}`, 'i');

// ---- T2 en conteneur (TF-3210) : la copie, la version d'image, le conteneur -------------------------
// Rien de ce qui suit ne s'exécute sans que T2 ait été refusée par le poste.
const EXCLUS_COPIE = (nom) => nom === '.terraform' || nom === '.git' || nom === 'node_modules' || /^\.env(\..*)?$/i.test(nom)
  || /\.tfstate(\..*)?$/i.test(nom) || /\.tfvars(\.json)?$/i.test(nom);
const PLAFOND_COPIE = { fichiers: 5000, octets: 100 * 1024 * 1024 };
function copierModule(src, dst) {
  let fichiersN = 0, octets = 0;
  const marcher = (d, a) => {
    fs.mkdirSync(a, { recursive: true });
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (EXCLUS_COPIE(e.name)) continue;
      const p = path.join(d, e.name), q = path.join(a, e.name);
      if (e.isDirectory()) marcher(p, q);
      else if (e.isFile()) {
        fichiersN++; octets += fs.statSync(p).size;
        if (fichiersN > PLAFOND_COPIE.fichiers || octets > PLAFOND_COPIE.octets) throw new Error(`module trop gros pour une copie (plus de ${PLAFOND_COPIE.fichiers} fichiers ou ${PLAFOND_COPIE.octets / 1024 / 1024} Mo)`);
        fs.copyFileSync(p, q);
      }
    }
  };
  marcher(src, dst);
  // L'absence d'un fichier d'environnement se VÉRIFIE après la copie (contrat des agents, TF-2619).
  const restes = [];
  const chercher = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (/^\.env(\..*)?$/i.test(e.name)) restes.push(path.join(d, e.name)); if (e.isDirectory()) chercher(path.join(d, e.name)); } };
  chercher(dst);
  if (restes.length) throw new Error(`${restes.length} fichier(s) d environnement dans la copie`);
  return fichiersN;
}
// La version d'image : celle du Terraform du poste, sauf si required_version ne l'admet pas — alors la version que la
// configuration exige (l'exacte, ou la plus haute des bornes basses de =, >= et ~>), si elle satisfait la contrainte.
const numeros = (s) => s.split('.').map(Number);
const comparer = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
const CLAUSE = /^(=|!=|>=|<=|>|<|~>)?\s*(\d+(?:\.\d+){0,2})$/;
function satisfait(version, contrainte) {
  return contrainte.split(',').every((c) => {
    const m = c.trim().match(CLAUSE);
    if (!m) return true; // forme inconnue : non jugée, tenue pour satisfaite
    const op = m[1] || '=', ref = numeros(m[2]), x = numeros(version), r = comparer(x, ref);
    if (op === '=') return r === 0;
    if (op === '!=') return r !== 0;
    if (op === '>') return r > 0;
    if (op === '>=') return r >= 0;
    if (op === '<') return r < 0;
    if (op === '<=') return r <= 0;
    return r >= 0 && comparer(x.slice(0, ref.length - 1), ref.slice(0, ref.length - 1)) === 0; // ~>
  });
}
function versionImage(fichiersTf, versionPoste) {
  for (const f of fichiersTf.filter((x) => /\.tf$/i.test(x))) {
    const m = fs.readFileSync(f, 'utf8').match(/^\s*required_version\s*=\s*"([^"]+)"/m);
    if (!m) continue;
    const c = m[1].trim();
    if (satisfait(versionPoste, c)) return versionPoste;
    const bornes = c.split(',').map((x) => x.trim().match(CLAUSE)).filter((x) => x && ['=', '>=', '~>', undefined].includes(x[1]) && x[2].split('.').length === 3).map((x) => numeros(x[2]));
    if (!bornes.length) return versionPoste;
    const haute = bornes.sort(comparer).pop().join('.');
    return satisfait(haute, c) ? haute : versionPoste;
  }
  return versionPoste;
}
// La commande jouée DANS le conteneur : la copie montée en /src (lecture seule) est recopiée en /work, init sans
// backend, puis validate. Un verrou de fournisseurs écrit sur une autre plateforme est écarté au second essai.
const SCRIPT_CONTENEUR = [
  'cp -r /src/. /work/ || exit 90',
  'if ! terraform init -backend=false -input=false -no-color > /tmp/i1.log 2>&1; then',
  '  rm -f .terraform.lock.hcl',
  '  if ! terraform init -backend=false -input=false -no-color > /tmp/i2.log 2>&1; then',
  '    echo "@@INIT_ECHEC"; tail -n 40 /tmp/i2.log; exit 91',
  '  fi',
  '  echo "@@VERROU_ECARTE"',
  'fi',
  'terraform validate -json -no-color',
].join('\n');
function t2EnConteneur(dossier, version) {
  const d = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { encoding: 'utf8', timeout: 20000 });
  if (d.error || d.status !== 0 || !String(d.stdout || '').trim()) {
    const cause = d.error ? `docker introuvable sur ce poste (${d.error.code || d.error.message})`
      : `docker ne répond pas (${(String(d.stderr || '').split(/\r?\n/).find((l) => l.trim()) || 'code ' + d.status).trim().slice(0, 120)})`;
    return { joue: false, raison: `T2 en conteneur impossible : ${cause}` };
  }
  const image = `hashicorp/terraform:${version}`;
  const copie = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-terraform-t2-'));
  try {
    let fichiersCopies;
    try { fichiersCopies = copierModule(dossier, path.join(copie, 'module')); } catch (e) { return { joue: false, image, raison: `T2 en conteneur ${image} impossible : copie du module refusée (${e.message})` }; }
    const nom = `oracle-terraform-t2-${process.pid}-${Date.now().toString(36)}`;
    const r = spawnSync('docker', ['run', '--rm', '--name', nom, '-e', 'TF_IN_AUTOMATION=1', '-e', 'CHECKPOINT_DISABLE=1',
      '-v', `${path.join(copie, 'module')}:/src:ro`, '-w', '/work', '--entrypoint', 'sh', image, '-c', SCRIPT_CONTENEUR],
    { encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
    // Un délai dépassé tue la commande docker, pas le conteneur : on le retire par son nom.
    if (r.error || r.status === null) spawnSync('docker', ['rm', '-f', nom], { encoding: 'utf8', timeout: 60000 });
    const sortie = String(r.stdout || '');
    const echecInit = sortie.indexOf('@@INIT_ECHEC');
    if (echecInit >= 0) {
      const lignes = sortie.slice(echecInit).split(/\r?\n/).slice(1).map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').replace(/[│╷╵]/g, '').trim()).filter(Boolean);
      const erreur = lignes.find((l) => /^Error/.test(l)) || lignes[0] || 'sans message';
      return { joue: false, image, raison: `T2 en conteneur ${image} non jouée : terraform init a échoué dans le conteneur (${erreur.slice(0, 160)}) — réseau, registre ou module situé hors du dossier jugé, jamais imputé à la configuration` };
    }
    let j = null;
    const iJson = sortie.indexOf('{');
    if (iJson >= 0) { try { j = JSON.parse(sortie.slice(iJson)); } catch { /* dit ci-dessous */ } }
    if (!j) {
      const cause = r.error ? r.error.message : (String(r.stderr || '').trim().split(/\r?\n/).filter(Boolean).pop() || `code ${r.status}`);
      return { joue: false, image, raison: `T2 en conteneur ${image} non jouée : ${r.error ? 'conteneur interrompu' : 'sortie illisible'} (${String(cause).slice(0, 160)})` };
    }
    return { joue: true, image, diags: j.diagnostics || [], verrouEcarte: sortie.includes('@@VERROU_ECARTE'), fichiers: fichiersCopies };
  } finally { fs.rmSync(copie, { recursive: true, force: true }); }
}

// ---- étape standard : T1 terraform fmt -check, T2 terraform validate (jamais init sur le poste) ---
const etapes = {};
const tf = spawnSync('terraform', ['version', '-json'], { encoding: 'utf8', timeout: 30000 });
let versionTf = null;
if (tf.status === 0) { try { versionTf = JSON.parse(tf.stdout).terraform_version; } catch { versionTf = '?'; } }
if (!versionTf) {
  etapes.standard = { verdict: 'SKIP', motif: 'terraform introuvable sur ce poste (PATH) : fmt -check et validate non joués — installer Terraform' };
  nonJuge.push('T1 et T2 : ' + etapes.standard.motif);
} else {
  const avant = findings.length;
  let t2Etat = null;
  // T1 — la forme canonique ; -diff localise la première ligne que fmt réécrirait.
  const lancerFmt = (avecDiff) => spawnSync('terraform', ['fmt', '-check', '-list=true', ...(avecDiff ? ['-diff'] : []), '-no-color', ...(estDossier ? ['-recursive'] : []), path.resolve(cible)],
    { encoding: 'utf8', timeout: 60000, cwd: estDossier ? cible : path.dirname(cible) });
  let fmt = lancerFmt(true);
  // TF-1492 (16/10/2026) : -diff délègue à un exécutable `diff`, absent du PATH d'un poste Windows
  // sans les outils Unix. Mesuré : fmt rendait 2 (« exec: "diff": executable file not found ») et
  // T1 imputait au fichier un défaut du POSTE. Sans diff, fmt -check se rejoue sans -diff, et la
  // première ligne réécrite se localise contre la forme canonique que `terraform fmt -` rend.
  const sansDiff = fmt.status !== 0 && fmt.status !== 3 && /"diff": executable file not found/.test(String(fmt.stderr || ''));
  if (sansDiff) fmt = lancerFmt(false);
  if (fmt.status === 3 && sansDiff) {
    for (const l of (fmt.stdout || '').split(/\r?\n/)) {
      const f = l.trim();
      if (!/\.(tf|tfvars)$/.test(f)) continue;
      const abs = path.resolve(estDossier ? cible : path.dirname(cible), f);
      let n = 1;
      try {
        const brut = fs.readFileSync(abs, 'utf8');
        const canon = spawnSync('terraform', ['fmt', '-no-color', '-'], { input: brut, encoding: 'utf8', timeout: 60000 });
        if (canon.status === 0) {
          const a = brut.split(/\r?\n/), b = String(canon.stdout).split(/\r?\n/);
          const k = a.findIndex((x, i) => x !== b[i]);
          n = k < 0 ? 1 : k + 1;
        }
      } catch { /* ligne 1 par défaut : le fichier reste signalé */ }
      findings.push({ sev: 'bloquant', regle: 'T1',
        msg: `T1 — terraform fmt -check : ${path.basename(f)} n'est pas au format canonique (première ligne réécrite : ${n}) — la chaîne l'arrêterait avant le plan ; terraform fmt le corrige`,
        where: `${rel(abs)}:${n}` });
    }
  } else if (fmt.status === 3) {
    let fichier = null, ligne = 0;
    const premieres = new Map();
    for (const l of (fmt.stdout || '').split(/\r?\n/)) {
      const tete = l.match(/^--- old\/(.+)$/);
      if (tete) { fichier = tete[1]; continue; }
      const bloc = l.match(/^@@ -(\d+)/);
      if (bloc) { ligne = Number(bloc[1]) - 1; continue; }
      if (!fichier || l.startsWith('+++')) continue;
      if (l.startsWith(' ')) ligne++;
      else if (l.startsWith('-')) { ligne++; if (!premieres.has(fichier)) premieres.set(fichier, ligne); }
    }
    if (!premieres.size) for (const l of (fmt.stdout || '').split(/\r?\n/)) if (/\.(tf|tfvars)$/.test(l.trim())) premieres.set(l.trim(), 1);
    for (const [f, n] of premieres) findings.push({ sev: 'bloquant', regle: 'T1',
      msg: `T1 — terraform fmt -check : ${path.basename(f)} n'est pas au format canonique (première ligne réécrite : ${n}) — la chaîne l'arrêterait avant le plan ; terraform fmt le corrige`,
      where: `${rel(path.resolve(estDossier ? cible : path.dirname(cible), f))}:${n}` });
  } else if (fmt.status !== 0) {
    const err = String(fmt.stderr || '').replace(/\x1b\[[0-9;]*m/g, '');
    const m = err.match(/on (\S+) line (\d+)/);
    findings.push({ sev: 'bloquant', regle: 'T1', msg: `T1 — terraform fmt ne lit pas la configuration : ${(err.match(/Error: (.+)/) || [null, err.trim().split('\n')[0]])[1].slice(0, 160)}`,
      where: m ? `${rel(path.resolve(estDossier ? cible : path.dirname(cible), m[1]))}:${m[2]}` : rel(path.resolve(cible)) });
  }
  // T2 — validate sur le dossier de configuration, sans init : rien n'est écrit dans la cible.
  if (!estDossier && /\.tfvars$/i.test(cible)) nonJuge.push('T2 sans objet pour un fichier de variables seul : terraform validate ne lit pas les .tfvars');
  else {
    const dossier = estDossier ? cible : path.dirname(cible);
    const val = spawnSync('terraform', ['validate', '-json', '-no-color'], { encoding: 'utf8', timeout: 120000, cwd: dossier });
    let j = null; try { j = JSON.parse(val.stdout); } catch { /* dit ci-dessous */ }
    // La raison pour laquelle T2 n'a pas pu se jouer SUR LE POSTE (null : elle s'est jouée). Tant que cette raison
    // existe, T2 se rejoue en conteneur quand docker répond (TF-3210) ; sinon elle est dite au non_juge, comme avant.
    let t2Poste = null;
    if (!j) t2Poste = 'sortie de terraform validate illisible — ' + String(val.stderr || '').trim().split('\n')[0].slice(0, 160);
    else {
      const diags = j.diagnostics || [];
      // Ce que validate dit du POSTE et non de la configuration : fournisseurs ou modules absents ou
      // abîmés, version de Terraform hors de required_version. Mesuré le 01/10/2026 sur les 33
      // dossiers Terraform du poste : les seuls constats T2 étaient de cette sorte — T2 n'est alors
      // pas jouée, et le motif est dit, plutôt qu'un faux défaut imputé à la configuration.
      const nonInit = diags.filter((d) => NON_INIT.test(`${d.summary} ${d.detail || ''}`));
      const version = diags.filter((d) => VERSION.test(d.summary || ''));
      if (version.length) { t2Poste = `la configuration exige une autre version de Terraform que celle du poste (${versionTf}) — ${String(version[0].detail || '').split('\n')[0].slice(0, 140)}`; }
      else if (nonInit.length) t2Poste = `${String(nonInit[0].summary).split('\n')[0].slice(0, 100)} — la configuration n'est pas initialisée sur ce poste (terraform init), et l'oracle n'écrit rien dans la cible`;
      else for (const d of diags) {
        const ou = d.range ? `${rel(path.resolve(dossier, d.range.filename))}:${d.range.start.line}` : rel(dossier);
        findings.push({ sev: d.severity === 'error' ? 'bloquant' : 'warn', regle: 'T2', msg: `T2 — terraform validate : ${d.summary}${d.detail ? ' — ' + String(d.detail).split('\n')[0].slice(0, 160) : ''}`, where: ou });
      }
    }
    t2Etat = t2Poste ? 'non jouée sur le poste' : 'jouée sur le poste';
    if (t2Poste) {
      const c = t2EnConteneur(dossier, versionImage(fichiers, versionTf));
      if (!c.joue) nonJuge.push(`T2 non jouée : ${t2Poste}` + (c.raison ? ` ; ${c.raison}` : ''));
      else {
        const diagsC = c.diags;
        const posteC = diagsC.filter((d) => DIAG_POSTE.test(`${d.summary} ${d.detail || ''}`));
        if (posteC.length) nonJuge.push(`T2 non jouée : ${t2Poste} ; T2 en conteneur ${c.image} non jouée non plus : ${String(posteC[0].summary).split('\n')[0].slice(0, 100)} — ${String(posteC[0].detail || '').split('\n')[0].slice(0, 140)}`);
        else {
          t2Etat = `jouée en conteneur ${c.image}`;
          findings.push({ sev: 'info', regle: 'T2', msg: `T2 jouée en conteneur ${c.image} — impossible sur le poste (${t2Poste.split(' — ')[0]}) ; copie du module en lecture seule, ${c.fichiers} fichier(s)${c.verrouEcarte ? ', verrou des fournisseurs écarté (somme de contrôle d une autre plateforme)' : ''}`, where: rel(dossier) });
          nonJuge.push(`T2 jouée en conteneur ${c.image} : terraform init y a installé fournisseurs et modules, sur une copie du module sans .terraform, états, fichiers de variables ni fichiers d environnement ; les versions de fournisseurs sont celles que les contraintes (et le verrou, quand il passe) résolvent le jour du jeu, pas celles du poste`);
          for (const d of diagsC) {
            const ou = d.range ? `${rel(path.resolve(dossier, d.range.filename))}:${d.range.start.line}` : rel(dossier);
            findings.push({ sev: d.severity === 'error' ? 'bloquant' : 'warn', regle: 'T2', msg: `T2 (conteneur ${c.image}) — terraform validate : ${d.summary}${d.detail ? ' — ' + String(d.detail).split('\n')[0].slice(0, 160) : ''}`, where: ou });
          }
        }
      }
    }
  }
  etapes.standard = { verdict: findings.slice(avant).some((f) => f.sev === 'bloquant') ? 'FAIL' : 'PASS', terraform: versionTf, ...(t2Etat ? { t2: t2Etat } : {}) };
}

// ---- étape maison : D1, une valeur datée écrite en dur jugée contre le mois d'application ------
const DATE = /^\s*"?([\w.-]+)"?\s*=\s*"(\d{4})-(\d{2})-(\d{2})((?:[T ][0-9:.]+)?(?:Z|[+-]\d{2}:?\d{2})?)"\s*(?:(?:#|\/\/).*)?$/;
let jugees = 0, horsTags = 0;
for (const f of fichiers) {
  const lignes = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  const pile = [];
  lignes.forEach((l, i) => {
    const sansChaines = l.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/(#|\/\/).*$/, '');
    const entete = /\{\s*$/.test(sansChaines) ? l.match(/^\s*([\w-]+)((?:\s+"[^"]*")*)\s*=?\s*\{\s*(?:(?:#|\/\/).*)?$/) : null;
    const ouvre = entete ? [null, entete[1] + (entete[2] ? ' ' + entete[2].trim() : '')] : null;
    const m = l.match(DATE);
    if (m && !pile.some((b) => /^(tags|labels)$/.test(b))) {
      jugees++;
      const [, cle, an, mois, jour, suite] = m;
      if (Number(an) * 12 + Number(mois) < anApp * 12 + moisApp) {
        const contexte = pile.length ? pile.join(' › ') + ' › ' : '';
        findings.push({ sev: 'bloquant', regle: 'D1',
          msg: `D1 — ${contexte}${cle} = "${an}-${mois}-${jour}${suite}" : ${MOIS[Number(mois) - 1]} ${an}, avant le mois d'application (${MOIS[moisApp - 1]} ${anApp}, application au ${dateApp}) — une date d'effet écrite en dur périme avant d'être appliquée, la plateforme la refuse ; la calculer à la création, formatdate("YYYY-MM-01'T'00:00:00'Z'", timestamp()) avec lifecycle { ignore_changes }`,
          where: `${rel(f)}:${i + 1}` });
      }
    } else if (m) horsTags++;
    if (ouvre) pile.push(ouvre[1]);
    const net = (sansChaines.match(/\{/g) || []).length - (sansChaines.match(/\}/g) || []).length;
    if (net < 0) for (let k = 0; k < -net; k++) pile.pop();
    else if (net > 0 && !ouvre) for (let k = 0; k < net; k++) pile.push('{');
  });
}
if (horsTags) nonJuge.push(`D1 : ${horsTags} valeur(s) datée(s) dans un bloc tags ou labels, informatives, non jugées`);
const d1 = findings.filter((f) => f.regle === 'D1');
etapes.maison = jugees
  ? { verdict: d1.length ? 'FAIL' : 'PASS', valeurs_jugees: jugees, date_application: dateApp }
  : { verdict: 'SKIP', motif: 'aucune valeur datée écrite en dur : rien à juger', date_application: dateApp };
if (!jugees) nonJuge.push('D1 : ' + etapes.maison.motif);

// ---- verdict d'ensemble ------------------------------------------------------------------------
const verdicts = Object.values(etapes).map((e) => e.verdict);
const extra = { etapes, fichiers: fichiers.length };
if (findings.some((f) => f.sev === 'bloquant')) out('FAIL', findings, [...nonJuge, ...LIMITES], 1, extra);
if (!verdicts.includes('PASS')) skip(Object.values(etapes).map((e) => e.motif).filter(Boolean).join(' ; '), extra);
findings.push({ sev: 'info', msg: `conforme : ${fichiers.length} fichier(s) — étape standard ${etapes.standard.verdict}${versionTf ? ' (Terraform ' + versionTf + ')' : ''}${/^jouée en conteneur/.test(etapes.standard.t2 || '') ? ', T2 ' + etapes.standard.t2 : ''}, étape maison ${etapes.maison.verdict}`
  + (jugees ? ` (D1 sur ${jugees} valeur(s) datée(s), application au ${dateApp})` : ''), where: path.basename(cible) });
out('PASS', findings, [...nonJuge, ...LIMITES], 0, extra);
