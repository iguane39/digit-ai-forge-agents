#!/usr/bin/env node
// envoi.mjs — le contrôle d'envoi de tout paquet remis à Codex ou à Gemini, par relire comme par concevoir (A.3).
//
//   node envoi.mjs controler --dossier <jetable> --consigne <consigne.md> --journal <radical.envois.jsonl>
//                            --agent codex|antigravity --geste relire|concevoir [--noms-produit <noms.txt>]
//   node envoi.mjs envoyer   (mêmes options) [--sortie <res.json>] -- <options passées au lanceur>
//
// controler : la recherche des noms (porte des noms de quality-oracles, tables du poste, plus les noms que le
// produit déclare) sur les contenus, les noms de fichiers et la consigne assemblée ; l'oracle des secrets de
// quality-oracles sur le dossier ; l'empreinte du paquet. Une ligne s'ajoute au journal AVANT tout envoi : agent,
// geste, empreinte, résultat des noms et des secrets, statut « autorisé » ou « refusé ». Exit 0 autorisé, 1 refusé.
// Une table des noms absente du poste est un refus : la garde qui ne voit rien n'autorise rien.
// envoyer : recalcule l'empreinte juste avant l'envoi ; un paquet modifié après son contrôle ne part pas
// (ligne « refusé », exit 3). Sinon une ligne « envoyé » s'écrit, puis le lanceur agent-tiers.mjs de
// delegue-a-codex-et-gemini est appelé ; sa sortie est rendue et une ligne « résultat » clôt l'envoi.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { options, empreintePaquet, fichiersDe, SKILLSROOT } from './lib.mjs';
import { lireNomsProduit } from './preparer-dossier.mjs';

const ajouter = (journal, ligne) => fs.appendFileSync(journal, JSON.stringify({ ts: new Date().toISOString(), ...ligne }) + '\n', 'utf8');

export async function controler({ dossier, consigne, nomsProduit = [] }) {
  const { jugerNoms, refusFormulesDeNommage } = await import('../../quality-oracles/scripts/lib/noms-texte.mjs');
  const fichiers = fichiersDe(dossier);
  const lire = (f) => { try { return fs.readFileSync(path.join(dossier, f), 'utf8'); } catch { return ''; } };
  const texte = [fichiers.join('\n'), ...fichiers.map(lire), consigne ? fs.readFileSync(consigne, 'utf8') : ''].join('\n');
  // TF-3107 : « décision de <mot capitalisé> » se refuse, et le refus dit « fichier:ligne » (sans reproduire le mot).
  const sources = [{ nom: '(noms de fichiers)', texte: fichiers.join('\n') }, ...fichiers.map((f) => ({ nom: f, texte: lire(f) })),
    ...(consigne ? [{ nom: path.basename(consigne), texte: fs.readFileSync(consigne, 'utf8') }] : [])];
  const j = jugerNoms(texte, { sources });
  const formules = refusFormulesDeNommage(sources);
  let noms;
  if (!j.juge) noms = { verdict: 'REFUS', motif: `table des noms non lue : ${j.motif}`, ...(formules.length ? { refus_formules: formules } : {}) };
  else if (j.constats.length) noms = { verdict: 'FAIL', constats: j.constats.length, ...(formules.length ? { refus_formules: formules } : {}) };
  else noms = { verdict: 'PASS' };
  if (noms.verdict === 'PASS') {
    const plie = texte.toLowerCase();
    const trouves = nomsProduit.filter(([reel]) => plie.includes(reel.toLowerCase())).length;
    if (trouves) noms = { verdict: 'FAIL', constats: trouves, motif: 'nom déclaré par le produit' };
  }
  const oracle = path.join(SKILLSROOT, 'quality-oracles', 'scripts', 'oracle-secrets.mjs');
  const r = spawnSync(process.execPath, [oracle, dossier], { encoding: 'utf8', maxBuffer: 32e6 });
  let secrets;
  try { const s = JSON.parse(String(r.stdout).trim()); secrets = { verdict: s.verdict, constats: (s.findings || []).filter((f) => f.sev !== 'info').length }; } catch { secrets = { verdict: 'FAIL', motif: 'oracle des secrets illisible' }; }
  if (consigne && secrets.verdict === 'PASS') {
    const rc = spawnSync(process.execPath, [oracle, consigne], { encoding: 'utf8' });
    try { if (JSON.parse(String(rc.stdout).trim()).verdict !== 'PASS') secrets = { verdict: 'FAIL', motif: 'secret dans la consigne' }; } catch { secrets = { verdict: 'FAIL', motif: 'oracle des secrets illisible sur la consigne' }; }
  }
  const autorise = noms.verdict === 'PASS' && secrets.verdict === 'PASS';
  return { autorise, noms, secrets, empreinte: empreintePaquet(dossier, consigne), fichiers: fichiers.length };
}

