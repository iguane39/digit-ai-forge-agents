#!/usr/bin/env node
/**
 * recette-trio.mjs — recette du lot d de la campagne trio-1.13 (revue « Challenge du Trio par le Trio » du 15/12/2026), sans aucun agent
 * réel : un faux lanceur, désigné par TRIO_LANCEUR_JS, tient lieu d'agent-tiers.mjs, et chaque cas porte son rouge et son vert.
 *   T13 trio.mjs : parallélisme, relance unique (PARTIEL sans preuve de lecture, FAIL d'aveu), reprise après interruption, copies sans
 *       .git ni .env, nettoyage, agent absent, CLAUDE_SEUL, options refusées, porte des noms et son remède, sortie sans texte de constat.
 *   T8 confronter.mjs : regroupement par lieu et par titre, matrice vu par 1, 2 ou 3, étiquettes A, B, C tirées au hasard, correspondance
 *       hors de la sortie standard, réponse de Claude passée par verifier-extraits, tableau d'arbitrage.
 * Usage : node recette-trio.mjs · exit 0 = vert, 1 = au moins un cas rouge.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { proximite, regrouper, matrice, extraireConstats, normaliserGravite } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const SKILL = dirname(ICI);
const TRIO = join(ICI, "trio.mjs"), CONFRONTER = join(ICI, "confronter.mjs");
let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const T = mkdtempSync(join(tmpdir(), "recette-trio-"));

// Le faux lanceur : `etat` rend les agents de FAUX_DISPONIBLES ; un geste suit le mode FAUX_<AGENT> et note chaque appel dans FAUX_JOURNAL
// (agent, essai, début, fin, arguments, contenu du dossier reçu) ; `verifier-extraits` suit FAUX_VERIF. Aucun agent réel n'est lancé.
const FAUX = join(T, "faux-lanceur.cjs");
writeFileSync(FAUX, `const fs = require("fs"), path = require("path");
const [geste, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
const J = process.env.FAUX_JOURNAL;
const lire = () => (J && fs.existsSync(J) ? fs.readFileSync(J, "utf8").split("\\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const noter = (o) => { if (J) fs.appendFileSync(J, JSON.stringify(o) + "\\n"); };
const dormir = (ms) => { if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const rendre = (o, code) => { process.stdout.write(JSON.stringify(o)); process.exit(code); };
if (geste === "etat") {
  const d = (process.env.FAUX_DISPONIBLES ?? "codex,antigravity").split(",").filter(Boolean);
  rendre({ verdict: d.length ? "PRET" : "CLAUDE_SEUL", agents: {}, disponibles: d, annonce: null }, 0);
}
if (geste === "verifier-extraits") {
  noter({ geste, json: opt("--json"), dossier: opt("--dossier") });
  const v = process.env.FAUX_VERIF || "PASS";
  if (v === "absent") rendre({ verdict: "REFUS", message: "geste attendu : etat, relire, concevoir, image ou transcrire" }, 2);
  if (v === "PASS") rendre({ verdict: "PASS", controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] } }, 0);
  rendre({ verdict: "PARTIEL", controle_extraits: { total: 2, verifies: 1, introuvables: [{ chemin: "propositions[1]", fichier: "doc.md", ligne: 9, extrait: "recomposé" }], non_verifiables: [] } }, 4);
}
const agent = opt("--agent"), dossier = opt("--dossier");
const mode = process.env["FAUX_" + String(agent).toUpperCase()] || "pass";
const essai = lire().filter((x) => x.agent === agent && x.geste === geste).length + 1;
const lister = (d, p = "") => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(path.join(d, e.name), p + e.name + "/") : [p + e.name]));
const debut = Date.now(), contenu = lister(dossier);
const base = { geste, agent, modele: "faux", dossier, fichiers_ecrits: [] };
const constats = (propre) => ({ propositions: [{ titre: "Le défaut commun aux deux relecteurs", gravite: "grave", fichier: "doc.md", ligne: 3, extrait: "ligne trois du document" }, { titre: propre, gravite: "majeur", fichier: "doc.md", ligne: agent === "codex" ? 40 : 90, extrait: "autre ligne" }] });
if (mode === "tue-parent") {
  noter({ agent, geste, essai, debut, contenu, mode });
  const etatF = path.join(path.dirname(dossier), "trio-etat.json");
  for (let i = 0; i < 300; i++) { try { const e = JSON.parse(fs.readFileSync(etatF, "utf8")); if (e.taches.codex && e.taches.codex.etat === "finie") break; } catch {} dormir(100); }
  try { process.kill(process.ppid); } catch {}
  process.exit(0);
}
dormir(Number(process.env.FAUX_DELAI_MS || 0));
const vide = { ...base, verdict: "PARTIEL", statut: "ok", json: { relecteur: agent, note_sur_100: 0, propositions: [] }, motif: "le JSON rendu est vide" };
const aveu = { ...base, verdict: "FAIL", statut: "ok", json: { defauts: [], verdict: null, erreur: "sans exécuter de commande" }, motif: "erreur déclarée" };
const reussi = () => {
  if (geste === "concevoir") { fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>variante</html>"); return { ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ["maquette.html"], json: null }; }
  if (geste === "image") { const n = opt("--nom"); fs.writeFileSync(path.join(dossier, n), Buffer.from([0x89, 0x50, 0x4e, 0x47])); return { ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: [n], json: null }; }
  return { ...base, verdict: "PASS", statut: "ok", json: constats(agent === "codex" ? "Contraste insuffisant du bandeau" : "Horodatage absent du journal"), controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] }, controle_noms: { verdict: "PASS", fichiers: contenu.length } };
};
let s, code;
if (mode === "pass") [s, code] = [reussi(), 0];
else if (mode === "vide") [s, code] = [vide, 4];
else if (mode === "vide-puis-pass") [s, code] = essai === 1 ? [vide, 4] : [reussi(), 0];
else if (mode === "aveu-puis-pass") [s, code] = essai === 1 ? [aveu, 1] : [reussi(), 0];
else if (mode === "fail") [s, code] = [{ ...base, verdict: "FAIL", statut: "delai depasse", json: null }, 1];
else if (mode === "partiel-lu") [s, code] = [{ ...base, verdict: "PARTIEL", statut: "ok", json: constats("x"), controle_extraits: { total: 5, verifies: 2, introuvables: [{ chemin: "propositions[0]" }, { chemin: "propositions[1]" }, { chemin: "propositions[1]" }], non_verifiables: [] }, motif: "3 extraits introuvables" }, 4];
else if (mode === "refus") [s, code] = [{ verdict: "REFUS", geste, message: "1 occurrence d'un nom de la table, fichier n°1 ligne 2", controle_noms: { verdict: "REFUS" } }, 2];
noter({ agent, geste, essai, debut, fin: Date.now(), argv: a, contenu, mode });
rendre(s, code);
`);

// L'entrée du Trio : un document, un sous-dossier, et ce que la copie doit laisser derrière elle (.git, .env, .env.*), aux valeurs fictives.
const E = join(T, "entree");
mkdirSync(join(E, "sous"), { recursive: true }); mkdirSync(join(E, ".git"));
writeFileSync(join(E, "doc.md"), "# Document\n\nligne trois du document\n");
writeFileSync(join(E, "sous", "note.md"), "note\n");
writeFileSync(join(E, ".git", "config"), "[core]\n");
writeFileSync(join(E, ".env"), "CLE_FICTIVE=valeur-de-recette\n");
writeFileSync(join(E, "sous", ".env.local"), "CLE_FICTIVE=valeur-de-recette\n");
const C = join(T, "consigne.md"); writeFileSync(C, "Relis doc.md à charge et rends un JSON.");
let n = 0;
const nouveau = (nom) => { n++; return { travail: join(T, `travail-${n}-${nom}`), journal: join(T, `journal-${n}-${nom}.jsonl`) }; };
const lancer = (script, args, env = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, TRIO_LANCEUR_JS: FAUX, ...env }, timeout: 120000 });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, brut: r.stdout || "", err: r.stderr || "" };
};
const appels = (journal) => (existsSync(journal) ? readFileSync(journal, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const relire = (c, plus = [], env = {}) => lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--json", "--travail", c.travail, ...plus], { FAUX_JOURNAL: c.journal, ...env });
const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const attendreMort = (pid) => { const finAttente = Date.now() + 15000; while (pid && vivant(pid) && Date.now() < finAttente) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); };

// ——— T13 — la commande trio ———
const seChevauchent = (a, b) => Math.max(a.debut, b.debut) < Math.min(a.fin, b.fin);
check("T13 VERT : deux agents prêts tournent EN PARALLÈLE (leurs intervalles se chevauchent) ; ROUGE : le même prédicat refuse deux appels en série", () => {
  ok(!seChevauchent({ debut: 0, fin: 1500 }, { debut: 1600, fin: 3100 }), "le prédicat accepte deux appels en série : le rouge ne prouve rien");
  const c = nouveau("parallele");
  const r = relire(c, [], { FAUX_DELAI_MS: "1500" });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || r.err.slice(-300)}`);
  const [x, g] = ["codex", "antigravity"].map((a) => appels(c.journal).find((l) => l.agent === a));
  ok(x && g && seChevauchent(x, g), `appels en série : codex ${x && x.debut}-${x && x.fin}, antigravity ${g && g.debut}-${g && g.fin}`);
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.antigravity.verdict === "PASS" && r.j.croisement.vu_par_2 === 1 && r.j.croisement.vu_par_1 === 2, JSON.stringify(r.j.croisement));
});
check("T13 ROUGE→VERT : un PARTIEL de JSON vide est relancé une fois et rend PASS ; un PARTIEL vide qui récidive reste PARTIEL après 2 essais, jamais 3", () => {
  const c = nouveau("relance-vide");
  const r = relire(c, [], { FAUX_CODEX: "vide-puis-pass", FAUX_ANTIGRAVITY: "vide" });
  ok(r.code === 4 && r.j.verdict === "PARTIEL", `exit ${r.code} ${r.j.verdict}`);
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.codex.essais === 2 && /preuve de lecture/.test(r.j.agents.codex.relance || ""), JSON.stringify(r.j.agents.codex));
  ok(r.j.agents.antigravity.verdict === "PARTIEL" && r.j.agents.antigravity.essais === 2, JSON.stringify(r.j.agents.antigravity));
  const nb = (a) => appels(c.journal).filter((l) => l.agent === a).length;
  ok(nb("codex") === 2 && nb("antigravity") === 2, `appels : codex ${nb("codex")}, antigravity ${nb("antigravity")}`);
  ok(existsSync(join(c.travail, "sorties", "codex-essai1.json")) && existsSync(join(c.travail, "sorties", "codex-essai2.json")), "les essais ne sont pas gardés dans sorties/");
});
check("T13 ROUGE→VERT : un FAIL d'aveu (clé erreur) est relancé une fois ; un FAIL de délai et un PARTIEL aux extraits vérifiés ne le sont pas", () => {
  const c = nouveau("relance-aveu");
  const r = relire(c, [], { FAUX_CODEX: "aveu-puis-pass", FAUX_ANTIGRAVITY: "fail" });
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.codex.essais === 2 && /aveu/.test(r.j.agents.codex.relance || ""), JSON.stringify(r.j.agents.codex));
  ok(r.j.agents.antigravity.verdict === "FAIL" && r.j.agents.antigravity.essais === 1 && r.j.agents.antigravity.relance === null, JSON.stringify(r.j.agents.antigravity));
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `${r.j.verdict} ${r.code}`);
  const c2 = nouveau("partiel-lu");
  const r2 = relire(c2, [], { FAUX_CODEX: "partiel-lu", FAUX_DISPONIBLES: "codex" });
  ok(r2.j.agents.codex.verdict === "PARTIEL" && r2.j.agents.codex.essais === 1, `un PARTIEL aux extraits vérifiés a été relancé : ${JSON.stringify(r2.j.agents.codex)}`);
});
check("T13 ROUGE→VERT : interrompu après la fin de Codex, --reprendre ne relance que la tâche interrompue (Codex 1 appel, Antigravity 2)", () => {
  const c = nouveau("reprise");
  const r1 = relire(c, [], { FAUX_ANTIGRAVITY: "tue-parent" });
  ok(r1.code !== 0 && !r1.j.verdict, `la commande n'a pas été interrompue : exit ${r1.code} ${r1.j.verdict}`);
  const e = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
  ok(e.taches.codex.etat === "finie" && e.taches.antigravity.etat === "en_cours", `état gardé : codex ${e.taches.codex.etat}, antigravity ${e.taches.antigravity.etat}`);
  attendreMort(e.taches.antigravity.pid);
  const r2 = relire(c, ["--reprendre"]);
  ok(r2.code === 0 && r2.j.verdict === "PASS", `reprise : exit ${r2.code} ${r2.j.verdict} ${r2.j.message || ""}`);
  const nb = (a) => appels(c.journal).filter((l) => l.agent === a).length;
  ok(nb("codex") === 1 && nb("antigravity") === 2, `appels : codex ${nb("codex")} (attendu 1), antigravity ${nb("antigravity")} (attendu 2)`);
  ok(r2.j.agents.codex.essais === 1 && r2.j.agents.antigravity.essais === 2, `essais : ${r2.j.agents.codex.essais}, ${r2.j.agents.antigravity.essais}`);
});
check("T13 ROUGE : un état existant sans --reprendre, la reprise d'une autre demande, --reprendre sans --travail ou sans état sont refusés (code 2)", () => {
  const c = nouveau("etat-existant");
  ok(relire(c).code === 0, "premier passage en échec");
  const sans = relire(c);
  ok(sans.code === 2 && /--reprendre/.test(sans.j.message || ""), `sans --reprendre : exit ${sans.code} ${sans.j.message}`);
  const C2 = join(T, "consigne-2.md"); writeFileSync(C2, "Une autre consigne.");
  const autre = lancer(TRIO, ["relire", "--entree", E, "--consigne", C2, "--json", "--travail", c.travail, "--reprendre"], { FAUX_JOURNAL: c.journal });
  ok(autre.code === 2 && /autre demande/.test(autre.j.message || ""), `autre demande : exit ${autre.code} ${autre.j.message}`);
  ok(lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--reprendre"]).code === 2, "--reprendre sans --travail accepté");
  ok(relire(nouveau("rien-a-reprendre"), ["--reprendre"]).code === 2, "--reprendre sans état accepté");
});
check("T13 VERT : les copies se retirent après le geste, sorties et livrables restent ; --garder les laisse ; la copie n'emporte ni .git, ni .env, ni .env.*", () => {
  const c = nouveau("nettoyage");
  const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  ok(!existsSync(join(c.travail, "codex")) && !existsSync(join(c.travail, "antigravity")), "les copies jetables n'ont pas été retirées");
  ok(existsSync(join(c.travail, "livrables", "codex", "maquette.html")) && existsSync(join(c.travail, "livrables", "antigravity", "maquette.html")), "les livrables n'ont pas été ressortis");
  ok(existsSync(join(c.travail, "sorties", "codex.json")) && existsSync(join(c.travail, "trio-etat.json")), "sorties ou état absents");
  ok(r.j.croisement.livrables.codex.join() === "livrables/codex/maquette.html", JSON.stringify(r.j.croisement));
  const recu = appels(c.journal).find((l) => l.agent === "codex").contenu.sort().join(" ");
  ok(recu === "doc.md sous/note.md", `copie reçue par l'agent : ${recu}`);
  const g = nouveau("garder");
  ok(relire(g, ["--garder"]).code === 0, "--garder en échec");
  const garde = readdirSync(join(g.travail, "codex"), { recursive: true }).map(String).map((f) => f.replace(/\\/g, "/")).sort().join(" ");
  ok(garde === "doc.md sous sous/note.md", `copie gardée : ${garde}`);
});
check("T13 VERT : un agent absent laisse l'autre travailler (PASS, ABSENT nommé, aucun appel) ; aucun agent prêt rend CLAUDE_SEUL en code 0 sans rien créer", () => {
  const c = nouveau("un-absent");
  const r = relire(c, [], { FAUX_DISPONIBLES: "codex" });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.agents.antigravity.verdict === "ABSENT" && /pas une erreur/.test(r.j.agents.antigravity.message || ""), JSON.stringify(r.j.agents));
  ok(!appels(c.journal).some((l) => l.agent === "antigravity"), "l'agent absent a été lancé");
  const v = nouveau("aucun");
  const rv = relire(v, [], { FAUX_DISPONIBLES: "" });
  ok(rv.code === 0 && rv.j.verdict === "CLAUDE_SEUL" && /pas une erreur/.test(rv.j.consigne || ""), `exit ${rv.code} ${rv.j.verdict}`);
  ok(!existsSync(v.travail) && !appels(v.journal).length, "CLAUDE_SEUL a créé le dossier de travail ou lancé un agent");
});
check("T13 ROUGE : option inconnue (--pseudo), --correspondance hors relire, --travail sous un dépôt git, image sans --nom : refus en code 2, aucun agent lancé", () => {
  const c = nouveau("options");
  const inconnue = relire(c, ["--pseudo", C]);
  ok(inconnue.code === 2 && /option inconnue : --pseudo/.test(inconnue.j.message || ""), `exit ${inconnue.code} ${inconnue.j.message}`);
  const hors = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--correspondance", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
  ok(hors.code === 2 && /refusée pour le geste concevoir/.test(hors.j.message || ""), `exit ${hors.code} ${hors.j.message}`);
  const depot = join(T, "depot"); mkdirSync(join(depot, ".git"), { recursive: true });
  const sous = lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--travail", join(depot, "w")], { FAUX_JOURNAL: c.journal });
  ok(sous.code === 2 && /dépôt git/.test(sous.j.message || ""), `exit ${sous.code} ${sous.j.message}`);
  ok(lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--travail", c.travail], { FAUX_JOURNAL: c.journal }).code === 2, "image sans --nom acceptée");
  ok(!appels(c.journal).length, "un agent a été lancé malgré un refus");
});
check("T13 VERT : le lanceur est appelé en sous-processus avec la commande attendue, jamais recopié ; la sortie ne porte aucun texte de constat", () => {
  const c = nouveau("commande");
  const r = relire(c);
  const a = appels(c.journal).find((l) => l.agent === "codex").argv.join(" ");
  ok(a.includes(`--agent codex --dossier ${join(c.travail, "codex")}`) && a.includes(`--consigne ${C}`) && a.includes("--json"), a);
  const src = readFileSync(TRIO, "utf8");
  ok(!/function controlerNoms|function verifierExtraits|"read-only"|--mode", "plan|spawnSync\(exe/.test(src), "trio.mjs recopie une part du lanceur");
  ok(!r.brut.includes("Le défaut commun aux deux relecteurs") && !r.brut.includes("ligne trois du document"), "la sortie de trio porte le texte d'un constat");
  ok(/confronter\.mjs/.test(r.j.consigne || ""), "la sortie ne renvoie pas à la confrontation à l'aveugle");
});
check("T13 ROUGE→VERT : un refus de la porte des noms rend REFUS (code 2) et propose --pseudonymes comme remède ; avec --pseudonymes, l'option passe au lanceur", () => {
  const c = nouveau("porte");
  const r = relire(c, [], { FAUX_CODEX: "refus", FAUX_ANTIGRAVITY: "refus" });
  ok(r.code === 2 && r.j.verdict === "REFUS" && /--pseudonymes/.test(r.j.remede || ""), `exit ${r.code} ${r.j.verdict} ${r.j.remede}`);
  const table = join(T, "pseudonymes.txt"); writeFileSync(table, "Zorglub-Fictif => Client-A\n");
  const p = nouveau("pseudonymes");
  relire(p, ["--pseudonymes", table]);
  ok(appels(p.journal).every((l) => l.argv.join(" ").includes(`--pseudonymes ${table}`)), "--pseudonymes n'est pas passé au lanceur");
});

// ——— T8 — la confrontation à l'aveugle ———
const F8 = join(T, "t8"); mkdirSync(F8);
const ecrire = (nom, o) => { const f = join(F8, nom); writeFileSync(f, JSON.stringify(o)); return f; };
const CL = ecrire("claude.json", { relecteur: "claude", propositions: [
  { titre: "Le lanceur accepte un JSON vide comme une relecture", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix" },
  { titre: "La consigne passe par la ligne de commande", gravite: "majeur" },
  { titre: "Un défaut que seul ce relecteur voit dans la conclusion", gravite: "mineur", fichier: "doc.md", ligne: 80 }] });
const CX = ecrire("codex.json", { verdict: "PASS", geste: "relire", agent: "codex", json: { propositions: [
  { titre: "JSON vide accepté", gravite: "grave", fichier: "scripts/doc.md", ligne: 12, extrait: "citation recomposée" },
  { titre: "La consigne passe encore par la ligne de commande Windows", gravite: "majeur" },
  { titre: "Titre sans rapport aucun", gravite: "majeur", fichier: "autre.md", ligne: 10 }] },
  controle_extraits: { total: 1, verifies: 0, introuvables: [{ chemin: "propositions[0]", fichier: "scripts/doc.md", ligne: 12 }], non_verifiables: [] } });
const CG = ecrire("agy.json", { defauts: [
  { titre: "Garde du JSON vide contournée", severite: "critique", fichier: "doc.md", ligne: 11 },
  { titre: "Chiffre faux dans le tableau des durées", severite: "majeur", fichier: "doc.md", ligne: 20 }] });
const confronter = (plus = [], env = {}) => {
  const journal = join(F8, `journal-${++n}.jsonl`), sortie = join(F8, `sortie-${n}.json`), md = join(F8, `tableau-${n}.md`);
  const r = lancer(CONFRONTER, ["--claude", CL, "--codex", CX, "--antigravity", CG, "--dossier", E, "--sortie", sortie, "--md", md, ...plus], { FAUX_JOURNAL: journal, ...env });
  return { ...r, journal, sortie, md };
};
check("T8 VERT : les constats se regroupent par lieu (lignes à 3 près) et par titre proche, la matrice compte vu par 3, 2 et 1 ; ROUGE : deux fichiers différents, ou deux lignes à plus de 3 d'écart aux titres sans rapport, ne se regroupent pas", () => {
  ok(proximite({ titre: "Même titre exact ici", fichier: "a.md", ligne: 10 }, { titre: "Même titre exact ici", fichier: "b.md", ligne: 10 }) === 0, "deux fichiers différents se regroupent");
  ok(proximite({ titre: "Contraste trop faible", fichier: "a.md", ligne: 10 }, { titre: "Fichier absent du dossier", fichier: "a.md", ligne: 20 }) === 0, "deux lignes éloignées aux titres sans rapport se regroupent");
  ok(proximite({ titre: "x", fichier: "doc.md", ligne: 10 }, { titre: "y", fichier: "scripts/doc.md", ligne: 13 }) >= 2, "même fichier à 3 lignes près non regroupé");
  ok(normaliserGravite("critique") === "grave" && normaliserGravite("Majeur") === "majeur" && normaliserGravite("low") === "mineur" && normaliserGravite("") === "non classé", "gravités mal ramenées");
  const r = confronter();
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.motif || r.j.message || ""}`);
  ok(r.j.matrice.vu_par_3 === 1 && r.j.matrice.vu_par_2 === 1 && r.j.matrice.vu_par_1 === 3, JSON.stringify(r.j.matrice));
  ok(r.j.constats[0].vu_par === 3 && r.j.constats[0].gravite === "grave" && r.j.constats[0].sources.join("") === "ABC", JSON.stringify(r.j.constats[0]));
});
check("T8 VERT : les sources sortent sous A, B, C ; la correspondance n'est que dans --sortie (revelation), jamais sur la sortie standard ni dans le tableau ; le tirage varie d'une fois à l'autre", () => {
  const r = confronter();
  const visible = JSON.stringify({ c: r.j.constats, m: r.j.matrice, s: r.j.sources, rev: r.j.revelation });
  ok(!/claude|codex|antigravity|gemini/i.test(visible.replace(/"consigne":"[^"]*"/, "")), `la sortie standard révèle une source : ${visible.slice(0, 300)}`);
  ok(r.j.revelation && r.j.revelation.fichier === r.sortie && !("A" in r.j.revelation), JSON.stringify(r.j.revelation));
  const rev = JSON.parse(readFileSync(r.sortie, "utf8")).revelation;
  ok(Object.keys(rev).sort().join("") === "ABC" && Object.values(rev).sort().join() === "antigravity,claude,codex", JSON.stringify(rev));
  const md = readFileSync(r.md, "utf8");
  ok(!/codex|antigravity|gemini/i.test(md), "le tableau révèle une source");
  const tirages = new Set([JSON.stringify(rev)]);
  for (let i = 0; i < 7 && tirages.size < 2; i++) tirages.add(JSON.stringify(JSON.parse(readFileSync(confronter().sortie, "utf8")).revelation));
  ok(tirages.size >= 2, "8 tirages ont donné la même correspondance : les étiquettes ne sont pas tirées au hasard");
});
check("T8 ROUGE→VERT : la réponse de Claude passe par verifier-extraits : PASS rend PASS (code 0), un extrait introuvable rend PARTIEL (code 4), un lanceur sans ce geste rend PARTIEL « non joué »", () => {
  const r = confronter();
  const appel = appels(r.journal).find((l) => l.geste === "verifier-extraits");
  ok(appel && appel.json === CL && appel.dossier === E, `appel de verifier-extraits : ${JSON.stringify(appel)}`);
  ok(r.j.controle_extraits_claude.joue && r.j.controle_extraits_claude.verdict === "PASS", JSON.stringify(r.j.controle_extraits_claude));
  const p = confronter([], { FAUX_VERIF: "PARTIEL" });
  ok(p.code === 4 && p.j.verdict === "PARTIEL" && /extraits introuvables/.test(p.j.motif || ""), `exit ${p.code} ${p.j.verdict} ${p.j.motif}`);
  const a = confronter([], { FAUX_VERIF: "absent" });
  ok(a.code === 4 && a.j.verdict === "PARTIEL" && /non joué/.test(a.j.motif || "") && a.j.controle_extraits_claude.joue === false, `exit ${a.code} ${a.j.motif}`);
  ok(/non joué/.test(readFileSync(a.md, "utf8")), "le tableau ne dit pas que le contrôle des extraits de Claude n'a pas été joué");
});
check("T8 VERT : une sortie du lanceur se lit par son champ json, et un extrait que son contrôle déclare introuvable se marque dans le tableau", () => {
  ok(extraireConstats({ propositions: [{ titre: "a", gravite: "grave" }], note: { titre: "pas un constat" } }).length === 1, "un objet hors liste compte comme constat");
  const r = confronter();
  const rev = JSON.parse(readFileSync(r.sortie, "utf8")).revelation;
  const lettreCodex = Object.keys(rev).find((l) => rev[l] === "codex");
  ok(r.j.constats[0].extraits[lettreCodex] === "introuvable", JSON.stringify(r.j.constats[0].extraits));
  ok(readFileSync(r.md, "utf8").includes(`${lettreCodex} introuvable`), "le tableau ne marque pas l'extrait introuvable");
});
check("T8 VERT : le tableau d'arbitrage porte les colonnes Retenu ou écarté et Preuve, la règle du défaut grave écarté remonté au porteur, et sépare les mineurs", () => {
  const md = readFileSync(confronter().md, "utf8");
  ok(/\| N° \| Gravité \| Constat \| Lieu \| Sources \| Vu par \| Extraits \| Retenu ou écarté \| Preuve \|/.test(md), "colonnes absentes");
  ok(/défaut grave écarté remonte au porteur/.test(md) && /vu par une seule source se recompte à la source/.test(md), "règles d'arbitrage absentes");
  ok(/## Défauts graves, majeurs et non classés/.test(md) && /## Défauts mineurs/.test(md), "sections absentes");
});
check("T8 ROUGE : --claude absent, --dossier absent, option inconnue : refus en code 2", () => {
  ok(lancer(CONFRONTER, ["--codex", CX, "--dossier", E]).code === 2, "--claude absent accepté");
  ok(lancer(CONFRONTER, ["--claude", CL]).code === 2, "--dossier absent accepté");
  ok(lancer(CONFRONTER, ["--claude", CL, "--dossier", E, "--gemini", CG]).code === 2, "option inconnue acceptée");
});
// Le regroupement des sorties réelles se juge par les fonctions exportées : un groupe ne porte jamais deux constats d'une même source.
check("T8 BORNE : un groupe porte au plus un constat par source, et la matrice compte chaque groupe une fois", () => {
  const g = regrouper([{ source: "codex", constats: [{ titre: "Même défaut", fichier: "a.md", ligne: 5 }, { titre: "Même défaut", fichier: "a.md", ligne: 6 }] }]);
  ok(g.length === 2 && g.every((x) => x.sources.length === 1), `deux constats d'une même source regroupés : ${JSON.stringify(g.map((x) => x.sources))}`);
  const m = matrice(g, ["codex"]);
  ok(m.vu_par_1 === 2 && m.par_source.codex.constats === 2 && m.par_source.codex.seul === 2, JSON.stringify(m));
});

// ——— T18 — l'extrait des règles jugées dérive des oracles ———
// Des oracles fictifs : un run-oracles-design.mjs dont la passe de fichier lance oracle-fictif.mjs (une règle bloquante ZZ9, une majeure
// ZZ8), un render_page.py dont la table FAMILLES porte une famille bloquante fictive et une en avertissement, un check_html.py exclu en entier.
const VRJ = join(ICI, "verifier-regles-jugees.mjs");
const F18 = join(T, "t18"), D18 = join(F18, "design"), P18 = join(F18, "page");
mkdirSync(D18, { recursive: true }); mkdirSync(P18, { recursive: true });
writeFileSync(join(D18, "run-oracles-design.mjs"), "function passeFichier(fichier, { muet = false } = {}) {\n  const out = [];\n  out.push(lancer('oracle-fictif.mjs', [fichier]));\n  return out;\n}\nlancer('oracle-hors-passe.mjs', []);\n");
writeFileSync(join(D18, "oracle-fictif.mjs"), "add('bloquant', 'ZZ9', 'règle fictive de recette', file);\nadd('majeur', 'ZZ8', 'règle majeure', file);\n");
writeFileSync(join(D18, "oracle-hors-passe.mjs"), "add('bloquant', 'HP1', 'hors de la passe de fichier', file);\n");
writeFileSync(join(P18, "render_page.py"), 'FAMILLES = [\n    ("v1_overflow", "V1 débordement horizontal", "bloquant"),\n    ("zz_famille", "Famille fictive de recette", "bloquant"),\n    ("v3_align", "V3 alignement", "avertissement"),\n]\n');
writeFileSync(join(P18, "check_html.py"), 'import json\nprint(json.dumps({"regles": ["A1"]}))\n');
const EXCL_CHECK = { oracle: "check_html.py", motif: "oracle de la charte Digit-AI, non joué au retour de concevoir (recette)" };
const verifier = (texteExtrait, exclusions) => {
  const ex = join(F18, `extrait-${++n}.md`), xf = join(F18, `exclusions-${n}.json`);
  writeFileSync(ex, texteExtrait); writeFileSync(xf, JSON.stringify(exclusions));
  return lancer(VRJ, ["--extrait", ex, "--exclusions", xf, "--oracles-design", D18, "--page-html", P18]);
};
const BASE18 = "1. **Débordement (V1).** Aucun débordement.\n2. **Famille (zz_famille).** Une consigne.\n";
check("T18 ROUGE→VERT : une règle bloquante fictive (ZZ9) de la passe de fichier rend FAIL tant que l'extrait ne la cite pas ; citée, ou exclue avec motif, PASS ; exclue sans motif, FAIL", () => {
  const rouge = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [] });
  ok(rouge.code === 1 && rouge.j.verdict === "FAIL" && rouge.j.manquantes.length === 1 && rouge.j.manquantes[0].regle === "ZZ9" && rouge.j.manquantes[0].oracle === "oracle-fictif.mjs", `exit ${rouge.code} ${JSON.stringify(rouge.j.manquantes)}`);
  ok(!rouge.j.manquantes.some((m) => m.regle === "ZZ8" || m.regle === "HP1"), "une règle majeure, ou d'un oracle hors de la passe de fichier, est exigée");
  const citee = verifier(BASE18 + "3. **Fictive (ZZ9).** Une consigne.\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(citee.code === 0 && citee.j.verdict === "PASS" && citee.j.citees === 3, `citée : exit ${citee.code} ${JSON.stringify(citee.j.manquantes)}`);
  const exclue = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [{ regle: "ZZ9", oracle: "oracle-fictif.mjs", motif: "règle fictive qu'aucune page de concevoir ne déclenche (recette)" }] });
  ok(exclue.code === 0 && exclue.j.exclues === 1, `exclue avec motif : exit ${exclue.code}`);
  const nue = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [{ regle: "ZZ9", oracle: "oracle-fictif.mjs", motif: "non" }] });
  ok(nue.code === 1 && nue.j.exclusions_sans_motif.includes("ZZ9"), `exclue sans motif : exit ${nue.code} ${JSON.stringify(nue.j.exclusions_sans_motif)}`);
});
check("T18 BORNE : un identifiant prolongé (ZZ9-1, AZZ9) ne cite pas ZZ9 ; une famille bloquante de render_page.py est exigée, une famille en avertissement ne l'est pas ; un oracle exclu en entier avec motif n'exige rien", () => {
  const prolonge = verifier(BASE18 + "3. **Autre (ZZ9-1, AZZ9).** Une consigne.\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(prolonge.code === 1 && prolonge.j.manquantes.some((m) => m.regle === "ZZ9"), "ZZ9-1 ou AZZ9 compte comme une citation de ZZ9");
  const sansFamille = verifier("1. **Débordement (V1).**\n3. **Fictive (ZZ9).**\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(sansFamille.code === 1 && sansFamille.j.manquantes.map((m) => m.regle).join() === "zz_famille" && sansFamille.j.manquantes[0].oracle === "render_page.py", JSON.stringify(sansFamille.j.manquantes));
  const oracleExclu = verifier(BASE18, { oracles: [EXCL_CHECK, { oracle: "oracle-fictif.mjs", motif: "oracle fictif qu'aucune page de concevoir ne déclenche (recette)" }], regles: [] });
  ok(oracleExclu.code === 0 && oracleExclu.j.verdict === "PASS", `oracle exclu : exit ${oracleExclu.code} ${JSON.stringify(oracleExclu.j.manquantes)}`);
  const sansLanceur = lancer(VRJ, ["--oracles-design", join(F18, "absent"), "--page-html", P18]);
  ok(sansLanceur.code === 3, `oracles introuvables : exit ${sansLanceur.code}`);
});
check("T18 VERT : l'extrait du skill dit que le pilote joue render_page.py et run-oracles-design.mjs au retour, que l'agent n'a pas à les lancer, et garde {FORGE_ROOT}", () => {
  const texte = readFileSync(join(SKILL, "references", "regles-jugees-concevoir.md"), "utf8");
  ok(/le pilote joue lui-même/.test(texte) && /Tu n'as pas à les lancer/.test(texte) && /Ne les lance pas toi-même/.test(texte), "l'extrait ne dit pas que le pilote joue les oracles au retour");
  ok(texte.includes("{FORGE_ROOT}/digit-ai-forge-design/oracles/run-oracles-design.mjs") && /render_page\.py/.test(texte), "commandes ou racine du parc absentes");
  ok(!/Commandes à rejouer|si tes outils le permettent/.test(texte), "l'extrait demande encore à l'agent de rejouer les oracles");
});
const DESIGN_REEL = join(process.env.FORGE_ROOT || dirname(dirname(dirname(dirname(SKILL)))), "digit-ai-forge-design", "oracles", "run-oracles-design.mjs");
if (existsSync(DESIGN_REEL)) {
  check("T18 VERT : sur les oracles du poste, l'extrait et les exclusions du skill couvrent chaque règle bloquante", () => {
    const r = lancer(VRJ, []);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} : ${JSON.stringify(r.j.manquantes || r.j.message)}`);
    ok(r.j.regles_bloquantes >= 50 && r.j.oracles_lus.length >= 3, `trop peu de règles lues : ${r.j.regles_bloquantes}`);
  });
} else console.log(`  [SKIP] T18 sur les oracles du poste : ${DESIGN_REEL} absent (ni compté PASS, ni compté FAIL)`);

// ——— T26, T28, T29 et la documentation de ce qu'ajoutent les lots v1, v2 et a ———
const lireDoc = (f) => readFileSync(join(SKILL, f), "utf8").replace(/\r\n/g, "\n");
const SKILL_MD = lireDoc("SKILL.md"), LANCEUR_MD = lireDoc(join("references", "lanceur.md"));
const INSTALLER_MD = lireDoc(join("references", "installer-codex-et-gemini.md")), HISTORIQUE_MD = lireDoc(join("references", "historique.md"));
check("T26 ROUGE→VERT : SKILL.md pèse moins de 12 000 octets et porte la table « verdict, cause, geste de Claude » ; un texte de 28 317 octets est refusé", () => {
  const leger = (t) => Buffer.byteLength(t, "utf8") < 12000;
  ok(!leger("x".repeat(28317)), "le prédicat accepte 28 Ko : le rouge ne prouve rien");
  const octets = Buffer.byteLength(readFileSync(join(SKILL, "SKILL.md")));
  ok(octets < 12000, `SKILL.md pèse ${octets} octets`);
  ok(/\| Verdict \| Cause \| Geste de Claude \|/.test(SKILL_MD), "table « verdict, cause, geste de Claude » absente");
});
check("T26 : les récits d'incidents quittent SKILL.md sans rien perdre : chaque référence de la version 1.12.0 se retrouve dans SKILL.md ou references/historique.md", () => {
  const REFS_1_12 = ["20261123c", "20261127d", "20261127e", "20261201c", "20261205a", "20261206f", "20261206g", "D-231", "D-240", "RP-229", "RP-231", "RP-232", "RT-124", "RT-155", "RT-156", "RT-68", "RT-69", "RT-93", "TF-2908", "TF-2915", "TF-2916", "TF-2989", "TF-3047", "TF-3053", "TF-3097", "TF-3098", "TF-3133", "TF-3184", "TF-3186", "essai A-6"];
  const perdues = REFS_1_12.filter((r) => !SKILL_MD.includes(r) && !HISTORIQUE_MD.includes(r));
  ok(!perdues.length, `références perdues : ${perdues.join(", ")}`);
  // Les phrases se comparent espaces repliés : le texte déplacé garde ses retours à la ligne d'origine.
  const replier = (t) => t.replace(/\s+/g, " ");
  ok(!/Le fait, lot Produit-82|ledger seq 1278|168 796 octets|Codex a plafonné/.test(replier(SKILL_MD)), "SKILL.md garde un récit d'incident");
  for (const phrase of ["Codex a plafonné sa note à 40", "9 tranches sur 23 sont parties", "Codex n'a rien lu et a rendu en 48 s", "un juge Claude notait seul Claude", "168 796 octets", "9 % de sa fenêtre de 5 heures"])
    ok(replier(HISTORIQUE_MD).includes(phrase), `historique.md a perdu : ${phrase}`);
});
check("T26 : 4 gestes partout ; SKILL.md et la procédure d'installation nomment les 4, « 3 gestes » ne paraît plus", () => {
  ok(/## Les 4 gestes/.test(SKILL_MD) && ["relire", "concevoir", "image", "transcrire"].every((g) => SKILL_MD.includes(`| \`${g}\` |`)), "la table des 4 gestes est incomplète");
  ok(!/\b3 gestes\b/.test(SKILL_MD + INSTALLER_MD), "un « 3 gestes » subsiste");
  ok(/4 gestes/.test(INSTALLER_MD) && /transcrire un audio/.test(INSTALLER_MD), "la procédure d'installation ne dit pas les 4 gestes");
});
check("T28 ROUGE→VERT : sous un mandat de lecture seule ou de constats seuls, la ligne « un document » prescrit les constats et les corrections proposées, sans écriture", () => {
  const ligne = (t) => t.split("\n").find((l) => l.startsWith("| un document, un prompt, une analyse |")) || "";
  const suitLeMandat = (l) => /lecture seule/.test(l) && /constats seuls/.test(l) && /corrections proposées/.test(l) && /sans écriture/.test(l) && /version corrigée/.test(l);
  ok(!suitLeMandat("| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine | `relire` à charge ; un défaut vu par un seul se recompte à la source |"), "le prédicat accepte la ligne de la version 1.12.0 : le rouge ne prouve rien");
  ok(suitLeMandat(ligne(SKILL_MD)), `la ligne ne suit pas le mandat : ${ligne(SKILL_MD).slice(0, 220)}`);
});
check("T29 ROUGE→VERT : la procédure d'installation et SKILL.md disent la même règle sur l'API payante (jamais de clé pour le lanceur ; la transcription seule, après un échec mesuré et l'accord du porteur sur la dépense)", () => {
  const regle = (t) => /jamais de clé d'API/.test(t) && /transcription/.test(t) && /(échec|FAIL) mesuré/.test(t) && /accord .{0,30}sur la dépense/.test(t);
  ok(!regle("Chaque agent consomme votre abonnement, jamais une clé d'API : la Factory n'autorise aucune API payante hors de Claude."), "le prédicat accepte la phrase de la version 1.12.0 : le rouge ne prouve rien");
  ok(regle(SKILL_MD), "SKILL.md ne dit pas la règle");
  ok(regle(INSTALLER_MD), "la procédure d'installation ne dit pas la règle");
  ok(/--verifier/.test(INSTALLER_MD) && /Logged in using an API key/.test(INSTALLER_MD), "la procédure ne dit pas que la vérification du poste refuse une connexion par clé");
});
check("Documentation : chaque ajout des lots v1, v2 et a, et des T8, T12 à T18, est nommé dans SKILL.md ou references/lanceur.md", () => {
  const DOCS = SKILL_MD + "\n" + LANCEUR_MD;
  const attendus = [
    [/trio\.mjs/, "commande trio (T13)"], [/voie par défaut d'une demande au Trio/, "trio, voie par défaut"],
    [/confronter\.mjs/, "confronter (T8)"], [/sous A, B, C/, "variantes sous A, B, C (T8)"], [/défaut grave écarté par Claude remonte au porteur/, "grave écarté remonté (T8)"],
    [/tableau d'arbitrage/, "tableau d'arbitrage (T8)"], [/remède par défaut/, "--pseudonymes, remède par défaut (T12)"],
    [/agents-tiers-journal\.jsonl/, "journal des gestes (T14)"], [/AGENT_TIERS_JOURNAL=0/, "journal coupé (T14)"],
    [/etat \[--verifier\]/, "etat --verifier (T15)"], [/Consigne par fichier/, "consigne par fichier (T9)"], [/Contrôle strict des options/, "contrôle strict (T20)"],
    [/banc-bac-a-sable\.mjs[^)]*2 essais/, "mesure du banc (T16), reportée par la session"], [/commandes pour `concevoir` seul/, "moindre privilège d'Antigravity (T16)"],
    [/verifier-extraits/, "geste verifier-extraits"], [/joue lui-même `render_page\.py` et `run-oracles-design\.mjs`/, "oracles de design côté pilote (T18)"],
    [/oracles_design/, "verdict oracles_design"], [/verifier-regles-jugees\.mjs/, "vérificateur des règles jugées (T18)"],
    [/preuve de lecture/, "preuve de lecture (T1)"], [/livrable déclaré manquant/, "livrables manquants (T3)"], [/PNG/, "image PNG (T3)"],
    [/20 %/, "seuils des extraits (T4)"], [/banc de chargement/, "banc de chargement (T5)"], [/enveloppe/, "enveloppe d'Antigravity (T23)"],
    [/--parallele/, "--parallele (T24)"], [/--chevauchement-s/, "--chevauchement-s (T24)"], [/provenance/, "provenance des tranches"],
    [/mesurer-fidelite\.mjs/, "mesurer-fidelite (T30)"], [/modeles-tiers\.json/, "référentiel des modèles (T19)"],
    [/arbre de processus/, "délai qui arrête l'arbre (T21)"], [/fichier d'entrée modifié/, "relecture qui modifie l'entrée (T22)"],
  ];
  const manquent = attendus.filter(([m]) => !m.test(DOCS)).map(([, nom]) => nom);
  ok(!manquent.length, `non documenté : ${manquent.join(" ; ")}`);
  ok(SKILL_MD.includes("](references/lanceur.md)") && SKILL_MD.includes("](references/historique.md)"), "SKILL.md ne renvoie pas à lanceur.md et historique.md");
});

rmSync(T, { recursive: true, force: true });
console.log(`trio-d : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
