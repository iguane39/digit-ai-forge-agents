#!/usr/bin/env node
/**
 * recette-phases.mjs — recette du lot trio-phases (décision 330 (c) du porteur, 28/12/2026) : `trio.mjs phases ouvrir|produire|consolider|isto|clore`, sans aucun agent réel.
 * Un faux lanceur, désigné par TRIO_LANCEUR_JS, tient lieu d'agent-tiers.mjs (comme dans recette-trio.mjs) ; trio.mjs et confronter.mjs sont les vrais. Chaque règle de
 * phases.mjs porte son cas rouge et son cas vert : demande d'origine, scellé de Claude, cloisonnement, aveugle, rubrique, consolidation tracée, enchaînement, ISTO obligatoire,
 * dégradés, reprise, journal. Le faux lanceur note chaque appel (consigne reçue, contenu du dossier et empreintes) : un cas rouge prouve aussi que rien n'est parti.
 * Usage : node recette-phases.mjs · RECETTE_SEULEMENT=<motif> ne joue que les cas dont le nom le porte · exit 0 = vert, 1 = au moins un cas rouge.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, copyFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { extraireBloc, gardeAveugle, gardeDemande, gardeQualites, gardePrecedente, extraitRetrouve, lireBlocJson, jugerJugement, consigneIsto, bloc, QUALITES_ISTO, bilanPhases, BRIEFS_DEFAUT,
  gardeBrief, gardeCloisonnementCritique, gardeAveugleDossier, controlerCritique, paragraphesTouches, jugerCritiques, sortsDus, jugerSorts, consigneCritique, consigneJuge } from "./phases.mjs";
import { relecturesOuvertes } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const TRIO = join(ICI, "trio.mjs");
let pass = 0, fail = 0;
const filtre = process.env.RECETTE_SEULEMENT ? new RegExp(process.env.RECETTE_SEULEMENT, "i") : null;
const check = (nom, fn) => { if (filtre && !filtre.test(nom)) return; try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const sha = (x) => createHash("sha256").update(x).digest("hex");
const T = mkdtempSync(join(tmpdir(), "recette-phases-"));
const NOMS_AGENTS = /claude|codex|gemini|antigravity|anthropic|openai/i;
// Lot trio-critique : le temps de critique est actif par défaut. Les cas du lot trio-phases qui jugent le parcours de la version 1.28.0 (produire, juger, consolider) ouvrent
// leur chaîne avec --sans-critique, qui le garde tel quel ; leurs assertions ne changent pas. Les cas du lot trio-critique jugent la chaîne par défaut.
const SANS = ["--sans-critique"];

// Le faux lanceur : `etat` rend les agents de FAUX_DISPONIBLES ; `--a-blanc` rend une base scellée ; concevoir écrit le livrable nommé par --livrables ; relire rend un constat
// prouvé sur le livrable ; FAUX_<AGENT>=fail-delai rend un FAIL au délai à chaque essai (trio.mjs relance une fois, à délai doublé). Chaque geste se note dans FAUX_JOURNAL.
const FAUX = join(T, "faux-lanceur.cjs");
writeFileSync(FAUX, `const fs = require("fs"), path = require("path"), crypto = require("crypto");
const [geste, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
const J = process.env.FAUX_JOURNAL;
const noter = (o) => { if (J) fs.appendFileSync(J, JSON.stringify(o) + "\\n"); };
const lire = () => (J && fs.existsSync(J) ? fs.readFileSync(J, "utf8").split("\\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
// Lot trio-critique : FAUX_JOURNAL_GESTES=1 écrit au journal des gestes du poste la ligne que le vrai lanceur écrirait (demande, objet, parcours, chaine, temps), que le bilan
// et le refus des relectures du porteur ouvertes lisent.
const journalGestes = (o) => {
  const d = process.env.FORGE_UTILISATEUR_DIR, ch = process.env.AGENT_TIERS_CHAINE || "";
  if (!process.env.FAUX_JOURNAL_GESTES || !d || !["relire", "concevoir"].includes(geste) || !["PASS", "PARTIEL", "FAIL"].includes(o.verdict)) return;
  fs.mkdirSync(d, { recursive: true });
  fs.appendFileSync(path.join(d, "agents-tiers-journal.jsonl"), JSON.stringify({ ts: new Date().toISOString(), geste, agent: opt("--agent"), duree_s: 1, verdict: o.verdict, demande: process.env.AGENT_TIERS_DEMANDE || null,
    essai: Number(process.env.AGENT_TIERS_ESSAI || 1), objet: opt("--objet"), parcours: process.env.AGENT_TIERS_PARCOURS || "hors parcours", fichiers_ecrits: (o.fichiers_ecrits || []).length,
    ...(/^[0-9a-f]{12}$/.test(ch) ? { chaine: ch } : {}), ...(geste === "relire" && process.env.AGENT_TIERS_TEMPS === "critique" ? { temps: "critique" } : {}) }) + "\\n");
};
const rendre = (o, code) => { journalGestes(o); process.stdout.write(JSON.stringify(o)); process.exit(code); };
if (geste === "etat") {
  const d = (process.env.FAUX_DISPONIBLES ?? "codex,antigravity").split(",").filter(Boolean), cible = opt("--agent"), agents = {};
  for (const ag of ["codex", "antigravity"].filter((x) => !cible || x === cible)) agents[ag] = { installe: d.includes(ag), connecte: d.includes(ag), disponible: d.includes(ag), dernier_succes: d.includes(ag) ? new Date().toISOString() : null };
  const disp = Object.keys(agents).filter((ag) => agents[ag].disponible);
  rendre({ verdict: disp.length ? "PRET" : "CLAUDE_SEUL", agents, disponibles: disp, annonce: null }, 0);
}
if (geste === "verifier-extraits") rendre({ verdict: "PASS", controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } }, 0);
const agent = opt("--agent"), dossier = opt("--dossier");
const lister = (d, p) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(path.join(d, e.name), p + e.name + "/") : [p + e.name]));
const contenu = lister(dossier, "").sort();
const empreintes = Object.fromEntries(contenu.map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(dossier, f))).digest("hex")]));
if (a.includes("--a-blanc")) {
  noter({ geste, a_blanc: true });
  rendre({ verdict: "A_BLANC", geste, agent, empreinte_base: crypto.createHash("sha256").update(geste + JSON.stringify(contenu)).digest("hex"), controle_noms: { verdict: "PASS" }, controle_secrets: { verdict: "PASS" } }, 0);
}
const mode = process.env["FAUX_" + String(agent).toUpperCase()] || "pass";
const essai = lire().filter((x) => x.agent === agent && x.geste === geste).length + 1;
noter({ agent, geste, essai, delai: opt("--delai"), consigne: fs.readFileSync(opt("--consigne"), "utf8"), contenu, empreintes, parcours: process.env.AGENT_TIERS_PARCOURS || null, objet: opt("--objet"), chaine_env: process.env.AGENT_TIERS_CHAINE || null, temps_env: process.env.AGENT_TIERS_TEMPS || null });
const base = { geste, agent, modele: "faux", dossier, fichiers_ecrits: [] };
if (mode === "fail-delai") { const d = Number(opt("--delai") || 900); rendre({ ...base, verdict: "FAIL", statut: "delai depasse", json: null, delai_atteint: true, delai_s: d, motif: "délai atteint (recette)" }, 1); }
// Lot trio-critique : au temps de critique (AGENT_TIERS_TEMPS=critique), relire rend 2 critiques par production du dossier : une majeure sur sa première ligne, une mineure sur
// la ligne « La piste… ». FAUX_<AGENT>_CRITIQUE : extrait-faux (la première critique cite un passage absent), nom (son constat nomme un modèle), fail-delai (FAIL au délai).
const modeCritique = process.env.AGENT_TIERS_TEMPS === "critique" ? (process.env["FAUX_" + String(agent).toUpperCase() + "_CRITIQUE"] || "pass") : null;
if (modeCritique === "fail-delai") { const d = Number(opt("--delai") || 900); rendre({ ...base, verdict: "FAIL", statut: "delai depasse", json: null, delai_atteint: true, delai_s: d, motif: "délai atteint au temps de critique (recette)" }, 1); }
if (geste === "relire" && modeCritique) {
  const prods = contenu.filter((f) => /^[A-Z]\\//.test(f)), lignesDe = (f) => fs.readFileSync(path.join(dossier, f), "utf8").split("\\n");
  const critiques = prods.flatMap((f, i) => {
    const ls = lignesDe(f), k = ls.findIndex((l) => l.trim().length >= 20), k2 = ls.findIndex((l) => l.startsWith("La piste"));
    return [{ lettre: f[0], gravite: "majeur", fichier: f, ligne: k + 1, extrait: modeCritique === "extrait-faux" && i === 0 ? "un passage que cette production ne porte nulle part" : ls[k].trim().slice(0, 40),
      constat: modeCritique === "nom" && i === 0 ? "Le titre reprend celui que Claude aurait choisi, sans dater le bilan" : "Le titre ne dit ni le coût ni la date de bilan que la demande exige" },
    { lettre: f[0], gravite: "mineur", fichier: f, ligne: k2 + 1, extrait: ls[k2].trim().slice(0, 40), constat: "Le plan en trois parties ne dit pas laquelle répond au comité" }];
  });
  const json = { critiques, preuves_lecture: prods.map((f) => { const ls = lignesDe(f), k = ls.findIndex((l) => l.trim().length >= 20); return { fichier: f, ligne: k + 1, extrait: ls[k].trim().slice(0, 40) }; }) };
  rendre({ ...base, verdict: "PASS", statut: "ok", json, controle_extraits: { total: critiques.length, verifies: critiques.length, introuvables: [], non_verifiables: [] }, preuve_lecture: { ok: true }, controle_noms: { verdict: "PASS" } }, 0);
}
if (geste === "concevoir") {
  const nom = opt("--livrables"), piste = agent === "codex" ? "alpha" : "beta";
  fs.writeFileSync(path.join(dossier, nom), "# Production du participant " + agent + "\\n\\nLa piste " + piste + " propose un plan en trois parties datées, chacune mesurée contre la demande.\\n\\nÉlément propre à la piste " + piste + " : le lecteur nommé trouve la réponse dès la première phrase.\\n");
  rendre({ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: [nom], json: null, oracles_design_verdict: "SANS_OBJET" }, 0);
}
if (geste === "relire") {
  const cible = contenu.find((f) => !/^(DEMANDE\\.md|CAPTURE-ISTO\\.md|FIL-ISTO\\.md)$/.test(f));
  const lignes = fs.readFileSync(path.join(dossier, cible), "utf8").split("\\n"), k = lignes.findIndex((l) => l.trim().length >= 20), extrait = lignes[k].trim().slice(0, 40);
  const json = { propositions: [{ titre: "Le critère de succès du livrable reste sans date", gravite: "majeur", qualite: "complète", fichier: cible, ligne: k + 1, extrait }], preuves_lecture: [{ fichier: cible, ligne: k + 1, extrait }] };
  rendre({ ...base, verdict: "PASS", statut: "ok", json, controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] }, preuve_lecture: { ok: true }, controle_noms: { verdict: "PASS" } }, 0);
}
rendre({ verdict: "REFUS", message: "geste inconnu du faux lanceur" }, 2);
`);

// Les entrées : une demande d'origine (accents, plusieurs lignes, aucune fin de ligne finale), une rubrique de texte, une capture d'ISTO.
const TEXTE_DEMANDE = "Écris une note de décision d'une page pour le comité : faut-il ouvrir le service le samedi ?\r\nLe lecteur décide en 5 minutes ; la note dit le coût, le gain attendu et la date de bilan.";
const DEMANDE = join(T, "demande.md"); writeFileSync(DEMANDE, TEXTE_DEMANDE);
const RUBRIQUE = join(T, "rubrique.json");
writeFileSync(RUBRIQUE, JSON.stringify({ echelle: { min: 1, max: 5 }, criteres: [{ id: "reponse", libelle: "La production répond à la demande d'origine", poids: 3 }, { id: "justesse", libelle: "Chaque fait tient à sa source", poids: 3 }, { id: "usage", libelle: "Le lecteur nommé s'en sert tel quel", poids: 2 }] }));
const CAPTURE = join(T, "capture.md"); writeFileSync(CAPTURE, "Usage : le comité décide en 5 minutes.\n");
const ENV0 = { ...process.env, FORGE_UTILISATEUR_DIR: join(T, "poste"), TRIO_LANCEUR_JS: FAUX, AGENT_TIERS_RENDER_PAGE: join(T, "render-absent.py") };
for (const k of ["AGENT_TIERS_DEMANDE", "AGENT_TIERS_ESSAI", "AGENT_TIERS_OBJET", "AGENT_TIERS_PARCOURS", "AGENT_TIERS_JOURNAL", "CLAUDE_CODE_SESSION_ID", "AGENT_TIERS_ANGLE", "TRIO_ANGLES_GRAINE", "FAUX_DISPONIBLES", "FAUX_CODEX", "FAUX_ANTIGRAVITY", "AGENT_TIERS_CHAINE",
  "AGENT_TIERS_TEMPS", "FAUX_JOURNAL_GESTES", "FAUX_CODEX_CRITIQUE", "FAUX_ANTIGRAVITY_CRITIQUE"]) delete ENV0[k];
const lancer = (args, env = {}) => {
  const r = spawnSync(process.execPath, [TRIO, ...args], { encoding: "utf8", env: { ...ENV0, ...env }, timeout: 300000 });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, err: r.stderr || "" };
};
const lignes = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const gestes = (c, geste) => lignes(c.journal).filter((x) => x.geste === geste && !x.a_blanc);
const etatDe = (c) => JSON.parse(readFileSync(join(c.travail, "phases-etat.json"), "utf8"));
const ecrireEtat = (c, e) => writeFileSync(join(c.travail, "phases-etat.json"), JSON.stringify(e, null, 1) + "\n");
const journalArbitrage = (poste) => lignes(join(poste, "agents-tiers-arbitrage.jsonl"));
const lignesPhase = (c) => journalArbitrage(c.poste).filter((l) => l.type === "phase" && l.chaine === c.chaine);

let n = 0;
/** Une chaîne neuve : son dossier, le journal du faux lanceur, le dossier utilisateur des journaux, et l'environnement de ses commandes. */
function chaine(nom, { env = {}, args = [], poste = join(T, "poste") } = {}) {
  n++;
  const c = { id: n, travail: join(T, `chaine-${n}-${nom}`), journal: join(T, `faux-${n}-${nom}.jsonl`), poste };
  c.env = { FAUX_JOURNAL: c.journal, FORGE_UTILISATEUR_DIR: poste, ...env };
  c.ouvrir = lancer(["phases", "ouvrir", "--objet", "recette", "--demande", DEMANDE, "--rubrique", RUBRIQUE, "--travail", c.travail, ...args], c.env);
  c.chaine = c.ouvrir.j.chaine;
  return c;
}
const phases = (c, args, env = {}) => lancer(["phases", ...args, "--travail", c.travail], { ...c.env, ...env });
/** La production de Claude d'une phase, écrite hors du dossier de la chaîne. */
function productionClaude(c, phase, texte = null) {
  const f = join(T, `claude-${c.id}-${phase}.md`);
  writeFileSync(f, texte ?? `# Production de Claude, phase ${phase}\n\nLa piste gamma pose la phase ${phase} en partant des mots de la demande d'origine.\n\nÉlément propre à la piste gamma : chaque partie dit sa source et sa date.\n`);
  return f;
}
/** Le juge simulé : lit la présentation, note la base au plus haut, reprend l'élément propre de la lettre suivante, écarte un passage de chaque autre lettre. */
function jugement(c, r, { base = null, declaree = null, sansEcartes = false, extraitFaux = false, muette = false, empreinte = null } = {}) {
  // `declaree` : la base que le jugement déclare quand elle n'est pas la mieux notée (la mieux notée reste `base`) ; reprises et écartés se rangent autour de la base déclarée.
  const pr = r.j.presentation, lettres = pr.lettres, mieux = base || lettres[0], b = declaree || mieux, autres = lettres.filter((l) => l !== b);
  const texte = (l) => readFileSync(join(pr.dossier, l, readdirSync(join(pr.dossier, l)).find((f) => f.endsWith(".md"))), "utf8").split("\n");
  const ligneDe = (l, debut) => texte(l).find((x) => x.startsWith(debut)).trim();
  const j = { presentation: empreinte ?? pr.empreinte, notes: Object.fromEntries(lettres.map((l) => [l, l === mieux ? { reponse: 5, justesse: 5, usage: 4 } : { reponse: 3, justesse: 4, usage: 3 }])), base: b,
    reprises: autres.length ? [{ lettre: autres[0], extrait: extraitFaux ? "un passage que la production ne porte nulle part" : ligneDe(autres[0], "Élément propre"), raison: "dit où le lecteur trouve la réponse" }] : [],
    ...(sansEcartes ? {} : { ecartes: (muette ? autres.slice(1) : autres).map((l) => ({ lettre: l, extrait: ligneDe(l, "La piste"), motif: "redit le plan de la base sans apport mesurable" })) }) };
  const f = join(c.travail, "phases", readdirSync(join(c.travail, "phases")).find((d) => d.startsWith(`${etatDe(c).phases[etatDe(c).courante].rang}-`)), "jugement.md");
  writeFileSync(f, `Juge neuf, lecture seule.\n\n\`\`\`json\n${JSON.stringify(j, null, 1)}\n\`\`\`\n`);
  return f;
}
function consolidee(c, phase, texte = null) {
  const f = join(T, `consolidee-${c.id}-${phase}.md`);
  writeFileSync(f, texte ?? `# Version consolidée de la phase ${phase}\n\nLa piste retenue pose la phase ${phase} depuis la demande d'origine.\n\nReprise : le lecteur nommé trouve la réponse dès la première phrase.\n`);
  return f;
}
/** Une phase de production jouée en entier : produire, juger (si dû), consolider. */
function jouerPhase(c, phase) {
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, phase)]);
  ok([0, 4].includes(p.code) && p.j.phase === phase, `produire ${phase} : code ${p.code}, ${JSON.stringify(p.j).slice(0, 400)}`);
  if (p.j.juge && p.j.juge.du) jugement(c, p);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, phase)]);
  ok(k.code === 0 && k.j.verdict === "PASS", `consolider ${phase} : code ${k.code}, ${JSON.stringify(k.j).slice(0, 400)}`);
  return { p, k };
}
const reponseIsto = (c) => {
  const e = etatDe(c), livrable = e.phases[e.courante].entree.chemin, nom = e.livrable, t = readFileSync(join(livrable, nom), "utf8").split("\n"), k = t.findIndex((l) => l.trim().length >= 20);
  const f = join(T, `isto-claude-${c.id}.json`);
  writeFileSync(f, JSON.stringify({ propositions: [{ titre: "La date de bilan manque au livrable", gravite: "majeur", qualite: "sans oubli", fichier: nom, ligne: k + 1, extrait: t[k].trim().slice(0, 40) }] }));
  return f;
};

