#!/usr/bin/env node
// envoi.mjs — le contrôle d'envoi de tout paquet remis à Codex ou à Gemini, par relire comme par concevoir (A.3).
//
//   node envoi.mjs controler --dossier <jetable> --consigne <consigne.md> --journal <radical.envois.jsonl>
//                            --agent codex|antigravity --geste relire|concevoir [--noms-produit <noms.txt>] [--demande <id>]
//   node envoi.mjs envoyer   (mêmes options) --objet porteur|challenge|banc|recette [--sortie <res.json>] -- <options passées au lanceur>
//
// Trio-25 (C1, STR-3) : --objet est obligatoire avec `envoyer` (refus d'usage, exit 2, avant tout contrôle) et passé au lanceur, qui l'exige pour relire et concevoir ;
// `controler` l'accepte sans l'employer (le lanceur joue à blanc). `porteur` quand la revue sert une demande du porteur, `challenge`, `banc` ou `recette` sinon.
// La revue lance le lanceur directement : le journal des gestes la compte « hors parcours » (le parcours est celui de trio.mjs, dont elle ne passe pas).
//
// T18 (revue 20261217a du Trio) : ce script ne rejoue plus ce que le lanceur de delegue-a-codex-et-gemini fait déjà. La porte des noms
// (tables du poste), la garde des formules de nommage d'une personne (TF-3107, T15 du lanceur, TF-3288) et l'oracle des secrets sont ceux
// du lanceur : `controler` les lui demande par `agent-tiers.mjs … --a-blanc`, qui les joue sans lancer d'agent, et refuse sur son verdict
// (REFUS, ou noms NON_VERIFIE : la garde qui ne voit rien n'autorise rien).
// Restent propres à intentions : les noms que le produit déclare, l'empreinte du paquet et le journal des envois.
//
// controler : ces contrôles propres, plus le verdict du lanceur. Une ligne s'ajoute au journal AVANT tout envoi : agent, geste, demande,
// empreinte, résultats, statut « autorisé » ou « refusé ». Exit 0 autorisé, 1 refusé.
// envoyer : recalcule l'empreinte juste avant l'envoi ; un paquet modifié après son contrôle ne part pas (ligne « refusé », exit 3).
// Un agent dont le dernier succès manque ou date de plus de 24 heures passe par `etat --verifier` (comme trio.mjs, V18) : non vérifié,
// il ne reçoit rien (NON_VERIFIE, exit 0, Claude fait sa part). Sinon une ligne « envoyé » s'écrit, puis le lanceur est appelé avec
// AGENT_TIERS_DEMANDE (l'identifiant de la demande, que les 2 agents d'une même revue partagent par --demande) et AGENT_TIERS_ESSAI
// (le rang de cet envoi dans la demande) : le journal des gestes du lanceur les recopie. Sa sortie est rendue et une ligne « résultat »
// clôt l'envoi.
// ENVOI_LANCEUR_JS remplace agent-tiers.mjs (recettes seulement).
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { options, empreintePaquet, fichiersDe, SKILLSROOT } from './lib.mjs';
import { lireNomsProduit } from './preparer-dossier.mjs';

const ajouter = (journal, ligne) => fs.appendFileSync(journal, JSON.stringify({ ts: new Date().toISOString(), ...ligne }) + '\n', 'utf8');
const FORME_DEMANDE = /^[A-Za-z0-9_-]{1,64}$/;
const OBJETS = ['porteur', 'challenge', 'banc', 'recette'];
const FRAICHEUR_SUCCES_MS = 24 * 3600 * 1000;
const lanceurChemin = () => process.env.ENVOI_LANCEUR_JS || path.join(SKILLSROOT, 'delegue-a-codex-et-gemini', 'scripts', 'agent-tiers.mjs');

/** La porte des noms, la garde des formules de nommage et l'oracle des secrets, joués par le lanceur lui-même, à blanc : aucun agent n'est lancé. */
function controlesDuLanceur({ lanceur, geste, agent, dossier, consigne, optionsLanceur }) {
  const args = [lanceur, geste, '--agent', agent, '--dossier', dossier, ...(consigne ? ['--consigne', consigne] : []), ...optionsLanceur, '--a-blanc'];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] });
  let j = null;
  try { j = JSON.parse(String(r.stdout).trim()); } catch { /* sortie non JSON : refusée ci-dessous */ }
  if (!j) return { autorise: false, verdict: 'ILLISIBLE', motif: `le lanceur n'a pas rendu de verdict lisible à blanc (code ${r.status})` };
  const noms = j.controle_noms ? j.controle_noms.verdict : null;
  const secrets = j.controle_secrets ? j.controle_secrets.verdict : null;
  const autorise = j.verdict === 'A_BLANC' && (noms === 'PASS' || noms === 'PARTIEL') && secrets === 'PASS';
  const motif = autorise ? undefined
    : j.verdict !== 'A_BLANC' ? (j.message || `verdict ${j.verdict}`)
      : noms === 'NON_VERIFIE' ? 'porte des noms non vérifiée (table des noms absente du poste) : la garde qui ne voit rien n\'autorise rien'
        : `contrôle du lanceur incomplet (noms ${noms}, secrets ${secrets})`;
  return { autorise, verdict: j.verdict, controle_noms: noms, controle_secrets: secrets, ...(motif ? { motif } : {}) };
}

