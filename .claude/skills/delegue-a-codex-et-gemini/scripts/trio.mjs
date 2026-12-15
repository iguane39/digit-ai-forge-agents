#!/usr/bin/env node
/**
 * trio.mjs — la commande du Trio (T13 de la revue « Challenge du Trio par le Trio » du 15/12/2026) : une demande, Codex et Gemini
 * en parallèle, une seule commande.
 *
 * LE FAIT. Jusqu'à la version 1.12.0, Claude copiait l'entrée dans un dossier jetable par agent, lançait les agents en parallèle,
 * attendait, relançait à la main un JSON vide (TF-3047, TF-3053) et fusionnait les sorties, à chaque demande. Une session
 * interrompue reprenait tout depuis le début (TF-2642). Les 3 membres du Trio ont relevé ce geste manuel le 15/12/2026.
 *
 * CE QUE FAIT LA COMMANDE. Elle lit `etat` du lanceur, copie l'entrée dans `<travail>/<agent>/` pour chaque agent prêt (sans
 * `.git`, sans `.env` ni `.env.*`, à toute profondeur), lance les agents en parallèle par `agent-tiers.mjs`, appelé en
 * sous-processus et jamais recopié, relance UNE fois un PARTIEL de relecture sans preuve de lecture (JSON vide, aucun extrait
 * vérifié) ou un FAIL d'aveu (clé `erreur` du JSON), garde l'état dans `<travail>/trio-etat.json`, ressort les fichiers écrits par
 * chaque agent dans `<travail>/livrables/<agent>/`, puis retire les copies, sauf --garder.
 * La sortie standard ne porte que des verdicts et des comptes, jamais le texte des constats : Claude scelle sa propre réponse
 * avant de lire celles des tiers, puis les confronte à l'aveugle par confronter.mjs (T8). Les sorties complètes du lanceur vivent
 * dans `<travail>/sorties/<agent>.json`, chaque essai aussi (`<agent>-essai<N>.json`).
 *
 * Usage :
 *   node trio.mjs relire|concevoir|image --entree <dossier> (--consigne <f>|--prompt <t> --nom <x.png>) [--json] [--livrables a,b]
 *        [--pseudonymes <table>] [--correspondance <table>] [--travail <dossier hors dépôt>] [--garder] [--reprendre] [--sortie <f>]
 *   --travail absent : un dossier neuf sous le dossier temporaire du poste ; --reprendre l'exige.
 *   --reprendre : reprend l'état de --travail ; une tâche finie (un verdict rendu) n'est pas relancée, une tâche interrompue l'est,
 *     sur une copie neuve. Une tâche dont le processus noté vit encore refuse la reprise (code 2), PID nommé.
 *   TRIO_LANCEUR_JS (recettes seulement) : un faux lanceur à la place d'agent-tiers.mjs.
 * Sortie : {verdict, geste, travail, agents: {codex, antigravity}, croisement, annonce, consigne}
 *   croisement (relire --json) : {vu_par_1, vu_par_2, constats_par_agent, seuls_par_agent} ; (concevoir, image) : {livrables}.
 * Exit : 0 PASS ou CLAUDE_SEUL (aucun agent prêt : Claude fait le geste seul, ce n'est pas une erreur) · 1 FAIL (tous les agents
 *   lancés ont échoué) · 2 REFUS (usage, dossier sous un dépôt git, porte des noms, état incompatible) · 3 lanceur absent ·
 *   4 PARTIEL (un agent au moins n'a pas rendu PASS).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync, copyFileSync, renameSync } from "node:fs";
import { join, resolve, dirname, sep } from "node:path";
import { tmpdir } from "node:os";
import { extraireConstats, regrouper, matrice, lanceur } from "./confronter.mjs";

const AGENTS = ["codex", "antigravity"];
const GESTES = ["relire", "concevoir", "image"];
const A_VALEUR = ["--entree", "--consigne", "--prompt", "--nom", "--livrables", "--pseudonymes", "--correspondance", "--travail", "--sortie"];
const DRAPEAUX = ["--json", "--garder", "--reprendre"];
// Les options de chaque geste, au-delà de --entree, --travail, --garder, --reprendre et --sortie : les autres sont refusées (code 2).
const PERMISES = {
  relire: ["--consigne", "--json", "--pseudonymes", "--correspondance"],
  concevoir: ["--consigne", "--json", "--livrables", "--pseudonymes"],
  image: ["--prompt", "--nom"],
};
const REQUISES = { relire: ["--consigne"], concevoir: ["--consigne"], image: ["--prompt", "--nom"] };

const [geste, ...reste] = process.argv.slice(2);
let sortieDemandee = null;
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste, ...corps }, null, 1) + "\n";
  if (sortieDemandee) writeFileSync(sortieDemandee, s);
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message) => fin("REFUS", { message }, 2);

// Contrôle strict des options : une option inconnue, ou à valeur sans valeur, est refusée avant tout geste.
const o = {};
if (!GESTES.includes(geste)) refus("geste attendu : relire, concevoir ou image (transcrire passe par transcrire-reunion.mjs, Gemini seul)");
for (let i = 0; i < reste.length; i++) {
  const a = reste[i];
  if (DRAPEAUX.includes(a)) { o[a] = true; continue; }
  if (!A_VALEUR.includes(a)) refus(`option inconnue : ${a}`);
  if (reste[i + 1] === undefined || reste[i + 1].startsWith("--")) refus(`${a} attend une valeur`);
  o[a] = reste[++i];
}
sortieDemandee = o["--sortie"] ? resolve(o["--sortie"]) : null;
for (const k of [...A_VALEUR, ...DRAPEAUX]) {
  if (o[k] === undefined || ["--entree", "--travail", "--garder", "--reprendre", "--sortie"].includes(k)) continue;
  if (!PERMISES[geste].includes(k)) refus(`${k} : option refusée pour le geste ${geste}`);
}
for (const k of REQUISES[geste]) if (!o[k]) refus(`${geste} : ${k} attendu`);
if (o["--nom"] && (/[\\/]/.test(o["--nom"]) || !/\.png$/i.test(o["--nom"]))) refus("--nom : un nom de fichier .png, sans chemin");
for (const k of ["--consigne", "--pseudonymes", "--correspondance"]) if (o[k] && !existsSync(o[k])) refus(`${k} : fichier absent (${o[k]})`);
if (!o["--entree"]) refus("--entree attendu : le dossier à confier aux agents (document à relire, brief)");
const entree = resolve(o["--entree"]);
if (!existsSync(entree) || !statSync(entree).isDirectory()) refus(`--entree : dossier absent (${entree})`);
if (o["--reprendre"] && !o["--travail"]) refus("--reprendre exige --travail : le dossier dont l'état se reprend");

const sousDepot = (d) => { for (let x = d; ; x = dirname(x)) { if (existsSync(join(x, ".git"))) return x; if (dirname(x) === x) return null; } };
const dedans = (enfant, parent) => (enfant + sep).toLowerCase().startsWith((parent + sep).toLowerCase());
let travail = o["--travail"] ? resolve(o["--travail"]) : null;
if (travail) {
  const depot = sousDepot(travail);
  if (depot) refus(`--travail sous un dépôt git (${depot}) : un dossier jetable hors de tout dépôt est attendu`);
  if (dedans(travail, entree) || dedans(entree, travail)) refus("--travail et --entree ne s'emboîtent pas : la copie de l'entrée se ferait dans elle-même");
}
const LANCEUR = lanceur();
if (!existsSync(LANCEUR)) fin("ABSENT_LANCEUR", { message: `lanceur absent : ${LANCEUR}` }, 3);

// L'état du poste : seuls les agents prêts reçoivent un geste ; un agent absent laisse Claude faire sa part, sans erreur.
const rEtat = spawnSync(process.execPath, [LANCEUR, "etat"], { encoding: "utf8", timeout: 180000 });
let etatPoste = null; try { etatPoste = JSON.parse(rEtat.stdout); } catch { /* jugé ci-dessous */ }
if (!etatPoste || !Array.isArray(etatPoste.disponibles)) fin("FAIL", { message: `le lanceur n'a pas rendu son état (code ${rEtat.status})` }, 1);
const annonce = etatPoste.annonce || null;

