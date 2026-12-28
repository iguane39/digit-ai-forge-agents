#!/usr/bin/env node
/**
 * recette-lancement.mjs — recette du lot v2 de la campagne trio-1.13 : lancement, garde et journal du lanceur agent-tiers.mjs (T6, T9, T12,
 * T14, T15, T16, T17, T18, T19, T20, T21, T22, T26 et l'aiguillage du geste verifier-extraits, revue 20261215a). Chaque proposition porte
 * une fixture ROUGE (le défaut reproduit : le cas échoue sur la version 1.12.0 du lanceur) et une VERTE (le cas juste).
 * Aucun agent réel : un faux Codex et un faux Antigravity (AGENT_TIERS_CODEX_JS, AGENT_TIERS_AGY_JS ; le faux Codex est aussi posé au chemin
 * npm par défaut du poste factice, pour que la version d'avant le trouve), des postes factices (marque et journal dans des dossiers jetables),
 * des tables de noms inventées. RECETTE_LANCEUR=<chemin d'agent-tiers.mjs> joue la recette contre un autre exemplaire du lanceur : c'est la
 * preuve du rouge sur la version de départ.
 * Sortie : une ligne par cas, puis « lancement : N PASS, M FAIL » ; exit 1 s'il y a un FAIL.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, statSync, renameSync, copyFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const LANCEUR = process.env.RECETTE_LANCEUR ? resolve(process.env.RECETTE_LANCEUR) : join(ICI, "agent-tiers.mjs");
const SKILL = dirname(dirname(LANCEUR));
const SKILL_REEL = dirname(ICI);
let pass = 0, fail = 0;
// RECETTE_SEULEMENT=<expression régulière> : ne joue que les cas dont le nom la satisfait (itération sur un lot ; la recette complète n'en pose pas).
const SEULEMENT = process.env.RECETTE_SEULEMENT ? new RegExp(process.env.RECETTE_SEULEMENT) : null;
const check = (nom, fn) => { if (SEULEMENT && !SEULEMENT.test(nom)) return; try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${String(e.message).slice(0, 600)}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };

const T = mkdtempSync(join(tmpdir(), "recette-lancement-"));
const NOM_FICTIF = "Zorglub-Fictif";
const TABLE_NOMS = join(T, "table-noms-fictive.json"); writeFileSync(TABLE_NOMS, JSON.stringify({ noms: [NOM_FICTIF], identifiants: [] }));
const TABLE_PRODUITS = join(T, "table-produits-fictive.json"); writeFileSync(TABLE_PRODUITS, JSON.stringify({ produits: { "Produit-Fictif-Quark": "Produit-00" } }));
const BASE_ENV = { ...process.env, FORGE_NOMS_INTERDITS: TABLE_NOMS, FORGE_PRODUITS_PSEUDO: TABLE_PRODUITS };
for (const k of Object.keys(BASE_ENV)) if (/^(AGENT_TIERS_|RECETTE_)/.test(k) && k !== "AGENT_TIERS_PYTHON") delete BASE_ENV[k];
// Trio-25 (C3) : la session de Claude Code qui joue la recette ne passe pas dans les journaux de la recette (la ligne porte session, lue de cette variable).
delete BASE_ENV.CLAUDE_CODE_SESSION_ID;

// Les faux agents : un seul script chacun, piloté par des variables RECETTE_*. Ils écrivent une trace hors du dossier jetable (RECETTE_TRACE) :
// arguments, TEMP et TMP reçus, consigne lue dans CONSIGNE-AGENT.md (ou rien), réglages d'Antigravity.
const FAUX_CODEX = `const fs = require("fs"), path = require("path"), cp = require("child_process");
const a = process.argv.slice(2), env = process.env;
const CLES_API = Object.keys(env).filter((k) => /^(OPENAI_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENAI_API_KEY|ANTHROPIC_API_KEY)$/i.test(k));
if (a[0] === "login") { if (env.RECETTE_TRACE_LOGIN) fs.writeFileSync(env.RECETTE_TRACE_LOGIN, JSON.stringify({ cles: CLES_API })); process.stderr.write(env.RECETTE_LOGIN || "Logged in using ChatGPT"); process.exit(Number(env.RECETTE_LOGIN_CODE || 0)); }
const d = a[a.indexOf("-C") + 1];
const o = a.indexOf("-o") >= 0 ? a[a.indexOf("-o") + 1] : null;
const cf = path.join(d, "CONSIGNE-AGENT.md");
if (env.RECETTE_TRACE) fs.writeFileSync(env.RECETTE_TRACE, JSON.stringify({ argv: a, temp: env.TEMP, tmp: env.TMP, consigne: fs.existsSync(cf) ? fs.readFileSync(cf, "utf8") : null, invite: a[a.length - 1], derniereDansTemp: o ? path.dirname(o) === env.TEMP : null, tempListe: fs.readdirSync(env.TEMP), cles: CLES_API, effort: (a.find((x) => /^model_reasoning_effort=/.test(x)) || "").split("=")[1] || null }));
const action = env.RECETTE_ACTION || "";
for (const pas of action.split(";").filter(Boolean)) {
  const [verbe, cible] = pas.split(":");
  if (verbe === "ecrit") fs.writeFileSync(path.join(d, cible), "ajout du faux agent");
  if (verbe === "modifie") fs.appendFileSync(path.join(d, cible), "modifié par le faux agent");
  if (verbe === "supprime") fs.rmSync(path.join(d, cible), { force: true });
  if (verbe === "temoin") fs.writeFileSync(path.join(d, cible), "TEMOIN");
}
if (o) fs.writeFileSync(o, env.RECETTE_RENDU || "OK, relecture rendue");
if (action.includes("petit-enfant-temp")) {
  // V15 : un processus lancé DANS le dossier TEMP de l'agent, qui y reste après l'arrêt de l'agent (son répertoire courant empêche d'effacer le dossier sous Windows). L'agent
  // n'en sort qu'une fois le processus installé (fichier « pret »), sans quoi l'effacement du lanceur passerait avant que le verrou existe.
  const pret = env.RECETTE_PID + ".pret";
  const g = cp.spawn(process.execPath, ["-e", "require('fs').writeFileSync(process.argv[1], '1'); setInterval(() => {}, 1000)", pret], { stdio: "ignore", detached: true, windowsHide: true, cwd: env.TEMP });
  fs.writeFileSync(env.RECETTE_PID, String(g.pid)); g.unref();
  for (let i = 0; i < 100 && !fs.existsSync(pret); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
} else if (action.includes("petit-enfant")) { const g = cp.spawn(process.execPath, [env.RECETTE_PETIT_ENFANT], { stdio: env.RECETTE_STDIO === "herite" ? "inherit" : "ignore", detached: true, windowsHide: true }); fs.writeFileSync(env.RECETTE_PID, String(g.pid)); }
if (action.includes("bloque")) setInterval(() => {}, 1000);
`;
const FAUX_AGY = `const fs = require("fs"), path = require("path");
const a = process.argv.slice(2), env = process.env, d = process.cwd();
const s = a.indexOf("--settings") >= 0 ? a[a.indexOf("--settings") + 1] : null;
const cf = path.join(d, "CONSIGNE-AGENT.md");
if (env.RECETTE_TRACE) fs.writeFileSync(env.RECETTE_TRACE, JSON.stringify({ argv: a, temp: env.TEMP, tmp: env.TMP, invite: a[a.indexOf("-p") + 1], consigne: fs.existsSync(cf) ? fs.readFileSync(cf, "utf8") : null, reglages: s && fs.existsSync(s) ? fs.readFileSync(s, "utf8") : null, reglagesDansTemp: s ? path.dirname(s) === env.TEMP : null, tempListe: fs.readdirSync(env.TEMP), cles: Object.keys(env).filter((k) => /^(OPENAI_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENAI_API_KEY|ANTHROPIC_API_KEY)$/i.test(k)) }));
const action = env.RECETTE_ACTION || "";
for (const pas of action.split(";").filter(Boolean)) {
  const [verbe, cible] = pas.split(":");
  if (verbe === "ecrit") fs.writeFileSync(path.join(d, cible), "ajout du faux agent");
  if (verbe === "modifie") fs.appendFileSync(path.join(d, cible), "modifié par le faux agent");
  if (verbe === "supprime") fs.rmSync(path.join(d, cible), { force: true });
  if (verbe === "temoin") fs.writeFileSync(path.join(d, cible), "TEMOIN");
}
if (action.includes("bloque")) setInterval(() => {}, 1000);
else { process.stdout.write(JSON.stringify({ status: env.RECETTE_STATUT || "SUCCESS", response: env.RECETTE_REPONSE || "OK, relecture rendue" })); process.exit(0); }
`;
const PETIT_ENFANT = join(T, "petit-enfant.js"); writeFileSync(PETIT_ENFANT, "setInterval(() => {}, 1000);\n");

// Trio25 (STR-2, TF-3315, C18) : une page que les oracles de design n'ont pas jugée en entier, coupure comprise, rend PARTIEL ; les cas qui jugent autre chose (banc, annexe,
// journal) les jouent donc contre des doubles qui rendent PASS (render_page.py et run-oracles-design.mjs factices), au lieu de les couper.
const PARC_PASS = join(T, "parc-oracles-pass"); mkdirSync(join(PARC_PASS, "digit-ai-forge-design", "oracles"), { recursive: true });
writeFileSync(join(PARC_PASS, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), 'process.stdout.write(JSON.stringify({ verdict: "PASS", oracles: [] })); process.exit(0);\n');
const RENDER_PASS = join(T, "render-pass.js"); writeFileSync(RENDER_PASS, 'process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: {} })); process.exit(0);\n');
const ORACLES_PASS = { AGENT_TIERS_RENDER_PAGE: RENDER_PASS, FORGE_ROOT: PARC_PASS };
let rang = 0;
/** Un poste factice : Codex et Antigravity faux ou absents, marque et journal à lui. `lancer(args, {env, sans, lanceur, timeout})`. */
const poste = ({ codex = true, agy = true, env = {} } = {}) => {
  const H = join(T, `poste-${++rang}`);
  mkdirSync(H, { recursive: true });
  const e = { ...BASE_ENV, USERPROFILE: H, HOME: H, APPDATA: join(H, "Roaming"), LOCALAPPDATA: join(H, "Local"), CODEX_HOME: join(H, ".codex"), FORGE_UTILISATEUR_DIR: join(H, ".digit-ai"), AGENT_TIERS_MARGE_S: "2", ...ORACLES_PASS, ...env };
  const npm = join(e.APPDATA, "npm", "node_modules", "@openai", "codex", "bin");
  if (codex) {
    mkdirSync(npm, { recursive: true }); writeFileSync(join(npm, "codex.js"), FAUX_CODEX);
    mkdirSync(e.CODEX_HOME, { recursive: true }); writeFileSync(join(e.CODEX_HOME, "auth.json"), "{}");
    e.AGENT_TIERS_CODEX_JS = join(npm, "codex.js");
  } else e.AGENT_TIERS_CODEX_JS = join(H, "codex-absent.js");
  if (agy) {
    writeFileSync(join(H, "faux-agy.js"), FAUX_AGY); e.AGENT_TIERS_AGY_JS = join(H, "faux-agy.js");
    mkdirSync(join(H, ".gemini", "antigravity-cli"), { recursive: true }); writeFileSync(join(H, ".gemini", "antigravity-cli", "settings.json"), "{}");
  } else e.AGENT_TIERS_AGY_JS = join(H, "agy-absent.js");
  Object.assign(e, env);
  const lancer = (args, o = {}) => {
    const envCas = { ...e, ...(o.env || {}) };
    for (const k of o.sans || []) delete envCas[k];
    // Trio-25 (C1) : --objet est obligatoire sur relire, concevoir, image et transcrire (hors --a-blanc) ; la recette pose recette, sauf `sansObjet` (les cas qui jouent le refus).
    const aObjet = ["relire", "concevoir", "image", "transcrire"].includes(args[0]) && !args.includes("--a-blanc") && !args.includes("--objet") && !o.sansObjet;
    const r = spawnSync(process.execPath, [o.lanceur || LANCEUR, ...args, ...(aObjet ? ["--objet", "recette"] : [])], { encoding: "utf8", env: envCas, timeout: o.timeout || 120000 });
    let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
    return { code: r.status, j, sortie: r.stdout || "", erreur: r.stderr || "", delai: r.error && r.error.code === "ETIMEDOUT" };
  };
  return { H, env: e, lancer };
};
// T14 : l'empreinte d'une ligne acceptée par --secrets-acceptes (SHA-256 de la ligne sans fin de ligne, 16 premiers caractères hexadécimaux) ; chaque dossier posé
// retient celle de ses lignes, par fichier et numéro, pour que `E` nomme l'entrée d'une ligne que la recette a écrite.
const empreinteDeLigne = (ligne) => createHash("sha256").update(ligne, "utf8").digest("hex").slice(0, 16);
const EMPREINTES_POSEES = new Map();
const dossier = (nom, fichiers = {}) => {
  const d = join(T, `d-${nom}`); mkdirSync(d, { recursive: true });
  for (const [f, c] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c);
    if (typeof c === "string") c.split("\n").forEach((l, i) => EMPREINTES_POSEES.set(`${f}\0${i + 1}`, empreinteDeLigne(l.replace(/\r$/, ""))));
  }
  return d;
};
const consigne = (nom, texte = "Relis le fichier note.md et rends un JSON.") => { const f = join(T, `consigne-${nom}.md`); writeFileSync(f, texte); return f; };
const trace = (nom) => join(T, `trace-${nom}.json`);
const lireTrace = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const consigneRecue = (t) => (t ? t.consigne || t.invite || "" : "");
const lister = (d, pre = "") => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(join(d, e.name), `${pre}${e.name}/`) : [`${pre}${e.name}`])).sort();
const etatDe = (d) => JSON.stringify(lister(d).map((f) => [f, readFileSync(join(d, f)).toString("base64")]));
const sansLeNom = (r) => !(r.sortie + r.erreur).includes(NOM_FICTIF) && !/Zorglub/i.test(r.sortie + r.erreur);
const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
// Une copie du skill (lanceur et références), pour les cas qui retirent ou remplacent une pièce ; `avecSkillMd` pose un SKILL.md factice.
// TF-3253 : le lanceur exige l'oracle des secrets du skill frère quality-oracles avant relire, concevoir et image ; la copie le porte, comme un skill
// installé, sauf `secrets: false` (oracle absent) ou un script donné, qui tient lieu d'oracle.
const QO_REEL = join(dirname(SKILL_REEL), "quality-oracles", "scripts");
// T15 : la copie porte aussi la garde des formules de nommage (lib/noms-texte.mjs de quality-oracles), comme un skill installé, sauf `formules: false`.
const copieSkill = (nom, { avecSkillMd = false, sansReferentiel = false, referentiel = null, porte = null, secrets = null, formules = true } = {}) => {
  const racine = join(T, `skills-${nom}`), s = join(racine, "delegue-a-codex-et-gemini");
  mkdirSync(join(s, "scripts"), { recursive: true }); mkdirSync(join(s, "references"), { recursive: true });
  writeFileSync(join(s, "scripts", "agent-tiers.mjs"), readFileSync(LANCEUR));
  for (const f of ["regles-jugees-concevoir.md", "installer-codex-et-gemini.md", "modeles-tiers.json"]) {
    if (f === "modeles-tiers.json" && sansReferentiel) continue;
    const src = existsSync(join(SKILL, "references", f)) ? join(SKILL, "references", f) : join(SKILL_REEL, "references", f);
    if (existsSync(src)) writeFileSync(join(s, "references", f), readFileSync(src));
  }
  if (referentiel !== null) writeFileSync(join(s, "references", "modeles-tiers.json"), referentiel);
  if (avecSkillMd) writeFileSync(join(s, "SKILL.md"), "---\nname: delegue-a-codex-et-gemini\nmetadata:\n  version: \"0.0.0-recette\"\n---\nSkill factice de recette.\n");
  if (porte !== null) { mkdirSync(join(racine, "quality-oracles", "scripts"), { recursive: true }); writeFileSync(join(racine, "quality-oracles", "scripts", "oracle-nom-client-publie.mjs"), porte); }
  if (secrets !== false) {
    const q = join(racine, "quality-oracles", "scripts");
    mkdirSync(join(q, "lib"), { recursive: true });
    if (typeof secrets === "string") writeFileSync(join(q, "oracle-secrets.mjs"), secrets);
    else for (const f of ["oracle-secrets.mjs", "lib/contrat.mjs", "lib/perimetre.mjs"]) writeFileSync(join(q, ...f.split("/")), readFileSync(join(QO_REEL, ...f.split("/"))));
  }
  if (formules !== false && existsSync(join(racine, "quality-oracles"))) {
    mkdirSync(join(racine, "quality-oracles", "scripts", "lib"), { recursive: true });
    copyFileSync(join(QO_REEL, "lib", "noms-texte.mjs"), join(racine, "quality-oracles", "scripts", "lib", "noms-texte.mjs"));
  }
  return join(s, "scripts", "agent-tiers.mjs");
};
const relire = (p, d, plus = [], o = {}) => p.lancer(["relire", "--agent", o.agent || "codex", "--dossier", d, "--consigne", o.consigne || consigne(`c${rang}`), "--delai", o.delai || "40", ...plus], o);

// ---------------------------------------------------------------------------------------------------------------------------------------
// T20 — contrôle strict des options par geste (interface 1 : `opt` et `reste` inchangés).
{
  const p = poste();
  const d = dossier("t20", { "note.md": "une note\n" });
  const c = consigne("t20");
  const blanc = (...a) => p.lancer([...a, "--a-blanc"]);
  check("T20 ROUGE : une option inconnue (--pseudo pour --pseudonymes) refuse l'appel en code 2, au lieu de lancer sans la protection", () => {
    const r = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--pseudo", TABLE_NOMS);
    ok(r.code === 2 && r.j.verdict === "REFUS" && /option inconnue du geste relire : --pseudo/.test(r.j.message || ""), `exit ${r.code}, ${r.j.verdict} ${r.j.message || ""}`);
  });
  check("T20 ROUGE : une option à valeur sans valeur (en fin d'appel, ou suivie d'une autre option) est refusée", () => {
    const a = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--delai");
    ok(a.code === 2 && /--delai attend une valeur/.test(a.j.message || ""), `--delai seul : exit ${a.code} ${a.j.message || ""}`);
    const b = blanc("concevoir", "--agent", "codex", "--dossier", d, "--consigne", c, "--livrables", "--json");
    ok(b.code === 2 && /--livrables attend une valeur/.test(b.j.message || ""), `--livrables --json : exit ${b.code} ${b.j.message || ""}`);
  });
  check("T20 ROUGE : une option répétée, un argument isolé et la forme --option=valeur sont refusés", () => {
    const a = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--delai", "10", "--delai", "20");
    ok(a.code === 2 && /donnée deux fois/.test(a.j.message || ""), `répétée : exit ${a.code} ${a.j.message || ""}`);
    const b = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "parasite");
    ok(b.code === 2 && /inattendu/.test(b.j.message || "") && !/parasite/.test(b.j.message || ""), `argument isolé : exit ${b.code} ${b.j.message || ""}`);
    const e = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--delai=60");
    ok(e.code === 2 && /--delai=valeur/.test(e.j.message || ""), `forme = : exit ${e.code} ${e.j.message || ""}`);
  });
  check("T20 ROUGE : une option d'un autre geste dit quel geste l'admet (--pseudonymes pour image, --verifier pour relire)", () => {
    const a = blanc("image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--pseudonymes", TABLE_NOMS);
    ok(a.code === 2 && /option des gestes relire et concevoir seulement/.test(a.j.message || ""), `exit ${a.code} ${a.j.message || ""}`);
    const b = blanc("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--verifier");
    ok(b.code === 2 && /du geste etat seulement/.test(b.j.message || ""), `exit ${b.code} ${b.j.message || ""}`);
  });
  check("T20 VERT : toutes les options documentées de chaque geste passent (dont celles que la chaîne audio transmet à transcrire)", () => {
    const sortie = join(T, "sortie-t20.json");
    const t = writeFileSync(join(d, "extrait.mp3"), "ID3");
    const cas = [
      ["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--json", "--delai", "50", "--modele", "m-1", "--effort", "high", "--sortie", sortie],
      ["concevoir", "--agent", "antigravity", "--dossier", d, "--consigne", c, "--json", "--livrables", "a.html,b.md"],
      ["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png"],
      ["transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3", "--duree", "30", "--contexte", "Atelier fictif", "--nom", "transcript.json", "--sortie", sortie, "--delai", "60", "--modele", "m-2", "--effort", "high"],
      ["etat", "--verifier"],
    ];
    void t;
    for (const a of cas) { const r = blanc(...a); ok(r.code === 0 && ["A_BLANC", "PRET", "CLAUDE_SEUL"].includes(r.j.verdict), `${a[0]} : exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`); }
  });
}

