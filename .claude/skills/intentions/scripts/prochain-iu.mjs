#!/usr/bin/env node
// prochain-iu.mjs — le premier numéro IU libre d'un produit (A.7, correction 6) : les sujets d'une revue
// continuent après le plus grand IU des revues antérieures, cherché sous output\ puis sous output\old\.
//
//   node prochain-iu.mjs --produit <racine du produit>
//
// Une revue antérieure est un fichier .md ou .json dont le nom porte « Revue - Intentions des utilisateurs »
// (les 2 formes de nom connues, avec ou sans « et note de l'application »), dans output\, output\old\ et leurs
// sous-dossiers d'un niveau. Sortie JSON : { plus_grand, prochain, revues_lues, ou }. Exit 0, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { options } from './lib.mjs';

const NOM = /Revue - Intentions des utilisateurs/i;

export function revuesAnterieures(racine) {
  const trouvees = [];
  for (const rel of ['output', path.join('output', 'old')]) {
    const d = path.join(racine, rel);
    if (!fs.existsSync(d)) continue;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isFile() && NOM.test(e.name) && /\.(md|json)$/i.test(e.name)) trouvees.push(path.join(d, e.name));
      else if (e.isDirectory() && e.name !== 'old') {
        for (const f of fs.readdirSync(path.join(d, e.name))) if (NOM.test(f) && /\.(md|json)$/i.test(f)) trouvees.push(path.join(d, e.name, f));
      }
    }
  }
  return trouvees;
}

export function prochainIu(racine) {
  let plus = 0; let ou = null;
  const revues = revuesAnterieures(racine);
  for (const f of revues) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bIU-(\d{1,4})\b/g)) {
      const n = parseInt(m[1], 10);
      if (n > plus) { plus = n; ou = path.relative(racine, f); }
    }
  }
  return { plus_grand: plus, prochain: plus + 1, revues_lues: revues.length, ou };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'prochain-iu.mjs') {
  const o = options(process.argv.slice(2), ['produit']);
  if (!o.produit || !fs.existsSync(o.produit)) { console.error('usage : node prochain-iu.mjs --produit <racine du produit>'); process.exit(2); }
  console.log(JSON.stringify(prochainIu(o.produit), null, 1));
}