const signature = { geste, entree, consigne: o["--consigne"] ? resolve(o["--consigne"]) : null, prompt: o["--prompt"] || null, nom: o["--nom"] || null, json: !!o["--json"],
  livrables: o["--livrables"] || null, pseudonymes: o["--pseudonymes"] ? resolve(o["--pseudonymes"]) : null, correspondance: o["--correspondance"] ? resolve(o["--correspondance"]) : null };
let etat = null;
if (travail && existsSync(join(travail, "trio-etat.json"))) {
  if (!o["--reprendre"]) refus(`un état du Trio existe déjà dans ${travail} : --reprendre pour le reprendre, ou un autre --travail`);
  try { etat = JSON.parse(readFileSync(join(travail, "trio-etat.json"), "utf8")); } catch { refus("trio-etat.json illisible : un autre --travail est attendu"); }
  if (JSON.stringify(etat.signature) !== JSON.stringify(signature)) refus("l'état de --travail porte une autre demande (geste, entrée ou options) : la reprise exige la même commande");
  const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
  for (const [a, t] of Object.entries(etat.taches)) if (t.etat === "en_cours" && t.pid && vivant(t.pid))
    refus(`la tâche ${a} tourne encore (PID ${t.pid}) : attends sa fin, ou arrête-la par ce PID, puis reprends`);
} else if (o["--reprendre"]) refus(`aucun état du Trio à reprendre dans ${travail}`);