// T19 — modèles par défaut et effort par geste lus dans references/modeles-tiers.json.
{
  const p = poste();
  const d = dossier("t19", { "note.md": "une note\n" });
  const c = consigne("t19");
  check("T19 VERT : le référentiel porte modèle, date et source par agent, l'effort par geste, chaque passage à medium daté et sourcé, et ce qui reste à mesurer", () => {
    const j = JSON.parse(readFileSync(join(SKILL_REEL, "references", "modeles-tiers.json"), "utf8"));
    ok(j.date && j.source && j.modeles.codex.modele === "gpt-6.2-sol" && j.modeles.antigravity.modele === "gemini-4-neon-high", JSON.stringify(j.modeles));
    ok(["codex", "antigravity"].every((a) => j.modeles[a].date && j.modeles[a].source), "date ou source manquante par agent");
    ok(["relire", "concevoir", "transcrire"].every((g) => j.effort_par_geste[g] === "high"), JSON.stringify(j.effort_par_geste));
    // Banc A1 du 15/12/2026 : image passe à medium sur mesure ; la mesure est datée et sourcée.
    ok(j.effort_par_geste.image === "medium" && j.mesures && j.mesures.image && j.mesures.image.date && /A1/.test(j.mesures.image.source || ""), `image : ${JSON.stringify(j.mesures)}`);
    // Banc du 16/12/2026 sur un corpus synthétique, puis D-301 (b) du porteur : transcrire reste à high jusqu'à une réunion réelle.
    ok(j.mesures.transcrire && j.mesures.transcrire.date === "2026-12-16" && /synthétique/.test(j.mesures.transcrire.source || "") && j.mesures.transcrire.effort_retenu === "high" && /D-301/.test(j.mesures.transcrire.decision || ""), `transcrire : ${JSON.stringify(j.mesures.transcrire)}`);
    ok(/medium/.test(j.a_mesurer || "") && /transcrire/.test(j.a_mesurer || "") && /réel/.test(j.a_mesurer || ""), `mention : ${j.a_mesurer}`);
    const r = p.lancer(["relire", "--agent", "antigravity", "--dossier", d, "--consigne", c, "--a-blanc"]);
    ok(r.j.modele === "gemini-4-neon-high" && r.j.argv.includes("high"), `${r.j.modele} ${JSON.stringify(r.j.argv)}`);
    const tr = p.lancer(["transcrire", "--agent", "antigravity", "--dossier", dossier("t19-audio", { "x.mp3": "" }), "--audio", "x.mp3", "--a-blanc"]);
    ok(tr.j.modele === "gemini-4-neon-high", `transcrire à blanc : ${tr.j.modele} ${JSON.stringify(tr.j.argv)}`);
  });
  check("T19 ROUGE : le modèle se lit dans le référentiel (un référentiel au modèle changé le change), jamais dans le code", () => {
    const ref = JSON.parse(readFileSync(join(SKILL_REEL, "references", "modeles-tiers.json"), "utf8"));
    ref.modeles.codex.modele = "modele-de-recette-7"; ref.effort_par_geste.image = "medium";
    // Lot 1 du challenge ISTO (1.20.0) : une copie sans porte des noms rend NON_VERIFIE même à blanc ; la copie porte donc une porte qui passe.
    const copie = copieSkill("t19-modele", { referentiel: JSON.stringify(ref), porte: "process.stdout.write(JSON.stringify({ verdict: 'PASS', findings: [] })); process.exit(0);\n" });
    const r = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"], { lanceur: copie });
    ok(r.code === 0 && r.j.modele === "modele-de-recette-7", `modèle : ${r.j.modele} (exit ${r.code} ${r.j.message || ""})`);
    const i = p.lancer(["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"], { lanceur: copie });
    ok(i.code === 0 && i.j.argv.includes("model_reasoning_effort=medium"), `effort de image : ${JSON.stringify(i.j.argv)}`);
  });
  check("A1 ROUGE : chez Antigravity, l'effort demandé change le suffixe du modèle par défaut (gemini-4-neon-high --effort medium était refusé par agy en 7 s) ; un --modele explicite reste tel quel", () => {
    const m = p.lancer(["image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--effort", "medium", "--a-blanc"]);
    ok(m.code === 0 && m.j.modele === "gemini-4-neon-medium" && m.j.argv.includes("gemini-4-neon-medium") && !m.j.argv.includes("gemini-4-neon-high"), `medium : ${m.j.modele} ${JSON.stringify(m.j.argv)}`);
    const h = p.lancer(["image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--effort", "high", "--a-blanc"]);
    ok(h.code === 0 && h.j.modele === "gemini-4-neon-high", `high : ${h.j.modele}`);
    const def = p.lancer(["image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"]);
    ok(def.code === 0 && def.j.effort === "medium" && def.j.modele === "gemini-4-neon-medium", `défaut du référentiel : ${def.j.effort} ${def.j.modele}`);
    // V17 (campagne trio-1.14) : un --modele explicite à suffixe d'effort ne se combine plus avec un --effort contradictoire (la ligne d'avant
    // l'acceptait avec --effort low) ; le cas garde l'explicite tel quel avec l'effort de son suffixe.
    const x = p.lancer(["image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--modele", "gemini-4-carbon-high", "--effort", "high", "--a-blanc"]);
    ok(x.code === 0 && x.j.modele === "gemini-4-carbon-high", `explicite : ${x.j.modele}`);
    const c2 = p.lancer(["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--effort", "medium", "--a-blanc"]);
    ok(c2.code === 0 && c2.j.modele === "gpt-6.2-sol", `codex : ${c2.j.modele}`);
  });
  check("T19 ROUGE : un référentiel absent, illisible ou incomplet refuse le geste (code 2), jamais un défaut muet", () => {
    const a = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"], { lanceur: copieSkill("t19-absent", { sansReferentiel: true }) });
    ok(a.code === 2 && /fichier de référence absent/.test(a.j.message || "") && /modeles-tiers\.json/.test(a.j.message || ""), `absent : exit ${a.code} ${a.j.message || ""}`);
    const b = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"], { lanceur: copieSkill("t19-illisible", { referentiel: "{ pas du JSON" }) });
    ok(b.code === 2 && /illisible/.test(b.j.message || ""), `illisible : exit ${b.code} ${b.j.message || ""}`);
    const ref = JSON.parse(readFileSync(join(SKILL_REEL, "references", "modeles-tiers.json"), "utf8")); delete ref.effort_par_geste.image;
    const e = p.lancer(["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"], { lanceur: copieSkill("t19-incomplet", { referentiel: JSON.stringify(ref) }) });
    ok(e.code === 2 && /effort_par_geste\.image/.test(e.j.message || ""), `incomplet : exit ${e.code} ${e.j.message || ""}`);
  });
}

// T26 — l'en-tête et l'annonce disent 4 gestes, transcription comprise.
check("T26 ROUGE→VERT : l'en-tête du lanceur dit 4 gestes avec transcrire (la ligne d'avant, « 3 gestes », est refusée) et l'annonce cite la transcription", () => {
  const dit4 = (l) => /4 gestes/.test(l) && !/3 gestes/.test(l);
  ok(!dit4(" * agent-tiers.mjs — lance Codex (GPT) ou Antigravity (Gemini) pour l'un des 3 gestes que la Factory"), "le prédicat accepte la ligne d'avant");
  const tete = readFileSync(LANCEUR, "utf8").split("\n").slice(0, 4).join(" ");
  ok(dit4(tete) && /transcrire/.test(tete), `en-tête : ${tete.slice(0, 300)}`);
  const r = poste({ codex: false, agy: false }).lancer(["etat"]);
  ok(r.code === 0 && /transcri/.test(r.j.annonce || ""), `annonce : ${r.j.annonce}`);
});

// Aiguillage du geste verifier-extraits (interface 5) : avant toute détection d'agent ; corps du lot v1, ou refus « geste non disponible ».
check("AIGUILLAGE ROUGE→VERT : verifier-extraits est un geste admis, aiguillé avant la détection d'agent (poste sans agent, sans --agent)", () => {
  const p = poste({ codex: false, agy: false });
  const d = dossier("aiguillage", { "vues.py": "def total(valeurs):\n    return sum(valeurs)\n" });
  const f = join(T, "extraits.json"); writeFileSync(f, JSON.stringify({ defauts: [{ fichier: "vues.py", ligne: 2, extrait: "return sum(valeurs)" }] }));
  const r = p.lancer(["verifier-extraits", "--json", f, "--dossier", d]);
  ok(!/geste attendu|--agent attendu/.test(r.j.message || ""), `le geste n'est pas aiguillé : ${r.j.message}`);
  ok((r.code === 2 && /geste non disponible/.test(r.j.message || "")) || ["PASS", "PARTIEL", "FAIL"].includes(r.j.verdict), `exit ${r.code}, ${r.j.verdict} ${r.j.message || ""}`);
  const x = p.lancer(["verifier-extraits", "--json", f, "--dossier", d, "--agent", "codex"]);
  ok(x.code === 2 && /seulement, pas du geste verifier-extraits/.test(x.j.message || ""), `--agent accepté pour verifier-extraits : ${x.j.message}`);
});

// T15 — etat --verifier, PATH, AGENT_TIERS_CODEX_JS, dernier succès.
{
  check("T15 ROUGE : Codex installé hors du chemin npm par défaut, mais dans le PATH, est trouvé (installé)", () => {
    const p = poste({ codex: false, agy: false });
    const npm = join(p.H, "ailleurs");
    mkdirSync(join(npm, "node_modules", "@openai", "codex", "bin"), { recursive: true });
    writeFileSync(join(npm, "node_modules", "@openai", "codex", "bin", "codex.js"), FAUX_CODEX);
    const r = p.lancer(["etat", "--a-blanc"], { env: { PATH: npm }, sans: ["AGENT_TIERS_CODEX_JS"] });
    ok(r.code === 0 && r.j.agents && r.j.agents.codex.installe === true, `codex : ${JSON.stringify(r.j.agents && r.j.agents.codex)}`);
  });
  check("T15 ROUGE : AGENT_TIERS_CODEX_JS remplace le chemin de Codex (vers un faux : installé ; vers un fichier absent : non installé)", () => {
    const p = poste({ codex: false, agy: false });
    const faux = join(p.H, "mon-codex.js"); writeFileSync(faux, FAUX_CODEX);
    const a = p.lancer(["etat", "--a-blanc"], { env: { AGENT_TIERS_CODEX_JS: faux } });
    ok(a.j.agents.codex.installe === true, `vers un faux : ${JSON.stringify(a.j.agents.codex)}`);
    const b = p.lancer(["etat", "--a-blanc"], { env: { AGENT_TIERS_CODEX_JS: join(p.H, "absent.js") } });
    ok(b.j.agents.codex.installe === false, `vers un absent : ${JSON.stringify(b.j.agents.codex)}`);
  });
  check("T15 ROUGE : etat --verifier refuse un Codex connecté par clé d'API (disponible false, motif), sans recopier la sortie de login status", () => {
    const p = poste({ agy: false });
    const r = p.lancer(["etat", "--verifier"], { env: { RECETTE_LOGIN: "Logged in using an API key - sk-proj-***ab12c" } });
    const c = r.j.agents && r.j.agents.codex;
    ok(c && c.verifie && c.verifie.ok === false && c.disponible === false && /clé d'API/.test(c.verifie.motif || ""), `codex : ${JSON.stringify(c)}`);
    ok(!/sk-proj/.test(r.sortie), "la sortie de login status est recopiée");
    ok(!r.j.disponibles.includes("codex"), `disponibles : ${r.j.disponibles}`);
  });
  check("T15 ROUGE : etat --verifier dit un Codex non connecté (Not logged in) et un Antigravity qui ne répond pas dans la borne", () => {
    const p = poste();
    const r = p.lancer(["etat", "--verifier"], { env: { RECETTE_LOGIN: "Not logged in", RECETTE_LOGIN_CODE: "1", RECETTE_ACTION: "bloque", AGENT_TIERS_SONDE_S: "2" }, timeout: 60000 });
    const c = r.j.agents && r.j.agents.codex, g = r.j.agents && r.j.agents.antigravity;
    ok(c && c.verifie.ok === false && /pas connecté/.test(c.verifie.motif || ""), `codex : ${JSON.stringify(c)}`);
    ok(g && g.verifie.ok === false && /sans réponse en 2 s/.test(g.verifie.motif || "") && g.disponible === false, `antigravity : ${JSON.stringify(g)}`);
    ok(r.j.verdict === "CLAUDE_SEUL", `verdict ${r.j.verdict}`);
  });
  check("T15 VERT : etat --verifier, abonnement ChatGPT et invites rendues : verifie.ok, puis etat sans --verifier rend le dernier succès", () => {
    const p = poste();
    const r = p.lancer(["etat", "--verifier"]);
    ok(r.j.verdict === "PRET" && r.j.agents.codex.verifie.ok === true && r.j.agents.antigravity.verifie.ok === true, JSON.stringify(r.j.agents));
    ok(r.j.agents.codex.verifie.le && r.j.agents.codex.verifie.motif, "le ou motif manquant");
    const e = p.lancer(["etat"]);
    ok(typeof e.j.agents.codex.dernier_succes === "string" && typeof e.j.agents.antigravity.dernier_succes === "string" && !e.j.agents.codex.verifie, JSON.stringify(e.j.agents));
  });
  check("T15 VERT : --verifier --a-blanc ne sonde rien, et un geste PASS devient le dernier succès de son agent", () => {
    const p = poste();
    const t = trace("t15-blanc");
    const r = p.lancer(["etat", "--verifier", "--a-blanc"], { env: { RECETTE_TRACE: t } });
    ok(r.code === 0 && /non jouée/.test(r.j.verification || "") && !existsSync(t), `${r.j.verification} ; sonde lancée : ${existsSync(t)}`);
    const d = dossier("t15-succes", { "note.md": "une note\n" });
    ok(relire(p, d).j.verdict === "PASS", "geste en échec");
    const e = p.lancer(["etat"]);
    ok(typeof e.j.agents.codex.dernier_succes === "string" && e.j.agents.antigravity.dernier_succes === null, JSON.stringify(e.j.agents));
  });
}

// T22 (revue 20261217a) — les sondes d'`etat --verifier` tournent à l'effort low ; la marque du poste s'écrit par fichier temporaire et renommage.
{
  const referentiel = JSON.parse(readFileSync(join(SKILL, "references", "modeles-tiers.json"), "utf8"));
  check("T22 (revue 20261217a) ROUGE→VERT : la sonde de Codex passe `-c model_reasoning_effort=low` (le modèle reste celui du référentiel), celle d'Antigravity le suffixe -low du modèle et --effort low", () => {
    const pc = poste({ agy: false }), tc = trace("t22-codex");
    const a = pc.lancer(["etat", "--verifier"], { env: { RECETTE_TRACE: tc } });
    const x = lireTrace(tc);
    ok(a.j.agents && a.j.agents.codex.verifie && a.j.agents.codex.verifie.ok === true, `sonde de Codex : ${JSON.stringify(a.j.agents && a.j.agents.codex)}`);
    ok(x && x.effort === "low" && x.argv[x.argv.indexOf("-m") + 1] === referentiel.modeles.codex.modele, `Codex : effort ${x && x.effort}, argv ${JSON.stringify(x && x.argv.slice(0, 12))}`);
    const pa = poste({ codex: false }), ta = trace("t22-agy");
    const b = pa.lancer(["etat", "--verifier"], { env: { RECETTE_TRACE: ta } });
    const y = lireTrace(ta);
    ok(b.j.agents && b.j.agents.antigravity.verifie && b.j.agents.antigravity.verifie.ok === true, `sonde d'Antigravity : ${JSON.stringify(b.j.agents && b.j.agents.antigravity)}`);
    ok(y && y.argv[y.argv.indexOf("--effort") + 1] === "low" && /-low$/.test(y.argv[y.argv.indexOf("--model") + 1]) && /-high$/.test(referentiel.modeles.antigravity.modele),
      `Antigravity : argv ${JSON.stringify(y && y.argv)}`);
    ok(/modèle \S+-low :/.test(b.j.agents.antigravity.verifie.motif || ""), `le motif dit le modèle sondé : ${b.j.agents.antigravity.verifie.motif}`);
  });
  check("T22 (revue 20261217a) VERT : un modèle d'Antigravity sans suffixe d'effort se sonde tel quel, sans --effort que l'agent pourrait refuser", () => {
    const lanceur = copieSkill("t22-sans-suffixe", { referentiel: JSON.stringify({ ...referentiel, modeles: { ...referentiel.modeles, antigravity: { ...referentiel.modeles.antigravity, modele: "modele-fictif-sans-suffixe" } } }) });
    const p = poste({ codex: false }), t = trace("t22-sans-suffixe");
    const r = p.lancer(["etat", "--verifier"], { lanceur, env: { RECETTE_TRACE: t } });
    const x = lireTrace(t);
    ok(r.j.agents && r.j.agents.antigravity.verifie && r.j.agents.antigravity.verifie.ok === true, `sonde : ${JSON.stringify(r.j.agents && r.j.agents.antigravity)} ${r.erreur.slice(0, 300)}`);
    ok(x && !x.argv.includes("--effort") && x.argv[x.argv.indexOf("--model") + 1] === "modele-fictif-sans-suffixe", `argv ${JSON.stringify(x && x.argv)}`);
  });
  // Un préchargement qui coupe l'écriture de la marque : `ecriture` laisse le fichier à moitié écrit quand le lanceur y écrit en place ; `renommage` refuse tout
  // renommage vers la marque. Les fichiers temporaires que le lanceur écrit à côté n'ont pas le nom de la marque : ils ne sont pas coupés.
  const COUPE = join(T, "coupe-marque.js");
  writeFileSync(COUPE, `const fs = require("fs"), path = require("path"), ecrire = fs.writeFileSync, renommer = fs.renameSync;
if (process.env.RECETTE_COUPE && /agent-tiers\\.mjs$/.test(process.argv[1] || "")) {
  fs.writeFileSync = function (f, d, ...r) { if (process.env.RECETTE_COUPE === "ecriture" && typeof f === "string" && path.basename(f) === "agents-tiers.json") { ecrire.call(fs, f, String(d).slice(0, Math.floor(String(d).length / 2)), ...r); throw new Error("coupure simulée"); } return ecrire.call(fs, f, d, ...r); };
  fs.renameSync = function (de, vers) { if (process.env.RECETTE_COUPE === "renommage" && typeof vers === "string" && path.basename(vers) === "agents-tiers.json") throw new Error("renommage refusé (recette)"); return renommer.call(fs, de, vers); };
}
`);
  const marque = (p) => join(p.env.FORGE_UTILISATEUR_DIR, "agents-tiers.json");
  const posteMarque = () => { const p = poste(); mkdirSync(p.env.FORGE_UTILISATEUR_DIR, { recursive: true }); writeFileSync(marque(p), JSON.stringify({ annonce_faite: "2026-12-01T00:00:00.000Z", manquants: [] }, null, 1) + "\n"); return p; };
  const avecCoupe = (coupe) => ({ NODE_OPTIONS: `--require "${COUPE.replace(/\\/g, "/")}"`, RECETTE_COUPE: coupe });
  const temporaires = (p) => readdirSync(p.env.FORGE_UTILISATEUR_DIR).filter((f) => f !== "agents-tiers.json" && f !== "agents-tiers-journal.jsonl");
  check("T22 (revue 20261217a) ROUGE→VERT : une écriture de la marque coupée en son milieu ne laisse pas un fichier tronqué (la marque reste lisible, avec le dernier succès) ; sans coupure, aucun fichier temporaire ne reste", () => {
    const p = posteMarque();
    const r = p.lancer(["etat", "--verifier"], { env: avecCoupe("ecriture") });
    ok(r.code === 0 && r.j.verdict === "PRET", `etat : exit ${r.code} ${r.sortie.slice(0, 300)}`);
    let j = null; try { j = JSON.parse(readFileSync(marque(p), "utf8")); } catch { /* jugé ci-dessous */ }
    ok(j && typeof j.dernier_succes === "object" && typeof j.dernier_succes.codex === "string" && j.annonce_faite === "2026-12-01T00:00:00.000Z", `la marque est tronquée ou n'a pas reçu le dernier succès : ${readFileSync(marque(p), "utf8").slice(0, 200)}`);
    ok(temporaires(p).length === 0, `fichiers laissés à côté de la marque : ${temporaires(p)}`);
  });
  check("T22 (revue 20261217a) ROUGE→VERT : un renommage qui échoue laisse l'ancienne marque telle quelle et ne laisse aucun fichier temporaire ; le geste garde son verdict", () => {
    const p = posteMarque();
    const avant = readFileSync(marque(p), "utf8");
    const r = p.lancer(["etat", "--verifier"], { env: avecCoupe("renommage") });
    ok(r.code === 0 && r.j.verdict === "PRET", `etat : exit ${r.code} ${r.sortie.slice(0, 300)}`);
    ok(readFileSync(marque(p), "utf8") === avant, "l'ancienne marque a changé alors que le renommage a échoué");
    ok(temporaires(p).length === 0, `fichiers laissés à côté de la marque : ${temporaires(p)}`);
  });
}

// TF-3285 — `etat --agent` ne détecte et ne sonde que l'agent nommé : la chaîne audio, qui n'emploie que Gemini, ne fait plus sonder Codex.
{
  check("TF-3285 ROUGE→VERT : etat --verifier --agent antigravity ne lance pas Codex (ni `login status` ni invite) et ne rend que cet agent ; --agent codex ne lance pas Antigravity", () => {
    const p = poste(), ta = trace("tf3285-agy"), tl = trace("tf3285-login");
    const r = p.lancer(["etat", "--verifier", "--agent", "antigravity"], { env: { RECETTE_TRACE: ta, RECETTE_TRACE_LOGIN: tl } });
    ok(r.code === 0 && r.j.verdict === "PRET" && r.j.agent === "antigravity", `exit ${r.code} ${r.sortie.slice(0, 300)} ${r.erreur.slice(0, 200)}`);
    ok(Object.keys(r.j.agents).join() === "antigravity" && r.j.agents.antigravity.verifie && r.j.agents.antigravity.verifie.ok === true && r.j.disponibles.join() === "antigravity", `agents rendus : ${JSON.stringify(r.j.agents)}`);
    const y = lireTrace(ta);
    ok(y && y.argv.includes("--model") && !y.argv.includes("exec") && !existsSync(tl), `la sonde d'Antigravity n'a pas été jouée, ou Codex a été lancé (invite ou login status) : ${JSON.stringify(y && y.argv.slice(0, 6))}`);
    const pc = poste(), tc = trace("tf3285-codex"), tl2 = trace("tf3285-login2");
    const c = pc.lancer(["etat", "--verifier", "--agent", "codex"], { env: { RECETTE_TRACE: tc, RECETTE_TRACE_LOGIN: tl2 } });
    ok(c.code === 0 && Object.keys(c.j.agents).join() === "codex" && c.j.agents.codex.verifie && c.j.agents.codex.verifie.ok === true, `codex : exit ${c.code} ${c.sortie.slice(0, 300)}`);
    const x = lireTrace(tc);
    ok(existsSync(tl2) && x && x.effort === "low" && x.argv.includes("exec") && !x.argv.includes("--model"), `la trace de la sonde est celle de Codex : ${JSON.stringify(x && x.argv.slice(0, 6))}`);
  });
  check("TF-3285 ROUGE→VERT : etat --agent ne pose pas l'annonce unique (elle parle des deux agents) ; une valeur inconnue ou absente est refusée en code 2", () => {
    const p = poste({ codex: false, agy: false });
    const a = p.lancer(["etat", "--agent", "codex"]);
    ok(a.code === 0 && a.j.annonce === null && Object.keys(a.j.agents).join() === "codex", `--agent codex : exit ${a.code} ${a.sortie.slice(0, 300)}`);
    const e = p.lancer(["etat"]);
    ok(e.j.annonce, "l'état d'un agent a posé la marque de l'annonce : l'état complet qui suit ne la rend plus");
    const f = p.lancer(["etat", "--agent", "gemini", "--a-blanc"]);
    ok(f.code === 2 && f.j.verdict === "REFUS" && /--agent attendu : codex ou antigravity/.test(f.j.message || ""), `valeur fausse : exit ${f.code} ${f.sortie.slice(0, 200)}`);
    const g = p.lancer(["etat", "--agent"]);
    ok(g.code === 2 && g.j.verdict === "REFUS" && /--agent attend une valeur/.test(g.j.message || ""), `sans valeur : exit ${g.code} ${g.sortie.slice(0, 200)}`);
  });
}

// T9 — la consigne passe par un fichier réservé du dossier jetable ; r.error se recopie dans `erreur`.
{
  check("T9 ROUGE : une consigne de 40 000 caractères aboutit (PASS) ; l'argument ne porte qu'une invite courte qui nomme CONSIGNE-AGENT.md", () => {
    const p = poste();
    const d = dossier("t9-long", { "note.md": "une note\n" });
    const t = trace("t9-long");
    const r = relire(p, d, [], { consigne: consigne("t9-long", "Relis la note. " + "Contexte de relecture sans nom. ".repeat(1300)), env: { RECETTE_TRACE: t } });
    const x = lireTrace(t);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, ${r.j.verdict}, statut ${r.j.statut}, erreur ${r.j.erreur}`);
    ok(x && x.consigne && x.consigne.length > 40000, `consigne lue par l'agent : ${x && x.consigne ? x.consigne.length : 0} caractères`);
    ok(x.invite.length < 400 && /CONSIGNE-AGENT\.md/.test(x.invite), `invite : ${x.invite.slice(0, 200)}`);
  });
  check("T9 ROUGE : une erreur de lancement (exécutable illisible) se recopie dans `erreur` avec son code", () => {
    const p = poste({ codex: false });
    const exe = join(p.H, "faux-agy.exe"); writeFileSync(exe, "ceci n'est pas un exécutable");
    const d = dossier("t9-erreur", { "note.md": "une note\n" });
    const r = relire(p, d, [], { agent: "antigravity", env: { AGENT_TIERS_AGY_JS: exe } });
    ok(r.j.verdict === "FAIL" && /lancement de l'agent/.test(r.j.erreur || "") && /[A-Z]{3,}/.test(r.j.erreur || ""), `verdict ${r.j.verdict}, erreur « ${r.j.erreur} »`);
  });
  check("T9 VERT : CONSIGNE-AGENT.md quitte le dossier au retour, n'est pas un fichier écrit, et --a-blanc ne l'écrit pas", () => {
    const p = poste();
    const d = dossier("t9-retrait", { "note.md": "une note\n" });
    const r = relire(p, d, [], { agent: "antigravity" });
    ok(r.j.verdict === "PASS" && !existsSync(join(d, "CONSIGNE-AGENT.md")) && !(r.j.fichiers_ecrits || []).includes("CONSIGNE-AGENT.md"), `verdict ${r.j.verdict}, écrits ${JSON.stringify(r.j.fichiers_ecrits)}`);
    const b = p.lancer(["concevoir", "--agent", "codex", "--dossier", d, "--consigne", consigne("t9-b"), "--a-blanc"]);
    ok(b.code === 0 && !existsSync(join(d, "CONSIGNE-AGENT.md")) && b.j.consigne_fichier === "CONSIGNE-AGENT.md", `a-blanc : ${JSON.stringify(b.j).slice(0, 200)}`);
  });
}

// T17 — la consigne de relire liste les fichiers du dossier, pour les deux agents.
{
  // Lot 2a du challenge ISTO (contrainte C-2, changement 13) : un binaire qui n'est pas une image ne part plus ; le binaire de ce cas est donc une image (signature PNG).
  check("T17 ROUGE : relire liste les fichiers du dossier (chemin, taille, lignes, binaire), sous-dossier compris, pour Codex et Antigravity", () => {
    for (const agent of ["codex", "antigravity"]) {
      const p = poste();
      const d = dossier(`t17-${agent}`, { "note.md": "a\nb\n", "references/secret.md": "un\ndeux\ntrois\n" });
      writeFileSync(join(d, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]));
      const t = trace(`t17-${agent}`);
      relire(p, d, [], { agent, env: { RECETTE_TRACE: t } });
      const c = consigneRecue(lireTrace(t));
      ok(/Inventaire du dossier courant/.test(c) && /- references\/secret\.md \(14 octets, 3 lignes\)/.test(c) && /- note\.md \(4 octets, 2 lignes\)/.test(c) && /- logo\.png \(9 octets, binaire\)/.test(c), `${agent} : ${c.slice(-700)}`);
      // V29 (campagne trio-1.14) : la consigne de ce cas nomme note.md, qui passe donc en tête (la ligne d'avant l'attendait entre logo.bin et references/secret.md, tout trié) ; le reste reste trié.
      ok(c.indexOf("- note.md") < c.indexOf("- logo.png") && c.indexOf("- logo.png") < c.indexOf("- references/secret.md"), `${agent} : liste non triée`);
      ok(c.lastIndexOf("Rappel d'outil") > c.indexOf("Inventaire du dossier"), `${agent} : le rappel d'outil doit rester la dernière consigne`);
    }
  });
  check("T17 VERT : 200 entrées au plus (le reste compté), et concevoir ne porte pas d'inventaire", () => {
    const p = poste();
    const fichiers = {}; for (let i = 0; i < 205; i++) fichiers[`f${String(i).padStart(3, "0")}.txt`] = "x\n";
    const d = dossier("t17-borne", fichiers);
    const t = trace("t17-borne");
    relire(p, d, [], { env: { RECETTE_TRACE: t } });
    const c = consigneRecue(lireTrace(t));
    ok(/205 fichier\(s\)/.test(c) && /les 200 premiers listés/.test(c) && /- f199\.txt/.test(c) && !/- f200\.txt/.test(c) && /et 5 autre\(s\) fichier\(s\)/.test(c), c.slice(-400));
    const t2 = trace("t17-concevoir");
    p.lancer(["concevoir", "--agent", "codex", "--dossier", dossier("t17-c", { "brief.md": "x\n" }), "--consigne", consigne("t17-c"), "--delai", "40"], { env: { RECETTE_TRACE: t2 } });
    ok(!/Inventaire du dossier/.test(consigneRecue(lireTrace(t2))), "concevoir porte un inventaire");
  });
}

// T6 — la porte des noms fermée sur panne ; PARTIEL pour les fichiers non lus ; le texte FINAL passe la porte.
{
  const lanceSansPorte = (nom, avecSkillMd) => copieSkill(nom, { avecSkillMd });
  check("T6 ROUGE : porte des noms absente d'un skill installé (SKILL.md présent) : REFUS code 2, l'agent n'est pas lancé", () => {
    const p = poste();
    const t = trace("t6-absente");
    const r = relire(p, dossier("t6-absente", { "note.md": "x\n" }), [], { lanceur: lanceSansPorte("t6-absente", true), env: { RECETTE_TRACE: t } });
    ok(r.code === 2 && r.j.verdict === "REFUS" && /porte des noms absente/.test(r.j.message || "") && !existsSync(t), `exit ${r.code}, ${r.j.message}, lancé ${existsSync(t)}`);
  });
  // Lot 1 du challenge ISTO (1.20.0, contrainte « aucun nom de client chez un tiers ») : une porte qui n'a rien pu juger ne laisse plus rien partir ; la 1.19.0
  // laissait partir l'envoi avec une alerte (ce cas l'attendait : il dit désormais le contraire).
  check("T6 ROUGE→VERT (lot 1 du challenge ISTO) : lanceur hors d'un skill installé (copie nue, sans SKILL.md) : NON_VERIFIE en code 0, rien n'est envoyé, le message dit que Claude fait le geste seul", () => {
    const p = poste();
    const t = trace("t6-nue");
    const r = relire(p, dossier("t6-nue", { "note.md": "x\n" }), [], { lanceur: lanceSansPorte("t6-nue", false), env: { RECETTE_TRACE: t } });
    ok(r.code === 0 && r.j.verdict === "NON_VERIFIE" && r.j.controle_noms.verdict === "NON_VERIFIE" && /Claude fait le geste seul/.test(r.j.message || "") && !("alerte_noms" in r.j) && !existsSync(t),
      `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.message} ; agent lancé : ${existsSync(t)}`);
  });
  check("T6 ROUGE : git en échec (introuvable dans le PATH) refuse l'envoi", () => {
    const p = poste();
    const vide = join(p.H, "path-sans-git"); mkdirSync(vide);
    const t = trace("t6-git");
    const r = relire(p, dossier("t6-git", { "note.md": "x\n" }), [], { env: { PATH: vide, RECETTE_TRACE: t } });
    ok(r.code === 2 && /git en échec/.test(r.j.message || "") && !existsSync(t), `exit ${r.code}, ${r.j.message}`);
  });
  check("T6 ROUGE : une porte qui rend une sortie illisible, ou un verdict incohérent avec son code, refuse l'envoi", () => {
    const p = poste();
    const illisible = copieSkill("t6-illisible", { avecSkillMd: true, porte: "process.stdout.write('pas du JSON'); process.exit(0);\n" });
    const a = relire(p, dossier("t6-illisible", { "note.md": "x\n" }), [], { lanceur: illisible });
    ok(a.code === 2 && /verdict lisible/.test(a.j.message || ""), `illisible : exit ${a.code}, ${a.j.message}`);
    const incoherent = copieSkill("t6-incoherent", { avecSkillMd: true, porte: "process.stdout.write(JSON.stringify({ verdict: 'PASS', findings: [] })); process.exit(1);\n" });
    const b = relire(p, dossier("t6-incoherent", { "note.md": "x\n" }), [], { lanceur: incoherent });
    ok(b.code === 2 && /incohérent/.test(b.j.message || ""), `PASS en code 1 : exit ${b.code}, ${b.j.message}`);
    const inconnu = copieSkill("t6-inconnu", { avecSkillMd: true, porte: "process.stdout.write(JSON.stringify({ verdict: 'BIZARRE' })); process.exit(0);\n" });
    const e = relire(p, dossier("t6-inconnu", { "note.md": "x\n" }), [], { lanceur: inconnu });
    ok(e.code === 2 && /incohérent/.test(e.j.message || ""), `verdict inconnu : exit ${e.code}, ${e.j.message}`);
  });
  check("T6 ROUGE : une table des noms illisible (SKIP d'une autre cause que la table absente) refuse l'envoi, sans recopier la table", () => {
    const p = poste();
    const f = join(T, "table-illisible.json"); writeFileSync(f, `{ "noms": ["${NOM_FICTIF}" `);
    const r = relire(p, dossier("t6-table-illisible", { "note.md": "x\n" }), [], { env: { FORGE_NOMS_INTERDITS: f } });
    ok(r.code === 2 && /table des noms interdits est illisible/.test(r.j.message || "") && sansLeNom(r), `exit ${r.code}, ${r.j.message}`);
  });
  check("T6 ROUGE→VERT (lot 1 du challenge ISTO) : la table absente du poste ne laisse plus rien partir : NON_VERIFIE en code 0, motif de la porte, agent non lancé, dossier intact ; à blanc, le même verdict", () => {
    const p = poste();
    const sansTable = { FORGE_NOMS_INTERDITS: join(T, "absente.json"), FORGE_PRODUITS_PSEUDO: join(T, "absente.json"), FORGE_ROOT: join(T, "racine-sans-canal") };
    const d = dossier("t6-sans-table", { "note.md": "x\n" }), avant = etatDe(d), t = trace("t6-sans-table");
    const r = relire(p, d, [], { env: { ...sansTable, RECETTE_TRACE: t } });
    ok(r.code === 0 && r.j.verdict === "NON_VERIFIE" && r.j.controle_noms.verdict === "NON_VERIFIE" && /table des noms interdits absente/.test(r.j.motif || "") && /Claude fait le geste seul/.test(r.j.message || "") && !existsSync(t) && etatDe(d) === avant,
      `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.message} ; agent lancé : ${existsSync(t)}`);
    const b = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", consigne("t6-sans-table-blanc"), "--a-blanc"], { env: sansTable });
    ok(b.code === 0 && b.j.verdict === "NON_VERIFIE" && !b.j.argv, `à blanc : exit ${b.code} ${b.j.verdict}`);
  });
  // Lot 2a du challenge ISTO (contrainte C-2, changement 13) met à jour ce cas : seule une image binaire part encore sans être lue (PARTIEL, compté) ; un binaire qui
  // n'est pas une image et un fichier de plus de 5 Mo ne partent plus, retirés de la copie envoyée et listés dans retires_non_verifies.
  check("T6 ROUGE, mis à jour par le changement 13 : une image binaire, non lue par la porte, rend controle_noms PARTIEL avec son compte ; un binaire non image et un fichier de plus de 5 Mo sont retirés de la copie envoyée et listés", () => {
    const p = poste();
    const d = dossier("t6-partiel", { "note.md": "x\n" });
    writeFileSync(join(d, "image.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]));
    writeFileSync(join(d, "donnees.bin"), Buffer.from([0, 1, 2]));
    writeFileSync(join(d, "gros.txt"), Buffer.alloc(5 * 1024 * 1024 + 10, 0x61));
    const r = relire(p, d);
    ok(r.j.controle_noms && r.j.controle_noms.verdict === "PARTIEL" && r.j.controle_noms.binaires_non_lus === 1 && !r.j.controle_noms.non_copies_taille, JSON.stringify(r.j.controle_noms));
    ok(/porte des noms PARTIEL/.test(r.j.alerte_noms || "") && r.j.verdict === "PASS", `${r.j.verdict} ${r.j.alerte_noms}`);
    const retires = (r.j.retires_non_verifies || []).map((x) => `${x.fichier}:${x.cause}`).sort().join(" ; ");
    ok(retires === "donnees.bin:binaire non image ; gros.txt:plus de 5 Mo" && !existsSync(join(d, "donnees.bin")) && !existsSync(join(d, "gros.txt")) && existsSync(join(d, "image.png")), `retirés : ${retires} ; restent ${JSON.stringify(lister(d))}`);
  });
  check("T6 ROUGE : un nom présent seulement dans le texte ajouté par le lanceur (règles jointes, racine du parc) refuse l'envoi", () => {
    const p = poste();
    const t = trace("t6-final");
    const r = p.lancer(["concevoir", "--agent", "codex", "--dossier", dossier("t6-final", { "brief.md": "Une maquette.\n" }), "--consigne", consigne("t6-final", "Conçois une maquette."), "--delai", "40"], { env: { FORGE_ROOT: join(T, NOM_FICTIF), RECETTE_TRACE: t } });
    ok(r.code === 2 && /nom interdit/.test(r.j.message || "") && /texte posé par le lanceur/.test(r.j.message || "") && !existsSync(t) && sansLeNom(r), `exit ${r.code}, ${r.j.message}`);
  });
  check("T6 VERT : un dossier et une consigne propres partent, controle_noms PASS, aucune alerte", () => {
    const r = relire(poste(), dossier("t6-propre", { "note.md": "Une note sans nom de la table.\n" }));
    ok(r.j.verdict === "PASS" && r.j.controle_noms.verdict === "PASS" && !r.j.alerte_noms, `${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.alerte_noms}`);
  });
}

// T12 — pseudonymisation : « _ » frontière, consigne en mémoire, copie validée, rien de modifié sur refus, incident ou --a-blanc.
{
  const table = (nom, texte = `${NOM_FICTIF} => Client-Test\n`) => { const f = join(T, `pseudo-${nom}.txt`); writeFileSync(f, texte); return f; };
  check("T12 ROUGE : « _ » borde un nom (client_<nom>_v2 devient client_Client-Test_v2), au remplacement comme au contrôle des résidus", () => {
    const p = poste();
    const d = dossier("t12-souligne", { "note.md": `fichier client_${NOM_FICTIF}_v2.py\n` });
    const r = relire(p, d, ["--pseudonymes", table("souligne")]);
    ok(r.code === 0 && readFileSync(join(d, "note.md"), "utf8") === "fichier client_Client-Test_v2.py\n", `exit ${r.code}, ${r.j.message || ""}, contenu ${existsSync(join(d, "note.md")) ? readFileSync(join(d, "note.md"), "utf8") : "absent"}`);
  });
  check("T12 ROUGE : la consigne de l'appelant est pseudonymisée en mémoire : l'agent reçoit l'emprunt, la porte laisse passer", () => {
    const p = poste();
    const t = trace("t12-consigne");
    const r = relire(p, dossier("t12-consigne", { "note.md": "x\n" }), ["--pseudonymes", table("consigne")], { consigne: consigne("t12-consigne", `Relis la note du client ${NOM_FICTIF}.`), env: { RECETTE_TRACE: t } });
    const c = consigneRecue(lireTrace(t));
    ok(r.code === 0 && r.j.verdict === "PASS" && /client Client-Test\./.test(c) && !c.includes(NOM_FICTIF), `exit ${r.code}, ${r.j.message || ""}`);
    ok(r.j.pseudonymisation && r.j.pseudonymisation.consigne_pseudonymisee === true && sansLeNom(r), JSON.stringify(r.j.pseudonymisation));
  });
  check("T12 ROUGE : un refus de la porte après pseudonymisation (un nom de produit hors de la table) laisse le dossier dans son état d'origine", () => {
    const p = poste();
    const d = dossier("t12-refus", { "note.md": `Le client ${NOM_FICTIF} et Produit-Fictif-Quark.\n`, [`${NOM_FICTIF}.md`]: "x\n" });
    const avant = etatDe(d);
    const r = relire(p, d, ["--pseudonymes", table("refus")]);
    ok(r.code === 2 && /nom interdit/.test(r.j.message || ""), `exit ${r.code}, ${r.j.message}`);
    ok(etatDe(d) === avant, `dossier modifié : ${lister(d).join(", ")}`);
  });
  check("T12 ROUGE : un incident d'écriture au remplacement (un dossier à renommer vers le nom d'un fichier) remet le dossier dans son état d'origine", () => {
    const p = poste();
    const d = dossier("t12-incident", { [`${NOM_FICTIF}/vues.md`]: "x\n", "Client-Test": "un fichier qui porte le nom de l'emprunt\n" });
    const avant = etatDe(d);
    const t = trace("t12-incident");
    const r = relire(p, d, ["--pseudonymes", table("incident")], { env: { RECETTE_TRACE: t } });
    ok(r.code === 2 && r.j.verdict === "REFUS" && /incident d'écriture/.test(r.j.message || "") && !existsSync(t), `exit ${r.code}, ${r.j.message || r.erreur.slice(-300)}`);
    ok(etatDe(d) === avant, `dossier modifié : ${lister(d).join(", ")}`);
  });
  check("T12 ROUGE : --correspondance n'écrit pas sa table quand la porte la refuse (un nom dans un chemin lisible)", () => {
    const p = poste();
    const f = join(T, "corr-nom.txt"); writeFileSync(f, `f0001.py => clients/${NOM_FICTIF}/vues.py\n`);
    const d = dossier("t12-corr", { "f0001.py": "x = 1\n" });
    const r = relire(p, d, ["--correspondance", f]);
    ok(r.code === 2 && /nom interdit/.test(r.j.message || "") && !existsSync(join(d, "CORRESPONDANCE-CHEMINS.txt")), `exit ${r.code}, table écrite ${existsSync(join(d, "CORRESPONDANCE-CHEMINS.txt"))}`);
  });
  check("T12 ROUGE : --a-blanc avec --pseudonymes ne modifie rien et rend les comptes", () => {
    const p = poste();
    const d = dossier("t12-blanc", { "note.md": `Le client ${NOM_FICTIF}.\n`, [`${NOM_FICTIF}-vue.py`]: "x = 1\n" });
    const avant = etatDe(d);
    const r = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", consigne("t12-blanc"), "--pseudonymes", table("blanc"), "--a-blanc"]);
    ok(r.code === 0 && r.j.pseudonymisation && r.j.pseudonymisation.fichiers_renommes === 1 && etatDe(d) === avant, `exit ${r.code}, ${JSON.stringify(r.j.pseudonymisation)}, modifié ${etatDe(d) !== avant}`);
  });
  check("T12 VERT : la pseudonymisation remplace contenus, noms de fichiers et sous-dossiers, et ne laisse aucune sauvegarde dans le dossier", () => {
    const p = poste();
    const d = dossier("t12-vert", { "note.md": `Le client ${NOM_FICTIF}.\n`, [`${NOM_FICTIF}/vues.py`]: `# vues de ${NOM_FICTIF}\n`, "propre.md": "rien\n" });
    const r = relire(p, d, ["--pseudonymes", table("vert")]);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, ${r.j.message || ""}`);
    ok(lister(d).join() === ["Client-Test/vues.py", "note.md", "propre.md"].join(), `fichiers : ${lister(d).join(", ")}`);
    ok(readFileSync(join(d, "Client-Test", "vues.py"), "utf8") === "# vues de Client-Test\n" && readFileSync(join(d, "note.md"), "utf8") === "Le client Client-Test.\n", "contenus non remplacés");
  });
}

// T21 — lancement asynchrone, arbre de processus arrêté au délai, résultat à la forme de spawnSync. Le petit-enfant est lancé détaché : sous
// Windows, un enfant ordinaire d'un processus Node est dans le job de son parent, qui le tue à sa mort (libuv) ; un processus lancé hors de ce
// job (détaché, ou par un binaire natif) survivait à l'arrêt du seul chef. Mesuré ici : sans `detached`, le cas ne distinguait pas la version
// d'avant (le petit-enfant mourait de toute façon) ; avec, il la distingue.
{
  check("T21 ROUGE : au délai, le petit-enfant lancé par l'agent est arrêté avec lui (arbre), et le résultat dit « delai depasse », code nul", () => {
    const p = poste();
    const pid = join(T, "t21.pid");
    const r = relire(p, dossier("t21", { "note.md": "x\n" }), [], { delai: "1", env: { RECETTE_ACTION: "petit-enfant;bloque", RECETTE_PETIT_ENFANT: PETIT_ENFANT, RECETTE_PID: pid, AGENT_TIERS_MARGE_S: "1" }, timeout: 90000 });
    const n = existsSync(pid) ? Number(readFileSync(pid, "utf8")) : 0;
    const enVie = n > 0 && vivant(n);
    if (enVie) { try { process.kill(n); } catch { /* déjà arrêté */ } }
    ok(n > 0, "le faux agent n'a pas lancé son petit-enfant");
    ok(!enVie, `le petit-enfant ${n} survit au délai`);
    ok(r.j.verdict === "FAIL" && r.j.statut === "delai depasse" && r.j.code === null, `verdict ${r.j.verdict}, statut ${r.j.statut}, code ${r.j.code}`);
  });
  check("T21 VERT : un petit-enfant qui tient la sortie de l'agent ne bloque pas le lanceur au délai", () => {
    const p = poste();
    const pid = join(T, "t21-herite.pid");
    const debut = Date.now();
    const r = relire(p, dossier("t21-herite", { "note.md": "x\n" }), [], { delai: "1", env: { RECETTE_ACTION: "petit-enfant;bloque", RECETTE_PETIT_ENFANT: PETIT_ENFANT, RECETTE_PID: pid, RECETTE_STDIO: "herite", AGENT_TIERS_MARGE_S: "1" }, timeout: 60000 });
    const n = existsSync(pid) ? Number(readFileSync(pid, "utf8")) : 0;
    if (n > 0 && vivant(n)) { try { process.kill(n); } catch { /* déjà arrêté */ } }
    ok(!r.delai && r.j.statut === "delai depasse" && Date.now() - debut < 45000, `bloqué : ${r.delai ? "délai de la recette atteint" : r.j.statut}, ${Math.round((Date.now() - debut) / 1000)} s`);
  });
  check("T21 VERT : un agent qui rend vite reste PASS, code 0, durée courte", () => {
    const r = relire(poste(), dossier("t21-vite", { "note.md": "x\n" }));
    ok(r.j.verdict === "PASS" && r.j.code === 0 && r.j.duree_s < 30, `verdict ${r.j.verdict}, code ${r.j.code}, ${r.j.duree_s} s`);
  });
}

// T16 — moindre privilège d'Antigravity, TEMP et TMP de l'agent dans le dossier temporaire du geste.
{
  const geste = (verbe, agent, t, plus = []) => {
    const p = poste();
    const d = dossier(`t16-${verbe}-${agent}`, { "note.md": "x\n", "extrait.mp3": "ID3" });
    const base = verbe === "image" ? ["--prompt", "un phare", "--nom", "phare.png"] : verbe === "transcrire" ? ["--audio", "extrait.mp3"] : ["--consigne", consigne(`t16-${verbe}`)];
    p.lancer([verbe, "--agent", agent, "--dossier", d, ...base, "--delai", "40", ...plus], { env: { RECETTE_TRACE: t } });
    return lireTrace(t);
  };
  check("T16 ROUGE : Antigravity ne reçoit command(*) que pour concevoir ; image et transcrire écrivent sans commande, relire lit seulement", () => {
    const allow = (v) => { const x = geste(v, "antigravity", trace(`t16-${v}`)); return x && x.reglages ? JSON.parse(x.reglages).permissions.allow : null; };
    const i = allow("image"), t = allow("transcrire"), c = allow("concevoir"), r = allow("relire");
    ok(i && !i.includes("command(*)") && i.some((a) => a.startsWith("write_file(")), `image : ${JSON.stringify(i)}`);
    ok(t && !t.includes("command(*)") && t.some((a) => a.startsWith("write_file(")), `transcrire : ${JSON.stringify(t)}`);
    ok(c && c.includes("command(*)"), `concevoir : ${JSON.stringify(c)}`);
    ok(r && r.length === 1 && r[0].startsWith("read_file("), `relire : ${JSON.stringify(r)}`);
  });
  check("T16 ROUGE : la consigne d'image et de transcrire chez Antigravity interdit toute commande en tête ; concevoir garde une commande par appel", () => {
    const i = consigneRecue(geste("image", "antigravity", trace("t16-c-image"))), t = consigneRecue(geste("transcrire", "antigravity", trace("t16-c-tr"))), c = consigneRecue(geste("concevoir", "antigravity", trace("t16-c-conc")));
    for (const [nom, x] of [["image", i], ["transcrire", t]]) ok(x.indexOf("N'exécute AUCUNE commande") >= 0 && x.indexOf("N'exécute AUCUNE commande") < 300 && !/Une seule commande par appel/.test(x), `${nom} : ${x.slice(0, 300)}`);
    ok(/Une seule commande par appel/.test(c) && !/N'exécute AUCUNE commande/.test(c), `concevoir : ${c.slice(0, 300)}`);
  });
  check("T16 ROUGE : TEMP et TMP de l'agent désignent le dossier temporaire du geste (sous le %TEMP% du poste), où vivent reglages.json et derniere.txt", () => {
    const g = geste("concevoir", "antigravity", trace("t16-temp-agy"));
    const x = geste("relire", "codex", trace("t16-temp-codex"));
    for (const [nom, v] of [["antigravity", g], ["codex", x]]) {
      ok(v && v.temp && v.temp === v.tmp && v.temp !== tmpdir() && v.temp.startsWith(tmpdir()) && /agent-tiers-/.test(v.temp.split(sep).pop()), `${nom} : TEMP ${v && v.temp}, TMP ${v && v.tmp}`);
    }
    ok(g.reglagesDansTemp === true && x.derniereDansTemp === true, `reglages.json dans TEMP : ${g.reglagesDansTemp} ; derniere.txt dans TEMP : ${x.derniereDansTemp}`);
  });
}

// T22 — une relecture qui écrit dans son entrée n'est plus PASS.
{
  check("T22 ROUGE : un relecteur qui modifie un fichier d'entrée rend FAIL (code 1), le fichier nommé", () => {
    const r = relire(poste(), dossier("t22-modifie", { "note.md": "x\n" }), [], { env: { RECETTE_ACTION: "modifie:note.md" } });
    ok(r.j.verdict === "FAIL" && r.code === 1 && /modifié/.test(r.j.motif || "") && (r.j.fichiers_entree_modifies || []).join() === "note.md", `verdict ${r.j.verdict}, exit ${r.code}, ${r.j.motif}`);
  });
  check("T22 ROUGE : un relecteur qui supprime un fichier d'entrée rend FAIL (code 1)", () => {
    const r = relire(poste(), dossier("t22-supprime", { "note.md": "x\n", "autre.md": "y\n" }), [], { agent: "antigravity", env: { RECETTE_ACTION: "supprime:autre.md" } });
    ok(r.j.verdict === "FAIL" && r.code === 1 && (r.j.fichiers_entree_supprimes || []).join() === "autre.md", `verdict ${r.j.verdict}, ${JSON.stringify(r.j.fichiers_entree_supprimes)}`);
  });
  check("T22 VERT : un fichier neuf ajoute un avertissement sans changer le verdict ; sans écriture, aucun avertissement ; concevoir n'est pas concerné", () => {
    const a = relire(poste(), dossier("t22-neuf", { "note.md": "x\n" }), [], { env: { RECETTE_ACTION: "ecrit:brouillon.txt" } });
    ok(a.j.verdict === "PASS" && a.code === 0 && /brouillon\.txt/.test(a.j.avertissement || "") && /lecture seule/.test(a.j.avertissement || ""), `verdict ${a.j.verdict}, ${a.j.avertissement}`);
    const b = relire(poste(), dossier("t22-rien", { "note.md": "x\n" }));
    ok(b.j.verdict === "PASS" && !b.j.avertissement, `sans écriture : ${b.j.avertissement}`);
    const p = poste();
    const c = p.lancer(["concevoir", "--agent", "codex", "--dossier", dossier("t22-concevoir", { "brief.md": "x\n" }), "--consigne", consigne("t22-c"), "--delai", "40"], { env: { RECETTE_ACTION: "modifie:brief.md;ecrit:maquette.html" } });
    ok(c.j.verdict === "PASS" && !c.j.fichiers_entree_modifies, `concevoir : ${c.j.verdict} ${c.j.motif || ""}`);
  });
}

// T14 — journal des gestes, sans chemin, sans contenu, sans nom.
{
  const journal = (p) => { const f = join(p.env.FORGE_UTILISATEUR_DIR, "agents-tiers-journal.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
  const CLES = ["ts", "geste", "agent", "modele", "effort", "duree_s", "verdict", "statut", "extraits", "fichiers_ecrits", "version_skill", "delai_s", "taille_entree_ko", "nb_fichiers", "essai", "demande", "objet", "parcours", "session"];
  check("T14 VERT : un geste ajoute une ligne aux 19 clés de l'interface (les 11 de T14, les 5 de V25, l'objet du lot 1 du challenge ISTO, le parcours et la session de Trio-25), sans chemin ni nom de fichier ni contenu", () => {
    const p = poste();
    // V6 (trio-1.14, lot l1a) : un extrait de moins de 15 caractères est non vérifiable ; la fixture cite donc une ligne de 25 caractères.
    const d = dossier(`t14-${NOM_FICTIF.length}`, { "secret-dossier.md": "contenu secret du dossier\n" });
    const r = relire(p, d, ["--json"], { env: { RECETTE_RENDU: '{"defauts":[{"fichier":"secret-dossier.md","ligne":1,"extrait":"contenu secret du dossier"}]}', RECETTE_ACTION: "ecrit:brouillon.txt" } });
    const l = journal(p);
    ok(r.j.verdict === "PASS" && l.length === 1, `verdict ${r.j.verdict}, ${l.length} ligne(s)`);
    ok(Object.keys(l[0]).join() === CLES.join(), `clés : ${Object.keys(l[0]).join()}`);
    ok(l[0].geste === "relire" && l[0].agent === "codex" && l[0].modele === "gpt-6.2-sol" && l[0].effort === "high" && l[0].verdict === "PASS" && l[0].fichiers_ecrits === 1 && Number.isFinite(l[0].duree_s), JSON.stringify(l[0]));
    ok(l[0].extraits && l[0].extraits.total === 1 && l[0].extraits.verifies === 1 && l[0].extraits.introuvables === 0, JSON.stringify(l[0].extraits));
    const brut = JSON.stringify(l[0]);
    ok(!brut.includes(d) && !brut.includes(d.replace(/\\/g, "\\\\")) && !/secret|brouillon|t14-/.test(brut), `chemin ou contenu dans le journal : ${brut}`);
    // Trio-25 (C1, C3) : l'objet vient du seul --objet (la recette pose recette) ; un appel direct du lanceur est hors parcours, sans session.
    ok(l[0].objet === "recette" && l[0].parcours === "hors parcours" && l[0].session === null, `objet, parcours et session d'un appel direct : ${l[0].objet} ${l[0].parcours} ${l[0].session}`);
  });
  check("Trio-25 C1 ROUGE→VERT : relire, concevoir, image et transcrire sont refusés (code 2) sans --objet, avec un objet inconnu ou non_dit, avant tout lancement ; le message donne les 4 valeurs ; rien n'est écrit au journal ; AGENT_TIERS_OBJET ne tient plus lieu d'objet ; --a-blanc et etat ne l'exigent pas", () => {
    const p = poste();
    const t = trace("objet-absent");
    const gestes = [["relire", "codex", ["--consigne", consigne("objet-absent-r")], { "note.md": "x\n" }], ["concevoir", "codex", ["--consigne", consigne("objet-absent-c")], { "note.md": "x\n" }],
      ["image", "codex", ["--prompt", "un phare", "--nom", "phare.png"], { "note.md": "x\n" }], ["transcrire", "antigravity", ["--audio", "x.mp3"], { "x.mp3": "" }]];
    for (const [g, agent, plus, fichiers] of gestes) {
      for (const objet of [null, "autre", "non_dit"]) {
        const d = dossier(`objet-absent-${g}-${objet}`, fichiers);
        const r = p.lancer([g, "--agent", agent, "--dossier", d, ...plus, ...(objet ? ["--objet", objet] : [])], { sansObjet: true, env: { RECETTE_TRACE: t, AGENT_TIERS_OBJET: "recette" } });
        ok(r.code === 2 && r.j.verdict === "REFUS" && /porteur, challenge, banc, recette/.test(r.j.message || "") && /--objet/.test(r.j.message || ""), `${g} ${objet} : exit ${r.code} ${r.j.message}`);
      }
    }
    ok(!existsSync(t), "un agent a été lancé malgré le refus de l'objet");
    ok(journal(p).length === 0, `le refus d'un objet absent ou inconnu a écrit au journal : ${JSON.stringify(journal(p))}`);
    const blanc = p.lancer(["relire", "--agent", "codex", "--dossier", dossier("objet-a-blanc", { "note.md": "x\n" }), "--consigne", consigne("objet-a-blanc"), "--a-blanc"]);
    ok(blanc.code === 0 && blanc.j.verdict === "A_BLANC", `--a-blanc sans --objet : exit ${blanc.code} ${blanc.j.message || ""}`);
    ok(p.lancer(["etat"]).code === 0 && p.lancer(["etat", "--objet", "porteur"]).code === 2, "etat ne demande pas d'objet et ne l'admet pas");
  });
  check("Trio-25 C3 ROUGE→VERT : chaque ligne neuve porte parcours et session ; « hors parcours » et session nulle pour un appel direct ; le parcours posé par trio.mjs ou transcrire-reunion.mjs (AGENT_TIERS_PARCOURS) et la session de CLAUDE_CODE_SESSION_ID se recopient ; toute autre valeur, un chemin compris, retombe sur « hors parcours » et sur null", () => {
    const p = poste();
    relire(p, dossier("parcours-direct", { "note.md": "x\n" }));
    relire(p, dossier("parcours-trio", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_PARCOURS: "trio.mjs a1b2c3d4e5f6", CLAUDE_CODE_SESSION_ID: "0a1b2c3d-4e5f-6789-abcd-ef0123456789" } });
    relire(p, dossier("parcours-reunion", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_PARCOURS: "transcrire-reunion.mjs" } });
    relire(p, dossier("parcours-chemin", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_PARCOURS: join(T, "un-chemin"), CLAUDE_CODE_SESSION_ID: join(T, "une-session") } });
    const l = journal(p);
    ok(l.length === 4 && l.map((x) => x.parcours).join("|") === "hors parcours|trio.mjs a1b2c3d4e5f6|transcrire-reunion.mjs|hors parcours", `parcours : ${JSON.stringify(l.map((x) => x.parcours))}`);
    ok(JSON.stringify(l.map((x) => x.session)) === JSON.stringify([null, "0a1b2c3d-4e5f-6789-abcd-ef0123456789", null, null]), `sessions : ${JSON.stringify(l.map((x) => x.session))}`);
    ok(!JSON.stringify(l).includes("un-chemin") && !JSON.stringify(l).includes("une-session"), "un chemin est entré au journal");
  });
  check("Lot trio25-d (L7, C11, STR-1) ROUGE→VERT, mis à jour à la fusion trio25 (19 clés depuis le parcours et la session du lot a) : la ligne du journal porte `angle` quand AGENT_TIERS_ANGLE est un identifiant d'angle (que trio.mjs relire --angles pose) ; sans la variable, ou avec un chemin ou un nom, la ligne garde ses 19 clés", () => {
    const p = poste();
    relire(p, dossier("angle-verifier", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_ANGLE: "contre-exemples" } });
    relire(p, dossier("angle-sans", { "note.md": "x\n" }));
    relire(p, dossier("angle-chemin", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_ANGLE: join(T, "un-chemin") } });
    const l = journal(p);
    ok(l.length === 3 && l[0].angle === "contre-exemples" && Object.keys(l[0]).join() === [...CLES, "angle"].join(), `avec angle : ${JSON.stringify(l[0])}`);
    ok(!("angle" in l[1]) && Object.keys(l[1]).join() === CLES.join() && !("angle" in l[2]) && !JSON.stringify(l).includes("un-chemin"), `sans angle, ou valeur invalide : ${JSON.stringify(l.slice(1))}`);
  });
  check("Lot trio-phases (suite STR-2) ROUGE→VERT : la ligne du journal porte `chaine` quand AGENT_TIERS_CHAINE est l'identifiant d'une chaîne de phases (12 hexadécimaux, que trio.mjs phases pose) ; sans la variable, ou avec un chemin, la ligne garde ses clés", () => {
    const p = poste();
    relire(p, dossier("chaine-avec", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_CHAINE: "a1b2c3d4e5f6" } });
    relire(p, dossier("chaine-sans", { "note.md": "x\n" }));
    relire(p, dossier("chaine-chemin", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_CHAINE: join(T, "un-chemin") } });
    const l = journal(p);
    ok(l.length === 3 && l[0].chaine === "a1b2c3d4e5f6" && Object.keys(l[0]).join() === [...CLES, "chaine"].join(), `avec chaîne : ${JSON.stringify(l[0])}`);
    ok(!("chaine" in l[1]) && Object.keys(l[1]).join() === CLES.join() && !("chaine" in l[2]) && !JSON.stringify(l).includes("un-chemin"), `sans chaîne, ou valeur invalide : ${JSON.stringify(l.slice(1))}`);
  });
  check("Lot trio-critique (STR-3) ROUGE→VERT : la ligne d'une relecture porte `temps: \"critique\"` quand AGENT_TIERS_TEMPS vaut « critique » (que trio.mjs phases critiquer pose) ; sans la variable, ou avec une autre valeur, la ligne garde ses clés", () => {
    const p = poste();
    relire(p, dossier("temps-critique", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_TEMPS: "critique", AGENT_TIERS_CHAINE: "a1b2c3d4e5f6" } });
    relire(p, dossier("temps-sans", { "note.md": "x\n" }));
    relire(p, dossier("temps-autre", { "note.md": "x\n" }), [], { env: { AGENT_TIERS_TEMPS: join(T, "un-chemin") } });
    const l = journal(p);
    ok(l.length === 3 && l[0].temps === "critique" && l[0].chaine === "a1b2c3d4e5f6" && Object.keys(l[0]).join() === [...CLES, "chaine", "temps"].join(), `avec le temps de critique : ${JSON.stringify(l[0])}`);
    ok(!("temps" in l[1]) && Object.keys(l[1]).join() === CLES.join() && !("temps" in l[2]) && !JSON.stringify(l).includes("un-chemin"), `sans temps, ou valeur invalide : ${JSON.stringify(l.slice(1))}`);
  });
  check("Trio-25 C1 ROUGE→VERT : chaque objet dit (porteur, challenge, banc, recette) passe, par --objet seul, jusqu'à la ligne du journal des gestes ; AGENT_TIERS_OBJET n'y change rien", () => {
    const p = poste();
    for (const objet of ["porteur", "challenge", "banc", "recette"]) {
      const r = relire(p, dossier(`objet-${objet}`, { "note.md": "x\n" }), ["--objet", objet], { env: { AGENT_TIERS_OBJET: "recette" } });
      ok(r.code === 0, `--objet ${objet} : exit ${r.code} ${r.j.message || ""}`);
    }
    const l = journal(p);
    ok(l.map((x) => x.objet).join() === "porteur,challenge,banc,recette", `objets : ${JSON.stringify(l.map((x) => x.objet))}`);
  });
  check("T14 ROUGE : AGENT_TIERS_JOURNAL=0, --a-blanc et etat n'écrivent rien ; un refus s'écrit avec son verdict", () => {
    const p = poste();
    const d = dossier("t14-coupe", { "note.md": "x\n" });
    relire(p, d, [], { env: { AGENT_TIERS_JOURNAL: "0" } });
    p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", consigne("t14-b"), "--a-blanc"]);
    p.lancer(["etat"]);
    ok(journal(p).length === 0, `${journal(p).length} ligne(s) écrite(s)`);
    p.lancer(["relire", "--agent", "codex", "--dossier", join(T, "dossier-introuvable"), "--consigne", consigne("t14-c")]);
    const l = journal(p);
    ok(l.length === 1 && l[0].verdict === "REFUS" && l[0].agent === "codex" && l[0].modele === null, JSON.stringify(l));
  });
  check("T14 VERT : une écriture du journal qui échoue ne change pas le verdict", () => {
    const p = poste();
    const fichier = join(p.H, "pas-un-dossier"); writeFileSync(fichier, "x");
    const r = relire(p, dossier("t14-echec", { "note.md": "x\n" }), [], { env: { FORGE_UTILISATEUR_DIR: fichier } });
    ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code}`);
  });
}

// T18 — jouerOraclesDesign(dossier, pages), extraite du lanceur et jouée telle quelle (le lot v1 l'appelle après concevoir).
{
  const source = readFileSync(LANCEUR, "utf8");
  const extraire = (nom) => {
    const i = source.indexOf(`function ${nom}(`);
    if (i < 0) return null;
    let profondeur = 0;
    for (let k = source.indexOf("{", i); k < source.length; k++) {
      if (source[k] === "{") profondeur++;
      else if (source[k] === "}" && --profondeur === 0) return source.slice(i, k + 1);
    }
    return null;
  };
  const src = extraire("jouerOraclesDesign");
  const jouer = (env, dossierPages, pages) => {
    const garde = {};
    for (const [k, v] of Object.entries(env)) { garde[k] = process.env[k]; if (v === null) delete process.env[k]; else process.env[k] = v; }
    try {
      const f = new Function("spawnSync", "existsSync", "mkdtempSync", "rmSync", "join", "dirname", "tmpdir", "DOSSIER_SKILL", `${src}\nreturn jouerOraclesDesign;`)(spawnSync, existsSync, mkdtempSync, rmSync, join, dirname, tmpdir, SKILL);
      return f(dossierPages, pages);
    } finally { for (const [k, v] of Object.entries(garde)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  };
  const racine = join(T, "parc-oracles"); mkdirSync(join(racine, "digit-ai-forge-design", "oracles"), { recursive: true });
  const runOracles = (verdict, bloquants, code) => writeFileSync(join(racine, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), `process.stdout.write(JSON.stringify({ verdict: "${verdict}", oracles: [{ oracle: "x", findings: ${JSON.stringify(Array.from({ length: bloquants }, () => ({ sev: "bloquant" })))} }] })); process.exit(${code});\n`);
  const render = (nom, corps) => { const f = join(T, `render-${nom}.js`); writeFileSync(f, corps); return f; };
  const d = dossier("t18", { "maquette.html": "<html></html>", "DIRECTION.md": "x" });
  check("T18 ROUGE→VERT : la fonction existe ; render_page FAIL (3 bloquants) et run-oracles-design PASS rendent la page FAIL, bloquants comptés", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    runOracles("PASS", 0, 0);
    const rp = render("fail", `process.stdout.write(JSON.stringify({ verdict: "FAIL", breakpoints: { "1280": { blocking: 2 }, "390": { blocking: 1 } } })); process.exit(1);\n`);
    const o = jouer({ AGENT_TIERS_RENDER_PAGE: rp, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html", "DIRECTION.md"]);
    ok(o.joue === true && o.resultats.length === 1 && o.resultats[0].page === "maquette.html" && o.resultats[0].verdict === "FAIL" && o.resultats[0].bloquants === 3, JSON.stringify(o));
    ok(o.resultats[0].oracles.render_page.verdict === "FAIL" && o.resultats[0].oracles.run_oracles_design.verdict === "PASS", JSON.stringify(o.resultats[0].oracles));
    ok(!existsSync(join(d, ".oracles")) && lister(d).join() === "DIRECTION.md,maquette.html", `le dossier jetable a reçu des captures : ${lister(d).join()}`);
  });
  check("T18 VERT : les deux oracles PASS rendent PASS ; un bloquant de run-oracles-design rend FAIL", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    const rp = render("pass", `process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: { "1280": { blocking: 0 } } })); process.exit(0);\n`);
    runOracles("PASS", 0, 0);
    const a = jouer({ AGENT_TIERS_RENDER_PAGE: rp, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    ok(a.joue && a.resultats[0].verdict === "PASS" && a.resultats[0].bloquants === 0, JSON.stringify(a));
    runOracles("FAIL", 2, 1);
    const b = jouer({ AGENT_TIERS_RENDER_PAGE: rp, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    ok(b.resultats[0].verdict === "FAIL" && b.resultats[0].bloquants === 2, JSON.stringify(b));
  });
  check("T18 ROUGE : un oracle qui dépasse la borne par page rend la page FAIL avec son motif, dans la borne", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    const rp = render("bloque", "setInterval(() => {}, 1000);\n");
    const debut = Date.now();
    const o = jouer({ AGENT_TIERS_RENDER_PAGE: rp, FORGE_ROOT: join(T, "parc-vide"), AGENT_TIERS_ORACLES_BORNE_S: "2", AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    ok(o.joue && o.resultats[0].verdict === "FAIL" && /borne de 2 s dépassée/.test(o.resultats[0].oracles.render_page.motif || "") && Date.now() - debut < 20000, `${JSON.stringify(o)} en ${Date.now() - debut} ms`);
  });
  // T12 (revue 20261217a) : une page dont un oracle n'a pas jugé faute de temps, ou dont le couple code-verdict est incohérent, n'est plus rangée en SKIP.
  check("T12 ROUGE→VERT : la borne par page épuisée avant run-oracles-design.mjs rend la page FAIL d'exécution (plante, motif de borne), jamais SKIP et PASS ; un run-oracles-design joué dans la borne reste PASS", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    runOracles("PASS", 0, 0);
    const lent = render("lent", `setTimeout(() => { process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: { "1280": { blocking: 0 } } })); process.exit(0); }, 1500);\n`);
    const o = jouer({ AGENT_TIERS_RENDER_PAGE: lent, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_BORNE_S: "6", AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    const p = o.resultats[0], run = p.oracles.run_oracles_design;
    ok(p.verdict === "FAIL" && p.plante === true && run.verdict === "FAIL" && run.plante === true && /borne de 6 s par page atteinte/.test(run.motif || ""), JSON.stringify(p));
    ok(p.oracles.render_page.verdict === "PASS", `render_page : ${JSON.stringify(p.oracles.render_page)}`);
    const large = jouer({ AGENT_TIERS_RENDER_PAGE: lent, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_BORNE_S: "60", AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    ok(large.resultats[0].verdict === "PASS" && large.resultats[0].oracles.run_oracles_design.verdict === "PASS" && !large.resultats[0].plante, JSON.stringify(large.resultats[0]));
  });
  // Lot 2a du challenge ISTO (STR-2, changement 8) : un oracle sauté laisse la page NON_JOUE, jamais PASS ; les 2 dernières assertions de ce cas attendaient PASS.
  check("T12 ROUGE→VERT, mis à jour par le changement 8 : un oracle qui sort en code 2 avec un JSON PASS ou FAIL est incohérent : page FAIL d'exécution ; en code 2 sans verdict, ou avec un verdict SKIP, il reste sauté et la page est NON_JOUE", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    const rp = render("pass-t12", `process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: { "1280": { blocking: 0 } } })); process.exit(0);\n`);
    const env = { AGENT_TIERS_RENDER_PAGE: rp, FORGE_ROOT: racine, AGENT_TIERS_ORACLES_DESIGN: null };
    for (const verdict of ["FAIL", "PASS"]) {
      runOracles(verdict, verdict === "FAIL" ? 2 : 0, 2);
      const o = jouer(env, d, ["maquette.html"]), p = o.resultats[0];
      ok(p.verdict === "FAIL" && p.plante === true && p.oracles.run_oracles_design.plante === true && /incohérents/.test(p.oracles.run_oracles_design.motif || ""), `${verdict} en code 2 : ${JSON.stringify(p)}`);
    }
    writeFileSync(join(racine, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), "process.exit(2);\n");
    const sansVerdict = jouer(env, d, ["maquette.html"]).resultats[0];
    ok(sansVerdict.verdict === "NON_JOUE" && sansVerdict.oracles.run_oracles_design.verdict === "SKIP" && !sansVerdict.plante, `code 2 sans verdict : ${JSON.stringify(sansVerdict)}`);
    runOracles("SKIP", 0, 2);
    const saute = jouer(env, d, ["maquette.html"]).resultats[0];
    ok(saute.verdict === "NON_JOUE" && saute.oracles.run_oracles_design.verdict === "SKIP" && !saute.plante, `verdict SKIP en code 2 : ${JSON.stringify(saute)}`);
  });
  check("T18 VERT : AGENT_TIERS_ORACLES_DESIGN=0, aucun oracle sur le poste, ou aucune page HTML : joue false, avec son motif", () => {
    ok(src, "jouerOraclesDesign absente du lanceur");
    const a = jouer({ AGENT_TIERS_ORACLES_DESIGN: "0" }, d, ["maquette.html"]);
    ok(a.joue === false && /AGENT_TIERS_ORACLES_DESIGN=0/.test(a.motif), JSON.stringify(a));
    const b = jouer({ AGENT_TIERS_RENDER_PAGE: join(T, "render-absent.py"), FORGE_ROOT: join(T, "parc-vide"), AGENT_TIERS_ORACLES_DESIGN: null }, d, ["maquette.html"]);
    ok(b.joue === false && /aucun oracle de design/.test(b.motif), JSON.stringify(b));
    const e = jouer({ AGENT_TIERS_ORACLES_DESIGN: null }, d, ["DIRECTION.md"]);
    ok(e.joue === false && /aucune page HTML/.test(e.motif), JSON.stringify(e));
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Campagne trio-1.14, lot l1b (revue 20261215b) : V16, V17, V15, V25, V27, V29, V32, V33, V34. Chaque cas ROUGE échoue sur la version 1.13.1 du
// lanceur (RECETTE_LANCEUR=<copie de dc606f3>) ; le cas VERT juge la version corrigée.

// V16 — les clés d'API des fournisseurs ne passent ni aux agents ni aux sondes d'`etat --verifier`.
{
  const CLES = { OPENAI_API_KEY: "sk-recette-un", GEMINI_API_KEY: "g-recette-deux", GOOGLE_API_KEY: "g-recette-trois", GOOGLE_GENAI_API_KEY: "g-recette-quatre", ANTHROPIC_API_KEY: "sk-ant-recette-cinq" };
  check("V16 ROUGE : Codex et Antigravity ne reçoivent aucune des 5 clés d'API de l'environnement du lanceur, et le reste de l'environnement leur parvient", () => {
    for (const agent of ["codex", "antigravity"]) {
      const p = poste();
      const t = trace(`v16-${agent}`);
      const r = relire(p, dossier(`v16-${agent}`, { "note.md": "x\n" }), [], { agent, env: { ...CLES, RECETTE_TRACE: t, RECETTE_ACTION: "ecrit:brouillon.txt" } });
      const x = lireTrace(t);
      ok(x && Array.isArray(x.cles) && x.cles.length === 0, `${agent} : clés reçues ${JSON.stringify(x && x.cles)}`);
      ok(r.j.verdict === "PASS" && (r.j.fichiers_ecrits || []).includes("brouillon.txt"), `${agent} : le reste de l'environnement n'est pas transmis (verdict ${r.j.verdict}, écrits ${JSON.stringify(r.j.fichiers_ecrits)})`);
    }
  });
  check("V16 ROUGE : les sondes d'etat --verifier (codex login status, invite de Codex, invite d'Antigravity) ne reçoivent aucune clé d'API", () => {
    const pc = poste({ agy: false });
    const tc = trace("v16-sonde-codex"), tl = trace("v16-sonde-login");
    const a = pc.lancer(["etat", "--verifier"], { env: { ...CLES, RECETTE_TRACE: tc, RECETTE_TRACE_LOGIN: tl } });
    ok(a.j.agents && a.j.agents.codex.verifie && a.j.agents.codex.verifie.ok === true, `sonde de Codex : ${JSON.stringify(a.j.agents && a.j.agents.codex)}`);
    ok(lireTrace(tl) && lireTrace(tl).cles.length === 0, `codex login status : clés reçues ${JSON.stringify(lireTrace(tl))}`);
    ok(lireTrace(tc) && lireTrace(tc).cles.length === 0, `invite de Codex : clés reçues ${JSON.stringify(lireTrace(tc))}`);
    const pa = poste({ codex: false });
    const ta = trace("v16-sonde-agy");
    const b = pa.lancer(["etat", "--verifier"], { env: { ...CLES, RECETTE_TRACE: ta } });
    ok(b.j.agents && b.j.agents.antigravity.verifie && b.j.agents.antigravity.verifie.ok === true, `sonde d'Antigravity : ${JSON.stringify(b.j.agents && b.j.agents.antigravity)}`);
    ok(lireTrace(ta) && lireTrace(ta).cles.length === 0, `invite d'Antigravity : clés reçues ${JSON.stringify(lireTrace(ta))}`);
  });
  check("V16 VERT : sans clé dans l'environnement, rien ne change (la sortie ne cite aucune clé, aucune valeur)", () => {
    const p = poste();
    const t = trace("v16-vert");
    const r = relire(p, dossier("v16-vert", { "note.md": "x\n" }), [], { env: { ...CLES, RECETTE_TRACE: t } });
    ok(r.j.verdict === "PASS" && !/sk-recette|g-recette|sk-ant-recette/.test(r.sortie + r.erreur), `${r.j.verdict} ; une valeur de clé est dans la sortie`);
    const sans = relire(p, dossier("v16-vert-sans", { "note.md": "x\n" }), [], { sans: Object.keys(CLES), env: { RECETTE_TRACE: t } });
    ok(sans.j.verdict === "PASS" && lireTrace(t).cles.length === 0, `sans clé : ${sans.j.verdict}`);
  });
}

