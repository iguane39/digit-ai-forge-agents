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
import { extraireConstats, memeFichier, normaliserGravite } from "./confronter.mjs";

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
if (process.env.FAUX_JOURNAL) fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({ geste, json: opt("--json"), dossier: opt("--dossier"), correspondance: opt("--correspondance") }) + "\\n");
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
  ok(r.j.constats[0].extraits[lettre] === "introuvable", `l'extrait introuvable du tiers n'est pas marqué : ${JSON.stringify(r.j.constats[0].extraits)}`);
  const absent = lancer(CONFRONTER, ["--claude", CL14, "--dossier", E, "--correspondance", join(lotV14, "absente.txt")]);
  ok(absent.code === 2 && absent.j.verdict === "REFUS", `table absente : exit ${absent.code}`);
});

const lotV13 = join(T, "v13"); mkdirSync(lotV13);
const CL13 = ecrire(lotV13, "claude.json", { propositions: [{ titre: "Le lanceur accepte un JSON vide", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix du document" }] });
const sortieLanceur = (verdict, titre) => ({ verdict, geste: "relire", json: { propositions: [{ titre, gravite: "grave", fichier: "doc.md", ligne: 11, extrait: "ligne dix du document" }] } });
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

rmSync(T, { recursive: true, force: true });
console.log(`confronter-l2b : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