const finies = etat ? AGENTS.filter((a) => etat.taches[a] && etat.taches[a].etat === "finie") : [];
const aLancer = AGENTS.filter((a) => !finies.includes(a) && etatPoste.disponibles.includes(a));
if (!finies.length && !aLancer.length) {
  fin("CLAUDE_SEUL", { agents: Object.fromEntries(AGENTS.map((a) => [a, { verdict: "ABSENT" }])), croisement: null, annonce,
    consigne: "Aucun agent n'est prêt sur ce poste : Claude fait le geste seul. Ce n'est pas une erreur, ne le signale pas comme tel." }, 0);
}
if (!travail) travail = mkdtempSync(join(tmpdir(), "trio-"));
mkdirSync(join(travail, "sorties"), { recursive: true });
if (!etat) etat = { version: 1, signature, debut: new Date().toISOString(), taches: {} };
for (const a of aLancer) etat.taches[a] = { etat: "a_faire", essais: (etat.taches[a] && etat.taches[a].essais) || 0, relances: (etat.taches[a] && etat.taches[a].relances) || 0 };
const fichierEtat = join(travail, "trio-etat.json");
// L'état s'écrit à côté puis se renomme : une interruption ne laisse jamais un état à moitié écrit. Un renommage refusé (fichier ouvert
// par un lecteur sous Windows) se rejoue, puis l'état s'écrit en place.
const ecrireEtat = () => {
  const t = fichierEtat + ".tmp", texte = JSON.stringify(etat, null, 1) + "\n";
  writeFileSync(t, texte);
  for (let essai = 0; essai < 3; essai++) { try { renameSync(t, fichierEtat); return; } catch { /* rejoué */ } }
  writeFileSync(fichierEtat, texte); rmSync(t, { force: true });
};
ecrireEtat();

/** Copie l'entrée sans `.git` (dossier ou fichier d'un arbre lié), sans `.env` ni `.env.*`, sans lien symbolique ; rend les comptes. */
function copier(src, dst, exclus = { git: 0, env: 0, liens: 0 }) {
  mkdirSync(dst, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, e.name), d = join(dst, e.name);
    if (e.name === ".git") { exclus.git++; continue; }
    if (e.isSymbolicLink()) { exclus.liens++; continue; }
    if (e.isDirectory()) copier(s, d, exclus);
    else if (e.isFile()) { if (/^\.env(\..*)?$/i.test(e.name)) { exclus.env++; continue; } copyFileSync(s, d); }
  }
  return exclus;
}
/** L'absence de fichier d'environnement se vérifie après la copie : un fichier trouvé se supprime sans être lu ; rend leur nombre. */
function retirerEnv(d) {
  let n = 0;
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) n += retirerEnv(p);
    else if (/^\.env(\..*)?$/i.test(e.name)) { rmSync(p, { force: true }); n++; }
  }
  return n;
}
const passage = [];
if (o["--consigne"]) passage.push("--consigne", resolve(o["--consigne"]));
if (o["--prompt"]) passage.push("--prompt", o["--prompt"]);
if (o["--nom"]) passage.push("--nom", o["--nom"]);
if (o["--json"]) passage.push("--json");
if (o["--livrables"]) passage.push("--livrables", o["--livrables"]);
if (o["--pseudonymes"]) passage.push("--pseudonymes", resolve(o["--pseudonymes"]));
if (o["--correspondance"]) passage.push("--correspondance", resolve(o["--correspondance"]));

