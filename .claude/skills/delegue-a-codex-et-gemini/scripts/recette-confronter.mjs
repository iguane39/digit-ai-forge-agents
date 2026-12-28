#!/usr/bin/env node
/**
 * recette-confronter.mjs — recette du lot l2b de la campagne trio-1.14 (revue « Challenge du Trio 1.13.1 par le Trio » du 15/12/2026) :
 * la confrontation à l'aveugle (confronter.mjs) et le vérificateur des règles jugées (verifier-regles-jugees.mjs). Aucun agent réel :
 * un faux lanceur (TRIO_LANCEUR_JS) tient lieu d'agent-tiers.mjs et un faux render_page (AGENT_TIERS_RENDER_PAGE) tient lieu du rendu.
 * Chaque proposition porte son cas ROUGE (le défaut reproduit) et son cas VERT.
 *   V9  la sortie standard et le tableau ne portent aucun compte par étiquette ; un détail anonyme par groupe et par étiquette ;
 *   V10 le mode --variantes : lettres tirées, copies sans nom de modèle, captures à 375 et 1 280 px, révélation à part ;
 *   V13 PARTIEL au premier extrait faux de Claude ; une source en FAIL ou REFUS hors des groupes et de la matrice ;
 *   V14 le même lieu comme le lanceur, les listes qui ne sont pas des constats, --correspondance relayée, une entrée tierce nue contrôlée ;
 *   V30 une exclusion de règle vise le couple oracle et règle ;
 *   V31 « medium », « moyen », « moyenne », « modéré » : non classé.
 * Usage : node recette-confronter.mjs · exit 0 = vert, 1 = au moins un cas rouge.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { extraireConstats, memeFichier, normaliserGravite, masquer, masquerTiers, identifiantsModeles, lireRubrique, verifierSceauRubrique, noterVariantes, bilanStrategies, relecturesOuvertes } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const CONFRONTER = join(ICI, "confronter.mjs"), VRJ = join(ICI, "verifier-regles-jugees.mjs");
let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const T = mkdtempSync(join(tmpdir(), "recette-confronter-"));
let n = 0;
const MODELE = /claude|codex|gemini|antigravity/i;

// Le faux lanceur : seul le geste verifier-extraits existe. Chaque appel se note (FAUX_JOURNAL) avec --json, --dossier et --correspondance ;
// le verdict suit FAUX_CTL, un objet { <nom du fichier json>: { introuvables, non_verifiables } } (défaut : tout vérifié).
const FAUX = join(T, "faux-lanceur.cjs");
writeFileSync(FAUX, `const fs = require("fs"), path = require("path");
const [geste, ...a] = process.argv.slice(2);
const opt = (x) => { const i = a.indexOf(x); return i >= 0 ? a[i + 1] : null; };
if (process.env.FAUX_JOURNAL) fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({ geste, json: opt("--json"), dossier: opt("--dossier"), correspondance: opt("--correspondance"), annexe_depot: opt("--annexe-depot"), annexe_commit: opt("--annexe-commit") }) + "\\n");
if (geste !== "verifier-extraits") { process.stdout.write(JSON.stringify({ verdict: "REFUS", message: "geste inconnu" })); process.exit(2); }
const ctl = (process.env.FAUX_CTL ? JSON.parse(process.env.FAUX_CTL) : {})[path.basename(opt("--json"))] || {};
const introuvables = ctl.introuvables || [], non_verifiables = ctl.non_verifiables || [];
const verdict = ctl.verdict || "PASS";
process.stdout.write(JSON.stringify({ verdict, controle_extraits: { total: 2 + introuvables.length + non_verifiables.length, verifies: 2, introuvables, non_verifiables } }));
process.exit(verdict === "PASS" ? 0 : 4);
`);
// Le faux rendu : un PNG par largeur demandée, nommé <page>-w<largeur>.png, dans le dossier --out. Il se joue par node (AGENT_TIERS_PYTHON).
const FAUX_RENDU = join(T, "faux-render.cjs");
writeFileSync(FAUX_RENDU, `const fs = require("fs"), path = require("path");
const a = process.argv.slice(2), opt = (x) => { const i = a.indexOf(x); return i >= 0 ? a[i + 1] : null; };
if (process.env.FAUX_RENDU_SKIP) process.exit(2);
const stem = path.basename(a[0]).replace(/\\.html?$/i, "");
fs.mkdirSync(opt("--out"), { recursive: true });
for (const w of opt("--widths").split(",")) fs.writeFileSync(path.join(opt("--out"), stem + "-w" + w + ".png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
process.stdout.write(JSON.stringify({ verdict: "PASS" }));
`);
const lancer = (script, args, env = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 120000,
    env: { ...process.env, TRIO_LANCEUR_JS: FAUX, AGENT_TIERS_PYTHON: process.execPath, AGENT_TIERS_RENDER_PAGE: FAUX_RENDU, ...env } });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, brut: r.stdout || "", err: r.stderr || "" };
};
const ecrire = (dossier, nom, contenu) => { const f = join(dossier, nom); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, typeof contenu === "string" ? contenu : JSON.stringify(contenu)); return f; };
const arbre = (d, pre = "") => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arbre(join(d, e.name), `${pre}${e.name}/`) : [`${pre}${e.name}`]));
const appels = (j) => (existsSync(j) ? readFileSync(j, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const E = join(T, "entree"); ecrire(E, "doc.md", "# Document\n\nligne dix du document\n");

check("V31 ROUGE→VERT : « medium », « moyen », « moyenne » et « modéré » ne sont plus rangés en majeur mais en non classé ; majeur, major, high, important restent majeurs", () => {
  for (const g of ["medium", "Medium", "moyen", "Moyenne", "modéré", "Modérée", "moderate"]) ok(normaliserGravite(g) === "non classé", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  for (const g of ["majeur", "major", "high", "important", "élevée"]) ok(normaliserGravite(g) === "majeur", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  ok(normaliserGravite("faible") === "mineur" && normaliserGravite("critique") === "grave" && normaliserGravite("") === "non classé", "grave, mineur ou vide changés");
});

check("A1 ROUGE→VERT : « critical (allows data loss) » et « blocker: follows a bad path » sortent graves, « low » n'est plus lu dans « allows » ni « follows », la gravité la plus haute citée l'emporte", () => {
  for (const g of ["critical (allows data loss)", "Critical (Allows data loss)", "blocker: follows a bad path", "grave", "critiques", "bloquant", "sévère"]) ok(normaliserGravite(g) === "grave", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  for (const g of ["major (follows the spec)", "high", "élevée", "importante"]) ok(normaliserGravite(g) === "majeur", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  for (const g of ["low", "minor", "faible", "Mineure", "cosmétique", "low-risk"]) ok(normaliserGravite(g) === "mineur", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  // La gravité la plus haute citée l'emporte, quel que soit l'ordre des mots.
  for (const g of ["low to critical", "critical or low", "mineur ou majeur", "faible, voire critique"]) ok(normaliserGravite(g) === ({ "mineur ou majeur": "majeur" }[g] || "grave"), `« ${g} » est rangé en ${normaliserGravite(g)}`);
  // Témoins : un mot qui contient « low » ou « high » sans le être ne classe rien.
  for (const g of ["allows", "follows", "lowercase", "highlight", "gravité", "moyen"]) ok(normaliserGravite(g) === "non classé", `« ${g} » est rangé en ${normaliserGravite(g)}`);
  // Chaîne complète : un constat « critical (allows data loss) » d'un relecteur arrive grave au regroupement, pas mineur.
  const c = extraireConstats({ findings: [{ title: "Perte de données possible", severity: "critical (allows data loss)", file: "a.md", line: 3 }] });
  ok(c.length === 1 && c[0].gravite === "grave", `constat extrait en ${c.length ? c[0].gravite : "aucun"}`);
});

// Des oracles fictifs : la passe de fichier lance 2 oracles qui émettent tous deux la règle bloquante ZZ9.
const F30 = join(T, "v30"), D30 = join(F30, "design"), P30 = join(F30, "page");
mkdirSync(D30, { recursive: true }); mkdirSync(P30, { recursive: true });
writeFileSync(join(D30, "run-oracles-design.mjs"), "function passeFichier(fichier, { muet = false } = {}) {\n  const out = [];\n  out.push(lancer('oracle-a.mjs', [fichier]));\n  out.push(lancer('oracle-b.mjs', [fichier]));\n  return out;\n}\n");
writeFileSync(join(D30, "oracle-a.mjs"), "add('bloquant', 'ZZ9', 'règle fictive de recette', file);\n");
writeFileSync(join(D30, "oracle-b.mjs"), "add('bloquant', 'ZZ9', 'même identifiant, autre oracle', file);\n");
writeFileSync(join(P30, "render_page.py"), 'FAMILLES = [\n    ("v3_align", "V3 alignement", "avertissement"),\n]\n');
writeFileSync(join(P30, "check_html.py"), 'import json\nprint(json.dumps({"regles": []}))\n');
const MOTIF30 = "règle fictive qu'aucune page de concevoir ne déclenche (recette de l'exclusion par couple)";
const verifier = (exclusions) => {
  const ex = ecrire(F30, `extrait-${++n}.md`, "1. **Rien.** Aucune règle citée.\n"), xf = ecrire(F30, `exclusions-${n}.json`, exclusions);
  return lancer(VRJ, ["--extrait", ex, "--exclusions", xf, "--oracles-design", D30, "--page-html", P30]);
};
check("V30 ROUGE→VERT : une exclusion de ZZ9 pour l'oracle a ne couvre pas ZZ9 émise aussi par l'oracle b ; les 2 couples la couvrent ; une exclusion sans oracle ne couvre rien", () => {
  const unSeul = verifier({ oracles: [], regles: [{ regle: "ZZ9", oracle: "oracle-a.mjs", motif: MOTIF30 }] });
  ok(unSeul.code === 1 && unSeul.j.verdict === "FAIL" && unSeul.j.manquantes.length === 1 && unSeul.j.manquantes[0].regle === "ZZ9" && unSeul.j.manquantes[0].oracle === "oracle-b.mjs",
    `exclusion de a seule : exit ${unSeul.code} ${JSON.stringify(unSeul.j.manquantes)}`);
  const autre = verifier({ oracles: [], regles: [{ regle: "ZZ9", oracle: "oracle-c.mjs", motif: MOTIF30 }] });
  ok(autre.code === 1 && autre.j.manquantes[0].oracle === "oracle-a.mjs, oracle-b.mjs", `exclusion d'un autre oracle : exit ${autre.code} ${JSON.stringify(autre.j.manquantes)}`);
  ok(autre.j.avertissements.some((x) => /périmée/.test(x) && /ZZ9/.test(x) && /oracle-c\.mjs/.test(x)), `l'exclusion périmée n'est pas signalée : ${JSON.stringify(autre.j.avertissements)}`);
  const deux = verifier({ oracles: [], regles: [{ regle: "ZZ9", oracle: "oracle-a.mjs", motif: MOTIF30 }, { regle: "ZZ9", oracle: "oracle-b.mjs", motif: MOTIF30 }] });
  ok(deux.code === 0 && deux.j.verdict === "PASS" && deux.j.exclues === 1, `les 2 couples : exit ${deux.code} ${JSON.stringify(deux.j.manquantes)}`);
  const sansOracle = verifier({ oracles: [], regles: [{ regle: "ZZ9", motif: MOTIF30 }] });
  ok(sansOracle.code === 1 && sansOracle.j.avertissements.some((x) => /sans oracle/.test(x)), `exclusion sans oracle : exit ${sansOracle.code} ${JSON.stringify(sansOracle.j.avertissements)}`);
});

check("V14 ROUGE→VERT : memeFichier ne rapproche par le nom seul que si l'un des 2 chemins n'a pas de dossier", () => {
  ok(!memeFichier("a/doc.md", "b/doc.md"), "deux dossiers différents, même nom : rapprochés");
  ok(!memeFichier("scripts/a/index.html", "scripts/b/index.html"), "deux sous-dossiers frères : rapprochés");
  ok(memeFichier("doc.md", "scripts/doc.md") && memeFichier("scripts/doc.md", "doc.md"), "un chemin sans dossier n'est pas rapproché par son nom");
  ok(memeFichier("scripts/doc.md", "src/scripts/doc.md") && memeFichier("A\\Doc.md", "a/doc.md"), "un chemin suffixe ou une casse différente n'est pas rapproché");
});
check("V14 ROUGE→VERT : localiser lit le couple fichier et ligne avant toute chaîne « fichier:ligne », et ne lit jamais le champ extrait pour se localiser", () => {
  const [a] = extraireConstats({ propositions: [{ titre: "Le couple explicite prime", fichier: "a.md", ligne: 12, preuve: "voir b.md:99" }] });
  ok(a.fichier === "a.md" && a.ligne === 12, `le couple explicite est battu par la chaîne : ${a.fichier}:${a.ligne}`);
  const [b] = extraireConstats({ propositions: [{ titre: "Un extrait qui ressemble à un lieu", extrait: "la version v2.1:3 est citée" }, { titre: "Extrait exact", citation: "note.md:7" }] });
  ok(b.fichier === null && b.ligne === null, `l'extrait sert de lieu : ${b.fichier}:${b.ligne}`);
  const c = extraireConstats({ propositions: [{ titre: "Extrait exact", citation: "note.md:7" }] })[0];
  ok(c.fichier === null, "une citation qui a la forme d'un lieu sert de lieu");
  const d = extraireConstats({ propositions: [{ titre: "Lieu en chaîne", lieu: "c.md:5-8" }, { titre: "Preuve imbriquée", preuve: { fichier: "d.md", ligne: 4, extrait: "x" } }, { titre: "Fichier sans ligne", fichier: "e.md" }] });
  ok(d[0].fichier === "c.md" && d[0].ligne === 5 && d[1].fichier === "d.md" && d[1].ligne === 4 && d[2].fichier === "e.md" && d[2].ligne === null, `lieux : ${JSON.stringify(d.map((x) => [x.fichier, x.ligne]))}`);
});
check("V14 ROUGE→VERT : extraireConstats ignore fichiers_lus, preuves_lecture, non_verifie, ce_qui_tient, constats_ecartes et sources", () => {
  const json = { propositions: [{ titre: "Le seul constat", gravite: "grave" }],
    fichiers_lus: [{ nom: "doc.md" }, { nom: "autre.md" }], preuves_lecture: [{ texte: "lu", fichier: "doc.md", ligne: 1, extrait: "ligne dix" }],
    non_verifie: [{ description: "pas jugé" }], ce_qui_tient: [{ texte: "tient" }], constats_ecartes: [{ titre: "écarté par le relecteur" }], sources: [{ nom: "S1" }] };
  const c = extraireConstats(json);
  ok(c.length === 1 && c[0].titre === "Le seul constat", `constats lus : ${JSON.stringify(c.map((x) => x.titre))}`);
});
check("T23 ROUGE→VERT : extraireConstats ignore aussi premisses_non_verifiables et fichiers_consultes, des listes de service dont un élément porte un titre, un texte ou un nom", () => {
  const json = { propositions: [{ titre: "Le seul constat", gravite: "grave" }],
    premisses_non_verifiables: [{ texte: "une prémisse que le relecteur n'a pas vérifiée" }, { description: "une autre prémisse", fichier: "doc.md", ligne: 3 }],
    fichiers_consultes: [{ nom: "doc.md" }, { titre: "Un fichier consulté qui porte un titre", fichier: "autre.md", ligne: 1 }] };
  const c = extraireConstats(json);
  ok(c.length === 1 && c[0].titre === "Le seul constat", `constats lus : ${JSON.stringify(c.map((x) => x.titre))}`);
  // Le contrôle : une liste de constats d'un autre nom reste lue (la liste de service n'est pas une porte ouverte sur toute clé inconnue).
  ok(extraireConstats({ defauts: [{ titre: "Un défaut" }], fichiers_consultes: [{ nom: "x.md" }] }).length === 1 && extraireConstats({ observations: [{ titre: "A" }, { titre: "B" }] }).length === 2, "une liste de constats ordinaire n'est plus lue");
});
const lotV14 = join(T, "v14"); mkdirSync(lotV14);
const CL14 = ecrire(lotV14, "claude.json", { propositions: [{ titre: "Défaut de Claude", gravite: "majeur", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document" }] });
const CX14 = ecrire(lotV14, "codex.json", { propositions: [{ titre: "Défaut de Codex", gravite: "majeur", fichier: "doc.md", ligne: 11, extrait: "citation introuvable du fichier" }] });
check("V14 ROUGE→VERT : --correspondance est acceptée (fichier absent refusé) et relayée à verifier-extraits ; une entrée tierce en JSON nu passe aussi par verifier-extraits", () => {
  const table = ecrire(lotV14, "table.txt", "alias-opaque.md => doc.md\n");
  const journal = join(lotV14, "journal.jsonl");
  const r = lancer(CONFRONTER, ["--claude", CL14, "--codex", CX14, "--dossier", E, "--correspondance", table, "--sortie", join(lotV14, "s1.json")],
    { FAUX_JOURNAL: journal, FAUX_CTL: JSON.stringify({ "codex.json": { verdict: "PARTIEL", introuvables: [{ chemin: "propositions[0]", fichier: "doc.md", ligne: 11 }] } }) });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || r.j.motif || ""}`);
  const vers = appels(journal).filter((x) => x.geste === "verifier-extraits");
  ok(vers.length === 2 && vers[0].json === CL14, `les appels : ${JSON.stringify(vers)}`);
  ok(vers.every((x) => x.correspondance === table), `--correspondance n'est pas relayée aux 2 appels : ${JSON.stringify(vers.map((x) => x.correspondance))}`);
  ok(vers[1].json === CX14, `l'entrée tierce nue ne passe pas par verifier-extraits : ${vers[1] && vers[1].json}`);
  const rev = JSON.parse(readFileSync(join(lotV14, "s1.json"), "utf8")).revelation;
  const lettre = Object.keys(rev).find((l) => rev[l] === "codex");
  // T11 : l'extrait introuvable du tiers n'entre plus dans le groupe de Claude : son constat est un groupe à part, marqué à confirmer.
  const duTiers = r.j.constats.find((c) => lettre in c.extraits);
  ok(duTiers && duTiers.extraits[lettre] === "introuvable", `l'extrait introuvable du tiers n'est pas marqué : ${JSON.stringify(r.j.constats)}`);
  const absent = lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--correspondance", join(lotV14, "absente.txt")]);
  ok(absent.code === 2 && absent.j.verdict === "REFUS", `table absente : exit ${absent.code}`);
});

check("T3 ROUGE→VERT : --annexe et --commit (T3, revue 20261217a) sont relayés à chaque appel de verifier-extraits, celui de Claude et celui d'une source tierce nue ; l'un sans l'autre ou un dépôt absent est refusé en code 2 ; le tableau dit le commit ; sans eux, aucun relais", () => {
  const dep = join(T, "depot-t3"); mkdirSync(dep);
  const journal = join(lotV14, "journal-t3.jsonl"), md = join(lotV14, "t3.md");
  const r = lancer(CONFRONTER, ["--claude", CL14, "--codex", CX14, "--dossier", E, "--annexe", dep, "--commit", "abc123def4567890", "--md", md, "--sortie", join(lotV14, "t3.json")], { FAUX_JOURNAL: journal });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || r.j.motif || ""}`);
  const vers = appels(journal).filter((x) => x.geste === "verifier-extraits");
  ok(vers.length === 2 && vers.every((x) => x.annexe_depot === dep && x.annexe_commit === "abc123def4567890"), `l'annexe n'est pas relayée aux 2 appels : ${JSON.stringify(vers)}`);
  ok(/annexe au commit abc123def456,/.test(readFileSync(md, "utf8")), "le tableau ne dit pas le commit de l'annexe");
  const seul = lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--annexe", dep]);
  ok(seul.code === 2 && /--annexe et --commit vont ensemble/.test(seul.j.message || ""), `--annexe sans --commit : exit ${seul.code} ${seul.j.message}`);
  const commitSeul = lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--commit", "abc123"]);
  ok(commitSeul.code === 2 && /vont ensemble/.test(commitSeul.j.message || ""), `--commit sans --annexe : exit ${commitSeul.code} ${commitSeul.j.message}`);
  const absent = lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--annexe", join(T, "absent-t3"), "--commit", "abc123"]);
  ok(absent.code === 2 && /--annexe : dossier absent/.test(absent.j.message || ""), `dépôt absent : exit ${absent.code} ${absent.j.message}`);
  const sans = join(lotV14, "journal-t3-sans.jsonl");
  lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--sortie", join(lotV14, "t3-sans.json")], { FAUX_JOURNAL: sans });
  ok(appels(sans).every((x) => x.annexe_depot === null && x.annexe_commit === null), `sans --annexe, le lanceur reçoit l'annexe : ${JSON.stringify(appels(sans))}`);
});

const lotV13 = join(T, "v13"); mkdirSync(lotV13);
const CL13 = ecrire(lotV13, "claude.json", { propositions: [{ titre: "Le lanceur accepte un JSON vide", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document" }] });
// T11 : une sortie du lanceur porte toujours le contrôle de ses extraits ; sans lui, ses extraits sont « non contrôlés » et ne font pas d'accord.
const sortieLanceur = (verdict, titre) => ({ verdict, geste: "relire", json: { propositions: [{ titre, gravite: "grave", fichier: "doc.md", ligne: 11, extrait: "ligne dix du document" }] },
  controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } });
const CX13 = ecrire(lotV13, "codex.json", sortieLanceur("PASS", "Le lanceur accepte un JSON vide (Codex)"));
const confronter13 = (ctl, g = { verdict: "PASS" }) => {
  const sortie = join(lotV13, `sortie-${++n}.json`);
  const ag = ecrire(lotV13, `agy-${n}.json`, sortieLanceur(g.verdict, "Garde du JSON vide contournée"));
  const r = lancer(CONFRONTER, ["--claude", CL13, "--codex", CX13, "--antigravity", ag, "--dossier", E, "--sortie", sortie, "--md", join(lotV13, `tableau-${n}.md`)], { FAUX_CTL: JSON.stringify(ctl) });
  return { ...r, sortie, rev: existsSync(sortie) ? JSON.parse(readFileSync(sortie, "utf8")).revelation : null, md: join(lotV13, `tableau-${n}.md`) };
};
check("V13 ROUGE→VERT : un seul extrait introuvable, ou non vérifiable, dans la réponse de Claude rend PARTIEL (code 4) même quand le lanceur rend PASS ; aucun extrait faux rend PASS", () => {
  const net = confronter13({});
  ok(net.code === 0 && net.j.verdict === "PASS", `aucun extrait faux : exit ${net.code} ${net.j.motif || ""}`);
  const intro = confronter13({ "claude.json": { verdict: "PASS", introuvables: [{ chemin: "propositions[0]", fichier: "doc.md", ligne: 10 }] } });
  ok(intro.code === 4 && intro.j.verdict === "PARTIEL" && /introuvable/.test(intro.j.motif || ""), `un introuvable, verdict PASS du lanceur : exit ${intro.code} ${intro.j.verdict}`);
  const nonv = confronter13({ "claude.json": { verdict: "PASS", non_verifiables: [{ chemin: "propositions[0]", motif: "extrait trop court" }] } });
  ok(nonv.code === 4 && nonv.j.verdict === "PARTIEL" && /non vérifiable/.test(nonv.j.motif || ""), `un non vérifiable, verdict PASS du lanceur : exit ${nonv.code} ${nonv.j.verdict}`);
  ok(/1 introuvable/.test(intro.j.motif) && /1 non vérifiable/.test(nonv.j.motif), `le motif ne compte pas les extraits : ${intro.j.motif} / ${nonv.j.motif}`);
});
check("V13 ROUGE→VERT : une source dont le verdict du lanceur est FAIL ou REFUS n'entre ni dans les groupes ni dans la matrice, et la sortie la nomme par son étiquette", () => {
  const net = confronter13({});
  ok(net.j.matrice.vu_par_3 === 1 && net.j.constats[0].vu_par === 3, `contrôle : ${JSON.stringify(net.j.matrice)}`);
  for (const verdict of ["FAIL", "REFUS"]) {
    const r = confronter13({}, { verdict });
    const lettre = Object.keys(r.rev).find((l) => r.rev[l] === "antigravity");
    ok(r.j.constats.length === 1 && r.j.constats[0].vu_par === 2 && !r.j.constats[0].sources.includes(lettre), `${verdict} : la source écartée est dans les groupes : ${JSON.stringify(r.j.constats)}`);
    ok(r.j.matrice.vu_par_3 === 0 && r.j.matrice.vu_par_2 === 1 && r.j.matrice.vu_par_1 === 0, `${verdict} : la matrice compte la source écartée : ${JSON.stringify(r.j.matrice)}`);
    ok(Array.isArray(r.j.sources_ecartees) && r.j.sources_ecartees.join() === lettre, `${verdict} : source écartée non nommée par son étiquette : ${JSON.stringify(r.j.sources_ecartees)}`);
    ok(new RegExp(`${lettre}.*${verdict}`).test(r.j.motif || "") && r.j.verdict === "PARTIEL" && r.code === 4, `${verdict} : le motif ne la nomme pas : ${r.code} ${r.j.motif}`);
    ok(/écartée/.test(readFileSync(r.md, "utf8")), `${verdict} : le tableau ne dit pas la source écartée`);
  }
});

const lotV9 = join(T, "v9"); mkdirSync(lotV9);
const CL9 = ecrire(lotV9, "claude.json", { relecteur: "claude", agent: "claude", modele: "claude-opus-5", propositions: [
  { titre: "Le lanceur accepte un JSON vide", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document", preuve: "Claude a rejoué la commande : exit 0", correction: "Refuser un JSON vide" },
  { titre: "Un défaut que seule une source voit", gravite: "majeur", fichier: "seul.md", ligne: 5, extrait: "ligne cinq de seul", preuve: "mesuré", correction: "À corriger" }] });
const CX9 = ecrire(lotV9, "codex.json", { verdict: "PASS", geste: "relire", agent: "codex", modele: "gpt-5", json: { relecteur: "codex", propositions: [
  { titre: "JSON vide accepté, constat de Codex", gravite: "grave", fichier: "scripts/doc.md", ligne: 12, extrait: "ligne dix du document", preuve: "codex a lu doc.md", correction: "Ajouter une garde" }] },
  controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } });
const CG9 = ecrire(lotV9, "agy.json", { relecteur: "gemini", defauts: [
  { titre: "Le lanceur accepte un JSON vide, garde contournée, vu par gemini", severite: "critique", fichier: "codex/doc.md", ligne: 11, extrait: "ligne dix du document", preuve: "antigravity a rejoué", proposition: "Garde stricte" }] });
const confronter9 = (plus = []) => {
  const sortie = join(lotV9, `sortie-${++n}.json`), md = join(lotV9, `tableau-${n}.md`), details = join(lotV9, `details-${n}.md`);
  const r = lancer(CONFRONTER, ["--claude", CL9, "--codex", CX9, "--antigravity", CG9, "--dossier", E, "--sortie", sortie, "--md", md, "--details", details, ...plus]);
  return { ...r, sortie, md, details };
};
check("V9 ROUGE→VERT : la sortie standard et le tableau ne portent aucun compte par étiquette ; le fichier --sortie les garde à côté de la révélation", () => {
  const r = confronter9();
  ok(r.code === 0, `exit ${r.code} ${r.j.message || r.j.motif || ""}`);
  ok(!("par_source" in r.j.matrice) && !/"seul"|par_source|comptes_par_etiquette/.test(r.brut), `la sortie standard porte un compte par étiquette : ${JSON.stringify(r.j.matrice)}`);
  ok(r.j.matrice.vu_par_3 === 1 && r.j.matrice.vu_par_1 === 1, `la matrice vu par 1, 2, 3 manque : ${JSON.stringify(r.j.matrice)}`);
  ok(!/par_source|comptes_par_etiquette|constats par|"seul"|\bseul : /.test(readFileSync(r.md, "utf8")), "le tableau porte un compte par étiquette");
  const f = JSON.parse(readFileSync(r.sortie, "utf8"));
  ok(!("par_source" in f.matrice) && f.revelation && f.comptes_par_etiquette, `le fichier --sortie ne porte pas les comptes : ${Object.keys(f)}`);
  const attendu = { claude: { constats: 2, seul: 1 }, codex: { constats: 1, seul: 0 }, antigravity: { constats: 1, seul: 0 } };
  for (const [lettre, source] of Object.entries(f.revelation)) ok(JSON.stringify(f.comptes_par_etiquette[lettre]) === JSON.stringify(attendu[source]), `compte de ${lettre} : ${JSON.stringify(f.comptes_par_etiquette[lettre])}`);
});
check("V9 ROUGE→VERT : le détail anonyme donne, pour chaque groupe et sous chaque étiquette, titre, lieu, extrait, preuve et proposition, sans clé ni valeur qui nomme un modèle", () => {
  const r = confronter9();
  ok(existsSync(r.details), "le fichier de détail n'existe pas");
  const d = readFileSync(r.details, "utf8");
  ok(!MODELE.test(d), `le détail nomme un modèle : ${(d.match(new RegExp(`.{0,30}${MODELE.source}.{0,30}`, "i")) || [""])[0]}`);
  ok(!/relecteur|\bagent\b|\bmodele\b|\bmodèle\b/i.test(d), "le détail porte une clé relecteur, agent ou modele");
  const groupe = d.split(/^## Constat /m).slice(1);
  ok(groupe.length === 2, `2 groupes attendus, ${groupe.length} lus`);
  const lettres = (g) => [...g.matchAll(/^### ([ABC])$/gm)].map((m) => m[1]).join("");
  ok(lettres(groupe[0]) === "ABC" && lettres(groupe[1]).length === 1, `étiquettes sous le groupe : ${lettres(groupe[0])} / ${lettres(groupe[1])}`);
  for (const g of groupe) for (const champ of ["Titre", "Lieu", "Extrait", "Preuve", "Proposition"]) ok(g.includes(`- ${champ} : `), `le champ ${champ} manque`);
  ok(/- Preuve : \S/.test(groupe[0]) && /- Proposition : Garde stricte|- Proposition : Ajouter une garde|- Proposition : Refuser un JSON vide/.test(groupe[0]), "la preuve ou la proposition d'une source n'est pas rendue");
  ok(/ligne dix du document/.test(groupe[0]) && /doc\.md:1[012]/.test(groupe[0]), "extrait ou lieu absent");
  ok(readFileSync(r.md, "utf8").includes(r.details) || /détail anonyme/i.test(readFileSync(r.md, "utf8")), "le tableau ne renvoie pas au détail");
  ok(r.j.details === r.details, `la sortie ne nomme pas le fichier de détail : ${r.j.details}`);
});

const lotV10 = join(T, "v10"); mkdirSync(lotV10);
const variante = (nom, source, plus = {}) => {
  const d = join(lotV10, `src-${nom}`);
  ecrire(d, "index.html", `<!doctype html><html><head><meta charset="utf-8"><title>Maquette ${source}</title><link rel="stylesheet" href="${source}.css"><!-- conçu par ${source} --></head><body><h1 class="${source}-titre">Tableau de bord</h1><img src="img/${source}-logo.png" alt=""></body></html>`);
  ecrire(d, `${source}.css`, `.${source}-titre { color: #123456; } /* ${source.toUpperCase()} */`);
  ecrire(d, `notes-${source}.md`, `Notes de ${source}\n`);
  ecrire(d, "img/placeholder.txt", "x");
  writeFileSync(join(d, "img", `${source}-logo.png`), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from(plus.octets || "logo")]));
  ecrire(d, ".env", "CLE_FICTIVE=valeur-de-recette\n"); ecrire(d, ".git/config", "[core]\n"); ecrire(d, "sous/.env.local", "CLE_FICTIVE=valeur-de-recette\n");
  return d;
};
// Trio25 (STR-2, TF-3315, C17) : --variantes exige --etat, le trio-etat.json d'une conception qui garde la rubrique scellée ; `lancerVariantes` en pose un valide (sceau SHA-256 du
// gabarit du skill, tel que trio.mjs l'écrit) quand le cas n'en donne pas. Usage de recette seulement : le calcul de l'empreinte refait celui de trio.mjs.
const RUBRIQUE = join(T, "rubrique.json"); writeFileSync(RUBRIQUE, readFileSync(join(dirname(ICI), "references", "rubrique-conception.json")));
const etatConception = (nom, rubrique = RUBRIQUE, contenu = readFileSync(RUBRIQUE)) => {
  const f = join(T, `etat-${nom}.json`);
  writeFileSync(f, JSON.stringify({ version: 2, demande: "d1", signature: { geste: "concevoir" }, rubrique: { chemin: rubrique, empreinte: createHash("sha256").update(contenu).digest("hex"), scelle_le: "2026-12-23T08:00:00.000Z" } }));
  return f;
};
const ETAT_V10 = etatConception("v10");
const lancerVariantes = (sortie, dossiers, env = {}, plus = []) => lancer(CONFRONTER, ["--variantes", ...Object.entries(dossiers).flatMap(([s, d]) => [`--${s}`, d]), "--sortie", sortie, ...(plus.includes("--etat") ? [] : ["--etat", ETAT_V10]), ...plus], env);
check("V10 ROUGE→VERT : --variantes tire A, B, C, copie sous <sortie>/A, B, C sans fichier ni texte qui nomme un modèle, ni .env ni .git, y joint les captures à 375 et 1280 px, et écrit la révélation à part", () => {
  const dossiers = { claude: variante("c", "claude"), codex: variante("x", "codex"), antigravity: variante("g", "gemini") };
  const sortie = join(lotV10, "sortie-1");
  const r = lancerVariantes(sortie, dossiers);
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || r.j.motif || r.err.slice(0, 200)}`);
  ok(readdirSync(sortie).sort().join("") === "ABC", `dossiers sous la sortie : ${readdirSync(sortie)}`);
  const tout = arbre(sortie);
  ok(!tout.some((f) => MODELE.test(f)), `un nom de fichier nomme un modèle : ${tout.filter((f) => MODELE.test(f))}`);
  ok(!tout.some((f) => /(^|\/)\.env|(^|\/)\.git\//.test(f)), `.env ou .git copiés : ${tout.filter((f) => /\.env|\.git/.test(f))}`);
  for (const f of tout.filter((x) => /\.(html|css|md|txt)$/.test(x))) ok(!MODELE.test(readFileSync(join(sortie, f), "utf8")), `${f} nomme un modèle dans son texte`);
  for (const L of "ABC") {
    const html = readFileSync(join(sortie, L, "index.html"), "utf8");
    const css = /href="([^"]+)"/.exec(html)[1], img = /src="([^"]+)"/.exec(html)[1];
    ok(existsSync(join(sortie, L, css)) && existsSync(join(sortie, L, img)), `${L} : les références de la page ne se résolvent plus (${css}, ${img})`);
    const caps = arbre(join(sortie, L, "captures"));
    ok(caps.some((c) => /-w375\.png$/.test(c)) && caps.some((c) => /-w1280\.png$/.test(c)), `${L} : captures à 375 et 1280 px absentes : ${caps}`);
    ok(!caps.some((c) => MODELE.test(c)), `${L} : une capture nomme un modèle`);
  }
  ok(r.j.captures && r.j.captures.joue === true, `les captures ne sont pas dites jouées : ${JSON.stringify(r.j.captures)}`);
  const rev = r.j.revelation.fichier;
  ok(existsSync(rev) && !rev.startsWith(sortie + "\\") && !rev.startsWith(sortie + "/"), `la révélation n'est pas dans un fichier à part : ${rev}`);
  const revel = JSON.parse(readFileSync(rev, "utf8")).revelation;
  ok(Object.keys(revel).sort().join("") === "ABC" && Object.values(revel).sort().join() === "antigravity,claude,codex", JSON.stringify(revel));
  for (const L of "ABC") ok(readFileSync(join(sortie, L, "index.html"), "utf8").includes("Maquette anon") && !MODELE.test(readFileSync(join(sortie, L, "index.html"), "utf8")), `${L} : le titre n'est pas anonymisé`);
  const visible = JSON.stringify({ ...r.j, revelation: undefined, dossier: undefined });
  ok(!MODELE.test(visible), `la sortie standard nomme un modèle : ${(visible.match(new RegExp(`.{0,40}${MODELE.source}.{0,20}`, "i")) || [""])[0]}`);
});
check("V10 : le tirage des lettres varie d'un lancement à l'autre", () => {
  const dossiers = { claude: variante("c2", "claude"), codex: variante("x2", "codex"), antigravity: variante("g2", "gemini") };
  const tirages = new Set();
  for (let i = 0; i < 10 && tirages.size < 2; i++) {
    const r = lancerVariantes(join(lotV10, `tirage-${i}`), dossiers);
    ok(r.code === 0, `exit ${r.code}`);
    tirages.add(JSON.stringify(JSON.parse(readFileSync(r.j.revelation.fichier, "utf8")).revelation));
  }
  ok(tirages.size >= 2, "10 tirages ont donné la même correspondance : les lettres ne sont pas tirées au hasard");
});
check("V10 ROUGE→VERT : sans render_page, ou si le rendu rend SKIP, la sortie le dit et les copies se font ; un octet de modèle dans un binaire se signale sans se retirer", () => {
  const dossiers = { claude: variante("c3", "claude", { octets: "Made with Gemini" }), codex: variante("x3", "codex") };
  const sans = lancerVariantes(join(lotV10, "sans-rendu"), dossiers, { AGENT_TIERS_RENDER_PAGE: join(T, "absent", "render_page.py") });
  ok(sans.code === 0 && sans.j.captures.joue === false && /render_page\.py/.test(sans.j.captures.motif) && !/absent[\\/]/.test(sans.j.captures.motif), `rendu absent : exit ${sans.code} ${JSON.stringify(sans.j.captures)}`);
  ok(readdirSync(join(lotV10, "sans-rendu")).sort().join("") === "AB", "les copies ne se font pas sans rendu");
  const skip = lancerVariantes(join(lotV10, "skip-rendu"), dossiers, { FAUX_RENDU_SKIP: "1" });
  ok(skip.code === 0 && skip.j.captures.joue === false && /2/.test(skip.j.captures.motif), `rendu SKIP : ${JSON.stringify(skip.j.captures)}`);
  ok(Array.isArray(sans.j.binaires_a_verifier) && sans.j.binaires_a_verifier.length === 1 && /\.png$/.test(sans.j.binaires_a_verifier[0]) && !MODELE.test(sans.j.binaires_a_verifier[0]), `binaire à vérifier : ${JSON.stringify(sans.j.binaires_a_verifier)}`);
});
check("V10 ROUGE : moins de 2 dossiers, dossier absent, sortie déjà peuplée, option du mode tableau : refus en code 2", () => {
  const d = { claude: variante("c4", "claude"), codex: variante("x4", "codex") };
  ok(lancerVariantes(join(lotV10, "r1"), { claude: d.claude }).code === 2, "un seul dossier accepté");
  ok(lancerVariantes(join(lotV10, "r2"), { claude: d.claude, codex: join(lotV10, "absent") }).code === 2, "dossier absent accepté");
  mkdirSync(join(lotV10, "r3")); writeFileSync(join(lotV10, "r3", "reste.txt"), "x");
  ok(lancerVariantes(join(lotV10, "r3"), d).code === 2, "sortie déjà peuplée acceptée");
  ok(lancer(CONFRONTER, ["--variantes", "--claude", d.claude, "--codex", d.codex]).code === 2, "--sortie absent accepté");
  ok(lancerVariantes(join(lotV10, "r4"), d, {}, ["--dossier", E]).code === 2, "--dossier accepté avec --variantes");
});
// Trio25 (STR-2, TF-3315, C17) : la rubrique scellée au lancement se contrôle avant de montrer une variante, sans rien écrire quand elle manque, a changé ou est invalide.
check("C17 ROUGE→VERT : --variantes refuse (code 2, rien écrit) sans --etat, avec un état sans rubrique, une rubrique absente, modifiée ou invalide ; avec le sceau tenu il rend la rubrique (critères, échelle) ; une demande d'image n'en porte pas", () => {
  const d = { claude: variante("c17c", "claude"), codex: variante("c17x", "codex"), antigravity: variante("c17g", "gemini") };
  const essai = (nom, plus) => { const sortie = join(lotV10, `c17-${nom}`), r = lancer(CONFRONTER, ["--variantes", ...Object.entries(d).flatMap(([s, x]) => [`--${s}`, x]), "--sortie", sortie, ...plus]); return { ...r, ecrit: existsSync(sortie) && readdirSync(sortie).length > 0 }; };
  const sans = essai("sans-etat", []);
  ok(sans.code === 2 && /--etat/.test(sans.j.message || "") && !sans.ecrit, `sans --etat : exit ${sans.code} ${sans.j.message}`);
  const vide = join(T, "etat-sans-rubrique.json"); writeFileSync(vide, JSON.stringify({ version: 2, demande: "d2", signature: { geste: "concevoir" } }));
  const sr = essai("sans-rubrique", ["--etat", vide]);
  ok(sr.code === 2 && /sans --rubrique/.test(sr.j.message || "") && !sr.ecrit, `état sans rubrique : exit ${sr.code} ${sr.j.message}`);
  const absente = join(T, "rubrique-disparue.json");
  const ab = essai("absente", ["--etat", etatConception("absente", absente)]);
  ok(ab.code === 2 && /absente/.test(ab.j.message || "") && !ab.ecrit, `rubrique absente : exit ${ab.code} ${ab.j.message}`);
  const bougee = join(T, "rubrique-bougee.json"); writeFileSync(bougee, readFileSync(RUBRIQUE));
  const etatBouge = etatConception("bougee", bougee); writeFileSync(bougee, readFileSync(RUBRIQUE, "utf8").replace('"poids": 3', '"poids": 1'));
  const mo = essai("modifiee", ["--etat", etatBouge]);
  ok(mo.code === 2 && /a changé depuis son scellement/.test(mo.j.message || "") && !mo.ecrit, `rubrique modifiée : exit ${mo.code} ${mo.j.message}`);
  const mauvaise = join(T, "rubrique-mauvaise.json"); writeFileSync(mauvaise, JSON.stringify({ echelle: { min: 1, max: 5 }, criteres: [{ id: "seul", libelle: "Un critère", poids: 1 }] }));
  const inv = essai("invalide", ["--etat", etatConception("invalide", mauvaise, readFileSync(mauvaise))]);
  ok(inv.code === 2 && /rubrique invalide/.test(inv.j.message || "") && !inv.ecrit, `rubrique invalide : exit ${inv.code} ${inv.j.message}`);
  const bon = essai("bon", ["--etat", ETAT_V10]);
  ok(bon.code === 0 && bon.ecrit && bon.j.rubrique && bon.j.rubrique.verifiee === true && bon.j.rubrique.criteres.map((c) => c.id).join() === "intention,hierarchie,lisibilite,completude" && bon.j.rubrique.echelle.max === 5, `sceau tenu : exit ${bon.code} ${JSON.stringify(bon.j.rubrique)}`);
  const image = join(T, "etat-image.json"); writeFileSync(image, JSON.stringify({ version: 2, demande: "d3", signature: { geste: "image" } }));
  const im = essai("image", ["--etat", image]);
  ok(im.code === 0 && !("rubrique" in im.j), `image : exit ${im.code} ${JSON.stringify(im.j.rubrique)} ${im.j.message || ""}`);
});
check("C17 ROUGE→VERT : lireRubrique refuse une rubrique sans échelle, à 1 critère, à critère doublé, à poids nul ou à libellé resté entre chevrons, accepte le gabarit ; noterVariantes refuse un critère hors rubrique, un critère manquant, une note hors échelle et une variante sans note, et pondère par les poids", () => {
  const ecrireRub = (nom, o) => { const f = join(T, `rub-${nom}.json`); writeFileSync(f, JSON.stringify(o)); return f; };
  const gab = JSON.parse(readFileSync(RUBRIQUE, "utf8")), base = (c) => ({ echelle: { min: 1, max: 5 }, criteres: c });
  const deux = [{ id: "a", libelle: "Premier critère", poids: 1 }, { id: "b", libelle: "Second critère", poids: 1 }];
  ok(lireRubrique(RUBRIQUE).rubrique.criteres.length === 4 && lireRubrique(ecrireRub("ok", base(deux))).rubrique, "le gabarit ou une rubrique à 2 critères est refusé");
  for (const [nom, o, motif] of [["sans-echelle", { criteres: deux }, /echelle/], ["un-critere", base(deux.slice(0, 1)), /2 à 12/], ["double", base([deux[0], deux[0]]), /deux fois/],
    ["poids-nul", base([deux[0], { ...deux[1], poids: 0 }]), /poids/], ["chevrons", base([deux[0], { ...deux[1], libelle: "<à écrire>" }]), /chevrons/]]) {
    const r = lireRubrique(ecrireRub(nom, o));
    ok(!r.rubrique && motif.test(r.message || ""), `${nom} accepté ou motif faux : ${JSON.stringify(r)}`);
  }
  ok(/absente ou illisible/.test(lireRubrique(join(T, "rien.json")).message || ""), "fichier absent accepté");
  const rub = lireRubrique(RUBRIQUE).rubrique, lettres = ["A", "B", "C"];
  const note = (i, h, l, c) => ({ intention: i, hierarchie: h, lisibilite: l, completude: c });
  // Poids 3, 3, 2, 2 (somme 10) : A = (15+3+2+2)/10 = 2,2 ; B = 2 partout = 2 ; C = (3+9+6+6)/10 = 2,4. La moyenne simple mettrait A et B à égalité (2) : seuls les poids départagent.
  const n = noterVariantes(rub, { A: note(5, 1, 1, 1), B: note(2, 2, 2, 2), C: note(1, 3, 3, 3) }, lettres);
  ok(!n.message && n.scores.A === 2.2 && n.scores.B === 2 && n.scores.C === 2.4 && n.classement.join("") === "CAB" && n.rangs.A === 2 && n.rangs.C === 1, `pondération : ${JSON.stringify(n)}`);
  ok(/hors de la rubrique scellée/.test(noterVariantes(rub, { A: { ...note(3, 3, 3, 3), esthetique: 5 }, B: note(3, 3, 3, 3), C: note(3, 3, 3, 3) }, lettres).message || ""), "un critère hors rubrique accepté");
  ok(/n'est pas notée sur « completude »/.test(noterVariantes(rub, { A: { intention: 3, hierarchie: 3, lisibilite: 3 }, B: note(3, 3, 3, 3), C: note(3, 3, 3, 3) }, lettres).message || ""), "un critère manquant accepté");
  ok(/hors de l'échelle/.test(noterVariantes(rub, { A: note(6, 3, 3, 3), B: note(3, 3, 3, 3), C: note(3, 3, 3, 3) }, lettres).message || ""), "une note hors échelle acceptée");
  ok(/n'a pas de note/.test(noterVariantes(rub, { A: note(3, 3, 3, 3), B: note(3, 3, 3, 3) }, lettres).message || "") && /inconnue/.test(noterVariantes(rub, { A: note(3, 3, 3, 3), B: note(3, 3, 3, 3), C: note(3, 3, 3, 3), D: note(3, 3, 3, 3) }, lettres).message || ""), "une variante sans note ou inconnue acceptée");
  ok(verifierSceauRubrique(null).message && /sans --rubrique/.test(verifierSceauRubrique(null).message), "un état sans rubrique accepté");
});

// ——— T4 (revue 20261217a) — rien de ce que Claude lit avant l'arbitrage ne nomme un modèle ———
{
  const lotT4 = join(T, "t4"); mkdirSync(lotT4);
  const CL4 = ecrire(lotT4, "claude.json", { propositions: [
    { titre: "Le lanceur laisse passer un JSON vide", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document" }] });
  const CX4 = ecrire(lotT4, "codex.json", { verdict: "PASS", geste: "relire", json: { propositions: [
    { titre: "Gemini a relevé que le JSON vide passe, vu aussi par Codex", gravite: "grave", fichier: "gemini-notes.md", ligne: 12, extrait: "ligne dix du document" }] },
    controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } });
  const CG4 = ecrire(lotT4, "agy.json", { defauts: [
    { titre: "Antigravity : le JSON vide passe (gpt-6.2-sol l'a confirmé), modèle gemini-4-neon-high", severite: "critique", fichier: "doc.md", ligne: 11, extrait: "ligne dix du document" }] });
  check("T4 ROUGE→VERT : un constat dont le titre ou le lieu cite Gemini, Codex, Antigravity ou un identifiant de references/modeles-tiers.json sort masqué dans le tableau, le détail et la sortie standard (titre et lieu), sans casser le reste du titre", () => {
    const sortie = join(lotT4, "s.json"), md = join(lotT4, "t.md"), details = join(lotT4, "d.md");
    const r = lancer(CONFRONTER, ["--claude", CL4, "--codex", CX4, "--antigravity", CG4, "--dossier", E, "--sortie", sortie, "--md", md, "--details", details]);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.motif || r.j.message || ""}`);
    const tableau = readFileSync(md, "utf8");
    const lectures = { "sortie standard": JSON.stringify({ c: r.j.constats, m: r.j.matrice, s: r.j.sources }), tableau, détail: readFileSync(details, "utf8") };
    // Le tableau dit lui-même « la réponse de Claude » (le contrôle des extraits) : seuls les tiers et leurs identifiants s'y cherchent.
    for (const [nom, texte] of Object.entries(lectures)) ok(!/codex|gemini|antigravity|\bgpt|neon/i.test(texte), `${nom} nomme un modèle : ${(texte.match(/.{0,40}(codex|gemini|antigravity|gpt|neon).{0,30}/i) || [""])[0]}`);
    ok(r.j.constats.some((c) => /\[masqué\]/.test(c.titre) && /JSON vide/.test(c.titre)), `le titre n'est pas masqué en gardant le reste : ${JSON.stringify(r.j.constats.map((c) => c.titre))}`);
    ok(r.j.constats.some((c) => c.lieu && /\[masqué\]/.test(c.lieu)) && /\[masqué\]-notes\.md/.test(tableau), "le lieu n'est pas masqué");
  });
  check("T4 ROUGE→VERT : masquer rend un identifiant de modèle du référentiel EN ENTIER (gemini-4-neon-high, gpt-6.2-sol), non le seul mot « gemini » suivi d'un reste lisible", () => {
    const ids = identifiantsModeles();
    ok(ids.includes("gemini-4-neon-high") && ids.includes("gpt-6.2-sol"), `identifiants lus : ${JSON.stringify(ids)}`);
    ok(masquer("modèle gemini-4-neon-high vu") === "modèle [masqué] vu", masquer("modèle gemini-4-neon-high vu"));
    ok(masquer("avec gpt-6.2-sol et Codex") === "avec [masqué] et [masqué]", masquer("avec gpt-6.2-sol et Codex"));
    ok(masquer("Rien à masquer ici.") === "Rien à masquer ici." && masquer(null) === "", "un texte neutre change, ou null ne rend pas une chaîne vide");
  });
}

// ——— T11 (revue 20261217a) — un accord ne se compte qu'entre extraits vérifiés et défauts concordants ———
// Le faux lanceur dit « introuvable » pour ce que FAUX_CTL désigne ; tout autre extrait est vérifié. Titres : le même pour 2 défauts concordants, sans mot commun sinon.
const lotT11 = join(T, "t11"); mkdirSync(lotT11);
const constatT11 = (titre, ligne, plus = {}) => ({ titre, gravite: "majeur", fichier: "doc.md", ligne, extrait: "ligne dix du document", ...plus });
const T11_TITRE = "Le lanceur accepte un JSON vide comme une relecture";
const confronterT11 = (nom, sources, ctl = {}) => {
  const d = join(lotT11, nom); mkdirSync(d);
  const args = ["--dossier", E, "--sortie", join(d, "s.json"), "--md", join(d, "t.md")];
  for (const [s, propositions] of Object.entries(sources)) args.push(`--${s}`, ecrire(d, `${s}.json`, { propositions }));
  const r = lancer(CONFRONTER, args, { FAUX_CTL: JSON.stringify(ctl) });
  return { ...r, md: existsSync(join(d, "t.md")) ? readFileSync(join(d, "t.md"), "utf8") : "", rev: existsSync(join(d, "s.json")) ? JSON.parse(readFileSync(join(d, "s.json"), "utf8")).revelation : null };
};
const INTROUVABLE_CODEX = { "codex.json": { verdict: "PARTIEL", introuvables: [{ chemin: "propositions[0]", fichier: "doc.md", ligne: 10 }] } };
check("T11 ROUGE→VERT : 2 constats au même lieu et au même titre, dont l'un à l'extrait introuvable, ne font pas « vu par 2 » : 2 groupes vus par 1, chacun marqué « à confirmer » avec le numéro de l'autre", () => {
  const r = confronterT11("introuvable", { claude: [constatT11(T11_TITRE, 10)], codex: [constatT11(T11_TITRE, 10)] }, INTROUVABLE_CODEX);
  ok(r.code === 0, `exit ${r.code} ${r.j.message || r.j.motif || ""}`);
  ok(r.j.matrice.vu_par_2 === 0 && r.j.matrice.vu_par_1 === 2 && r.j.constats.length === 2, `un extrait introuvable fait un accord : ${JSON.stringify(r.j.matrice)} ${JSON.stringify(r.j.constats)}`);
  const lettreCodex = Object.keys(r.rev).find((l) => r.rev[l] === "codex"), lettreClaude = Object.keys(r.rev).find((l) => r.rev[l] === "claude");
  const duCodex = r.j.constats.find((c) => c.sources.includes(lettreCodex)), duClaude = r.j.constats.find((c) => c.sources.includes(lettreClaude));
  ok(duCodex.extraits[lettreCodex] === "introuvable" && duCodex.vu_par === 1 && duClaude.vu_par === 1, `groupes : ${JSON.stringify(r.j.constats)}`);
  ok(JSON.stringify(duCodex.a_confirmer.map((x) => x.n)) === JSON.stringify([duClaude.n]) && JSON.stringify(duClaude.a_confirmer.map((x) => x.n)) === JSON.stringify([duCodex.n]), `renvois à confirmer : ${JSON.stringify(r.j.constats)}`);
  ok(/à confirmer/.test(r.md) && /rapprochement/i.test(r.md), "le tableau ne marque pas le rapprochement à confirmer");
});
check("T11 ROUGE→VERT : 3 lignes d'écart entre 2 défauts aux titres sans rapport, extraits vérifiés : un rapprochement proposé « à confirmer », jamais un accord compté ; le même titre au même lieu, extraits vérifiés, reste « vu par 2 »", () => {
  const lieuSeul = confronterT11("lieu-seul", { claude: [constatT11(T11_TITRE, 10)], codex: [constatT11("Chiffre faux dans le tableau des durées de la conclusion", 13)] });
  ok(lieuSeul.j.matrice.vu_par_2 === 0 && lieuSeul.j.matrice.vu_par_1 === 2, `le lieu seul fait un accord : ${JSON.stringify(lieuSeul.j.matrice)}`);
  ok(lieuSeul.j.constats.every((c) => c.a_confirmer && c.a_confirmer.length === 1), `rapprochement non marqué : ${JSON.stringify(lieuSeul.j.constats)}`);
  const accord = confronterT11("accord", { claude: [constatT11(T11_TITRE, 10)], codex: [constatT11(`${T11_TITRE} (variante)`, 12)] });
  ok(accord.j.matrice.vu_par_2 === 1 && accord.j.matrice.vu_par_1 === 0 && accord.j.constats.length === 1 && !("a_confirmer" in accord.j.constats[0]), `un accord sur extraits vérifiés et titres concordants n'est plus compté : ${JSON.stringify(accord.j)}`);
});
check("T11 ROUGE→VERT : un constat sans extrait ne fait pas d'accord, même au même lieu et au même titre ; à 3 sources, 2 extraits vérifiés concordants font « vu par 2 » et le troisième, introuvable, reste seul à confirmer", () => {
  const sansExtrait = confronterT11("sans-extrait", { claude: [constatT11(T11_TITRE, 10)], codex: [constatT11(T11_TITRE, 10, { extrait: undefined })] });
  ok(sansExtrait.j.matrice.vu_par_2 === 0 && sansExtrait.j.matrice.vu_par_1 === 2, `un constat sans extrait fait un accord : ${JSON.stringify(sansExtrait.j.matrice)}`);
  const d = join(lotT11, "trois"); mkdirSync(d);
  const r = lancer(CONFRONTER, ["--claude", ecrire(d, "claude.json", { propositions: [constatT11(T11_TITRE, 10)] }), "--codex", ecrire(d, "codex.json", { propositions: [constatT11(T11_TITRE, 11)] }),
    "--antigravity", ecrire(d, "antigravity.json", { propositions: [constatT11(T11_TITRE, 10)] }), "--dossier", E, "--sortie", join(d, "s.json")],
  { FAUX_CTL: JSON.stringify({ "antigravity.json": { verdict: "PARTIEL", introuvables: [{ chemin: "propositions[0]", fichier: "doc.md", ligne: 10 }] } }) });
  ok(r.j.matrice.vu_par_2 === 1 && r.j.matrice.vu_par_1 === 1 && r.j.matrice.vu_par_3 === 0, `3 sources : ${JSON.stringify(r.j.matrice)}`);
  const rev = JSON.parse(readFileSync(join(d, "s.json"), "utf8")).revelation, lettreAgy = Object.keys(rev).find((l) => rev[l] === "antigravity");
  const seul = r.j.constats.find((c) => c.sources.join() === lettreAgy);
  ok(seul && seul.vu_par === 1 && seul.a_confirmer && seul.a_confirmer.length === 1, `le troisième constat n'est pas marqué à confirmer : ${JSON.stringify(r.j.constats)}`);
});

// ——— R1 (reste du lot 1, T4) — un nom pris dans un chemin ou un identifiant composé n'est pas masqué ———
// Le fait : « delegue-a-codex-et-gemini/scripts/trio.mjs:200 », cité par un constat, sortait « delegue-a-[masqué]-et-[masqué]/scripts/trio.mjs:200 ».
{
  const CHEMIN = "delegue-a-codex-et-gemini/scripts/trio.mjs:200";
  check("R1 ROUGE→VERT : masquer et masquerTiers gardent un nom pris entre 2 caractères de chemin ou d'identifiant (lettre, chiffre, tiret, tiret bas, barre oblique, antislash, point), et masquent un nom isolé", () => {
    for (const s of [CHEMIN, "c:\\dev\\forge\\delegue-a-codex-et-gemini\\scripts\\trio.mjs", ".claude/skills/x/SKILL.md", "sorties/codex.json", "agent_codex_v2", "v2.gemini.json"]) {
      ok(masquer(s) === s && masquerTiers(s) === s, `un chemin ou un identifiant composé est défiguré : ${s} → ${masquer(s)}`);
    }
    ok(masquer("Codex a vu le défaut") === "[masqué] a vu le défaut" && masquer("vu par Codex.") === "vu par [masqué]." && masquer("(Gemini)") === "([masqué])", "un nom isolé n'est plus masqué");
    ok(masquer("gemini-notes.md") === "[masqué]-notes.md" && masquer("fichier notes-codex") === "fichier notes-[masqué]", "un nom collé d'un seul côté à un tiret n'est plus masqué");
    ok(masquer("Gemini (par Antigravity) et Claude") === "[masqué] et [masqué]" && masquerTiers("Claude, Codex et gpt-6.2-sol") === "Claude, [masqué] et [masqué]", "les noms d'agent, Claude et l'identifiant en entier ne sortent pas comme avant");
    ok(masquer(`voir ${CHEMIN} : Codex le dit`) === `voir ${CHEMIN} : [masqué] le dit`, "un chemin et un nom isolé dans la même phrase");
  });
  check("R1 ROUGE→VERT : le mode strict de --variantes masque toujours un nom composé (un fichier notes-codex.md trahit son auteur) ; de bout en bout, le lieu d'un constat sur un chemin composé sort intact dans la sortie, le tableau et le détail", () => {
    ok(masquer("notes-codex.md", "anon", { strict: true }) === "notes-anon.md" && masquer(".codex-titre", "anon", { strict: true }) === ".anon-titre", "le mode strict ne masque plus un nom composé");
    const d = join(T, "r1"); mkdirSync(d);
    const cl = ecrire(d, "claude.json", { propositions: [{ titre: "La commande de relance oublie un cas", gravite: "majeur", fichier: "delegue-a-codex-et-gemini/scripts/trio.mjs", ligne: 200, extrait: "ligne dix du document" }] });
    const md = join(d, "t.md"), det = join(d, "d.md");
    const r = lancer(CONFRONTER, ["--claude", cl, "--dossier", E, "--sortie", join(d, "s.json"), "--md", md, "--details", det]);
    ok(r.code === 0 && r.j.constats[0].lieu === CHEMIN,`lieu de la sortie standard : ${JSON.stringify(r.j.constats[0])}`);
    ok(readFileSync(md, "utf8").includes(CHEMIN) && readFileSync(det, "utf8").includes(CHEMIN), "le tableau ou le détail défigure le chemin");
  });
}

// ——— R2 (reste du lot 1, T3) — les motifs --exclure du lancement, relayés à la confrontation, écartent des extraits que les tiers ne pouvaient pas lire ———
// Le faux lanceur voit tout l'annexe (il ne connaît pas les motifs) : seul confronter.mjs sait qu'un extrait de Claude porte sur un fichier que les tiers n'ont pas reçu.
{
  const lotR2 = join(T, "r2"); mkdirSync(lotR2);
  const DEP = join(lotR2, "depot"); mkdirSync(DEP);
  const constatR2 = (titre, fichier, ligne = 3) => ({ titre, gravite: "majeur", fichier, ligne, extrait: "ligne dix du document" });
  const CL = ecrire(lotR2, "claude.json", { propositions: [
    constatR2("Le journal ancien garde un cas périmé", "projet/docs/archive/vieux.md"),
    constatR2("La consigne d'agent exclue ordonne une installation", "projet/AGENTS.md.donnee.txt"),
    constatR2("Le module annexe oublie un cas vide", "projet/src/module.mjs")] });
  const CX = ecrire(lotR2, "codex.json", { propositions: [constatR2("Le module annexe oublie un cas vide", "projet/src/module.mjs")] });
  const lancerR2 = (nom, plus) => {
    const sortie = join(lotR2, `${nom}.json`), md = join(lotR2, `${nom}.md`);
    const r = lancer(CONFRONTER, ["--claude", CL, "--codex", CX, "--dossier", E, "--annexe", DEP, "--commit", "abc123def4567890", "--sortie", sortie, "--md", md, ...plus]);
    return { ...r, rev: existsSync(sortie) ? JSON.parse(readFileSync(sortie, "utf8")).revelation : null, md: existsSync(md) ? readFileSync(md, "utf8") : "" };
  };
  const etatsDeClaude = (r) => { const l = Object.keys(r.rev).find((x) => r.rev[x] === "claude"); return Object.fromEntries(r.j.constats.filter((c) => l in c.extraits).map((c) => [c.titre.split(" ")[1], c.extraits[l]])); };
  check("R2 ROUGE→VERT : --exclure marque « hors de la vue des tiers » l'extrait de Claude sur un fichier exclu (y compris un fichier d'instructions renommé en .donnee.txt), ne le compte pas comme vérifié, et le tableau le dit ; un fichier non exclu reste vérifié et fait son accord", () => {
    const r = lancerR2("r2-exclu", ["--exclure", "docs/archive/**", "--exclure", "AGENTS.md"]);
    ok(r.code === 0, `exit ${r.code} ${r.j.message || r.j.motif || ""}`);
    const e = etatsDeClaude(r);
    ok(e.journal === "hors de la vue des tiers" && e.consigne === "hors de la vue des tiers" && e.module === "vérifié", `états des extraits de Claude : ${JSON.stringify(e)}`);
    // Le faux lanceur annonce 2 extraits vérifiés quelle que soit la réponse : les 2 extraits hors de la vue des tiers en sont retirés, jamais sous 0.
    const avant = lancerR2("r2-compte", []).j.controle_extraits_claude.verifies;
    ok(r.j.controle_extraits_claude.verifies === Math.max(0, avant - 2) && r.j.controle_extraits_claude.hors_vue_des_tiers === 2, `comptes : ${JSON.stringify(r.j.controle_extraits_claude)} (sans exclusion : ${avant} vérifié(s))`);
    ok(r.j.matrice.vu_par_2 === 1 && r.j.matrice.vu_par_1 === 2, `matrice : ${JSON.stringify(r.j.matrice)}`);
    ok(/hors de la vue des tiers/.test(r.md), "le tableau ne dit pas qu'un extrait est hors de la vue des tiers");
    const sans = lancerR2("r2-sans", []);
    ok(Object.values(etatsDeClaude(sans)).every((x) => x === "vérifié") && sans.j.controle_extraits_claude.verifies === 2 && !("hors_vue_des_tiers" in sans.j.controle_extraits_claude), `sans --exclure : ${JSON.stringify(etatsDeClaude(sans))} ${JSON.stringify(sans.j.controle_extraits_claude)}`);
  });
  check("R2 ROUGE : --exclure sans --annexe, ou un motif qui exclut tout, est refusé en code 2", () => {
    const sansAnnexe = lancer(CONFRONTER, ["--claude", CL, "--dossier", E, "--exclure", "docs/**"]);
    ok(sansAnnexe.code === 2 && /--exclure ne va qu'avec --annexe/.test(sansAnnexe.j.message || ""), `--exclure sans --annexe : exit ${sansAnnexe.code} ${sansAnnexe.j.message}`);
    const tout = lancerR2("r2-tout", ["--exclure", "**"]);
    ok(tout.code === 2 && /qui exclut tout/.test(tout.j.message || ""), `motif qui exclut tout : exit ${tout.code} ${tout.j.message}`);
  });
}

// ——— TF-3286 — les exclusions par dépôt que le lanceur applique de lui-même (reglages-annexe.json, `annexe.exclusions_depot` des sorties des tiers) ———
// Aucun --exclure n'est donné : la confrontation les lit dans les sorties --codex et --antigravity, sans que la commande en recopie la liste.
{
  const lot = join(T, "tf3286"); mkdirSync(lot);
  const DEP = join(lot, "depot"); mkdirSync(DEP);
  const constat = (titre, fichier) => ({ titre, gravite: "majeur", fichier, ligne: 3, extrait: "ligne dix du document" });
  const CL = ecrire(lot, "claude.json", { propositions: [constat("Le registre ancien garde un cas périmé", "projet/docs/archive/vieux.md"), constat("Le module annexe oublie un cas vide", "projet/src/module.mjs")] });
  const sortieTiers = (agent, motifs) => ({ verdict: "PASS", geste: "relire", agent, json: { propositions: [constat("Le module annexe oublie un cas vide", "projet/src/module.mjs")] },
    controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] },
    annexe: { depot: DEP, commit: "abc123def4567890", fichiers: 2, ko: 1, exclus: motifs.length, ...(motifs.length ? { exclusions_depot: { depot: "depot-fictif", motifs, date: "2026-12-17", sans_effet: [] } } : {}), renommes: [], index: "projet/INDEX-ANNEXE.txt" } });
  const confronter = (nom, entrees) => {
    const sortie = join(lot, `${nom}.json`), md = join(lot, `${nom}.md`);
    const f = Object.entries(entrees).flatMap(([a, c]) => [`--${a}`, ecrire(lot, `${nom}-${a}.json`, c)]);
    const r = lancer(CONFRONTER, ["--claude", CL, ...f, "--dossier", E, "--annexe", DEP, "--commit", "abc123def4567890", "--sortie", sortie, "--md", md]);
    const rev = existsSync(sortie) ? JSON.parse(readFileSync(sortie, "utf8")).revelation : null;
    const l = rev && Object.keys(rev).find((x) => rev[x] === "claude");
    return { ...r, md: existsSync(md) ? readFileSync(md, "utf8") : "", etats: l ? Object.fromEntries((r.j.constats || []).filter((c) => l in c.extraits).map((c) => [c.titre.split(" ")[1], c.extraits[l]])) : {} };
  };
  check("TF-3286 ROUGE→VERT : sans --exclure, un extrait de Claude sur un fichier que la liste du dépôt (annexe.exclusions_depot des sorties des tiers) exclut est « hors de la vue des tiers », ne compte pas comme vérifié, et le tableau le dit ; la liste n'est pas recopiée dans la sortie", () => {
    const r = confronter("depot-exclu", { codex: sortieTiers("codex", ["docs/archive/**"]) });
    ok(r.code === 0, `exit ${r.code} ${r.j.message || r.j.motif || ""}`);
    ok(r.etats.registre === "hors de la vue des tiers" && r.etats.module === "vérifié", `états des extraits de Claude : ${JSON.stringify(r.etats)}`);
    ok(r.j.controle_extraits_claude.hors_vue_des_tiers === 1 && r.j.controle_extraits_claude.verifies === 1, `comptes : ${JSON.stringify(r.j.controle_extraits_claude)}`);
    ok(r.j.exclusions_depot_lues && r.j.exclusions_depot_lues.depot === "depot-fictif" && r.j.exclusions_depot_lues.motifs === 1, `exclusions lues : ${JSON.stringify(r.j.exclusions_depot_lues)}`);
    ok(/hors de la vue des tiers/.test(r.md) && /1 motif\(s\) d'exclusion du dépôt/.test(r.md), "le tableau ne dit pas qu'un extrait est hors de la vue des tiers par la liste du dépôt");
  });
  check("TF-3286 VERT : sans liste du dépôt dans les sorties des tiers, ou quand un tiers retenu n'a pas appliqué le motif, ou avec un tiers en JSON nu, le fichier reste vérifié (un fichier qu'un tiers a reçu n'est pas hors de leur vue)", () => {
    const sans = confronter("depot-sans", { codex: sortieTiers("codex", []) });
    ok(sans.code === 0 && sans.etats.registre === "vérifié" && !("exclusions_depot_lues" in sans.j) && !("hors_vue_des_tiers" in sans.j.controle_extraits_claude), `sans liste : ${JSON.stringify(sans.etats)} ${JSON.stringify(sans.j.exclusions_depot_lues)}`);
    const partiel = confronter("depot-partiel", { codex: sortieTiers("codex", ["docs/archive/**"]), antigravity: sortieTiers("antigravity", []) });
    ok(partiel.code === 0 && partiel.etats.registre === "vérifié" && !("exclusions_depot_lues" in partiel.j), `un tiers a reçu le fichier : ${JSON.stringify(partiel.etats)}`);
    const nu = confronter("depot-nu", { codex: sortieTiers("codex", ["docs/archive/**"]), antigravity: { propositions: [constat("Le module annexe oublie un cas vide", "projet/src/module.mjs")] } });
    ok(nu.code === 0 && nu.etats.registre === "hors de la vue des tiers", `un tiers en JSON nu ne contraint pas : ${JSON.stringify(nu.etats)}`);
  });
}

// ——— T6 (revue 20261217a) : le journal d'arbitrage (confronter.mjs --clore) et son bilan (--bilan) ———
// Un arbitrage de 3 groupes : G1 grave vu par les 3 membres, G2 majeur vu par Claude seul, G3 mineur vu par Codex seul, posé sur l'annexe.
// Le journal est jetable (FORGE_UTILISATEUR_DIR dans T) : la recette n'écrit jamais dans celui du porteur.
const lotT6 = join(T, "t6"); mkdirSync(lotT6);
const CL6 = ecrire(lotT6, "claude.json", { relecteur: "claude", propositions: [
  { titre: "Le lanceur accepte un JSON vide", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document" },
  { titre: "Un défaut que Claude seul voit", gravite: "majeur", fichier: "seul.md", ligne: 5, extrait: "ligne cinq de seul" }] });
const CX6 = ecrire(lotT6, "codex.json", { verdict: "PASS", geste: "relire", json: { propositions: [
  { titre: "JSON vide accepté, constat de Codex", gravite: "grave", fichier: "doc.md", ligne: 12, extrait: "ligne dix du document" },
  { titre: "Le module de l'annexe ne filtre pas les valeurs vides", gravite: "mineur", fichier: "projet/src/module.mjs", ligne: 3, extrait: "export function total" }] },
  controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] } });
const AG6 = ecrire(lotT6, "agy.json", { verdict: "PASS", geste: "relire", json: { defauts: [
  { titre: "Garde du JSON vide contournée", severite: "critique", fichier: "doc.md", ligne: 11, extrait: "ligne dix du document" }] },
  controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } });
const CONF6 = join(lotT6, "confrontation.json");
const conf6 = lancer(CONFRONTER, ["--claude", CL6, "--codex", CX6, "--antigravity", AG6, "--dossier", E, "--sortie", CONF6]);
const ENV6 = { FORGE_UTILISATEUR_DIR: join(lotT6, "poste"), AGENT_TIERS_JOURNAL: "" };
const journal6 = () => { const f = join(ENV6.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
// TF-3314 (levier L3, C14 et C15) : depuis l'arbitre neuf, un groupe grave ou majeur retenu porte sa preuve, et une clôture où l'arbitre est dû porte son avis ou la
// dérogation dite. Les cas écrits avant ne jugent ni l'un ni l'autre : `prouve` donne une preuve à chaque groupe retenu qui n'en a pas, SANS_ARBITRE la dérogation, la
// règle de transition des demandes ouvertes avant le changement. Les règles neuves ont leurs cas propres, en fin de recette.
const PREUVE_RETENU = "relu à la source, à la ligne citée : le défaut y est";
// TF-3451 (STR-4) : depuis la règle du démenti, un groupe écarté porte son motif. Les cas écrits avant ne le jugent pas : `motive` donne « dementi » à chaque groupe écarté
// qui n'en porte pas, `prouve` l'applique avec la preuve, et les cas de l'arbitre neuf (cloreA) le reçoivent aussi. Les règles neuves ont leurs cas propres, en fin de recette.
const motive = (a) => (a && Array.isArray(a.groupes) ? { ...a, groupes: a.groupes.map((g) => (g && /^(écarté|ecarte)$/i.test(String(g.decision || "")) && g.rejoint === undefined && g.motif === undefined ? { ...g, motif: "dementi" } : g)) } : a);
const prouve = (a) => motive(a && Array.isArray(a.groupes) ? { ...a, groupes: a.groupes.map((g) => (g && /^retenu$/i.test(String(g.decision || "")) && g.rejoint === undefined && g.preuve === undefined ? { ...g, preuve: PREUVE_RETENU } : g)) } : a);
const SANS_ARBITRE = ["--sans-arbitre", "cas de recette écrit avant l'arbitre neuf : la dérogation de transition"];
const clore6 = (arbitrage, env = {}) => lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-${++n}.json`, prouve(arbitrage)), "--confrontation", CONF6, ...SANS_ARBITRE], { ...ENV6, ...env });
check("T6 ROUGE→VERT : confronter.mjs --clore écrit UNE ligne par demande dans le journal d'arbitrage — retenus, écartés, propres à chaque membre, gravité recomptée, constats de l'annexe — sans chemin, contenu ni nom de personne", () => {
  ok(conf6.code === 0 && conf6.j.constats.length === 3, `confrontation de départ : exit ${conf6.code} ${JSON.stringify(conf6.j.constats)}`);
  const num = (g) => conf6.j.constats.find((c) => c.gravite === g).n;
  // Lot 2a du challenge ISTO (changement 2) : le groupe écarté porte sa preuve, que la ligne ne recopie pas.
  const r = clore6({ demande: "d1a2b3c4d5e6", groupes: [
    { n: num("grave"), decision: "retenu", gravite: "grave" },
    { n: num("majeur"), decision: "écarté", gravite: "grave", preuve: "seul.md:5 relu : la ligne ne porte pas le défaut" },
    { n: num("mineur"), decision: "retenu", gravite: "majeur", annexe: true }] });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.mode === "clore", `clore : exit ${r.code} ${r.j.message || r.brut.slice(0, 200)}`);
  const l = journal6();
  ok(l.length === 1, `le journal compte ${l.length} ligne(s)`);
  const x = l[0], m = x.par_membre;
  ok(x.geste === "relire" && x.demande === "d1a2b3c4d5e6" && x.groupes === 3 && x.retenus === 2 && x.ecartes === 1 && x.graves_ecartes === 1, `ligne : ${JSON.stringify(x)}`);
  ok(JSON.stringify(x.retenus_par_gravite) === JSON.stringify({ grave: 1, majeur: 1, mineur: 0, non_classe: 0 }), `gravité recomptée : ${JSON.stringify(x.retenus_par_gravite)}`);
  ok(x.annexe.groupes === 1 && x.annexe.retenus === 1 && x.vu_par[1] === 2 && x.vu_par[3] === 1, `annexe ou vu par : ${JSON.stringify([x.annexe, x.vu_par])}`);
  const attendu = { claude: { vus: 2, retenus: 1, ecartes: 1, seuls: 1, seuls_retenus: 0, annexe: 0, annexe_retenus: 0 },
    codex: { vus: 2, retenus: 2, ecartes: 0, seuls: 1, seuls_retenus: 1, annexe: 1, annexe_retenus: 1 },
    antigravity: { vus: 1, retenus: 1, ecartes: 0, seuls: 0, seuls_retenus: 0, annexe: 0, annexe_retenus: 0 } };
  ok(Object.keys(m).sort().join() === "antigravity,claude,codex" && Object.keys(attendu).every((s) => JSON.stringify(m[s]) === JSON.stringify(attendu[s])), `par membre : ${JSON.stringify(m)}`);
  const brut = readFileSync(join(ENV6.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"), "utf8");
  ok(!/doc\.md|seul\.md|module\.mjs|JSON vide|recette-confronter|[A-Za-z]:[\\/]/.test(brut) && !/"[A-C]"/.test(brut), `la ligne porte un chemin, un titre ou une étiquette : ${brut.slice(0, 300)}`);
});
check("T6 ROUGE→VERT : --bilan agrège les lignes du journal par geste puis par membre (2 demandes de relire et 1 de concevoir : 2 gestes, comptes sommés)", () => {
  const tout = (decision, plus = {}) => ({ ...plus, groupes: conf6.j.constats.map((c) => ({ n: c.n, decision })) });
  ok(clore6(tout("retenu")).code === 0 && clore6(tout("retenu", { geste: "concevoir" })).code === 0, "les 2 clôtures suivantes échouent");
  const b = lancer(CONFRONTER, ["--bilan"], ENV6);
  ok(b.code === 0 && b.j.mode === "bilan" && b.j.lignes === 3 && b.j.ignorees === 0 && Object.keys(b.j.par_geste).sort().join() === "concevoir,relire", `bilan : exit ${b.code} ${b.brut.slice(0, 300)}`);
  const r = b.j.par_geste.relire;
  ok(r.demandes === 2 && r.groupes === 6 && r.retenus === 5 && r.ecartes === 1 && r.graves_ecartes === 1 && r.annexe.groupes === 1, `relire : ${JSON.stringify([r.demandes, r.groupes, r.retenus, r.ecartes, r.graves_ecartes, r.annexe])}`);
  ok(JSON.stringify(r.retenus_par_gravite) === JSON.stringify({ grave: 2, majeur: 2, mineur: 1, non_classe: 0 }), `gravités : ${JSON.stringify(r.retenus_par_gravite)}`);
  const c = r.par_membre.claude, x = r.par_membre.codex, a = r.par_membre.antigravity;
  ok(c.vus === 4 && c.retenus === 3 && c.ecartes === 1 && c.seuls === 2 && c.seuls_retenus === 1 && c.part_retenue === 0.75 && c.demandes === 2, `claude : ${JSON.stringify(c)}`);
  ok(x.vus === 4 && x.retenus === 4 && x.seuls === 2 && x.seuls_retenus === 2 && x.annexe === 1 && x.annexe_retenus === 1 && x.part_retenue === 1, `codex : ${JSON.stringify(x)}`);
  ok(a.vus === 2 && a.retenus === 2 && a.seuls === 0 && a.part_retenue === 1, `antigravity : ${JSON.stringify(a)}`);
  ok(b.j.par_geste.concevoir.demandes === 1 && b.j.par_geste.concevoir.groupes === 3, `concevoir : ${JSON.stringify(b.j.par_geste.concevoir)}`);
});
check("T6 ROUGE : un arbitrage qui laisse un groupe sans décision, nomme un groupe absent, le répète, décide autrement que retenu ou écarté, ou donne un geste inconnu : refus en code 2, rien d'écrit au journal", () => {
  const avant = journal6().length, ns = conf6.j.constats.map((c) => c.n);
  const cas = { "groupe sans décision": { groupes: ns.slice(1).map((k) => ({ n: k, decision: "retenu" })) },
    "groupe absent de la confrontation": { groupes: [...ns.map((k) => ({ n: k, decision: "retenu" })), { n: 99, decision: "retenu" }] },
    "groupe répété": { groupes: [...ns.map((k) => ({ n: k, decision: "retenu" })), { n: ns[0], decision: "écarté" }] },
    "décision inconnue": { groupes: ns.map((k) => ({ n: k, decision: "peut-être" })) },
    "geste inconnu": { geste: "deviner", groupes: ns.map((k) => ({ n: k, decision: "retenu" })) },
    "demande en chemin": { demande: "C:\\Users\\x\\travail", groupes: ns.map((k) => ({ n: k, decision: "retenu" })) } };
  // Le refus doit venir de la bonne cause : un message qui nomme le défaut, pas l'option inconnue d'un script qui ne connaît pas --clore.
  const cause = { "groupe sans décision": /ne couvre pas/, "groupe absent de la confrontation": /n'existe pas/, "groupe répété": /deux fois/, "décision inconnue": /decision/, "geste inconnu": /geste/, "demande en chemin": /demande/ };
  for (const [nom, a] of Object.entries(cas)) { const r = clore6(a); ok(r.code === 2 && r.j.verdict === "REFUS" && cause[nom].test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 200)}`); }
  ok(lancer(CONFRONTER, ["--clore", join(lotT6, "absent.json"), "--confrontation", CONF6], ENV6).code === 2, "arbitrage absent accepté");
  ok(lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-${++n}.json`, { groupes: [] })], ENV6).code === 2, "--confrontation absent accepté");
  ok(lancer(CONFRONTER, ["--bilan", "--clore", "x"], ENV6).code === 2, "--bilan avec --clore accepté");
  ok(journal6().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journal6().length}`);
});
// R5 (lot trio-l2g) : la commande de clôture que donne trio.mjs porte --demande <identifiant de trio-etat.json> : la ligne du journal d'arbitrage se relie ainsi,
// sans que Claude recopie l'identifiant dans son fichier d'arbitrage, au journal des gestes qui porte la même demande.
check("R5 ROUGE→VERT : --clore --demande <id> inscrit la demande dans la ligne du journal quand l'arbitrage n'en porte pas ; la même demande dans l'arbitrage passe ; une autre demande, ou un identifiant invalide, refuse en code 2 sans rien écrire ; sans --demande, l'arbitrage seul décide", () => {
  const tout = (plus = {}) => ({ ...plus, groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) });
  const avec = (arbitrage, demande) => lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-${++n}.json`, prouve(arbitrage)), "--confrontation", CONF6, ...(demande === undefined ? [] : ["--demande", demande]), ...SANS_ARBITRE], ENV6);
  const avant = journal6().length;
  const a = avec(tout(), "a1b2c3d4e5f6");
  ok(a.code === 0 && a.j.verdict === "PASS" && a.j.ligne.demande === "a1b2c3d4e5f6" && journal6().length === avant + 1 && journal6()[avant].demande === "a1b2c3d4e5f6", `--demande seul : exit ${a.code} ${a.brut.slice(0, 300)}`);
  const b = avec(tout({ demande: "a1b2c3d4e5f6" }), "a1b2c3d4e5f6");
  ok(b.code === 0 && b.j.ligne.demande === "a1b2c3d4e5f6", `même demande : exit ${b.code} ${b.brut.slice(0, 300)}`);
  const apres = journal6().length;
  const autre = avec(tout({ demande: "ffffffffffff" }), "a1b2c3d4e5f6");
  ok(autre.code === 2 && autre.j.verdict === "REFUS" && /demande/.test(autre.j.message || "") && /autre|diff/.test(autre.j.message || ""), `autre demande : exit ${autre.code} ${autre.brut.slice(0, 300)}`);
  const chemin = avec(tout(), "C:\\Users\\x\\travail");
  ok(chemin.code === 2 && chemin.j.verdict === "REFUS" && /demande/.test(chemin.j.message || ""), `demande invalide : exit ${chemin.code} ${chemin.brut.slice(0, 300)}`);
  const sans = avec(tout({ demande: "0123456789ab" }));
  ok(sans.code === 0 && sans.j.ligne.demande === "0123456789ab", `sans --demande : exit ${sans.code} ${sans.brut.slice(0, 200)}`);
  ok(journal6().length === apres + 1, `le journal compte ${journal6().length - apres} ligne(s) de plus que prévu après les 3 cas (1 attendue : le cas sans --demande)`);
  ok(lancer(CONFRONTER, ["--bilan", "--demande", "x"], ENV6).code === 2, "--bilan avec --demande accepté");
});
// Lot 1 du challenge ISTO (1.20.0) : la ligne d'arbitrage porte l'objet de la demande (STR-1, STR-3), et compte à part les groupes qu'un tiers a vus (STR-4) et ceux que les seuls
// tiers ont vus (STR-1). Sur l'arbitrage du premier cas T6 : G1 grave vu par les 3 et retenu, G2 de Claude seul écarté, G3 de Codex seul retenu.
// trio25 (C7, TF-3311 du pilot) met à jour ce cas : le champ livraison du fichier d'arbitrage est retiré, la livraison ne se déclare que par trio.mjs livrer. Un fichier ancien qui le
// porte, bien ou mal formé (refusé avant trio25), reste lisible : la clôture passe, la ligne ne le recopie pas, et la sortie le signale.
check("STR-1 et STR-4 ROUGE→VERT, mis à jour par C7 de trio25 : --clore --objet inscrit l'objet ; tiers compte les groupes vus par un tiers au moins, tiers_seuls ceux sans Claude ; un objet inconnu ou contraire refuse en code 2 sans rien écrire ; un champ livraison, bien ou mal formé, ne se recopie plus : la clôture passe et le signale", () => {
  const num = (g) => conf6.j.constats.find((c) => c.gravite === g).n;
  const arbitrage = (plus = {}) => ({ groupes: [{ n: num("grave"), decision: "retenu", gravite: "grave" }, { n: num("majeur"), decision: "écarté", gravite: "grave", preuve: "seul.md:5 relu : la ligne ne porte pas le défaut" }, { n: num("mineur"), decision: "retenu", gravite: "majeur", annexe: true }], ...plus });
  const clore = (a, plus = []) => lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-${++n}.json`, prouve(a)), "--confrontation", CONF6, ...plus, ...SANS_ARBITRE], ENV6);
  const avant = journal6().length;
  const r = clore(arbitrage({ livraison: { constats_appliques: 1, oracle: "oracle-synthese", verdict: "PASS" } }), ["--objet", "porteur"]);
  const l = r.j.ligne || {};
  ok(r.code === 0 && l.objet === "porteur" && !("livraison" in l) && journal6().length === avant + 1 && !("livraison" in journal6().pop()), `clore : exit ${r.code} ${r.brut.slice(0, 300)}`);
  ok(/livraison/.test(r.j.avertissement || "") && /trio\.mjs livrer/.test(r.j.avertissement || ""), `avertissement : ${r.j.avertissement}`);
  ok(JSON.stringify(l.tiers) === JSON.stringify({ groupes: 2, retenus: 2, ecartes: 0, graves: 1, graves_ecartes: 0 }) && JSON.stringify(l.tiers_seuls) === JSON.stringify({ groupes: 1, retenus: 1 }), `comptes des tiers : ${JSON.stringify([l.tiers, l.tiers_seuls])}`);
  const sans = clore(arbitrage());
  ok(sans.code === 0 && sans.j.ligne.objet === null && !("livraison" in sans.j.ligne) && !("avertissement" in sans.j), `sans objet ni livraison : ${JSON.stringify([sans.j.ligne && sans.j.ligne.objet, sans.j.ligne && sans.j.ligne.livraison, sans.j.avertissement])}`);
  const apres = journal6().length;
  const refus = { "objet inconnu": [arbitrage(), ["--objet", "autre"]], "objet contraire": [arbitrage({ objet: "banc" }), ["--objet", "porteur"]] };
  for (const [nom, [a, plus]] of Object.entries(refus)) { const x = clore(a, plus); ok(x.code === 2 && x.j.verdict === "REFUS" && /objet/.test(x.j.message || ""), `${nom} : exit ${x.code} ${x.brut.slice(0, 200)}`); }
  ok(journal6().length === apres, `le journal a grandi malgré les refus : ${apres} → ${journal6().length}`);
  const malFormees = { "constats_appliques négatif": { constats_appliques: -1, oracle: "x", verdict: "PASS" }, "oracle en chemin": { constats_appliques: 1, oracle: "C:\\oracles\\x.mjs", verdict: "PASS" },
    "verdict inconnu": { constats_appliques: 1, oracle: "x", verdict: "VERT" } };
  for (const [nom, livraison] of Object.entries(malFormees)) { const x = clore(arbitrage({ livraison })); ok(x.code === 0 && x.j.verdict === "PASS" && !("livraison" in x.j.ligne) && /livraison/.test(x.j.avertissement || ""), `${nom} : exit ${x.code} ${x.brut.slice(0, 200)}`); }
  ok(journal6().length === apres + 3 && !/oracles\\\\x|VERT/.test(readFileSync(join(ENV6.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"), "utf8")), `le journal recopie un champ livraison : ${journal6().length - apres} ligne(s) de plus`);
});
check("T6 : AGENT_TIERS_JOURNAL=0 coupe le journal d'arbitrage comme celui des gestes — la clôture passe, la ligne est rendue, rien n'est écrit ; sans journal, le bilan est vide et le dit", () => {
  const avant = journal6().length;
  const r = clore6({ groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) }, { AGENT_TIERS_JOURNAL: "0" });
  ok(r.code === 0 && r.j.journal === null && /AGENT_TIERS_JOURNAL=0/.test(r.j.motif || "") && r.j.ligne.groupes === 3, `journal coupé : exit ${r.code} ${r.brut.slice(0, 300)}`);
  ok(journal6().length === avant, "une ligne s'est écrite malgré AGENT_TIERS_JOURNAL=0");
  const vide = lancer(CONFRONTER, ["--bilan"], { FORGE_UTILISATEUR_DIR: join(lotT6, "poste-vide") });
  ok(vide.code === 0 && vide.j.lignes === 0 && /aucune ligne/.test(vide.j.motif || ""), `bilan vide : ${vide.brut.slice(0, 200)}`);
});

// ——— Lot 2a du challenge ISTO (boucles 2 et 3 du 18/12/2026) : chaque cas nomme la stratégie qu'il sert (references/CASCADE.json) ———
// Sur la confrontation des cas T6 : G1 grave vu par les 3 membres (Codex et Gemini le déclarent grave), G2 majeur de Claude seul, G3 mineur de Codex seul, sur l'annexe.
// Un journal à part (poste-2a) : les comptes des cas T6 ne bougent pas.
const ENV2A = { FORGE_UTILISATEUR_DIR: join(lotT6, "poste-2a"), AGENT_TIERS_JOURNAL: "" };
const journal2a = () => { const f = join(ENV2A.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
const clore2a = (arbitrage, env = {}) => lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-2a-${++n}.json`, prouve(arbitrage)), "--confrontation", CONF6, ...SANS_ARBITRE], { ...ENV2A, ...env });
const n2a = (g) => conf6.j.constats.find((c) => c.gravite === g).n;
check("Changement 1 (STR-4) ROUGE→VERT : rejoint <n> fond le même défaut vu sous 2 titres ; le groupe fondu hérite des sources et de l'annexe de l'autre, un membre n'y compte qu'une fois ; la sortie rend les groupes retenus après fusion avec leurs sources", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const r = clore2a({ demande: "f1a1b1c1d1e1", groupes: [{ n: G, decision: "retenu" }, { n: M, rejoint: G }, { n: m, rejoint: G, annexe: true }] });
  const l = r.j.ligne || {};
  ok(r.code === 0 && r.j.verdict === "PASS", `fusion : exit ${r.code} ${r.brut.slice(0, 300)}`);
  ok(l.groupes === 1 && l.fusionnes === 2 && l.retenus === 1 && l.ecartes === 0 && l.vu_par[3] === 1 && l.vu_par[1] === 0 && l.annexe.groupes === 1 && l.annexe.retenus === 1, `ligne : ${JSON.stringify(l)}`);
  // Codex est dans G1 et dans G3 : il ne compte qu'une fois dans le groupe fondu.
  ok(l.par_membre.codex.vus === 1 && l.par_membre.claude.vus === 1 && l.par_membre.antigravity.vus === 1 && l.par_membre.codex.annexe === 1 && l.par_membre.claude.seuls === 0, `par membre : ${JSON.stringify(l.par_membre)}`);
  const g = (r.j.groupes_retenus || [])[0] || {};
  ok(r.j.groupes_retenus.length === 1 && g.n === G && (g.sources || []).join() === "antigravity,claude,codex" && [...(g.fusionnes || [])].sort().join() === [M, m].sort().join() && g.annexe === true, `groupes retenus : ${JSON.stringify(r.j.groupes_retenus)}`);
  ok(!JSON.stringify(journal2a()).includes("\"sources\""), "le journal porte les sources d'un groupe : il ne garde que des comptes");
});
check("Changement 1 (STR-4) ROUGE : un rejoint vers un groupe absent, vers lui-même ou en chaîne, une décision contraire au groupe rejoint, une preuve posée sur le groupe qui rejoint : refus en code 2, rien d'écrit", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const avant = journal2a().length;
  const cas = {
    "groupe absent": [[{ n: G, decision: "retenu" }, { n: M, rejoint: 99 }, { n: m, decision: "retenu" }], /aucun groupe/],
    "lui-même": [[{ n: G, decision: "retenu" }, { n: M, rejoint: M }, { n: m, decision: "retenu" }], /lui-même/],
    "en chaîne": [[{ n: G, decision: "retenu" }, { n: M, rejoint: m }, { n: m, rejoint: G }], /chaîne/],
    "décision contraire": [[{ n: G, decision: "retenu" }, { n: M, rejoint: G, decision: "écarté" }, { n: m, decision: "retenu" }], /contredit/],
    "preuve sur le groupe qui rejoint": [[{ n: G, decision: "retenu" }, { n: M, rejoint: G, preuve: "une preuve assez longue pour passer" }, { n: m, decision: "retenu" }], /groupe rejoint/] };
  for (const [nom, [groupes, cause]] of Object.entries(cas)) { const r = clore2a({ demande: "f2a2b2c2d2e2", groupes }); ok(r.code === 2 && r.j.verdict === "REFUS" && cause.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  ok(journal2a().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journal2a().length}`);
});
check("Changement 2 (STR-4) ROUGE→VERT : un groupe écarté exige une preuve d'au moins 15 caractères sans emplacement entre chevrons ; refus en code 2 sans rien écrire ; avec la preuve, PASS, et la ligne ne la recopie pas", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const arb = (preuve) => ({ groupes: [{ n: G, decision: "retenu" }, { n: M, decision: "écarté", ...(preuve === undefined ? {} : { preuve }) }, { n: m, decision: "retenu" }] });
  const avant = journal2a().length;
  for (const [nom, p] of [["sans preuve", undefined], ["preuve de 14 caractères", "vu à la source"], ["emplacement seul", "<fichier:ligne relu, ou la mesure rejouée>"], ["emplacement dans la phrase", "seul.md:5 relu, voir <preuve à écrire>"]]) {
    const r = clore2a(arb(p));
    ok(r.code === 2 && r.j.verdict === "REFUS" && /preuve/.test(r.j.message || "") && /15/.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`);
  }
  ok(journal2a().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journal2a().length}`);
  const bon = clore2a(arb("seul.md:5 relu : la ligne ne porte pas ce défaut"));
  ok(bon.code === 0 && bon.j.ligne.ecartes === 1 && journal2a().length === avant + 1 && !readFileSync(join(ENV2A.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"), "utf8").includes("ne porte pas ce défaut"), `preuve écrite : exit ${bon.code} ${bon.brut.slice(0, 250)}`);
});
check("Changement 2 (STR-4) ROUGE→VERT : la confrontation garde la gravité de chaque source ; la ligne garde la gravité déclarée par les tiers à côté de la recomptée ; un grave d'un tiers écarté ou déclassé exige remonte ; le journal compte graves_tiers_ecartes, graves_tiers_declasses, graves_remontes", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const g1 = conf6.j.constats.find((c) => c.n === G) || {};
  ok(g1.gravites && Object.keys(g1.gravites).sort().join() === "A,B,C" && Object.values(g1.gravites).every((x) => x === "grave"), `gravités par étiquette : ${JSON.stringify(g1)}`);
  const PREUVE = "doc.md:10 relu : la garde du JSON vide existe déjà";
  const avant = journal2a().length;
  const ecarteSans = clore2a({ groupes: [{ n: G, decision: "écarté", preuve: PREUVE }, { n: M, decision: "retenu" }, { n: m, decision: "retenu" }] });
  ok(ecarteSans.code === 2 && /remonte/.test(ecarteSans.j.message || "") && /écarte/.test(ecarteSans.j.message || ""), `écarté sans remonte : exit ${ecarteSans.code} ${ecarteSans.brut.slice(0, 250)}`);
  const declasseSans = clore2a({ groupes: [{ n: G, decision: "retenu", gravite: "majeur" }, { n: M, decision: "retenu" }, { n: m, decision: "retenu" }] });
  ok(declasseSans.code === 2 && /remonte/.test(declasseSans.j.message || "") && /déclasse/.test(declasseSans.j.message || ""), `déclassé sans remonte : exit ${declasseSans.code} ${declasseSans.brut.slice(0, 250)}`);
  ok(journal2a().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journal2a().length}`);
  const e = clore2a({ groupes: [{ n: G, decision: "écarté", preuve: PREUVE, remonte: true }, { n: M, decision: "retenu" }, { n: m, decision: "retenu" }] }).j.ligne || {};
  ok(e.graves_tiers_ecartes === 1 && e.graves_tiers_declasses === 0 && e.graves_remontes === 1 && e.tiers_ecartes_prouves === 1, `écarté et remonté : ${JSON.stringify(e)}`);
  ok(JSON.stringify((e.gravites || []).find((x) => x.n === G)) === JSON.stringify({ n: G, declaree_tiers: "grave", recomptee: "grave", decision: "ecarte" }), `gravités : ${JSON.stringify(e.gravites)}`);
  const d = clore2a({ groupes: [{ n: G, decision: "retenu", gravite: "majeur", remonte: false }, { n: M, decision: "retenu" }, { n: m, decision: "retenu" }] }).j.ligne || {};
  ok(d.graves_tiers_ecartes === 0 && d.graves_tiers_declasses === 1 && d.graves_remontes === 0, `déclassé, non remonté : ${JSON.stringify(d)}`);
  ok(JSON.stringify((d.gravites || []).find((x) => x.n === G)) === JSON.stringify({ n: G, declaree_tiers: "grave", recomptee: "majeur", decision: "retenu" }), `gravités : ${JSON.stringify(d.gravites)}`);
  // Le groupe de Claude seul, déclassé : aucun tiers ne l'a déclaré, remonte n'est pas exigé.
  const c = clore2a({ groupes: [{ n: G, decision: "retenu" }, { n: M, decision: "retenu", gravite: "mineur" }, { n: m, decision: "retenu" }] });
  ok(c.code === 0 && c.j.ligne.gravites.find((x) => x.n === M).declaree_tiers === null && c.j.ligne.graves_tiers_declasses === 0, `Claude seul déclassé : exit ${c.code} ${c.brut.slice(0, 250)}`);
  ok(journal2a().length === avant + 3, `${journal2a().length - avant} ligne(s) écrite(s), 3 attendues`);
});
check("Changement 3 (STR-3) ROUGE→VERT : la même clôture rejouée (même demande, même confrontation) ne double pas la ligne et rend la ligne écrite (deja_close) ; un arbitrage relu qui en diffère ne la remplace pas et le dit ; une autre demande s'écrit", () => {
  const arb = (decision, demande = "f5a5b5c5d5e5") => ({ demande, groupes: conf6.j.constats.map((c) => ({ n: c.n, decision, ...(decision === "écarté" ? { preuve: "relu à la source, à la ligne citée", ...(c.gravite === "grave" ? { remonte: false } : {}) } : {}) })) });
  const avant = journal2a().length;
  const a = clore2a(arb("retenu")), b = clore2a(arb("retenu"));
  ok(a.code === 0 && b.code === 0 && journal2a().length === avant + 1, `rejouée : exit ${a.code} puis ${b.code}, ${journal2a().length - avant} ligne(s) écrite(s), 1 attendue`);
  ok(b.j.deja_close === true && b.j.ligne.ts === a.j.ligne.ts && /^[0-9a-f]{16}$/.test(a.j.ligne.empreinte_confrontation || "") && JSON.stringify(b.j.groupes_retenus) === JSON.stringify(a.j.groupes_retenus), `rejouée : ${b.brut.slice(0, 300)}`);
  const c = clore2a(arb("écarté"));
  ok(c.code === 0 && c.j.deja_close === true && c.j.ligne.retenus === 3 && /déjà écrite/.test(c.j.motif || "") && /diffère/.test(c.j.motif || "") && c.j.groupes_retenus === null && journal2a().length === avant + 1, `relue autrement : exit ${c.code} ${c.brut.slice(0, 300)}`);
  const d = clore2a(arb("retenu", "f6a6b6c6d6e6"));
  ok(d.code === 0 && !d.j.deja_close && journal2a().length === avant + 2, `autre demande : exit ${d.code}, ${journal2a().length - avant} ligne(s)`);
});
check("Changement 3 (STR-3) ROUGE→VERT : un journal d'arbitrage inaccessible rend FAIL (code 1), relançable, sans ligne ni groupes ; la même commande rejouée une fois le journal accessible écrit sa ligne", () => {
  const fichier = ecrire(lotT6, "pas-un-dossier-2a", "x");
  const f = ecrire(lotT6, `arbitrage-2a-${++n}.json`, prouve({ demande: "f7a7b7c7d7e7", groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) }));
  const ko = lancer(CONFRONTER, ["--clore", f, "--confrontation", CONF6, ...SANS_ARBITRE], { FORGE_UTILISATEUR_DIR: fichier, AGENT_TIERS_JOURNAL: "" });
  ok(ko.code === 1 && ko.j.verdict === "FAIL" && /inaccessible/.test(ko.j.message || "") && /rejoue/.test(ko.j.message || "") && !("ligne" in ko.j) && !("groupes_retenus" in ko.j), `journal inaccessible : exit ${ko.code} ${ko.brut.slice(0, 300)}`);
  const avant = journal2a().length;
  const bon = lancer(CONFRONTER, ["--clore", f, "--confrontation", CONF6, ...SANS_ARBITRE], ENV2A);
  ok(bon.code === 0 && bon.j.verdict === "PASS" && journal2a().length === avant + 1, `rejouée : exit ${bon.code} ${bon.brut.slice(0, 200)}`);
});
check("Changement 4 (STR-1) ROUGE→VERT : --bilan ne compte pas une ligne de livraison (type livraison, écrite par trio.mjs livrer) parmi les lignes ignorées : elle se compte à part, et la clôture s'agrège comme avant", () => {
  const dir = join(lotT6, "poste-2a-livraison"), env = { FORGE_UTILISATEUR_DIR: dir, AGENT_TIERS_JOURNAL: "" };
  const k = clore2a({ demande: "f8a8b8c8d8e8", groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) }, env);
  ok(k.code === 0, `clôture : exit ${k.code} ${k.brut.slice(0, 200)}`);
  const f = join(dir, "agents-tiers-arbitrage.jsonl");
  writeFileSync(f, readFileSync(f, "utf8") + JSON.stringify({ ts: new Date().toISOString(), type: "livraison", geste: "relire", version_skill: null, demande: "f8a8b8c8d8e8", objet: "recette", oracle: "oracle-synthese", verdict: "PASS", appliques: 2, appliques_tiers: 2, appliques_seuls_tiers: 1 }) + "\n");
  const b = lancer(CONFRONTER, ["--bilan"], env);
  ok(b.code === 0 && b.j.lignes === 1 && b.j.ignorees === 0 && b.j.livraisons === 1 && b.j.par_geste.relire && b.j.par_geste.relire.demandes === 1, `bilan : exit ${b.code} ${b.brut.slice(0, 300)}`);
});
check("Changement 6 (STR-1, STR-3) ROUGE→VERT : --clore --objet non_dit (l'objet d'une demande lancée sans --objet, que trio.mjs clore passe) inscrit non_dit dans la ligne ; un objet inconnu reste refusé", () => {
  const tout = prouve({ groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) });
  const a = lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-2a-${++n}.json`, tout), "--confrontation", CONF6, "--objet", "non_dit", ...SANS_ARBITRE], ENV2A);
  ok(a.code === 0 && a.j.ligne.objet === "non_dit", `--objet non_dit : exit ${a.code} ${a.brut.slice(0, 200)}`);
  const b = lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-2a-${++n}.json`, { ...tout, objet: "non_dit" }), "--confrontation", CONF6, ...SANS_ARBITRE], ENV2A);
  ok(b.code === 0 && b.j.ligne.objet === "non_dit", `objet non_dit dans l'arbitrage : exit ${b.code} ${b.brut.slice(0, 200)}`);
  ok(lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-2a-${++n}.json`, tout), "--confrontation", CONF6, "--objet", "autre"], ENV2A).code === 2, "un objet inconnu accepté");
});
// trio25 (levier L2 de l'étude 20261222c du pilot, TF-3311, STR-3) : les délais de la clôture s'écrivent au journal d'arbitrage.
check("C8 (STR-3) ROUGE→VERT : --clore --lance-le et --retour-le (heures de trio-etat.json que trio.mjs clore passe) écrivent delai_cloture_s et duree_arbitrage_s dans la ligne ; sans elles, null ; une heure mal formée refuse en code 2 sans rien écrire", () => {
  // Fusion trio25 (adaptation 3, lots b et e) : la clôture suit la règle de l'arbitre neuf, preuve de chaque groupe retenu et dérogation de transition dite.
  const tout = (demande) => prouve({ demande, groupes: conf6.j.constats.map((c) => ({ n: c.n, decision: "retenu" })) });
  const avant = journal2a().length;
  const a = lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-c8-${++n}.json`, tout("c8a8b8c8d8e8")), "--confrontation", CONF6,
    "--lance-le", new Date(Date.now() - 7200000).toISOString(), "--retour-le", new Date(Date.now() - 600000).toISOString(), ...SANS_ARBITRE], ENV2A);
  const l = a.j.ligne || {};
  ok(a.code === 0 && Math.abs(l.delai_cloture_s - 7200) <= 60 && Math.abs(l.duree_arbitrage_s - 600) <= 60 && journal2a().length === avant + 1 && journal2a().pop().delai_cloture_s === l.delai_cloture_s,
    `avec les heures : exit ${a.code} ${a.brut.slice(0, 300)}`);
  const sans = lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-c8-${++n}.json`, tout("c9a9b9c9d9e9")), "--confrontation", CONF6, ...SANS_ARBITRE], ENV2A);
  ok(sans.code === 0 && sans.j.ligne.delai_cloture_s === null && sans.j.ligne.duree_arbitrage_s === null, `sans les heures : ${sans.brut.slice(0, 200)}`);
  const n1 = journal2a().length;
  for (const [opt, x] of [["--lance-le", "hier"], ["--retour-le", "2026-13-45T99:00:00Z"]]) {
    const faux = lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-c8-${++n}.json`, tout("c7a7b7c7d7e7")), "--confrontation", CONF6, opt, x], ENV2A);
    ok(faux.code === 2 && faux.j.verdict === "REFUS" && (faux.j.message || "").includes(opt) && /ISO/.test(faux.j.message || ""), `${opt} ${x} : exit ${faux.code} ${faux.brut.slice(0, 200)}`);
  }
  ok(journal2a().length === n1, `le journal a grandi malgré les refus : ${n1} → ${journal2a().length}`);
});