// ---- les gardes, une à une ----------------------------------------------------------------------------------------------------------------------------------------------
const DEM = { empreinte: sha(TEXTE_DEMANDE) };
check("Règle 1 ROUGE→VERT (garde seule) : une consigne sans la demande, ou avec un mot changé, est refusée ; la demande mot pour mot (fins de ligne comprises) passe", () => {
  const bonne = `Consigne\n\n${bloc("demande", TEXTE_DEMANDE)}\n\nSuite`;
  ok(gardeDemande(bonne, DEM) === null && extraireBloc(bonne, "demande") === TEXTE_DEMANDE, "la demande portée mot pour mot doit passer, à l'octet près");
  ok(/absente/.test(gardeDemande("Consigne sans la demande", DEM) || ""), "une consigne sans demande doit être refusée");
  ok(/altérée/.test(gardeDemande(bonne.replace("samedi", "dimanche"), DEM) || ""), "un mot changé doit être refusé");
  ok(/altérée/.test(gardeDemande(bonne.replace("\r\n", "\n"), DEM) || ""), "une fin de ligne changée n'est plus la demande mot pour mot");
});
check("Règle 4 ROUGE→VERT (garde seule) : un nom de modèle ou d'agent dans la consigne du juge est refusé, Claude compris ; un nom dans la demande ou la version précédente, communes à toutes les productions, passe", () => {
  ok(/aveugle/.test(gardeAveugle("### Production A\n\nÉcrite par Gemini.") || ""), "Gemini doit être refusé");
  ok(/aveugle/.test(gardeAveugle("### Production B\n\nRéponse de Claude.") || ""), "Claude doit être refusé : il est l'un des auteurs");
  ok(/aveugle/.test(gardeAveugle("Production C : notes-codex.md") || ""), "un nom collé à un chemin doit être refusé (mode strict)");
  ok(gardeAveugle(`${bloc("demande", "Compare Claude, Codex et Gemini")}\n\n${bloc("precedente", "Le Trio réunit Claude et Codex.")}\n\n### Production A\n\nUne production masquée.`) === null, "les 2 textes communs ne désignent aucun auteur");
});
check("Règle 6 ROUGE→VERT (garde seule) : un extrait se retrouve entier ou par fragments dans l'ordre ; un extrait absent, trop court ou dans le désordre ne se retrouve pas", () => {
  const t = "La piste alpha propose un plan\nen trois parties datées, chacune mesurée.";
  ok(extraitRetrouve("propose un plan en trois parties datées", t).ok, "un extrait sur 2 lignes, espaces normalisés, doit se retrouver");
  ok(extraitRetrouve("La piste alpha … chacune mesurée", t).ok, "des fragments dans l'ordre doivent se retrouver");
  ok(!extraitRetrouve("chacune mesurée … La piste alpha", t).ok, "des fragments dans le désordre ne se retrouvent pas");
  ok(/introuvable/.test(extraitRetrouve("un passage absent du texte jugé", t).motif) && /non vérifiable/.test(extraitRetrouve("trop court", t).motif), "absent : introuvable ; moins de 15 caractères : non vérifiable");
  ok(lireBlocJson("a\n```json\n{\"x\":1}\n```\nb\n```json\n{\"y\":2}\n```").motif && lireBlocJson("```json\n{\"x\":1}\n```").objet.x === 1, "2 blocs json refusés, un seul lu");
});
check("Règle 8 ROUGE→VERT (garde seule) : la consigne d'isto porte les 9 qualités du porteur mot pour mot ; une qualité retirée est nommée dans le refus", () => {
  const c = consigneIsto({ rang: 4, total: 4, livrable: "livrable.md", demande: TEXTE_DEMANDE, empreinteDemande: DEM.empreinte });
  ok(gardeQualites(c) === null && QUALITES_ISTO.length === 9 && QUALITES_ISTO.every((q) => c.includes(`« ${q} »`)), "les 9 qualités doivent y être");
  ok(gardeDemande(c, DEM) === null, "la consigne d'isto porte aussi la demande d'origine mot pour mot");
  const m = gardeQualites(c.replace("« sans oubli »", "« sans retard »")) || "";
  ok(/1 qualité/.test(m) && /« sans oubli »/.test(m), `une qualité retirée doit être refusée et nommée : ${m}`);
});
check("Règle 7 ROUGE→VERT (garde seule) : la consigne porte la version précédente à son empreinte ; absente ou altérée, refusée ; la première phase n'en a pas", () => {
  const prec = { phase: "postulat", empreinte: sha("Version consolidée.") }, cons = bloc("precedente", "Version consolidée.");
  ok(gardePrecedente(cons, prec) === null && gardePrecedente("sans bloc", null) === null, "la précédente portée passe ; sans précédente, rien n'est exigé");
  ok(/absente/.test(gardePrecedente("sans bloc", prec) || "") && /altérée/.test(gardePrecedente(cons.replace("Version", "Versions"), prec) || ""), "absente ou altérée : refusée");
});
check("Règle 6 ROUGE→VERT (garde seule) : un jugement sans écartés, sur une base qui n'est pas la mieux notée, ou qui tait une production, est refusé", () => {
  const rubrique = { echelle: { min: 1, max: 5 }, criteres: [{ id: "a", libelle: "aaa", poids: 1 }, { id: "b", libelle: "bbb", poids: 1 }] };
  const productions = { A: "texte de la base, assez long pour un extrait", B: "texte de la deuxième production, passage repris", C: "texte de la troisième production, passage écarté" };
  const base = { presentation: "e", notes: { A: { a: 5, b: 5 }, B: { a: 3, b: 3 }, C: { a: 2, b: 2 } }, base: "A", reprises: [{ lettre: "B", extrait: "deuxième production, passage repris" }], ecartes: [{ lettre: "B", element: "le reste de la deuxième production", motif: "redit la base sans rien ajouter" }, { lettre: "C", extrait: "troisième production, passage écarté", motif: "hors de la demande d'origine" }] };
  const juger = (j) => jugerJugement(j, { lettres: ["A", "B", "C"], rubrique, empreintePresentation: "e", productions });
  ok(!juger(base).message && juger(base).base === "A", `le jugement complet doit passer : ${juger(base).message}`);
  ok(/sans liste d'écartés/.test(juger({ ...base, ecartes: undefined }).message || ""), "sans écartés : refusé");
  ok(/mieux notée/.test(juger({ ...base, base: "C" }).message || ""), "une base qui n'est pas la mieux notée : refusée");
  ok(/n'apparaît pas dans les écartés/.test(juger({ ...base, ecartes: base.ecartes.slice(1) }).message || ""), "une production tue : refusée");
  ok(/introuvable/.test(juger({ ...base, reprises: [{ lettre: "B", extrait: "un passage absent de la production B" }] }).message || ""), "un extrait de reprise introuvable : refusé");
  ok(/autre présentation/.test(juger({ ...base, presentation: "f" }).message || ""), "un jugement d'une autre présentation : refusé");
});

// ---- la chaîne entière, 3 tiers ---------------------------------------------------------------------------------------------------------------------------------------------
const N = chaine("nominale", { args: SANS });
check("Règles 1 et 5 VERT : ouvrir scelle la demande et la rubrique, annonce 4 phases et 8 demandes aux tiers (attente non mesurée sans journal), rend le brief du postulat", () => {
  const { code, j } = N.ouvrir;
  ok(code === 0 && j.verdict === "PASS" && j.phases.join(",") === "postulat,cadrage,conception,isto", `ouvrir : ${code} ${JSON.stringify(j).slice(0, 300)}`);
  ok(j.cout.phases === 4 && j.cout.demandes_tiers_prevues === 8 && j.cout.attente === "non mesuré" && j.cout.tiers_prets.join(",") === "codex,antigravity", `coût : ${JSON.stringify(j.cout)}`);
  const e = etatDe(N);
  ok(readFileSync(e.demande.chemin, "utf8") === TEXTE_DEMANDE && e.demande.empreinte === sha(TEXTE_DEMANDE) && e.rubrique.empreinte === sha(readFileSync(RUBRIQUE)), "demande et rubrique copiées et scellées à l'octet près");
  ok(j.brief.phase === "postulat" && extraireBloc(readFileSync(j.brief.consigne, "utf8"), "demande") === TEXTE_DEMANDE, "le brief du postulat porte la demande mot pour mot");
});
check("Coût VERT : l'attente se lit aux médianes du journal des gestes, la plus lente par geste : 3 × 300 s + 200 s", () => {
  const poste = join(T, "poste-mesure"); mkdirSync(poste, { recursive: true });
  writeFileSync(join(poste, "agents-tiers-journal.jsonl"), [["concevoir", "codex", 100], ["concevoir", "codex", 140], ["concevoir", "antigravity", 300], ["relire", "codex", 50], ["relire", "antigravity", 200], ["relire", "antigravity", 9000, "FAIL"]]
    .map(([g, a, d, v = "PASS"]) => JSON.stringify({ geste: g, agent: a, duree_s: d, verdict: v })).join("\n") + "\n");
  const c = chaine("cout", { poste, args: SANS });
  ok(c.ouvrir.code === 0 && c.ouvrir.j.cout.attente_estimee_s === 1100 && c.ouvrir.j.cout.medianes_s.concevoir === 300 && c.ouvrir.j.cout.medianes_s.relire === 200, `coût : ${JSON.stringify(c.ouvrir.j.cout)}`);
});
let P1 = null;
check("Règles 1, 2, 3 et 4 VERT : produire scelle Claude, lance les 2 tiers sur la demande mot pour mot et sans la production de Claude, présente 3 productions masquées à un juge sans nom d'auteur", () => {
  const prod = productionClaude(N, "postulat");
  P1 = phases(N, ["produire", "--production-claude", prod]);
  ok(P1.code === 0 && P1.j.verdict === "PASS" && P1.j.mode === "trio" && P1.j.presentation.lettres.join("") === "ABC" && P1.j.juge.du === true && P1.j.juge.agent === "relecteur", `produire : ${P1.code} ${JSON.stringify(P1.j).slice(0, 500)}`);
  const appels = gestes(N, "concevoir");
  ok(appels.length === 2 && appels.map((x) => x.agent).sort().join(",") === "antigravity,codex", `2 tiers attendus : ${appels.map((x) => x.agent)}`);
  for (const x of appels) {
    ok(extraireBloc(x.consigne, "demande") === TEXTE_DEMANDE, `${x.agent} : la consigne reçue doit porter la demande mot pour mot`);
    ok(x.contenu.join(",") === "DEMANDE.md" && Object.values(x.empreintes).every((h) => h !== sha(readFileSync(prod))), `${x.agent} : le dossier reçu ne porte que DEMANDE.md, jamais la production de Claude (${x.contenu})`);
    ok(/^trio\.mjs [0-9a-f]{12}$/.test(x.parcours) && x.objet === "recette", `${x.agent} : parcours ${x.parcours}, objet ${x.objet}`);
    ok(x.chaine_env === N.chaine && /^[0-9a-f]{12}$/.test(N.chaine), `${x.agent} : la chaîne pose sa marque jusqu'au lanceur (AGENT_TIERS_CHAINE ${x.chaine_env}, chaîne ${N.chaine})`);
  }
  const consigneJuge = readFileSync(P1.j.juge.consigne, "utf8");
  ok(gardeAveugle(consigneJuge) === null && !NOMS_AGENTS.test(consigneJuge.replace(TEXTE_DEMANDE, "")), "la consigne du juge ne nomme aucun auteur");
  ok(extraireBloc(consigneJuge, "demande") === TEXTE_DEMANDE && consigneJuge.includes(P1.j.presentation.empreinte), "elle porte la demande mot pour mot et l'empreinte de la présentation");
  ok(!NOMS_AGENTS.test(JSON.stringify(P1.j.presentation)) && !existsSync(join(P1.j.presentation.dossier, "..", "presentation.revelation.json")), "la sortie ne révèle aucune lettre, la clé vit hors du dossier de présentation");
  const e = etatDe(N);
  ok(e.phases[0].claude.empreinte === sha(readFileSync(prod)) && Date.parse(e.phases[0].claude.scelle_le) <= Date.parse(e.phases[0].lancee_le), "la production de Claude est scellée avant le lancement");
});
let K1 = null;
check("Règles 6 et 11 VERT : consolider contrôle le jugement, révèle la clé, écrit une ligne de phase au journal (base, reprises, écartés par membre) et rend le brief du cadrage", () => {
  jugement(N, P1);
  K1 = phases(N, ["consolider", "--consolidee", consolidee(N, "postulat")]);
  ok(K1.code === 0 && K1.j.verdict === "PASS", `consolider : ${K1.code} ${JSON.stringify(K1.j).slice(0, 500)}`);
  const rev = K1.j.revelation;
  ok(Object.values(rev).sort().join(",") === "antigravity,claude,codex" && K1.j.base.lettre === "A" && K1.j.base.membre === rev.A, `révélation : ${JSON.stringify(rev)}`);
  const l = lignesPhase(N);
  ok(l.length === 1 && l[0].phase === "postulat" && l[0].base === rev.A && l[0].reprises.total === 1 && l[0].reprises.par_membre[rev.B] === 1 && l[0].ecartes.total === 2 && l[0].mode === "trio" && l[0].tiers_absents.length === 0 && l[0].juge === "neuf", `ligne : ${JSON.stringify(l)}`);
  ok(!/[A-Za-z]:[\\/]|\/tmp\//.test(JSON.stringify(l[0])), "la ligne ne porte aucun chemin");
  ok(K1.j.suivante.phase === "cadrage", `suivante : ${JSON.stringify(K1.j.suivante)}`);
});
check("Règle 7 VERT : la consigne du cadrage porte la version consolidée du postulat, même empreinte, et les tiers la reçoivent avec la demande", () => {
  const prod = productionClaude(N, "cadrage");
  const r = phases(N, ["produire", "--production-claude", prod]);
  ok(r.code === 0 && r.j.phase === "cadrage", `produire cadrage : ${r.code} ${JSON.stringify(r.j).slice(0, 300)}`);
  const texteC = readFileSync(K1.j.consolidee.copie, "utf8"), appels = gestes(N, "concevoir").slice(2);
  ok(appels.length === 2, `2 appels du cadrage attendus : ${appels.length}`);
  for (const x of appels) {
    ok(extraireBloc(x.consigne, "precedente") === texteC && extraireBloc(x.consigne, "demande") === TEXTE_DEMANDE, `${x.agent} : précédente et demande portées mot pour mot`);
    ok(x.contenu.join(",") === "DEMANDE.md,PRECEDENTE-postulat.md" && x.empreintes["PRECEDENTE-postulat.md"] === sha(readFileSync(K1.j.consolidee.copie)), `${x.agent} : dossier ${x.contenu}`);
  }
  jugement(N, r);
  const k = phases(N, ["consolider", "--consolidee", consolidee(N, "cadrage")]);
  ok(k.code === 0 && k.j.suivante.phase === "conception" && k.j.suivante.livrable === "livrable.md", `consolider cadrage : ${JSON.stringify(k.j).slice(0, 300)}`);
});
check("Règle 8 ROUGE : avant isto, la chaîne ne se clôt pas", () => {
  jouerPhase(N, "conception");
  const r = phases(N, ["clore"]);
  ok(r.code === 2 && /ISTO obligatoire/.test(r.j.message) && /n'est pas jouée/.test(r.j.message), `clore sans isto : ${r.code} ${r.j.message}`);
});
let I1 = null;
check("Règle 8 VERT : isto lance la relecture des tiers sur le livrable consolidé, la demande mot pour mot et les 9 qualités, la capture jointe, et enchaîne la confrontation", () => {
  I1 = phases(N, ["isto", "--reponse-claude", reponseIsto(N), "--capture", CAPTURE]);
  ok(I1.code === 0 && I1.j.verdict === "PASS" && I1.j.mode === "trio" && I1.j.arbitrer && I1.j.arbitrer.tableau, `isto : ${I1.code} ${JSON.stringify(I1.j).slice(0, 500)}`);
  const appels = gestes(N, "relire");
  ok(appels.length === 2, `2 relectures attendues : ${appels.length}`);
  for (const x of appels) {
    ok(extraireBloc(x.consigne, "demande") === TEXTE_DEMANDE && gardeQualites(x.consigne) === null, `${x.agent} : demande et 9 qualités dans la consigne`);
    ok(x.chaine_env === N.chaine, `${x.agent} : la relecture d'isto porte aussi la marque de la chaîne (${x.chaine_env})`);
    ok(x.contenu.join(",") === "CAPTURE-ISTO.md,DEMANDE.md,livrable.md", `${x.agent} : dossier ${x.contenu}`);
  }
});
check("Règle 8 ROUGE puis VERT : la relecture d'isto ouverte ne clôt pas la chaîne ; close par trio.mjs clore, phases clore écrit la ligne d'isto (4 lignes de phase) et se rejoue sans la doubler", () => {
  const avant = phases(N, ["clore"]);
  ok(avant.code === 2 && /n'est pas close/.test(avant.j.message), `clore avant l'arbitrage : ${avant.code} ${avant.j.message}`);
  const trioIsto = I1.j.trio.travail, conf = JSON.parse(readFileSync(join(trioIsto, "confrontation.json"), "utf8"));
  writeFileSync(join(trioIsto, "arbitrage.json"), JSON.stringify({ geste: "relire", groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", preuve: "livrable.md relu à la ligne citée : le défaut y est" })) }));
  const cl = lancer(["clore", "--travail", trioIsto, "--sans-arbitre", "recette à tiers simulés, aucun arbitre neuf lancé"], N.env);
  ok(cl.code === 0 && cl.j.verdict === "PASS", `trio.mjs clore : ${cl.code} ${JSON.stringify(cl.j).slice(0, 400)}`);
  const r = phases(N, ["clore"]);
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.ligne.phase === "isto" && r.j.ligne.relecture_close === true, `phases clore : ${r.code} ${JSON.stringify(r.j).slice(0, 400)}`);
  const l = lignesPhase(N);
  ok(l.map((x) => x.phase).join(",") === "postulat,cadrage,conception,isto" && l[3].chaine_close === true, `lignes : ${l.map((x) => x.phase)}`);
  const encore = phases(N, ["clore"]);
  ok(encore.code === 0 && encore.j.deja_close === true && lignesPhase(N).length === 4, "une clôture rejouée ne double pas la ligne");
});
check("Règle 11 VERT : trio.mjs bilan compte les phases (4 lignes, 1 chaîne close, base par membre) ; confronter.mjs --bilan ne les compte plus parmi les lignes ignorées", () => {
  const b = lancer(["bilan", "--objet", "recette"], N.env);
  ok(b.code === 0 && b.j.phases && b.j.phases.lignes === 4 && b.j.phases.chaines_closes === 1 && Object.values(b.j.phases.base_par_membre).reduce((s, x) => s + x, 0) === 3, `bilan : ${JSON.stringify(b.j.phases)}`);
  const unit = bilanPhases(lignesPhase(N));
  ok(unit.par_phase.isto.lignes === 1 && unit.par_phase.postulat.modes.trio === 1, `bilanPhases : ${JSON.stringify(unit.par_phase)}`);
  const rb = spawnSync(process.execPath, [join(ICI, "confronter.mjs"), "--bilan"], { encoding: "utf8", env: { ...ENV0, ...N.env } });
  const jb = JSON.parse(rb.stdout);
  ok(jb.phases === 4 && jb.ignorees === 0, `confronter --bilan : phases ${jb.phases}, ignorées ${jb.ignorees}`);
});

// ---- les cas rouges en chaîne -------------------------------------------------------------------------------------------------------------------------------------------
check("Règle 1 ROUGE : une consigne dont la demande est retirée, ou altérée d'un mot, et une demande scellée réécrite refusent le lancement ; aucun tiers ne part", () => {
  const c = chaine("demande");
  const f = c.ouvrir.j.brief.consigne, orig = readFileSync(f, "utf8"), prod = productionClaude(c, "postulat");
  writeFileSync(f, orig.replace(extraireBloc(orig, "demande"), "").replace(/<!-- trio-phases:demande:debut[^\n]*-->\n\n<!-- trio-phases:demande:fin -->/, ""));
  const a = phases(c, ["produire", "--production-claude", prod]);
  ok(a.code === 2 && /demande d'origine absente/.test(a.j.message), `retirée : ${a.code} ${a.j.message}`);
  writeFileSync(f, orig.replace("samedi", "dimanche"));
  const b = phases(c, ["produire", "--production-claude", prod]);
  ok(b.code === 2 && /demande d'origine altérée dans la consigne/.test(b.j.message), `altérée : ${b.code} ${b.j.message}`);
  writeFileSync(f, orig); writeFileSync(etatDe(c).demande.chemin, TEXTE_DEMANDE.replace("comité", "conseil"));
  const d = phases(c, ["produire", "--production-claude", prod]);
  ok(d.code === 2 && /demande d'origine altérée : /.test(d.j.message), `demande scellée réécrite : ${d.code} ${d.j.message}`);
  ok(gestes(c, "concevoir").length === 0 && etatDe(c).phases[0].etat === "a_produire", "aucun tiers ne doit être parti");
});
check("Règle 2 ROUGE : sans production de Claude, ou sur un fichier absent, rien ne part ; une production modifiée après le scellé est refusée à la consolidation, puis passe une fois rétablie", () => {
  const c = chaine("scelle", { args: SANS });
  const a = phases(c, ["produire"]);
  ok(a.code === 2 && /scellé de Claude : --production-claude/.test(a.j.message), `sans production : ${a.code} ${a.j.message}`);
  const b = phases(c, ["produire", "--production-claude", join(T, "absente.md")]);
  ok(b.code === 2 && /production absente/.test(b.j.message) && gestes(c, "concevoir").length === 0, `fichier absent : ${b.code} ${b.j.message}`);
  const prod = productionClaude(c, "postulat"), r = phases(c, ["produire", "--production-claude", prod]);
  ok(r.code === 0, `produire : ${r.code} ${r.j.message}`);
  jugement(c, r);
  const orig = readFileSync(prod, "utf8"); writeFileSync(prod, `${orig}\nAjout écrit après avoir vu les autres productions.\n`);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  ok(k.code === 2 && /modifiée ou retirée après son scellé/.test(k.j.message) && lignesPhase(c).length === 0, `modifiée : ${k.code} ${k.j.message}`);
  writeFileSync(prod, orig);
  const k2 = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  ok(k2.code === 0, `rétablie : ${k2.code} ${k2.j.message}`);
});
check("Règle 3 ROUGE : la production de Claude copiée dans le dossier des tiers refuse le lancement (cloisonnement), comme un fichier ajouté à ce dossier ; aucun tiers ne part", () => {
  const c = chaine("cloison");
  const prod = productionClaude(c, "postulat"), entree = c.ouvrir.j.brief.entree;
  copyFileSync(prod, join(entree, "notes.md"));
  const a = phases(c, ["produire", "--production-claude", prod]);
  ok(a.code === 2 && /^cloisonnement : le dossier que les tiers reçoivent porte la production de Claude/.test(a.j.message), `copie : ${a.code} ${a.j.message}`);
  rmSync(join(entree, "notes.md")); writeFileSync(join(entree, "autre.md"), "un fichier ajouté à la main");
  const b = phases(c, ["produire", "--production-claude", prod]);
  ok(b.code === 2 && /dossier des tiers modifié depuis sa préparation/.test(b.j.message), `ajout : ${b.code} ${b.j.message}`);
  ok(gestes(c, "concevoir").length === 0, "aucun tiers ne doit être parti");
});
check("Règle 4 ROUGE : une rubrique ou un brief qui nomme un auteur refuse l'ouverture (ils partent au juge) ; VERT : une production qui se nomme arrive masquée au juge", () => {
  const rub = join(T, "rubrique-nom.json"); writeFileSync(rub, JSON.stringify({ echelle: { min: 1, max: 5 }, criteres: [{ id: "a", libelle: "Meilleur que la version de Codex", poids: 1 }, { id: "b", libelle: "Juste", poids: 1 }] }));
  const r = lancer(["phases", "ouvrir", "--objet", "recette", "--demande", DEMANDE, "--rubrique", rub, "--travail", join(T, "chaine-rubrique-nom")], { FORGE_UTILISATEUR_DIR: join(T, "poste") });
  ok(r.code === 2 && /aveugle : la rubrique nomme un auteur/.test(r.j.message) && !existsSync(join(T, "chaine-rubrique-nom")), `rubrique : ${r.code} ${r.j.message}`);
  const briefs = join(T, "briefs-nom"); mkdirSync(briefs, { recursive: true }); writeFileSync(join(briefs, "postulat.md"), "Fais comme Claude le ferait.");
  const b = lancer(["phases", "ouvrir", "--objet", "recette", "--demande", DEMANDE, "--rubrique", RUBRIQUE, "--briefs", briefs, "--travail", join(T, "chaine-brief-nom")], { FORGE_UTILISATEUR_DIR: join(T, "poste") });
  ok(b.code === 2 && /aveugle : le brief de la phase postulat nomme un auteur/.test(b.j.message), `brief : ${b.code} ${b.j.message}`);
  const juge = readFileSync(P1.j.juge.consigne, "utf8");
  ok(/Production du participant anon/.test(juge) && /Production de anon, phase postulat/.test(juge), "les productions qui se nomment arrivent masquées");
});
check("Règle 5 ROUGE : une rubrique changée en cours de chaîne refuse la phase suivante, et la consolidation d'une phase présentée ; aucun tiers ne part", () => {
  const c = chaine("rubrique", { args: SANS });
  jouerPhase(c, "postulat");
  const avant = gestes(c, "concevoir").length, rub = etatDe(c).rubrique.chemin, orig = readFileSync(rub);
  writeFileSync(rub, orig.toString("utf8").replace('"poids":3', '"poids":9'));
  const a = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage")]);
  ok(a.code === 2 && /rubrique changée en cours de chaîne/.test(a.j.message) && gestes(c, "concevoir").length === avant, `produire : ${a.code} ${a.j.message}`);
  writeFileSync(rub, orig);
  const r = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage")]);
  ok(r.code === 0, `rubrique rétablie : ${r.code} ${r.j.message}`);
  jugement(c, r); writeFileSync(rub, orig.toString("utf8").replace('"min":1', '"min":0'));
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "cadrage")]);
  ok(k.code === 2 && /rubrique changée en cours de chaîne/.test(k.j.message), `consolider : ${k.code} ${k.j.message}`);
});
check("Règle 6 ROUGE : un extrait de reprise introuvable, un jugement sans liste d'écartés, une production tue ou une base mal notée refusent la consolidation ; rien n'est écrit au journal", () => {
  const c = chaine("jugement", { args: SANS });
  const r = phases(c, ["produire", "--production-claude", productionClaude(c, "postulat")]);
  ok(r.code === 0, `produire : ${r.code}`);
  const essais = [[{ extraitFaux: true }, /reprise n° 1 .*introuvable/], [{ sansEcartes: true }, /sans liste d'écartés/], [{ muette: true }, /n'apparaît pas dans les écartés/], [{ empreinte: "0000000000000000" }, /autre présentation/]];
  for (const [options, motif] of essais) {
    jugement(c, r, options);
    const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
    ok(k.code === 2 && motif.test(k.j.message), `${JSON.stringify(options)} : ${k.code} ${k.j.message}`);
  }
  jugement(c, r, { declaree: "B" });
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  ok(k.code === 2 && /n'est pas la production la mieux notée/.test(k.j.message), `base mal notée : ${k.code} ${k.j.message}`);
  ok(lignesPhase(c).length === 0 && etatDe(c).phases[0].etat === "presentee", "aucune ligne écrite, la phase reste à consolider");
});
check("Règle 7 ROUGE : une phase lancée avant la consolidation de la précédente est refusée ; une version précédente altérée dans la consigne aussi ; aucun tiers ne part", () => {
  const c = chaine("enchainement", { args: SANS });
  const avant = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage"), "--phase", "cadrage"]);
  ok(avant.code === 2 && /^enchaînement : la phase cadrage se lance après la consolidation de la phase postulat, qui n'est pas produite/.test(avant.j.message) && gestes(c, "concevoir").length === 0, `postulat à produire : ${avant.code} ${avant.j.message}`);
  const r = phases(c, ["produire", "--production-claude", productionClaude(c, "postulat")]);
  ok(r.code === 0, `produire : ${r.code}`);
  const a = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage"), "--phase", "cadrage"]);
  ok(a.code === 2 && /^enchaînement : la phase cadrage se lance après la consolidation de la phase postulat, qui n'est pas consolidée/.test(a.j.message) && gestes(c, "concevoir").length === 2, `avant la consolidation : ${a.code} ${a.j.message}`);
  const sans = phases(c, ["produire", "--production-claude", productionClaude(c, "postulat")]);
  ok(sans.code === 2 && /produite et présentée/.test(sans.j.message), `postulat relancé : ${sans.code} ${sans.j.message}`);
  jugement(c, r);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  const f = k.j.suivante.consigne, t = readFileSync(f, "utf8");
  writeFileSync(f, t.replace("La piste retenue pose la phase postulat", "La piste retenue pose autre chose"));
  const b = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage")]);
  ok(b.code === 2 && /version consolidée de la phase postulat altérée/.test(b.j.message) && gestes(c, "concevoir").length === 2, `précédente altérée : ${b.code} ${b.j.message}`);
});
check("Règle 8 ROUGE : une qualité du porteur retirée de la consigne d'isto refuse le lancement ; aucun tiers ne relit", () => {
  const c = chaine("qualites", { args: ["--phases", "conception", ...SANS] });
  jouerPhase(c, "conception");
  const e = etatDe(c), f = e.phases[1].consigne.chemin, t = readFileSync(f, "utf8");
  writeFileSync(f, t.replace("- Q6 « sans oubli »", "- Q6 « sans retard »"));
  const a = phases(c, ["isto", "--reponse-claude", reponseIsto(c)]);
  ok(a.code === 2 && /consigne d'isto incomplète : 1 qualité/.test(a.j.message) && /« sans oubli »/.test(a.j.message) && gestes(c, "relire").length === 0, `qualité retirée : ${a.code} ${a.j.message}`);
  writeFileSync(f, t);
  const b = phases(c, ["isto", "--reponse-claude", reponseIsto(c)]);
  ok(b.code === 0 && gestes(c, "relire").length === 2, `consigne rétablie : ${b.code} ${b.j.message}`);
});

check("Règle 4 VERT : une chaîne rangée sous un dossier qui porte un nom d'agent (le dossier temporaire d'une session) présente une production longue par son chemin, sans refus de l'aveugle", () => {
  const c = { id: "chemin", travail: join(T, "claude-session", "chaine-chemin"), journal: join(T, "faux-chemin.jsonl"), poste: join(T, "poste") };
  c.env = { FAUX_JOURNAL: c.journal, FORGE_UTILISATEUR_DIR: c.poste };
  c.ouvrir = lancer(["phases", "ouvrir", "--objet", "recette", "--demande", DEMANDE, "--rubrique", RUBRIQUE, "--travail", c.travail, ...SANS], c.env);
  ok(c.ouvrir.code === 0, `ouvrir : ${c.ouvrir.code} ${c.ouvrir.j.message}`);
  const longue = productionClaude(c, "postulat", `# Production longue\n\nLa piste longue pose la phase en partant de la demande.\n\nÉlément propre à la piste longue : un passage repris.\n\n${"Une ligne de détail qui allonge la production au-delà de la borne du juge.\n".repeat(3000)}`);
  const r = phases(c, ["produire", "--production-claude", longue]);
  ok(r.code === 0 && r.j.juge && r.j.juge.du, `produire : ${r.code} ${JSON.stringify(r.j).slice(0, 300)}`);
  const juge = readFileSync(r.j.juge.consigne, "utf8");
  ok(juge.includes(r.j.presentation.dossier) && /Trop longue ou non textuelle/.test(juge) && /claude-session/.test(juge), "la production longue se lit par son chemin, sous le dossier de la chaîne");
  ok(gardeAveugle(juge, "la consigne du juge", [r.j.presentation.dossier]) === null && gardeAveugle(juge) !== null, "le chemin commun ne compte pas comme un nom d'auteur ; sans lui, la garde le relève");
});

// ---- suite 2 du lot : l'essai réel du 28/12/2026 --------------------------------------------------------------------------------------------------------------------------
check("Suite 2, défaut 1 ROUGE→VERT : l'arbitre neuf d'isto reçoit DEMANDE.md et la capture parmi ses sources, avec leur chemin, et lit que le livrable se juge contre la demande ; un avis dont la preuve cite DEMANDE.md passe la clôture, contrôlée par le vrai lanceur, et une citation fausse de DEMANDE.md y est refusée", () => {
  const c = chaine("arbitre", { args: ["--phases", "conception", ...SANS] });
  jouerPhase(c, "conception");
  const i = phases(c, ["isto", "--reponse-claude", reponseIsto(c), "--capture", CAPTURE]);
  ok(i.code === 0 && i.j.arbitrer && i.j.arbitrer.arbitre && i.j.arbitrer.arbitre.du === true, `isto : ${i.code} ${JSON.stringify(i.j).slice(0, 300)}`);
  const entree = etatDe(c).phases[1].entree.chemin, trioIsto = i.j.trio.travail, consigne = readFileSync(join(trioIsto, "consigne-arbitre.md"), "utf8"), sources = consigne.split("## Les sources à relire")[1] || "";
  ok(sources.includes(`\`DEMANDE.md\` : ${join(entree, "DEMANDE.md")}`) && sources.includes(`\`CAPTURE-ISTO.md\` : ${join(entree, "CAPTURE-ISTO.md")}`) && sources.includes(join(entree, "livrable.md")), `sources de l'arbitre : ${sources.slice(0, 500)}`);
  ok(/Le livrable se juge contre la demande d'origine, `DEMANDE\.md`/.test(sources), "la consigne de l'arbitre ne dit pas que le livrable se juge contre la demande d'origine");
  const conf = JSON.parse(readFileSync(join(trioIsto, "confrontation.json"), "utf8")), empreinte = createHash("sha256").update(readFileSync(join(trioIsto, "confrontation.json"))).digest("hex").slice(0, 16);
  const dus = conf.constats.filter((g) => ["grave", "majeur"].includes(g.gravite)).map((g) => g.n);
  writeFileSync(join(trioIsto, "arbitrage.json"), JSON.stringify({ geste: "relire", groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", preuve: "livrable.md relu à la ligne citée : le défaut y est" })) }));
  const avis = (extrait) => writeFileSync(join(trioIsto, "avis-arbitre.md"), `Arbitre neuf, lecture seule.\n\n\`\`\`json\n${JSON.stringify({ confrontation: empreinte, groupes: dus.map((n) => ({ n, jugement: "fondé", preuve: { fichier: "DEMANDE.md", ligne: 1, extrait }, raison: "la demande exige ce que le livrable omet" })) })}\n\`\`\`\n`);
  const vraiLanceur = { TRIO_LANCEUR_JS: "" };
  avis("un passage que la demande ne porte nulle part");
  const faux = lancer(["clore", "--travail", trioIsto], { ...c.env, ...vraiLanceur });
  ok(faux.code === 2 && faux.j.verdict === "REFUS", `une citation fausse de DEMANDE.md doit être refusée par le contrôle des extraits : ${faux.code} ${JSON.stringify(faux.j).slice(0, 300)}`);
  avis("Écris une note de décision d'une page pour le comité");
  const bon = lancer(["clore", "--travail", trioIsto], { ...c.env, ...vraiLanceur });
  ok(bon.code === 0 && bon.j.verdict === "PASS" && bon.j.ligne && bon.j.ligne.arbitre && bon.j.ligne.arbitre.avis === true, `un avis qui cite DEMANDE.md doit passer la clôture : ${bon.code} ${JSON.stringify(bon.j).slice(0, 300)}`);
  const sansFichier = lancer(["relire", "--objet", "recette", "--entree", entree, "--consigne", etatDe(c).phases[1].consigne.chemin, "--json", "--demande-arbitre", "ABSENT.md", "--travail", join(T, "relire-demande-absente")], c.env);
  ok(sansFichier.code === 2 && /--demande-arbitre/.test(sansFichier.j.message || ""), `trio.mjs relire doit refuser une demande absente de --entree : ${sansFichier.code} ${sansFichier.j.message}`);
});
check("Suite 2, défaut 2 ROUGE→VERT : aucun brief par défaut ne nomme une autre phase ; une chaîne réduite à la conception ne cite ni cadrage ni postulat dans la consigne de ses 3 membres", () => {
  for (const [nom, texte] of Object.entries(BRIEFS_DEFAUT)) ok(!/postulat|cadrage|conception/i.test(texte), `le brief de ${nom} nomme une phase : ${texte}`);
  const c = chaine("brief", { args: ["--phases", "conception"] }), consigne = readFileSync(c.ouvrir.j.brief.consigne, "utf8");
  ok(c.ouvrir.code === 0 && !/cadrage|postulat/i.test(consigne) && /phase précédente/.test(consigne), `consigne de la conception seule : ${consigne.split("## Ce que cette phase demande")[1]}`);
});

// ---- les dégradés, cas verts --------------------------------------------------------------------------------------------------------------------------------------------
check("Règle 9 VERT : sans tiers configuré, la chaîne entière se joue par Claude seul, sans juge et sans erreur, et chaque ligne du journal le dit", () => {
  const c = chaine("seul", { env: { FAUX_DISPONIBLES: "" }, args: ["--phases", "postulat,conception"] });
  ok(c.ouvrir.code === 0 && c.ouvrir.j.cout.tiers_prets.length === 0 && /Claude seul/.test(c.ouvrir.j.cout.annonce), `ouvrir : ${JSON.stringify(c.ouvrir.j.cout)}`);
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, "postulat")]);
  ok(p.code === 0 && p.j.verdict === "CLAUDE_SEUL" && p.j.juge.du === false, `produire : ${p.code} ${JSON.stringify(p.j).slice(0, 300)}`);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  ok(k.code === 0 && k.j.base.membre === "claude", `consolider : ${k.code} ${k.j.message}`);
  jouerPhase(c, "conception");
  const i = phases(c, ["isto", "--reponse-claude", reponseIsto(c)]);
  ok(i.code === 0 && i.j.verdict === "CLAUDE_SEUL" && i.j.mode === "claude_seul", `isto : ${i.code} ${JSON.stringify(i.j).slice(0, 300)}`);
  const cl = phases(c, ["clore"]);
  ok(cl.code === 0, `clore : ${cl.code} ${cl.j.message}`);
  const l = lignesPhase(c);
  ok(l.length === 3 && l.every((x) => x.mode === "claude_seul" && x.tiers_absents.map((t) => `${t.agent}:${t.cause}`).join(",") === "codex:absent,antigravity:absent"), `lignes : ${JSON.stringify(l.map((x) => [x.phase, x.mode, x.tiers_absents]))}`);
  ok(gestes(c, "concevoir").length + gestes(c, "relire").length === 0, "aucun geste de tiers");
});
check("Règle 9 VERT : un tiers en échec après la relance unique laisse 2 productions à confronter, et le journal le dit", () => {
  const c = chaine("echec", { env: { FAUX_ANTIGRAVITY: "fail-delai" }, args: SANS });
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, "postulat")]);
  ok(p.code === 4 && p.j.verdict === "PARTIEL" && p.j.mode === "partiel" && p.j.presentation.lettres.join("") === "AB" && p.j.tiers_absents[0].cause === "echec_apres_relance", `produire : ${p.code} ${JSON.stringify(p.j).slice(0, 400)}`);
  const ag = gestes(c, "concevoir").filter((x) => x.agent === "antigravity");
  ok(ag.length === 2 && ag[1].delai === "1800", `relance unique à délai doublé : ${ag.map((x) => x.delai)}`);
  ok(!/Production C/.test(readFileSync(p.j.juge.consigne, "utf8")), "la consigne du juge ne porte que 2 productions");
  jugement(c, p);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "postulat")]);
  ok(k.code === 0, `consolider : ${k.code} ${k.j.message}`);
  const l = lignesPhase(c)[0];
  ok(l.productions === 2 && l.mode === "partiel" && l.tiers_absents.length === 1 && l.tiers_absents[0].agent === "antigravity" && l.tiers_absents[0].cause === "echec_apres_relance", `ligne : ${JSON.stringify(l)}`);
});

