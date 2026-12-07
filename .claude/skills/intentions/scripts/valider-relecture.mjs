#!/usr/bin/env node
// valider-relecture.mjs — valide la sortie d'un relecteur (Claude, Codex ou Gemini) avant toute fusion (A.6).
//
//   node valider-relecture.mjs <sortie.json> --dossier <dossier figé> [--modele Codex]
//
// <sortie.json> est la relecture au schéma references/schema-relecture.json, ou la sortie du lanceur
// agent-tiers.mjs (son champ « json » est alors lu). Contrôles :
//   R1 la sortie suit le schéma ; sinon elle est écartée entière (verdict ECARTEE, exit 1) ;
//   R2 chaque preuve désigne un fichier du dossier figé et une ligne qui existe ;
//   R3 l'extrait cité se lit à la ligne citée, à 2 lignes près, espaces repliés ; sinon le constat n'entre pas ;
//   R4 un constat d'absence donne le périmètre et le motif cherchés ; Claude rejoue la commande au recompte (A.8) ;
//   R5 un rôle sans mauvais point le déclare (sans_defaut vrai), et un rôle qui en porte ne le déclare pas.
// Sortie : { verdict: VALIDE | ECARTEE, constats_retenus, constats_ecartes: [{ou, raison}], ... }.
// Exit 0 valide (des constats peuvent être écartés), 1 sortie écartée, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { lireJson, options, SKILLDIR } from './lib.mjs';
import { valider } from './schema.mjs';

const replier = (s) => String(s).replace(/\s+/g, ' ').trim();

export function verifierPreuve(p, dossier) {
  if (p.type === 'absence') {
    if (!Array.isArray(p.perimetre) || !p.perimetre.length || !p.motif) return 'constat d\'absence sans périmètre ou sans motif';
    return null;
  }
  const f = path.join(dossier, ...String(p.fichier).split(/[\\/]/));
  if (!fs.existsSync(f)) return `fichier ${p.fichier} absent du dossier figé`;
  const lignes = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  const [a, b] = String(p.ligne).split('-').map(Number);
  if (!(a >= 1) || a > lignes.length || (b && (b < a || b > lignes.length))) return `ligne ${p.ligne} hors du fichier ${p.fichier} (${lignes.length} lignes)`;
  const extrait = replier(p.extrait);
  const debut = Math.max(0, a - 1 - 2);
  const fin = Math.min(lignes.length, (b || a) + 2);
  const fenetre = replier(lignes.slice(debut, fin).join(' '));
  if (!fenetre.includes(extrait)) return `extrait introuvable à ${p.fichier}:${p.ligne} (2 lignes près)`;
  return null;
}

export function validerRelecture(sortie, dossier) {
  const schema = lireJson(path.join(SKILLDIR, 'references', 'schema-relecture.json'));
  const ecarts = valider(schema, sortie);
  if (ecarts.length) return { verdict: 'ECARTEE', raison: 'schéma', ecarts };
  const ecartes = []; let retenus = 0;
  sortie.roles.forEach((r, i) => {
    if (!r.mauvais_points.length && !r.sans_defaut) ecartes.push({ ou: `roles[${i}]`, raison: 'rôle sans mauvais point qui ne le déclare pas (sans_defaut)' });
    if (r.mauvais_points.length && r.sans_defaut) ecartes.push({ ou: `roles[${i}]`, raison: 'rôle déclaré sans défaut qui porte des mauvais points' });
    for (const [famille, liste] of [['bons_points', r.bons_points], ['mauvais_points', r.mauvais_points]]) {
      liste.forEach((c, j) => {
        const raisons = c.preuves.map((p) => verifierPreuve(p, dossier)).filter(Boolean);
        if (raisons.length) ecartes.push({ ou: `roles[${i}].${famille}[${j}]`, raison: raisons.join(' ; ') });
        else retenus++;
      });
    }
  });
  const incoherence = ecartes.some((e) => /sans_defaut|déclaré sans défaut/.test(e.raison));
  return { verdict: incoherence ? 'ECARTEE' : 'VALIDE', raison: incoherence ? 'déclaration sans_defaut incohérente' : null, constats_retenus: retenus, constats_ecartes: ecartes };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'valider-relecture.mjs') {
  const o = options(process.argv.slice(2), ['dossier', 'modele']);
  const f = o._[0];
  if (!f || !fs.existsSync(f) || !o.dossier) { console.error('usage : node valider-relecture.mjs <sortie.json> --dossier <dossier figé> [--modele Codex]'); process.exit(2); }
  let sortie = lireJson(f);
  if (sortie && sortie.json && !sortie.roles) sortie = sortie.json;
  const r = validerRelecture(sortie, path.resolve(o.dossier));
  console.log(JSON.stringify({ modele: o.modele || sortie.modele || null, ...r }, null, 1));
  process.exit(r.verdict === 'VALIDE' ? 0 : 1);
}
