#!/usr/bin/env node
/**
 * recette-verdicts.mjs — recette du lot v1 (verdicts du lanceur) de la campagne trio-1.13, autonome : son dossier temporaire, ses faux agents,
 * aucun appel réel à Codex ni à Antigravity. Chaque proposition porte une fixture ROUGE (le défaut reproduit) et une VERTE (le cas juste).
 *   T1  garde du JSON vide : preuve de lecture exigée (extrait vérifié ; depuis V4, `preuves_lecture` et non plus `fichiers_lus`), aveu d'erreur sans constat = FAIL ;
 *   T2  analyse `--json` : la réponse entière d'abord, un bloc de code en repli, sans couper sur des accents graves internes à une chaîne ;
 *   T3  `concevoir` refuse PASS sans ses livrables, `image` vérifie le PNG (présence, écriture pendant le geste, signature, dimensions) ;
 *   T4  contrôle des extraits : extrait entier, fragments dans l'ordre, fichier et ligne explicites d'abord, seuils PARTIEL, passage « » d'au moins 20 caractères ;
 *   T5  banc de chargement : un plantage sans JSON est une erreur de chargement de la page, les pages suivantes se contrôlent ;
 *   T11 transcript : grammaire des horodatages, tours valides (texte et locuteur non vides) ;
 *   T18 appel des oracles de design côté pilote dans la branche PASS de `concevoir` (double de `jouerOraclesDesign`, variable AGENT_TIERS_ORACLES_DESIGN) ;
 *   T23 enveloppe d'Antigravity illisible : erreur de protocole (FAIL pour relire, PARTIEL si des livrables survivent) ;
 *   T25 banc isolé : contexte neuf, toute requête hors du dossier du livrable coupée (Playwright simulé par un faux module Python) ;
 *   `verifier-extraits` : le geste qui vérifie les citations d'une réponse sans lancer d'agent.
 * Campagne trio-1.14, lot l1a (revue 20261215b), un rouge constaté sur dc606f3 puis un vert par proposition :
 *   V6  extraits : entiers ou par fragments dans l'ordre, 15 caractères comparés au moins, plus de repli sur un passage « » (interface 7) ;
 *   V4  preuve de lecture par le contenu : extrait de constat retrouvé, ou `preuves_lecture` pour une relecture sans constat ; `fichiers_lus` ne prouve plus rien (interface 6) ;
 *   V7  délai atteint, quel que soit le geste : statut « delai depasse », `delai_atteint`, motif qui donne le remède ; `aveu_erreur` sur un FAIL d'aveu (interfaces 2 et 3) ;
 *   V3  délai par défaut de relire selon la taille du dossier, `delai_s` en sortie (interface 2) ;
 *   V1, V19  image récupérée chez Antigravity : dans `fichiers_ecrits`, chemins Windows à espace (nus, entre guillemets, en URI), cible ancienne, tolérance d'horloge ;
 *   V26 PNG lu bloc par bloc jusqu'à IEND ; V2 fichier modifié en place = écrit, livrable déclaré resté identique = non livré (interface 1) ;
 *   V5, V20  oracles de design : planté n'est plus « aucun FAIL », racine du parc sans FORGE_ROOT, oracle sauté nommé dans le résumé.
 * Le geste `verifier-extraits` et `jouerOraclesDesign` viennent de v2 : tant que l'arbre ne les porte pas, la recette joue une COPIE du lanceur à laquelle
 * elle ajoute l'aiguillage et un double (chemins du skill conservés) ; une fois v2 fusionné, elle joue le lanceur lui-même.
 * Sortie : une ligne par cas, puis « verdicts : N PASS, M FAIL » ; code 0 si aucun FAIL.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "agent-tiers.mjs");
const BANC_REEL = join(dirname(SCRIPT), "charger-page.py");
let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };

const T = mkdtempSync(join(tmpdir(), "recette-verdicts-"));
// La porte des noms juge le dossier avant tout lancement : tables fictives aux noms inventés, comme la recette de self-test.mjs.
const TABLE_NOMS = join(T, "table-noms-fictive.json"); writeFileSync(TABLE_NOMS, JSON.stringify({ noms: ["Zorglub-Fictif"], identifiants: [] }));
const TABLE_PRODUITS = join(T, "table-produits-fictive.json"); writeFileSync(TABLE_PRODUITS, JSON.stringify({ produits: { "Produit-Fictif-Quark": "Produit-00" } }));
process.env.FORGE_NOMS_INTERDITS = TABLE_NOMS; process.env.FORGE_PRODUITS_PSEUDO = TABLE_PRODUITS;
// Les oracles de design (T18) ne se jouent pas pour de vrai dans cette recette, sauf les cas qui les testent avec un double.
// Trio25 (STR-2, TF-3315, C18) : une page que les oracles n'ont pas jugée en entier, coupure comprise, rend PARTIEL ; les cas qui jugent autre chose (livrables, banc, délais)
// les jouent donc contre des doubles qui rendent PASS (un render_page.py et un run-oracles-design.mjs factices), au lieu de les couper.
const PARC_PASS = join(T, "parc-oracles-pass"); mkdirSync(join(PARC_PASS, "digit-ai-forge-design", "oracles"), { recursive: true });
writeFileSync(join(PARC_PASS, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), 'process.stdout.write(JSON.stringify({ verdict: "PASS", oracles: [] })); process.exit(0);\n');
const RENDER_PASS = join(T, "render-pass.js"); writeFileSync(RENDER_PASS, 'process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: {} })); process.exit(0);\n');
delete process.env.AGENT_TIERS_ORACLES_DESIGN; process.env.AGENT_TIERS_RENDER_PAGE = RENDER_PASS; process.env.FORGE_ROOT = PARC_PASS;
const C = join(T, "consigne.md"); writeFileSync(C, "Relis le fichier et rends un JSON.");

// ---- Un poste factice par cas ; les agents sont des scripts node ----
const poste = (nom, { codex = false, agy = false, codexJs = "", env: extra = {} } = {}) => {
  const H = join(T, nom); const env = { ...process.env, USERPROFILE: H, HOME: H, APPDATA: join(H, "Roaming"), LOCALAPPDATA: join(H, "Local"), CODEX_HOME: join(H, ".codex"), FORGE_UTILISATEUR_DIR: join(H, ".digit-ai"), ...extra };
  mkdirSync(H, { recursive: true });
  if (codex) {
    mkdirSync(join(env.APPDATA, "npm", "node_modules", "@openai", "codex", "bin"), { recursive: true });
    writeFileSync(join(env.APPDATA, "npm", "node_modules", "@openai", "codex", "bin", "codex.js"), codexJs);
    mkdirSync(env.CODEX_HOME, { recursive: true }); writeFileSync(join(env.CODEX_HOME, "auth.json"), "{}");
  }
  if (agy) {
    mkdirSync(join(env.LOCALAPPDATA, "agy", "bin"), { recursive: true }); writeFileSync(join(env.LOCALAPPDATA, "agy", "bin", "agy.exe"), "");
    mkdirSync(join(H, ".gemini", "antigravity-cli"), { recursive: true }); writeFileSync(join(H, ".gemini", "antigravity-cli", "settings.json"), "{}");
  }
  // Trio-25 (C1) : --objet est obligatoire sur relire, concevoir, image et transcrire du lanceur (hors --a-blanc) ; la recette pose recette quand l'appel ne le donne pas.
  return (script, ...a0) => { const a = ["relire", "concevoir", "image", "transcrire"].includes(a0[0]) && !a0.includes("--a-blanc") && !a0.includes("--objet") ? [...a0, "--objet", "recette"] : a0; const r = spawnSync(process.execPath, [script, ...a], { encoding: "utf8", env }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ } return { code: r.status, j, stdout: r.stdout, stderr: r.stderr }; };
};
const encoder = (ecrits) => JSON.stringify(Object.fromEntries(Object.entries(ecrits).map(([k, v]) => [k, Buffer.isBuffer(v) ? { b64: v.toString("base64") } : v])));
const ECRIRE = (cheminDossier, ecrits) => `const E = ${encoder(ecrits)};
for (const [n, c] of Object.entries(E)) fs.writeFileSync(path.join(${cheminDossier}, n), typeof c === "string" ? c : Buffer.from(c.b64, "base64"));`;
// Faux Codex : écrit `ecrits` dans le dossier (-C), joue `apres` (code JS), écrit la réponse finale dans le fichier -o, puis dort `dort` ms (délai).
const codexFaux = ({ ecrits = {}, rendu = "ok", apres = "", dort = 0 } = {}) => `const fs = require("fs"), path = require("path");
const d = process.argv[process.argv.indexOf("-C") + 1];
${ECRIRE("d", ecrits)}
${apres}
const o = process.argv.indexOf("-o"); fs.writeFileSync(process.argv[o + 1], ${JSON.stringify(rendu)});
${dort ? `setTimeout(() => {}, ${dort});` : ""}
`;
// Faux Antigravity : écrit `ecrits` dans son dossier courant, `stderr` sur la sortie d'erreur, `stdout` tel quel, puis sort en `code`.
const agyFauxJs = (nom, { ecrits = {}, stdout, stderr = "", code = 0 }) => { const f = join(T, `faux-agy-${nom}.js`); writeFileSync(f, `const fs = require("fs"), path = require("path");
${ECRIRE("process.cwd()", ecrits)}
process.stderr.write(${JSON.stringify(stderr)}); process.stdout.write(${JSON.stringify(stdout)}); process.exitCode = ${code};
`); return f; };
const enveloppe = (reponse) => JSON.stringify({ status: "SUCCESS", response: reponse });
let compteur = 0;
/** Un geste du lanceur sur un poste et un dossier neufs. `anciens` : fichiers du dossier remis dans le passé (existaient avant le geste). */
const geste = (agent, verbe, { rendu = "ok", ecrits = {}, stdout = null, stderr = "", code = 0, apres = "", dort = 0, delai = 40, fichiers = {}, anciens = [], args = [], env = {}, script = SCRIPT } = {}) => {
  const nom = `g${++compteur}`;
  const js = agent === "codex" ? codexFaux({ ecrits, rendu, apres, dort }) : agyFauxJs(nom, { ecrits, stdout: stdout === null ? enveloppe(rendu) : stdout, stderr, code });
  const p = poste(nom, { codex: agent === "codex", agy: agent === "antigravity", codexJs: js, env: { AGENT_TIERS_MARGE_S: "5", ...(agent === "antigravity" ? { AGENT_TIERS_AGY_JS: js } : {}), ...env } });
  const d = join(T, `dossier-${nom}`); mkdirSync(d);
  for (const [f, t] of Object.entries(fichiers)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); }
  const vieux = new Date(Date.now() - 3600 * 1000);
  for (const f of anciens) utimesSync(join(d, f), vieux, vieux);
  const base = verbe === "image" ? ["--prompt", "un phare", "--nom", "phare.png"] : verbe === "transcrire" ? ["--audio", "extrait.mp3"] : ["--consigne", C];
  if (verbe === "transcrire") writeFileSync(join(d, "extrait.mp3"), "ID3 audio factice");
  const r = p(script, verbe, "--agent", agent, "--dossier", d, ...base, "--delai", String(delai), ...args);
  return { ...r, d };
};
const enJson = (o) => "```json\n" + JSON.stringify(o) + "\n```";
const VUES_PY = ["import os", "", "def charger(chemin):", "    lignes = open(chemin).read().splitlines()", "    return [l.strip() for l in lignes if l]", "", "def total(valeurs):", "    return sum(valeurs)", "", "def rapport(items):", "    return \"\\n\".join(str(i) for i in items)", ""].join("\n");
const relire = (agent, rendu, opts = {}) => geste(agent, "relire", { rendu, args: ["--json"], ...opts });

// ---- Un PNG minimal valide (signature, IHDR, IDAT, IEND, CRC) ----
const TABLE_CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = TABLE_CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const bloc = (type, data) => { const t = Buffer.from(type, "latin1"); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); };
const png = (l, h) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const brut = Buffer.alloc(h * (1 + l * 3));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloc("IHDR", ihdr), bloc("IDAT", deflateSync(brut)), bloc("IEND", Buffer.alloc(0))]);
};