// ---- la reprise ---------------------------------------------------------------------------------------------------------------------------------------------------------
check("Règle 10 ROUGE→VERT : une phase interrompue après le lancement ne se relance pas sans --reprendre ; --reprendre repart d'elle sans relancer les tiers finis ni rejouer la phase consolidée", () => {
  const c = chaine("reprise", { args: SANS });
  jouerPhase(c, "postulat");
  const prod = productionClaude(c, "cadrage"), r = phases(c, ["produire", "--production-claude", prod]);
  ok(r.code === 0, `produire cadrage : ${r.code}`);
  const appels = gestes(c, "concevoir").length, e = etatDe(c), p1 = e.phases[0].consolidation.copie, sha1 = sha(readFileSync(p1));
  e.phases[1].etat = "lancee"; delete e.phases[1].presentation; ecrireEtat(c, e);
  rmSync(join(e.phases[1].dossier, "presentation"), { recursive: true, force: true }); rmSync(join(c.travail, "cles", "2-cadrage.json"), { force: true });
  const sans = phases(c, ["produire", "--production-claude", prod]);
  ok(sans.code === 2 && /--reprendre reprend son lancement/.test(sans.j.message), `sans --reprendre : ${sans.code} ${sans.j.message}`);
  const autre = phases(c, ["produire", "--production-claude", productionClaude(c, "cadrage", "Une autre production, écrite après coup."), "--reprendre"]);
  ok(autre.code === 2 && /a changé depuis son scellé/.test(autre.j.message), `autre production : ${autre.code} ${autre.j.message}`);
  productionClaude(c, "cadrage");
  const k = phases(c, ["produire", "--production-claude", prod, "--reprendre"]);
  ok(k.code === 0 && k.j.phase === "cadrage" && k.j.presentation.lettres.length === 3, `reprise : ${k.code} ${JSON.stringify(k.j).slice(0, 400)}`);
  ok(gestes(c, "concevoir").length === appels && sha(readFileSync(p1)) === sha1 && lignesPhase(c).length === 1 && etatDe(c).phases[0].etat === "consolidee", "aucun tiers relancé, la phase consolidée intacte");
});

