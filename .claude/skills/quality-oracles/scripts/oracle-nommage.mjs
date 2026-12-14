#!/usr/bin/env node
// oracle-nommage — Domaine « Nommage / convention de livraison » (déterministe).
// Un fichier dont le nom se réclame de la convention (déclencheur du profil : une structure
// « <Préfixe> - <Objet> … ») DOIT matcher la regex complète — sinon FAIL localisant.
// Fichier hors déclencheur → SKIP (la convention ne s'impose qu'aux noms qui s'en réclament).
// Profil sans bloc nommage → SKIP motivé.
//
// Q3-bis (09/08/2026) : le déclencheur ne peut plus être un préfixe littéral. Depuis que le
// nom du PROJET prime sur l'émetteur, « Produit-02 - Audit SEO - 20260809k.html »
// est un livrable conforme qu'un déclencheur « commence par Digit-AI » mettait en SKIP : la
// convention échappait à son propre oracle. Le profil porte donc `declencheur` (regex) ;
// `prefixe` seul reste accepté pour les profils antérieurs.
// Contrat : JSON {oracle,domaine,artefact,verdict,findings[],non_juge[]} · exit 0/1/2.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ecrivainDeContrat } from './lib/contrat.mjs';
import { argumentsOuRefus } from './lib/arguments.mjs';
// TF-1447 : le motif d'un SKIP a une place fixe, le champ `motif` (lib/contrat.mjs) ; ici, son domicile.
const contratJSON = ecrivainDeContrat({ dernier: true });

// TF-3183 : la valeur de `--profil` n'est jamais prise pour le fichier, quel que soit l'ordre ; option inconnue ou valeur absente = refus d'usage (exit 2).
const A = argumentsOuRefus(process.argv.slice(2), { valeurs: ['--profil'] }, 'node oracle-nommage.mjs <fichier> [--profil <nom|chemin>]');
const file = A.positionnels[0];
const pArg = A.valeur('--profil');
const DOM = 'Nommage / convention de livraison';
const NJ = ['fichiers hors préfixe de convention (non couverts par la règle)', 'pertinence métier du TypeDoc/Scope choisis'];
const out = (verdict, findings, nj, code) => { process.stdout.write(contratJSON({ oracle: 'oracle-nommage', domaine: DOM, artefact: file || null, verdict, findings, non_juge: nj })); process.exit(code); };
if (!file || !fs.existsSync(file)) out('SKIP', [], ['fichier absent'], 2);

let nom = null;
// TF-2325 : `--profil` accepte le chemin d'un profil OU son nom (profils/<nom>.json), comme run-oracles et oracle-pptx.
// Avant, `--profil digit-ai` ne lisait aucun fichier et l'oracle rendait SKIP « profil sans convention de nommage ».
const SKILLDIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const profilTrouve = pArg ? ([pArg, path.join(SKILLDIR, 'profils', pArg + '.json')].find(c => fs.existsSync(c) && fs.statSync(c).isFile()) || pArg) : null;
if (pArg) { try { nom = JSON.parse(fs.readFileSync(profilTrouve, 'utf8')).nommage || null; } catch {} }
if (!nom || !nom.regex || !(nom.declencheur || nom.prefixe)) out('SKIP', [], [...NJ, 'profil sans convention de nommage'], 2);

const base = path.basename(file);
const seReclame = nom.declencheur ? new RegExp(nom.declencheur).test(base) : base.startsWith(nom.prefixe);
if (!seReclame) out('SKIP', [], [...NJ, 'nom ne se réclamant pas de la convention'], 2);

const libelle = nom.libelle || '<Projet> - <Objet> - AAAAMMJJ{a…}.<ext>';
const findings = [];
if (!new RegExp(nom.regex).test(base)) {
  const hints = [];
  if (/_/.test(base)) hints.push('underscore interdit (espaces et tirets simples)');
  // TF-2815 : l'indice ne s'arrête plus à « z » (décision du 15/11/2026 : « après z, za, zb, zc ») — z?[a-z] (a à z puis za à zz, 52 par jour, comme allouer-indice.mjs et lib-indice-nom.mjs du pilot), comme la regex des profils.
  if (!/\d{8}z?[a-z]\./.test(base)) hints.push('date AAAAMMJJ + suffixe alphabétique (a, b, c… z, puis za, zb… zz) attendus avant l\'extension');
  if ((base.match(/ - /g) || []).length < 2) hints.push('deux séparateurs «  -  » attendus : projet, objet, puis date');
  findings.push({ sev: 'bloquant', msg: 'nom hors convention « ' + libelle + ' »' + (hints.length ? ' : ' + hints.join(' ; ') : ''), where: base });
}
if (findings.length) out('FAIL', findings, NJ, 1);
out('PASS', [{ sev: 'info', msg: 'nom conforme à la convention du profil', where: base }], NJ, 0);