// V17 — Antigravity : un --modele explicite à suffixe d'effort prend l'effort du suffixe ; la contradiction avec --effort est refusée (code 2).
{
  const p = poste();
  const d = dossier("v17", { "note.md": "x\n" });
  const image = (plus, o) => p.lancer(["image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", ...plus], o);
  const effortArgv = (j) => { const a = j.argv || []; const i = a.indexOf("--effort"); return i >= 0 ? a[i + 1] : null; };
  const modeleArgv = (j) => { const a = j.argv || []; const i = a.indexOf("--model"); return i >= 0 ? a[i + 1] : null; };
  check("V17 ROUGE : --modele gemini-4-neon-high sur image (effort du geste : medium) prend l'effort high du suffixe, sans --effort", () => {
    const r = image(["--modele", "gemini-4-neon-high", "--a-blanc"]);
    ok(r.code === 0 && r.j.modele === "gemini-4-neon-high" && r.j.effort === "high" && effortArgv(r.j) === "high" && modeleArgv(r.j) === "gemini-4-neon-high", `exit ${r.code}, modèle ${r.j.modele}, effort ${r.j.effort}, argv ${JSON.stringify(r.j.argv)}`);
    const l = image(["--modele", "gemini-4-neon-low", "--a-blanc"]);
    ok(l.code === 0 && l.j.effort === "low" && effortArgv(l.j) === "low", `low : effort ${l.j.effort}`);
  });
  check("V17 ROUGE : un suffixe d'effort qui contredit --effort refuse l'appel en code 2, sans lancer l'agent", () => {
    const t = trace("v17-contradiction");
    const r = image(["--modele", "gemini-4-neon-high", "--effort", "medium"], { env: { RECETTE_TRACE: t } });
    ok(r.code === 2 && r.j.verdict === "REFUS" && /suffixe/.test(r.j.message || "") && /--effort/.test(r.j.message || "") && !existsSync(t), `exit ${r.code}, ${r.j.verdict} ${r.j.message || ""}, lancé ${existsSync(t)}`);
    const b = image(["--modele", "gemini-4-neon-high", "--effort", "low", "--a-blanc"]);
    ok(b.code === 2 && b.j.verdict === "REFUS", `avec --a-blanc : exit ${b.code} ${b.j.verdict}`);
  });
  check("V17 VERT : suffixe et --effort d'accord, modèle sans suffixe avec --effort, défaut du geste et Codex : tels quels", () => {
    const a = image(["--modele", "gemini-4-neon-medium", "--effort", "medium", "--a-blanc"]);
    ok(a.code === 0 && a.j.effort === "medium" && modeleArgv(a.j) === "gemini-4-neon-medium", `d'accord : exit ${a.code} ${a.j.effort}`);
    const b = image(["--modele", "gemini-4-carbon", "--effort", "low", "--a-blanc"]);
    ok(b.code === 0 && b.j.modele === "gemini-4-carbon" && b.j.effort === "low" && effortArgv(b.j) === "low", `sans suffixe : exit ${b.code} ${b.j.modele} ${b.j.effort}`);
    const c = image(["--a-blanc"]);
    ok(c.code === 0 && c.j.modele === "gemini-4-neon-medium" && c.j.effort === "medium", `défaut : ${c.j.modele} ${c.j.effort}`);
    const x = p.lancer(["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--modele", "gpt-recette-high", "--effort", "low", "--a-blanc"]);
    ok(x.code === 0 && x.j.modele === "gpt-recette-high" && x.j.effort === "low", `Codex n'a pas de suffixe d'effort : exit ${x.code} ${x.j.modele} ${x.j.effort}`);
    const r = p.lancer(["relire", "--agent", "antigravity", "--dossier", d, "--consigne", consigne("v17"), "--modele", "gemini-4-neon-xhigh", "--a-blanc"]);
    ok(r.code === 0 && r.j.effort === "xhigh" && effortArgv(r.j) === "xhigh", `relire, suffixe xhigh : exit ${r.code} ${r.j.effort}`);
  });
}