// ======================================================================================================================================
// T1 — la garde du JSON vide exige une preuve de lecture
// ======================================================================================================================================
const NOTE_MD = "# Note\n\nUne relecture sans défaut doit prouver ce qu'elle a lu.\n";
check("T1 ROUGE : un JSON qui ne porte que le nom du relecteur, une note à 0 et une liste vide rend PARTIEL (code 4), jamais PASS — Codex et Antigravity", () => {
  for (const agent of ["codex", "antigravity"]) {
    const r = relire(agent, enJson({ relecteur: "Codex", note_sur_100: 0, propositions: [] }), { fichiers: { "note.md": NOTE_MD } });
    ok(r.j.verdict === "PARTIEL" && r.code === 4, `${agent} : verdict ${r.j.verdict}, exit ${r.code}`);
    ok(/ne prouve aucune lecture/.test(r.j.motif || "") && r.j.json && r.j.json.relecteur === "Codex", `${agent} : motif ${r.j.motif}`);
  }
});
check("T1 ROUGE : le même JSON avec une clé erreur et des métadonnées rend FAIL (code 1), phrase d'erreur citée", () => {
  const r = relire("codex", enJson({ relecteur: "Codex", modele: "gpt", date: "2026-12-15", version: "1", statut: "ok", avis_global: "", note_sur_100: 0, propositions: [], erreur: "sans commande" }), { fichiers: { "note.md": NOTE_MD } });
  ok(r.j.verdict === "FAIL" && r.code === 1, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(/sans commande/.test(r.j.motif || "") && /rien n'a été lu/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
});
check("T1 ROUGE : une note seule (80) sans extrait vérifié ni fichiers_lus rend PARTIEL ; des fichiers_lus qui n'existent pas dans le dossier aussi", () => {
  const a = relire("codex", enJson({ note_sur_100: 80 }), { fichiers: { "note.md": NOTE_MD } });
  ok(a.j.verdict === "PARTIEL" && a.code === 4, `note seule : ${a.j.verdict}`);
  const b = relire("antigravity", enJson({ note_sur_100: 80, propositions: [], fichiers_lus: ["fantome.md", "autre/absent.py"] }), { fichiers: { "note.md": NOTE_MD } });
  ok(b.j.verdict === "PARTIEL" && b.j.preuve_lecture.fichiers_lus_declares === 2 && b.j.preuve_lecture.fichiers_lus_retrouves === 0 && /2 fichier\(s\) déclaré\(s\), aucun trouvé/.test(b.j.motif || ""), `fichiers_lus fantômes : ${b.j.verdict} ${b.j.motif}`);
});
// V4 (campagne trio-1.14) met à jour ce cas : `fichiers_lus` seul prouvait la lecture (l'inventaire donne ces noms à l'agent) ; la relecture sans défaut se
// prouve désormais par `preuves_lecture`, et le même JSON réduit à `fichiers_lus` rend PARTIEL.
const PREUVE_NOTE = { fichier: "note.md", ligne: 3, extrait: "Une relecture sans défaut doit prouver ce qu'elle a lu." };
check("T1 VERT, mis à jour par V4 : une relecture sans défaut étayée par preuves_lecture (un élément retrouvé) rend PASS ; étayée par fichiers_lus seul, nom présent dans le dossier, PARTIEL — Codex et Antigravity", () => {
  for (const agent of ["codex", "antigravity"]) {
    const r = relire(agent, enJson({ relecteur: "Codex", note_sur_100: 90, propositions: [], fichiers_lus: ["note.md", "annexe.md"], preuves_lecture: [PREUVE_NOTE] }), { fichiers: { "note.md": NOTE_MD } });
    ok(r.j.verdict === "PASS" && r.code === 0, `${agent} : verdict ${r.j.verdict}, motif ${r.j.motif}`);
    ok(r.j.preuve_lecture && r.j.preuve_lecture.ok === true && r.j.preuve_lecture.preuves_lecture_verifiees === 1 && r.j.preuve_lecture.fichiers_lus_retrouves === 1 && r.j.preuve_lecture.fichiers_lus_declares === 2, JSON.stringify(r.j.preuve_lecture));
    const a = relire(agent, enJson({ relecteur: "Codex", note_sur_100: 90, propositions: [], fichiers_lus: ["note.md", "annexe.md"] }), { fichiers: { "note.md": NOTE_MD } });
    ok(a.j.verdict === "PARTIEL" && a.code === 4 && a.j.preuve_lecture.ok === false && a.j.preuve_lecture.fichiers_lus_retrouves === 1 && /1 trouvé/.test(a.j.motif || ""), `${agent} fichiers_lus seul : ${a.j.verdict} ${a.j.motif}`);
  }
});
check("T1 VERT : un défaut dont l'extrait est retrouvé dans le dossier prouve la lecture sans fichiers_lus ; une erreur à côté d'un constat vérifié reste PASS", () => {
  const defaut = { fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)", gravite: "majeur" };
  const a = relire("codex", enJson({ defauts: [defaut] }), { fichiers: { "vues.py": VUES_PY } });
  ok(a.j.verdict === "PASS" && a.code === 0 && a.j.controle_extraits.verifies === 1, `${a.j.verdict} ${a.j.motif}`);
  const b = relire("codex", enJson({ relecteur: "Codex", defauts: [defaut], erreur: "annexe illisible" }), { fichiers: { "vues.py": VUES_PY } });
  ok(b.j.verdict === "PASS" && b.code === 0, `erreur + extrait vérifié : ${b.j.verdict} ${b.j.motif}`);
});
// V4 met à jour ce cas : la résolution par --correspondance vaut pour preuves_lecture, qui remplace fichiers_lus comme preuve.
check("T1 VERT, mis à jour par V4 : un chemin lisible de --correspondance se résout dans preuves_lecture (la preuve suit la même résolution que les extraits)", () => {
  const f = join(T, "table-t1.txt"); writeFileSync(f, "f0001.py => app/vues.py\n");
  const r = relire("codex", enJson({ note_sur_100: 70, propositions: [], preuves_lecture: [{ fichier: "app/vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }), { fichiers: { "f0001.py": VUES_PY }, args: ["--json", "--correspondance", f] });
  ok(r.j.verdict === "PASS" && r.j.preuve_lecture.preuves_lecture_verifiees === 1, `${r.j.verdict} ${r.j.motif}`);
});

// ======================================================================================================================================
// T2 — l'analyse --json tente d'abord le JSON brut
// ======================================================================================================================================
const MD_BLOC = "# Guide\n\nExemple :\n\n```js\nconst x = 1;\n```\n\nSuite du guide.\n";
const EXTRAIT_BLOC = { fichier: "guide.md", ligne: 5, extrait: "```js const x = 1; ```", gravite: "majeur" };
check("T2 ROUGE→VERT : un JSON pur dont un extrait porte un bloc de code (accents graves dans une chaîne) rend PASS, plus « json illisible »", () => {
  const r = relire("codex", JSON.stringify({ defauts: [{ fichier: "guide.md", ligne: 5, extrait: "```js\nconst x = 1;\n```", gravite: "majeur" }, EXTRAIT_BLOC] }), { fichiers: { "guide.md": MD_BLOC } });
  ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, statut ${r.j.statut}, motif ${r.j.motif}`);
  ok(r.j.json && r.j.json.defauts.length === 2 && r.j.controle_extraits.verifies >= 1, JSON.stringify(r.j.controle_extraits));
});
check("T2 VERT : un JSON dans un bloc ```json dont une chaîne contient « ``` » en milieu de ligne est lu en entier ; la prose autour est ignorée", () => {
  const texte = "Voici ma relecture :\n```json\n" + JSON.stringify({ defauts: [EXTRAIT_BLOC], fichiers_lus: ["guide.md"] }, null, 1) + "\n```\nFin de la relecture, {pas du JSON}.";
  const r = relire("antigravity", texte, { fichiers: { "guide.md": MD_BLOC } });
  ok(r.j.verdict === "PASS" && r.j.json && r.j.json.defauts.length === 1, `verdict ${r.j.verdict}, statut ${r.j.statut}`);
});
check("T2 VERT : un JSON précédé de prose qui porte des accolades, dans un bloc de code, est lu par le bloc ; un JSON sans bloc entouré de prose l'est par ses accolades", () => {
  const j = { defauts: [{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }] };
  const a = relire("codex", `Je note {a}, {b} ci-dessous.\n\n\`\`\`json\n${JSON.stringify(j)}\n\`\`\`\n`, { fichiers: { "vues.py": VUES_PY } });
  ok(a.j.verdict === "PASS" && a.j.json && a.j.json.defauts.length === 1, `bloc : ${a.j.verdict} ${a.j.statut}`);
  const b = relire("codex", `Résultat : ${JSON.stringify(j)} — fin.`, { fichiers: { "vues.py": VUES_PY } });
  ok(b.j.verdict === "PASS" && b.j.json && b.j.json.defauts.length === 1, `accolades : ${b.j.verdict} ${b.j.statut}`);
});
check("T2 ROUGE : une réponse sans aucun JSON rend toujours FAIL (« json illisible »)", () => {
  const r = relire("codex", "Rien à signaler, relecture en prose.", { fichiers: { "note.md": NOTE_MD } });
  ok(r.j.verdict === "FAIL" && r.code === 1 && r.j.statut === "json illisible", `verdict ${r.j.verdict}, statut ${r.j.statut}`);
});

// ======================================================================================================================================
// T3 — concevoir et image refusent PASS sans leurs livrables
// ======================================================================================================================================
const PAGE_OK = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maquette</title></head><body><h1>Tableau</h1></body></html>';
const SANS_BANC = { AGENT_TIERS_PYTHON: join(T, "python-introuvable.exe") };
const concevoir = (opts) => geste("codex", "concevoir", { env: SANS_BANC, ...opts });
check("T3 ROUGE : concevoir sans --livrables, l'agent sort en 0 sans écrire aucun fichier → FAIL (code 1), jamais PASS", () => {
  const r = concevoir({ ecrits: {} });
  ok(r.j.verdict === "FAIL" && r.code === 1 && /aucun fichier/.test(r.j.motif || ""), `verdict ${r.j.verdict}, motif ${r.j.motif}`);
});
check("T3 ROUGE : concevoir avec --livrables, l'agent sort en 0 sans rien écrire, ou n'écrit qu'un fichier vide → FAIL qui nomme les manquants", () => {
  const a = concevoir({ ecrits: {}, args: ["--livrables", "maquette.html,DIRECTION.md"] });
  ok(a.j.verdict === "FAIL" && a.code === 1 && a.j.livrables_manquants.join() === "maquette.html,DIRECTION.md", `aucun fichier : ${a.j.verdict} ${JSON.stringify(a.j.livrables_manquants)}`);
  const b = concevoir({ ecrits: { "maquette.html": "" }, args: ["--livrables", "maquette.html"] });
  ok(b.j.verdict === "FAIL" && b.j.livrables_manquants.join() === "maquette.html", `fichier vide : ${b.j.verdict} ${b.j.motif}`);
});
check("T3 PARTIEL : un livrable déclaré manque alors que d'autres sont exploitables → PARTIEL (code 4), le manquant nommé, le reste listé", () => {
  const r = concevoir({ ecrits: { "maquette.html": PAGE_OK }, args: ["--livrables", "maquette.html,DIRECTION.md"] });
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}, motif ${r.j.motif}`);
  ok(r.j.livrables.join() === "maquette.html" && r.j.livrables_manquants.join() === "DIRECTION.md" && /DIRECTION\.md/.test(r.j.motif || ""), JSON.stringify([r.j.livrables, r.j.livrables_manquants]));
});
check("T3 VERT : tous les livrables déclarés écrits et non vides → PASS ; sans --livrables, un fichier écrit pendant le geste → PASS", () => {
  const a = concevoir({ ecrits: { "maquette.html": PAGE_OK, "DIRECTION.md": "# Direction" }, args: ["--livrables", "maquette.html,DIRECTION.md"] });
  ok(a.j.verdict === "PASS" && a.code === 0, `déclarés : ${a.j.verdict} ${a.j.motif}`);
  const b = concevoir({ ecrits: { "maquette.html": PAGE_OK } });
  ok(b.j.verdict === "PASS" && b.code === 0, `non déclarés : ${b.j.verdict} ${b.j.motif}`);
});
const IMG = (opts) => geste("codex", "image", opts);
check("T3 ROUGE : image, l'agent sort en 0 sans écrire le fichier → FAIL (code 1), controle.present faux", () => {
  const r = IMG({ ecrits: {} });
  ok(r.j.verdict === "FAIL" && r.code === 1 && r.j.controle.present === false && /phare\.png/.test(r.j.motif || ""), `verdict ${r.j.verdict}, ${JSON.stringify(r.j.controle)}`);
});
check("T3 ROUGE : image, fichier vide, texte nommé .png, ou en-tête IHDR absent ou à dimensions nulles → FAIL", () => {
  const cas = [["vide", ""], ["texte", "ceci n'est pas une image"], ["signature seule", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])], ["dimensions nulles", png(0, 32)]];
  for (const [nom, contenu] of cas) {
    const r = IMG({ ecrits: { "phare.png": contenu } });
    ok(r.j.verdict === "FAIL" && r.code === 1, `${nom} : verdict ${r.j.verdict}, ${JSON.stringify(r.j.controle)}`);
  }
});
check("T3 ROUGE : image, un PNG valide déjà présent dans le dossier et NON réécrit pendant le geste → FAIL ; le même PNG réécrit pendant le geste → PASS", () => {
  const a = IMG({ ecrits: {}, fichiers: { "phare.png": png(8, 8) }, anciens: ["phare.png"] });
  ok(a.j.verdict === "FAIL" && /pas été écrit pendant le geste/.test(a.j.motif || ""), `ancien : ${a.j.verdict} ${a.j.motif}`);
  const b = IMG({ ecrits: { "phare.png": png(8, 8) }, fichiers: { "phare.png": png(8, 8) }, anciens: ["phare.png"] });
  ok(b.j.verdict === "PASS" && b.code === 0, `réécrit : ${b.j.verdict} ${b.j.motif}`);
});
check("T3 VERT : image, un PNG valide de 64x32 écrit pendant le geste → PASS, dimensions lues dans l'en-tête et rendues dans controle — Codex et Antigravity", () => {
  for (const agent of ["codex", "antigravity"]) {
    const r = geste(agent, "image", { ecrits: { "phare.png": png(64, 32) }, rendu: "phare.png, 64x32" });
    ok(r.j.verdict === "PASS" && r.code === 0, `${agent} : ${r.j.verdict} ${r.j.motif}`);
    ok(r.j.controle.largeur === 64 && r.j.controle.hauteur === 32 && r.j.controle.fichier === "phare.png" && r.j.controle.taille_octets > 0, JSON.stringify(r.j.controle));
  }
});

// Banc A1 du 15/12/2026 : l'outil d'image d'Antigravity écrit un JPEG dans son dossier d'artefacts (brain/<conversation>/), et le geste image
// n'a aucune commande pour le ramener : 2 images sur 2 générées, 0 livrée, FAIL. Le lanceur récupère le dernier chemin cité, sous ce dossier,
// écrit pendant le geste. Le faux Antigravity écrit l'image dans un dossier d'artefacts factice (AGENT_TIERS_AGY_BRAIN) et cite son chemin.
// V19 (trio-1.14) : `atelierNom` nomme le dossier d'artefacts (une espace y simule un profil « Prénom Nom »), `citation(cible)` écrit la réponse à la
// place de la citation habituelle, `cibleAncienne` pose dans le dossier un phare.png antérieur au geste.
const imageAtelier = (nom, { octets, ext = "png", hors = false, vieux = false, env = {}, atelierNom = `atelier-${nom}`, citation = null, cibleAncienne = false }) => {
  const atelier = join(T, atelierNom), conv = join(hors ? join(T, `ailleurs-${nom}`) : atelier, "conv-1");
  mkdirSync(conv, { recursive: true });
  const cible = join(conv, `phare_1797336145641.${ext}`), src = join(T, `source-${nom}.${ext}`); writeFileSync(src, octets);
  const f = join(T, `faux-agy-atelier-${nom}.js`);
  writeFileSync(f, `const fs = require("fs");
fs.writeFileSync(${JSON.stringify(cible)}, fs.readFileSync(${JSON.stringify(src)}));
${vieux ? `const v = new Date(Date.now() - 3600 * 1000); fs.utimesSync(${JSON.stringify(cible)}, v, v);` : ""}
const lien = "file:///" + ${JSON.stringify(cible.replace(/\\/g, "/"))};
const reponse = ${citation ? JSON.stringify(citation(cible)) : `"Génération de l'image en cours.\\n[" + ${JSON.stringify(cible.replace(/\\/g, "/"))} + "](" + lien + ") (non copié : aucune commande autorisée) | ratio 16:9"`};
process.stdout.write(JSON.stringify({ status: "SUCCESS", response: reponse })); process.exit(0);
`);
  const p = poste(`atelier-${nom}`, { agy: true, env: { AGENT_TIERS_MARGE_S: "5", AGENT_TIERS_AGY_JS: f, AGENT_TIERS_AGY_BRAIN: atelier, ...env } });
  const d = join(T, `dossier-atelier-${nom}`); mkdirSync(d);
  if (cibleAncienne) { writeFileSync(join(d, "phare.png"), png(8, 8)); const v = new Date(Date.now() - 3600 * 1000); utimesSync(join(d, "phare.png"), v, v); }
  return { ...p(SCRIPT, "image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "phare.png", "--delai", "40"), d };
};
check("A1 ROUGE : image chez Antigravity, PNG écrit dans le dossier d'artefacts et cité par la réponse → récupéré, PASS, 64x32", () => {
  const r = imageAtelier("png", { octets: png(64, 32) });
  ok(r.j.verdict === "PASS" && r.code === 0, `${r.j.verdict} ${r.j.motif}`);
  ok(r.j.recuperation && r.j.recuperation.conversion === "copie" && r.j.controle.largeur === 64 && existsSync(join(r.d, "phare.png")), JSON.stringify(r.j.recuperation));
});
check("A1 ROUGE : une image citée hors du dossier d'artefacts, ou écrite avant le geste, n'est jamais prise → FAIL, motif qui le dit", () => {
  const a = imageAtelier("hors", { octets: png(64, 32), hors: true });
  ok(a.j.verdict === "FAIL" && a.code === 1 && /aucun sous le dossier d'artefacts/.test(a.j.motif || "") && !existsSync(join(a.d, "phare.png")), `hors : ${a.j.verdict} ${a.j.motif}`);
  const b = imageAtelier("vieux", { octets: png(64, 32), vieux: true });
  ok(b.j.verdict === "FAIL" && b.code === 1 && /écrit pendant le geste/.test(b.j.motif || ""), `vieux : ${b.j.verdict} ${b.j.motif}`);
});
check("A1 ROUGE : un JPEG sans interpréteur de conversion → FAIL, motif « conversion en PNG impossible », chemin de l'image donné", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
  const r = imageAtelier("sanspy", { octets: jpeg, ext: "jpg", env: { AGENT_TIERS_PYTHON: join(T, "python-absent.exe") } });
  ok(r.j.verdict === "FAIL" && /conversion en PNG impossible/.test(r.j.motif || "") && r.j.recuperation.format === "jpeg", `${r.j.verdict} ${r.j.motif}`);
});
{
  const py = process.env.AGENT_TIERS_PYTHON || "python";
  const sonde = spawnSync(py, ["-P", "-c", "import sys\nfrom PIL import Image\nImage.new('RGB', (48, 24), (200, 40, 40)).save(sys.argv[1], 'JPEG')", join(T, "sonde.jpg")], { encoding: "utf8" });
  if (sonde.status === 0) check("A1 VERT : un JPEG du dossier d'artefacts est converti en PNG par Pillow → PASS, 48x24", () => {
    // Le poste factice déplace APPDATA, où vit le Pillow installé pour l'utilisateur : PYTHONUSERBASE garde celui du vrai poste.
    const r = imageAtelier("jpeg", { octets: readFileSync(join(T, "sonde.jpg")), ext: "jpg", env: process.env.APPDATA ? { PYTHONUSERBASE: process.env.PYTHONUSERBASE || join(process.env.APPDATA, "Python") } : {} });
    ok(r.j.verdict === "PASS" && r.code === 0 && r.j.recuperation.conversion === "Pillow" && r.j.recuperation.format === "jpeg", `${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.recuperation)}`);
    ok(r.j.controle.largeur === 48 && r.j.controle.hauteur === 24, JSON.stringify(r.j.controle));
  });
  else console.log("  [NON JOUÉ] A1 VERT : conversion JPEG → PNG, Pillow absent de cet interpréteur");
}

// ======================================================================================================================================
// T4 — contrôle des extraits (interface 6) et geste verifier-extraits
// ======================================================================================================================================
const BUILD_SH = "#!/bin/sh\nnode build.js\necho fini\n";
const verifs = (n) => Array.from({ length: n }, () => ({ fichier: "vues.py", ligne: 3, extrait: "def charger(chemin):" }));
const faux = (n) => Array.from({ length: n }, (_, i) => ({ fichier: "vues.py", ligne: 4, extrait: `lignes = inventé_${i}(chemin).decouper()` }));
// Depuis V4, `fichiers_lus` ne prouve plus la lecture : ces cas portent des constats, prouvés par leurs extraits retrouvés ; un cas sans aucun extrait
// retrouvé rend PARTIEL des deux chefs, et son motif dit les seuils franchis après la preuve manquante.
const relireExtraits = (defauts, opts = {}) => relire("codex", enJson({ defauts, fichiers_lus: ["vues.py"] }), { fichiers: { "vues.py": VUES_PY, "build.sh": BUILD_SH }, ...opts });
check("T4 ROUGE : une citation inventée autour d'un passage « node » de 4 caractères n'est plus vérifiée (passage de moins de 20 caractères) : introuvable, PARTIEL", () => {
  const r = relireExtraits([{ fichier: "build.sh", ligne: 2, extrait: "Le script lance « node » sans rien vérifier de la sortie" }]);
  ok(r.j.controle_extraits.verifies === 0 && r.j.controle_extraits.introuvables.length === 1, JSON.stringify(r.j.controle_extraits));
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /au-delà de 20 %/.test(r.j.motif || ""), `verdict ${r.j.verdict}, motif ${r.j.motif}`);
});
// V6 (campagne trio-1.14) met à jour ce cas : le passage « » de 20 caractères validait un extrait dont le reste était inventé ; l'extrait composite est
// désormais introuvable, l'extrait entier reste vérifié, et 1 introuvable sur 2 rend PARTIEL.
check("T4 VERT, mis à jour par V6 (ROUGE→VERT) : un extrait composite autour d'un passage « » vrai de 20 caractères n'est plus vérifié (introuvable) ; l'extrait entier l'est", () => {
  const r = relireExtraits([{ fichier: "vues.py", ligne: 4, extrait: "Il lit « lignes = open(chemin).read().splitlines() » d'un coup" }, { fichier: "vues.py", ligne: 4, extrait: "lignes = open(chemin).read().splitlines()" }]);
  const c = r.j.controle_extraits;
  ok(c.verifies === 1 && c.introuvables.length === 1 && c.introuvables[0].chemin === "defauts[0]", JSON.stringify(c));
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /au-delà de 20 %/.test(r.j.motif || ""), `1 introuvable sur 2 : ${r.j.verdict} ${r.j.motif}`);
});
check("T4 ROUGE→VERT : les fragments séparés par « … » doivent se suivre dans l'ordre et tous se retrouver ; l'extrait entier est comparé, pas un seul de ses morceaux", () => {
  const bon = { fichier: "vues.py", ligne: 7, extrait: "def total(valeurs): … return sum(valeurs)" };
  const inverse = { fichier: "vues.py", ligne: 7, extrait: "return sum(valeurs) … def total(valeurs):" };
  const unFaux = { fichier: "vues.py", ligne: 7, extrait: "def total(valeurs): … return sum(inventé)" };
  const r = relireExtraits([...verifs(8), bon, inverse, unFaux]);
  const c = r.j.controle_extraits;
  ok(c.total === 11 && c.verifies === 9 && c.introuvables.map((x) => x.chemin).join() === "defauts[9],defauts[10]", JSON.stringify(c));
  ok(r.j.verdict === "PASS" && r.code === 0 && /2 extrait\(s\)/.test(r.j.avertissement || ""), `2 introuvables sur 11 (18 %) restent sous les seuils : ${r.j.verdict} ${r.j.motif}`);
});
check("T4 ROUGE : 3 extraits introuvables sur 3 rendent PARTIEL (code 4) ; 3 introuvables parmi 20 extraits (15 %) aussi, au seuil de 3", () => {
  const a = relireExtraits(faux(3));
  ok(a.j.verdict === "PARTIEL" && a.code === 4 && a.j.controle_extraits.introuvables.length === 3, `3 sur 3 : ${a.j.verdict}`);
  const b = relireExtraits([...verifs(17), ...faux(3)]);
  ok(b.j.verdict === "PARTIEL" && b.code === 4 && /3 extraits introuvables/.test(b.j.motif || "") && !/au-delà de 20 %/.test(b.j.motif || ""), `3 sur 20 : ${b.j.verdict} ${b.j.motif}`);
  ok(b.j.json && b.j.avertissement, "le JSON et l'avertissement restent dans la sortie");
});
check("T4 ROUGE : plus de 20 % d'extraits non vérifiables (sans localisation) rendent PARTIEL ; 20 % pile reste PASS", () => {
  const sansLoc = [{ extrait: "def charger(chemin):" }, { extrait: "def total(valeurs):" }];
  const a = relireExtraits([...verifs(3), ...sansLoc]);
  ok(a.j.verdict === "PARTIEL" && a.j.controle_extraits.non_verifiables.length === 2 && /40 %/.test(a.j.motif || ""), `2 sur 5 : ${a.j.verdict} ${a.j.motif}`);
  const b = relireExtraits([...verifs(4), sansLoc[0]]);
  ok(b.j.verdict === "PASS" && b.j.controle_extraits.non_verifiables.length === 1, `1 sur 5 (20 %) : ${b.j.verdict} ${b.j.motif}`);
});
check("T4 VERT : un extrait introuvable parmi 10 (10 %) laisse PASS avec l'avertissement ; 2 sur 20 (10 %) aussi", () => {
  const a = relireExtraits([...verifs(9), ...faux(1)]);
  ok(a.j.verdict === "PASS" && a.code === 0 && /1 extrait\(s\)/.test(a.j.avertissement || ""), `${a.j.verdict} ${a.j.avertissement}`);
  const b = relireExtraits([...verifs(18), ...faux(2)]);
  ok(b.j.verdict === "PASS" && b.j.controle_extraits.introuvables.length === 2, `${b.j.verdict} ${b.j.motif}`);
});
check("T4 ROUGE→VERT : le fichier et la ligne explicites passent avant la recherche générique d'une localisation « f.ext:12 » dans un champ de prose", () => {
  const r = relireExtraits([{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)", commentaire: "voir aussi autre.py:99" }, { commentaire: "voir build.sh:2", fichier: "vues.py", ligne: 3, extrait: "def charger(chemin):" }]);
  ok(r.j.verdict === "PASS" && r.j.controle_extraits.verifies === 2 && !r.j.controle_extraits.non_verifiables.length, `${r.j.verdict} ${JSON.stringify(r.j.controle_extraits)}`);
  const generique = relireExtraits([{ localisation: "vues.py:8", extrait: "return sum(valeurs)" }]);
  ok(generique.j.verdict === "PASS" && generique.j.controle_extraits.verifies === 1, "la forme générique « f.ext:12 » reste lue quand rien n'est explicite");
});

// verifier-extraits : le geste de v2 (aiguillage) sur le corps de v1. Le lanceur réel s'il l'aiguille, sinon une copie qui ajoute la seule ligne d'aiguillage.
const sonde = poste("sonde-verifier")(SCRIPT, "verifier-extraits");
const AIGUILLE = !/geste attendu/.test(sonde.j.message || "");
const copieLanceur = (nom, { oracles = false } = {}) => {
  let src = readFileSync(SCRIPT, "utf8").replaceAll("import.meta.url", JSON.stringify(pathToFileURL(SCRIPT).href));
  if (!/if \(geste === "verifier-extraits"\)/.test(src)) {
    const avant = 'if (!["relire", "concevoir", "image", "transcrire"].includes(geste))';
    ok(src.includes(avant), "la ligne d'admission des gestes a changé : la recette ne sait plus ajouter l'aiguillage");
    src = src.replace(avant, `if (geste === "verifier-extraits") gesteVerifierExtraits();\n${avant}`);
  }
  if (oracles) {
    if (/function jouerOraclesDesign\(/.test(src)) src = src.replace("function jouerOraclesDesign(", "function jouerOraclesDesignReelle(");
    src += `\nfunction jouerOraclesDesign(dossier, pages) {
  writeFileSync(process.env.RECETTE_ORACLES_LOG, JSON.stringify({ pages }) + "\\n", { flag: "a" });
  return JSON.parse(readFileSync(process.env.RECETTE_ORACLES_REPONSE, "utf8"));
}\n`;
  }
  const f = join(T, `copie-${nom}.mjs`); writeFileSync(f, src);
  return f;
};
const LANCEUR_VERIF = AIGUILLE ? SCRIPT : copieLanceur("verifier");
const verifier = (reponse, { fichiers = { "vues.py": VUES_PY }, plus = [] } = {}) => {
  const nom = `v${++compteur}`; const d = join(T, `dossier-${nom}`); mkdirSync(d);
  for (const [f, t] of Object.entries(fichiers)) writeFileSync(join(d, f), t);
  const rep = join(T, `reponse-${nom}.md`); writeFileSync(rep, reponse);
  const sortie = join(T, `sortie-${nom}.json`);
  const r = poste(nom)(LANCEUR_VERIF, "verifier-extraits", "--json", rep, "--dossier", d, "--sortie", sortie, ...plus);
  return { ...r, sortie };
};
check(`verifier-extraits (${AIGUILLE ? "aiguillage de v2 présent" : "aiguillage ajouté par la recette"}) ROUGE→VERT : des extraits tous retrouvés rendent PASS (code 0), 3 introuvables PARTIEL (code 4), aucun agent lancé`, () => {
  const a = verifier(enJson({ defauts: [{ fichier: "vues.py", ligne: 4, extrait: "lignes = open(chemin).read().splitlines()" }, { fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }));
  ok(a.j.verdict === "PASS" && a.code === 0 && a.j.controle_extraits.verifies === 2 && a.j.controle_extraits.total === 2, `${a.j.verdict} ${a.stderr}`);
  ok(JSON.parse(readFileSync(a.sortie, "utf8")).verdict === "PASS", "--sortie doit écrire le même JSON");
  const b = verifier(enJson({ defauts: faux(3) }));
  ok(b.j.verdict === "PARTIEL" && b.code === 4 && b.j.controle_extraits.introuvables.length === 3 && b.j.avertissement, `${b.j.verdict}`);
});
check("verifier-extraits ROUGE : une réponse sans JSON rend FAIL ; --json ou --dossier absents ou fichier introuvable sont refusés (code 2)", () => {
  const a = verifier("Aucun JSON ici, de la prose.");
  ok(a.j.verdict === "FAIL" && a.code === 1 && /aucun JSON lisible/.test(a.j.motif || ""), `${a.j.verdict} ${a.j.motif}`);
  const p = poste("verifier-refus");
  ok(p(LANCEUR_VERIF, "verifier-extraits", "--dossier", T).code === 2, "sans --json accepté");
  ok(p(LANCEUR_VERIF, "verifier-extraits", "--json", join(T, "absent.json"), "--dossier", T).code === 2, "fichier absent accepté");
  ok(p(LANCEUR_VERIF, "verifier-extraits", "--json", C).code === 2, "sans --dossier accepté");
});
check("verifier-extraits VERT : --correspondance résout un nom d'emprunt ; une citation de la réponse de Claude recomposée est introuvable", () => {
  const f = join(T, "table-verif.txt"); writeFileSync(f, "f0001.py => app/vues.py\n");
  const r = verifier(enJson({ defauts: [{ fichier: "app/vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }), { fichiers: { "f0001.py": VUES_PY }, plus: ["--correspondance", f] });
  ok(r.j.verdict === "PASS" && r.j.controle_extraits.verifies === 1, `${r.j.verdict} ${JSON.stringify(r.j.controle_extraits)} ${r.stderr}`);
});

// ======================================================================================================================================
// T5 et T25 — banc de chargement : plantage sans JSON, isolation
// ======================================================================================================================================
const PAGES = { "a.html": PAGE_OK, "b.html": PAGE_OK };
const bancJs = (nom, corps) => { const f = join(T, `banc-${nom}.js`); writeFileSync(f, corps); return f; };
const JOURNAL_BANC = (nom) => join(T, `journal-banc-${nom}.txt`);
const appeles = (nom) => (existsSync(JOURNAL_BANC(nom)) ? readFileSync(JOURNAL_BANC(nom), "utf8").trim().split("\n").map((p) => p.split(/[\\/]/).pop()) : []);
const avecBanc = (nom, corps, opts = {}) => geste("codex", "concevoir", { ecrits: PAGES, args: ["--livrables", "a.html,b.html"], env: { AGENT_TIERS_BANC: bancJs(nom, `require("fs").appendFileSync(${JSON.stringify(JOURNAL_BANC(nom))}, process.argv[2] + "\\n");\n${corps}`) }, ...opts });
check("T5 ROUGE→VERT : un banc qui plante sans JSON sur la 1re page rend PARTIEL (erreur de chargement de cette page), et la 2de page est contrôlée", () => {
  const r = avecBanc("plante-a", 'if (process.argv[2].endsWith("a.html")) { process.stderr.write("Traceback : boucle infinie"); process.exit(1); }\nprocess.stdout.write(JSON.stringify({ disponible: true, erreurs: [] })); process.exit(0);');
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}, motif ${r.j.motif}`);
  ok(Object.keys(r.j.erreurs_chargement).join() === "a.html" && /planté sans rendre de verdict/.test(r.j.motif || ""), JSON.stringify(r.j.erreurs_chargement));
  ok(appeles("plante-a").join() === "a.html,b.html", `pages contrôlées : ${appeles("plante-a")}`);
  ok(!/^non vérifié/.test(r.j.controle.chargement), r.j.controle.chargement);
});
check("T5 ROUGE : les deux pages plantent sans JSON → PARTIEL, les deux listées en erreur ; un code 2 (usage) ou 139 sans JSON est le même plantage", () => {
  const r = avecBanc("plante-ab", "process.exit(139);");
  ok(r.j.verdict === "PARTIEL" && Object.keys(r.j.erreurs_chargement).join() === "a.html,b.html", `${r.j.verdict} ${JSON.stringify(r.j.erreurs_chargement)}`);
});
check("T5 VERT : le prérequis absent (code 3) arrête seul le contrôle des pages suivantes et laisse PASS « non vérifié » ; un banc sain contrôle les 2 pages → PASS", () => {
  const a = avecBanc("absent", 'process.stdout.write(JSON.stringify({ disponible: false, motif: "playwright non installé" })); process.exit(3);');
  ok(a.j.verdict === "PASS" && /^non vérifié/.test(a.j.controle.chargement) && appeles("absent").length === 1, `${a.j.verdict} ${a.j.controle.chargement} ${appeles("absent")}`);
  const b = avecBanc("sain", 'process.stdout.write(JSON.stringify({ disponible: true, erreurs: [] })); process.exit(0);');
  ok(b.j.verdict === "PASS" && appeles("sain").length === 2 && /sans erreur JavaScript \(a\.html, b\.html\)/.test(b.j.controle.chargement), `${b.j.verdict} ${b.j.controle.chargement}`);
});
check("T5 ROUGE : une erreur JavaScript sur la 1re page ne coupe plus le contrôle de la 2de (pages suivantes contrôlées)", () => {
  const r = avecBanc("erreur-js", 'const e = process.argv[2].endsWith("a.html") ? ["pageerror: ReferenceError: x is not defined"] : ["pageerror: TypeError: y"];\nprocess.stdout.write(JSON.stringify({ disponible: true, erreurs: e })); process.exit(1);');
  ok(r.j.verdict === "PARTIEL" && Object.keys(r.j.erreurs_chargement).join() === "a.html,b.html" && /ReferenceError/.test(r.j.motif || "") && /TypeError/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
});

// TF-3283 — aucun verdict d'échec sans motif lisible. Le 17/12/2026, sous 7 recettes en parallèle, le cas « TF-2916 BANC RÉEL ROUGE » de self-test.mjs a rendu « verdict
// REFUS, motif undefined » : un REFUS ne portait sa cause que dans `message`, et un FAIL sans délai ni permission refusée n'en portait aucune. La garde de fin() pose
// un motif à tout FAIL, PARTIEL ou REFUS qui n'en a pas (`motif_pose_par_le_lanceur`), et le banc dit sa propre panne (délai, plantage) comme telle.
const avecBancSimule = (nom, corps, env = {}) => geste("codex", "concevoir", { ecrits: PAGES, args: ["--livrables", "a.html"], env: { AGENT_TIERS_BANC: bancJs(nom, corps), ...env } });
check("TF-3283 ROUGE→VERT : un REFUS porte son motif (celui de son message), jamais « undefined » ; un motif propre au geste n'est pas récrit", () => {
  const r = geste("codex", "relire", { delai: 0 });
  ok(r.j.verdict === "REFUS" && r.code === 2 && /--delai/.test(r.j.message || ""), `verdict ${r.j.verdict}, exit ${r.code}, message ${r.j.message}`);
  ok(typeof r.j.motif === "string" && r.j.motif === r.j.message && r.j.motif_pose_par_le_lanceur === true, `motif : ${r.j.motif}`);
  const propre = geste("codex", "image", {});
  ok(propre.j.verdict === "FAIL" && /image non livrée/.test(propre.j.motif || "") && propre.j.motif_pose_par_le_lanceur === undefined, `${propre.j.verdict} ${propre.j.motif} ${propre.j.motif_pose_par_le_lanceur}`);
  const reussi = geste("codex", "relire", {});
  ok(reussi.j.verdict === "PASS" && reussi.j.motif === undefined && reussi.j.motif_pose_par_le_lanceur === undefined, `PASS : ${reussi.j.verdict} ${reussi.j.motif}`);
});
check("TF-3283 ROUGE→VERT : un agent qui sort en erreur sans délai ni permission refusée rend un FAIL qui dit son statut et son code de sortie (plus de FAIL muet)", () => {
  const r = geste("codex", "relire", { apres: "process.stderr.write('Error: connexion perdue\\n'); process.exit(3);" });
  ok(r.j.verdict === "FAIL" && r.code === 1 && r.j.statut === "echec", `verdict ${r.j.verdict}, exit ${r.code}, statut ${r.j.statut}`);
  ok(typeof r.j.motif === "string" && /statut « echec »/.test(r.j.motif) && /code de sortie 3/.test(r.j.motif) && /connexion perdue/.test(r.j.motif) && r.j.motif_pose_par_le_lanceur === true, `motif : ${r.j.motif}`);
});
check("TF-3283 ROUGE→VERT : un banc qui n'a pas rendu dans son délai se dit « panne du banc, délai de N s atteint » (réglable par AGENT_TIERS_BANC_S), PARTIEL, jamais une erreur JavaScript de la page", () => {
  const r = avecBancSimule("expire", "setTimeout(() => {}, 30000);", { AGENT_TIERS_BANC_S: "2" });
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && Object.keys(r.j.erreurs_chargement).join() === "a.html", `verdict ${r.j.verdict}, exit ${r.code}, ${JSON.stringify(r.j.erreurs_chargement)}`);
  ok(/panne du banc, délai de 2 s atteint/.test(r.j.motif || "") && /échec de chargement de a\.html/.test(r.j.motif || "") && !/erreur\(s\) JavaScript au chargement/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
  const defaut = avecBancSimule("expire-defaut", "process.stdout.write(JSON.stringify({ disponible: true, erreurs: [] })); process.exit(0);", { AGENT_TIERS_BANC_S: "abc" });
  ok(defaut.j.verdict === "PASS", `une valeur illisible garde le délai de 60 s : ${defaut.j.verdict} ${defaut.j.motif}`);
});
check("TF-3283 ROUGE→VERT : un banc qui meurt (code 7, trace sur sa sortie d'erreur) se dit « panne du banc », avec son code et sa dernière ligne d'erreur", () => {
  const r = avecBancSimule("meurt", 'process.stderr.write("Chromium : crash au démarrage\\n"); process.exit(7);');
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(/panne du banc, il a planté sans rendre de verdict \(code 7\) : Chromium : crash au démarrage/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
});

// Playwright simulé : un faux module `playwright.sync_api` (Python) qui rejoue des requêtes et enregistre ce que le filtre du banc décide.
const FAUX_PW = join(T, "faux-playwright"); mkdirSync(join(FAUX_PW, "playwright"), { recursive: true });
writeFileSync(join(FAUX_PW, "playwright", "__init__.py"), "");
writeFileSync(join(FAUX_PW, "playwright", "sync_api.py"), `import json, os


class _Req:
    def __init__(self, url):
        self.url = url


class _Route:
    def __init__(self, url, journal):
        self.request = _Req(url)
        self._journal = journal

    def continue_(self):
        self._journal.append(["continue", self.request.url])

    def abort(self):
        self._journal.append(["abort", self.request.url])


class _Page:
    def __init__(self, ctx):
        self.ctx = ctx
        self.gestionnaires = {}

    def on(self, evenement, fn):
        self.gestionnaires[evenement] = fn

    def goto(self, url, wait_until=None, timeout=None):
        mode = os.environ.get("FAKE_PW", "ok")
        if mode == "goto_delai":
            raise TimeoutError("Page.goto: Timeout 20000ms exceeded.\\nCall log: navigating")
        if mode == "goto_plante":
            raise RuntimeError("Target page, context or browser has been closed")
        self.ctx.demander(url)
        for u in json.loads(os.environ.get("FAKE_PW_URLS", "[]")):
            self.ctx.demander(u)

    def wait_for_timeout(self, ms):
        pass


class _Ctx:
    def __init__(self, navigateur, options):
        self.navigateur = navigateur
        self.gestionnaire = None
        navigateur.journal.append(["new_context", json.dumps(options, sort_keys=True)])

    def route(self, motif, fn):
        self.gestionnaire = fn

    def new_page(self):
        return _Page(self)

    def demander(self, url):
        self.gestionnaire(_Route(url, self.navigateur.journal))


class _Navigateur:
    def __init__(self):
        self.journal = []

    def new_context(self, **options):
        if os.environ.get("FAKE_PW") == "contexte_plante":
            raise RuntimeError("new_context a échoué")
        return _Ctx(self, options)

    def new_page(self):
        raise AssertionError("le banc doit ouvrir un contexte neuf, jamais navigateur.new_page()")

    def close(self):
        with open(os.environ["FAKE_PW_JOURNAL"], "w", encoding="utf8") as f:
            json.dump(self.journal, f)


class _Chromium:
    def launch(self, **kw):
        return _Navigateur()


class _Pw:
    chromium = _Chromium()


class sync_playwright:
    def __enter__(self):
        return _Pw()

    def __exit__(self, *a):
        return False
`);
const banc = (nom, mode, urls = [], dossier = null) => {
  const d = dossier || join(T, `page-${nom}`); mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "page.html"), PAGE_OK);
  const journal = join(T, `journal-pw-${nom}.json`);
  const r = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [BANC_REEL, join(d, "page.html")], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PYTHONPATH: FAUX_PW, FAKE_PW: mode, FAKE_PW_URLS: JSON.stringify(urls), FAKE_PW_JOURNAL: journal } });
  let j = null; try { j = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch { /* jugé par les assertions */ }
  return { code: r.status, j, stderr: r.stderr, journal: existsSync(journal) ? JSON.parse(readFileSync(journal, "utf8")) : [], d };
};
check("T5 ROUGE→VERT (charger-page.py) : un page.goto qui lève (délai de 20 s, page qui plante) rend un JSON d'erreur de chargement, disponible vrai, code 1 — plus de sortie sans JSON", () => {
  for (const mode of ["goto_delai", "goto_plante", "contexte_plante"]) {
    const r = banc(`t5-${mode}`, mode);
    ok(r.code === 1 && r.j && r.j.disponible === true && r.j.erreurs.length === 1 && /^chargement : /.test(r.j.erreurs[0]), `${mode} : code ${r.code}, ${JSON.stringify(r.j)} ${r.stderr.slice(-300)}`);
  }
  const delai = banc("t5-delai-texte", "goto_delai");
  ok(/TimeoutError/.test(delai.j.erreurs[0]) && /Timeout 20000ms/.test(delai.j.erreurs[0]), delai.j.erreurs[0]);
  const sain = banc("t5-sain", "ok");
  ok(sain.code === 0 && sain.j.erreurs.length === 0, `page saine : code ${sain.code} ${JSON.stringify(sain.j)}`);
});
check("T5 ROUGE→VERT (de bout en bout) : le vrai charger-page.py (Playwright simulé) sur une page qui dépasse le délai → le lanceur rend PARTIEL, jamais « non vérifié » puis PASS", () => {
  const r = geste("codex", "concevoir", { ecrits: PAGES, args: ["--livrables", "a.html,b.html"], env: { PYTHONPATH: FAUX_PW, FAKE_PW: "goto_delai", FAKE_PW_JOURNAL: join(T, "journal-pw-bout.json") } });
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && Object.keys(r.j.erreurs_chargement).join() === "a.html,b.html" && /échec de chargement/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
  ok(!/^non vérifié/.test(r.j.controle.chargement), r.j.controle.chargement);
});
check("T25 ROUGE→VERT : le banc ouvre un contexte neuf (jamais navigateur.new_page) sans permission, sans service worker ni téléchargement", () => {
  const r = banc("t25-contexte", "ok");
  const ctx = r.journal.find((x) => x[0] === "new_context");
  ok(r.code === 0 && ctx, `code ${r.code} ${r.stderr.slice(-300)}`);
  const o = JSON.parse(ctx[1]);
  ok(o.accept_downloads === false && o.service_workers === "block" && Array.isArray(o.permissions) && o.permissions.length === 0, ctx[1]);
});
check("T25 ROUGE→VERT : toute requête qui n'est pas un file:// du dossier du livrable est coupée (réseau, fichier local hors dossier, partage réseau) ; le dossier et data:/blob:/about: passent ; la sortie le dit", () => {
  const dossier = join(T, "page-t25-filtre"); mkdirSync(join(dossier, "sous"), { recursive: true });
  const dehors = join(T, "secret.txt"); writeFileSync(dehors, "secret");
  const urls = ["https://exemple.invalide/x.js", "http://exemple.invalide/y.css", "ws://exemple.invalide/socket", pathToFileURL(dehors).href, pathToFileURL(join(dossier, "..", "page-t25-filtre-frere", "x")).href,
    "file://serveur/partage/x.html", pathToFileURL(join(dossier, "sous", "style.css")).href, "data:text/plain,bonjour", "blob:null/abc", "about:blank"];
  const r = banc("t25-filtre", "ok", urls, dossier);
  ok(r.code === 0 && r.j, `code ${r.code} ${r.stderr.slice(-300)}`);
  const decisions = new Map(r.journal.filter((x) => x[0] === "continue" || x[0] === "abort").map((x) => [x[1], x[0]]));
  for (const u of urls.slice(0, 6)) ok(decisions.get(u) === "abort", `non coupée : ${u} → ${decisions.get(u)}`);
  for (const u of urls.slice(6)) ok(decisions.get(u) === "continue", `coupée à tort : ${u} → ${decisions.get(u)}`);
  ok(decisions.get(pathToFileURL(join(dossier, "page.html")).href) === "continue", "la page elle-même doit se charger");
  const iso = r.j.isolation;
  ok(iso && iso.contexte_neuf === true && iso.requetes_externes_coupees === true && iso.requetes_bloquees === 6 && iso.exemples.length === 5 && /page-t25-filtre$/i.test(iso.fichiers_limites_a), JSON.stringify(iso));
  ok(r.j.erreurs.length === 0, "des requêtes coupées ne sont pas des erreurs de la page");
});
check("T25 : le lanceur reprend le dit de l'isolation du banc dans controle.isolation", () => {
  const r = geste("codex", "concevoir", { ecrits: PAGES, args: ["--livrables", "a.html,b.html"], env: { PYTHONPATH: FAUX_PW, FAKE_PW: "ok", FAKE_PW_URLS: JSON.stringify(["https://exemple.invalide/x.js"]), FAKE_PW_JOURNAL: join(T, "journal-pw-iso.json") } });
  ok(r.j.verdict === "PASS" && r.j.controle.isolation && r.j.controle.isolation.requetes_externes_coupees === true && r.j.controle.isolation.requetes_bloquees === 1, `${r.j.verdict} ${JSON.stringify(r.j.controle)}`);
});

// Le banc RÉEL (Playwright + Chromium), joué seulement s'il existe sur le poste (SKIP dit sinon) : l'isolation et le délai se prouvent sur le vrai navigateur.
{
  const essai = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [BANC_REEL, "--disponible"], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, timeout: 60000 });
  if (essai.status !== 0) console.log(`  [SKIP] T5/T25 banc réel : navigateur de banc indisponible sur ce poste (${(essai.stdout || essai.stderr || "python absent").toString().trim().slice(0, 160)}) — le vrai Chromium n'est pas joué ici`);
  else {
    const reel = (nom, html) => {
      const d = join(T, `reel-${nom}`); mkdirSync(d, { recursive: true });
      writeFileSync(join(d, "page.html"), html); writeFileSync(join(d, "local.css"), "body { color: #123456; }\n");
      const r = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [BANC_REEL, join(d, "page.html")], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, timeout: 120000 });
      let j = null; try { j = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch { /* jugé par les assertions */ }
      return { code: r.status, j, stderr: r.stderr };
    };
    check("T25 BANC RÉEL ROUGE→VERT : une page qui charge une police distante, une image distante, un script local hors dossier et un fetch réseau les voit coupés ; sa feuille locale et son image data: passent ; la sortie le dit", () => {
      const dehors = pathToFileURL(join(T, "hors-dossier.js")).href;
      writeFileSync(join(T, "hors-dossier.js"), "document.title = 'sorti du dossier';");
      const r = reel("isolation", `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai</title><link rel="stylesheet" href="local.css"><link rel="stylesheet" href="https://exemple.invalide/police.css"><script src="${dehors}"></script></head>
<body><h1>Essai</h1><img src="https://exemple.invalide/x.png" alt=""><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt=""><script>fetch("https://exemple.invalide/api").catch(() => {}); document.title = "ok";</script></body></html>`);
      ok(r.j && r.j.disponible === true && r.j.isolation, `${r.code} ${r.stderr.slice(-300)} ${JSON.stringify(r.j)}`);
      const bloquees = r.j.isolation.requetes_bloquees;
      ok(bloquees === 4 && r.j.isolation.exemples.some((u) => /police\.css/.test(u)) && r.j.isolation.exemples.some((u) => /x\.png/.test(u)) && r.j.isolation.exemples.some((u) => /hors-dossier\.js/.test(u)) && r.j.isolation.exemples.some((u) => /\/api$/.test(u)), JSON.stringify(r.j.isolation));
      ok(!r.j.isolation.exemples.some((u) => /local\.css|gif/.test(u)) && r.j.isolation.contexte_neuf === true, "la feuille locale du dossier et l'image data: ne doivent pas être coupées");
      ok(r.j.erreurs.length === 0 && r.code === 0, `des requêtes coupées ne sont pas des erreurs de la page : ${JSON.stringify(r.j.erreurs)}`);
    });
    check("T5 BANC RÉEL ROUGE : une page dont le script boucle à l'infini rend un JSON d'erreur de chargement après le délai de 20 s (code 1), plus aucune sortie vide", () => {
      const r = reel("boucle", '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Boucle</title></head><body><script>while (true) {}</script></body></html>');
      ok(r.code === 1 && r.j && r.j.disponible === true && r.j.erreurs.length >= 1 && /^chargement : /.test(r.j.erreurs[0]) && /Timeout/.test(r.j.erreurs[0]), `${r.code} ${JSON.stringify(r.j)} ${r.stderr.slice(-300)}`);
    });
  }
}