// Trio25 (STR-2, TF-3315, C18) : l'indicateur conception_utilisable ne compte pas comme utilisable une conception dont les oracles de design n'ont pas été joués (NON_JOUE) ni une
// conception sans page à juger (SANS_OBJET) : seules celles au compte atteint et aux oracles en PASS comptent.
check("C18 VERT : conception_utilisable ne compte pas une page NON_JOUE (oracles absents, sautés ou coupés) comme utilisable", () => {
  const ligne = (demande, verdict, oracles) => ({ ts: "2026-12-23T09:00:00.000Z", geste: "concevoir", agent: "codex", demande, essai: 1, verdict, objet: "recette", livrables_attendus: 1, livrables_livres: 1, oracles_design: oracles });
  const b = bilanStrategies([ligne("d1", "PASS", "PASS"), ligne("d2", "PARTIEL", "NON_JOUE"), ligne("d3", "PARTIEL", "FAIL"), ligne("d4", "PASS", "SANS_OBJET")], []);
  const u = b.strategies["STR-2"].conception_utilisable;
  ok(u.numerateur === 1 && u.denominateur === 4, `conception_utilisable : ${JSON.stringify(u)}`);
});
// Lot trio-phases (suite STR-2) : une conception lancée par une chaîne de phases (`chaine` sur la ligne du journal des gestes, posée par trio.mjs phases) sort de
// conception_utilisable, numérateur et dénominateur, et se compte à part ; une conception de design hors phases, même sans page (SANS_OBJET), compte comme avant.
check("Phases STR-2 ROUGE→VERT : une chaîne de phases ne fait plus baisser conception_utilisable (ses conceptions sortent de la population, comptées dans ecartees_phases) ; une conception de design hors phases en SANS_OBJET compte toujours", () => {
  const ligne = (demande, agent, oracles, chaine = null) => ({ ts: "2026-12-28T09:00:00.000Z", geste: "concevoir", agent, demande, essai: 1, verdict: "PASS", objet: "recette", livrables_attendus: 1, livrables_livres: 1, oracles_design: oracles, ...(chaine ? { chaine } : {}) });
  const design = [ligne("d1", "codex", "PASS"), ligne("d2", "codex", "SANS_OBJET")];
  const phase = ["p1", "p2"].flatMap((d) => ["codex", "antigravity"].map((a) => ligne(d, a, "SANS_OBJET", "a1b2c3d4e5f6")));
  const seul = bilanStrategies(design, []).strategies["STR-2"].conception_utilisable;
  ok(seul.numerateur === 1 && seul.denominateur === 2 && seul.valeur === 0.5 && seul.ecartees_phases === 0, `design seul : ${JSON.stringify(seul)}`);
  // Rouge : les mêmes conceptions de phase sans leur marque, comme toute ligne écrite avant la marque, font baisser l'indicateur de 0,5 à 0,17.
  const sansMarque = bilanStrategies([...design, ...phase.map(({ chaine, ...l }) => l)], []).strategies["STR-2"].conception_utilisable;
  ok(sansMarque.numerateur === 1 && sansMarque.denominateur === 6 && sansMarque.valeur === 0.17, `sans la marque : ${JSON.stringify(sansMarque)}`);
  const avec = bilanStrategies([...design, ...phase], []), u = avec.strategies["STR-2"].conception_utilisable;
  ok(u.numerateur === 1 && u.denominateur === 2 && u.valeur === 0.5 && u.ecartees_phases === 4 && /chaîne de phases/.test(u.source), `avec la chaîne : ${JSON.stringify(u)}`);
  ok(avec.journaux.conceptions_non_jugees === 0, `les conceptions de phase écartées ne passent pas pour non jugées : ${avec.journaux.conceptions_non_jugees}`);
  const malFormee = bilanStrategies([...design, ligne("p3", "codex", "SANS_OBJET", "C:\\un-chemin")], []).strategies["STR-2"].conception_utilisable;
  ok(malFormee.denominateur === 3 && malFormee.ecartees_phases === 0, `une marque mal formée n'écarte rien : ${JSON.stringify(malFormee)}`);
});
// Lot trio-critique (STR-3) : une relecture lancée par le temps de critique d'une chaîne de phases (`temps: "critique"` et `chaine` sur la ligne) n'est pas une relecture à clore :
// elle sort de STR-3 et du refus des relectures du porteur ouvertes, et se compte dans journaux.critiques_de_phase. La relecture d'isto, qui porte la chaîne sans le temps, reste comptée.
check("Critiques STR-3 ROUGE→VERT : une critique du porteur au retour arbitrable, jamais close, ne compte ni dans STR-3 ni parmi les relectures ouvertes qui bloquent une demande neuve ; sans sa marque, elle bloquait ; la relecture d'isto compte toujours", () => {
  const ts = new Date().toISOString();
  const relecture = (demande, agent, extra = {}) => ({ ts, geste: "relire", agent, demande, essai: 1, verdict: "PASS", objet: "porteur", duree_s: 60, parcours: `trio.mjs ${demande}`, ...extra });
  const critiques = [relecture("c1c1c1c1c1c1", "codex", { chaine: "a1b2c3d4e5f6", temps: "critique" }), relecture("c2c2c2c2c2c2", "antigravity", { chaine: "a1b2c3d4e5f6", temps: "critique" })];
  const isto = [relecture("i1i1i1i1i1i1", "codex", { chaine: "a1b2c3d4e5f6" })];
  // Rouge : les mêmes critiques sans leur marque, comme avant le lot, sont 2 relectures du porteur ouvertes.
  const sansMarque = relecturesOuvertes(critiques.map(({ temps, ...l }) => l), []);
  ok(sansMarque.length === 2, `sans la marque, 2 relectures ouvertes : ${JSON.stringify(sansMarque)}`);
  ok(relecturesOuvertes(critiques, []).length === 0, "avec la marque, aucune relecture ouverte");
  const b = bilanStrategies([...critiques, ...isto], [], { objet: "porteur" }), s3 = b.strategies["STR-3"];
  ok(s3.arbitrables.denominateur === 1 && s3.cloture.denominateur === 1 && s3.ni_close_ni_abandonnee.ouvertes.map((x) => x.demande).join() === "i1i1i1i1i1i1" && b.journaux.critiques_de_phase === 2 && b.journaux.gestes === 1,
    `isto seule dans STR-3, critiques à part : ${JSON.stringify({ arbitrables: s3.arbitrables, ouvertes: s3.ni_close_ni_abandonnee.ouvertes, journaux: b.journaux })}`);
  const malFormee = relecturesOuvertes([relecture("c3c3c3c3c3c3", "codex", { chaine: "C:\\un-chemin", temps: "critique" })], []);
  ok(malFormee.length === 1, `une critique dont la chaîne est mal formée reste comptée : ${JSON.stringify(malFormee)}`);
});

