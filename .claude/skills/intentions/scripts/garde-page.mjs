#!/usr/bin/env node
// garde-page.mjs — décide quelle page se livre (C.9, corrections 3, 4 et 5) et l'écrit dans le JSON de la revue.
//
//   node garde-page.mjs --revue <revue.json> --decision <decision.json> [--ecrire]
//
// decision.json : { "base": { "oracles": {"<oracle>": "PASS|FAIL|SKIP", ...}, "notes": {"I1":n,"I2":n,"I3":n,"I4":n,
//   "lisibilite":n,"accessibilite":n} }, "finale": { même forme } | null, "fonctions_cassees": ["..."] }
// Règles :
//   - la page de base qui échoue un oracle de page rend la revue « remise partielle », avec la liste des fonctions
//     cassées (correction 3) ; un SKIP sur la page de base se nomme comme un écart, il ne casse rien ;
//   - la page finale remplace la page de base seulement si elle passe TOUS les oracles de page (un SKIP vaut
//     échec pour une page améliorée) et si sa note sur 30 dépasse celle de la base d'au moins 2 points
//     (correction 5) ; à moins de 2 points, la page de base reste ;
//   - le champ page_livree { page, raison } du JSON porte la décision (correction 4) ; --ecrire l'y écrit, et
//     le Markdown et la page se dérivent ensuite une seule fois, à A.11.
// Exit 0 décision rendue, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { lireJson, ecrireJson, options } from './lib.mjs';

export const LIGNES_RUBRIQUE = ['I1', 'I2', 'I3', 'I4', 'lisibilite', 'accessibilite'];
export const ECART_MINIMAL = 2;
export const total = (notes) => LIGNES_RUBRIQUE.reduce((s, k) => s + (Number(notes?.[k]) || 0), 0);

export function decider(decision) {
  const base = decision.base || {};
  const echecsBase = Object.entries(base.oracles || {}).filter(([, v]) => v === 'FAIL').map(([k]) => k);
  const skipsBase = Object.entries(base.oracles || {}).filter(([, v]) => v === 'SKIP').map(([k]) => k);
  const nBase = total(base.notes);
  const out = { note_base: nBase, note_finale: null, statut_remise: echecsBase.length ? 'remise partielle' : 'complète', fonctions_cassees: echecsBase.length ? (decision.fonctions_cassees?.length ? decision.fonctions_cassees : echecsBase.map((o) => `page de base refusée par ${o}`)) : [], ecarts_base: skipsBase.map((o) => `${o} non joué sur la page de base (SKIP)`) };
  const fin = decision.finale;
  if (!fin) return { ...out, page: 'base', raison: `Page de base livrée : aucune variante tierce n'a été reportée (note de la base ${nBase} sur 30).` };
  const nFin = total(fin.notes);
  out.note_finale = nFin;
  const nonPasse = Object.entries(fin.oracles || {}).filter(([, v]) => v !== 'PASS').map(([k, v]) => `${k} ${v}`);
  if (!Object.keys(fin.oracles || {}).length) nonPasse.push('aucun oracle joué');
  if (nonPasse.length) return { ...out, page: 'base', raison: `Page de base livrée : la page améliorée ne passe pas les oracles de page (${nonPasse.join(', ')}) ; un SKIP vaut échec pour elle.` };
  if (nFin - nBase < ECART_MINIMAL) return { ...out, page: 'base', raison: `Page de base livrée : la page améliorée note ${nFin} sur 30 contre ${nBase} pour la base, un écart de ${nFin - nBase} point(s), sous les ${ECART_MINIMAL} points exigés.` };
  return { ...out, page: 'améliorée', raison: `Page améliorée livrée : elle passe tous les oracles de page et note ${nFin} sur 30 contre ${nBase} pour la base.` };
}

if (process.argv[1] && path.basename(process.argv[1]) === 'garde-page.mjs') {
  const o = options(process.argv.slice(2), ['revue', 'decision']);
  if (!o.revue || !o.decision || !fs.existsSync(o.revue) || !fs.existsSync(o.decision)) { console.error('usage : node garde-page.mjs --revue <revue.json> --decision <decision.json> [--ecrire]'); process.exit(2); }
  const d = decider(lireJson(o.decision));
  if (o.ecrire) {
    const revue = lireJson(o.revue);
    revue.page_livree = { page: d.page, raison: d.raison };
    revue.statut_remise = d.statut_remise;
    revue.fonctions_cassees = d.fonctions_cassees;
    ecrireJson(o.revue, revue);
  }
  console.log(JSON.stringify(d, null, 1));
}