function dernierControle(journal, agent, geste, dossier) {
  if (!fs.existsSync(journal)) return null;
  const lignes = fs.readFileSync(journal, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  return lignes.reverse().find((l) => l.etape === 'controle' && l.agent === agent && l.geste === geste && l.dossier === dossier) || null;
}

async function main() {
  const [mode, ...reste] = process.argv.slice(2);
  const o = options(reste, ['dossier', 'consigne', 'journal', 'agent', 'geste', 'noms-produit', 'sortie']);
  if (!['controler', 'envoyer'].includes(mode) || !o.dossier || !o.journal || !o.agent || !o.geste) {
    console.error('usage : node envoi.mjs controler|envoyer --dossier <d> --consigne <c.md> --journal <j.envois.jsonl> --agent codex|antigravity --geste relire|concevoir [--noms-produit f] [--sortie r.json] [-- options du lanceur]');
    process.exit(2);
  }
  const dossier = path.resolve(o.dossier);
  const consigne = o.consigne ? path.resolve(o.consigne) : null;
  const base = { agent: o.agent, geste: o.geste, dossier };
  if (mode === 'controler') {
    const c = await controler({ dossier, consigne, nomsProduit: lireNomsProduit(o['noms-produit']) });
    ajouter(o.journal, { ...base, etape: 'controle', empreinte: c.empreinte, fichiers: c.fichiers, recherche_noms: c.noms, oracle_secrets: c.secrets, statut: c.autorise ? 'autorisé' : 'refusé' });
    console.log(JSON.stringify({ verdict: c.autorise ? 'AUTORISE' : 'REFUSE', ...c }, null, 1));
    process.exit(c.autorise ? 0 : 1);
  }
  const ctrl = dernierControle(o.journal, o.agent, o.geste, dossier);
  const maintenant = empreintePaquet(dossier, consigne);
  if (!ctrl || ctrl.statut !== 'autorisé') {
    ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, statut: 'refusé', motif: 'aucun contrôle autorisé pour ce paquet' });
    console.log(JSON.stringify({ verdict: 'REFUSE', motif: 'aucun contrôle autorisé pour ce paquet' })); process.exit(3);
  }
  if (ctrl.empreinte !== maintenant) {
    ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, empreinte_controlee: ctrl.empreinte, statut: 'refusé', motif: 'paquet modifié après son contrôle' });
    console.log(JSON.stringify({ verdict: 'REFUSE', motif: 'paquet modifié après son contrôle' })); process.exit(3);
  }
  ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, statut: 'envoyé' });
  const lanceur = path.join(SKILLSROOT, 'delegue-a-codex-et-gemini', 'scripts', 'agent-tiers.mjs');
  const args = [lanceur, o.geste, '--agent', o.agent, '--dossier', dossier, ...(consigne ? ['--consigne', consigne] : []), ...(o.sortie ? ['--sortie', o.sortie] : []), ...(o['--'] || [])];
  const debut = Date.now();
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] });
  let verdict = 'FAIL';
  try { verdict = JSON.parse(String(r.stdout).trim()).verdict || verdict; } catch { /* sortie non JSON : FAIL */ }
  ajouter(o.journal, { ...base, etape: 'resultat', statut: verdict, duree_s: Math.round((Date.now() - debut) / 1000), code: r.status });
  process.stdout.write(String(r.stdout || ''));
  process.exit(r.status ?? 1);
}

if (process.argv[1] && path.basename(process.argv[1]) === 'envoi.mjs') main();
