#!/usr/bin/env node
// self-test — contrôle du renvoi de contre-expertise au Trio (T18, revue 20261217a du Trio, 17/12/2026).
//
// A3 reçoit en plus l'avis de Codex et de Gemini. Les deux ensemble passent par `trio.mjs relire` ; un seul passe par
// `agent-tiers.mjs etat --verifier`, puis par `relire` lancé avec AGENT_TIERS_DEMANDE. Jamais le lanceur nu : 20 gestes du journal
// portaient `demande: null`. Le SKILL.md porte la règle ; le retrait de l'un de ses 3 éléments se voit ; et, quand le skill frère
// delegue-a-codex-et-gemini est à côté (copie installée ou arbre de forge), les commandes prescrites existent chez lui.
//
//   node self-test.mjs        Exit 0 : tous les cas tenus. 1 : un cas FAIL.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const skill = readFileSync(path.join(ICI, '..', 'SKILL.md'), 'utf8');
const FRERE = path.join(ICI, '..', '..', 'delegue-a-codex-et-gemini', 'scripts');

const renvoiAuTrio = (t) => /trio\.mjs relire/.test(t) && /etat --verifier/.test(t) && /AGENT_TIERS_DEMANDE/.test(t);
const cas = [
  ['T18 vert — SKILL.md prescrit trio.mjs relire (les 2 tiers), etat --verifier puis AGENT_TIERS_DEMANDE (un seul tiers)', renvoiAuTrio(skill)],
  ['T18 rouge — sans trio.mjs relire, la règle est refusée', !renvoiAuTrio(skill.replace(/trio\.mjs relire/g, 'agent-tiers.mjs relire'))],
  ['T18 rouge — sans etat --verifier (l\'ancien « agent-tiers.mjs etat » seul), la règle est refusée', !renvoiAuTrio(skill.replace(/etat --verifier/g, 'etat'))],
  ['T18 rouge — sans AGENT_TIERS_DEMANDE, la règle est refusée', !renvoiAuTrio(skill.replace(/AGENT_TIERS_DEMANDE/g, 'AGENT_TIERS_X'))],
];
if (existsSync(path.join(FRERE, 'trio.mjs')) && existsSync(path.join(FRERE, 'agent-tiers.mjs'))) {
  const lanceur = readFileSync(path.join(FRERE, 'agent-tiers.mjs'), 'utf8');
  cas.push(
    ['T18 vert — le lanceur frère porte etat --verifier et AGENT_TIERS_DEMANDE, que le SKILL.md prescrit', /"--verifier"/.test(lanceur) && /AGENT_TIERS_DEMANDE/.test(lanceur)],
    ['T18 vert — trio.mjs, que le SKILL.md prescrit, existe chez le skill frère', existsSync(path.join(FRERE, 'trio.mjs'))],
  );
} else console.log('SKIP T18 — le skill frère delegue-a-codex-et-gemini est absent : les commandes prescrites ne sont pas jugées ici');

for (const [libelle, tenu] of cas) console.log(`${tenu ? 'ok  ' : 'FAIL'} ${libelle}`);
const echecs = cas.filter(([, tenu]) => !tenu).length;
console.log(`\n${cas.length - echecs}/${cas.length} ok, ${echecs} FAIL`);
process.exit(echecs ? 1 : 0);