// ======================================================================================================================================
// T11 — contrôle du transcript : grammaire des horodatages, tours valides (interface 8)
// ======================================================================================================================================
const tour = (t, texte = "On avance.", locuteur = "Alice") => ({ t, locuteur, texte });
const transcrire = (tours, ...plus) => geste("antigravity", "transcrire", { ecrits: { "transcript.json": JSON.stringify({ tours }) }, rendu: "Transcript écrit.", args: plus });
check("T11 ROUGE : un tour sans texte, ou sans locuteur, ne compte plus : PARTIEL qui compte les tours invalides ; le contrôle ne compte que les tours valides", () => {
  const r = transcrire([tour("00:00"), tour("10:00", ""), tour("12:00", "ok", "  "), tour("18:40", "Merci.")], "--duree", "1125");
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /2 tour\(s\) invalide\(s\)/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
  ok(r.j.controle.tours === 2 && r.j.controle.tours_invalides === 2 && r.j.controle.dernier === "18:40", JSON.stringify(r.j.controle));
});
check("T11 ROUGE : un seul tour sans texte à 18:00 (96 % de couverture pour 1 125 s dans l'ancien contrôle) rend FAIL ; tous les tours invalides rendent FAIL", () => {
  const a = transcrire([{ t: "18:00", locuteur: "Alice", texte: "" }], "--duree", "1125");
  ok(a.j.verdict === "FAIL" && a.code === 1 && /aucun tour valide/.test(a.j.motif || ""), `${a.j.verdict} ${a.j.motif}`);
  const b = transcrire([{ t: "00:10", locuteur: "", texte: "x" }, { t: "00:20", texte: "y" }, { t: "00:30", locuteur: 7, texte: "z" }]);
  ok(b.j.verdict === "FAIL" && /3 tour\(s\)/.test(b.j.motif || ""), `${b.j.verdict} ${b.j.motif}`);
});
check("T11 ROUGE→VERT : « 05:10.500 » se lit 5 min 10 s (plus 5 h 18) ; fraction `,mmm`, plage a-b et a–b, H:MM:SS et M:SS sont admis", () => {
  const r = transcrire([tour("0:00"), tour("00:10-00:20"), tour("1:05"), tour("2:30,250"), tour("03:00–03:30"), tour("05:10.500"), tour("1:02:03")], "--duree", "3720");
  ok(r.j.verdict === "PASS" && r.code === 0, `${r.j.verdict} ${r.j.motif}`);
  ok(r.j.controle.tours === 7 && r.j.controle.dernier === "62:03", JSON.stringify(r.j.controle));
  const court = transcrire([tour("0:00"), tour("05:10.500")], "--duree", "320");
  ok(court.j.verdict === "PASS" && court.j.controle.couverture === "97 %" && court.j.controle.dernier === "5:10", `${court.j.verdict} ${JSON.stringify(court.j.controle)} ${court.j.motif}`);
});
check("B16 ROUGE→VERT : une tranche finie par un long monologue (225 mots à 3:05 sur 268 s) n'est plus dite tronquée ; une fin courte suivie de silence le reste", () => {
  const monologue = Array.from({ length: 225 }, (_, i) => `mot${i}`).join(" ");
  const long = transcrire([tour("0:00"), tour("1:30"), { t: "03:05", locuteur: "Marc", texte: monologue }], "--duree", "268");
  ok(long.j.verdict === "PASS" && long.j.controle.dernier === "3:05" && long.j.controle.fin_estimee === "4:20" && long.j.controle.couverture === "97 %", `${long.j.verdict} ${JSON.stringify(long.j.controle)} ${long.j.motif}`);
  const court = transcrire([tour("0:00"), tour("1:30"), { t: "03:01", locuteur: "Claire", texte: Array.from({ length: 31 }, () => "oui").join(" ") }], "--duree", "268");
  ok(court.j.verdict === "PARTIEL" && /transcript tronqué : dernier horodatage à 3:01, fin estimée du dernier tour à 3:11/.test(court.j.motif || "") && court.j.controle.couverture === "71 %", `${court.j.verdict} ${JSON.stringify(court.j.controle)} ${court.j.motif}`);
});
check("T11 ROUGE : toute autre forme est illisible (12, 1h02, 10:75, 125:30, ISO, nombre, plage à bout illisible) → PARTIEL qui les compte", () => {
  const formes = ["12", "1h02", "10:75", "125:30", "2026-12-15T10:00:00", 90, "00:10-abc", "00:10-", "1:2:3"];
  const r = transcrire([tour("00:00"), ...formes.map((t) => tour(t)), tour("18:40")], "--duree", "1125");
  ok(r.j.verdict === "PARTIEL" && new RegExp(`${formes.length} horodatage\\(s\\) illisible\\(s\\)`).test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
});

// ======================================================================================================================================
// T23 — l'enveloppe JSON d'Antigravity est validée avant tout
// ======================================================================================================================================
const SORTIES_ILLISIBLES = [["texte", "Voici ma réponse en prose"], ["vide", ""], ["tableau", "[1, 2]"], ["response numérique", JSON.stringify({ status: "SUCCESS", response: 42 })], ["response absent", JSON.stringify({ status: "SUCCESS" })]];
check("T23 ROUGE : relire, enveloppe illisible (texte, vide, tableau, response non textuel ou absent) → FAIL (code 1), erreur_protocole dite — avec et sans --json", () => {
  for (const [nom, sortie] of SORTIES_ILLISIBLES) {
    const a = geste("antigravity", "relire", { stdout: sortie, fichiers: { "note.md": NOTE_MD } });
    ok(a.j.verdict === "FAIL" && a.code === 1 && a.j.statut === "erreur de protocole" && a.j.erreur_protocole, `${nom} sans --json : ${a.j.verdict} ${a.j.statut}`);
    const b = relire("antigravity", null, { stdout: sortie, fichiers: { "note.md": NOTE_MD } });
    ok(b.j.verdict === "FAIL" && b.j.statut === "erreur de protocole", `${nom} avec --json : ${b.j.verdict} ${b.j.statut}`);
  }
});
check("T23 VERT : une enveloppe valide (status SUCCESS, response textuel même vide) reste PASS ; une enveloppe en échec garde son statut d'échec, pas un défaut de protocole", () => {
  ok(geste("antigravity", "relire", { rendu: "", fichiers: { "note.md": NOTE_MD } }).j.verdict === "PASS", "response vide valide refusé");
  const e = geste("antigravity", "relire", { stdout: JSON.stringify({ status: "ERROR", response: "plantage" }), fichiers: { "note.md": NOTE_MD } });
  ok(e.j.verdict === "FAIL" && /^echec \(ERROR\)/.test(e.j.statut) && !e.j.erreur_protocole, `${e.j.statut} ${e.j.erreur_protocole}`);
});
check("T23 PARTIEL : concevoir, enveloppe illisible mais livrables validés écrits → PARTIEL (code 4, livrables nommés) ; aucun livrable → FAIL", () => {
  const a = geste("antigravity", "concevoir", { stdout: "pas du json", ecrits: { "maquette.html": PAGE_OK, "DIRECTION.md": "# Direction" }, args: ["--livrables", "maquette.html,DIRECTION.md"], env: SANS_BANC });
  ok(a.j.verdict === "PARTIEL" && a.code === 4 && a.j.livrables.join() === "maquette.html,DIRECTION.md" && /enveloppe/.test(a.j.motif || ""), `${a.j.verdict} ${a.j.motif}`);
  const b = geste("antigravity", "concevoir", { stdout: "pas du json", ecrits: {}, args: ["--livrables", "maquette.html"], env: SANS_BANC });
  ok(b.j.verdict === "FAIL" && b.code === 1 && b.j.erreur_protocole, `${b.j.verdict}`);
  const c = geste("antigravity", "concevoir", { stdout: "pas du json", ecrits: { "maquette.html": "" }, args: ["--livrables", "maquette.html"], env: SANS_BANC });
  ok(c.j.verdict === "FAIL", `livrable vide : ${c.j.verdict}`);
});
check("T23 PARTIEL : image et transcrire, enveloppe illisible mais fichier valide → PARTIEL ; fichier absent ou invalide → FAIL", () => {
  const a = geste("antigravity", "image", { stdout: "pas du json", ecrits: { "phare.png": png(16, 16) } });
  ok(a.j.verdict === "PARTIEL" && a.code === 4 && a.j.controle.largeur === 16, `image valide : ${a.j.verdict} ${a.j.motif}`);
  const b = geste("antigravity", "image", { stdout: "pas du json", ecrits: { "phare.png": "texte" } });
  ok(b.j.verdict === "FAIL", `image invalide : ${b.j.verdict}`);
  const c = geste("antigravity", "transcrire", { stdout: "pas du json", ecrits: { "transcript.json": JSON.stringify({ tours: [tour("00:00"), tour("00:30", "Merci.")] }) } });
  ok(c.j.verdict === "PARTIEL" && c.code === 4 && /enveloppe d'Antigravity illisible/.test(c.j.motif || ""), `transcript lisible : ${c.j.verdict} ${c.j.motif}`);
  const d = geste("antigravity", "transcrire", { stdout: "pas du json", ecrits: {} });
  ok(d.j.verdict === "FAIL", `sans transcript : ${d.j.verdict}`);
});

// ======================================================================================================================================
// T18 (côté lanceur) — les oracles de design se jouent côté pilote dans la branche PASS de concevoir
// ======================================================================================================================================
const avecOracles = (nom, reponse, { env = {}, ecrits = { "maquette.html": PAGE_OK, "DIRECTION.md": "# Direction" }, livrables = "maquette.html,DIRECTION.md", plus = [], rendu = "ok" } = {}) => {
  const rep = join(T, `oracles-${nom}.json`); writeFileSync(rep, typeof reponse === "string" ? reponse : JSON.stringify(reponse));   // une chaîne s'écrit telle quelle : le double plante à la lecture
  const journal = join(T, `oracles-${nom}.log`);
  const r = geste("codex", "concevoir", { rendu, ecrits, args: ["--livrables", livrables, ...plus], script: copieLanceur(`oracles-${nom}`, { oracles: true }),
    env: { ...SANS_BANC, AGENT_TIERS_ORACLES_DESIGN: "1", RECETTE_ORACLES_REPONSE: rep, RECETTE_ORACLES_LOG: journal, ...env } });
  return { ...r, appels: existsSync(journal) ? readFileSync(journal, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [] };
};
check("T18 ROUGE : un oracle de design en FAIL rend PARTIEL (code 4) avec oracles_design, la page nommée ; seules les pages HTML sont soumises", () => {
  const r = avecOracles("fail", { joue: true, resultats: [{ page: "maquette.html", verdict: "FAIL", bloquants: 3 }] });
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && r.j.oracles_design.resultats[0].bloquants === 3 && /maquette\.html/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
  ok(r.appels.length === 1 && r.appels[0].pages.join() === "maquette.html", JSON.stringify(r.appels));
});
// Trio25 (STR-2, TF-3315, C18) met à jour ce cas : des oracles non joués (absents) ou coupés laissaient PASS qui le disait dans controle ; ils rendent PARTIEL (code 4) avec leur motif.
check("T18 VERT, mis à jour par C18 : oracles non joués (joue faux) → PARTIEL qui le dit dans le motif et dans controle ; oracles joués sans FAIL → PASS ; AGENT_TIERS_ORACLES_DESIGN=0 coupe l'appel et rend PARTIEL", () => {
  const a = avecOracles("non-joue", { joue: false, motif: "render_page.py absent", resultats: [] });
  ok(a.j.verdict === "PARTIEL" && a.code === 4 && a.j.oracles_design_verdict === "NON_JOUE" && /n'ont pas été joués sur maquette\.html \(render_page\.py absent\)/.test(a.j.motif || "") && /jamais rendue PASS/.test(a.j.motif || "")
    && /non joués : render_page\.py absent/.test(a.j.controle.oracles_design) && a.appels.length === 1, `${a.j.verdict} ${a.j.motif} ${JSON.stringify(a.j.controle)}`);
  const b = avecOracles("joue", { joue: true, resultats: [{ page: "maquette.html", verdict: "PASS", bloquants: 0 }] });
  ok(b.j.verdict === "PASS" && /joués sur 1 page\(s\) : aucun FAIL/.test(b.j.controle.oracles_design) && b.j.oracles_design.joue === true, `${b.j.verdict} ${JSON.stringify(b.j.controle)}`);
  const c = avecOracles("coupe", { joue: true, resultats: [{ page: "maquette.html", verdict: "FAIL", bloquants: 9 }] }, { env: { AGENT_TIERS_ORACLES_DESIGN: "0" } });
  ok(c.j.verdict === "PARTIEL" && c.code === 4 && /coupés par AGENT_TIERS_ORACLES_DESIGN=0/.test(c.j.motif || "") && c.j.oracles_design_verdict === "NON_JOUE" && c.appels.length === 0 && c.j.controle.oracles_design === undefined, `coupé : ${c.j.verdict} ${c.j.motif}, appels ${c.appels.length}`);
});
// V5 (campagne trio-1.14) met à jour la dernière partie de ce cas : un plantage des oracles laissait PASS (« non joués ») ; il rend désormais PARTIEL,
// aucune page n'étant jugée. Le lot 2a du challenge ISTO (STR-2, changement 8) met à jour la première : la page d'un livrable déjà suspect ressort, les oracles
// la jugent donc aussi (avant : jamais appelés hors de la branche PASS).
check("T18, mis à jour par V5 et par le changement 8 : les oracles jugent la page quand le contrôle des livrables a déjà un défaut (PARTIEL qui dit les deux), jamais sans page HTML ; un plantage des oracles rend PARTIEL et le dit", () => {
  const a = avecOracles("deja-suspect", { joue: true, resultats: [{ page: "maquette.html", verdict: "FAIL", bloquants: 2 }] }, { ecrits: { "maquette.html": PAGE_OK + "<style>/*__CHARTE_CSS__*/</style>", "DIRECTION.md": "# D" } });
  ok(a.j.verdict === "PARTIEL" && a.appels.length === 1 && a.appels[0].pages.join() === "maquette.html" && /emplacement/i.test(a.j.motif || "") && /oracles de design rendent FAIL/.test(a.j.motif || "") && a.j.oracles_design_verdict === "FAIL", `${a.j.verdict} appels ${a.appels.length} ${a.j.motif}`);
  const b = avecOracles("sans-page", { joue: true, resultats: [] }, { ecrits: { "style.css": "body{}", "DIRECTION.md": "# D" }, livrables: "style.css,DIRECTION.md" });
  ok(b.j.verdict === "PASS" && b.appels.length === 0, `${b.j.verdict} appels ${b.appels.length}`);
  const c = avecOracles("plante", "pas un objet {", { ecrits: { "maquette.html": PAGE_OK, "DIRECTION.md": "# D" } });
  ok(c.j.verdict === "PARTIEL" && c.code === 4 && /planté/.test(c.j.motif || "") && /non joués : les oracles de design ont planté/.test(c.j.controle.oracles_design), `${c.j.verdict} ${c.j.motif} ${JSON.stringify(c.j.controle)}`);
});

// R4 (reste du premier lot de la revue 20261217a, TF-3047) : en conception, un compte rendu JSON valide mais vide n'est pas la trace d'une relecture
// qui n'a rien lu ; il ne saute ni le contrôle des livrables ni les oracles de design, et un avertissement le dit.
const COMPTE_RENDU_VIDE = JSON.stringify({ livrables: [], notes: "" });
check("R4 ROUGE→VERT : concevoir --json, compte rendu {livrables: [], notes: \"\"} et une page écrite : plus de PARTIEL « n'a probablement lu aucun fichier » ; PASS, json_vide et un avertissement qui dit que le verdict tient aux fichiers", () => {
  const r = concevoir({ ecrits: { "maquette.html": PAGE_OK }, rendu: COMPTE_RENDU_VIDE, args: ["--json", "--livrables", "maquette.html"] });
  ok(r.j.verdict === "PASS" && r.code === 0 && r.j.json_vide === true, `${r.j.verdict} exit ${r.code} ${r.j.motif || ""}`);
  ok(/compte rendu/.test(r.j.avertissement || "") && /vide/.test(r.j.avertissement || "") && !/probablement lu/.test(JSON.stringify(r.j)), `avertissement : ${r.j.avertissement}`);
});
check("R4 ROUGE→VERT : le compte rendu vide laisse jouer le contrôle des livrables (emplacement de gabarit non rempli : PARTIEL qui le nomme) et les oracles de design (page FAIL : PARTIEL, oracles_design rendu)", () => {
  const gabarit = avecOracles("r4-suspect", { joue: true, resultats: [] }, { rendu: COMPTE_RENDU_VIDE, plus: ["--json"], ecrits: { "maquette.html": PAGE_OK + "<style>/*__CHARTE_CSS__*/</style>", "DIRECTION.md": "# D" } });
  ok(gabarit.j.verdict === "PARTIEL" && Object.keys(gabarit.j.emplacements_non_remplis || {}).join() === "maquette.html" && /emplacement/i.test(gabarit.j.motif || "") && !/probablement lu/.test(gabarit.j.motif || ""), `${gabarit.j.verdict} ${gabarit.j.motif}`);
  const design = avecOracles("r4-design", { joue: true, resultats: [{ page: "maquette.html", verdict: "FAIL", bloquants: 3 }] }, { rendu: COMPTE_RENDU_VIDE, plus: ["--json"] });
  ok(design.j.verdict === "PARTIEL" && design.code === 4 && design.appels.length === 1 && design.j.oracles_design && design.j.oracles_design.resultats[0].bloquants === 3 && /oracles de design/.test(design.j.motif || ""), `${design.j.verdict} appels ${design.appels.length} ${design.j.motif}`);
  ok(/vide/.test(design.j.avertissement || ""), `l'avertissement manque à côté du PARTIEL des oracles : ${design.j.avertissement}`);
});
check("R4 VERT : le compte rendu vide sans aucun fichier écrit reste un FAIL (aucun fichier écrit), l'avertissement dit le JSON vide ; relire garde son PARTIEL « JSON vide »", () => {
  const sans = concevoir({ rendu: COMPTE_RENDU_VIDE, args: ["--json"] });
  ok(sans.j.verdict === "FAIL" && sans.code === 1 && /aucun fichier/.test(sans.j.motif || "") && /vide/.test(sans.j.avertissement || ""), `${sans.j.verdict} ${sans.j.motif} | ${sans.j.avertissement}`);
  const lecture = relire("codex", COMPTE_RENDU_VIDE, { fichiers: { "note.md": NOTE_MD } });
  ok(lecture.j.verdict === "PARTIEL" && lecture.code === 4 && /probablement lu/.test(lecture.j.motif || ""), `relire : ${lecture.j.verdict} ${lecture.j.motif}`);
});

// ======================================================================================================================================
// V6 (campagne trio-1.14) — extraits : entiers ou par fragments dans l'ordre, 15 caractères comparés au moins (interface 7)
// ======================================================================================================================================
check("V6 ROUGE : un extrait de moins de 15 caractères comparés (« node », « def total(vale ») est non vérifiable, jamais vérifié ; à 15 caractères (« def total(valeu »), il se compare", () => {
  const r = relireExtraits([{ fichier: "build.sh", ligne: 2, extrait: "« node »" }, { fichier: "vues.py", ligne: 7, extrait: "def total(vale" }, { fichier: "vues.py", ligne: 7, extrait: "def total(valeu" }, ...verifs(7)]);
  const c = r.j.controle_extraits;
  ok(c.total === 10 && c.verifies === 8 && c.non_verifiables.map((x) => x.chemin).join() === "defauts[0],defauts[1]" && c.non_verifiables.every((x) => /trop court/.test(x.motif) && /15/.test(x.motif)) && !c.introuvables.length, JSON.stringify(c));
  ok(r.j.verdict === "PASS" && r.code === 0, `2 non vérifiables sur 10 (20 % pile) : ${r.j.verdict} ${r.j.motif}`);
});
check("V6 VERT : des fragments séparés par « ... » se comparent dans l'ordre ; des fragments vrais mais trop courts ensemble restent non vérifiables", () => {
  const r = relireExtraits([{ fichier: "vues.py", ligne: 7, extrait: "def total(valeurs): ... return sum(valeurs)" }, { fichier: "vues.py", ligne: 7, extrait: "def … sum" }, ...verifs(8)]);
  const c = r.j.controle_extraits;
  ok(c.verifies === 9 && c.non_verifiables.length === 1 && c.non_verifiables[0].chemin === "defauts[1]" && !c.introuvables.length, JSON.stringify(c));
});
check("V6 ROUGE (verifier-extraits) : le geste applique la même règle, par la même fonction : un extrait court est non vérifiable, un extrait composite introuvable", () => {
  const r = verifier(enJson({ defauts: [{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }, { fichier: "vues.py", ligne: 8, extrait: "sum(" }, { fichier: "vues.py", ligne: 4, extrait: "voir « lignes = open(chemin).read().splitlines() » ici" }] }));
  const c = r.j.controle_extraits;
  ok(c && c.verifies === 1 && c.non_verifiables.length === 1 && c.introuvables.length === 1, JSON.stringify(c));
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `${r.j.verdict} ${r.j.motif}`);
});

// ======================================================================================================================================
// V4 (campagne trio-1.14) — la preuve de lecture exige un contenu (interface 6)
// ======================================================================================================================================
check("V4 ROUGE : 3 constats sans extrait et un nom de fichiers_lus recopié de l'inventaire ne prouvent aucune lecture : PARTIEL (code 4), preuve_lecture.ok faux avec son motif — Codex et Antigravity", () => {
  for (const agent of ["codex", "antigravity"]) {
    const r = relire(agent, enJson({ note_sur_100: 55, defauts: [{ titre: "a", gravite: "majeur" }, { titre: "b", gravite: "mineur" }, { titre: "c", gravite: "grave" }], fichiers_lus: ["note.md"] }), { fichiers: { "note.md": NOTE_MD } });
    ok(r.j.verdict === "PARTIEL" && r.code === 4 && r.j.preuve_lecture && r.j.preuve_lecture.ok === false && r.j.preuve_lecture.constat === true && /constats/.test(r.j.preuve_lecture.motif || "") && /ne prouve aucune lecture/.test(r.j.motif || ""), `${agent} : ${r.j.verdict} ${JSON.stringify(r.j.preuve_lecture)} ${r.j.motif}`);
  }
});
check("V4 ROUGE : un élément de preuves_lecture faux ne prouve rien ; à côté d'un constat, un élément retrouvé ne suffit pas, il faut un extrait de constat retrouvé", () => {
  const faux = relire("codex", enJson({ note_sur_100: 90, preuves_lecture: [{ fichier: "note.md", ligne: 3, extrait: "Une phrase inventée de toutes pièces." }] }), { fichiers: { "note.md": NOTE_MD } });
  ok(faux.j.verdict === "PARTIEL" && faux.j.preuve_lecture.ok === false && faux.j.controle_extraits.introuvables.length === 1, `faux : ${faux.j.verdict} ${JSON.stringify(faux.j.preuve_lecture)}`);
  const seule = relire("codex", enJson({ defauts: [{ titre: "x", gravite: "majeur" }], preuves_lecture: [{ fichier: "vues.py", ligne: 3, extrait: "def charger(chemin):" }] }), { fichiers: { "vues.py": VUES_PY } });
  ok(seule.j.verdict === "PARTIEL" && seule.j.preuve_lecture.ok === false && seule.j.preuve_lecture.preuves_lecture_verifiees === 1 && seule.j.preuve_lecture.extraits_verifies === 0, `constat sans extrait : ${seule.j.verdict} ${JSON.stringify(seule.j.preuve_lecture)}`);
  const avec = relire("codex", enJson({ defauts: [{ titre: "x", gravite: "majeur", fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }], preuves_lecture: [{ fichier: "vues.py", ligne: 3, extrait: "def charger(chemin):" }] }), { fichiers: { "vues.py": VUES_PY } });
  ok(avec.j.verdict === "PASS" && avec.j.preuve_lecture.ok === true && avec.j.preuve_lecture.extraits_verifies === 1, `constat avec extrait : ${avec.j.verdict} ${JSON.stringify(avec.j.preuve_lecture)}`);
});
check("V4 ROUGE : la consigne posée demande preuves_lecture (« Preuve de lecture, posée par le lanceur ») et dit qu'un nom de fichier ne prouve aucune lecture", () => {
  const recue = join(T, "consigne-v4.txt");
  relire("codex", enJson({ preuves_lecture: [PREUVE_NOTE] }), { fichiers: { "note.md": NOTE_MD }, apres: `fs.copyFileSync(path.join(d, "CONSIGNE-AGENT.md"), ${JSON.stringify(recue)});` });
  const c = existsSync(recue) ? readFileSync(recue, "utf8") : "";
  ok(/Preuve de lecture, posée par le lanceur/.test(c) && /`preuves_lecture`/.test(c) && /ne prouve aucune lecture/.test(c) && /15 caractères/.test(c), c.slice(-900));
});

// ======================================================================================================================================
// T9 et T10 (revue 20261217a) — preuve et seuil des 20 % sur les extraits des constats ; un chemin cité avec un dossier ne se vérifie que sur ce chemin
// ======================================================================================================================================
check("T9 ROUGE→VERT : 8 constats dont 2 aux extraits faux, plus 22 preuves_lecture exactes : PARTIEL (2 sur 8, 25 %), et 2 sous-totaux rendus (constats, preuves_lecture)", () => {
  const r = relire("codex", enJson({ defauts: [...verifs(6), ...faux(2)], preuves_lecture: verifs(22) }), { fichiers: { "vues.py": VUES_PY } });
  const c = r.j.controle_extraits;
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /2 extrait\(s\) sur 8 \(25 %\)/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
  ok(c.total === 30 && c.constats && c.constats.total === 8 && c.constats.verifies === 6 && c.constats.introuvables === 2 && c.constats.non_verifiables === 0, JSON.stringify(c.constats));
  ok(c.preuves_lecture && c.preuves_lecture.total === 22 && c.preuves_lecture.verifies === 22 && c.preuves_lecture.introuvables === 0 && c.preuves_lecture.non_verifiables === 0, JSON.stringify(c.preuves_lecture));
});
check("T9 ROUGE→VERT : 8 constats dont 1 faux (12 %) à côté de 22 preuves_lecture fausses : le seuil se calcule sur les constats, PASS ; le motif des preuves n'entre pas dans le seuil", () => {
  const r = relire("codex", enJson({ defauts: [...verifs(7), ...faux(1)], preuves_lecture: [...verifs(2), ...faux(20)] }), { fichiers: { "vues.py": VUES_PY } });
  ok(r.j.verdict === "PASS" && r.code === 0 && r.j.controle_extraits.constats.total === 8 && r.j.controle_extraits.preuves_lecture.introuvables === 20, `${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.controle_extraits.constats)}`);
});
check("T9 ROUGE→VERT : un extrait retrouvé dans un champ qui n'est pas un constat ne prouve pas la lecture quand les constats n'ont aucun extrait : PARTIEL, preuve_lecture.ok faux", () => {
  const r = relire("codex", enJson({ defauts: [{ titre: "x", gravite: "majeur" }], contexte_lu: { fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" } }), { fichiers: { "vues.py": VUES_PY } });
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && r.j.preuve_lecture.ok === false && r.j.preuve_lecture.constat === true && r.j.preuve_lecture.extraits_verifies === 0, `${r.j.verdict} ${JSON.stringify(r.j.preuve_lecture)}`);
  ok(r.j.controle_extraits.verifies === 1 && r.j.controle_extraits.constats.total === 0 && r.j.controle_extraits.hors_constat === 1, JSON.stringify(r.j.controle_extraits));
});
check("T9 VERT : une relecture sans extrait de constat n'a que ses preuves_lecture pour seuil : 1 retrouvée et 21 fausses rendent PARTIEL (le seuil ne disparaît pas faute de constats)", () => {
  const r = relire("codex", enJson({ note_sur_100: 90, preuves_lecture: [...verifs(1), ...faux(21)] }), { fichiers: { "vues.py": VUES_PY } });
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && r.j.preuve_lecture.ok === true && /21 extrait\(s\) sur 22/.test(r.j.motif || ""), `${r.j.verdict} ${JSON.stringify(r.j.preuve_lecture)} ${r.j.motif}`);
});
check("T9 VERT : un constat titré sous un champ au nom inhabituel (observations), et une liste de constats sans nom de champ, restent des extraits de constats : ils prouvent la lecture", () => {
  const titre = relire("codex", enJson({ observations: [{ titre: "t", gravite: "majeur", fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }), { fichiers: { "vues.py": VUES_PY } });
  ok(titre.j.verdict === "PASS" && titre.j.controle_extraits.constats.verifies === 1 && titre.j.controle_extraits.hors_constat === 0, `${titre.j.verdict} ${JSON.stringify(titre.j.controle_extraits)}`);
  const liste = relire("codex", enJson([{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)", gravite: "majeur" }]), { fichiers: { "vues.py": VUES_PY } });
  ok(liste.j.verdict === "PASS" && liste.j.controle_extraits.constats.verifies === 1, `${liste.j.verdict} ${JSON.stringify(liste.j.controle_extraits)}`);
});
const DOC_T10 = "# Document\n\nUne ligne de référence assez longue pour se comparer.\n";
const EXTRAIT_T10 = "Une ligne de référence assez longue pour se comparer.";
const citeDoc = (fichier, extrait = EXTRAIT_T10) => ({ titre: "t", gravite: "majeur", fichier, ligne: 3, extrait });
check("T10 ROUGE→VERT : un extrait cité sur autre/doc.md n'est pas vérifié sur reel/doc.md (même nom de base) : non vérifiable, PARTIEL, le fichier cité est rendu", () => {
  const r = relire("codex", enJson({ defauts: [citeDoc("autre/doc.md")] }), { fichiers: { "reel/doc.md": DOC_T10 } });
  const c = r.j.controle_extraits;
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && c.verifies === 0 && c.non_verifiables.length === 1 && c.non_verifiables[0].fichier === "autre/doc.md" && !c.chemins_resolus.length, `${r.j.verdict} ${JSON.stringify(c)}`);
});
check("T10 ROUGE→VERT : le nom nu doc.md se résout sur le seul reel/doc.md et le chemin vérifié est rendu ; reel/doc.md cité en entier se vérifie sans entrée de chemins_resolus ; un extrait faux dit sur quel fichier il a été cherché", () => {
  const nu = relire("codex", enJson({ defauts: [citeDoc("doc.md")] }), { fichiers: { "reel/doc.md": DOC_T10 } });
  ok(nu.j.verdict === "PASS" && nu.j.controle_extraits.verifies === 1 && JSON.stringify(nu.j.controle_extraits.chemins_resolus) === JSON.stringify([{ chemin: "defauts[0]", cite: "doc.md", verifie_sur: "reel/doc.md" }]), `${nu.j.verdict} ${JSON.stringify(nu.j.controle_extraits)}`);
  const entier = relire("codex", enJson({ defauts: [citeDoc("reel/doc.md")] }), { fichiers: { "reel/doc.md": DOC_T10 } });
  ok(entier.j.verdict === "PASS" && entier.j.controle_extraits.verifies === 1 && entier.j.controle_extraits.chemins_resolus.length === 0, `${entier.j.verdict} ${JSON.stringify(entier.j.controle_extraits)}`);
  const faux1 = relire("codex", enJson({ defauts: [citeDoc("reel/doc.md", "Une phrase inventée qui n'existe dans aucun fichier du dossier.")] }), { fichiers: { "reel/doc.md": DOC_T10 } });
  ok(faux1.j.controle_extraits.introuvables.length === 1 && faux1.j.controle_extraits.introuvables[0].verifie_sur === "reel/doc.md", JSON.stringify(faux1.j.controle_extraits.introuvables));
});

// ======================================================================================================================================
// V7 (campagne trio-1.14) — délai atteint (interfaces 2 et 3)
// ======================================================================================================================================
const TIMEOUT_AGY = { stdout: JSON.stringify({ status: "ERROR", response: "" }), stderr: "Error: print_timeout reached, the turn was stopped\n", code: 1 };
const DORT = { dort: 60000, delai: 2, env: { AGENT_TIERS_MARGE_S: "1" } };
check("V7 ROUGE : relire, Antigravity arrêté par son print_timeout → FAIL, statut « delai depasse », delai_atteint, delai_s et un motif « délai atteint » qui donne le remède (délai doublé)", () => {
  const r = relire("antigravity", null, { ...TIMEOUT_AGY, fichiers: { "note.md": NOTE_MD } });
  ok(r.j.verdict === "FAIL" && r.code === 1 && r.j.statut === "delai depasse" && r.j.delai_atteint === true && r.j.delai_s === 40, `${r.j.verdict} statut ${r.j.statut} delai_atteint ${r.j.delai_atteint} delai_s ${r.j.delai_s}`);
  ok(/délai atteint/.test(r.j.motif || "") && /relance avec --delai 80\b/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
});
check("V7 ROUGE : relire, Codex coupé par le lanceur au délai → FAIL « delai depasse » avec delai_atteint, delai_s et le remède dans le motif", () => {
  const r = relire("codex", enJson({ note: 1 }), { ...DORT, fichiers: { "note.md": NOTE_MD } });
  ok(r.j.verdict === "FAIL" && r.j.statut === "delai depasse" && r.j.delai_atteint === true && r.j.delai_s === 2 && /délai atteint/.test(r.j.motif || "") && /relance avec --delai 4\b/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.statut} ${r.j.delai_atteint} ${r.j.delai_s} ${r.j.motif}`);
});
check("V7 ROUGE : image, transcrire et concevoir au délai disent tous « délai atteint » et le remède, avec delai_atteint et statut « delai depasse » — FAIL sans livrable, PARTIEL avec", () => {
  const sansImage = geste("antigravity", "image", { ...TIMEOUT_AGY });
  const avecImage = geste("antigravity", "image", { ...TIMEOUT_AGY, ecrits: { "phare.png": png(16, 16) } });
  const sansTr = geste("antigravity", "transcrire", { ...TIMEOUT_AGY });
  const avecTr = geste("antigravity", "transcrire", { ...TIMEOUT_AGY, ecrits: { "transcript.json": JSON.stringify({ tours: [{ t: "00:00", locuteur: "A", texte: "Bonjour." }] }) } });
  const sansLiv = geste("codex", "concevoir", { ...DORT, env: { ...DORT.env, ...SANS_BANC } });
  const avecLiv = geste("codex", "concevoir", { ...DORT, ecrits: { "maquette.html": PAGE_OK }, env: { ...DORT.env, ...SANS_BANC } });
  for (const [nom, r, verdict, remede] of [["image sans fichier", sansImage, "FAIL", 80], ["image valide", avecImage, "PARTIEL", 80], ["transcrire sans fichier", sansTr, "FAIL", 80], ["transcrire lisible", avecTr, "PARTIEL", 80], ["concevoir sans livrable", sansLiv, "FAIL", 4], ["concevoir avec livrable", avecLiv, "PARTIEL", 4]]) {
    ok(r.j.verdict === verdict && r.j.statut === "delai depasse" && r.j.delai_atteint === true && /délai atteint/.test(r.j.motif || "") && new RegExp(`relance avec --delai ${remede}\\b`).test(r.j.motif || ""), `${nom} : ${r.j.verdict} ${r.j.statut} ${r.j.delai_atteint} ${r.j.motif}`);
  }
  ok(/image non livrée/.test(sansImage.j.motif) && /aucun transcript/.test(sansTr.j.motif), "la cause propre du geste reste dite à côté du délai");
});
check("V7 VERT (V3) : un geste qui finit dans le délai porte delai_s (délai accordé) et aucun delai_atteint ; --a-blanc porte aussi delai_s", () => {
  const r = relire("codex", enJson({ defauts: [{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }), { fichiers: { "vues.py": VUES_PY } });
  ok(r.j.verdict === "PASS" && r.j.delai_s === 40 && r.j.delai_atteint === undefined, `${r.j.verdict} ${r.j.delai_s} ${r.j.delai_atteint}`);
  const d = join(T, "dossier-v7-blanc"); mkdirSync(d); writeFileSync(join(d, "note.md"), NOTE_MD);
  const b = poste("v7-blanc")(SCRIPT, "concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--a-blanc");
  // Lot 2a du challenge ISTO (STR-2, changement 10) : le délai par défaut de concevoir passe de 600 à 900 s, en essai.
  ok(b.code === 0 && b.j.delai_s === 900, `a-blanc : ${b.j.verdict} ${b.j.delai_s}`);
});
check("V7 ROUGE (interface 3) : le FAIL d'un aveu d'erreur porte aveu_erreur: true ; une erreur à côté d'un constat vérifié n'en porte pas", () => {
  const a = relire("codex", enJson({ relecteur: "Codex", note_sur_100: 0, propositions: [], erreur: "sans commande" }), { fichiers: { "note.md": NOTE_MD } });
  ok(a.j.verdict === "FAIL" && a.code === 1 && a.j.aveu_erreur === true, `${a.j.verdict} aveu_erreur ${a.j.aveu_erreur}`);
  const b = relire("codex", enJson({ defauts: [{ fichier: "vues.py", ligne: 8, extrait: "return sum(valeurs)" }], erreur: "annexe illisible" }), { fichiers: { "vues.py": VUES_PY } });
  ok(b.j.verdict === "PASS" && b.j.aveu_erreur === undefined, `${b.j.verdict} ${b.j.aveu_erreur}`);
});

// ======================================================================================================================================
// V3 (campagne trio-1.14) — délai par défaut de relire selon la taille du dossier (interface 2)
// ======================================================================================================================================
const blancRelire = (nom, fichiers, plus = []) => {
  const d = join(T, `dossier-v3-${nom}`); mkdirSync(d);
  for (const [f, t] of Object.entries(fichiers)) writeFileSync(join(d, f), t);
  return poste(`v3-${nom}`)(SCRIPT, "relire", "--agent", "antigravity", "--dossier", d, "--consigne", C, "--a-blanc", ...plus);
};
const printTimeout = (r) => { const a = r.j.argv || []; const i = a.indexOf("--print-timeout"); return i >= 0 ? a[i + 1] : null; };
check("V3 ROUGE : le délai par défaut de relire vaut 400 s plus 1 s par 4 Ko du dossier (400 Ko → 500 s), borné à 1 800 s (6 Mo) ; --delai explicite prime ; delai_s le dit", () => {
  const ligne = "a".repeat(1023) + "\n";
  const moyen = blancRelire("moyen", { "gros.txt": ligne.repeat(400) });
  ok(moyen.code === 0 && printTimeout(moyen) === "500s" && moyen.j.delai_s === 500, `400 Ko : ${printTimeout(moyen)} ${moyen.j.delai_s} ${moyen.j.message || ""}`);
  // Lot 2a du challenge ISTO (contrainte C-2, changement 13) : un fichier de plus de 5 Mo ne part plus ; les 6 Mo du dossier tiennent donc en 2 fichiers de 3 Mo.
  const enorme = blancRelire("enorme", { "enorme-1.txt": ligne.repeat(3 * 1024), "enorme-2.txt": ligne.repeat(3 * 1024) });
  ok(enorme.code === 0 && printTimeout(enorme) === "1800s" && enorme.j.delai_s === 1800 && !enorme.j.retires_non_verifies, `6 Mo : ${printTimeout(enorme)} ${enorme.j.delai_s} ${JSON.stringify(enorme.j.retires_non_verifies)}`);
  const explicite = blancRelire("explicite", { "gros.txt": ligne.repeat(400) }, ["--delai", "45"]);
  ok(printTimeout(explicite) === "45s" && explicite.j.delai_s === 45, `--delai 45 : ${printTimeout(explicite)}`);
  const petit = blancRelire("petit", { "note.md": NOTE_MD });
  ok(printTimeout(petit) === "401s", `petit dossier : ${printTimeout(petit)}`);
});
// Lot 2a du challenge ISTO (STR-2, changement 10) : concevoir passe à 900 s par défaut, en essai (600 s jusqu'à la 1.21.0).
check("V3 VERT, mis à jour par le changement 10 : les autres gestes gardent leur délai par défaut (concevoir 900 s, transcrire 900 s, image 400 s)", () => {
  const d = join(T, "dossier-v3-autres"); mkdirSync(d); writeFileSync(join(d, "extrait.mp3"), "ID3 audio factice"); writeFileSync(join(d, "gros.txt"), "a".repeat(800 * 1024));
  const p = poste("v3-autres");
  ok(printTimeout(p(SCRIPT, "concevoir", "--agent", "antigravity", "--dossier", d, "--consigne", C, "--a-blanc")) === "900s", "concevoir");
  ok(printTimeout(p(SCRIPT, "transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3", "--a-blanc")) === "900s", "transcrire");
  ok(printTimeout(p(SCRIPT, "image", "--agent", "antigravity", "--dossier", d, "--prompt", "un phare", "--nom", "p.png", "--a-blanc")) === "400s", "image");
});

// ======================================================================================================================================
// V1 et V19 (campagne trio-1.14) — l'image récupérée chez Antigravity (interface 1)
// ======================================================================================================================================
check("V1 ROUGE (interface 1) : l'image qu'Antigravity laisse dans son dossier d'artefacts, récupérée par le lanceur sous --nom, entre dans fichiers_ecrits", () => {
  const r = imageAtelier("v1", { octets: png(64, 32) });
  ok(r.j.verdict === "PASS" && r.j.recuperation && r.j.recuperation.conversion === "copie", `${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.recuperation)}`);
  ok(Array.isArray(r.j.fichiers_ecrits) && r.j.fichiers_ecrits.join() === "phare.png", `fichiers_ecrits : ${JSON.stringify(r.j.fichiers_ecrits)}`);
});
check("V19 ROUGE : un dossier d'artefacts dont le chemin porte une espace (profil « Prénom Nom ») : chemin Windows nu, entre guillemets, ou en URI encodée → récupéré, PASS", () => {
  const formes = [
    ["nu", (c) => `Image enregistrée : ${c} (1024x1024, outil natif)`],
    ["guillemets", (c) => `Image écrite dans "${c}", 1024x1024.`],
    ["uri", (c) => `Voir [l'image](file:///${encodeURI(c.replace(/\\/g, "/"))}) générée.`],
  ];
  for (const [forme, citation] of formes) {
    const r = imageAtelier(`v19-${forme}`, { octets: png(64, 32), atelierNom: `atelier v19 ${forme} Prénom Nom`, citation });
    ok(r.j.verdict === "PASS" && r.code === 0 && r.j.recuperation && r.j.recuperation.conversion === "copie" && existsSync(join(r.d, "phare.png")), `${forme} : ${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.recuperation)}`);
  }
});
check("V19 ROUGE : une cible plus ancienne que le geste dans le dossier n'empêche plus la récupération : l'image du geste la remplace, PASS", () => {
  const r = imageAtelier("v19-ancienne", { octets: png(64, 32), cibleAncienne: true });
  ok(r.j.verdict === "PASS" && r.j.recuperation && r.j.controle.largeur === 64 && r.j.fichiers_ecrits.join() === "phare.png", `${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.recuperation)} ${JSON.stringify(r.j.controle)}`);
});
check("V19 ROUGE : même tolérance d'horloge (1 000 ms) au contrôle qu'à la récupération : un PNG daté de 900 ms avant le lancement de l'agent est écrit pendant le geste", () => {
  const r = IMG({ apres: `const v = new Date(Date.now() - 900); fs.utimesSync(path.join(d, "phare.png"), v, v);`, ecrits: { "phare.png": png(16, 16) } });
  ok(r.j.verdict === "PASS" && r.code === 0, `${r.j.verdict} ${r.j.motif}`);
});

// ======================================================================================================================================
// V26 et V2 (campagne trio-1.14) — PNG entier, fichiers écrits par empreinte (interface 1)
// ======================================================================================================================================
check("V26 ROUGE : un PNG tronqué juste après IHDR, au milieu de IDAT ou privé de IEND rend FAIL qui le dit ; un PNG entier passe", () => {
  const entier = png(64, 32);
  for (const [nom, contenu, motif] of [["après IHDR", entier.subarray(0, 33), /IEND absent/], ["dans IDAT", entier.subarray(0, 45), /tronqué/], ["sans IEND", entier.subarray(0, entier.length - 12), /IEND absent/]]) {
    const r = IMG({ ecrits: { "phare.png": contenu } });
    ok(r.j.verdict === "FAIL" && r.code === 1 && motif.test(r.j.motif || ""), `${nom} : ${r.j.verdict} ${r.j.motif}`);
  }
  const bon = IMG({ ecrits: { "phare.png": entier } });
  ok(bon.j.verdict === "PASS" && bon.j.controle.largeur === 64, `entier : ${bon.j.verdict} ${bon.j.motif}`);
});
const PAGE_ANCIENNE = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Gabarit</title></head><body><h1>À refondre</h1></body></html>';
check("V2 ROUGE : sans --livrables, une page de l'entrée réécrite en place par l'agent est un fichier écrit → PASS, fichiers_ecrits la nomme", () => {
  const r = concevoir({ fichiers: { "maquette.html": PAGE_ANCIENNE, "brief.md": "# Brief" }, ecrits: { "maquette.html": PAGE_OK } });
  ok(r.j.verdict === "PASS" && r.code === 0 && r.j.fichiers_ecrits.join() === "maquette.html", `${r.j.verdict} ${r.j.motif} ${JSON.stringify(r.j.fichiers_ecrits)}`);
});
check("V2 ROUGE : avec --livrables maquette.html, la page réécrite → PASS ; laissée intacte → FAIL (identique à l'entrée) ; à côté d'un autre livrable écrit → PARTIEL qui la nomme", () => {
  const a = concevoir({ fichiers: { "maquette.html": PAGE_ANCIENNE }, ecrits: { "maquette.html": PAGE_OK }, args: ["--livrables", "maquette.html"] });
  ok(a.j.verdict === "PASS" && a.code === 0, `réécrite : ${a.j.verdict} ${a.j.motif}`);
  const b = concevoir({ fichiers: { "maquette.html": PAGE_OK }, ecrits: {}, args: ["--livrables", "maquette.html"] });
  ok(b.j.verdict === "FAIL" && b.code === 1 && /identique/.test(b.j.motif || "") && (b.j.livrables_inchanges || []).join() === "maquette.html", `intacte : ${b.j.verdict} ${b.j.motif}`);
  const c = concevoir({ fichiers: { "maquette.html": PAGE_OK }, ecrits: { "DIRECTION.md": "# Direction" }, args: ["--livrables", "maquette.html,DIRECTION.md"] });
  ok(c.j.verdict === "PARTIEL" && c.code === 4 && c.j.livrables.join() === "DIRECTION.md" && (c.j.livrables_inchanges || []).join() === "maquette.html" && /identique/.test(c.j.motif || ""), `mixte : ${c.j.verdict} ${c.j.motif}`);
});
check("V2 VERT : une page réécrite avec le même contenu n'est pas écrite ; la table de correspondance posée par le lanceur n'entre jamais dans fichiers_ecrits", () => {
  const a = concevoir({ fichiers: { "maquette.html": PAGE_OK }, ecrits: { "maquette.html": PAGE_OK } });
  ok(a.j.verdict === "FAIL" && !a.j.fichiers_ecrits.length, `même contenu : ${a.j.verdict} ${JSON.stringify(a.j.fichiers_ecrits)}`);
  const f = join(T, "table-v2.txt"); writeFileSync(f, "f0001.py => app/vues.py\n");
  const b = relire("codex", enJson({ defauts: [{ fichier: "app/vues.py", ligne: 8, extrait: "return sum(valeurs)" }] }), { fichiers: { "f0001.py": VUES_PY }, args: ["--json", "--correspondance", f] });
  ok(b.j.verdict === "PASS" && !b.j.fichiers_ecrits.includes("CORRESPONDANCE-CHEMINS.txt"), `${b.j.verdict} ${JSON.stringify(b.j.fichiers_ecrits)}`);
});

// ======================================================================================================================================
// V5 et V20 (campagne trio-1.14) — oracles de design : planté n'est plus « aucun FAIL », racine du parc sans FORGE_ROOT, oracle sauté nommé
// ======================================================================================================================================
const fauxOracle = (nom, corps) => { const f = join(T, `oracle-${nom}.js`); writeFileSync(f, corps); return f; };
const PARC_VIDE = join(T, "parc-vide"); mkdirSync(PARC_VIDE, { recursive: true });
const avecVraisOracles = (nom, render) => geste("codex", "concevoir", { ecrits: { "maquette.html": PAGE_OK }, args: ["--livrables", "maquette.html"],
  env: { ...SANS_BANC, AGENT_TIERS_ORACLES_DESIGN: "1", AGENT_TIERS_RENDER_PAGE: render, FORGE_ROOT: PARC_VIDE, AGENT_TIERS_ORACLES_BORNE_S: "30" } });
check("V5 ROUGE : un render_page.py qui sort en 1 sans JSON (plantage) rend la page FAIL d'exécution et concevoir PARTIEL (code 4) ; le résumé dit planté", () => {
  const r = avecVraisOracles("plante-1", fauxOracle("plante-1", 'process.stderr.write("Traceback (most recent call last): boom\\n"); process.exit(1);'));
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /planté/.test(r.j.motif || "") && /render_page\.py/.test(r.j.motif || ""), `${r.j.verdict} ${r.j.motif}`);
  const p = r.j.oracles_design && r.j.oracles_design.resultats[0];
  ok(p && p.verdict === "FAIL" && p.oracles.render_page.plante === true, JSON.stringify(r.j.oracles_design));
  ok(/planté/.test((r.j.controle || {}).oracles_design || "") && !/aucun FAIL/.test((r.j.controle || {}).oracles_design || ""), JSON.stringify(r.j.controle));
});
check("V5 ROUGE→VERT : sortie illisible en code 0 et verdict au code incohérent (PASS en 3) → planté, PARTIEL ; verdict SKIP → sauté, PARTIEL (C18, avant PASS) qui le dit ; un FAIL en code 1 reste un FAIL de design", () => {
  const illisible = avecVraisOracles("illisible-0", fauxOracle("illisible-0", 'process.stdout.write("pas du json"); process.exit(0);'));
  ok(illisible.j.verdict === "PARTIEL" && /planté/.test(illisible.j.motif || ""), `illisible : ${illisible.j.verdict} ${illisible.j.motif}`);
  const incoherent = avecVraisOracles("incoherent", fauxOracle("incoherent", 'process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: {} })); process.exit(3);'));
  ok(incoherent.j.verdict === "PARTIEL" && /incohérent/.test(incoherent.j.motif || ""), `incohérent : ${incoherent.j.verdict} ${incoherent.j.motif}`);
  const saute = avecVraisOracles("saute", fauxOracle("saute", 'process.stdout.write(JSON.stringify({ verdict: "SKIP" })); process.exit(1);'));
  ok(saute.j.verdict === "PARTIEL" && /n'ont pas jugé/.test(saute.j.motif || "") && /sauté/.test(saute.j.controle.oracles_design || "") && /render_page\.py/.test(saute.j.controle.oracles_design || ""), `sauté : ${saute.j.verdict} ${JSON.stringify(saute.j.controle)}`);
  const design = avecVraisOracles("design", fauxOracle("design", 'process.stdout.write(JSON.stringify({ verdict: "FAIL", breakpoints: { "1280": { blocking: 2 } } })); process.exit(1);'));
  ok(design.j.verdict === "PARTIEL" && /rendent FAIL/.test(design.j.motif || "") && !/planté/.test(design.j.motif || "") && design.j.oracles_design.resultats[0].bloquants === 2, `design : ${design.j.verdict} ${design.j.motif}`);
});
// V20 : la fonction extraite du lanceur et jouée avec un faux emplacement de skill, comme recette-lancement.mjs le fait pour T18.
const sourceLanceur = readFileSync(SCRIPT, "utf8");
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
const jouerAvecSkill = (skill, env, dossierPages, pages) => {
  const garde = {};
  for (const [k, v] of Object.entries(env)) { garde[k] = process.env[k]; if (v === null) delete process.env[k]; else process.env[k] = v; }
  try {
    const f = new Function("spawnSync", "existsSync", "mkdtempSync", "rmSync", "join", "dirname", "tmpdir", "DOSSIER_SKILL", `${extraireFonction("jouerOraclesDesign")}\nreturn jouerOraclesDesign;`)(spawnSync, existsSync, mkdtempSync, rmSync, join, dirname, tmpdir, skill);
    return f(dossierPages, pages);
  } finally { for (const [k, v] of Object.entries(garde)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
};
check("V20 ROUGE : sans FORGE_ROOT, jouerOraclesDesign trouve run-oracles-design.mjs à la racine déduite du skill (<racine>/<dépôt>/.claude/skills/<skill>), et nomme l'oracle sauté", () => {
  const racine = join(T, "parc-v20"), skill = join(racine, "depot", ".claude", "skills", "delegue-a-codex-et-gemini");
  mkdirSync(skill, { recursive: true }); mkdirSync(join(racine, "digit-ai-forge-design", "oracles"), { recursive: true });
  writeFileSync(join(racine, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), 'process.stdout.write(JSON.stringify({ verdict: "PASS", oracles: [] })); process.exit(0);\n');
  const d = join(T, "pages-v20"); mkdirSync(d); writeFileSync(join(d, "maquette.html"), PAGE_OK);
  const o = jouerAvecSkill(skill, { FORGE_ROOT: null, AGENT_TIERS_ORACLES_DESIGN: "1", AGENT_TIERS_RENDER_PAGE: join(T, "render-absent.py") }, d, ["maquette.html"]);
  ok(o && o.joue === true && o.resultats[0].oracles.run_oracles_design && o.resultats[0].oracles.run_oracles_design.verdict === "PASS", JSON.stringify(o));
  ok(o.resultats[0].oracles.render_page && o.resultats[0].oracles.render_page.verdict === "SKIP" && /absent/.test(o.resultats[0].oracles.render_page.motif || ""), `render_page sauté non dit : ${JSON.stringify(o.resultats[0].oracles)}`);
  // Lot 2a du challenge ISTO (STR-2, changement 8) : un oracle absent laisse la page NON_JOUE, jamais PASS (avant : PASS dès qu'un oracle passait).
  ok(o.resultats[0].verdict === "NON_JOUE", JSON.stringify(o.resultats[0]));
});
check("V20 ROUGE : le résumé de concevoir nomme l'oracle sauté (run-oracles-design.mjs absent) à côté de celui qui a jugé", () => {
  const r = avecOracles("v20-resume", { joue: true, motif: "1 page(s) jugée(s)", resultats: [{ page: "maquette.html", verdict: "PASS", bloquants: 0, oracles: { render_page: { verdict: "PASS", bloquants: 0 }, run_oracles_design: { verdict: "SKIP", bloquants: null, motif: "absent (C:/parc/digit-ai-forge-design/oracles/run-oracles-design.mjs)" } } }] });
  const s = (r.j.controle || {}).oracles_design || "";
  ok(r.j.verdict === "PASS" && /aucun FAIL/.test(s) && /sauté/.test(s) && /run-oracles-design\.mjs/.test(s) && /render_page\.py/.test(s), `${r.j.verdict} ${s}`);
});

// Trio25 (C18) : les 3 causes d'un oracle de design qui n'a pas jugé la page (introuvable, rendu en SKIP, délai) rendent PARTIEL avec un motif qui nomme l'oracle et la cause, jamais PASS.
check("C18 ROUGE→VERT : une page qu'un oracle n'a pas jugée (introuvable, SKIP, délai de la borne par page) rend concevoir PARTIEL avec le motif lisible ; un oracle qui rend PASS des 2 côtés garde PASS", () => {
  const skip = avecOracles("c18-skip", { joue: true, resultats: [{ page: "maquette.html", verdict: "NON_JOUE", bloquants: 0, oracles: { render_page: { verdict: "PASS", bloquants: 0 }, run_oracles_design: { verdict: "SKIP", bloquants: null, motif: "oracle indisponible ou indéterminé (code 2)" } } }] });
  ok(skip.j.verdict === "PARTIEL" && skip.code === 4 && skip.j.oracles_design_verdict === "NON_JOUE" && /n'ont pas jugé maquette\.html \(run-oracles-design\.mjs sauté : oracle indisponible ou indéterminé \(code 2\)\)/.test(skip.j.motif || ""), `SKIP : ${skip.j.verdict} ${skip.j.motif}`);
  const absent = avecVraisOracles("c18-absent", join(T, "render-absent.py"));
  ok(absent.j.verdict === "PARTIEL" && absent.code === 4 && /n'ont pas été joués sur maquette\.html/.test(absent.j.motif || "") && /render_page\.py absent/.test(absent.j.motif || "") && /run-oracles-design\.mjs absent/.test(absent.j.motif || "") && absent.j.oracles_design_verdict === "NON_JOUE", `introuvables : ${absent.j.verdict} ${absent.j.motif}`);
  const unSeul = geste("codex", "concevoir", { ecrits: { "maquette.html": PAGE_OK }, args: ["--livrables", "maquette.html"], env: { ...SANS_BANC, AGENT_TIERS_ORACLES_DESIGN: "1", AGENT_TIERS_RENDER_PAGE: join(T, "render-absent.py"), FORGE_ROOT: PARC_PASS, AGENT_TIERS_ORACLES_BORNE_S: "30" } });
  ok(unSeul.j.verdict === "PARTIEL" && unSeul.code === 4 && /n'ont pas jugé maquette\.html \(render_page\.py sauté : absent/.test(unSeul.j.motif || ""), `un oracle introuvable : ${unSeul.j.verdict} ${unSeul.j.motif}`);
  const lent = fauxOracle("c18-lent", 'setTimeout(() => { process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: {} })); }, 6000);');
  const delai = geste("codex", "concevoir", { ecrits: { "maquette.html": PAGE_OK }, args: ["--livrables", "maquette.html"], env: { ...SANS_BANC, AGENT_TIERS_ORACLES_DESIGN: "1", AGENT_TIERS_RENDER_PAGE: lent, FORGE_ROOT: PARC_VIDE, AGENT_TIERS_ORACLES_BORNE_S: "1" } });
  ok(delai.j.verdict === "PARTIEL" && delai.code === 4 && /borne de 1 s dépassée/.test(delai.j.motif || "") && /la page n'est pas jugée/.test(delai.j.motif || ""), `délai : ${delai.j.verdict} ${delai.j.motif}`);
  const bon = avecOracles("c18-pass", { joue: true, resultats: [{ page: "maquette.html", verdict: "PASS", bloquants: 0, oracles: { render_page: { verdict: "PASS", bloquants: 0 }, run_oracles_design: { verdict: "PASS", bloquants: 0 } } }] });
  ok(bon.j.verdict === "PASS" && bon.code === 0 && bon.j.oracles_design_verdict === "PASS" && !/n'ont pas/.test(bon.j.motif || ""), `PASS : ${bon.j.verdict} ${bon.j.motif}`);
});

console.log(`verdicts : ${pass} PASS, ${fail} FAIL`);
try { rmSync(T, { recursive: true, force: true }); } catch { /* dossier temporaire : le système le nettoiera */ }
process.exit(fail ? 1 : 0);