export async function controler({ dossier, consigne, nomsProduit = [], lanceur = lanceurChemin(), geste = 'relire', agent = 'codex', optionsLanceur = [] }) {
  const fichiers = fichiersDe(dossier);
  const lire = (f) => { try { return fs.readFileSync(path.join(dossier, f), 'utf8'); } catch { return ''; } };
  const texte = [fichiers.join('\n'), ...fichiers.map(lire), consigne ? fs.readFileSync(consigne, 'utf8') : ''].join('\n');
  // Les formules de nommage d'une personne (TF-3107) ne se jouent plus ici : le lanceur les applique à la vue et à la consigne (T15), et
  // `controlesDuLanceur` refuse sur son verdict. Les noms que le produit déclare restent propres à intentions : le lanceur ne les connaît pas.
  let noms = { verdict: 'PASS' };
  const plie = texte.toLowerCase();
  const trouves = nomsProduit.filter(([reel]) => plie.includes(reel.toLowerCase())).length;
  if (trouves) noms = { verdict: 'FAIL', constats: trouves, motif: 'nom déclaré par le produit' };
  const delegue = controlesDuLanceur({ lanceur, geste, agent, dossier, consigne, optionsLanceur });
  const autorise = noms.verdict === 'PASS' && delegue.autorise;
  return { autorise, noms, lanceur: delegue, empreinte: empreintePaquet(dossier, consigne), fichiers: fichiers.length };
}

function lignesDuJournal(journal) {
  if (!fs.existsSync(journal)) return [];
  return fs.readFileSync(journal, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}

function dernierControle(journal, agent, geste, dossier) {
  return lignesDuJournal(journal).reverse().find((l) => l.etape === 'controle' && l.agent === agent && l.geste === geste && l.dossier === dossier) || null;
}

/** V18 : l'agent est-il lançable ? Un agent absent se laisse au lanceur (il rend ABSENT) ; un agent périmé passe par `etat --verifier`. */
function verifierAgent(lanceur, agent) {
  const etat = (verifier) => {
    const r = spawnSync(process.execPath, [lanceur, 'etat', ...(verifier ? ['--verifier'] : [])], { encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] });
    try { return JSON.parse(String(r.stdout).trim()); } catch { return null; }
  };
  const e = etat(false);
  if (!e || !Array.isArray(e.disponibles) || !e.disponibles.includes(agent)) return { ok: true };
  const t = Date.parse(e.agents && e.agents[agent] && e.agents[agent].dernier_succes);
  if (Number.isFinite(t) && Date.now() - t <= FRAICHEUR_SUCCES_MS) return { ok: true };
  const v = etat(true);
  const sonde = v && v.agents && v.agents[agent] && v.agents[agent].verifie;
  if (sonde && sonde.ok === true) return { ok: true, verifie: true };
  return { ok: false, motif: sonde && typeof sonde.motif === 'string' && sonde.motif.trim() ? sonde.motif : `le lanceur n'a pas rendu la vérification de l'agent (etat --verifier)` };
}

