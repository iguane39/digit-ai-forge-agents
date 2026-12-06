#!/usr/bin/env node
// poser.mjs — le nom, l'indice et la pose des fichiers d'une revue (A.11, correction 2).
//
//   node poser.mjs allouer --produit <racine> --projet <Nom> --jour AAAAMMJJ --travail <dossier de travail> [--reallouer]
//   node poser.mjs poser   --produit <racine> --travail <dossier de travail>
//   node poser.mjs etat    --travail <dossier de travail>
//
// allouer : avant le premier envoi de A.3. Exige un dossier forge\ du produit (sinon exit 2 : la racine n'est
// pas un produit). L'indice vient de allouer-indice.mjs du pilot, avec --reserver quand la session est
// identifiée (FORGE_SESSION_ID ou CLAUDE_CODE_SESSION_ID), sans lui sinon, et le dit. Deux exécutions ne
// prennent jamais le même indice : chacune revendique son radical dans un dossier de réservations du poste,
// hors de tout dépôt (création exclusive du fichier), et ce dossier est passé à l'allocateur par --aussi.
// Le marqueur de session (pose.json, dans le dossier de travail) liste les 5 fichiers que l'exécution pose.
// poser : les fichiers se préparent dans le dossier de travail sous leur nom final, puis se posent ensemble
// sous output\, le JSON en dernier : un radical sans JSON sous output\ est une pose interrompue. La reprise ne
// repose que les fichiers de son marqueur ; un nom déjà pris par un fichier étranger arrête tout avant la
// première copie (exit 4 : reprendre l'allocation par allouer --reallouer).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { options, resoudrePilot, sha256, lireJson, ecrireJson } from './lib.mjs';

export const EXTENSIONS = ['.md', '.html', '.trio-page.jsonl', '.envois.jsonl', '.json'];
const refus = (m, code = 2) => { console.error(`REFUS : ${m}`); process.exit(code); };
const marqueur = (travail) => path.join(travail, 'pose.json');
export const dossierReservations = (produit) => {
  const d = path.join(os.tmpdir(), 'intentions-reservations', sha256(path.resolve(produit).toLowerCase()).slice(0, 12));
  fs.mkdirSync(d, { recursive: true });
  return d;
};

export function allouer({ produit, projet, jour, travail, reallouer = false, env = process.env }) {
  if (!fs.existsSync(path.join(produit, 'forge'))) refus(`${produit} n'a pas de dossier forge\\ : la racine n'est pas un produit`);
  fs.mkdirSync(travail, { recursive: true });
  if (fs.existsSync(marqueur(travail))) {
    const m = lireJson(marqueur(travail));
    if (!reallouer) return { ...m, reprise: true };
    if (m.poses.length) refus('des fichiers sont déjà posés : la réallocation est refusée, la reprise repose les fichiers du marqueur');
    try { fs.rmSync(m.reservation_locale, { force: true }); } catch { /* déjà libre */ }
  }
  const pilot = resoudrePilot(env);
  if (!pilot.chemin) refus(pilot.motif);
  const session = Boolean(env.FORGE_SESSION_ID || env.CLAUDE_CODE_SESSION_ID);
  const reservations = dossierReservations(produit);
  const prefixe = `${projet} - Revue - Intentions des utilisateurs - `;
  for (let essai = 1; essai <= 8; essai++) {
    const args = [path.join(pilot.chemin, 'scripts', 'allouer-indice.mjs'), '--dossier', path.join(produit, 'output'), '--prefixe', prefixe, '--jour', jour, '--extension', '.html', '--aussi', reservations];
    if (session) args.push('--reserver');
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: produit, env });
    if (r.status !== 0) refus(`allouer-indice.mjs a rendu ${r.status} : ${String(r.stderr).trim().slice(0, 300)}`);
    const lettre = String(r.stdout).trim().split(/\s+/).pop();
    const radical = `${prefixe}${jour}${lettre}`;
    const pris = fs.readdirSync(path.join(produit, 'output')).some((f) => f.startsWith(radical + '.'));
    const revendication = path.join(reservations, `${radical}.html`);
    if (pris) continue;
    try { fs.closeSync(fs.openSync(revendication, 'wx')); } catch (e) { if (e.code === 'EEXIST') continue; throw e; }
    const m = { radical, indice: `${jour}${lettre}`, produit: path.resolve(produit), reservation_pilot: session, session_identifiee: session, voie_pilot: pilot.voie, reservation_locale: revendication, fichiers: EXTENSIONS.map((x) => radical + x), poses: [], etat: 'allouée', alloue_le: new Date().toISOString() };
    ecrireJson(marqueur(travail), m);
    return m;
  }
  refus('8 essais d\'allocation sans indice libre', 1);
}

export function poser({ produit, travail }) {
  if (!fs.existsSync(marqueur(travail))) refus('aucun marqueur de session dans le dossier de travail : allouer d\'abord');
  const m = lireJson(marqueur(travail));
  const sortie = path.join(produit, 'output');
  for (const f of m.fichiers) if (!fs.existsSync(path.join(travail, f))) refus(`fichier à poser absent du dossier de travail : ${f}`, 1);
  for (const f of m.fichiers) {
    const cible = path.join(sortie, f);
    if (fs.existsSync(cible) && !m.poses.includes(f)) refus(`le nom ${f} est déjà pris sous output\\ par un fichier qui n'est pas de cette exécution : reprendre l'allocation (allouer --reallouer)`, 4);
  }
  m.etat = 'pose en cours'; ecrireJson(marqueur(travail), m);
  // Le JSON en dernier : la liste EXTENSIONS le range ainsi.
  for (const f of m.fichiers) {
    fs.copyFileSync(path.join(travail, f), path.join(sortie, f));
    if (!m.poses.includes(f)) m.poses.push(f);
    ecrireJson(marqueur(travail), m);
  }
  m.etat = 'posée'; m.pose_le = new Date().toISOString();
  ecrireJson(marqueur(travail), m);
  try { fs.rmSync(m.reservation_locale, { force: true }); } catch { /* la pose tient lieu de réservation */ }
  return m;
}

if (process.argv[1] && path.basename(process.argv[1]) === 'poser.mjs') {
  const [mode, ...reste] = process.argv.slice(2);
  const o = options(reste, ['produit', 'projet', 'jour', 'travail']);
  if (mode === 'allouer' && o.produit && o.projet && /^\d{8}$/.test(o.jour || '') && o.travail) console.log(JSON.stringify(allouer({ produit: o.produit, projet: o.projet, jour: o.jour, travail: o.travail, reallouer: Boolean(o.reallouer) }), null, 1));
  else if (mode === 'poser' && o.produit && o.travail) console.log(JSON.stringify(poser({ produit: o.produit, travail: o.travail }), null, 1));
  else if (mode === 'etat' && o.travail) console.log(fs.existsSync(marqueur(o.travail)) ? fs.readFileSync(marqueur(o.travail), 'utf8') : '{"etat":"aucun marqueur"}');
  else { console.error('usage : node poser.mjs allouer --produit <r> --projet <Nom> --jour AAAAMMJJ --travail <d> [--reallouer] | poser --produit <r> --travail <d> | etat --travail <d>'); process.exit(2); }
}