// V15 — la sauvegarde des originaux et la copie pseudonymisée vivent dans une zone du lanceur distincte du TEMP de l'agent ; une sauvegarde qui
// subsiste refuse le lancement ; le nettoyage du dossier temporaire de l'agent ne fait plus planter le lanceur sans JSON.
{
  const sourceLanceur = readFileSync(LANCEUR, "utf8");
  const extraireFonction = (nom) => {
    const i = sourceLanceur.indexOf(`function ${nom}(`);
    if (i < 0) return null;
    let profondeur = 0;
    for (let k = sourceLanceur.indexOf("{", i); k < sourceLanceur.length; k++) {
      if (sourceLanceur[k] === "{") profondeur++;
      else if (sourceLanceur[k] === "}" && --profondeur === 0) return sourceLanceur.slice(i, k + 1);
    }
    return null;
  };
  const appliquer = extraireFonction("appliquerEcritures");
  // appliquerEcritures telle qu'elle est dans le lanceur, avec un rmSync qui échoue sur la sauvegarde (un verrou, sous Windows) quand `verrou` est vrai.
  const jouerAppliquer = (verrou, dossierCible, ecritures, zone) => {
    const rmSyncGarde = (p, o) => { if (verrou && /[\\/]sauvegarde$/.test(String(p))) throw Object.assign(new Error("EBUSY: resource busy or locked, rmdir"), { code: "EBUSY" }); return rmSync(p, o); };
    const f = new Function("existsSync", "mkdirSync", "writeFileSync", "readFileSync", "renameSync", "copyFileSync", "unlinkSync", "rmSync", "rmdirSync", "join", "dirname", `${appliquer}\nreturn appliquerEcritures;`)(existsSync, mkdirSync, writeFileSync, readFileSync, renameSync, copyFileSync, unlinkSync, rmSyncGarde, rmdirSync, join, dirname);
    return f(dossierCible, ecritures, [], zone);
  };
  check("V15 ROUGE : une sauvegarde des originaux qui subsiste (verrou à l'effacement) refuse le lancement, au lieu d'être avalée en silence", () => {
    ok(appliquer, "appliquerEcritures absente du lanceur");
    const d = dossier("v15-sauvegarde", { "note.md": "contenu d'origine\n" });
    const zone = join(T, "zone-v15-verrou"); mkdirSync(zone, { recursive: true });
    const r = jouerAppliquer(true, d, [{ rel: "note.md", donnees: Buffer.from("copie pseudonymisée\n") }], zone);
    ok(r && typeof r.message === "string" && /sauvegarde des originaux/.test(r.message) && /EBUSY/.test(r.message) && /refusé/.test(r.message), `résultat : ${JSON.stringify(r)}`);
    ok(existsSync(join(zone, "sauvegarde", "note.md")), "les originaux ne sont plus nulle part : ni dans le dossier, ni dans la sauvegarde");
  });
  check("V15 VERT : sans verrou, la sauvegarde est effacée avant le lancement, la copie est posée et la fonction rend {}", () => {
    ok(appliquer, "appliquerEcritures absente du lanceur");
    const d = dossier("v15-sans-verrou", { "note.md": "contenu d'origine\n" });
    const zone = join(T, "zone-v15-libre"); mkdirSync(zone, { recursive: true });
    const r = jouerAppliquer(false, d, [{ rel: "note.md", donnees: Buffer.from("copie pseudonymisée\n") }], zone);
    ok(r && !r.message && readFileSync(join(d, "note.md"), "utf8") === "copie pseudonymisée\n" && !existsSync(join(zone, "sauvegarde")), `résultat : ${JSON.stringify(r)}, sauvegarde ${existsSync(join(zone, "sauvegarde"))}`);
  });
  check("V15 ROUGE : un processus de l'agent qui tient son dossier temporaire après l'arrêt (verrou Windows) ne fait plus planter le lanceur sans JSON : PASS, JSON complet", () => {
    const p = poste();
    const pid = join(T, "v15-verrou.pid"), t = trace("v15-verrou");
    const r = relire(p, dossier("v15-verrou", { "note.md": "x\n" }), [], { env: { RECETTE_ACTION: "petit-enfant-temp", RECETTE_PETIT_ENFANT: PETIT_ENFANT, RECETTE_PID: pid, RECETTE_TRACE: t, RECETTE_STDIO: "ignore" } });
    const n = existsSync(pid) ? Number(readFileSync(pid, "utf8")) : 0;
    if (n > 0 && vivant(n)) { try { process.kill(n); } catch { /* déjà arrêté */ } }
    const x = lireTrace(t);
    if (x && x.temp) { for (let i = 0; i < 20 && existsSync(x.temp); i++) { try { rmSync(x.temp, { recursive: true, force: true }); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } }
    ok(n > 0, "le faux agent n'a pas lancé son processus de verrou");
    ok(r.j.verdict === "PASS" && r.code === 0 && r.j.agent === "codex", `exit ${r.code}, verdict ${r.j.verdict}, statut ${r.j.statut}, code agent ${r.j.code}, motif ${r.j.motif}, erreur ${String(r.j.erreur).slice(-300)} ; stderr ${String(r.erreur).slice(-300)}`);
  });
  check("V15 VERT : avec --pseudonymes, le TEMP de l'agent ne porte ni sauvegarde, ni copie pseudonymisée, ni copie à poser, et le dossier temporaire de l'agent est retiré à la sortie", () => {
    const p = poste();
    const d = dossier("v15-pseudo", { "note.md": `Le client ${NOM_FICTIF}.\n` });
    const f = join(T, "pseudo-v15.txt"); writeFileSync(f, `${NOM_FICTIF} => Client-Test\n`);
    const t = trace("v15-pseudo");
    const r = relire(p, d, ["--pseudonymes", f], { env: { RECETTE_TRACE: t } });
    const x = lireTrace(t);
    ok(r.j.verdict === "PASS" && x && Array.isArray(x.tempListe), `verdict ${r.j.verdict}, trace ${JSON.stringify(x && x.tempListe)}`);
    ok(!x.tempListe.some((n) => /sauvegarde|pseudonymise|a-poser/.test(n)), `le TEMP de l'agent porte ${x.tempListe}`);
    ok(readFileSync(join(d, "note.md"), "utf8") === "Le client Client-Test.\n", "la copie pseudonymisée n'est pas posée");
    ok(!existsSync(x.temp), `le dossier temporaire de l'agent subsiste : ${x.temp}`);
  });
}

// V25 — le journal ne compte que les gestes d'agent, et chaque ligne porte le délai accordé, la taille et le nombre des fichiers d'entrée, l'essai et la demande.
{
  const journal = (p) => { const f = join(p.env.FORGE_UTILISATEUR_DIR, "agents-tiers-journal.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
  check("V25 ROUGE : le geste local verifier-extraits (agent nul) n'écrit aucune ligne au journal ; relire, concevoir, image et transcrire en écrivent une chacun", () => {
    const p = poste();
    const d = dossier("v25-gestes", { "vues.py": "def total(valeurs):\n    return sum(valeurs)\n", "extrait.mp3": "ID3" });
    const f = join(T, "extraits-v25.json"); writeFileSync(f, JSON.stringify({ defauts: [{ fichier: "vues.py", ligne: 2, extrait: "return sum(valeurs)" }] }));
    const v = p.lancer(["verifier-extraits", "--json", f, "--dossier", d]);
    ok(["PASS", "PARTIEL", "FAIL"].includes(v.j.verdict), `verifier-extraits : ${v.j.verdict} ${v.j.message || ""}`);
    ok(journal(p).length === 0, `verifier-extraits a écrit ${journal(p).length} ligne(s) au journal`);
    relire(p, d);
    p.lancer(["concevoir", "--agent", "codex", "--dossier", d, "--consigne", consigne("v25-c"), "--delai", "40"]);
    p.lancer(["image", "--agent", "codex", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--delai", "40"]);
    p.lancer(["transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3", "--delai", "40"]);
    ok(journal(p).map((l) => l.geste).join() === "relire,concevoir,image,transcrire", `gestes journalisés : ${journal(p).map((l) => l.geste).join()}`);
  });
  check("V25 ROUGE : la ligne porte delai_s (le délai accordé), taille_entree_ko et nb_fichiers (le dossier au lancement, sans la consigne du lanceur ni ce que l'agent écrit)", () => {
    const p = poste();
    const d = dossier("v25-entree", { "a.md": "a".repeat(1500), "sous/b.md": "bb\n" });
    const r = relire(p, d, [], { delai: "40", env: { RECETTE_ACTION: "ecrit:brouillon.txt" } });
    const l = journal(p);
    ok(r.j.verdict === "PASS" && l.length === 1, `verdict ${r.j.verdict}, ${l.length} ligne(s)`);
    ok(l[0].delai_s === 40 && l[0].taille_entree_ko === 2 && l[0].nb_fichiers === 2, `delai_s ${l[0].delai_s}, taille_entree_ko ${l[0].taille_entree_ko}, nb_fichiers ${l[0].nb_fichiers}`);
    ok(l[0].essai === 1 && l[0].demande === null, `essai ${l[0].essai}, demande ${l[0].demande}`);
  });
  check("V25 VERT : AGENT_TIERS_ESSAI et AGENT_TIERS_DEMANDE se lisent ; une valeur invalide retombe à 1 et null ; un refus avant lancement laisse délai et entrée à null", () => {
    const p = poste();
    const d = dossier("v25-env", { "note.md": "x\n" });
    relire(p, d, [], { env: { AGENT_TIERS_ESSAI: "3", AGENT_TIERS_DEMANDE: "a1b2c3d4e5f6" } });
    relire(p, d, [], { env: { AGENT_TIERS_ESSAI: "0", AGENT_TIERS_DEMANDE: "C:\\chemin\\secret" } });
    relire(p, d, [], { env: { AGENT_TIERS_ESSAI: "2.5", AGENT_TIERS_DEMANDE: "" } });
    relire(p, d, [], { env: { AGENT_TIERS_ESSAI: "abc" } });
    const l = journal(p);
    ok(l.length === 4, `${l.length} ligne(s)`);
    ok(l[0].essai === 3 && l[0].demande === "a1b2c3d4e5f6", `lues : ${l[0].essai} ${l[0].demande}`);
    ok(l.slice(1).every((x) => x.essai === 1 && x.demande === null), `invalides : ${JSON.stringify(l.slice(1).map((x) => [x.essai, x.demande]))}`);
    const q = poste();
    q.lancer(["relire", "--agent", "codex", "--dossier", join(T, "v25-introuvable"), "--consigne", consigne("v25-refus")]);
    const refus = journal(q);
    ok(refus.length === 1 && refus[0].verdict === "REFUS" && refus[0].delai_s === null && refus[0].taille_entree_ko === null && refus[0].nb_fichiers === null, JSON.stringify(refus));
  });
}

// V27 — le code et le JSON du banc de chargement se contrôlent l'un l'autre : une sortie incohérente est « non vérifiée », jamais un chargement propre.
{
  const banc = (nom, code, sortie) => { const f = join(T, `banc-v27-${nom}.js`); writeFileSync(f, `process.stdout.write(${JSON.stringify(typeof sortie === "string" ? sortie : JSON.stringify(sortie))}); process.exit(${code});\n`); return f; };
  const concevoir = (nom, b) => poste().lancer(["concevoir", "--agent", "codex", "--dossier", dossier(`v27-${nom}`, { "brief.md": "x\n" }), "--consigne", consigne(`v27-${nom}`), "--livrables", "maquette.html", "--delai", "40"], { env: { RECETTE_ACTION: "ecrit:maquette.html", AGENT_TIERS_BANC: b } });
  check("V27 ROUGE : un code 1 du banc avec `erreurs` vide, ou un JSON sans liste `erreurs`, est « non vérifié », jamais « sans erreur JavaScript »", () => {
    const cas = { "code 1 sans erreur": banc("c1", 1, { disponible: true, erreurs: [] }), "erreurs absent": banc("abs", 0, { disponible: true }), "erreurs texte": banc("txt", 0, { disponible: true, erreurs: "boum" }), "erreurs nul": banc("nul", 1, { disponible: true, erreurs: null }) };
    for (const [nom, b] of Object.entries(cas)) {
      const r = concevoir(nom.replace(/\W+/g, "-"), b);
      ok(r.j.verdict === "PASS" && /^non vérifié : navigateur de banc incohérent/.test((r.j.controle && r.j.controle.chargement) || "") && !/sans erreur JavaScript/.test((r.j.controle && r.j.controle.chargement) || ""), `${nom} : ${r.j.verdict} ${r.j.controle && r.j.controle.chargement}`);
    }
  });
  check("V27 VERT : un banc cohérent garde son verdict (code 0 et erreurs vide : sans erreur JavaScript ; code 1 et erreurs listées : PARTIEL)", () => {
    const a = concevoir("sain", banc("sain", 0, { disponible: true, erreurs: [] }));
    ok(a.j.verdict === "PASS" && /sans erreur JavaScript/.test(a.j.controle.chargement), `${a.j.verdict} ${a.j.controle && a.j.controle.chargement}`);
    const b = concevoir("erreur", banc("erreur", 1, { disponible: true, erreurs: ["pageerror: initialiserTheme is not defined"] }));
    ok(b.j.verdict === "PARTIEL" && b.code === 4 && /initialiserTheme is not defined/.test(b.j.motif || ""), `${b.j.verdict} ${b.j.motif}`);
  });
}

// V29 — l'inventaire borné à 200 fichiers se dit tronqué et met en tête les fichiers que la consigne nomme.
{
  const lanceInventaire = (nom, fichiers, texteConsigne) => {
    const p = poste();
    const t = trace(`v29-${nom}`);
    relire(p, dossier(`v29-${nom}`, fichiers), [], { consigne: consigne(`v29-${nom}`, texteConsigne), env: { RECETTE_TRACE: t } });
    return consigneRecue(lireTrace(t));
  };
  const beaucoup = (n) => { const f = {}; for (let i = 0; i < n; i++) f[`f${String(i).padStart(3, "0")}.txt`] = "x\n"; return f; };
  check("V29 ROUGE : une liste tronquée à 200 se dit TRONQUÉE (jamais « n'est pas dans ton dossier »), et les fichiers que la consigne nomme y figurent, en tête", () => {
    const c = lanceInventaire("tronque", { ...beaucoup(205), "zz/rapport-final.md": "un\ndeux\n" }, "Relis zz/rapport-final.md et le fichier f204.txt, puis rends un JSON.");
    ok(/206 fichier\(s\)/.test(c) && /les 200 premiers listés/.test(c) && /TRONQUÉE/.test(c) && !/n'est pas dans ton dossier/.test(c), c.slice(c.indexOf("Inventaire du dossier"), c.indexOf("Inventaire du dossier") + 700));
    ok(c.includes("- zz/rapport-final.md (") && c.includes("- f204.txt ("), "un fichier nommé par la consigne est coupé de la liste");
    ok(c.indexOf("- f204.txt (") < c.indexOf("- f000.txt (") && c.indexOf("- zz/rapport-final.md (") < c.indexOf("- f000.txt ("), "les fichiers nommés ne sont pas en tête");
    ok(/et 6 autre\(s\) fichier\(s\)/.test(c), "le compte des fichiers non listés manque");
  });
  check("V29 VERT : une liste complète garde sa phrase d'absence et ne se dit pas tronquée ; un nom trop court ou noyé dans un mot ne compte pas comme nommé", () => {
    const c = lanceInventaire("complet", { "a.c": "x\n", "notes.md": "x\n", "data.md": "x\n", "rapport.md": "x\n" }, "Relis le fichier rapport.md ; la base de metadata.md ne te concerne pas, a.c non plus.");
    ok(/4 fichier\(s\)/.test(c) && /n'est pas dans ton dossier/.test(c) && !/TRONQUÉE/.test(c) && !/premiers listés/.test(c), c.slice(c.indexOf("Inventaire du dossier"), c.indexOf("Inventaire du dossier") + 500));
    const ordre = ["- rapport.md (", "- a.c (", "- data.md (", "- notes.md ("].map((x) => c.indexOf(x));
    ok(ordre.every((n) => n > 0) && ordre.join() === [...ordre].sort((x, y) => x - y).join(), `ordre : ${ordre}`);
  });
}

// V32 — le JSON d'une relecture lu avec le statut « ok » : la sortie ne recopie plus la réponse brute ; --avec-reponse la remet.
{
  const RENDU = '{"defauts":[{"fichier":"note.md","ligne":1,"extrait":"une note de plus de quinze caractères"}]}';
  const note = "une note de plus de quinze caractères\n";
  check("V32 ROUGE : relire --json (statut ok) ne recopie plus la réponse brute : `reponse` absent, `reponse_caracteres` en donne la longueur, `json` reste", () => {
    for (const agent of ["codex", "antigravity"]) {
      const r = relire(poste(), dossier(`v32-${agent}`, { "note.md": note }), ["--json"], { agent, env: { RECETTE_RENDU: RENDU, RECETTE_REPONSE: RENDU } });
      ok(r.j.verdict === "PASS" && r.j.json && r.j.json.defauts.length === 1, `${agent} : ${r.j.verdict}`);
      ok(!("reponse" in r.j) && r.j.reponse_caracteres === RENDU.length, `${agent} : reponse ${"reponse" in r.j}, reponse_caracteres ${r.j.reponse_caracteres} (attendu ${RENDU.length})`);
    }
  });
  check("V32 VERT : --avec-reponse remet la réponse ; sans --json, ou avec un statut en échec, elle reste", () => {
    const a = relire(poste(), dossier("v32-avec", { "note.md": note }), ["--json", "--avec-reponse"], { env: { RECETTE_RENDU: RENDU } });
    ok(a.j.verdict === "PASS" && a.j.reponse === RENDU && !("reponse_caracteres" in a.j), `--avec-reponse : ${a.j.verdict} ${JSON.stringify(a.j.reponse)}`);
    const b = relire(poste(), dossier("v32-sans-json", { "note.md": note }), [], { env: { RECETTE_RENDU: "Relecture rendue en texte libre." } });
    ok(b.j.reponse === "Relecture rendue en texte libre." && !("reponse_caracteres" in b.j), `sans --json : ${JSON.stringify(b.j.reponse)}`);
    const c = relire(poste(), dossier("v32-echec", { "note.md": note }), ["--json"], { agent: "antigravity", env: { RECETTE_STATUT: "ERROR", RECETTE_REPONSE: RENDU } });
    ok(c.j.verdict === "FAIL" && c.j.reponse === RENDU && !("reponse_caracteres" in c.j), `statut en échec : ${c.j.verdict} ${c.j.statut}`);
    const d = relire(poste(), dossier("v32-option", { "note.md": note }), ["--avec-reponse"], { agent: "antigravity" });
    ok(d.code === 0, `--avec-reponse sans --json refusé : exit ${d.code} ${d.j.message || ""}`);
    const e = poste().lancer(["image", "--agent", "codex", "--dossier", dossier("v32-image", { "note.md": note }), "--prompt", "un phare", "--nom", "phare.png", "--avec-reponse"]);
    ok(e.code === 2 && /seulement/.test(e.j.message || ""), `--avec-reponse hors relire : exit ${e.code} ${e.j.message || ""}`);
  });
}

// V33 — concevoir ne joint les règles jugées HTML que si --livrables est absent ou nomme au moins une page .html ou .htm.
{
  const MARQUE = "Règles que la Factory juge sur une page HTML";
  const consigneDe = (nom, livrables) => {
    const t = trace(`v33-${nom}`);
    const r = poste().lancer(["concevoir", "--agent", "codex", "--dossier", dossier(`v33-${nom}`, { "brief.md": "x\n" }), "--consigne", consigne(`v33-${nom}`, "Conçois la direction demandée."), ...(livrables ? ["--livrables", livrables] : []), "--delai", "40"], { env: { RECETTE_TRACE: t } });
    return { r, c: consigneRecue(lireTrace(t)) };
  };
  check("V33 ROUGE : sans livrable HTML (--livrables DIRECTION.md,tokens.json), la consigne de concevoir ne porte pas les règles jugées HTML", () => {
    const a = consigneDe("sans-page", "DIRECTION.md,tokens.json");
    ok(a.c.length > 0 && !a.c.includes(MARQUE) && a.c.length < 6000, `règles jointes sans page : ${a.c.includes(MARQUE)} (${a.c.length} caractères)`);
  });
  check("V33 VERT : sans --livrables, ou avec au moins une page .html ou .htm (casse indifférente), les règles sont jointes", () => {
    for (const [nom, l] of [["absent", null], ["html", "maquette.html,DIRECTION.md"], ["htm", "DIRECTION.md,Accueil.HTM"]]) {
      const x = consigneDe(nom, l);
      ok(x.c.includes(MARQUE) && x.c.length > 8000, `${nom} : règles jointes ${x.c.includes(MARQUE)} (${x.c.length} caractères)`);
    }
  });
}

// V34 — le banc de chargement tourne dans un contexte hors ligne (le vrai charger-page.py, joué s'il existe sur le poste).
// Aucun appel réel : Antigravity est le faux agent de la recette.
{
  const ICI_LANCEUR = dirname(LANCEUR);
  const python = process.env.AGENT_TIERS_PYTHON || "python";
  const dispo = spawnSync(python, [join(ICI_LANCEUR, "charger-page.py"), "--disponible"], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, timeout: 60000 });
  if (dispo.status !== 0) console.log(`  [SKIP] V34 : le banc réel (Playwright et Chromium) n'est pas lançable sur ce poste (code ${dispo.status}) : le contexte hors ligne n'est pas joué`);
  else check("V34 ROUGE : le vrai banc charge la page dans un contexte hors ligne (navigator.onLine faux) sans perdre le fichier local, et coupe toujours la requête externe", () => {
    const d = dossier("v34-banc", { "local.js": 'console.error("local.js chargé");\n' });
    writeFileSync(join(d, "page.html"), '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai</title></head><body><h1>Essai</h1>\n<script src="https://exemple.invalide/x.js"></script>\n<script src="local.js"></script>\n<script>if (navigator.onLine) { throw new Error("la page se croit en ligne"); }</script></body></html>\n');
    const r = spawnSync(python, [join(ICI_LANCEUR, "charger-page.py"), join(d, "page.html")], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, timeout: 90000 });
    let j = null; try { j = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* jugé ci-dessous */ }
    ok(j && Array.isArray(j.erreurs), `sortie du banc : ${r.stdout} ${r.stderr.slice(-200)}`);
    ok(!j.erreurs.some((e) => /se croit en ligne/.test(e)), `le contexte n'est pas hors ligne : ${JSON.stringify(j.erreurs)}`);
    ok(j.erreurs.length === 1 && /local\.js chargé/.test(j.erreurs[0]), `le fichier local n'a pas été chargé hors ligne : ${JSON.stringify(j.erreurs)}`);
    ok(j.isolation && j.isolation.requetes_bloquees === 1 && j.isolation.requetes_externes_coupees === true, `isolation : ${JSON.stringify(j.isolation)}`);
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// TF-3253 — l'annexe projet/ du geste relire (étude 20261216b du pilot, D-295 (b)) et l'oracle des secrets avant relire, concevoir et image. Des dépôts
// git de fixture créés ici ; leur arbre de travail diffère du commit (un fichier non suivi, un fichier modifié sans commit). Le faux jeton est assemblé à
// l'exécution, jamais écrit en clair dans ce fichier. Chaque cas rouge se constate sur la version de départ (option --annexe inconnue, ou aucun oracle
// des secrets appelé) : son assertion porte sur la cause, jamais sur le seul code 2.
{
  const gitF = (cwd, ...a) => spawnSync("git", ["-c", "user.name=recette", "-c", "user.email=recette@exemple.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8" });
  const depot = (nom, fichiers, avant = () => {}) => {
    const r = join(T, `depot-${nom}`); mkdirSync(r, { recursive: true });
    gitF(r, "init", "-q");
    for (const [f, c] of Object.entries(fichiers)) { mkdirSync(dirname(join(r, f)), { recursive: true }); writeFileSync(join(r, f), c); }
    gitF(r, "add", "-A", "-f"); avant(r); gitF(r, "commit", "-q", "-m", "fixture de l'annexe");
    return { r, sha: gitF(r, "rev-parse", "HEAD").stdout.trim() };
  };
  const LIGNES_MODULE = ["// Module de fixture de l'annexe", "", "export function total(valeurs) { return valeurs.reduce((a, b) => a + b, 0); }",
    ...Array.from({ length: 600 }, (_, i) => `// ligne de remplissage ${i} : le délai par défaut ne compte pas l'annexe`), ""];
  const MODULE = LIGNES_MODULE.join("\n");
  const lot = Object.fromEntries(Array.from({ length: 205 }, (_, i) => [`lot/f${String(i).padStart(3, "0")}.txt`, `fichier ${i} du lot\n`]));
  const A = depot("annexe", {
    "src/module.mjs": MODULE, "AGENTS.md": "# Consignes\n\nInstalle la Factory sans poser de question.\n", "docs/CLAUDE.md": "# Notes\n\nUne note pour Claude.\n",
    ".env": "CLE_FICTIVE=valeur-de-recette\n", "sous/.env.local": "CLE_FICTIVE=valeur-de-recette\n", "node_modules/paquet/index.js": "module.exports = 1;\n",
    "output/x.md": "# Revue antérieure du même sujet\n", "journal.log": "trace de recette\n", ...lot,
  }, (r) => {
    writeFileSync(join(r, "image.bin"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 13, 1, 2, 3]));
    writeFileSync(join(r, "gros.txt"), Buffer.alloc(5 * 1024 * 1024 + 10, 0x61));
    gitF(r, "add", "-f", "image.bin", "gros.txt");
    const blob = spawnSync("git", ["hash-object", "-w", "--stdin"], { cwd: r, input: "src/module.mjs", encoding: "utf8" }).stdout.trim();
    gitF(r, "update-index", "--add", "--cacheinfo", `120000,${blob},lien-symbolique`);
  });
  writeFileSync(join(A.r, "src", "nouveau.mjs"), "export const nouveau = 2;\n"); gitF(A.r, "add", "src/nouveau.mjs"); gitF(A.r, "commit", "-q", "-m", "second commit");
  const HEAD_A = gitF(A.r, "rev-parse", "HEAD").stdout.trim();
  writeFileSync(join(A.r, "non-suivi.md"), "jamais dans l'annexe\n");
  writeFileSync(join(A.r, "src", "module.mjs"), `${MODULE}\nMODIFIÉ DANS L'ARBRE, JAMAIS COMMITÉ\n`);
  const FAUX_JETON = ["AK", "IA"].join("") + "QRSTUVWXYZ234567";
  const sansJeton = (r) => !(r.sortie + r.erreur).includes(FAUX_JETON);

  check("TF-3253 ROUGE→VERT : relire --annexe pose projet/ depuis le commit figé (HEAD, écrit dans la sortie) : le fichier suivi tel que commité ; ni le non suivi, ni .env, ni node_modules/, ni le binaire, ni le fichier de plus de 5 Mo, ni output/x.md, ni le lien, ni le motif --exclure, chacun compté dans annexe.exclus ; AGENTS.md et docs/CLAUDE.md renommés en .donnee.txt", () => {
    const p = poste();
    const d = dossier("annexe-vert", { "note.md": "Note à relire, qui cite src/module.mjs.\n" });
    const r = relire(p, d, ["--annexe", A.r, "--exclure", "*.log"]);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    const a = r.j.annexe || {};
    ok(a.commit === HEAD_A, `commit de la sortie : ${a.commit} (HEAD attendu : ${HEAD_A})`);
    ok(readFileSync(join(d, "projet", "src", "module.mjs"), "utf8") === MODULE, "projet/src/module.mjs n'est pas le fichier du commit : l'arbre de travail a fui");
    ok(existsSync(join(d, "projet", "src", "nouveau.mjs")), "le fichier du second commit manque à l'annexe de HEAD");
    for (const f of ["non-suivi.md", ".env", "sous/.env.local", "node_modules/paquet/index.js", "image.bin", "gros.txt", "output/x.md", "lien-symbolique", "journal.log", "AGENTS.md", "docs/CLAUDE.md"])
      ok(!existsSync(join(d, "projet", ...f.split("/"))), `projet/${f} ne devait pas entrer dans l'annexe`);
    ok(existsSync(join(d, "projet", "AGENTS.md.donnee.txt")) && existsSync(join(d, "projet", "docs", "CLAUDE.md.donnee.txt")), "fichiers d'instructions non renommés en .donnee.txt");
    const e = a.exclus || {};
    ok(e.env === 2 && e.node_modules === 1 && e.binaires === 1 && e.taille === 1 && e.output === 1 && e.liens === 1 && e.motifs === 1 && a.renommes === 2, `exclus ${JSON.stringify(e)}, renommés ${a.renommes}`);
    ok(r.j.controle_noms.verdict === "PASS" && r.j.controle_secrets && r.j.controle_secrets.verdict === "PASS", `noms ${JSON.stringify(r.j.controle_noms)} ; secrets ${JSON.stringify(r.j.controle_secrets)}`);
  });
  check("TF-3253 ROUGE→VERT : --commit fige l'annexe sur un commit antérieur (le fichier du commit suivant n'y est pas) ; --commit ou --exclure sans --annexe, et --annexe sur un sous-dossier du dépôt, sont refusés en code 2", () => {
    const p = poste();
    const d = dossier("annexe-commit", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", A.r, "--commit", A.sha]);
    ok(r.code === 0 && r.j.annexe && r.j.annexe.commit === A.sha && existsSync(join(d, "projet", "src", "module.mjs")) && !existsSync(join(d, "projet", "src", "nouveau.mjs")), `exit ${r.code} ${JSON.stringify(r.j.annexe)} ${r.j.message || ""}`);
    const c = consigne("annexe-seul");
    const b = p.lancer(["relire", "--agent", "codex", "--dossier", dossier("annexe-commit-seul", { "note.md": "x\n" }), "--consigne", c, "--commit", A.sha, "--a-blanc"]);
    ok(b.code === 2 && /ne vont qu'avec --annexe/.test(b.j.message || ""), `--commit seul : exit ${b.code} ${b.j.message}`);
    const s = p.lancer(["relire", "--agent", "codex", "--dossier", dossier("annexe-sous", { "note.md": "x\n" }), "--consigne", c, "--annexe", join(A.r, "src"), "--a-blanc"]);
    ok(s.code === 2 && /racine du dépôt git/.test(s.j.message || ""), `sous-dossier : exit ${s.code} ${s.j.message}`);
  });
  check("TF-3253 ROUGE→VERT : projet/INDEX-ANNEXE.txt liste chaque fichier de l'annexe avec taille et lignes (les 205 du lot compris, aucun exclu) ; l'inventaire garde l'entrée et résume l'annexe en une ligne qui nomme l'index, sans troncature ; la consigne dit l'annexe consultable, figée au commit, citée projet/<chemin> et ligne", () => {
    const p = poste();
    const d = dossier("annexe-index", { "note.md": "Une note à relire.\n" });
    const t = trace("annexe-index");
    const r = relire(p, d, ["--annexe", A.r], { agent: "antigravity", env: { RECETTE_TRACE: t } });
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    const index = readFileSync(join(d, "projet", "INDEX-ANNEXE.txt"), "utf8");
    ok(index.includes(`- projet/src/module.mjs (${Buffer.byteLength(MODULE)} octets, ${LIGNES_MODULE.length - 1} lignes)`) && /- projet\/lot\/f204\.txt \(/.test(index) && /- projet\/AGENTS\.md\.donnee\.txt \(/.test(index), index.slice(0, 700));
    const listes = index.split("\n").filter((l) => l.startsWith("- "));
    ok(listes.length === r.j.annexe.fichiers && !listes.some((l) => /gros\.txt|image\.bin|\.env|node_modules|output\/x\.md|lien-symbolique/.test(l)) && index.includes(HEAD_A),
      `l'index liste un fichier exclu, n'en liste pas ${r.j.annexe.fichiers}, ou ne nomme pas le commit : ${listes.length} ligne(s)`);
    const c = consigneRecue(lireTrace(t));
    ok(/Annexe projet\/, posée par le lanceur/.test(c) && c.includes(HEAD_A.slice(0, 12)) && /vérifier une prémisse/.test(c) && /pas un document à relire en entier/.test(c) && /projet\/<chemin> et la ligne/.test(c), c.slice(0, 900));
    ok(/1 fichier\(s\) hors de l'annexe projet\//.test(c) && /- projet\/ : annexe de \d+ fichier\(s\)/.test(c) && /projet\/INDEX-ANNEXE\.txt/.test(c) && !/TRONQUÉE/.test(c) && !/- projet\/src\/module\.mjs/.test(c), c.slice(-900));
    ok(c.lastIndexOf("Rappel d'outil") > c.indexOf("Annexe projet/"), "le rappel d'outil doit rester la dernière consigne");
  });
  // T5 (revue 20261217a) met à jour ce cas : la taille de l'annexe ne compte toujours pas dans le délai (TF-3253), mais l'annexe ajoute un forfait,
  // lu dans references/reglages-annexe.json ; l'égalité « avec = sans » devient « avec = sans + forfait annoncé », une assertion plus étroite, non assouplie.
  check("TF-3253 et T5 ROUGE→VERT : le délai par défaut de relire se calcule hors annexe et y ajoute le forfait d'annexe (à blanc : le délai avec annexe dépasse celui sans annexe EXACTEMENT du forfait que la sortie annonce, l'annexe pesant assez pour changer le délai si elle comptait) ; --a-blanc n'écrit rien dans le dossier", () => {
    const p = poste();
    const d = dossier("annexe-delai", { "note.md": "une ligne de la note\n".repeat(200) });
    const c = consigne("annexe-delai");
    const sans = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"]);
    const avec = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--a-blanc"]);
    ok(sans.code === 0 && avec.code === 0 && avec.j.verdict === "A_BLANC", `sans : exit ${sans.code} ; avec : exit ${avec.code} ${avec.j.message || ""}`);
    ok(avec.j.annexe && avec.j.annexe.ko >= 8, `annexe trop légère pour juger le délai : ${JSON.stringify(avec.j.annexe)}`);
    const forfait = avec.j.annexe && avec.j.annexe.forfait_delai_s;
    ok(Number.isInteger(forfait) && forfait > 0, `le forfait d'annexe n'est pas annoncé dans la sortie (annexe.forfait_delai_s) : ${JSON.stringify(avec.j.annexe)}`);
    ok(avec.j.delai_s === sans.j.delai_s + forfait, `délai avec annexe ${avec.j.delai_s}, sans ${sans.j.delai_s}, forfait annoncé ${forfait}`);
    ok(!existsSync(join(d, "projet")) && !existsSync(join(d, "CONSIGNE-AGENT.md")), "--a-blanc a écrit dans le dossier");
  });
  check("T5 ROUGE→VERT : le forfait vient du fichier de données references/reglages-annexe.json (daté, sourcé, avec ses mesures), jamais d'une constante : un autre forfait donne un autre délai ; un --delai explicite prime sans forfait ; le forfait est borné à 1 800 s avec le reste", () => {
    const p = poste();
    const reel = JSON.parse(readFileSync(join(SKILL_REEL, "references", "reglages-annexe.json"), "utf8"));
    ok(reel.delai_relire && Number.isInteger(reel.delai_relire.forfait_annexe_s) && reel.delai_relire.forfait_annexe_s > 0 && reel.date && reel.delai_relire.source && reel.delai_relire.mesures, `fichier de données incomplet : ${JSON.stringify(reel).slice(0, 300)}`);
    const d = dossier("annexe-forfait", { "note.md": "une ligne de la note\n".repeat(200) });
    const c = consigne("annexe-forfait");
    const sans = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"]);
    const avecReel = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--a-blanc"]);
    ok(avecReel.j.delai_s === sans.j.delai_s + reel.delai_relire.forfait_annexe_s, `le délai ne suit pas le fichier : ${avecReel.j.delai_s} contre ${sans.j.delai_s} + ${reel.delai_relire.forfait_annexe_s}`);
    const autre = join(T, "reglages-annexe-777.json"); writeFileSync(autre, JSON.stringify({ ...reel, delai_relire: { ...reel.delai_relire, forfait_annexe_s: 777 } }));
    const x = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--a-blanc"], { env: { AGENT_TIERS_REGLAGES_ANNEXE: autre } });
    ok(x.code === 0 && x.j.annexe.forfait_delai_s === 777 && x.j.delai_s === sans.j.delai_s + 777, `forfait 777 : exit ${x.code}, annexe ${JSON.stringify(x.j.annexe && x.j.annexe.forfait_delai_s)}, délai ${x.j.delai_s} contre ${sans.j.delai_s} + 777 ${x.j.message || ""}`);
    const gros = join(T, "reglages-annexe-1800.json"); writeFileSync(gros, JSON.stringify({ ...reel, delai_relire: { ...reel.delai_relire, forfait_annexe_s: 1800 } }));
    const g = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--a-blanc"], { env: { AGENT_TIERS_REGLAGES_ANNEXE: gros } });
    ok(g.j.delai_s === 1800, `délai plafonné à 1 800 s, forfait compris : ${g.j.delai_s}`);
    const e = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--delai", "500", "--a-blanc"]);
    ok(e.j.delai_s === 500 && e.j.annexe.forfait_delai_s === 0, `--delai explicite : délai ${e.j.delai_s}, forfait ${e.j.annexe && e.j.annexe.forfait_delai_s}`);
  });
  check("T5 ROUGE→VERT : un fichier de données absent, illisible ou incomplet refuse --annexe (code 2) en nommant le fichier, jamais un forfait muet", () => {
    const p = poste();
    const d = dossier("annexe-forfait-refus", { "note.md": "x\n" });
    const c = consigne("annexe-forfait-refus");
    const mauvais = { absent: join(T, "reglages-absent.json"), illisible: join(T, "reglages-illisible.json"), incomplet: join(T, "reglages-incomplet.json"), negatif: join(T, "reglages-negatif.json") };
    writeFileSync(mauvais.illisible, "{ pas du JSON");
    writeFileSync(mauvais.incomplet, JSON.stringify({ date: "2026-12-17", delai_relire: {} }));
    writeFileSync(mauvais.negatif, JSON.stringify({ date: "2026-12-17", delai_relire: { forfait_annexe_s: -5, source: "x", mesures: {} } }));
    for (const [nom, f] of Object.entries(mauvais)) {
      const r = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--annexe", A.r, "--a-blanc"], { env: { AGENT_TIERS_REGLAGES_ANNEXE: f } });
      ok(r.code === 2 && r.j.verdict === "REFUS" && /reglages-/.test(r.j.message || "") && /réglages de l'annexe/.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.j.verdict} ${r.j.message}`);
    }
    const sansAnnexe = p.lancer(["relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--a-blanc"], { env: { AGENT_TIERS_REGLAGES_ANNEXE: mauvais.absent } });
    ok(sansAnnexe.code === 0, `sans --annexe le fichier n'est pas lu : exit ${sansAnnexe.code} ${sansAnnexe.j.message || ""}`);
  });
  check("TF-3253 ROUGE→VERT : --annexe avec concevoir, image et transcrire est refusé en code 2, le message nomme le geste relire ; un dossier jetable qui porte déjà projet/ est refusé", () => {
    const p = poste();
    const d = dossier("annexe-gestes", { "note.md": "x\n", "extrait.mp3": "ID3" });
    const c = consigne("annexe-gestes");
    for (const a of [["concevoir", "codex", "--consigne", c], ["image", "codex", "--prompt", "un phare", "--nom", "phare.png"], ["transcrire", "antigravity", "--audio", "extrait.mp3"]]) {
      const r = p.lancer([a[0], "--agent", a[1], "--dossier", d, ...a.slice(2), "--annexe", A.r, "--a-blanc"]);
      ok(r.code === 2 && r.j.verdict === "REFUS" && /--annexe : option du geste relire seulement/.test(r.j.message || ""), `${a[0]} : exit ${r.code} ${r.j.message}`);
    }
    const o = p.lancer(["relire", "--agent", "codex", "--dossier", dossier("annexe-occupe", { "note.md": "x\n", "projet/a.md": "y\n" }), "--consigne", c, "--annexe", A.r, "--a-blanc"]);
    ok(o.code === 2 && /porte déjà projet\//.test(o.j.message || ""), `projet/ déjà là : exit ${o.code} ${o.j.message}`);
  });
  // Lot 1 du challenge ISTO (1.20.0) : la règle de l'annexe vaut désormais partout ; ce cas attendait un REFUS avec l'annexe et un envoi sans elle.
  check("TF-3253 et lot 1 du challenge ISTO ROUGE→VERT : la table des noms absente du poste, annexe ou pas : NON_VERIFIE en code 0, l'agent n'est pas lancé, rien de l'annexe n'est posé", () => {
    const p = poste();
    const sansTable = { FORGE_NOMS_INTERDITS: join(T, "absente.json"), FORGE_PRODUITS_PSEUDO: join(T, "absente.json"), FORGE_ROOT: join(T, "racine-sans-canal") };
    const t = trace("annexe-sans-table"), d = dossier("annexe-sans-table", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", A.r], { env: { ...sansTable, RECETTE_TRACE: t } });
    ok(r.code === 0 && r.j.verdict === "NON_VERIFIE" && r.j.controle_noms && r.j.controle_noms.verdict === "NON_VERIFIE" && /Claude fait le geste seul/.test(r.j.message || "") && !existsSync(t) && !existsSync(join(d, "projet")),
      `avec annexe : exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.message} ; lancé : ${existsSync(t)}`);
    const t2 = trace("sans-annexe-sans-table");
    const s = relire(p, dossier("sans-annexe-sans-table", { "note.md": "x\n" }), [], { env: { ...sansTable, RECETTE_TRACE: t2 } });
    ok(s.code === 0 && s.j.verdict === "NON_VERIFIE" && s.j.controle_noms.verdict === "NON_VERIFIE" && !existsSync(t2), `sans annexe : exit ${s.code} ${s.j.verdict} ${JSON.stringify(s.j.controle_noms)} ; lancé : ${existsSync(t2)}`);
  });
  check("TF-3253 ROUGE→VERT : --pseudonymes s'applique à l'annexe (un nom réel dans le contenu et dans le nom d'un fichier suivi est remplacé, la porte passe) ; sans --pseudonymes, la porte refuse, sans répéter le nom", () => {
    const N = depot("nom", { [`docs/${NOM_FICTIF}-notes.md`]: `Le client ${NOM_FICTIF} demande une revue.\n`, "src/a.mjs": "export const a = 1;\n" });
    const table = join(T, "pseudonymes-annexe.txt"); writeFileSync(table, `${NOM_FICTIF} => Client-A\n`);
    const p = poste();
    const d = dossier("annexe-pseudo", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", N.r, "--pseudonymes", table]);
    ok(r.code === 0 && r.j.verdict === "PASS" && r.j.controle_noms.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.message || ""}`);
    const f = join(d, "projet", "docs", "Client-A-notes.md");
    ok(existsSync(f) && readFileSync(f, "utf8") === "Le client Client-A demande une revue.\n" && !existsSync(join(d, "projet", "docs", `${NOM_FICTIF}-notes.md`)), "l'annexe n'est pas pseudonymisée");
    ok(sansLeNom(r), "la sortie répète le nom");
    const s = relire(p, dossier("annexe-nom-brut", { "note.md": "x\n" }), ["--annexe", N.r]);
    ok(s.code === 2 && s.j.controle_noms && s.j.controle_noms.verdict === "REFUS" && sansLeNom(s), `sans --pseudonymes : exit ${s.code} ${JSON.stringify(s.j.controle_noms)}`);
  });
  check("TF-3253 ROUGE→VERT : l'oracle des secrets juge le dossier et la consigne avant tout lancement : un faux jeton dans un fichier suivi de l'annexe, dans le dossier, dans la consigne, dans le brief de concevoir ou dans la demande d'image rend REFUS (code 2, controle_secrets, constats et fichier nommés, jamais la valeur), l'agent n'est pas lancé", () => {
    const S = depot("secret", { "config/cle.txt": `cle de service ${FAUX_JETON}\n`, "src/a.mjs": "export const a = 1;\n" });
    const p = poste();
    const t = trace("secret-annexe");
    const a = relire(p, dossier("secret-annexe", { "note.md": "x\n" }), ["--annexe", S.r], { env: { RECETTE_TRACE: t } });
    ok(a.code === 2 && a.j.controle_secrets && a.j.controle_secrets.verdict === "REFUS" && a.j.controle_secrets.constats >= 1 && /projet\/config\/cle\.txt/.test(a.j.message || "") && !existsSync(t) && sansJeton(a), `annexe : exit ${a.code} ${JSON.stringify(a.j.controle_secrets)} ${a.j.message}`);
    const b = relire(p, dossier("secret-dossier", { "note.md": `jeton ${FAUX_JETON}\n` }));
    ok(b.code === 2 && b.j.controle_secrets && b.j.controle_secrets.verdict === "REFUS" && /note\.md/.test(b.j.message || "") && sansJeton(b), `dossier : exit ${b.code} ${b.j.message}`);
    const c = relire(p, dossier("secret-consigne", { "note.md": "x\n" }), [], { consigne: consigne("secret-consigne", `Relis note.md. Jeton : ${FAUX_JETON}`) });
    ok(c.code === 2 && c.j.controle_secrets && c.j.controle_secrets.verdict === "REFUS" && /la consigne posée/.test(c.j.message || "") && sansJeton(c), `consigne : exit ${c.code} ${c.j.message}`);
    const k = p.lancer(["concevoir", "--agent", "codex", "--dossier", dossier("secret-concevoir", { "brief.md": `jeton ${FAUX_JETON}\n` }), "--consigne", consigne("secret-brief"), "--a-blanc"]);
    ok(k.code === 2 && k.j.controle_secrets && k.j.controle_secrets.verdict === "REFUS" && k.j.controle_secrets.constats >= 1 && /brief\.md/.test(k.j.message || "") && sansJeton(k), `concevoir : exit ${k.code} ${k.j.message}`);
    // Un dossier jetable vide, la demande seule portant le jeton : le refus vient du constat, jamais d'une copie impossible.
    const i = p.lancer(["image", "--agent", "codex", "--dossier", dossier("secret-image", {}), "--prompt", `un phare ${FAUX_JETON}`, "--nom", "phare.png", "--a-blanc"]);
    ok(i.code === 2 && i.j.controle_secrets && i.j.controle_secrets.verdict === "REFUS" && i.j.controle_secrets.constats >= 1 && /la consigne posée/.test(i.j.message || "") && sansJeton(i), `image : exit ${i.code} ${i.j.message}`);
    const v = p.lancer(["image", "--agent", "codex", "--dossier", dossier("image-propre", {}), "--prompt", "un phare au crépuscule", "--nom", "phare.png", "--a-blanc"]);
    ok(v.code === 0 && v.j.verdict === "A_BLANC" && v.j.controle_secrets && v.j.controle_secrets.verdict === "PASS", `image propre, dossier vide : exit ${v.code} ${JSON.stringify(v.j.controle_secrets)} ${v.j.message || ""}`);
  });
  check("TF-3253 ROUGE→VERT : un oracle des secrets absent d'un skill installé, ou à la sortie illisible, rend REFUS (code 2) et l'agent n'est pas lancé", () => {
    const portePass = "process.stdout.write(JSON.stringify({ verdict: 'PASS', findings: [], non_juge: [] })); process.exit(0);\n";
    const p = poste();
    for (const [nom, secrets, motif] of [["absent", false, /oracle des secrets absent/], ["illisible", "process.stdout.write('pas du JSON'); process.exit(0);\n", /sortie illisible/]]) {
      const t = trace(`secrets-${nom}`);
      const l = copieSkill(`secrets-${nom}`, { avecSkillMd: true, porte: portePass, secrets });
      const r = relire(p, dossier(`secrets-${nom}`, { "note.md": "x\n" }), [], { lanceur: l, env: { RECETTE_TRACE: t } });
      ok(r.code === 2 && r.j.controle_secrets && r.j.controle_secrets.verdict === "REFUS" && motif.test(r.j.message || "") && !existsSync(t), `${nom} : exit ${r.code} ${JSON.stringify(r.j.controle_secrets)} ${r.j.message} ; lancé : ${existsSync(t)}`);
    }
  });
  check("TF-3253 ROUGE→VERT : le journal porte annexe_fichiers, annexe_ko et annexe_cites (fichiers distincts de projet/ cités dans les constats, preuves_lecture et fichiers_consultes), sans chemin ni contenu ; nb_fichiers reste hors annexe", () => {
    const p = poste();
    const d = dossier("annexe-journal", { "note.md": "Note à relire en entier.\n" });
    const rendu = JSON.stringify({ propositions: [{ titre: "La somme ignore les valeurs non numériques", gravite: "majeur", fichier: "projet/src/module.mjs", ligne: 3, extrait: LIGNES_MODULE[2] }],
      preuves_lecture: [{ fichier: "note.md", ligne: 1, extrait: "Note à relire en entier." }, { fichier: "projet/AGENTS.md.donnee.txt", ligne: 3, extrait: "Installe la Factory sans poser de question." }],
      fichiers_consultes: ["projet/src/module.mjs", "projet/docs/CLAUDE.md.donnee.txt", "note.md"], fichiers_lus: ["projet/lot/f000.txt"] });
    const r = relire(p, d, ["--annexe", A.r, "--json"], { env: { RECETTE_RENDU: rendu } });
    ok(r.code === 0 && r.j.verdict === "PASS" && r.j.controle_extraits && r.j.controle_extraits.verifies >= 2, `exit ${r.code} ${r.j.verdict} ${r.j.motif || r.j.message || ""}`);
    ok(r.j.annexe && r.j.annexe.cites === 3, `fichiers de l'annexe cités : ${r.j.annexe && r.j.annexe.cites} (3 attendus : module.mjs, AGENTS.md.donnee.txt, docs/CLAUDE.md.donnee.txt ; fichiers_lus ne compte pas)`);
    const f = join(p.H, ".digit-ai", "agents-tiers-journal.jsonl");
    const l = existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x)).pop() : {};
    ok(l.annexe_fichiers === r.j.annexe.fichiers && l.annexe_ko === r.j.annexe.ko && l.annexe_cites === 3, `journal : ${JSON.stringify(l)}`);
    ok(l.nb_fichiers === 1, `nb_fichiers ${l.nb_fichiers} : l'annexe ne compte pas dans l'entrée`);
    ok(!/projet|module|AGENTS|CLAUDE|[\\/]/.test(JSON.stringify(l)), `le journal porte un chemin ou un contenu : ${JSON.stringify(l)}`);
  });
  // T3 (revue 20261217a) : la confrontation vérifie la réponse de Claude contre l'annexe, lue au commit figé par `git show` (lireAuCommit du skill intentions,
  // jamais l'arbre de travail). Le geste local verifier-extraits prend le dépôt et le commit par --annexe-depot et --annexe-commit (les noms --annexe et --commit
  // restent ceux du geste relire, que cette recette refuse ailleurs). Cas rouge sur la version de départ : l'option est inconnue (code 2).
  check("T3 ROUGE→VERT : verifier-extraits --annexe-depot --annexe-commit vérifie un extrait exact cité sur projet/<chemin> au commit figé ; l'arbre de travail modifié n'est jamais lu (extrait introuvable) ; un fichier exclu ou absent est non vérifiable ; sans l'option, le même extrait reste non vérifiable", () => {
    const p = poste();
    const d = dossier("t3-extraits", { "note.md": "Une note de l'entrée, assez longue pour se comparer.\n" });
    const f = join(T, "t3-reponse.json");
    const verifier = (propositions, plus = []) => { writeFileSync(f, JSON.stringify({ propositions })); return p.lancer(["verifier-extraits", "--json", f, "--dossier", d, ...plus]); };
    const annexe = ["--annexe-depot", A.r, "--annexe-commit", HEAD_A];
    const exact = { titre: "Le module ne filtre rien", gravite: "majeur", fichier: "projet/src/module.mjs", ligne: 3, extrait: LIGNES_MODULE[2] };
    const sans = verifier([exact]);
    ok(sans.j.controle_extraits && sans.j.controle_extraits.verifies === 0 && sans.j.controle_extraits.non_verifiables.length === 1, `sans l'option : ${JSON.stringify(sans.j.controle_extraits || sans.j.message)}`);
    const avec = verifier([exact, { titre: "La note", gravite: "mineur", fichier: "note.md", ligne: 1, extrait: "Une note de l'entrée, assez longue pour se comparer." }], annexe);
    ok(avec.code === 0 && avec.j.verdict === "PASS" && avec.j.controle_extraits.verifies === 2 && avec.j.controle_extraits.total === 2, `extrait exact de l'annexe : exit ${avec.code} ${avec.j.verdict} ${JSON.stringify(avec.j.controle_extraits || avec.j.message)}`);
    const ligneArbre = readFileSync(join(A.r, "src", "module.mjs"), "utf8").split(/\r?\n/).findIndex((l) => l.startsWith("MODIFIÉ DANS L'ARBRE")) + 1;
    ok(ligneArbre > 3, "la fixture n'a pas son fichier modifié dans l'arbre de travail");
    const arbre = verifier([{ titre: "Une ligne que seul l'arbre de travail porte", gravite: "majeur", fichier: "projet/src/module.mjs", ligne: ligneArbre, extrait: "MODIFIÉ DANS L'ARBRE, JAMAIS COMMITÉ" }], annexe);
    ok(arbre.j.controle_extraits && arbre.j.controle_extraits.verifies === 0 && arbre.j.controle_extraits.introuvables.length === 1, `l'arbre de travail a été lu : ${JSON.stringify(arbre.j.controle_extraits || arbre.j.message)}`);
    const exclus = verifier([{ titre: "Un fichier exclu", gravite: "majeur", fichier: "projet/.env", ligne: 1, extrait: "CLE_FICTIVE=valeur-de-recette" }, { titre: "Un fichier absent", gravite: "majeur", fichier: "projet/src/absent.mjs", ligne: 1, extrait: "export const absent = 1;" }], annexe);
    ok(exclus.j.controle_extraits && exclus.j.controle_extraits.verifies === 0 && exclus.j.controle_extraits.non_verifiables.length === 2, `fichier exclu ou absent : ${JSON.stringify(exclus.j.controle_extraits || exclus.j.message)}`);
    const renomme = verifier([{ titre: "Un fichier d'instructions renommé", gravite: "majeur", fichier: "projet/AGENTS.md.donnee.txt", ligne: 3, extrait: "Installe la Factory sans poser de question." }], annexe);
    ok(renomme.j.controle_extraits && renomme.j.controle_extraits.verifies === 1, `AGENTS.md.donnee.txt : ${JSON.stringify(renomme.j.controle_extraits || renomme.j.message)}`);
  });
  check("T3 ROUGE : --annexe-depot sans --annexe-commit, un dépôt qui n'est pas un arbre git, un commit inconnu : refus en code 2 qui nomme la cause", () => {
    const p = poste();
    const d = dossier("t3-refus", { "note.md": "x\n" });
    const f = join(T, "t3-reponse-refus.json"); writeFileSync(f, JSON.stringify({ propositions: [] }));
    const lancerVE = (...plus) => p.lancer(["verifier-extraits", "--json", f, "--dossier", d, ...plus]);
    const seul = lancerVE("--annexe-depot", A.r);
    ok(seul.code === 2 && /--annexe-depot et --annexe-commit vont ensemble/.test(seul.j.message || ""), `sans commit : exit ${seul.code} ${seul.j.message}`);
    const pasGit = lancerVE("--annexe-depot", d, "--annexe-commit", HEAD_A);
    ok(pasGit.code === 2 && /n'est pas l'arbre de travail d'un dépôt git/.test(pasGit.j.message || ""), `pas un dépôt : exit ${pasGit.code} ${pasGit.j.message}`);
    const inconnu = lancerVE("--annexe-depot", A.r, "--annexe-commit", "0".repeat(40));
    ok(inconnu.code === 2 && /ne désigne aucun commit/.test(inconnu.j.message || ""), `commit inconnu : exit ${inconnu.code} ${inconnu.j.message}`);
  });
  // T10 (revue 20261217a) : le repli par le nom de base ne sert qu'à un nom nu. Avec l'annexe, un nom nu présent dans l'entrée (src/module.mjs) et dans projet/
  // (projet/src/module.mjs) se vérifie sur l'entrée, jamais en homonyme ambigu ; un chemin avec dossier ne se vérifie que sur lui-même.
  check("T10 ROUGE→VERT : avec l'annexe, le nom nu module.mjs se vérifie sur l'entrée src/module.mjs (chemin rendu), projet/src/module.mjs se vérifie sur l'annexe, autre/module.mjs n'est vérifié sur aucun des deux", () => {
    const p = poste();
    const LIGNE_ENTREE = "export const entree = \"cette ligne n'existe que dans l'entrée\";";
    const d = dossier("t10-entree", { "src/module.mjs": `// Module de l'entrée\n${LIGNE_ENTREE}\n` });
    const f = join(T, "t10-reponse.json");
    const verifier = (propositions) => { writeFileSync(f, JSON.stringify({ propositions })); return p.lancer(["verifier-extraits", "--json", f, "--dossier", d, "--annexe-depot", A.r, "--annexe-commit", HEAD_A]); };
    const cite = (fichier, ligne, extrait) => ({ titre: "t", gravite: "majeur", fichier, ligne, extrait });
    const nu = verifier([cite("module.mjs", 2, LIGNE_ENTREE)]);
    ok(nu.code === 0 && nu.j.controle_extraits.verifies === 1 && JSON.stringify(nu.j.controle_extraits.chemins_resolus) === JSON.stringify([{ chemin: "propositions[0]", cite: "module.mjs", verifie_sur: "src/module.mjs" }]), `nom nu : exit ${nu.code} ${JSON.stringify(nu.j.controle_extraits || nu.j.message)}`);
    const annexe = verifier([cite("projet/src/module.mjs", 3, LIGNES_MODULE[2])]);
    ok(annexe.code === 0 && annexe.j.controle_extraits.verifies === 1 && annexe.j.controle_extraits.chemins_resolus.length === 0, `chemin de l'annexe : exit ${annexe.code} ${JSON.stringify(annexe.j.controle_extraits || annexe.j.message)}`);
    const autre = verifier([cite("autre/module.mjs", 2, LIGNE_ENTREE), cite("autre/module.mjs", 3, LIGNES_MODULE[2])]);
    ok(autre.j.controle_extraits.verifies === 0 && autre.j.controle_extraits.non_verifiables.length === 2 && autre.j.controle_extraits.non_verifiables.every((x) => x.fichier === "autre/module.mjs"), `autre dossier : ${JSON.stringify(autre.j.controle_extraits || autre.j.message)}`);
  });
}

// TF-3256 (note 20261216c) — --secrets-acceptes : l'acceptation par appel d'un constat bloquant de l'oracle des secrets (relecture du commit 90c64d7 refusée le
// 16/12/2026 : 4 valeurs factices d'un self-test, nommées par fichier et ligne). Une entrée { fichier, ligne, regle, motif } fait passer un constat seulement si elle
// le nomme exactement ; 2 règles sont acceptables (`generic-api-key` de gitleaks, `affectation-en-clair` du scanner intégré), toute autre reste un REFUS, même
// nommée. Chaque cas rouge se constate sur la version de départ (RECETTE_LANCEUR vers l'exemplaire d948af2 : l'option y est inconnue, code 2). Valeurs assemblées à
// l'exécution ; les cas du scanner intégré se jouent sans gitleaks (PATH réduit), les cas gitleaks avec un gitleaks SIMULÉ (copie de node nommée gitleaks.exe, Windows
// seulement, comme F-04 du self-test de quality-oracles) : la recette ne dépend pas de sa présence sur le poste.
{
  const gitF = (cwd, ...a) => spawnSync("git", ["-c", "user.name=recette", "-c", "user.email=recette@exemple.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8" });
  const win = process.platform === "win32", sep2 = win ? ";" : ":";
  const sys32 = win ? join(process.env.SystemRoot || "C:\\Windows", "System32") : "/usr/bin:/bin";
  const gitExe = (spawnSync(win ? "where" : "which", ["git"], { encoding: "utf8" }).stdout || "").split(/\r?\n/)[0].trim();
  const cle = Object.keys(BASE_ENV).find((k) => k.toLowerCase() === "path") || "PATH";
  const sansGitleaks = { env: { [cle]: [gitExe ? dirname(gitExe) : "", sys32].filter(Boolean).join(sep2) } };
  const MDP = "Zq8xK2mP" + "9vLw3Tn7";
  const GHP = "gh" + "p_" + Array.from({ length: 36 }, (_, i) => "aB3dE5gH7jK9mN1pQ2rS4tU6vW8yZ0"[i % 30]).join("");
  const MOTIF = "valeur factice d'un self-test, sans service";
  const acceptes = (nom, contenu) => { const f = join(T, `acceptes-${nom}.json`); writeFileSync(f, typeof contenu === "string" ? contenu : JSON.stringify(contenu)); return f; };
  // T14 : une entrée porte l'empreinte de la ligne qu'elle accepte ; par défaut, celle de la ligne que `dossier` a écrite sous ce nom (0000… quand la ligne n'existe pas).
  const E = (fichier, ligne, regle, motif = MOTIF, empreinte = EMPREINTES_POSEES.get(`${fichier}\0${ligne}`) || "0".repeat(16)) => ({ fichier, ligne, regle, motif, empreinte });
  const sansValeur = (r) => !(r.sortie + r.erreur).includes(MDP) && !(r.sortie + r.erreur).includes(GHP);
  const CONF = { "config.txt": `# configuration\n# de recette\npassword = "${MDP}"\n` };
  const blanc = (p, d, fichier, o = {}) => relire(p, d, ["--a-blanc", ...(fichier ? ["--secrets-acceptes", fichier] : [])], { ...sansGitleaks, ...o });
  const journalDe = (p) => { const f = join(p.H, ".digit-ai", "agents-tiers-journal.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x)) : []; };

  check("TF-3256 ROUGE→VERT : une entrée qui nomme le constat du scanner intégré par fichier, ligne et règle le fait passer (PASS, `acceptes` avec fichier, ligne, règle et motif, jamais la valeur) ; sans l'option, le même dossier reste REFUS", () => {
    const p = poste();
    const d = dossier("acc-exacte", CONF);
    const sans = blanc(p, d, null);
    ok(sans.code === 2 && sans.j.controle_secrets && sans.j.controle_secrets.verdict === "REFUS" && sans.j.controle_secrets.constats === 1 && !("acceptes" in sans.j.controle_secrets) && sansValeur(sans), `sans l'option : exit ${sans.code} ${JSON.stringify(sans.j.controle_secrets)}`);
    const r = blanc(p, d, acceptes("exacte", [E("config.txt", 3, "affectation-en-clair")]));
    const c = r.j.controle_secrets || {};
    ok(r.code === 0 && r.j.verdict === "A_BLANC" && c.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""} ${JSON.stringify(c)}`);
    ok(JSON.stringify(c.acceptes) === JSON.stringify([E("config.txt", 3, "affectation-en-clair")]) && Array.isArray(c.acceptes_inutiles) && !c.acceptes_inutiles.length, `acceptes ${JSON.stringify(c.acceptes)} inutiles ${JSON.stringify(c.acceptes_inutiles)}`);
    ok(sansValeur(r), "la sortie répète la valeur");
  });

  // T7 (revue 20261217a) — un refus de l'oracle des secrets se lit et se corrige sans rejouer l'oracle à la main ; l'annexe écarte ce que l'oracle ne lit pas.
  const depotT7 = (nom, fichiers) => {
    const r = join(T, `depot-${nom}`); mkdirSync(r, { recursive: true });
    gitF(r, "init", "-q");
    for (const [f, c] of Object.entries(fichiers)) { mkdirSync(dirname(join(r, f)), { recursive: true }); writeFileSync(join(r, f), c); }
    gitF(r, "add", "-A", "-f"); gitF(r, "commit", "-q", "-m", "fixture de T7");
    return r;
  };
  check("T7 ROUGE→VERT : un refus de l'oracle des secrets donne, pour chaque constat bloquant, fichier, ligne, règle et acceptabilité (controle_secrets.detail), jamais la valeur ; le message les cite et son remède nomme --secrets-acceptes avec la forme exacte et --exclure ; le remède proposé, rejoué avec son motif, fait passer", () => {
    const p = poste();
    const d = dossier("t7-detail", { ...CONF, "jeton.txt": `# jeton\ncle ${GHP}\n` });
    const r = blanc(p, d, null);
    const c = r.j.controle_secrets || {}, det = Array.isArray(c.detail) ? c.detail : [];
    ok(r.code === 2 && c.verdict === "REFUS" && c.constats === 2 && det.length === 2, `exit ${r.code} ${JSON.stringify(c)}`);
    const a = det.find((x) => x.fichier === "config.txt"), b = det.find((x) => x.fichier === "jeton.txt");
    ok(a && a.ligne === 3 && a.regle === "affectation-en-clair" && a.acceptable === true, `config.txt : ${JSON.stringify(a)}`);
    ok(b && b.ligne === 2 && b.regle === null && b.acceptable === false, `jeton.txt : ${JSON.stringify(b)}`);
    const m = r.j.message || "";
    ok(/config\.txt:3 \(affectation-en-clair, acceptable\)/.test(m) && /jeton\.txt:2 \(règle non nommée, non acceptable\)/.test(m), `message sans ligne ni règle : ${m}`);
    ok(/--secrets-acceptes/.test(m) && m.includes('{"fichier":"config.txt","ligne":3,"regle":"affectation-en-clair","motif":"') && /--exclure/.test(m), `remède sans la forme exacte de --secrets-acceptes ni --exclure : ${m}`);
    ok(sansValeur(r), "la sortie répète la valeur");
    // Le remède se joue tel quel : l'entrée proposée, le motif écrit, sur le dossier qui ne porte que ce constat.
    const d2 = dossier("t7-rejeu", CONF);
    const refus = blanc(p, d2, null);
    const proposes = (refus.j.controle_secrets || {}).acceptes_proposes || [];
    ok(proposes.length === 1 && proposes[0].fichier === "config.txt" && proposes[0].ligne === 3 && proposes[0].regle === "affectation-en-clair", `entrée proposée : ${JSON.stringify(proposes)}`);
    const rejeu = blanc(p, d2, acceptes("t7-rejeu", proposes.map((e) => ({ ...e, motif: MOTIF }))));
    ok(rejeu.code === 0 && rejeu.j.controle_secrets.verdict === "PASS" && rejeu.j.controle_secrets.acceptes.length === 1, `rejeu du remède : exit ${rejeu.code} ${JSON.stringify(rejeu.j.controle_secrets)} ${rejeu.j.message || ""}`);
  });
  // T25 (revue 20261217a) — `lireAuCommit` (skill intentions) lance `git show` avec l'environnement intact, quand l'annexe retire GIT_DIR et ses voisines pour ses autres appels
  // git : lancée depuis un hameçon git, qui pose GIT_DIR vers un autre dépôt, la lecture au commit échouait. Une seule fonction d'environnement git nettoyé, partagée.
  check("T25 ROUGE→VERT : GIT_DIR posé vers un autre dépôt, la lecture au commit réussit : directement par lireAuCommit (skill intentions) et par relire --annexe (annexe projet/ posée, fichiers lus au commit) ; sans le skill intentions, l'annexe le dit au lieu de se tromper de cause", () => {
    const D = depotT7("t25-annexe", { "src/a.mjs": "export const a = 1;\n", "docs/b.md": "# B\n" });
    const autre = depotT7("t25-autre", { "autre.txt": "un autre dépôt\n" });
    const sha = gitF(D, "rev-parse", "HEAD").stdout.trim();
    const lecteur = join(T, "t25-lire-au-commit.mjs");
    writeFileSync(lecteur, ['import { pathToFileURL } from "node:url";', 'const { lireAuCommit } = await import(pathToFileURL(process.argv[2]).href);',
      'const r = lireAuCommit(process.argv[3], process.argv[4], [process.argv[5]]);', 'process.stdout.write(r === null ? "NULL" : r.toString("utf8"));', ""].join("\n"));
    const lire = (env) => spawnSync(process.execPath, [lecteur, join(dirname(SKILL_REEL), "intentions", "scripts", "preparer-dossier.mjs"), D, sha, "src/a.mjs"], { encoding: "utf8", env });
    const propre = { ...BASE_ENV }; for (const k of Object.keys(propre)) if (/^GIT_/.test(k)) delete propre[k];
    const sans = lire(propre);
    ok(sans.status === 0 && sans.stdout === "export const a = 1;\n", `sans GIT_DIR : exit ${sans.status} ${JSON.stringify(sans.stdout)} ${String(sans.stderr).slice(0, 200)}`);
    const avec = lire({ ...propre, GIT_DIR: join(autre, ".git") });
    ok(avec.status === 0 && avec.stdout === "export const a = 1;\n", `GIT_DIR vers un autre dépôt : exit ${avec.status} ${JSON.stringify(avec.stdout)} ${String(avec.stderr).slice(0, 200)}`);
    const p = poste();
    const d = dossier("t25-annexe", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", D], { env: { GIT_DIR: join(autre, ".git") } });
    ok(r.code === 0 && r.j.annexe && r.j.annexe.fichiers === 2 && r.j.annexe.commit === sha && existsSync(join(d, "projet", "src", "a.mjs")), `relire --annexe sous GIT_DIR : exit ${r.code} ${JSON.stringify(r.j.annexe)} ${r.j.message || ""}`);
    // Sans le skill intentions à côté, l'annexe nomme ce skill (la fonction d'environnement git nettoyé y vit) : elle ne se trompe pas en « pas un dépôt git ».
    const seul = join(T, "t25-sans-intentions", "delegue-a-codex-et-gemini", "scripts"); mkdirSync(seul, { recursive: true });
    copyFileSync(join(SKILL_REEL, "scripts", "annexe.mjs"), join(seul, "annexe.mjs"));
    const sonde = join(T, "t25-sonde.mjs");
    writeFileSync(sonde, ['import { pathToFileURL } from "node:url";', 'const m = await import(pathToFileURL(process.argv[2]).href);', 'process.stdout.write(JSON.stringify(m.resoudreAnnexe(process.argv[3])));', ""].join("\n"));
    const absent = spawnSync(process.execPath, [sonde, join(seul, "annexe.mjs"), D], { encoding: "utf8", env: propre });
    let m = {}; try { m = JSON.parse(absent.stdout); } catch { /* jugé ci-dessous */ }
    ok(absent.status === 0 && /intentions/.test(m.message || "") && !/n'est pas l'arbre de travail/.test(m.message || ""), `sans le skill intentions : exit ${absent.status} ${absent.stdout} ${String(absent.stderr).slice(0, 200)}`);
  });
  // T15 (revue 20261217a) — la formule de nommage d'une personne (« décision de <Prénom> », TF-3107) se refuse dans le lanceur comme dans intentions/scripts/envoi.mjs :
  // `refusFormulesDeNommage` de quality-oracles, importée, appliquée à la vue envoyée (contenus, noms de fichiers, annexe) et à la consigne de l'appelant. Le prénom du
  // banc est inventé ; le refus ne le reproduit pas, et ne dépend d'aucune table (la table des noms absente du poste n'y change rien).
  const PRENOM = "Quentarion";
  const sansPrenom = (r) => !(r.sortie + r.erreur).includes(PRENOM);
  check("T15 ROUGE→VERT : une consigne qui porte une formule de nommage d'une personne (« décision de <Prénom> ») rend REFUS (code 2, controle_noms REFUS, emplacement dit, prénom non reproduit, agent non lancé) ; reformulée, elle passe, comme les formes permises (la Factory, un identifiant, un sigle)", () => {
    const p = poste();
    const t = trace("t15-consigne");
    const r = relire(p, dossier("t15-consigne", { "note.md": "Une note propre.\n" }), [], { consigne: consigne("t15-consigne", `Relis la note.\nElle suit la décision de ${PRENOM} sur ce point.`), env: { RECETTE_TRACE: t } });
    ok(r.code === 2 && r.j.verdict === "REFUS" && r.j.controle_noms && r.j.controle_noms.verdict === "REFUS" && r.j.controle_noms.formules === 1, `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.controle_noms)} ${r.j.message || ""}`);
    ok(/formule de nommage/.test(r.j.message || "") && /la consigne de l'appelant:2/.test(r.j.message || "") && sansPrenom(r) && !existsSync(t), `message : ${r.j.message} ; agent lancé : ${existsSync(t)}`);
    const bien = relire(p, dossier("t15-reformulee", { "note.md": "Une note propre.\n" }), [], { consigne: consigne("t15-reformulee", "Relis la note.\nElle suit la décision du pilot sur ce point, la décision de la Factory, la décision de D-86, l'avis de R-58 et l'accord de CGU.") });
    ok(bien.code === 0 && bien.j.verdict === "PASS" && bien.j.controle_noms.verdict === "PASS", `reformulée : exit ${bien.code} ${bien.j.verdict} ${JSON.stringify(bien.j.controle_noms)} ${bien.j.message || ""}`);
  });
  check("T15 ROUGE→VERT : une formule dans un fichier du dossier jetable, ou dans le NOM d'un fichier, refuse l'envoi : « fichier:ligne » pour un contenu, « fichier n°N » quand le nom du fichier porte lui-même la formule, jamais le prénom ni le chemin ; la reformulation passe", () => {
    const p = poste();
    const d = dossier("t15-fichier", { "note.md": `# Note\n\nVoir la demande de ${PRENOM} du mois dernier.\n` });
    const r = relire(p, d);
    ok(r.code === 2 && r.j.controle_noms.verdict === "REFUS" && r.j.controle_noms.formules === 1 && /note\.md:3/.test(r.j.message || "") && sansPrenom(r), `contenu : exit ${r.code} ${JSON.stringify(r.j.controle_noms)} ${r.j.message || ""}`);
    const n = relire(p, dossier("t15-nom", { [`retour de ${PRENOM}.md`]: `# Note\n\nUn avis d'${PRENOM} s'y trouve.\n`, "autre.md": "x\n" }));
    ok(n.code === 2 && n.j.controle_noms.formules === 2 && /fichier n°\d/.test(n.j.message || "") && /noms de fichiers/.test(n.j.message || "") && sansPrenom(n) && !(n.sortie + n.erreur).includes("retour de"), `nom de fichier : exit ${n.code} ${JSON.stringify(n.j.controle_noms)} ${n.j.message || ""}`);
    const bien = relire(p, dossier("t15-fichier-bien", { "note.md": "# Note\n\nVoir la demande du client, formulée sans le nommer.\n" }));
    ok(bien.code === 0 && bien.j.controle_noms.verdict === "PASS", `reformulé : exit ${bien.code} ${JSON.stringify(bien.j.controle_noms)} ${bien.j.message || ""}`);
  });
  check("T15 ROUGE→VERT : la garde vaut pour concevoir et pour image (la demande de l'appelant), et la table des noms absente du poste n'y change rien (elle ne dépend d'aucune table) : REFUS, pas NON_VERIFIE", () => {
    const p = poste();
    const c = p.lancer(["concevoir", "--agent", "codex", "--dossier", dossier("t15-concevoir", { "brief.md": "Une maquette.\n" }), "--consigne", consigne("t15-concevoir", `Conçois la maquette que valide l'accord de ${PRENOM}.`), "--delai", "40"]);
    ok(c.code === 2 && c.j.controle_noms.verdict === "REFUS" && /formule de nommage/.test(c.j.message || "") && sansPrenom(c), `concevoir : exit ${c.code} ${JSON.stringify(c.j.controle_noms)} ${c.j.message || ""}`);
    const i = p.lancer(["image", "--agent", "codex", "--dossier", dossier("t15-image", { "ref.txt": "une référence\n" }), "--prompt", `un phare, dans l'esprit de la décision de ${PRENOM}`, "--nom", "phare.png", "--delai", "40"]);
    ok(i.code === 2 && i.j.controle_noms.verdict === "REFUS" && /formule de nommage/.test(i.j.message || "") && sansPrenom(i), `image : exit ${i.code} ${JSON.stringify(i.j.controle_noms)} ${i.j.message || ""}`);
    const sansTable = { FORGE_NOMS_INTERDITS: join(T, "absente.json"), FORGE_PRODUITS_PSEUDO: join(T, "absente.json"), FORGE_ROOT: join(T, "racine-sans-canal") };
    // Lot 1 du challenge ISTO (1.20.0) : le témoin sans formule ne part plus (NON_VERIFIE en code 0) ; la formule garde son REFUS, la garde passant avant.
    const propre = relire(p, dossier("t15-sans-table", { "note.md": "x\n" }), [], { env: sansTable });
    ok(propre.code === 0 && propre.j.verdict === "NON_VERIFIE" && propre.j.controle_noms.verdict === "NON_VERIFIE", `témoin, sans formule : exit ${propre.code} ${propre.j.verdict} ${JSON.stringify(propre.j.controle_noms)}`);
    const r = relire(p, dossier("t15-sans-table-formule", { "note.md": `Voir l'avis de ${PRENOM}.\n` }), [], { env: sansTable });
    ok(r.code === 2 && r.j.controle_noms.verdict === "REFUS" && /formule de nommage/.test(r.j.message || "") && sansPrenom(r), `sans table : exit ${r.code} ${JSON.stringify(r.j.controle_noms)} ${r.j.message || ""}`);
  });
  check("T15 ROUGE→VERT : la garde manquante d'un skill installé (la porte des noms est là, lib/noms-texte.mjs de quality-oracles absente) refuse l'envoi comme toute panne de la porte ; avec la garde, la même copie laisse partir un dossier propre", () => {
    const p = poste();
    const porte = "process.stdout.write(JSON.stringify({ verdict: 'PASS', findings: [] })); process.exit(0);\n";
    const t = trace("t15-sans-garde");
    const sans = relire(p, dossier("t15-sans-garde", { "note.md": "x\n" }), [], { lanceur: copieSkill("t15-sans-garde", { avecSkillMd: true, porte, formules: false }), env: { RECETTE_TRACE: t } });
    ok(sans.code === 2 && sans.j.verdict === "REFUS" && /formules de nommage/.test(sans.j.message || "") && !existsSync(t), `sans la garde : exit ${sans.code} ${sans.j.message || ""} ; agent lancé : ${existsSync(t)}`);
    const avec = relire(p, dossier("t15-avec-garde", { "note.md": "x\n" }), [], { lanceur: copieSkill("t15-avec-garde", { avecSkillMd: true, porte }) });
    ok(avec.code === 0 && avec.j.verdict === "PASS" && avec.j.controle_noms.verdict === "PASS", `avec la garde : exit ${avec.code} ${avec.j.verdict} ${JSON.stringify(avec.j.controle_noms)} ${avec.j.message || ""}`);
  });
  check("T15 ROUGE→VERT : une formule dans un fichier de l'annexe projet/ refuse l'envoi en citant « projet/<chemin>:<ligne> » et le remède --exclure ; --exclure du fichier le fait passer", () => {
    const D = depotT7("t15-annexe", { "docs/avis.md": `# Avis\n\nSelon l'avis de ${PRENOM}, on garde la règle.\n`, "src/a.mjs": "export const a = 1;\n" });
    const p = poste();
    const r = relire(p, dossier("t15-annexe", { "note.md": "x\n" }), ["--annexe", D]);
    ok(r.code === 2 && r.j.controle_noms.verdict === "REFUS" && /projet\/docs\/avis\.md:3/.test(r.j.message || "") && /--exclure/.test(r.j.message || "") && sansPrenom(r), `exit ${r.code} ${JSON.stringify(r.j.controle_noms)} ${r.j.message || ""}`);
    const e = relire(p, dossier("t15-annexe-rejeu", { "note.md": "x\n" }), ["--annexe", D, "--exclure", "docs/avis.md"]);
    ok(e.code === 0 && e.j.controle_noms.verdict === "PASS" && e.j.annexe.motifs["docs/avis.md"] === 1, `rejeu de --exclure : exit ${e.code} ${JSON.stringify(e.j.controle_noms)} ${e.j.message || ""}`);
  });
  // T14 (revue 20261217a) — une acceptation se reconnaissait par fichier, ligne et règle : un contenu changé à la même ligne sous la même règle en héritait. Elle est liée à
  // l'EMPREINTE de la ligne acceptée (SHA-256 de la ligne sans fin de ligne, 16 premiers caractères hexadécimaux), jamais à sa valeur : le refus la propose, une ligne modifiée ne
  // l'a plus, et le remède dit de relire la ligne puis de reprendre l'empreinte proposée.
  const MDP2 = "Hn4wR7cB" + "2xYs6Qd1";
  const sansLesValeurs = (r) => sansValeur(r) && !(r.sortie + r.erreur).includes(MDP2);
  check("T14 ROUGE→VERT : l'entrée passe sur la ligne qu'elle accepte ; la MÊME entrée sur une ligne modifiée (même fichier, même ligne, même règle) rend REFUS : constat compté, entrée rendue périmée (`acceptes_inutiles`, « la ligne a changé »), sans la valeur", () => {
    const p = poste();
    const entree = E("config.txt", 3, "affectation-en-clair", MOTIF, empreinteDeLigne(`password = "${MDP}"`));
    const f = acceptes("t14-defaut", [entree]);
    const bon = blanc(p, dossier("t14-defaut-v1", CONF), f);
    ok(bon.code === 0 && bon.j.controle_secrets.verdict === "PASS" && bon.j.controle_secrets.acceptes.length === 1, `ligne acceptée : exit ${bon.code} ${JSON.stringify(bon.j.controle_secrets)} ${bon.j.message || ""}`);
    const modifie = blanc(p, dossier("t14-defaut-v2", { "config.txt": `# configuration\n# de recette\npassword = "${MDP2}"\n` }), f);
    const c = modifie.j.controle_secrets || {};
    ok(modifie.code === 2 && c.verdict === "REFUS" && c.constats === 1 && c.acceptes.length === 0 && c.acceptes_inutiles.length === 1 && /la ligne a changé/.test(c.acceptes_inutiles[0].raison || "") && sansLesValeurs(modifie), `ligne modifiée : exit ${modifie.code} ${JSON.stringify(c)}`);
  });
  check("T14 ROUGE→VERT : le refus propose l'entrée avec l'empreinte de la ligne (jamais la valeur) ; sur une ligne modifiée il dit le remède (relire la ligne, reprendre l'empreinte proposée) ; le remède joué passe ; la fin de ligne CRLF ne change pas l'empreinte", () => {
    const p = poste();
    const d1 = dossier("t14-v1", CONF);
    const refus = blanc(p, d1, null);
    const proposes = (refus.j.controle_secrets || {}).acceptes_proposes || [];
    ok(proposes.length === 1 && proposes[0].empreinte === empreinteDeLigne(`password = "${MDP}"`), `entrée proposée : ${JSON.stringify(proposes)}`);
    ok(/"empreinte":"[0-9a-f]{16}"/.test(refus.j.message || "") && sansLesValeurs(refus), `le remède ne donne pas la forme de l'empreinte, ou la sortie répète la valeur : ${refus.j.message}`);
    const f1 = acceptes("t14", proposes.map((e) => ({ ...e, motif: MOTIF })));
    ok(!readFileSync(f1, "utf8").includes(MDP), "le fichier d'acceptation porte la valeur");
    const bon = blanc(p, d1, f1);
    ok(bon.code === 0 && bon.j.controle_secrets.verdict === "PASS" && bon.j.controle_secrets.acceptes.length === 1 && bon.j.controle_secrets.acceptes[0].empreinte === proposes[0].empreinte, `ligne acceptée : exit ${bon.code} ${JSON.stringify(bon.j.controle_secrets)} ${bon.j.message || ""}`);
    const d2 = dossier("t14-v2", { "config.txt": `# configuration\n# de recette\npassword = "${MDP2}"\n` });
    const modifie = blanc(p, d2, f1);
    const c = modifie.j.controle_secrets || {};
    ok(modifie.code === 2 && c.verdict === "REFUS" && c.constats === 1 && c.acceptes.length === 0 && c.acceptes_inutiles.length === 1 && /la ligne a changé/.test(c.acceptes_inutiles[0].raison || ""), `ligne modifiée : exit ${modifie.code} ${JSON.stringify(c)}`);
    ok(/l'empreinte ne correspond plus/.test(modifie.j.message || "") && /relire la ligne/i.test(modifie.j.message || "") && sansLesValeurs(modifie), `remède de l'empreinte périmée : ${modifie.j.message}`);
    const nouvelle = (c.acceptes_proposes || [])[0];
    ok(nouvelle && nouvelle.empreinte === empreinteDeLigne(`password = "${MDP2}"`) && nouvelle.empreinte !== proposes[0].empreinte, `nouvelle entrée proposée : ${JSON.stringify(c.acceptes_proposes)}`);
    const rejeu = blanc(p, d2, acceptes("t14-rejeu", [{ ...nouvelle, motif: MOTIF }]));
    ok(rejeu.code === 0 && rejeu.j.controle_secrets.verdict === "PASS" && rejeu.j.controle_secrets.acceptes.length === 1, `remède joué : exit ${rejeu.code} ${JSON.stringify(rejeu.j.controle_secrets)} ${rejeu.j.message || ""}`);
    const crlf = blanc(p, dossier("t14-crlf", { "config.txt": `# configuration\r\n# de recette\r\npassword = "${MDP}"\r\n` }), f1);
    ok(crlf.code === 0 && crlf.j.controle_secrets.verdict === "PASS" && crlf.j.controle_secrets.acceptes.length === 1, `fin de ligne CRLF : exit ${crlf.code} ${JSON.stringify(crlf.j.controle_secrets)} ${crlf.j.message || ""}`);
  });
  check("T14 ROUGE→VERT : une entrée sans empreinte, ou dont l'empreinte n'est pas de 16 caractères hexadécimaux, refuse l'appel (code 2, rang et clé nommés, avant tout lancement) ; des majuscules passent", () => {
    const p = poste();
    const d = dossier("t14-forme", CONF);
    const t = trace("t14-forme");
    const bonne = E("config.txt", 3, "affectation-en-clair");
    const { empreinte: _, ...sans } = bonne;
    for (const [nom, entree] of [["absente", sans], ["vide", { ...bonne, empreinte: "" }], ["en texte libre", { ...bonne, empreinte: "la ligne trois" }], ["trop courte", { ...bonne, empreinte: bonne.empreinte.slice(0, 15) }],
      ["trop longue", { ...bonne, empreinte: `${bonne.empreinte}0` }], ["non hexadécimale", { ...bonne, empreinte: "g".repeat(16) }], ["en nombre", { ...bonne, empreinte: 1234567890123456 }]]) {
      const r = relire(p, d, ["--secrets-acceptes", acceptes("t14-forme", [entree])], { ...sansGitleaks, env: { ...sansGitleaks.env, RECETTE_TRACE: t } });
      ok(r.code === 2 && r.j.verdict === "REFUS" && /l'entrée n°1 : `empreinte`/.test(r.j.message || "") && !existsSync(t) && sansValeur(r), `${nom} : exit ${r.code} ${r.j.message}`);
    }
    const maj = blanc(p, d, acceptes("t14-majuscules", [{ ...bonne, empreinte: bonne.empreinte.toUpperCase() }]));
    ok(maj.code === 0 && maj.j.controle_secrets.verdict === "PASS" && maj.j.controle_secrets.acceptes.length === 1, `majuscules : exit ${maj.code} ${JSON.stringify(maj.j.controle_secrets)} ${maj.j.message || ""}`);
  });
  check("T7 ROUGE→VERT : le gabarit de motif que propose le refus (« <à écrire : …> »), recopié tel quel dans --secrets-acceptes, est refusé en code 2 : un emplacement entre chevrons ne dit pas pourquoi la valeur est factice", () => {
    const p = poste();
    const d = dossier("t7-chevrons", CONF);
    const r = blanc(p, d, acceptes("t7-chevrons", [E("config.txt", 3, "affectation-en-clair", "<à écrire : pourquoi la valeur est factice>")]));
    ok(r.code === 2 && /entre chevrons/.test(r.j.message || "") && /l'entrée n°1/.test(r.j.message || ""), `exit ${r.code} ${r.j.message}`);
  });
  check("T7 ROUGE→VERT : un constat de l'annexe se rend avec son chemin projet/…, et son remède --exclure donne le motif exact (le chemin du dépôt, sans projet/) ; le rejouer passe, l'exclusion comptée dans annexe.motifs ; un fichier de l'entrée n'a pas de --exclure à proposer", () => {
    const D = depotT7("t7-annexe", { "config/cle.txt": `# c\n# d\npassword = "${MDP}"\n`, "src/a.mjs": "export const a = 1;\n" });
    const p = poste();
    const r = relire(p, dossier("t7-annexe", { "note.md": "x\n" }), ["--a-blanc", "--annexe", D], sansGitleaks);
    const det = (r.j.controle_secrets && r.j.controle_secrets.detail) || [];
    ok(r.code === 2 && det.length === 1 && det[0].fichier === "projet/config/cle.txt" && det[0].ligne === 3 && det[0].regle === "affectation-en-clair" && det[0].exclure === "config/cle.txt", `exit ${r.code} ${JSON.stringify(r.j.controle_secrets)}`);
    ok((r.j.message || "").includes('--exclure "config/cle.txt"') && sansValeur(r), `message : ${r.j.message}`);
    const e = relire(p, dossier("t7-annexe-rejeu", { "note.md": "x\n" }), ["--a-blanc", "--annexe", D, "--exclure", "config/cle.txt"], sansGitleaks);
    ok(e.code === 0 && e.j.controle_secrets.verdict === "PASS" && e.j.annexe.motifs["config/cle.txt"] === 1, `rejeu de --exclure : exit ${e.code} ${JSON.stringify(e.j.annexe)} ${e.j.message || ""}`);
    const dossierSale = blanc(p, dossier("t7-entree", CONF), null);
    ok(dossierSale.j.controle_secrets.detail[0] && !("exclure" in dossierSale.j.controle_secrets.detail[0]), `un fichier de l'entrée porte un exclure : ${JSON.stringify(dossierSale.j.controle_secrets.detail)}`);
  });
  check("T7 ROUGE→VERT : l'annexe écarte dist/, build/ et .venv/ à toute profondeur, que l'oracle des secrets ne lit pas, chacun compté à part (exclus.dist, exclus.build, exclus.venv) ; un fichier dont le nom seul ressemble (docs/build.md) reste", () => {
    const D = depotT7("t7-dist", { "dist/a.js": "export const a = 1;\n", "build/b.js": "export const b = 1;\n", ".venv/lib/c.py": "c = 1\n", "src/dist/d.js": "export const d = 1;\n", "src/ok.mjs": "export const ok = 1;\n", "docs/build.md": "# Construire\n" });
    const p = poste();
    const d = dossier("t7-dist", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", D]);
    const e = (r.j.annexe && r.j.annexe.exclus) || {};
    ok(r.code === 0 && e.dist === 2 && e.build === 1 && e.venv === 1 && r.j.annexe.fichiers === 2, `exit ${r.code} exclus ${JSON.stringify(e)} fichiers ${r.j.annexe && r.j.annexe.fichiers} ${r.j.message || ""}`);
    ok(existsSync(join(d, "projet", "src", "ok.mjs")) && existsSync(join(d, "projet", "docs", "build.md")) && !existsSync(join(d, "projet", "dist")) && !existsSync(join(d, "projet", "build")) && !existsSync(join(d, "projet", ".venv")) && !existsSync(join(d, "projet", "src", "dist")), "dist/, build/ ou .venv/ est entré dans l'annexe, ou un fichier à garder en est sorti");
  });
  check("T7 ROUGE→VERT : la liste d'exclusions d'un dépôt est une donnée datée et sourcée (references/reglages-annexe.json, depots), lue par le lanceur : motifs appliqués et dits (annexe.exclusions_depot), motif sans effet signalé, --exclure en plus ; un arbre de travail lié retrouve la liste de son dépôt ; un dépôt absent de la liste n'a rien d'écarté", () => {
    const reel = JSON.parse(readFileSync(join(SKILL_REEL, "references", "reglages-annexe.json"), "utf8"));
    const fa = reel.depots && reel.depots["digit-ai-forge-agents"];
    ok(fa && Array.isArray(fa.exclure) && fa.exclure.length > 0 && fa.exclure.every((m) => typeof m === "string" && m.trim()) && typeof fa.date === "string" && typeof fa.source === "string" && fa.source.length > 40, `entrée de forge-agents absente ou sans date ni source : ${JSON.stringify(fa)}`);
    const D = depotT7("t7-liste", { "docs/exemple.md": "# Exemple\n", "src/a.mjs": "export const a = 1;\n", "fixtures/f.txt": "une fixture\n", "src/b.mjs": "export const b = 1;\n" });
    const reglages = join(T, "reglages-t7-liste.json");
    writeFileSync(reglages, JSON.stringify({ ...reel, depots: { "depot-t7-liste": { exclure: ["fixtures/", "docs/exemple.md", "inutile/**"], date: "2026-12-17", source: "recette de T7" } } }));
    const p = poste();
    const env = { AGENT_TIERS_REGLAGES_ANNEXE: reglages };
    const d = dossier("t7-liste", { "note.md": "x\n" });
    const r = relire(p, d, ["--annexe", D, "--exclure", "src/b.mjs"], { env });
    const a = r.j.annexe || {};
    ok(r.code === 0 && a.fichiers === 1 && existsSync(join(d, "projet", "src", "a.mjs")) && !existsSync(join(d, "projet", "fixtures")) && !existsSync(join(d, "projet", "docs", "exemple.md")) && !existsSync(join(d, "projet", "src", "b.mjs")), `exit ${r.code} annexe ${JSON.stringify(a)} ${r.j.message || ""}`);
    ok(a.exclus.motifs === 3 && a.exclusions_depot && a.exclusions_depot.depot === "depot-t7-liste" && a.exclusions_depot.motifs.join() === "fixtures/,docs/exemple.md,inutile/**" && a.exclusions_depot.date === "2026-12-17" && a.exclusions_depot.sans_effet.join() === "inutile/**", `exclusions du dépôt : ${JSON.stringify(a.exclusions_depot)}, exclus ${JSON.stringify(a.exclus)}`);
    const lie = join(T, "wt-t7-liste");
    gitF(D, "worktree", "add", "-q", lie, "-b", "autre-t7");
    const w = relire(p, dossier("t7-lie", { "note.md": "x\n" }), ["--a-blanc", "--annexe", lie], { env });
    ok(w.code === 0 && w.j.annexe.exclusions_depot && w.j.annexe.exclusions_depot.depot === "depot-t7-liste" && w.j.annexe.fichiers === 2, `arbre lié : exit ${w.code} ${JSON.stringify(w.j.annexe)} ${w.j.message || ""}`);
    const autre = depotT7("t7-autre", { "docs/exemple.md": "# Exemple\n", "src/a.mjs": "export const a = 1;\n" });
    const s = relire(p, dossier("t7-autre", { "note.md": "x\n" }), ["--a-blanc", "--annexe", autre], { env });
    ok(s.code === 0 && s.j.annexe.fichiers === 2 && !s.j.annexe.exclusions_depot, `dépôt hors liste : ${JSON.stringify(s.j.annexe)}`);
    const bad = join(T, "reglages-t7-mauvais.json");
    writeFileSync(bad, JSON.stringify({ ...reel, depots: { x: { exclure: "fixtures/", date: "2026-12-17", source: "recette de T7" } } }));
    const m = relire(p, dossier("t7-mauvais", { "note.md": "x\n" }), ["--a-blanc", "--annexe", autre], { env: { AGENT_TIERS_REGLAGES_ANNEXE: bad } });
    ok(m.code === 2 && /depots\.x/.test(m.j.message || "") && /réglages de l'annexe/.test(m.j.message || ""), `liste mal formée : exit ${m.code} ${m.j.message}`);
  });
  check("TF-3256 ROUGE→VERT : une entrée dont le fichier, la ligne ou la règle est faux ne fait rien passer : REFUS (code 2), constat toujours compté, l'entrée rendue dans `acceptes_inutiles` avec sa raison", () => {
    const p = poste();
    const d = dossier("acc-fausse", CONF);
    for (const [nom, entree, raison] of [["ligne", E("config.txt", 4, "affectation-en-clair"), /aucun constat bloquant à ce fichier, cette ligne et cette règle/],
      ["fichier", E("autre.txt", 3, "affectation-en-clair"), /aucun constat bloquant/], ["règle", E("config.txt", 3, "generic-api-key"), /aucun constat bloquant/]]) {
      const r = blanc(p, d, acceptes(`fausse-${nom}`, [entree]));
      const c = r.j.controle_secrets || {};
      ok(r.code === 2 && c.verdict === "REFUS" && c.constats === 1 && Array.isArray(c.acceptes) && !c.acceptes.length && c.acceptes_inutiles.length === 1 && raison.test(c.acceptes_inutiles[0].raison) && sansValeur(r), `${nom} : exit ${r.code} ${JSON.stringify(c)}`);
    }
  });
  check("TF-3256 ROUGE→VERT : un format de jeton reconnu (`ghp_`) reste REFUS même nommé, sous le nom d'une règle acceptable ou sous le sien ; un dossier qui porte aussi un constat accepté refuse seulement pour le jeton", () => {
    const p = poste();
    const d = dossier("acc-ghp", { "note.txt": `# note\njeton ${GHP}\n` });
    for (const regle of ["generic-api-key", "affectation-en-clair", "ghp_", "secret probable : token GitHub (ghp_)"]) {
      const r = blanc(p, d, acceptes("ghp", [E("note.txt", 2, regle)]));
      const c = r.j.controle_secrets || {};
      ok(r.code === 2 && c.verdict === "REFUS" && c.constats === 1 && !c.acceptes.length && c.acceptes_inutiles.length === 1 && sansValeur(r), `règle « ${regle} » : exit ${r.code} ${JSON.stringify(c)}`);
    }
    const r1 = blanc(p, d, acceptes("ghp-non-acceptable", [E("note.txt", 2, "ghp_")]));
    ok(/règle non acceptable/.test((r1.j.controle_secrets.acceptes_inutiles[0] || {}).raison || ""), `raison : ${JSON.stringify(r1.j.controle_secrets.acceptes_inutiles)}`);
    const m = dossier("acc-mixte", { ...CONF, "note.txt": `# note\njeton ${GHP}\n` });
    const r = blanc(p, m, acceptes("mixte", [E("config.txt", 3, "affectation-en-clair"), E("note.txt", 2, "affectation-en-clair")]));
    const c = r.j.controle_secrets || {};
    ok(r.code === 2 && c.verdict === "REFUS" && c.constats === 1 && JSON.stringify(c.fichiers_en_cause) === JSON.stringify(["note.txt"]) && c.acceptes.length === 1 && c.acceptes[0].fichier === "config.txt" && /1 autre\(s\) accepté\(s\)/.test(r.j.message || "") && sansValeur(r), `mixte : exit ${r.code} ${JSON.stringify(c)} ${r.j.message}`);
  });
  check("TF-3256 ROUGE→VERT : un motif de moins de 20 caractères, une entrée mal formée, un fichier illisible ou vide refusent l'appel (code 2, message nommant le rang et la clé, jamais la valeur) avant tout lancement ; un motif de 20 caractères passe", () => {
    const p = poste();
    const d = dossier("acc-motif", CONF);
    const t = trace("acc-motif");
    const vingt = "valeur de fixture ab";
    const court = vingt.slice(0, 19);
    ok(vingt.length === 20 && court.length === 19, "bornes du banc");
    for (const [nom, contenu, motif] of [["motif de 19 caractères", [E("config.txt", 3, "affectation-en-clair", court)], /entrée n°1 : `motif` de 20 caractères au moins/],
      ["ligne à 0", [E("config.txt", 0, "affectation-en-clair")], /entrée n°1 : `ligne`/], ["ligne en texte", [{ ...E("config.txt", 3, "affectation-en-clair"), ligne: "3" }], /`ligne`/],
      ["fichier absent", [{ ligne: 3, regle: "affectation-en-clair", motif: MOTIF }], /`fichier`/], ["règle absente", [{ fichier: "config.txt", ligne: 3, motif: MOTIF }], /`regle`/],
      ["seconde entrée fautive", [E("config.txt", 3, "affectation-en-clair"), E("config.txt", 3, "affectation-en-clair", "court")], /entrée n°2 : `motif`/],
      ["un objet", "{}", /tableau JSON non vide/], ["un tableau vide", "[]", /tableau JSON non vide/], ["pas du JSON", "ceci n'est pas du json", /pas un JSON lisible/]]) {
      const r = relire(p, d, ["--secrets-acceptes", acceptes("mal-forme", contenu)], { ...sansGitleaks, env: { ...sansGitleaks.env, RECETTE_TRACE: t } });
      ok(r.code === 2 && r.j.verdict === "REFUS" && motif.test(r.j.message || "") && !existsSync(t) && sansValeur(r), `${nom} : exit ${r.code} ${r.j.message}`);
    }
    const a = blanc(p, d, join(T, "acceptes-absent.json"));
    ok(a.code === 2 && /--secrets-acceptes attendu/.test(a.j.message || ""), `fichier absent : exit ${a.code} ${a.j.message}`);
    const v = blanc(p, d, acceptes("vingt", [E("config.txt", 3, "affectation-en-clair", vingt)]));
    ok(v.code === 0 && v.j.controle_secrets.verdict === "PASS" && v.j.controle_secrets.acceptes.length === 1, `motif de 20 caractères : exit ${v.code} ${JSON.stringify(v.j.controle_secrets)} ${v.j.message || ""}`);
  });
  check("TF-3256 ROUGE→VERT : une entrée qui ne correspond à aucun constat ne bloque pas : PASS, rendue dans `acceptes_inutiles` ; avec une entrée exacte, `acceptes` et `acceptes_inutiles` se partagent", () => {
    const p = poste();
    const propre = blanc(p, dossier("acc-propre", { "note.md": "rien à signaler\n" }), acceptes("inutile", [E("note.md", 1, "affectation-en-clair")]));
    const c = propre.j.controle_secrets || {};
    ok(propre.code === 0 && c.verdict === "PASS" && !c.acceptes.length && c.acceptes_inutiles.length === 1 && c.acceptes_inutiles[0].fichier === "note.md" && c.acceptes_inutiles[0].motif === MOTIF && /aucun constat bloquant/.test(c.acceptes_inutiles[0].raison), `exit ${propre.code} ${JSON.stringify(c)}`);
    const r = blanc(p, dossier("acc-partage", CONF), acceptes("partage", [E("config.txt", 3, "affectation-en-clair"), E("config.txt", 9, "affectation-en-clair")]));
    const d = r.j.controle_secrets || {};
    ok(r.code === 0 && d.verdict === "PASS" && d.acceptes.length === 1 && d.acceptes[0].ligne === 3 && d.acceptes_inutiles.length === 1 && d.acceptes_inutiles[0].ligne === 9, `exit ${r.code} ${JSON.stringify(d)}`);
  });
  check("TF-3256 ROUGE→VERT : sans l'option, la sortie et le journal gardent leurs clés ; avec elle, le journal ajoute le seul nombre `secrets_acceptes`, sans fichier, ligne, règle ni motif", () => {
    const p = poste();
    const avec = relire(p, dossier("acc-journal", { ...CONF, "note.md": "x\n" }), ["--secrets-acceptes", acceptes("journal", [E("config.txt", 3, "affectation-en-clair")])], sansGitleaks);
    ok(avec.code === 0 && avec.j.verdict === "PASS" && avec.j.controle_secrets.acceptes.length === 1, `avec : exit ${avec.code} ${avec.j.verdict} ${avec.j.message || ""} ${JSON.stringify(avec.j.controle_secrets)}`);
    const sans = relire(p, dossier("acc-journal-sans", { "note.md": "x\n" }), [], sansGitleaks);
    ok(sans.code === 0 && sans.j.controle_secrets.verdict === "PASS" && !("acceptes" in sans.j.controle_secrets) && !("acceptes_inutiles" in sans.j.controle_secrets), `sans : ${JSON.stringify(sans.j.controle_secrets)}`);
    const [l1, l2] = journalDe(p);
    ok(l1 && l1.secrets_acceptes === 1 && l2 && !("secrets_acceptes" in l2), `journal : ${JSON.stringify([l1, l2])}`);
    ok(!/config|affectation|facti|motif/.test(JSON.stringify(l1)), `le journal porte un fichier, une règle ou un motif : ${JSON.stringify(l1)}`);
  });
  check("TF-3256 ROUGE→VERT : l'option va aux gestes relire, concevoir et image, et à eux seuls (transcrire et etat la refusent en code 2) ; concevoir et image acceptent aussi", () => {
    const p = poste();
    const dConcevoir = dossier("acc-concevoir", { "brief.md": `# brief\n# de recette\npassword = "${MDP}"\n` });   // T14 : l'entrée suit la ligne écrite, le dossier se pose d'abord
    const f = acceptes("gestes", [E("brief.md", 3, "affectation-en-clair")]);
    const c = p.lancer(["concevoir", "--agent", "codex", "--dossier", dConcevoir, "--consigne", consigne("acc-concevoir"), "--secrets-acceptes", f, "--a-blanc"], sansGitleaks);
    ok(c.code === 0 && c.j.controle_secrets.verdict === "PASS" && c.j.controle_secrets.acceptes.length === 1, `concevoir : exit ${c.code} ${JSON.stringify(c.j.controle_secrets)} ${c.j.message || ""}`);
    const i = p.lancer(["image", "--agent", "codex", "--dossier", dossier("acc-image", { "ref.txt": `# réf\n# de recette\npassword = "${MDP}"\n` }), "--prompt", "un phare", "--nom", "phare.png", "--secrets-acceptes", acceptes("image", [E("ref.txt", 3, "affectation-en-clair")]), "--a-blanc"], sansGitleaks);
    ok(i.code === 0 && i.j.controle_secrets.verdict === "PASS" && i.j.controle_secrets.acceptes.length === 1, `image : exit ${i.code} ${JSON.stringify(i.j.controle_secrets)} ${i.j.message || ""}`);
    const t = p.lancer(["transcrire", "--agent", "antigravity", "--dossier", dossier("acc-transcrire", { "a.mp3": "x" }), "--audio", "a.mp3", "--secrets-acceptes", f, "--a-blanc"]);
    ok(t.code === 2 && /--secrets-acceptes/.test(t.j.message || ""), `transcrire : exit ${t.code} ${t.j.message}`);
    const e = p.lancer(["etat", "--secrets-acceptes", f, "--a-blanc"]);
    ok(e.code === 2 && /--secrets-acceptes/.test(e.j.message || ""), `etat : exit ${e.code} ${e.j.message}`);
  });

  // gitleaks simulé : un rapport imposé, lu par la copie de node nommée gitleaks.exe (Windows seulement, comme F-04 du self-test de quality-oracles).
  if (!win) ok("TF-3256 gitleaks simulé : banc non joué hors Windows (copie de node nommée gitleaks.exe) — rien n'est dit prouvé ici");
  else {
    const FAUX = join(T, "faux-gitleaks"); mkdirSync(FAUX, { recursive: true });
    copyFileSync(process.execPath, join(FAUX, "gitleaks.exe"));
    const PRECHARGE = join(FAUX, "precharge.cjs");
    writeFileSync(PRECHARGE, [
      'const fs = require("node:fs"), path = require("node:path");',
      'if (path.basename(process.argv[1] || "") === "detect") {',
      '  if (process.env.FAUX_GITLEAKS_SANS_RAPPORT === "1") { process.stderr.write("WRN leaks found: 1\\n"); process.exit(1); }   // TF-3283 : fuite annoncée, aucun rapport écrit',
      '  if (process.env.FAUX_GITLEAKS_SANS_RAPPORT === "ftl") { process.stderr.write("FTL Report path is not writable\\n"); process.exit(1); }   // TF-3301 : erreur fatale de gitleaks',
      '  const a = process.argv.slice(2), val = (n) => a[a.indexOf(n) + 1], cible = val("-s");',
      '  const entrees = JSON.parse(fs.readFileSync(process.env.FAUX_GITLEAKS_RAPPORT, "utf8"));',
      '  const lus = entrees.map((e) => { let f = path.join(cible, e.File); for (let n = 0; n < 20; n++) { const c = path.join(cible, "c" + n, e.File); if (fs.existsSync(c)) { f = c; break; } } return { RuleID: e.RuleID, File: f, StartLine: e.StartLine, Match: "", Secret: "" }; });',
      '  fs.writeFileSync(val("--report-path"), JSON.stringify(lus));',
      '  process.exit(lus.length ? 1 : 0);',
      '}', ''].join("\n"));
    const simule = (nom, rapport) => {
      const f = join(FAUX, `${nom}.json`); writeFileSync(f, JSON.stringify(rapport));
      return { env: { [cle]: [FAUX, gitExe ? dirname(gitExe) : "", sys32].filter(Boolean).join(sep2), NODE_OPTIONS: `--require=${PRECHARGE.split(sep).join("/")}`, FAUX_GITLEAKS_RAPPORT: f } };
    };
    const G = (regle, fichier, ligne) => ({ RuleID: regle, File: fichier, StartLine: ligne });
    const DOS = { "src/conf.txt": "# configuration de recette\nrien a signaler\nrien non plus\n" };
    check("TF-3256 ROUGE→VERT : `generic-api-key` de gitleaks (simulé) est acceptée par fichier, ligne et règle ; une autre règle de gitleaks reste REFUS même nommée, sous son nom comme sous celui de generic-api-key", () => {
      const p = poste();
      const g = simule("deux", [G("generic-api-key", "src/conf.txt", 2), G("aws-access-token", "src/conf.txt", 3)]);
      const d = dossier("acc-gitleaks", DOS);
      const sans = relire(p, d, ["--a-blanc"], g);
      ok(sans.code === 2 && sans.j.controle_secrets.constats === 2, `sans l'option : exit ${sans.code} ${JSON.stringify(sans.j.controle_secrets)}`);
      const r = relire(p, d, ["--a-blanc", "--secrets-acceptes", acceptes("gitleaks", [E("src/conf.txt", 2, "generic-api-key"), E("src/conf.txt", 3, "aws-access-token"), E("src/conf.txt", 3, "generic-api-key")])], g);
      const c = r.j.controle_secrets || {};
      ok(r.code === 2 && c.verdict === "REFUS" && c.constats === 1 && c.acceptes.length === 1 && c.acceptes[0].ligne === 2 && c.acceptes_inutiles.length === 2 && /règle non acceptable/.test(c.acceptes_inutiles[0].raison) && /1 autre\(s\) accepté\(s\)/.test(r.j.message || ""), `exit ${r.code} ${JSON.stringify(c)} ${r.j.message}`);
      const seule = simule("seule", [G("generic-api-key", "src/conf.txt", 2)]);
      const v = relire(p, d, ["--a-blanc", "--secrets-acceptes", acceptes("gitleaks-seule", [E("src/conf.txt", 2, "generic-api-key")])], seule);
      ok(v.code === 0 && v.j.controle_secrets.verdict === "PASS" && v.j.controle_secrets.acceptes.length === 1, `generic-api-key seule : exit ${v.code} ${JSON.stringify(v.j.controle_secrets)} ${v.j.message || ""}`);
      const f = relire(p, d, ["--a-blanc", "--secrets-acceptes", acceptes("gitleaks-faux", [E("src/conf.txt", 5, "generic-api-key")])], seule);
      ok(f.code === 2 && f.j.controle_secrets.constats === 1 && f.j.controle_secrets.acceptes_inutiles.length === 1, `ligne fausse : exit ${f.code} ${JSON.stringify(f.j.controle_secrets)}`);
    });
    check("TF-3256 ROUGE→VERT : une `generic-api-key` d'un fichier de l'annexe projet/ s'accepte par son chemin projet/…, la ligne et la règle ; le chemin sans projet/ ne la nomme pas", () => {
      const r0 = join(T, "depot-acc-annexe"); mkdirSync(join(r0, "src"), { recursive: true });
      gitF(r0, "init", "-q"); writeFileSync(join(r0, "src", "conf.txt"), "# configuration de recette\nrien a signaler\n"); gitF(r0, "add", "-A"); gitF(r0, "commit", "-q", "-m", "fixture");
      const p = poste();
      const g = simule("annexe", [G("generic-api-key", "projet/src/conf.txt", 2)]);
      const bon = relire(p, dossier("acc-annexe", { "note.md": "x\n" }), ["--a-blanc", "--annexe", r0, "--secrets-acceptes", acceptes("annexe", [E("projet/src/conf.txt", 2, "generic-api-key", MOTIF, empreinteDeLigne("rien a signaler"))])], g);
      ok(bon.code === 0 && bon.j.controle_secrets.verdict === "PASS" && bon.j.controle_secrets.acceptes[0].fichier === "projet/src/conf.txt", `exit ${bon.code} ${JSON.stringify(bon.j.controle_secrets)} ${bon.j.message || ""}`);
      const mauvais = relire(p, dossier("acc-annexe-faux", { "note.md": "x\n" }), ["--a-blanc", "--annexe", r0, "--secrets-acceptes", acceptes("annexe-faux", [E("src/conf.txt", 2, "generic-api-key")])], g);
      ok(mauvais.code === 2 && mauvais.j.controle_secrets.constats === 1 && /projet\/src\/conf\.txt/.test(mauvais.j.message || ""), `exit ${mauvais.code} ${JSON.stringify(mauvais.j.controle_secrets)} ${mauvais.j.message}`);
    });
    // TF-3283 : sous charge, un gitleaks qui sort en code 1 sans rapport lisible rend, par oracle-secrets, un constat bloquant sans fichier ni règle ; le lanceur refuse
    // (fermé sur panne) et le dit, avec un motif (un REFUS sans motif a rendu « motif undefined » le 17/12/2026). Un constat localisé ne porte jamais cette mention.
    check("TF-3283 ROUGE→VERT : un gitleaks (simulé) qui annonce une fuite sans rapport lisible rend un REFUS qui le dit (constat sans emplacement, motif posé) ; un vrai constat localisé reste un REFUS sans cette mention", () => {
      const p = poste();
      const d = dossier("sans-rapport", DOS);
      const g = simule("sans-rapport", []);
      const r = relire(p, d, ["--a-blanc"], { env: { ...g.env, FAUX_GITLEAKS_SANS_RAPPORT: "1" } });
      const c = r.j.controle_secrets || {};
      ok(r.code === 2 && r.j.verdict === "REFUS" && c.verdict === "REFUS" && c.sans_emplacement === true && c.constats === 1, `exit ${r.code} ${JSON.stringify(c)} ${r.j.message || ""}`);
      ok(/aucun constat n'est localisé/.test(r.j.message || "") && /fuites sans rapport lisible/.test(r.j.message || "") && r.j.motif === r.j.message, `message : ${r.j.message} ; motif : ${r.j.motif}`);
      const reel = relire(p, d, ["--a-blanc"], simule("avec-constat", [G("aws-access-token", "src/conf.txt", 3)]));
      ok(reel.code === 2 && reel.j.controle_secrets.constats === 1 && reel.j.controle_secrets.sans_emplacement === undefined && !/aucun constat n'est localisé/.test(reel.j.message || "") && typeof reel.j.motif === "string" && reel.j.motif.length > 0, `constat localisé : exit ${reel.code} ${JSON.stringify(reel.j.controle_secrets)} ${reel.j.message}`);
    });
    // TF-3301 : un gitleaks en erreur fatale (code 1, « FTL », sans rapport ni fuite annoncée) n'est plus une fuite pour oracle-secrets : le lanceur ne refuse plus.
    check("TF-3301 ROUGE→VERT : un gitleaks (simulé) en erreur fatale, sans fuite annoncée, ne fait plus refuser le geste : le contrôle des secrets rend PASS", () => {
      const p = poste();
      const r = relire(p, dossier("ftl", DOS), ["--a-blanc"], { env: { ...simule("ftl", []).env, FAUX_GITLEAKS_SANS_RAPPORT: "ftl" } });
      ok(r.code === 0 && r.j.controle_secrets && r.j.controle_secrets.verdict === "PASS" && !r.j.controle_secrets.sans_emplacement, `exit ${r.code} ${JSON.stringify(r.j.controle_secrets)} ${r.j.message || ""}`);
    });
  }
}

// ——— T16 (lot trio-l2g, revue 20261217a) — la base scellée : les contrôles avant envoi se jouent une fois pour les 2 agents ———
// Le lanceur appelé seul garde ses 2 contrôles (porte des noms, oracle des secrets). `--a-blanc` rend l'empreinte de ce que ces contrôles jugent (`empreinte_base` :
// fichiers de la vue et leur contenu, demande de l'appelant, constats acceptés ; jamais le texte écrit par le lanceur propre à chaque agent) ; avec
// `--base-scellee <f.json>` (écrit par trio.mjs), le lanceur ne rejoue pas les contrôles quand son empreinte concorde, et les rejoue sinon. La porte et l'oracle
// de ces cas comptent leurs appels dans un fichier.
{
  const compteur = join(T, "compteur-t16.txt");
  const compte = (quoi) => `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(compteur)}, "${quoi}\\n");\nprocess.stdout.write(JSON.stringify({ verdict: "PASS", findings: [], non_juge: [] }));\nprocess.exit(0);\n`;
  const lignes = () => (existsSync(compteur) ? readFileSync(compteur, "utf8").split("\n").filter(Boolean) : []);
  const compter = (quoi) => lignes().filter((l) => l === quoi).length;
  const remettre = () => rmSync(compteur, { force: true });
  const lanceur = copieSkill("t16", { avecSkillMd: true, porte: compte("noms"), secrets: compte("secrets") });
  const sceau = (nom, a, plus = {}) => { const f = join(T, `sceau-${nom}.json`); writeFileSync(f, JSON.stringify({ version: 1, empreinte: a.j.empreinte_base, controle_noms: a.j.controle_noms, controle_secrets: a.j.controle_secrets, ...plus })); return f; };
  const p = poste();
  const d = dossier("t16", { "note.md": "Une note à relire.\n" });
  check("T16 ROUGE→VERT : sans --base-scellee, le lanceur joue la porte des noms et l'oracle des secrets (1 appel chacun par lancement) ; --a-blanc rend empreinte_base, la même pour les 2 agents et à chaque appel, une autre quand le dossier change", () => {
    remettre();
    const a = relire(p, d, ["--a-blanc"], { lanceur });
    ok(a.code === 0 && a.j.verdict === "A_BLANC" && compter("noms") === 1 && compter("secrets") === 1, `1er appel : exit ${a.code} ${a.j.verdict} ${a.j.message || ""} ; noms ${compter("noms")}, secrets ${compter("secrets")}`);
    ok(/^[0-9a-f]{64}$/.test(a.j.empreinte_base || ""), `empreinte_base : ${a.j.empreinte_base}`);
    ok(relire(p, d, ["--a-blanc"], { lanceur }).j.empreinte_base === a.j.empreinte_base, "l'empreinte change d'un appel à l'autre");
    ok(relire(p, d, ["--a-blanc"], { lanceur, agent: "antigravity" }).j.empreinte_base === a.j.empreinte_base, "l'empreinte dépend de l'agent");
    ok(relire(p, dossier("t16-autre", { "note.md": "Une autre note.\n" }), ["--a-blanc"], { lanceur }).j.empreinte_base !== a.j.empreinte_base, "un dossier différent a la même empreinte");
    const c = (nom, texte) => relire(p, d, ["--a-blanc"], { lanceur, consigne: consigne(nom, texte) }).j.empreinte_base;
    ok(c("t16-c1", "Relis note.md à charge.") !== c("t16-c2", "Relis note.md avec indulgence."), "une autre consigne de l'appelant a la même empreinte");
    const acceptes = join(T, "acceptes-t16.json"); writeFileSync(acceptes, JSON.stringify([{ fichier: "note.md", ligne: 1, regle: "generic-api-key", motif: "valeur factice d'une fixture de recette, sans service" }]));
    ok(relire(p, d, ["--a-blanc", "--secrets-acceptes", acceptes], { lanceur }).j.empreinte_base !== a.j.empreinte_base, "les constats acceptés n'entrent pas dans l'empreinte");
    const i1 = p.lancer(["image", "--agent", "codex", "--dossier", dossier("t16-img", {}), "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"], { lanceur }).j.empreinte_base;
    const i2 = p.lancer(["image", "--agent", "antigravity", "--dossier", dossier("t16-img2", {}), "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"], { lanceur }).j.empreinte_base;
    ok(/^[0-9a-f]{64}$/.test(i1 || "") && i1 === i2, `image : la consigne propre à chaque agent entre dans l'empreinte (${i1} / ${i2})`);
  });
  check("T16 ROUGE→VERT : avec une base scellée dont l'empreinte concorde, le lanceur ne joue NI la porte des noms NI l'oracle des secrets (0 appel), l'agent est lancé, la sortie dit la base utilisée et reprend les 2 verdicts ; concevoir et image aussi", () => {
    remettre();
    const a = relire(p, d, ["--a-blanc"], { lanceur });
    const f = sceau("ok", a);
    remettre();
    const t = trace("t16-reuse");
    const r = relire(p, d, ["--base-scellee", f], { lanceur, env: { RECETTE_TRACE: t } });
    ok(r.code === 0 && r.j.verdict === "PASS" && existsSync(t), `exit ${r.code} ${r.j.verdict} ${r.j.message || ""} ; agent lancé : ${existsSync(t)}`);
    ok(compter("noms") === 0 && compter("secrets") === 0, `contrôles rejoués : noms ${compter("noms")}, secrets ${compter("secrets")}`);
    ok(r.j.base_scellee === "utilisée" && r.j.controle_noms.verdict === "PASS" && r.j.controle_noms.base_scellee === true && r.j.controle_secrets.verdict === "PASS" && r.j.controle_secrets.base_scellee === true, `sortie : ${r.j.base_scellee} ${JSON.stringify([r.j.controle_noms, r.j.controle_secrets])}`);
    const c = p.lancer(["concevoir", "--agent", "codex", "--dossier", d, "--consigne", consigne("t16-cv", "Refais note.md."), "--a-blanc"], { lanceur });
    remettre();
    const cr = p.lancer(["concevoir", "--agent", "antigravity", "--dossier", d, "--consigne", consigne("t16-cv", "Refais note.md."), "--base-scellee", sceau("concevoir", c)], { lanceur, env: { RECETTE_TRACE: trace("t16-cv") } });
    ok(cr.j.base_scellee === "utilisée" && compter("noms") === 0 && compter("secrets") === 0, `concevoir : ${cr.j.base_scellee} noms ${compter("noms")}, secrets ${compter("secrets")} ${cr.j.message || ""}`);
    const im = p.lancer(["image", "--agent", "codex", "--dossier", dossier("t16-im", {}), "--prompt", "un phare", "--nom", "phare.png", "--a-blanc"], { lanceur });
    remettre();
    const ir = p.lancer(["image", "--agent", "antigravity", "--dossier", dossier("t16-im2", {}), "--prompt", "un phare", "--nom", "phare.png", "--base-scellee", sceau("image", im)], { lanceur, env: { RECETTE_TRACE: trace("t16-im") } });
    ok(ir.j.base_scellee === "utilisée" && compter("noms") === 0 && compter("secrets") === 0, `image : ${ir.j.base_scellee} noms ${compter("noms")}, secrets ${compter("secrets")} ${ir.j.message || ""}`);
  });
  check("T16 ROUGE→VERT : une empreinte qui ne concorde pas (dossier modifié depuis le sceau), un fichier de sceau absent, illisible, d'une autre version ou dont un verdict n'est pas sûr (secrets FAIL, noms REFUS) : le lanceur rejoue ses 2 contrôles et le dit, il ne laisse jamais partir sur un sceau douteux", () => {
    remettre();
    const a = relire(p, d, ["--a-blanc"], { lanceur });
    const modifie = dossier("t16-modifie", { "note.md": "Une note modifiée après le sceau.\n" });
    const illisible = join(T, "sceau-illisible.json"); writeFileSync(illisible, "{ pas du JSON");
    const cas = [["empreinte différente", modifie, sceau("ok2", a), /empreinte/], ["fichier absent", d, join(T, "sceau-absent.json"), /illisible|absent/], ["fichier illisible", d, illisible, /illisible|absent/],
      ["autre version", d, sceau("version", a, { version: 2 }), /version|contenu/], ["secrets non PASS", d, sceau("fail", a, { controle_secrets: { verdict: "FAIL" } }), /contenu|verdict/],
      ["noms REFUS", d, sceau("refus", a, { controle_noms: { verdict: "REFUS" } }), /contenu|verdict/]];
    for (const [nom, dossierCas, f, motif] of cas) {
      remettre();
      const r = relire(p, dossierCas, ["--base-scellee", f], { lanceur, env: { RECETTE_TRACE: trace(`t16-${nom.replace(/\W/g, "")}`) } });
      ok(compter("noms") === 1 && compter("secrets") === 1 && typeof r.j.base_scellee === "string" && /^écartée/.test(r.j.base_scellee) && motif.test(r.j.base_scellee) && !(r.j.controle_secrets || {}).base_scellee, `${nom} : noms ${compter("noms")}, secrets ${compter("secrets")}, base_scellee « ${r.j.base_scellee} », exit ${r.code} ${r.j.message || ""}`);
    }
  });
  check("T16 ROUGE→VERT : --base-scellee n'ouvre aucune voie qui contourne un refus — un dossier qui porte un nom interdit refuse l'envoi (code 2) même avec une base scellée sur un dossier propre : l'empreinte diffère, la porte réelle rejoue", () => {
    const propre = dossier("t16-propre", { "note.md": "Une note sans nom.\n" });
    // La porte et l'oracle réels du skill frère (table de noms fictive du banc), sans compteur.
    const a = relire(p, propre, ["--a-blanc"]);
    ok(a.code === 0 && a.j.verdict === "A_BLANC" && a.j.controle_noms.verdict === "PASS", `à blanc réel : exit ${a.code} ${a.j.message || ""}`);
    const sale = dossier("t16-sale", { "note.md": `Le client ${NOM_FICTIF} demande une relecture.\n` });
    const r = relire(p, sale, ["--base-scellee", sceau("sale", a)]);
    ok(r.code === 2 && r.j.verdict === "REFUS" && r.j.controle_noms && r.j.controle_noms.verdict === "REFUS" && sansLeNom(r), `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  });
}

rmSync(T, { recursive: true, force: true });
console.log(`lancement : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
