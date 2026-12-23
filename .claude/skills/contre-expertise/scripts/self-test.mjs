#!/usr/bin/env node
// self-test — contrôle du renvoi de contre-expertise au Trio (T18, revue 20261217a du Trio, 17/12/2026).
//
// A3 reçoit en plus l'avis de Codex et de Gemini. Les deux ensemble passent par `trio.mjs relire --objet <objet>` ; un seul passe par
// `trio.mjs relire --agent codex|antigravity --objet <objet>` (Trio-25, C1 et C2 : l'objet est obligatoire, la voie d'un tiers seul est trio.mjs).
// Jamais le lanceur nu : 20 gestes du journal portaient `demande: null` (T18), 12 sur 26 n'avaient pas d'objet dit (Trio-25). Le SKILL.md porte la règle ;
// le retrait de l'un de ses 3 éléments se voit ; et, quand le skill frère delegue-a-codex-et-gemini est à côté (copie installée ou arbre de forge),
// les commandes prescrites existent chez lui.
//
//   node self-test.mjs        Exit 0 : tous les cas tenus. 1 : un cas FAIL.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const skill = readFileSync(path.join(ICI, '..', 'SKILL.md'), 'utf8');
const FRERE = path.join(ICI, '..', '..', 'delegue-a-codex-et-gemini', 'scripts');

// Trio-25 : la règle tient en 3 éléments, trio.mjs relire, --agent (un seul tiers) et --objet (obligatoire) ; le lanceur nu et AGENT_TIERS_DEMANDE n'y figurent plus comme voie.
const renvoiAuTrio = (t) => /trio\.mjs relire --objet/.test(t) && /trio\.mjs relire --agent codex\|antigravity --objet/.test(t);
const cas = [
  ['Trio-25 vert — SKILL.md prescrit trio.mjs relire --objet (les 2 tiers) et trio.mjs relire --agent --objet (un seul tiers)', renvoiAuTrio(skill)],
  ['Trio-25 rouge — sans trio.mjs relire, la règle est refusée', !renvoiAuTrio(skill.replace(/trio\.mjs relire/g, 'agent-tiers.mjs relire'))],
  ['Trio-25 rouge — sans --objet (le lanceur ou trio.mjs sans objet est refusé), la règle est refusée', !renvoiAuTrio(skill.replace(/--objet/g, '--sujet'))],
  ['Trio-25 rouge — sans --agent (l\'ancien « agent-tiers.mjs etat --verifier » puis relire avec AGENT_TIERS_DEMANDE), la règle est refusée', !renvoiAuTrio(skill.replace(/--agent codex\|antigravity/g, 'etat --verifier'))],
  ['Trio-25 vert — SKILL.md ne prescrit plus le lanceur nu lancé avec AGENT_TIERS_DEMANDE', !/AGENT_TIERS_DEMANDE=/.test(skill) && !/agent-tiers\.mjs relire/.test(skill)],
];
if (existsSync(path.join(FRERE, 'trio.mjs')) && existsSync(path.join(FRERE, 'agent-tiers.mjs'))) {
  const trio = readFileSync(path.join(FRERE, 'trio.mjs'), 'utf8');
  cas.push(
    ['Trio-25 vert — trio.mjs, que le SKILL.md prescrit, existe chez le skill frère et porte --agent et --objet obligatoire', /"--agent"/.test(trio) && /--objet est obligatoire/.test(trio)],
    ['T18 vert — trio.mjs, que le SKILL.md prescrit, existe chez le skill frère', existsSync(path.join(FRERE, 'trio.mjs'))],
  );
} else console.log('SKIP T18 — le skill frère delegue-a-codex-et-gemini est absent : les commandes prescrites ne sont pas jugées ici');

for (const [libelle, tenu] of cas) console.log(`${tenu ? 'ok  ' : 'FAIL'} ${libelle}`);
const echecs = cas.filter(([, tenu]) => !tenu).length;
console.log(`\n${cas.length - echecs}/${cas.length} ok, ${echecs} FAIL`);
process.exit(echecs ? 1 : 0);