// ——— TF-3314 (levier L3 de l'étude 20261222c du pilot, changements C12 à C16, STR-4) : l'arbitre neuf juge à l'aveugle les groupes graves et majeurs ———
// Les sources des cas T6, confrontées de nouveau avec --consigne-arbitre : G1 grave vu par les 3, G2 majeur de Claude seul, G3 mineur de Codex seul. Un arbitrage déjà
// écrit dans le dossier porte une décision envisagée : la consigne ne doit jamais la lire. Journal jetable à part (poste-arbitre) : les comptes des cas T6 ne bougent pas.
const lotA = join(T, "arbitre-neuf"); mkdirSync(lotA);
const CONF_A = join(lotA, "confrontation.json"), CONSIGNE_A = join(lotA, "consigne-arbitre.md");
ecrire(lotA, "arbitrage.json", { groupes: [{ n: 1, decision: "écarté", preuve: "DECISION-ENVISAGEE-PAR-L-AUTEUR" }] });
const confA = lancer(CONFRONTER, ["--claude", CL6, "--codex", CX6, "--antigravity", AG6, "--dossier", E, "--sortie", CONF_A, "--consigne-arbitre", CONSIGNE_A]);
const consA = existsSync(CONSIGNE_A) ? readFileSync(CONSIGNE_A, "utf8") : "";
const confAj = existsSync(CONF_A) ? JSON.parse(readFileSync(CONF_A, "utf8")) : { constats: [] };
const nA = (g) => (confAj.constats.find((c) => c.gravite === g) || {}).n;
const EMPREINTE_A = (/`([0-9a-f]{16})`/.exec(consA) || [])[1] || "absente";
const ENVA = { FORGE_UTILISATEUR_DIR: join(lotA, "poste-arbitre"), AGENT_TIERS_JOURNAL: "", FAUX_JOURNAL: join(lotA, "appels.jsonl") };
const journalA = () => { const f = join(ENVA.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
const PREUVE_G = "doc.md:3 relu : le JSON vide passe encore la garde", PREUVE_M = "seul.md:5 relu : la ligne ne porte pas ce défaut";
const MOTIF_DEROGATION = "demande ouverte avant l'arbitre neuf, close par la règle de transition";
const preuveA = (extrait = "ligne dix du document") => ({ fichier: "doc.md", ligne: 3, extrait });
const avisA = (groupes, plus = {}) => ({ confrontation: EMPREINTE_A, groupes, ...plus });
// L'avis tel que la session l'enregistre : le message de l'arbitre, son en-tête de provenance, puis un seul bloc json.
const ecrireAvis = (avis) => ecrire(lotA, `avis-${++n}.md`, typeof avis === "string" ? avis : `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify(avis, null, 1)}\n\`\`\`\n`);
const avecAvis = (avis) => ["--avis", ecrireAvis(avis), "--dossier", E];
const cloreA = (arbitrage, plus = [], env = {}) => lancer(CONFRONTER, ["--clore", ecrire(lotA, `arbitrage-${++n}.json`, motive(arbitrage)), "--confrontation", CONF_A, ...plus], { ...ENVA, ...env });
const AVIS_BON = () => avisA([{ n: nA("grave"), jugement: "fondé", preuve: preuveA(), raison: "la garde laisse passer le JSON vide" }, { n: nA("majeur"), jugement: "infondé", preuve: preuveA(), raison: "la source ne porte pas ce défaut" }]);
const ARB_A = () => ({ groupes: [{ n: nA("grave"), decision: "retenu", preuve: PREUVE_G }, { n: nA("majeur"), decision: "écarté", preuve: PREUVE_M }, { n: nA("mineur"), decision: "retenu" }] });
check("TF-3314 C12 ROUGE→VERT : --consigne-arbitre écrit la consigne de l'arbitre neuf : les groupes graves et majeurs sous leurs lettres, leurs extraits, les sources à relire, le format exact de l'avis et l'empreinte de la confrontation ; ni le groupe mineur, ni un nom de modèle, ni la correspondance des lettres, ni l'arbitrage déjà écrit", () => {
  ok(confA.code === 0 && consA, `confrontation : exit ${confA.code} ${confA.brut.slice(0, 200)}`);
  const [G, M, m] = [nA("grave"), nA("majeur"), nA("mineur")];
  ok(new RegExp(`## Constat n° ${G} \\(grave\\)`).test(consA) && new RegExp(`## Constat n° ${M} \\(majeur\\)`).test(consA) && !new RegExp(`Constat n° ${m}\\b`).test(consA), `groupes de la consigne : ${(consA.match(/## Constat n° \d+ \(\S+\)/g) || []).join(", ")}`);
  ok(consA.includes("ligne dix du document") && consA.includes("ligne cinq de seul") && !consA.includes("export function total"), "les extraits des groupes soumis manquent, ou celui du mineur y est");
  ok(consA.includes(join(E, "doc.md")) && /seul\.md/.test(consA), "les sources à relire ne sont pas nommées");
  ok(["fondé", "fondé, remède non établi", "infondé", "indécidable sur pièces"].every((x) => consA.includes(`"${x}"`)) && /```json/.test(consA) && /"preuve"/.test(consA) && /"extrait"/.test(consA), "le format de l'avis n'est pas donné");
  ok(/^#### [ABC]$/m.test(consA) && !MODELE.test(consA) && !/revelation|"[ABC]"\s*:/.test(consA) && !consA.includes("DECISION-ENVISAGEE"), "la consigne trahit une source, la correspondance ou l'arbitrage déjà écrit");
  ok(EMPREINTE_A !== "absente" && confA.j.arbitre && confA.j.arbitre.du === true && JSON.stringify(confA.j.arbitre.groupes) === JSON.stringify([G, M]) && confA.j.arbitre.consigne === CONSIGNE_A, `sortie : ${JSON.stringify(confA.j.arbitre)}`);
  // Sans groupe grave ni majeur, la consigne dit que l'arbitre n'est pas dû.
  const CLm = ecrire(lotA, "claude-mineurs.json", { propositions: [{ titre: "Le titre du document est trop court", gravite: "mineur", fichier: "doc.md", ligne: 1, extrait: "# Document" }] });
  const CONSIGNE_m = join(lotA, "consigne-mineurs.md");
  const sansDu = lancer(CONFRONTER, ["--claude", CLm, "--dossier", E, "--sortie", join(lotA, "confrontation-mineurs.json"), "--consigne-arbitre", CONSIGNE_m]);
  ok(!/demande d'origine/.test(consA), "une relecture ordinaire, sans --demande-arbitre, ne parle pas de demande d'origine");
  ok(sansDu.code === 0 && sansDu.j.arbitre && sansDu.j.arbitre.du === false && existsSync(CONSIGNE_m) && /aucun constat grave ni majeur/i.test(readFileSync(CONSIGNE_m, "utf8")), `sans grave ni majeur: exit ${sansDu.code} ${JSON.stringify(sansDu.j.arbitre)}`);
});
// Lot trio-phases (suite 2) : à la phase isto, l'arbitre neuf relit aussi la demande d'origine, et la capture et le fil quand la session les donne, même quand aucun constat ne
// les cite. Le fait : le 28/12/2026, sans DEMANDE.md parmi ses sources, il a rendu « indécidable sur pièces » 2 constats majeurs sur 5.
check("Phases suite 2 ROUGE→VERT : --demande-arbitre et --source-arbitre joignent leurs fichiers aux sources de la consigne de l'arbitre, avec leur chemin, et la consigne dit que le livrable se juge contre la demande d'origine ; hors de --consigne-arbitre, absents du --dossier ou par « .. », ils sont refusés", () => {
  const joints = [ecrire(E, "DEMANDE.md", "Écris une note de décision pour le comité.\n"), ecrire(E, "CAPTURE-ISTO.md", "Usage : le comité décide en 5 minutes.\n")];
  try {
    const consigne = join(lotA, "consigne-jointes.md"), base = ["--claude", CL6, "--codex", CX6, "--antigravity", AG6, "--dossier", E, "--sortie", join(lotA, "confrontation-jointes.json")];
    const r = lancer(CONFRONTER, [...base, "--consigne-arbitre", consigne, "--demande-arbitre", "DEMANDE.md", "--source-arbitre", "CAPTURE-ISTO.md"]);
    const c = existsSync(consigne) ? readFileSync(consigne, "utf8") : "", sources = c.split("## Les sources à relire")[1] || "";
    ok(r.code === 0 && sources.includes(`\`DEMANDE.md\` : ${join(E, "DEMANDE.md")}`) && sources.includes(`\`CAPTURE-ISTO.md\` : ${join(E, "CAPTURE-ISTO.md")}`) && sources.includes(join(E, "doc.md")), `sources : exit ${r.code} ${sources.slice(0, 400)}`);
    ok(/Le livrable se juge contre la demande d'origine, `DEMANDE\.md`/.test(sources), "la consigne ne dit pas que le livrable se juge contre la demande d'origine");
    ok(lancer(CONFRONTER, [...base, "--demande-arbitre", "DEMANDE.md"]).code === 2, "--demande-arbitre accepté sans --consigne-arbitre");
    ok(lancer(CONFRONTER, [...base, "--consigne-arbitre", consigne, "--source-arbitre", "FIL-ISTO.md"]).code === 2, "une source absente du --dossier acceptée");
    ok(lancer(CONFRONTER, [...base, "--consigne-arbitre", consigne, "--demande-arbitre", "../DEMANDE.md"]).code === 2, "un chemin par « .. » accepté");
  } finally { for (const f of joints) rmSync(f, { force: true }); }
});
check("TF-3314 C13 ROUGE→VERT : la clôture lit l'avis (message tel quel ou JSON nu), vérifie sa forme, que chaque groupe soumis y a son jugement, et chaque citation de preuve à la source par le contrôle des extraits du lanceur ; un avis malformé, d'une autre confrontation ou aux preuves introuvables est refusé avec son motif, rien d'écrit", () => {
  const [G, M, m] = [nA("grave"), nA("majeur"), nA("mineur")];
  const avant = journalA().length;
  const P = preuveA();
  const cas = {
    "sans JSON": ["Je juge les 2 constats fondés.", /JSON|json/],
    "deux blocs json": ["```json\n{}\n```\n\n```json\n{}\n```\n", /bloc/],
    "autre confrontation": [avisA([{ n: G, jugement: "fondé", preuve: P }, { n: M, jugement: "fondé", preuve: P }], { confrontation: "0123456789abcdef" }), /autre confrontation/],
    "jugement hors du jeu fermé": [avisA([{ n: G, jugement: "probable", preuve: P }, { n: M, jugement: "fondé", preuve: P }]), /jugement/],
    "groupe soumis sans jugement": [avisA([{ n: G, jugement: "fondé", preuve: P }]), new RegExp(`n° ${M}`)],
    "groupe non soumis": [avisA([{ n: G, jugement: "fondé", preuve: P }, { n: M, jugement: "fondé", preuve: P }, { n: m, jugement: "fondé", preuve: P }]), /soumis/],
    "groupe jugé deux fois": [avisA([{ n: G, jugement: "fondé", preuve: P }, { n: G, jugement: "infondé", preuve: P }, { n: M, jugement: "fondé", preuve: P }]), /deux fois/],
    "preuve sans citation": [avisA([{ n: G, jugement: "fondé", preuve: { fichier: "doc.md", ligne: 3 } }, { n: M, jugement: "fondé", preuve: P }]), /preuve/] };
  for (const [nom, [avis, cause]] of Object.entries(cas)) { const r = cloreA(ARB_A(), avecAvis(avis)); ok(r.code === 2 && r.j.verdict === "REFUS" && /avis/.test(r.j.message || "") && cause.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  // Le contrôle des extraits du lanceur (le faux de cette recette, réglé par FAUX_CTL) dit la preuve du 2e groupe introuvable, puis celle du 1er non vérifiable.
  const introuvable = cloreA(ARB_A(), avecAvis(AVIS_BON()), { FAUX_CTL: JSON.stringify({ "avis-preuves.json": { introuvables: [{ chemin: "[1]", fichier: "doc.md", ligne: 3 }] } }) });
  ok(introuvable.code === 2 && /introuvable/.test(introuvable.j.message || "") && new RegExp(`n° ${M}`).test(introuvable.j.message || ""), `preuve introuvable : exit ${introuvable.code} ${introuvable.brut.slice(0, 250)}`);
  const nonVerifiable = cloreA(ARB_A(), avecAvis(AVIS_BON()), { FAUX_CTL: JSON.stringify({ "avis-preuves.json": { non_verifiables: [{ chemin: "[0]", motif: "extrait trop court pour se comparer" }] } }) });
  ok(nonVerifiable.code === 2 && /non vérifiable/.test(nonVerifiable.j.message || "") && new RegExp(`n° ${G}`).test(nonVerifiable.j.message || ""), `preuve non vérifiable : exit ${nonVerifiable.code} ${nonVerifiable.brut.slice(0, 250)}`);
  const sansDossier = cloreA(ARB_A(), ["--avis", ecrireAvis(AVIS_BON())]);
  ok(sansDossier.code === 2 && /--dossier/.test(sansDossier.j.message || ""), `--avis sans --dossier : exit ${sansDossier.code} ${sansDossier.brut.slice(0, 200)}`);
  ok(journalA().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalA().length}`);
  // L'avis bien formé, aux preuves retrouvées : la clôture passe, la ligne compte l'avis et ses jugements ; les preuves ont été passées au contrôle des extraits, sur l'entrée.
  const bon = cloreA(ARB_A(), avecAvis(AVIS_BON()));
  const x = (bon.j.ligne || {}).arbitre || {};
  ok(bon.code === 0 && bon.j.verdict === "PASS" && x.du === true && x.avis === true && x.groupes_dus === 2 && x.juges === 2 && x.desaccords === 0 && x.sans_arbitre === null
    && JSON.stringify(x.jugements) === JSON.stringify({ fonde: 1, fonde_remede_non_etabli: 0, infonde: 1, indecidable: 0 }), `avis bien formé : exit ${bon.code} ${bon.brut.slice(0, 400)}`);
  ok(appels(ENVA.FAUX_JOURNAL).some((c) => c.geste === "verifier-extraits" && /avis-preuves\.json$/.test(c.json || "") && c.dossier === E), "les preuves de l'avis n'ont pas été passées au contrôle des extraits, sur l'entrée");
  const nu = cloreA(ARB_A(), ["--avis", ecrire(lotA, `avis-nu-${++n}.json`, AVIS_BON()), "--dossier", E]);
  ok(nu.code === 0 && nu.j.ligne.arbitre.avis === true, `avis en JSON nu : exit ${nu.code} ${nu.brut.slice(0, 200)}`);
});
check("TF-3314 C14 ROUGE→VERT : dès qu'un groupe est grave ou majeur, l'arbitre est dû : sans avis ni dérogation, ou sur un avis absent, la clôture refuse (code 2, rien d'écrit) et nomme la consigne ; --sans-arbitre « motif » clôt et écrit le motif au journal ; un motif court, à chevrons, à chemin absolu ou trop long, un avis joint à une dérogation refusent ; sans groupe grave ni majeur, la clôture se fait sans arbitre", () => {
  const avant = journalA().length;
  const sans = cloreA(ARB_A());
  ok(sans.code === 2 && /arbitre neuf est dû/.test(sans.j.message || "") && /consigne-arbitre/.test(sans.j.message || "") && /--sans-arbitre/.test(sans.j.message || ""), `sans avis : exit ${sans.code} ${sans.brut.slice(0, 300)}`);
  const absent = cloreA(ARB_A(), ["--avis", join(lotA, "avis-absent.md"), "--dossier", E]);
  ok(absent.code === 2 && /arbitre neuf est dû/.test(absent.j.message || "") && /avis-absent\.md/.test(absent.j.message || ""), `avis absent : exit ${absent.code} ${absent.brut.slice(0, 300)}`);
  for (const [nom, motif] of [["court", "pas le temps"], ["à chevrons", "<motif de la dérogation à écrire>"], ["à chemin absolu", "voir C:\\travail\\notes.md pour le motif complet"], ["trop long", "x".repeat(301)]]) {
    const r = cloreA(ARB_A(), ["--sans-arbitre", motif]);
    ok(r.code === 2 && /--sans-arbitre/.test(r.j.message || ""), `motif ${nom} : exit ${r.code} ${r.brut.slice(0, 200)}`);
  }
  const deux = cloreA(ARB_A(), [...avecAvis(AVIS_BON()), "--sans-arbitre", MOTIF_DEROGATION]);
  ok(deux.code === 2 && /--sans-arbitre/.test(deux.j.message || "") && /avis/.test(deux.j.message || ""), `avis et dérogation : exit ${deux.code} ${deux.brut.slice(0, 200)}`);
  ok(journalA().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalA().length}`);
  const d = cloreA(ARB_A(), ["--sans-arbitre", MOTIF_DEROGATION]), x = (d.j.ligne || {}).arbitre || {};
  ok(d.code === 0 && x.du === true && x.avis === false && x.sans_arbitre === MOTIF_DEROGATION && journalA().length === avant + 1 && readFileSync(join(ENVA.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"), "utf8").includes(MOTIF_DEROGATION), `dérogation : exit ${d.code} ${d.brut.slice(0, 300)}`);
  // Une confrontation sans grave ni majeur se clôt sans avis ni dérogation ; une dérogation y est sans objet, ni écrite ni comptée.
  const confM = JSON.parse(readFileSync(join(lotA, "confrontation-mineurs.json"), "utf8"));
  const arbM = ecrire(lotA, `arbitrage-mineurs-${++n}.json`, { groupes: confM.constats.map((c) => ({ n: c.n, decision: "retenu" })) });
  const k = lancer(CONFRONTER, ["--clore", arbM, "--confrontation", join(lotA, "confrontation-mineurs.json")], ENVA);
  ok(k.code === 0 && k.j.ligne.arbitre.du === false && k.j.ligne.arbitre.sans_arbitre === null, `sans grave ni majeur : exit ${k.code} ${k.brut.slice(0, 300)}`);
  const k2 = lancer(CONFRONTER, ["--clore", arbM, "--confrontation", join(lotA, "confrontation-mineurs.json"), "--sans-arbitre", MOTIF_DEROGATION], ENVA);
  ok(k2.code === 0 && k2.j.ligne.arbitre.sans_arbitre === null && /sans objet/.test(k2.j.motif || ""), `dérogation sans objet : exit ${k2.code} ${k2.brut.slice(0, 300)}`);
});
check("TF-3314 C15 ROUGE→VERT : un groupe grave ou majeur, au tableau ou recompté, retenu sans preuve est refusé comme un écarté ; un mineur retenu sans preuve passe ; « fondé, remède non établi » exige le remède appliqué (remede) ou applique: false, que la sortie garde", () => {
  const [G, M, m] = [nA("grave"), nA("majeur"), nA("mineur")];
  const D = ["--sans-arbitre", MOTIF_DEROGATION];
  const avant = journalA().length;
  const cas = {
    "grave retenu sans preuve": [{ n: G, decision: "retenu" }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, decision: "retenu" }],
    "majeur déclassé en mineur et retenu sans preuve": [{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "retenu", gravite: "mineur" }, { n: m, decision: "retenu" }],
    "mineur recompté majeur et retenu sans preuve": [{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, decision: "retenu", gravite: "majeur" }],
    "preuve à chevrons": [{ n: G, decision: "retenu", preuve: "<fichier:ligne relu, ou la mesure rejouée>" }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, decision: "retenu" }] };
  for (const [nom, groupes] of Object.entries(cas)) { const r = cloreA({ groupes }, D); ok(r.code === 2 && /retenu/.test(r.j.message || "") && /preuve/.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  const bon = cloreA({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "retenu", preuve: "seul.md:5 relu : le défaut y est bien" }, { n: m, decision: "retenu" }] }, D);
  ok(bon.code === 0 && bon.j.ligne.retenus === 3, `retenus prouvés, mineur sans preuve : exit ${bon.code} ${bon.brut.slice(0, 250)}`);
  const avisR = avisA([{ n: G, jugement: "Fondé, remède non établi", preuve: preuveA() }, { n: M, jugement: "fondé", preuve: preuveA() }]);
  const arbR = (plusG) => ({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_G, ...plusG }, { n: M, decision: "retenu", preuve: "seul.md:5 relu : le défaut y est bien" }, { n: m, decision: "retenu" }] });
  const refus = { "sans remède ni applique": [{}, /remède non établi/], "remède trop court": [{ remede: "un test" }, /remede/], "remède et applique: false": [{ remede: "une garde stricte refuse le JSON vide", applique: false }, /applique/] };
  for (const [nom, [plus, cause]] of Object.entries(refus)) { const r = cloreA(arbR(plus), avecAvis(avisR)); ok(r.code === 2 && cause.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  const dit = cloreA(arbR({ remede: "une garde stricte refuse le JSON vide, et un test la juge" }), avecAvis(avisR));
  ok(dit.code === 0 && JSON.stringify(dit.j.ligne.arbitre.remedes) === JSON.stringify({ dits: 1, sans_application: 0 }), `remède dit : exit ${dit.code} ${dit.brut.slice(0, 300)}`);
  const sansAppl = cloreA(arbR({ applique: false }), avecAvis(avisR)), g = (sansAppl.j.groupes_retenus || []).find((x) => x.n === G) || {};
  ok(sansAppl.code === 0 && JSON.stringify(sansAppl.j.ligne.arbitre.remedes) === JSON.stringify({ dits: 0, sans_application: 1 }) && g.applique === false, `retenu sans application : exit ${sansAppl.code} ${sansAppl.brut.slice(0, 300)}`);
  ok(journalA().length === avant + 3, `${journalA().length - avant} ligne(s) écrite(s), 3 attendues`);
});
check("TF-3314 C16 ROUGE→VERT : retenir un « infondé » ou écarter un « fondé » exige un desaccord motivé, écrit au journal et compté ; un grave écarté contre l'avis remonte (remonte: true) ; avant_avis compte les groupes dont l'avis a changé l'issue", () => {
  const [G, M, m] = [nA("grave"), nA("majeur"), nA("mineur")];
  const avant = journalA().length;
  const avis = avisA([{ n: G, jugement: "fondé", preuve: preuveA() }, { n: M, jugement: "infondé", preuve: preuveA() }]);
  const MOTIF_G = "doc.md:3 relu deux fois : la garde refuse déjà le JSON vide, l'avis lit une autre version";
  const MOTIF_M = "seul.md:5 relu : le défaut y est, la citation de l'arbitre vise une autre ligne";
  const cas = {
    "infondé retenu sans motif": [[{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "retenu", preuve: PREUVE_M }, { n: m, decision: "retenu" }], /infondé/],
    "fondé écarté sans motif": [[{ n: G, decision: "écarté", preuve: PREUVE_G, remonte: true }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, decision: "retenu" }], /fondé/],
    "grave écarté contre l'avis sans remontée": [[{ n: G, decision: "écarté", preuve: PREUVE_G, remonte: false, desaccord: MOTIF_G }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, decision: "retenu" }], /remonte: true/],
    "motif à chevrons": [[{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "retenu", preuve: PREUVE_M, desaccord: "<le motif du désaccord>" }, { n: m, decision: "retenu" }], /desaccord/],
    "desaccord sur le groupe qui rejoint": [[{ n: G, decision: "retenu", preuve: PREUVE_G }, { n: M, decision: "écarté", preuve: PREUVE_M }, { n: m, rejoint: G, desaccord: MOTIF_G }], /groupe rejoint/] };
  for (const [nom, [groupes, cause]] of Object.entries(cas)) { const r = cloreA({ groupes }, avecAvis(avis)); ok(r.code === 2 && cause.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  ok(journalA().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalA().length}`);
  const v = cloreA({ groupes: [{ n: G, decision: "écarté", preuve: PREUVE_G, remonte: true, desaccord: MOTIF_G, avant_avis: "écarté" }, { n: M, decision: "retenu", preuve: PREUVE_M, desaccord: MOTIF_M, avant_avis: "écarté" }, { n: m, decision: "retenu" }] }, avecAvis(avis));
  const l = v.j.ligne || {}, a = l.arbitre || {};
  ok(v.code === 0 && a.desaccords === 2 && a.juges === 2 && a.graves_contre_avis === 1 && a.avant_avis === 2 && a.issue_changee === 1 && l.graves_remontes === 1, `désaccords motivés : exit ${v.code} ${v.brut.slice(0, 400)}`);
  ok(JSON.stringify((a.motifs_desaccord || []).map((x) => [x.n, x.jugement, x.decision, x.motif])) === JSON.stringify([[G, "fonde", "ecarte", MOTIF_G], [M, "infonde", "retenu", MOTIF_M]]), `motifs : ${JSON.stringify(a.motifs_desaccord)}`);
  ok(readFileSync(join(ENVA.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"), "utf8").includes(MOTIF_M), "le motif du désaccord n'est pas écrit au journal");
});

// ——— TF-3451 (STR-4, décision du porteur du 24/12/2026) : un constat ne s'écarte que démenti par la source relue ———
// Le fait : au second passage du banc, 12 arbitrages ont écarté 23 vrais défauts plantés, sur des preuves qui confirmaient les faits du constat avant de contester sa portée.
// Sur la confrontation des cas T6 : G grave vu par les 3, M majeur de Claude seul, m mineur de Codex seul. Journal jetable à part (poste-dementi). Ces fichiers d'arbitrage ne
// passent pas par `motive` : ils jugent la règle neuve. Chacun de ces cas est rouge sur la version 1.26.1, qui ne lisait ni motif ni réserve.
const ENVD = { FORGE_UTILISATEUR_DIR: join(lotT6, "poste-dementi"), AGENT_TIERS_JOURNAL: "" };
const journalD = () => { const f = join(ENVD.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
const brutD = () => { const f = join(ENVD.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl"); return existsSync(f) ? readFileSync(f, "utf8") : ""; };
const cloreD = (arbitrage) => lancer(CONFRONTER, ["--clore", ecrire(lotT6, `arbitrage-dementi-${++n}.json`, arbitrage), "--confrontation", CONF6, ...SANS_ARBITRE], ENVD);
const PREUVE_DEMENTI = "seul.md:5 relu : la ligne dit le contraire du constat";
check("TF-3451 ROUGE→VERT : un groupe écarté sans motif, ou d'un motif hors du jeu fermé, est refusé (code 2, rien d'écrit) ; le message dit la règle et la voie : un constat dont les faits tiennent se retient, à gravité recomptée, avec reserve", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const avant = journalD().length;
  for (const [nom, motif] of [["sans motif", undefined], ["motif vide", ""], ["motif hors du jeu", "probable"], ["portée contestée donnée pour motif", "portée"]]) {
    const r = cloreD({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_RETENU }, { n: M, decision: "écarté", preuve: PREUVE_DEMENTI, ...(motif === undefined ? {} : { motif }) }, { n: m, decision: "retenu" }] });
    const msg = r.j.message || "";
    ok(r.code === 2 && r.j.verdict === "REFUS" && /motif/.test(msg) && /"dementi"/.test(msg) && /"hors_consigne"/.test(msg) && /se retient à gravité recomptée/.test(msg) && /`reserve`/.test(msg), `${nom} : exit ${r.code} ${r.brut.slice(0, 300)}`);
  }
  ok(journalD().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalD().length}`);
});
check("TF-3451 ROUGE→VERT : dementi et hors_consigne sont acceptés, casse et accents libres (« Démenti », « HORS_CONSIGNE ») ; la ligne compte ecartes_par_motif, et ne recopie aucune preuve", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const a = cloreD({ demande: "d1e1m1e1n1t1", groupes: [{ n: G, decision: "retenu", preuve: PREUVE_RETENU }, { n: M, decision: "écarté", motif: "Démenti", preuve: PREUVE_DEMENTI },
    { n: m, decision: "écarté", motif: "HORS_CONSIGNE", preuve: "consigne.md:4 relue : le style ne fait pas partie des classes demandées" }] });
  const l = a.j.ligne || {};
  ok(a.code === 0 && a.j.verdict === "PASS" && l.ecartes === 2 && JSON.stringify(l.ecartes_par_motif) === JSON.stringify({ dementi: 1, hors_consigne: 1 }) && l.reserves === 0 && l.tiers_reserves === 0, `deux motifs : exit ${a.code} ${a.brut.slice(0, 300)}`);
  const b = cloreD({ demande: "d2e2m2e2n2t2", groupes: [{ n: G, decision: "retenu", preuve: PREUVE_RETENU }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_DEMENTI }, { n: m, decision: "retenu" }] });
  ok(b.code === 0 && JSON.stringify(b.j.ligne.ecartes_par_motif) === JSON.stringify({ dementi: 1, hors_consigne: 0 }), `démenti seul : exit ${b.code} ${b.brut.slice(0, 300)}`);
  ok(!brutD().includes("dit le contraire") && !brutD().includes("classes demandées"), "la ligne du journal recopie une preuve");
});
check("TF-3451 ROUGE→VERT : reserve est acceptée sur un groupe retenu et comptée au journal (reserves, et tiers_reserves pour celui qu'un tiers a vu) ; la sortie rend la réserve avec le groupe retenu, la ligne n'en garde que le compte ; une réserve de moins de 15 caractères ou à chevrons est refusée", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const RES_G = "les faits tiennent ; la gravité du constat se discute", RES_M = "le défaut tient à la source, son utilité reste contestée";
  const r = cloreD({ demande: "d3e3m3e3n3t3", groupes: [{ n: G, decision: "retenu", preuve: PREUVE_RETENU, reserve: RES_G }, { n: M, decision: "retenu", preuve: PREUVE_RETENU, reserve: RES_M }, { n: m, decision: "retenu" }] });
  const l = r.j.ligne || {}, gr = (k) => (r.j.groupes_retenus || []).find((x) => x.n === k) || {};
  ok(r.code === 0 && l.retenus === 3 && l.ecartes === 0 && l.reserves === 2 && l.tiers_reserves === 1 && JSON.stringify(l.ecartes_par_motif) === JSON.stringify({ dementi: 0, hors_consigne: 0 }), `réserves : exit ${r.code} ${r.brut.slice(0, 300)}`);
  ok(gr(G).reserve === RES_G && gr(M).reserve === RES_M && !("reserve" in gr(m)), `groupes retenus : ${JSON.stringify(r.j.groupes_retenus)}`);
  ok(!brutD().includes("se discute") && !brutD().includes("utilité reste contestée"), "la ligne du journal recopie une réserve");
  const avant = journalD().length;
  for (const [nom, reserve] of [["réserve de 14 caractères", "portée réduite"], ["réserve à chevrons", "<ce qui est contesté du constat>"], ["réserve qui n'est pas un texte", true]]) {
    const x = cloreD({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_RETENU, reserve }, { n: M, decision: "retenu", preuve: PREUVE_RETENU }, { n: m, decision: "retenu" }] });
    ok(x.code === 2 && /reserve/.test(x.j.message || "") && /15/.test(x.j.message || ""), `${nom} : exit ${x.code} ${x.brut.slice(0, 250)}`);
  }
  ok(journalD().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalD().length}`);
});
check("TF-3451 ROUGE→VERT : reserve est refusée sur un groupe écarté et sur un groupe qui en rejoint un autre ; motif est refusé sur un groupe qui rejoint et sur un groupe retenu ; rien d'écrit", () => {
  const [G, M, m] = [n2a("grave"), n2a("majeur"), n2a("mineur")];
  const RES = "la portée du constat reste contestée ici";
  const avant = journalD().length;
  const cas = {
    "réserve sur un écarté": [[{ n: G, decision: "retenu", preuve: PREUVE_RETENU }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_DEMENTI, reserve: RES }, { n: m, decision: "retenu" }], /reserve se dit sur un groupe retenu/],
    "réserve sur un groupe qui rejoint": [[{ n: G, decision: "retenu", preuve: PREUVE_RETENU }, { n: M, decision: "retenu", preuve: PREUVE_RETENU }, { n: m, rejoint: G, reserve: RES }], /reserve se dit sur le groupe rejoint/],
    "motif sur un groupe qui rejoint": [[{ n: G, decision: "écarté", motif: "dementi", preuve: PREUVE_DEMENTI, remonte: false }, { n: M, decision: "retenu", preuve: PREUVE_RETENU }, { n: m, rejoint: G, motif: "dementi" }], /motif se dit sur le groupe rejoint/],
    "motif sur un retenu": [[{ n: G, decision: "retenu", preuve: PREUVE_RETENU, motif: "dementi" }, { n: M, decision: "retenu", preuve: PREUVE_RETENU }, { n: m, decision: "retenu" }], /un groupe retenu n'en porte pas/] };
  for (const [nom, [groupes, cause]] of Object.entries(cas)) { const r = cloreD({ groupes }); ok(r.code === 2 && r.j.verdict === "REFUS" && cause.test(r.j.message || ""), `${nom} : exit ${r.code} ${r.brut.slice(0, 250)}`); }
  ok(journalD().length === avant, `le journal a grandi malgré les refus : ${avant} → ${journalD().length}`);
});
check("TF-3451 VERT : les règles d'avant tiennent avec la règle du démenti ; une réserve sur un groupe que l'arbitre neuf juge « fondé » n'est pas un désaccord, le groupe est retenu ; un grave retenu sous réserve garde sa preuve ; écarter un « fondé » exige desaccord, et un grave écarté contre l'avis remonte ; « fondé, remède non établi » exige remede ou applique: false", () => {
  const [G, M, m] = [nA("grave"), nA("majeur"), nA("mineur")];
  const avis = avisA([{ n: G, jugement: "fondé", preuve: preuveA() }, { n: M, jugement: "infondé", preuve: preuveA() }]);
  const RES = "les faits tiennent ; la gravité se discute, elle reste comptée";
  const bon = cloreA({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_G, reserve: RES, avant_avis: "retenu" }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_M }, { n: m, decision: "retenu" }] }, avecAvis(avis));
  const l = bon.j.ligne || {}, a = l.arbitre || {};
  ok(bon.code === 0 && l.reserves === 1 && l.tiers_reserves === 1 && a.juges === 2 && a.desaccords === 0 && a.avant_avis === 1 && a.issue_changee === 0 && (bon.j.groupes_retenus || []).some((g) => g.n === G && g.reserve === RES),
    `réserve sur un fondé : exit ${bon.code} ${bon.brut.slice(0, 400)}`);
  const sansPreuve = cloreA({ groupes: [{ n: G, decision: "retenu", reserve: RES }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_M }, { n: m, decision: "retenu" }] }, avecAvis(avis));
  ok(sansPreuve.code === 2 && /retenu/.test(sansPreuve.j.message || "") && /preuve/.test(sansPreuve.j.message || ""), `grave retenu sous réserve sans preuve : exit ${sansPreuve.code} ${sansPreuve.brut.slice(0, 250)}`);
  const fondeEcarte = cloreA({ groupes: [{ n: G, decision: "écarté", motif: "dementi", preuve: PREUVE_G, remonte: true }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_M }, { n: m, decision: "retenu" }] }, avecAvis(avis));
  ok(fondeEcarte.code === 2 && /fondé/.test(fondeEcarte.j.message || "") && /desaccord/.test(fondeEcarte.j.message || ""), `fondé écarté sans désaccord : exit ${fondeEcarte.code} ${fondeEcarte.brut.slice(0, 250)}`);
  const sansRemonte = cloreA({ groupes: [{ n: G, decision: "écarté", motif: "dementi", preuve: PREUVE_G, remonte: false, desaccord: "doc.md:3 relu deux fois : la garde refuse déjà le JSON vide" }, { n: M, decision: "écarté", motif: "dementi", preuve: PREUVE_M }, { n: m, decision: "retenu" }] }, avecAvis(avis));
  ok(sansRemonte.code === 2 && /remonte: true/.test(sansRemonte.j.message || ""), `grave écarté contre l'avis sans remontée : exit ${sansRemonte.code} ${sansRemonte.brut.slice(0, 250)}`);
  const avisR = avisA([{ n: G, jugement: "fondé, remède non établi", preuve: preuveA() }, { n: M, jugement: "fondé", preuve: preuveA() }]);
  const sansRemede = cloreA({ groupes: [{ n: G, decision: "retenu", preuve: PREUVE_G, reserve: RES }, { n: M, decision: "retenu", preuve: "seul.md:5 relu : le défaut y est bien" }, { n: m, decision: "retenu" }] }, avecAvis(avisR));
  ok(sansRemede.code === 2 && /remède non établi/.test(sansRemede.j.message || ""), `remède non établi sous réserve : exit ${sansRemede.code} ${sansRemede.brut.slice(0, 250)}`);
});
check("TF-3451 ROUGE→VERT : la ligne « Règles » du tableau dit de recompter chaque constat à la source et qu'il ne s'écarte que démenti par elle ou hors de la consigne, sa portée contestée le gardant sous réserve ; « avant d'être retenu » n'y est plus, et elle ne cite ni cas ni défaut du banc", () => {
  const md = join(lotT6, "tableau-dementi.md");
  const r = lancer(CONFRONTER, ["--claude", CL6, "--codex", CX6, "--antigravity", AG6, "--dossier", E, "--sortie", join(lotT6, "confrontation-dementi.json"), "--md", md]);
  const regles = (existsSync(md) ? readFileSync(md, "utf8") : "").split("\n").find((x) => x.startsWith("Règles :")) || "";
  ok(r.code === 0 && regles, `tableau : exit ${r.code} ${r.brut.slice(0, 200)}`);
  ok(/se recompte à la source/.test(regles) && /ne s'écarte que si la source relue le dément/.test(regles) && /`hors_consigne`/.test(regles) && /ne le dément pas/.test(regles) && /`reserve`/.test(regles) && !/avant d'être retenu/.test(regles), `règles : ${regles.slice(0, 500)}`);
  ok(!/\bc\d{2}\b|\bD[1-5]\b|\bP[12]\b|banc/i.test(regles), `la règle cite un cas, un défaut ou le banc : ${regles.slice(0, 300)}`);
});

rmSync(T, { recursive: true, force: true });
console.log(`confronter-l2b : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