async function main() {
  const [mode, ...reste] = process.argv.slice(2);
  const o = options(reste, ['dossier', 'consigne', 'journal', 'agent', 'geste', 'noms-produit', 'sortie', 'demande', 'objet']);
  if (!['controler', 'envoyer'].includes(mode) || !o.dossier || !o.journal || !o.agent || !o.geste) {
    console.error('usage : node envoi.mjs controler|envoyer --dossier <d> --consigne <c.md> --journal <j.envois.jsonl> --agent codex|antigravity --geste relire|concevoir [--noms-produit f] [--demande <id>] [--objet porteur|challenge|banc|recette (obligatoire avec envoyer)] [--sortie r.json] [-- options du lanceur]');
    process.exit(2);
  }
  if ((mode === 'envoyer' || o.objet !== undefined) && !OBJETS.includes(o.objet)) {
    console.error(`--objet est obligatoire avec envoyer : ${OBJETS.join(', ')} (porteur pour une demande du porteur, challenge, banc ou recette sinon)`);
    process.exit(2);
  }
  if ((o['--'] || []).includes('--objet')) {
    console.error('--objet se donne avant « -- », pas dans les options du lanceur');
    process.exit(2);
  }
  if (o.demande !== undefined && !FORME_DEMANDE.test(String(o.demande))) {
    console.error('--demande : un identifiant de 1 à 64 caractères parmi lettres, chiffres, tiret et tiret bas');
    process.exit(2);
  }
  const dossier = path.resolve(o.dossier);
  const consigne = o.consigne ? path.resolve(o.consigne) : null;
  const lanceur = lanceurChemin();
  if (mode === 'controler') {
    const demande = o.demande || randomBytes(6).toString('hex');
    const base = { agent: o.agent, geste: o.geste, dossier, demande };
    const c = await controler({ dossier, consigne, nomsProduit: lireNomsProduit(o['noms-produit']), lanceur, geste: o.geste, agent: o.agent, optionsLanceur: o['--'] || [] });
    ajouter(o.journal, { ...base, etape: 'controle', empreinte: c.empreinte, fichiers: c.fichiers, recherche_noms: c.noms,
      lanceur_a_blanc: { verdict: c.lanceur.verdict, controle_noms: c.lanceur.controle_noms, controle_secrets: c.lanceur.controle_secrets, ...(c.lanceur.motif ? { motif: c.lanceur.motif } : {}) }, statut: c.autorise ? 'autorisé' : 'refusé' });
    console.log(JSON.stringify({ verdict: c.autorise ? 'AUTORISE' : 'REFUSE', demande, ...c }, null, 1));
    process.exit(c.autorise ? 0 : 1);
  }
  const ctrl = dernierControle(o.journal, o.agent, o.geste, dossier);
  const demande = o.demande || (ctrl && ctrl.demande) || randomBytes(6).toString('hex');
  const base = { agent: o.agent, geste: o.geste, dossier, demande };
  const maintenant = empreintePaquet(dossier, consigne);
  if (!ctrl || ctrl.statut !== 'autorisé') {
    ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, statut: 'refusé', motif: 'aucun contrôle autorisé pour ce paquet' });
    console.log(JSON.stringify({ verdict: 'REFUSE', motif: 'aucun contrôle autorisé pour ce paquet' })); process.exit(3);
  }
  if (ctrl.empreinte !== maintenant) {
    ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, empreinte_controlee: ctrl.empreinte, statut: 'refusé', motif: 'paquet modifié après son contrôle' });
    console.log(JSON.stringify({ verdict: 'REFUSE', motif: 'paquet modifié après son contrôle' })); process.exit(3);
  }
  const sonde = verifierAgent(lanceur, o.agent);
  if (!sonde.ok) {
    ajouter(o.journal, { ...base, etape: 'resultat', statut: 'NON_VERIFIE', motif: sonde.motif });
    console.log(JSON.stringify({ verdict: 'NON_VERIFIE', agent: o.agent, motif: sonde.motif, message: 'L\'agent n\'a pas passé la vérification de son abonnement (etat --verifier) : rien ne lui est envoyé, Claude fait sa part. Le motif se dit au porteur ; ce n\'est pas un échec du geste.' }));
    process.exit(0);
  }
  // L'essai est le rang de cet envoi dans la demande : le nombre d'envois déjà partis pour le même agent et le même geste, plus un.
  const essai = 1 + lignesDuJournal(o.journal).filter((l) => l.etape === 'envoi' && l.statut === 'envoyé' && l.demande === demande && l.agent === o.agent && l.geste === o.geste).length;
  ajouter(o.journal, { ...base, etape: 'envoi', empreinte: maintenant, statut: 'envoyé', essai });
  const args = [lanceur, o.geste, '--agent', o.agent, '--dossier', dossier, ...(consigne ? ['--consigne', consigne] : []), ...(o.sortie ? ['--sortie', o.sortie] : []), '--objet', o.objet, ...(o['--'] || [])];
  const debut = Date.now();
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, AGENT_TIERS_DEMANDE: demande, AGENT_TIERS_ESSAI: String(essai) } });
  let verdict = 'FAIL';
  try { verdict = JSON.parse(String(r.stdout).trim()).verdict || verdict; } catch { /* sortie non JSON : FAIL */ }
  ajouter(o.journal, { ...base, etape: 'resultat', statut: verdict, duree_s: Math.round((Date.now() - debut) / 1000), code: r.status, essai });
  process.stdout.write(String(r.stdout || ''));
  process.exit(r.status ?? 1);
}

if (process.argv[1] && path.basename(process.argv[1]) === 'envoi.mjs') main();