// ---- lot trio-critique (décision 348 (b) du porteur, 28/12/2026) : le temps de critique croisée, chaîne par défaut ------------------------------------------------------
check("Critique, gardes ROUGE→VERT (gardes seules) : un brief absent, la propre production ou la critique d'un autre dans le dossier d'un critique, un nom d'auteur dans un fichier de ce dossier sont relevés ; un dossier propre passe", () => {
  const d = join(T, "garde-critique"), prod = "Production présentée sous la lettre B, assez longue.\n", crit = JSON.stringify({ critiques: [] });
  mkdirSync(join(d, "A"), { recursive: true }); writeFileSync(join(d, "DEMANDE.md"), "Compare Claude et Codex."); writeFileSync(join(d, "A", "livrable.md"), "Production A, présentée sans nom.\n");
  ok(gardeBrief("consigne\n\nLe brief de la phase.\n", "Le brief de la phase.\n") === null && /brief de la phase absent ou altéré/.test(gardeBrief("consigne sans lui", "Le brief de la phase.") || ""), "brief porté : vert ; absent : rouge");
  ok(gardeCloisonnementCritique(d, { propre: sha(prod), critiques: [sha(crit)] }) === null, "dossier propre : vert");
  writeFileSync(join(d, "copie.md"), prod);
  ok(/sa propre production/.test(gardeCloisonnementCritique(d, { propre: sha(prod), critiques: [] }) || ""), "sa propre production dans son dossier : rouge");
  rmSync(join(d, "copie.md")); writeFileSync(join(d, "notes.json"), crit);
  ok(/la critique d'un autre participant/.test(gardeCloisonnementCritique(d, { propre: sha(prod), critiques: [sha(crit)] }) || ""), "la critique d'un autre dans son dossier : rouge");
  rmSync(join(d, "notes.json"));
  ok(gardeAveugleDossier(d, ["DEMANDE.md"]) === null, "la demande, commune à toutes les productions, peut nommer un modèle");
  writeFileSync(join(d, "A", "livrable.md"), "Production A, écrite par Gemini.\n");
  ok(/^aveugle : le fichier A\/livrable\.md du dossier du critique nomme un auteur/.test(gardeAveugleDossier(d, ["DEMANDE.md"]) || ""), "un nom d'agent dans une production du dossier : rouge");
});
check("Critique, règle 5 ROUGE→VERT (fonction seule) : une lettre hors de celles du critique, une gravité hors échelle, un constat court, un extrait introuvable ou un marqueur réservé sortent la critique ; une critique juste passe", () => {
  const productions = { A: "La piste alpha propose un plan en trois parties datées.", C: "La piste gamma pose la phase depuis la demande." };
  const bonne = { lettre: "A", gravite: "majeur", extrait: "propose un plan en trois parties", constat: "Le plan ne dit pas la date de bilan demandée" };
  const ctl = (x) => controlerCritique(x, { lettres: ["A", "C"], productions });
  ok(ctl(bonne).critique && ctl(bonne).critique.lettre === "A", `la bonne : ${JSON.stringify(ctl(bonne))}`);
  ok(ctl({ ...bonne, lettre: "B" }).code === "lettre" && ctl({ ...bonne, gravite: "critique" }).code === "gravite" && ctl({ ...bonne, constat: "court" }).code === "constat", "lettre, gravité, constat");
  ok(ctl({ ...bonne, extrait: "un passage absent de la production" }).code === "extrait" && ctl({ ...bonne, extrait: "court" }).code === "extrait", "extrait introuvable ou trop court : hors du lot");
  ok(ctl({ ...bonne, extrait: "propose un plan <!-- trio-phases:demande:debut -->" }).code === "marqueur" && ctl({ ...bonne, constat: "Le plan <!-- trio-phases:demande:debut --> ne dit rien" }).code === "constat", "marqueur réservé dans l'extrait ; dans le constat, la règle des chevrons le refuse d'abord");
});
check("Critique, règles 7 et 8 ROUGE→VERT (fonctions seules) : un jugement qui oublie une critique grave ou majeure, la juge deux fois ou sans preuve relue est refusé ; une critique fondée sur la base ou sur le paragraphe d'une reprise doit un sort, traitée ou écartée avec motif", () => {
  const productions = { A: "Titre de la base, assez long.\n\nParagraphe de la base qui porte le défaut.", B: "Titre de la deuxième production.\n\nÉlément propre repris par la consolidation.\n\nAutre paragraphe hors reprise, non repris." };
  const x20 = "un constat assez long pour passer";
  const lot = [{ n: 1, lettre: "A", gravite: "majeur", extrait: "Paragraphe de la base qui porte", constat: x20 }, { n: 2, lettre: "B", gravite: "grave", extrait: "Élément propre repris par la", constat: x20 },
    { n: 3, lettre: "B", gravite: "majeur", extrait: "Autre paragraphe hors reprise", constat: x20 }, { n: 4, lettre: "B", gravite: "mineur", extrait: "Titre de la deuxième production", constat: x20 }];
  const juges = [1, 2, 3].map((n) => ({ n, fondee: true, preuve: lot[n - 1].extrait }));
  const jc = jugerCritiques(juges, lot, productions);
  ok(!jc.message && jc.fondees.join() === "1,2,3", `jugement complet, la mineure sans entrée : ${JSON.stringify(jc)}`);
  ok(/sans jugement \(n° 3\)/.test(jugerCritiques(juges.slice(0, 2), lot, productions).message || ""), "une critique majeure oubliée : rouge");
  ok(/jugée deux fois/.test(jugerCritiques([...juges, juges[0]], lot, productions).message || "") && /preuve de la critique n° 1/.test(jugerCritiques([{ ...juges[0], preuve: "un passage que la base ne porte pas" }, ...juges.slice(1)], lot, productions).message || ""), "jugée deux fois, preuve introuvable : rouge");
  ok(/sans liste de critiques/.test(jugerCritiques(undefined, lot, productions).message || "") && !jugerCritiques(undefined, [lot[3]], productions).message, "sans liste : rouge quand une grave ou majeure est à juger, vert sinon");
  const dus = sortsDus({ fondees: jc.fondees, lot, base: "A", reprises: [{ lettre: "B", extrait: "Élément propre repris" }], productions });
  ok(dus.join() === "1,2", `sorts dus : la base (1) et le paragraphe repris (2), pas le paragraphe hors reprise (3) : ${dus}`);
  ok(paragraphesTouches("Titre de la base … porte le défaut", productions.A).size === 2 && paragraphesTouches("un passage absent du texte", productions.A) === null, "paragraphes touchés par un extrait en fragments");
  ok(/sans sort \(n° 2\)/.test(jugerSorts({ sorts: [{ n: 1, sort: "traitée" }] }, dus, lot).message || ""), "une critique fondée sans sort : rouge");
  ok(/écartée sans motif/.test(jugerSorts({ sorts: [{ n: 1, sort: "traitée" }, { n: 2, sort: "écartée" }] }, dus, lot).message || ""), "un sort « écartée » sans motif : rouge");
  const js = jugerSorts({ sorts: [{ n: 1, sort: "traitée" }, { n: 2, sort: "ecartee", motif: "la reprise garde ce passage, le défaut ne tient qu'au titre" }] }, dus, lot);
  ok(!js.message && js.traitees.join() === "1" && js.ecartees.join() === "2", `sorts complets, avec ou sans accent : ${JSON.stringify(js)}`);
});
check("Critique, règles 3 et 4 ROUGE→VERT (fonctions seules) : la consigne d'un critique porte la demande mot pour mot, le brief et la version précédente, sans nom d'auteur ni autre phase ; un nom écrit dans une critique posée telle quelle chez le juge est relevé, masqué il passe ; sans critiques, la consigne du juge est celle de la 1.28.0", () => {
  const prec = { phase: "cadrage", fichier: "PRECEDENTE-cadrage.md", empreinte: sha("Version consolidée du cadrage."), texte: "Version consolidée du cadrage." };
  const t = consigneCritique({ nom: "conception", rang: 3, total: 4, demande: TEXTE_DEMANDE, empreinteDemande: DEM.empreinte, precedente: prec, brief: BRIEFS_DEFAUT.conception, lettres: ["A", "C"], fichiers: { A: "A/livrable.md", C: "C/livrable.md" } });
  ok(gardeDemande(t, DEM) === null && gardePrecedente(t, prec) === null && gardeBrief(t, BRIEFS_DEFAUT.conception) === null && gardeAveugle(t, "la consigne d'un critique") === null, "pièces portées, aucun auteur");
  ok(/la production A et la production C/.test(t) && /`C\/livrable\.md` de ton dossier/.test(t) && !/postulat/.test(t), "les lettres, les fichiers, aucune phase hors de la chaîne");
  ok(/^aveugle : la consigne d'un critique nomme un auteur/.test(gardeAveugle(t.replace("Tu n'en as écrit aucune", "Codex en a écrit une"), "la consigne d'un critique") || ""), "un nom d'agent dans la consigne d'un critique : rouge");
  const productions = { A: { texte: "Production A.", chemin: "A.md", captures: null }, B: { texte: "Production B.", chemin: "B.md", captures: null } };
  const rubrique = { echelle: { min: 1, max: 5 }, criteres: [{ id: "a", libelle: "aaa", poids: 1 }] };
  const base = { nom: "postulat", rang: 1, total: 2, demande: TEXTE_DEMANDE, empreinteDemande: DEM.empreinte, precedente: null, brief: BRIEFS_DEFAUT.postulat, rubrique, empreintePresentation: "e", productions, dossierPresentation: "P" };
  const critique = (constat) => [{ n: 1, lettre: "A", gravite: "majeur", extrait: "Production A.", constat }];
  ok(/^aveugle : la consigne du juge nomme un auteur/.test(gardeAveugle(consigneJuge({ ...base, critiques: critique("Comme le ferait Gemini, le titre ne date rien") })) || ""), "un nom d'agent dans une critique posée telle quelle chez le juge : rouge");
  const masquee = consigneJuge({ ...base, critiques: critique("Comme le ferait [nom masqué], le titre ne date rien") });
  ok(gardeAveugle(masquee) === null && /- Critique n° 1 \(majeur\)/.test(masquee) && /"critiques"/.test(masquee) && gardeDemande(masquee, DEM) === null && gardeBrief(masquee, BRIEFS_DEFAUT.postulat) === null, "le nom masqué passe ; la critique est sous sa production, ses pièces y sont");
  ok(consigneJuge(base) === consigneJuge({ ...base, critiques: null }) && !/Critique n°|"critiques"|critiques que les autres/.test(consigneJuge(base)), "sans critiques, rien du temps de critique dans la consigne du juge");
  // Essai réel du 28/12/2026 (chaîne ad9ae16dbca8) : le modèle montrait « extrait: "un passage copié tel quel, ou element: … » ; un juge réel a écrit « element: … » DANS le champ extrait, et consolider a refusé son jugement.
  const modele3 = JSON.parse((consigneJuge({ ...base, productions: { ...productions, C: { texte: "Production C.", chemin: "C.md", captures: null } } }).match(/```json\n([\s\S]*?)\n```/) || [])[1] || "{}");
  ok(Array.isArray(modele3.ecartes) && modele3.ecartes.length === 2 && modele3.ecartes.every((e) => !/element\s*:/.test(e.extrait || ""))
    && modele3.ecartes.some((e) => e.extrait && !("element" in e)) && modele3.ecartes.some((e) => e.element && !("extrait" in e)),
  "le modèle du jugement montre l'extrait et l'élément dans 2 entrées distinctes, jamais « element: » dans un extrait (rouge sur le modèle d'avant)");
  // Même essai, phase 3 : un juge s'est corrigé par un second bloc json à la suite du premier, et consolider a refusé « 2 blocs json ». La consigne le dit désormais.
  ok(/Un seul bloc json dans toute ta réponse : si tu corriges une entrée, corrige-la dans ce bloc/.test(consigneJuge(base)), "la consigne du juge dit de corriger dans le bloc, jamais par un second bloc (rouge sur la consigne d'avant)");
});

// La chaîne par défaut, d'objet porteur, sur un poste à part : le faux lanceur y tient le journal des gestes comme le vrai, que lisent le bilan et le refus des relectures ouvertes.
const PK = join(T, "poste-critique");
const K = { id: "critique", travail: join(T, "chaine-critique"), journal: join(T, "faux-critique.jsonl"), poste: PK };
K.env = { FAUX_JOURNAL_GESTES: "1", FAUX_JOURNAL: K.journal, FORGE_UTILISATEUR_DIR: PK };
K.ouvrir = lancer(["phases", "ouvrir", "--objet", "porteur", "--demande", DEMANDE, "--rubrique", RUBRIQUE, "--travail", K.travail], K.env);
K.chaine = K.ouvrir.j.chaine;
const critiquesDe = (c) => gestes(c, "relire").filter((x) => x.temps_env === "critique");
const cleDe = (c, p) => JSON.parse(readFileSync(join(c.travail, "cles", `${p.rang}-${p.nom}.json`), "utf8")).revelation;
const phaseCourante = (c) => etatDe(c).phases[etatDe(c).courante];
const lettreDe = (rev, membre) => Object.keys(rev).find((l) => rev[l] === membre);
const lignesPresentees = (pr, l) => readFileSync(join(pr.dossier, l, readdirSync(join(pr.dossier, l)).find((x) => x.endsWith(".md"))), "utf8").split("\n");
/** La critique de Claude : une critique majeure par production qu'il relit, sur la ligne « Élément propre… » de cette production. */
function critiqueClaude(c, r, texte = null) {
  const f = join(T, `critique-claude-${c.id}-${r.j.phase}.json`);
  writeFileSync(f, texte ?? JSON.stringify({ critiques: r.j.critique.lettres.map((l) => ({ lettre: l, gravite: "majeur", extrait: lignesPresentees(r.j.presentation, l).find((x) => x.startsWith("Élément propre")).trim(), constat: "Cet élément ne dit pas à quelle date le comité fera le bilan" })) }));
  return f;
}
/** Le juge simulé d'une phase critiquée : il recopie l'empreinte de sa consigne, note la base au plus haut, reprend l'élément propre de la lettre suivante, et juge fondée chaque critique
 *  grave ou majeure du lot, preuve prise à son extrait. Rend les critiques dont un sort est dû : celles qui visent la base, ou la ligne reprise. */
function jugementCritique(c, k, { oublie = false } = {}) {
  const pr = k.j.presentation, lettres = pr.lettres, b = lettres[0], autres = lettres.slice(1), ligneDe = (l, debut) => lignesPresentees(pr, l).find((x) => x.startsWith(debut)).trim();
  const lot = JSON.parse(readFileSync(k.j.critiques.lot, "utf8")).critiques, aJuger = lot.filter((x) => ["grave", "majeur"].includes(x.gravite));
  const empreinte = /à recopier dans ton jugement : ([0-9a-f]{16})/.exec(readFileSync(k.j.juge.consigne, "utf8"))[1];
  const j = { presentation: empreinte, notes: Object.fromEntries(lettres.map((l) => [l, l === b ? { reponse: 5, justesse: 5, usage: 4 } : { reponse: 3, justesse: 4, usage: 3 }])), base: b,
    reprises: autres.length ? [{ lettre: autres[0], extrait: ligneDe(autres[0], "Élément propre"), raison: "dit où le lecteur trouve la réponse" }] : [],
    ecartes: autres.map((l) => ({ lettre: l, extrait: ligneDe(l, "La piste"), motif: "redit le plan de la base sans apport mesurable" })),
    critiques: (oublie ? aJuger.slice(1) : aJuger).map((x) => ({ n: x.n, fondee: true, preuve: x.extrait, raison: "le passage relu le montre" })) };
  writeFileSync(k.j.juge.jugement, `Juge neuf, lecture seule.\n\n\`\`\`json\n${JSON.stringify(j, null, 1)}\n\`\`\`\n`);
  return { lot, aJuger, base: b, dus: aJuger.filter((x) => x.lettre === b || (autres.length && x.lettre === autres[0] && x.extrait.startsWith("Élément propre"))).map((x) => x.n) };
}
function sortsDe(c, phase, dus, { manque = false, sansMotif = false } = {}) {
  const f = join(T, `sorts-${c.id}-${phase}.json`);
  writeFileSync(f, JSON.stringify({ sorts: (manque ? dus.slice(1) : dus).map((n, i) => (sansMotif ? { n, sort: "écartée" } : i === 0 ? { n, sort: "traitée" } : { n, sort: "écartée", motif: "la version consolidée garde ce passage, le défaut tient au titre" })) }));
  return f;
}
const consoliderCritique = (c, phase, k, env = {}) => { const jg = jugementCritique(c, k); return phases(c, ["consolider", "--consolidee", consolidee(c, phase), ...(jg.dus.length ? ["--sorts", sortsDe(c, phase, jg.dus)] : [])], env); };

check("Critique, règles 11 et 12 VERT puis ROUGE : la chaîne par défaut annonce 14 demandes et 8 avec --sans-critique, 6 et 4 pour une seule phase de production, l'attente ajoute la médiane de relire ; l'option retournée dans l'état ou donnée à une autre commande est refusée", () => {
  const { code, j } = K.ouvrir;
  ok(code === 0 && j.critique.active === true && j.cout.demandes_tiers_prevues === 14 && j.cout.phases === 4 && /temps de critique/.test(j.cout.source), `ouvrir : ${code} ${JSON.stringify({ critique: j.critique, cout: j.cout, message: j.message }).slice(0, 500)}`);
  ok(N.ouvrir.j.critique.active === false && N.ouvrir.j.critique.retiree_par === "--sans-critique" && N.ouvrir.j.cout.demandes_tiers_prevues === 8, `sans critique : ${JSON.stringify(N.ouvrir.j.cout)}`);
  const poste = join(T, "poste-mesure-critique"); mkdirSync(poste, { recursive: true });
  writeFileSync(join(poste, "agents-tiers-journal.jsonl"), [["concevoir", "antigravity", 300], ["relire", "antigravity", 200]].map(([g, a, d]) => JSON.stringify({ geste: g, agent: a, duree_s: d, verdict: "PASS" })).join("\n") + "\n");
  const une = chaine("une-phase", { args: ["--phases", "conception"], poste }), uneSans = chaine("une-phase-sans", { args: ["--phases", "conception", ...SANS], poste });
  ok(une.ouvrir.j.cout.demandes_tiers_prevues === 6 && uneSans.ouvrir.j.cout.demandes_tiers_prevues === 4 && une.ouvrir.j.cout.attente_estimee_s === 700 && uneSans.ouvrir.j.cout.attente_estimee_s === 500, `une seule phase : ${JSON.stringify([une.ouvrir.j.cout, uneSans.ouvrir.j.cout]).slice(0, 500)}`);
  const f = join(K.travail, "phases-etat.json"), orig = readFileSync(f, "utf8"), e = JSON.parse(orig); e.critique.active = false; ecrireEtat(K, e);
  const a = phases(K, ["produire", "--production-claude", productionClaude(K, "postulat")]);
  ok(a.code === 2 && /^option de critique changée en cours de chaîne/.test(a.j.message) && gestes(K, "concevoir").length === 0, `option retournée dans l'état : ${a.code} ${a.j.message}`);
  writeFileSync(f, orig);
  const b = phases(K, ["produire", "--production-claude", productionClaude(K, "postulat"), "--sans-critique"]);
  ok(b.code === 2 && /^--sans-critique se donne à phases ouvrir et se scelle/.test(b.j.message) && gestes(K, "concevoir").length === 0, `option donnée à produire : ${b.code} ${b.j.message}`);
  const s = phases(N, ["critiquer", "--critique-claude", DEMANDE]);
  ok(s.code === 2 && /^le temps de critique est retiré de cette chaîne \(ouverte avec --sans-critique/.test(s.j.message), `critiquer dans une chaîne sans critique : ${s.code} ${s.j.message}`);
});
let KP = null, KR = null;
check("Critique, règles 2, 3 et 4 VERT : produire présente 3 productions et prépare le temps de critique ; la consigne de Claude vise les 2 autres lettres, porte demande et brief, ne nomme aucun auteur ; le juge n'a pas encore de consigne", () => {
  KP = phases(K, ["produire", "--production-claude", productionClaude(K, "postulat")]);
  ok(KP.code === 0 && KP.j.verdict === "PASS" && KP.j.presentation.lettres.join("") === "ABC" && KP.j.critique.du === true && KP.j.juge.consigne === null, `produire : ${KP.code} ${JSON.stringify(KP.j).slice(0, 500)}`);
  const rev = cleDe(K, phaseCourante(K));
  ok(KP.j.critique.lettres.join("") === "ABC".replace(lettreDe(rev, "claude"), "") && /phases critiquer/.test(KP.j.critique.commande), `Claude critique les 2 autres : ${KP.j.critique.lettres}`);
  const cc = readFileSync(KP.j.critique.consigne, "utf8");
  ok(extraireBloc(cc, "demande") === TEXTE_DEMANDE && cc.includes(BRIEFS_DEFAUT.postulat) && extraireBloc(cc, "precedente") === null, "pièces de la consigne de Claude");
  ok(!NOMS_AGENTS.test(cc.split(KP.j.presentation.dossier).join("").replace(TEXTE_DEMANDE, "")), "aucun auteur dans la consigne de Claude");
  ok(!NOMS_AGENTS.test(JSON.stringify({ lettres: KP.j.critique.lettres, presentation: KP.j.presentation, juge: KP.j.juge })), "la sortie ne dit l'auteur d'aucune lettre (seules les consignes de la session, et le nom de son fichier, nomment Claude)");
  ok(!existsSync(join(phaseCourante(K).dossier, "consigne-juge.md")), "pas de consigne du juge avant la critique");
});
check("Critique, règles 1, 2, 4 et 6 ROUGE : avant la critique, consolider est refusé ; sans critique de Claude, ou sur sa propre lettre, rien ne part ; la propre production d'un tiers ou la critique de Claude dans son dossier, un nom d'agent, une demande altérée ou un brief altéré dans sa consigne refusent le lancement ; aucun tiers ne relit", () => {
  const ordre = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat")]);
  ok(ordre.code === 2 && /^ordre : le temps de critique de la phase postulat n'est pas joué/.test(ordre.j.message), `consolider avant la critique : ${ordre.code} ${ordre.j.message}`);
  const sans = phases(K, ["critiquer"]);
  ok(sans.code === 2 && /^scellé de Claude : --critique-claude/.test(sans.j.message), `sans critique de Claude : ${sans.code} ${sans.j.message}`);
  const p = phaseCourante(K), rev = cleDe(K, p), lc = lettreDe(rev, "claude");
  const sienne = critiqueClaude(K, KP, JSON.stringify({ critiques: [{ lettre: lc, gravite: "majeur", extrait: lignesPresentees(KP.j.presentation, lc).find((x) => x.startsWith("La piste")).trim(), constat: "La critique de sa propre production" }] }));
  const r1 = phases(K, ["critiquer", "--critique-claude", sienne]);
  ok(r1.code === 2 && /critique n° 1 de Claude est refusée : lettre/.test(r1.j.message), `sa propre lettre : ${r1.code} ${r1.j.message}`);
  const bonne = critiqueClaude(K, KP), t = p.critique.tiers.codex, lx = lettreDe(rev, "codex");
  copyFileSync(join(KP.j.presentation.dossier, lx, readdirSync(join(KP.j.presentation.dossier, lx)).find((x) => x.endsWith(".md"))), join(t.entree, "notes.md"));
  const r2 = phases(K, ["critiquer", "--critique-claude", bonne]);
  ok(r2.code === 2 && /^cloisonnement : le dossier du critique porte sa propre production/.test(r2.j.message), `sa propre production : ${r2.code} ${r2.j.message}`);
  rmSync(join(t.entree, "notes.md")); copyFileSync(bonne, join(t.entree, "notes.json"));
  const r3 = phases(K, ["critiquer", "--critique-claude", bonne]);
  ok(r3.code === 2 && /^cloisonnement : le dossier du critique porte la critique d'un autre participant/.test(r3.j.message), `la critique de Claude : ${r3.code} ${r3.j.message}`);
  rmSync(join(t.entree, "notes.json"));
  const fc = t.consigne.chemin, orig = readFileSync(fc, "utf8");
  writeFileSync(fc, orig.replace("Tu n'en as écrit aucune", "Gemini en a écrit une"));
  const r4 = phases(K, ["critiquer", "--critique-claude", bonne]);
  ok(r4.code === 2 && /^aveugle : la consigne d'un critique nomme un auteur/.test(r4.j.message), `un nom dans la consigne d'un critique : ${r4.code} ${r4.j.message}`);
  writeFileSync(fc, orig.replace(extraireBloc(orig, "demande"), TEXTE_DEMANDE.replace("samedi", "dimanche")));
  const r5 = phases(K, ["critiquer", "--critique-claude", bonne]);
  ok(r5.code === 2 && /^demande d'origine altérée dans la consigne/.test(r5.j.message), `demande altérée : ${r5.code} ${r5.j.message}`);
  writeFileSync(fc, orig.replace(BRIEFS_DEFAUT.postulat, "Un autre brief."));
  const r6 = phases(K, ["critiquer", "--critique-claude", bonne]);
  ok(r6.code === 2 && /^brief de la phase absent ou altéré/.test(r6.j.message), `brief altéré : ${r6.code} ${r6.j.message}`);
  writeFileSync(fc, orig);
  ok(critiquesDe(K).length === 0 && phaseCourante(K).critique.etat === "preparee" && !phaseCourante(K).critique.critique_claude, "aucun tiers n'a relu, rien n'est scellé");
});
check("Critique, règles 1 à 5 VERT : critiquer scelle la critique de Claude et lance les 2 tiers sur exactement les 2 productions qui ne sont pas la leur, avec demande et brief ; un extrait faux sort du lot, un nom écrit par un tiers se masque ; le juge lit les critiques vérifiées sous leur production, sans auteur", () => {
  const fc = critiqueClaude(K, KP);
  KR = phases(K, ["critiquer", "--critique-claude", fc], { FAUX_CODEX_CRITIQUE: "extrait-faux", FAUX_ANTIGRAVITY_CRITIQUE: "nom" });
  ok(KR.code === 0 && KR.j.verdict === "PASS", `critiquer : ${KR.code} ${JSON.stringify(KR.j).slice(0, 600)}`);
  const appels = critiquesDe(K), rev = cleDe(K, phaseCourante(K)), presentes = phaseCourante(K).presentation.fichiers, nom = phaseCourante(K).livrable;
  ok(appels.length === 2 && appels.map((x) => x.agent).sort().join(",") === "antigravity,codex" && nom === "postulat.md", `2 critiques attendues : ${appels.map((x) => x.agent)} (livrable ${nom})`);
  for (const x of appels) {
    const propre = lettreDe(rev, x.agent), autres = ["A", "B", "C"].filter((l) => l !== propre);
    ok(x.contenu.join(",") === ["BRIEF.md", "DEMANDE.md", ...autres.map((l) => `${l}/${nom}`)].sort().join(","), `${x.agent} : dossier ${x.contenu}`);
    ok(autres.every((l) => x.empreintes[`${l}/${nom}`] === presentes[l].empreinte) && !Object.values(x.empreintes).includes(presentes[propre].empreinte) && !Object.values(x.empreintes).includes(sha(readFileSync(fc))), `${x.agent} : les 2 autres productions, jamais la sienne ni la critique de Claude`);
    ok(extraireBloc(x.consigne, "demande") === TEXTE_DEMANDE && x.consigne.includes(BRIEFS_DEFAUT.postulat) && !NOMS_AGENTS.test(x.consigne.replace(TEXTE_DEMANDE, "")), `${x.agent} : pièces et aveugle de la consigne reçue`);
    ok(x.temps_env === "critique" && x.chaine_env === K.chaine && x.objet === "porteur", `${x.agent} : temps ${x.temps_env}, chaîne ${x.chaine_env}, objet ${x.objet}`);
  }
  // Claude : 2 critiques majeures ; chaque tiers : 2 par production relue, une majeure et une mineure, sur 2 productions. La première de Codex cite un extrait faux.
  const c = KR.j.critiques;
  ok(c.emises === 10 && c.verifiees === 9 && c.rejetees === 1 && c.par_motif.extrait === 1 && c.noms_masques === 1 && c.a_juger === 5 && c.par_gravite.mineur === 4, `comptes : ${JSON.stringify(c)}`);
  const juge = readFileSync(KR.j.juge.consigne, "utf8"), lot = JSON.parse(readFileSync(c.lot, "utf8")).critiques;
  ok(lot.length === 9 && lot.map((x) => x.n).join() === "1,2,3,4,5,6,7,8,9" && lot.every((x) => !("auteur" in x)) && !NOMS_AGENTS.test(JSON.stringify(lot)), `lot anonyme : ${JSON.stringify(lot).slice(0, 300)}`);
  ok(gardeAveugle(juge) === null && !NOMS_AGENTS.test(juge.replace(TEXTE_DEMANDE, "")) && /\[nom masqué\]/.test(juge) && !/ne porte nulle part/.test(juge), "le juge ne lit aucun nom, ni l'extrait faux");
  ok(extraireBloc(juge, "demande") === TEXTE_DEMANDE && juge.includes(BRIEFS_DEFAUT.postulat) && ["A", "B", "C"].every((l) => juge.includes(`#### Les critiques qui visent la production ${l}`)) && lot.every((x) => juge.includes(`- Critique n° ${x.n} (${x.gravite}) : « ${x.extrait} »`)), "pièces, critiques sous leur production");
  ok(!NOMS_AGENTS.test(JSON.stringify({ c: KR.j.critiques, j: KR.j.juge, p: KR.j.presentation })), "la sortie ne nomme aucun auteur");
  const e = phaseCourante(K).critique;
  ok(e.etat === "jouee" && e.critique_claude.empreinte === sha(readFileSync(fc)) && Date.parse(e.critique_claude.scelle_le) <= Date.parse(e.lancee_le), "la critique de Claude est scellée avant le lancement");
});
check("Critique, règles 1, 7 et 8 ROUGE puis VERT : une critique de Claude modifiée après le scellé, un jugement qui oublie une critique majeure, une critique fondée sans sort, un écart sans motif refusent la consolidation ; complète, elle écrit le compte des critiques au journal et révèle leurs auteurs", () => {
  const fc = join(T, `critique-claude-${K.id}-postulat.json`), orig = readFileSync(fc, "utf8");
  let jg = jugementCritique(K, KR);
  writeFileSync(fc, orig.replace("Cet élément", "Cet élément modifié"));
  const a = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat"), "--sorts", sortsDe(K, "postulat", jg.dus)]);
  ok(a.code === 2 && /^scellé de Claude : la critique de Claude .* modifiée ou retirée après son scellé/.test(a.j.message), `critique modifiée : ${a.code} ${a.j.message}`);
  writeFileSync(fc, orig);
  jugementCritique(K, KR, { oublie: true });
  const b = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat"), "--sorts", sortsDe(K, "postulat", jg.dus)]);
  ok(b.code === 2 && /critique\(s\) grave\(s\) ou majeure\(s\) sans jugement/.test(b.j.message), `jugement qui oublie une critique : ${b.code} ${b.j.message}`);
  jg = jugementCritique(K, KR);
  ok(jg.dus.length >= 1, `au moins une critique fondée vise la base ou la reprise : ${JSON.stringify(jg.dus)}`);
  const c = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat")]);
  ok(c.code === 2 && /--sorts <sorts\.json> attendu/.test(c.j.message), `sans sorts : ${c.code} ${c.j.message}`);
  const d1 = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat"), "--sorts", sortsDe(K, "postulat", jg.dus, { manque: true })]);
  ok(d1.code === 2 && /critique\(s\) fondée\(s\) sans sort/.test(d1.j.message), `une critique fondée sans sort : ${d1.code} ${d1.j.message}`);
  const d2 = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat"), "--sorts", sortsDe(K, "postulat", jg.dus, { sansMotif: true })]);
  ok(d2.code === 2 && /écartée sans motif/.test(d2.j.message), `écartée sans motif : ${d2.code} ${d2.j.message}`);
  ok(lignesPhase(K).length === 0 && phaseCourante(K).etat === "presentee", "aucune ligne écrite, la phase reste à consolider");
  const k = phases(K, ["consolider", "--consolidee", consolidee(K, "postulat"), "--sorts", sortsDe(K, "postulat", jg.dus)]);
  ok(k.code === 0 && k.j.verdict === "PASS", `consolider : ${k.code} ${JSON.stringify(k.j).slice(0, 500)}`);
  const l = lignesPhase(K)[0], cr = l.critiques;
  ok(cr.du === true && cr.emises === 10 && cr.verifiees === 9 && cr.fondees === 5 && cr.sort_du === jg.dus.length && cr.traitees === 1 && cr.ecartees === jg.dus.length - 1 && cr.tiers_absents.length === 0 && cr.noms_masques === 1, `ligne : ${JSON.stringify(cr)}`);
  ok(cr.par_membre.claude.emises === 2 && cr.par_membre.claude.fondees === 2 && cr.par_membre.codex.emises === 4 && cr.par_membre.codex.verifiees === 3 && cr.par_membre.codex.fondees === 1 && cr.par_membre.antigravity.fondees === 2 && !/[A-Za-z]:[\\/]/.test(JSON.stringify(l)), `par membre, sans chemin : ${JSON.stringify(cr.par_membre)}`);
  ok(Object.values(k.j.critiques.auteurs).sort().join(",") === "antigravity,antigravity,antigravity,antigravity,claude,claude,codex,codex,codex" && existsSync(join(etatDe(K).phases[0].dossier, "consolidee", "sorts.json")), `auteurs révélés à la consolidation : ${JSON.stringify(k.j.critiques.auteurs)}`);
});
check("Critique, règles 4 et 9, STR-3 VERT : la phase suivante d'une chaîne du porteur part, les critiques ne comptant pas comme relectures ouvertes ; un tiers en échec à la critique après la relance unique laisse les critiques présentes ; consignes et dossiers portent la version précédente", () => {
  const gestesPoste = lignes(join(PK, "agents-tiers-journal.jsonl")), ouvertes = relecturesOuvertes(gestesPoste, lignes(join(PK, "agents-tiers-arbitrage.jsonl")));
  ok(ouvertes.length === 0 && gestesPoste.filter((l) => l.temps === "critique" && l.objet === "porteur").length === 2, `relectures du porteur ouvertes : ${JSON.stringify(ouvertes)}`);
  const p = phases(K, ["produire", "--production-claude", productionClaude(K, "cadrage")]);
  ok(p.code === 0 && p.j.verdict === "PASS" && p.j.critique.du, `produire cadrage, objet porteur : ${p.code} ${JSON.stringify(p.j).slice(0, 400)}`);
  const avant = critiquesDe(K).length;
  const r = phases(K, ["critiquer", "--critique-claude", critiqueClaude(K, p)], { FAUX_ANTIGRAVITY_CRITIQUE: "fail-delai" });
  ok(r.code === 4 && r.j.verdict === "PARTIEL" && r.j.tiers_absents.length === 1 && r.j.tiers_absents[0].agent === "antigravity" && r.j.tiers_absents[0].cause === "echec_apres_relance", `critiquer : ${r.code} ${JSON.stringify(r.j).slice(0, 400)}`);
  const neufs = critiquesDe(K).slice(avant), ag = neufs.filter((x) => x.agent === "antigravity");
  ok(neufs.length === 3 && ag.length === 2 && ag[1].delai === "1800", `relance unique à délai doublé : ${neufs.map((x) => `${x.agent}:${x.delai}`)}`);
  const copie = etatDe(K).phases[0].consolidation.copie, texteC = readFileSync(copie, "utf8");
  for (const x of neufs) ok(extraireBloc(x.consigne, "precedente") === texteC && x.empreintes["PRECEDENTE-postulat.md"] === sha(readFileSync(copie)), `${x.agent} : la version précédente dans sa consigne et son dossier`);
  ok(extraireBloc(readFileSync(r.j.juge.consigne, "utf8"), "precedente") === texteC && extraireBloc(readFileSync(p.j.critique.consigne, "utf8"), "precedente") === texteC, "la version précédente chez le juge et chez Claude");
  ok(r.j.critiques.emises === 6 && r.j.critiques.verifiees === 6, `comptes, Claude et le seul tiers rendu : ${JSON.stringify(r.j.critiques)}`);
  const k = consoliderCritique(K, "cadrage", r);
  ok(k.code === 0, `consolider cadrage : ${k.code} ${k.j.message}`);
  const l = lignesPhase(K)[1];
  ok(l.critiques.tiers_absents.length === 1 && l.critiques.tiers_absents[0].cause === "echec_apres_relance" && l.critiques.par_membre.antigravity === undefined, `ligne : ${JSON.stringify(l.critiques)}`);
});
check("Critique, règle 10 ROUGE→VERT : un temps de critique interrompu ne se relance pas sans --reprendre ; --reprendre refuse une autre critique de Claude et ne relance que le tiers dont la critique manque", () => {
  const p = phases(K, ["produire", "--production-claude", productionClaude(K, "conception")]);
  ok(p.code === 0, `produire conception : ${p.code} ${p.j.message}`);
  const fc = critiqueClaude(K, p), r = phases(K, ["critiquer", "--critique-claude", fc]);
  ok(r.code === 0, `critiquer : ${r.code} ${r.j.message}`);
  const e = etatDe(K), c = e.phases[2].critique, avant = critiquesDe(K).length;
  c.etat = "lancee"; c.tiers.antigravity.rendue = null; ecrireEtat(K, e); rmSync(c.tiers.antigravity.trio, { recursive: true, force: true });
  const sans = phases(K, ["critiquer", "--critique-claude", fc]);
  ok(sans.code === 2 && /--reprendre le reprend sans relancer un tiers dont la critique est rendue/.test(sans.j.message), `sans --reprendre : ${sans.code} ${sans.j.message}`);
  const autre = join(T, "critique-autre.json"); writeFileSync(autre, JSON.stringify({ critiques: [] }));
  const a = phases(K, ["critiquer", "--critique-claude", autre, "--reprendre"]);
  ok(a.code === 2 && /la critique de Claude a changé depuis son scellé/.test(a.j.message), `une autre critique : ${a.code} ${a.j.message}`);
  // Le tiers dont la critique est rendue (codex) : son enregistrement dans l'état de la chaîne et les octets de ses sorties scellées, relevés avant la reprise. trio.mjs --reprendre
  // épargne de lui-même une tâche finie : le faux lanceur ne voit donc pas un lancement de trop, seule la réécriture de l'enregistrement de la critique rendue le trahit.
  const tiersRendu = () => { const t = etatDe(K).phases[2].critique.tiers.codex, d = join(t.trio, "sorties"); return { rendue: JSON.stringify(t.rendue), le: t.rendue && t.rendue.rendue_le, octets: readdirSync(d).sort().map((f) => `${f}:${sha(readFileSync(join(d, f)))}`).join(" ") }; };
  const renduAvant = tiersRendu(), lancementsAvant = lignes(K.journal).filter((x) => !x.a_blanc).length;
  const k = phases(K, ["critiquer", "--critique-claude", fc, "--reprendre"]), apres = critiquesDe(K).slice(avant), lances = lignes(K.journal).filter((x) => !x.a_blanc).slice(lancementsAvant), rendu = tiersRendu();
  ok(lances.length === 1 && lances[0].agent === "antigravity" && apres.length === 1 && apres[0].agent === "antigravity", `reprise : un seul lancement, pour antigravity seul ; reçus : ${lances.map((x) => `${x.agent} (${x.geste})`).join(", ") || "aucun"}`);
  ok(rendu.octets === renduAvant.octets, `reprise : la critique scellée de codex a changé d'octets (${renduAvant.octets} → ${rendu.octets})`);
  ok(rendu.rendue === renduAvant.rendue, `reprise : codex, dont la critique était rendue, a été relancé à tort : son enregistrement de critique rendue est réécrit (rendue_le ${renduAvant.le} → ${rendu.le})`);
  ok(k.code === 0 && k.j.verdict === "PASS" && k.j.critiques.emises === 10, `reprise : ${k.code} ${JSON.stringify(k.j.critiques || k.j.message)}`);
  const kk = consoliderCritique(K, "conception", k);
  ok(kk.code === 0 && kk.j.suivante.phase === "isto", `consolider conception : ${kk.code} ${kk.j.message}`);
});
check("Critique, STR-3 et bilan VERT : isto du porteur part après les critiques et la chaîne se clôt ; trio.mjs bilan compte les critiques des 3 phases et sort les critiques des relectures à clore", () => {
  const i = phases(K, ["isto", "--reponse-claude", reponseIsto(K)]);
  ok(i.code === 0 && i.j.verdict === "PASS", `isto : ${i.code} ${JSON.stringify(i.j).slice(0, 300)}`);
  ok(gestes(K, "relire").filter((x) => !x.temps_env).length === 2, "isto relit sans la marque de critique");
  const trioIsto = i.j.trio.travail, conf = JSON.parse(readFileSync(join(trioIsto, "confrontation.json"), "utf8"));
  writeFileSync(join(trioIsto, "arbitrage.json"), JSON.stringify({ geste: "relire", groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", preuve: "livrable.md relu à la ligne citée : le défaut y est" })) }));
  const cl = lancer(["clore", "--travail", trioIsto, "--sans-arbitre", "recette à tiers simulés, aucun arbitre neuf lancé"], K.env);
  ok(cl.code === 0, `trio.mjs clore : ${cl.code} ${JSON.stringify(cl.j).slice(0, 300)}`);
  const f = phases(K, ["clore"]);
  ok(f.code === 0 && f.j.verdict === "PASS", `phases clore : ${f.code} ${f.j.message}`);
  const b = lancer(["bilan", "--objet", "porteur"], K.env), ph = (b.j.phases || {}).critiques || {}, s3 = (b.j.strategies || {})["STR-3"] || {};
  ok(b.code === 0 && ph.phases === 3 && ph.emises === 26 && ph.verifiees === 25 && ph.par_membre.claude.emises === 6 && ph.tiers_absents["antigravity:echec_apres_relance"] === 1, `bilan des phases (10 + 6 + 10 critiques émises) : ${JSON.stringify(ph)}`);
  ok(s3.arbitrables.denominateur === 1 && s3.cloture.numerateur === 1 && b.j.journaux.critiques_de_phase === critiquesDe(K).length, `STR-3 sans les critiques : ${JSON.stringify({ arbitrables: s3.arbitrables, cloture: s3.cloture, critiques: b.j.journaux && b.j.journaux.critiques_de_phase })}`);
});
check("Critique, règle 9 et leçon 2 VERT : 2 productions seulement, chacun critique celle de l'autre ; la chaîne à une seule phase de production ne cite aucune phase absente, ni chez Claude, ni chez le tiers, ni chez le juge", () => {
  const c = chaine("critique-deux", { env: { FAUX_ANTIGRAVITY: "fail-delai" }, args: ["--phases", "conception"] });
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, "conception")]);
  ok(p.code === 4 && p.j.presentation.lettres.join("") === "AB" && p.j.critique.lettres.length === 1, `produire : ${p.code} ${JSON.stringify(p.j).slice(0, 300)}`);
  const r = phases(c, ["critiquer", "--critique-claude", critiqueClaude(c, p)]);
  ok(r.code === 0 && r.j.verdict === "PASS", `critiquer : ${r.code} ${JSON.stringify(r.j).slice(0, 300)}`);
  const x = critiquesDe(c), lc = lettreDe(cleDe(c, etatDe(c).phases[0]), "claude");
  ok(x.length === 1 && x[0].agent === "codex" && x[0].contenu.join(",") === ["BRIEF.md", "DEMANDE.md", `${lc}/livrable.md`].sort().join(","), `le seul tiers critique la seule production de Claude : ${x.map((y) => `${y.agent}:${y.contenu}`)}`);
  ok(r.j.critiques.emises === 3 && r.j.critiques.verifiees === 3, `comptes : ${JSON.stringify(r.j.critiques)}`);
  const textes = [readFileSync(p.j.critique.consigne, "utf8"), x[0].consigne, readFileSync(r.j.juge.consigne, "utf8")];
  ok(textes.every((t) => !/postulat|cadrage/i.test(t.replace(TEXTE_DEMANDE, ""))), "aucune phase absente de la chaîne n'est citée");
  const k = consoliderCritique(c, "conception", r);
  ok(k.code === 0 && lignesPhase(c)[0].critiques.du === true && lignesPhase(c)[0].mode === "partiel", `consolider : ${k.code} ${k.j.message}`);
});
check("Critique, règle 9 VERT : sans tiers configuré, le temps de critique est sans objet ; critiquer le dit sans erreur, consolider n'attend rien, et la ligne du journal le dit", () => {
  const c = chaine("critique-seul", { env: { FAUX_DISPONIBLES: "" }, args: ["--phases", "conception"] });
  ok(c.ouvrir.code === 0 && /ni critique croisée/.test(c.ouvrir.j.cout.annonce), `ouvrir : ${JSON.stringify(c.ouvrir.j.cout)}`);
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, "conception")]);
  ok(p.code === 0 && p.j.verdict === "CLAUDE_SEUL" && p.j.critique.du === false && /sans objet/.test(p.j.critique.motif), `produire : ${p.code} ${JSON.stringify(p.j).slice(0, 300)}`);
  const r = phases(c, ["critiquer"]);
  ok(r.code === 0 && r.j.verdict === "CLAUDE_SEUL" && r.j.critique.du === false, `critiquer : ${r.code} ${JSON.stringify(r.j).slice(0, 300)}`);
  const k = phases(c, ["consolider", "--consolidee", consolidee(c, "conception")]);
  ok(k.code === 0 && lignesPhase(c)[0].critiques.du === false && lignesPhase(c)[0].critiques.cause === "sans_objet" && gestes(c, "relire").length === 0, `consolider : ${k.code} ${JSON.stringify(lignesPhase(c))}`);
});
check("Critique, leçon 2 VERT : une chaîne à phases nommées par l'appelant (esquisse, maquette) annonce 10 demandes, et ni la consigne de Claude, ni celles des tiers, ni celle du juge ne citent une phase par défaut absente", () => {
  const briefs = join(T, "briefs-nommees"); mkdirSync(briefs, { recursive: true });
  writeFileSync(join(briefs, "esquisse.md"), "Esquisse la réponse : la question tranchée, les 3 arguments qui la portent, la date de bilan.");
  writeFileSync(join(briefs, "maquette.md"), "Écris la note entière, une page, dans l'ordre de l'esquisse retenue.");
  const c = chaine("critique-nommees", { args: ["--phases", "esquisse,maquette", "--briefs", briefs] });
  ok(c.ouvrir.code === 0 && c.ouvrir.j.cout.demandes_tiers_prevues === 10, `ouvrir : ${c.ouvrir.code} ${JSON.stringify(c.ouvrir.j.cout || c.ouvrir.j.message)}`);
  const p = phases(c, ["produire", "--production-claude", productionClaude(c, "esquisse")]);
  const r = phases(c, ["critiquer", "--critique-claude", critiqueClaude(c, p)]);
  ok(r.code === 0, `critiquer : ${r.code} ${JSON.stringify(r.j).slice(0, 300)}`);
  const textes = [readFileSync(p.j.critique.consigne, "utf8"), ...critiquesDe(c).map((x) => x.consigne), readFileSync(r.j.juge.consigne, "utf8")];
  ok(textes.length === 4 && textes.every((t) => !/postulat|cadrage|conception/i.test(t.replace(TEXTE_DEMANDE, "")) && t.includes("esquisse")), `aucune phase par défaut citée : ${textes.map((t) => (/postulat|cadrage|conception/i.exec(t.replace(TEXTE_DEMANDE, "")) || ["—"])[0])}`);
});

rmSync(T, { recursive: true, force: true });
console.log(`trio-phases : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