function lancerAgent(agent, dossierAgent) {
  return new Promise((rendre) => {
    let fini = false;
    const finir = (s) => { if (!fini) { fini = true; rendre(s); } };
    const p = spawn(process.execPath, [LANCEUR, geste, "--agent", agent, "--dossier", dossierAgent, ...passage], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    etat.taches[agent].pid = p.pid; ecrireEtat();
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", (e) => finir({ verdict: "FAIL", motif: `lancement du lanceur impossible : ${e.message}`, code_sortie: null }));
    p.on("close", (code) => {
      let j = null; try { j = JSON.parse(out); } catch { /* jugé ci-dessous */ }
      finir(j && j.verdict ? { ...j, code_sortie: code } : { verdict: "FAIL", motif: `sortie du lanceur illisible (code ${code})`, erreur: err.slice(-1500), code_sortie: code });
    });
  });
}

/** T13 : la relance unique. Un PARTIEL de relecture sans preuve de lecture (JSON vide, aucun extrait vérifié, aucun fichier lu qui existe)
 *  ou un FAIL d'aveu (le JSON porte une clé `erreur` renseignée) se relance une fois ; tout autre verdict est rendu tel quel. */
function motifRelance(s, dossierAgent) {
  if (geste !== "relire" || !s || s.json === null || s.json === undefined || typeof s.json !== "object") return null;
  if (s.verdict === "FAIL" && ["erreur", "error"].some((k) => typeof s.json[k] === "string" && s.json[k].trim())) return "FAIL d'aveu : le JSON porte une clé erreur, rien n'a été lu";
  if (s.verdict !== "PARTIEL") return null;
  const verifies = s.controle_extraits && Number(s.controle_extraits.verifies) > 0;
  const lus = Array.isArray(s.json.fichiers_lus) && s.json.fichiers_lus.some((f) => typeof f === "string" && existsSync(join(dossierAgent, f)));
  return verifies || lus ? null : "PARTIEL sans preuve de lecture : JSON vide, aucun extrait vérifié ni fichier lu";
}

function sauverLivrables(agent, s) {
  const dossierAgent = join(travail, agent), sortis = [];
  for (const f of s.fichiers_ecrits || []) {
    const src = join(dossierAgent, f);
    if (!existsSync(src) || !statSync(src).isFile()) continue;
    const dst = join(travail, "livrables", agent, f);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    sortis.push(`livrables/${agent}/${f}`);
  }
  return sortis;
}

async function tache(agent) {
  const t = etat.taches[agent], dossierAgent = join(travail, agent);
  for (;;) {
    rmSync(dossierAgent, { recursive: true, force: true });
    t.copie = copier(entree, dossierAgent);
    t.copie.env += retirerEnv(dossierAgent);
    t.etat = "en_cours"; t.essais += 1; t.debut = new Date().toISOString(); ecrireEtat();
    const s = await lancerAgent(agent, dossierAgent);
    writeFileSync(join(travail, "sorties", `${agent}-essai${t.essais}.json`), JSON.stringify(s, null, 1) + "\n");
    const motif = motifRelance(s, dossierAgent);
    if (motif && t.relances < 1) { t.relances = 1; t.motif_relance = motif; delete t.pid; ecrireEtat(); continue; }
    writeFileSync(join(travail, "sorties", `${agent}.json`), JSON.stringify(s, null, 1) + "\n");
    t.livrables = sauverLivrables(agent, s);
    t.etat = "finie"; t.verdict = s.verdict; t.fin = new Date().toISOString(); delete t.pid; ecrireEtat();
    return s;
  }
}

const resultats = {};
for (const a of finies) {
  const f = join(travail, "sorties", `${a}.json`);
  resultats[a] = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : { verdict: etat.taches[a].verdict, motif: "sortie de la tâche finie introuvable dans sorties/" };
}
const lances = await Promise.all(aLancer.map((a) => tache(a)));
aLancer.forEach((a, i) => { resultats[a] = lances[i]; });
if (!o["--garder"]) for (const a of AGENTS) rmSync(join(travail, a), { recursive: true, force: true });
for (const a of AGENTS) if (!resultats[a]) resultats[a] = { verdict: "ABSENT", message: `${a === "codex" ? "Codex" : "Gemini (par Antigravity)"} n'est pas configuré sur ce poste : Claude fait sa part. Ce n'est pas une erreur.` };

// Ce que Claude lit avant d'avoir confronté : des verdicts et des comptes, jamais le texte d'un constat.
const resume = (a) => {
  const s = resultats[a], t = etat.taches[a] || {};
  if (s.verdict === "ABSENT") return { verdict: "ABSENT", message: s.message };
  const ce = s.controle_extraits;
  return { verdict: s.verdict, statut: s.statut ?? null, motif: s.motif ?? s.message ?? null, modele: s.modele ?? null, duree_s: s.duree_s ?? null,
    essais: t.essais ?? null, relance: t.motif_relance || null, sortie: `sorties/${a}.json`, livrables: t.livrables || [], fichiers_ecrits: (s.fichiers_ecrits || []).length,
    controle_extraits: ce ? { total: ce.total ?? null, verifies: ce.verifies ?? null, introuvables: (ce.introuvables || []).length, non_verifiables: (ce.non_verifiables || []).length } : null,
    controle_noms: s.controle_noms ? s.controle_noms.verdict : null, ...(s.avertissement ? { avertissement: "voir sorties : extrait(s) introuvable(s)" } : {}) };
};
let croisement = null;
const rendus = AGENTS.filter((a) => resultats[a].verdict !== "ABSENT");
if (geste === "relire" && o["--json"]) {
  const parSource = rendus.filter((a) => resultats[a].json && typeof resultats[a].json === "object").map((a) => ({ source: a, constats: extraireConstats(resultats[a].json) }));
  const m = matrice(regrouper(parSource), parSource.map((p) => p.source));
  croisement = { vu_par_1: m.vu_par_1, vu_par_2: m.vu_par_2, constats_par_agent: Object.fromEntries(Object.entries(m.par_source).map(([a, v]) => [a, v.constats])),
    seuls_par_agent: Object.fromEntries(Object.entries(m.par_source).map(([a, v]) => [a, v.seul])) };
} else if (geste !== "relire") croisement = { livrables: Object.fromEntries(rendus.map((a) => [a, (etat.taches[a] && etat.taches[a].livrables) || []])) };

const verdicts = rendus.map((a) => resultats[a].verdict);
const verdict = !verdicts.length ? "CLAUDE_SEUL" : verdicts.includes("REFUS") ? "REFUS" : verdicts.every((v) => v === "PASS") ? "PASS" : verdicts.every((v) => v === "FAIL") ? "FAIL" : "PARTIEL";
const code = { CLAUDE_SEUL: 0, PASS: 0, FAIL: 1, REFUS: 2, PARTIEL: 4 }[verdict];
const remede = verdict === "REFUS" && rendus.some((a) => resultats[a].controle_noms && resultats[a].controle_noms.verdict === "REFUS") && !o["--pseudonymes"]
  ? "la porte des noms a refusé l'envoi : relance avec --pseudonymes <table « nom réel => nom d'emprunt »> (remède par défaut), sur un --travail neuf" : null;
fin(verdict, { travail, agents: Object.fromEntries(AGENTS.map((a) => [a, resume(a)])), croisement, annonce, ...(remede ? { remede } : {}),
  consigne: geste === "relire"
    ? "Claude scelle sa propre réponse avant de lire les sorties, puis les confronte à l'aveugle : node confronter.mjs --claude <sa réponse> --codex <travail>/sorties/codex.json --antigravity <travail>/sorties/antigravity.json --dossier <entrée> --md <tableau.md> --sortie <f>"
    : "Les variantes se présentent sous les étiquettes A, B, C, tirées au hasard ; les auteurs se révèlent après la notation." }, code);
