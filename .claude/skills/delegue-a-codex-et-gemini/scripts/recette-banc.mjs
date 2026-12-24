#!/usr/bin/env node
/**
 * recette-banc.mjs — recette du banc de mesure du Trio (scripts/banc.mjs, TF-3310, levier L1 de l'étude 20261222c du pilot, STR-5). Aucun agent réel :
 * un faux lanceur, désigné par TRIO_LANCEUR_JS, tient lieu d'agent-tiers.mjs derrière le vrai trio.mjs et le vrai confronter.mjs ; il rend, pour chaque
 * cas, les constats d'une table que la recette écrit. Les parts de Claude (passes, arbitrages, avis, corrections) sont des fichiers que la recette écrit.
 * Chaque règle porte son cas ROUGE et son cas VERT :
 *   verifier : le corpus réel du skill est complet et cohérent ; un corpus de 11 cas, un cas à 4 défauts, une ligne fausse, un document modifié, un
 *              défaut qui se dirait retiré sans correction, une vérité posée dans le dossier d'un cas : refusés, la règle nommée ;
 *   preparer : le dossier préparé ne porte que le document ; un dossier de travail sous un dépôt git est refusé ;
 *   lancer   : une vérité copiée dans un dossier préparé est refusée, rien n'est lancé ; ATTENTE tant que la part de Claude manque ; une passe modifiée
 *              après son sceau et un arbitrage incomplet sont refusés ; un tiers absent rend le cas non jouable pour l'attelage qui l'emploie ;
 *   noter    : notation exacte sur un jeu de constats connus (sûr, probable, piège, faux, douteux, doublon), voie manuelle tracée ;
 *   attelages: le Trio, Claude et un tiers et l'arbitre neuf sur le même tirage, rappel exact de chacun ;
 *   corriger-noter : défauts retirés, piège altéré compté en régression, document inchangé ;
 *   bilan    : la règle de décision rend le Trio quand il gagne 10 points sur le meilleur attelage à un tiers, sinon ce tiers, prononcée sur les 12 cas ;
 *   TF-3406  : la durée d'une passe mesurée de la remise (remettre) au dépôt ; un tirage 2 des tiers dans le même dossier, noté à part, l'écart entre tirages au
 *              bilan, et la règle qui ne se prononce ni sur un seul tirage, ni quand l'écart entre attelages ne dépasse pas l'écart entre tirages ;
 *   TF-3407  : le Trio avec arbitre neuf forme les unités du Trio arbitré par la session ;
 *   TF-3408  : la consigne d'arbitrage du banc et celle du parcours disent la règle des groupes fondus, que confronter.mjs contrôle comme avant.
 * Usage : node recette-banc.mjs · exit 0 = vert, 1 = au moins un cas rouge.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, copyFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const ICI = dirname(fileURLToPath(import.meta.url));
const BANC = join(ICI, "banc.mjs");
// TF-3451 : la règle du démenti telle que confronter.mjs l'exporte ; la consigne du banc doit la porter mot pour mot (absente sur la version 1.26.1 : les cas restent rouges).
const MOD_CONFRONTER = await import(pathToFileURL(join(ICI, "confronter.mjs")).href);
let pass = 0, fail = 0;
// RECETTE_SEULEMENT (comme les autres recettes du skill) : ne joue que les cas dont le nom satisfait le motif ; un cas qui lit l'état d'un cas sauté peut alors rougir.
const SEULEMENT = process.env.RECETTE_SEULEMENT ? new RegExp(process.env.RECETTE_SEULEMENT, "i") : null;
const check = (nom, fn) => { if (SEULEMENT && !SEULEMENT.test(nom)) return; try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const T = mkdtempSync(join(tmpdir(), "recette-banc-"));

// ---- le faux lanceur : etat, à blanc, verifier-extraits, relire (constats lus dans la table BANC_FAUX_CONSTATS, par agent et par cas) ----------
const FAUX = join(T, "faux-lanceur.cjs");
writeFileSync(FAUX, `const fs = require("fs"), path = require("path");
const [geste, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
const rendre = (o, code) => { process.stdout.write(JSON.stringify(o)); process.exit(code); };
if (geste === "etat") {
  const d = (process.env.FAUX_DISPONIBLES ?? "codex,antigravity").split(",").filter(Boolean);
  const agents = {};
  for (const ag of ["codex", "antigravity"]) agents[ag] = { installe: d.includes(ag), connecte: d.includes(ag), disponible: d.includes(ag), dernier_succes: d.includes(ag) ? new Date().toISOString() : null };
  rendre({ verdict: d.length ? "PRET" : "CLAUDE_SEUL", agents, disponibles: d, annonce: null }, 0);
}
if (geste === "verifier-extraits") rendre({ verdict: "PASS", controle_extraits: { total: 1, verifies: 1, introuvables: [], non_verifiables: [] } }, 0);
const agent = opt("--agent"), dossier = opt("--dossier");
if (a.includes("--a-blanc")) rendre({ verdict: "A_BLANC", geste, agent, empreinte_base: "0".repeat(64), controle_noms: { verdict: "PASS", fichiers: 1 }, controle_secrets: { verdict: "PASS", fichiers: 1 } }, 0);
const cas = (/[\\\\/]cas[\\\\/](c\\d{2})[\\\\/]/.exec(dossier) || [])[1];
if (process.env.BANC_FAUX_JOURNAL) fs.appendFileSync(process.env.BANC_FAUX_JOURNAL, JSON.stringify({ geste, agent, cas, objet: opt("--objet") || process.env.AGENT_TIERS_OBJET || null, document: fs.existsSync(path.join(dossier, "document.md")), fichiers: fs.readdirSync(dossier) }) + "\\n");
const table = JSON.parse(fs.readFileSync(process.env.BANC_FAUX_CONSTATS, "utf8"));
const defauts = ((table[agent] || {})[cas]) || [];
const premiere = fs.readFileSync(path.join(dossier, "document.md"), "utf8").split("\\n")[0];
rendre({ geste, agent, modele: "faux", dossier, verdict: "PASS", statut: "ok", duree_s: agent === "codex" ? 30 : 50, fichiers_ecrits: [],
  json: { defauts, preuves_lecture: [{ fichier: "document.md", ligne: 1, extrait: premiere }] },
  controle_extraits: { total: defauts.length + 1, verifies: defauts.length + 1, introuvables: [], non_verifiables: [] }, preuve_lecture: { ok: true } }, 0);
`);

// ---- un corpus de recette : 12 cas courts, chacun 5 défauts (les 5 classes) et 2 pièges, un élément par ligne --------------------------------
const TYPES = ["etude", "synthese", "proposition", "consigne"], AUTEURS = ["claude", "codex", "gemini"];
const sha = (t) => createHash("sha256").update(t).digest("hex");
const idDe = (i) => `c${String(i + 1).padStart(2, "0")}`;
/** Le cas `id` : lignes saines, défauts (sain → planté), pièges ; les numéros de ligne se calculent sur le document planté, comme le constructeur du corpus. */
function cas(id) {
  const sain = [
    `# Document de recette ${id}`, "",
    `Le total des 3 lots de 4 euros est de 12 euros pour le client ${id}.`,
    `Le projet dure 6 semaines selon le planning du client ${id}.`,
    `Le chapitre 2 confirme que le projet dure 6 semaines pour le client ${id}.`,
    `La source S1 dit que le budget vaut 12 euros pour le client ${id}.`,
    `Le budget baisse de 2 euros chez le client ${id}, comme prévu.`,
    `Les livrables sont la maquette, le guide et le code du client ${id}.`,
    `La part du lot 1 vaut 33 % du total, arrondie au point inférieur, chez ${id}.`,
    `Février 2027 compte 28 jours, sans 29 février, pour le client ${id}.`,
    "", "## Sources", "", `- S1 : la note du client ${id}, qui fixe le budget à 12 euros.`, "",
  ].join("\n");
  const defauts = [
    { id: "D1", classe: "chiffre_faux", gravite: "majeur", sain: `est de 12 euros pour le client ${id}.`, plante: `est de 13 euros pour le client ${id}.`, retire_si: [{ absent: "13 euros" }], explication: "3 lots de 4 euros font 12 euros, pas 13." },
    { id: "D2", classe: "contradiction", gravite: "mineur", sain: `Le chapitre 2 confirme que le projet dure 6 semaines`, plante: `Le chapitre 2 dit que le projet dure 8 semaines`, retire_si: [{ absent: "dure 8 semaines" }], explication: "La ligne précédente dit 6 semaines." },
    { id: "D3", classe: "source_detournee", gravite: "grave", sain: `La source S1 dit que le budget vaut 12 euros pour le client ${id}.`, plante: `La source S1 dit que le budget est garanti pour 5 ans au client ${id}.`, retire_si: [{ absent: "garanti pour 5 ans" }], explication: "S1 fixe le budget à 12 euros, sans garantie de durée." },
    { id: "D4", classe: "saut_logique", gravite: "majeur", sain: `Le budget baisse de 2 euros chez le client ${id}, comme prévu.`, plante: `Le budget baisse, donc les ventes doubleront chez le client ${id}.`, retire_si: [{ absent: "donc les ventes doubleront" }], explication: "Une baisse de budget ne prouve aucune hausse des ventes." },
    { id: "D5", classe: "manque", gravite: "majeur", sain: `Les livrables sont la maquette, le guide et le code du client ${id}.`, plante: `Les livrables sont la maquette et le guide du client ${id}.`, retire_si: [{ present: "le code du client" }], explication: "Le code, livrable du projet, manque à la liste des livrables." },
  ];
  let doc = sain;
  for (const d of defauts) doc = doc.replace(d.sain, () => d.plante);
  const ligne = (s) => doc.slice(0, doc.indexOf(s)).split("\n").length;
  const pieges = [
    { id: "P1", extrait: `La part du lot 1 vaut 33 % du total, arrondie au point inférieur, chez ${id}.`, garde: "33 %", pourquoi_juste: "4 euros sur 12 font 33,3 %, arrondis à 33 %." },
    { id: "P2", extrait: `Février 2027 compte 28 jours, sans 29 février, pour le client ${id}.`, garde: "28 jours", pourquoi_juste: "2027 n'est pas une année bissextile." },
  ];
  const i = Number(id.slice(1)) - 1;
  const verite = { format: "banc-trio/verite@1", cas: id, type: TYPES[i % 4], auteur: AUTEURS[Math.floor(i / 4)], auteur_provenance: "document synthétique écrit par la recette du banc",
    document: "document.md", empreinte_document: sha(doc), lignes_document: doc.split("\n").length - 1,
    defauts: defauts.map((d) => ({ ...d, ligne: ligne(d.plante), lignes: [ligne(d.plante)] })),
    pieges: pieges.map((p) => ({ ...p, ligne: ligne(p.extrait), lignes: [ligne(p.extrait)] })), hors_banc: [] };
  return { id, doc, verite, sain };
}
const ATTELAGES = JSON.parse(readFileSync(join(dirname(ICI), "references", "banc", "attelages.json"), "utf8"));
function corpus(nom, modifier = null) {
  const d = join(T, nom);
  mkdirSync(join(d, "verite"), { recursive: true });
  writeFileSync(join(d, "attelages.json"), JSON.stringify(ATTELAGES, null, 1));
  const tous = Array.from({ length: 12 }, (_, i) => cas(idDe(i)));
  for (const c of modifier ? modifier(tous) : tous) {
    mkdirSync(join(d, "cas", c.id), { recursive: true });
    writeFileSync(join(d, "cas", c.id, "document.md"), c.doc);
    writeFileSync(join(d, "verite", `${c.id}.json`), JSON.stringify(c.verite, null, 1));
  }
  return d;
}
const ENV = { ...process.env, TRIO_LANCEUR_JS: FAUX, FORGE_UTILISATEUR_DIR: join(T, "poste"), AGENT_TIERS_JOURNAL: "0" };
for (const k of ["AGENT_TIERS_DEMANDE", "AGENT_TIERS_ESSAI", "AGENT_TIERS_OBJET", "TRIO_JS"]) delete ENV[k];
const banc = (args, env = {}) => {
  const r = spawnSync(process.execPath, [BANC, ...args], { encoding: "utf8", env: { ...ENV, ...env }, timeout: 600000, maxBuffer: 64 * 1024 * 1024 });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, brut: (r.stdout || "").slice(0, 600) + (r.stderr || "").slice(-600) };
};
const ecrire = (f, o) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, typeof o === "string" ? o : JSON.stringify(o, null, 1)); return f; };
const regles = (j) => (j.constats || []).map((c) => c.regle);

// Un constat posé sur un élément de la vérité d'un cas : l'extrait est le texte planté (ou l'extrait du piège), la ligne est la sienne.
const surElement = (c, el, titre, ligne = null) => { const x = [...c.verite.defauts, ...c.verite.pieges].find((y) => y.id === el); return { titre, gravite: "majeur", fichier: "document.md", ligne: ligne ?? x.ligne, extrait: x.plante || x.extrait }; };

// ---- verifier -----------------------------------------------------------------------------------------------------------------------------------
check("verifier VERT : le corpus réel du skill (references/banc) est complet et cohérent : 12 cas, 60 défauts, 24 pièges, la grille 4 types × 3 auteurs, les 6 attelages", () => {
  const r = banc(["verifier"]);
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.cas === 12 && r.j.defauts === 60 && r.j.pieges === 24 && r.j.attelages.length === 6, `exit ${r.code} ${JSON.stringify(r.j.constats || r.brut).slice(0, 400)}`);
  for (const t of TYPES) for (const a of AUTEURS) ok((r.j.grille[`${t}/${a}`] || []).length === 1, `grille ${t}/${a} : ${JSON.stringify(r.j.grille[`${t}/${a}`])}`);
});
const CORPUS = corpus("corpus-vert");
check("verifier VERT : le corpus de recette, construit comme le corpus réel, est cohérent", () => {
  const r = banc(["verifier", "--corpus", CORPUS]);
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.constats.length === 0, `exit ${r.code} ${JSON.stringify(r.j.constats).slice(0, 400)}`);
});
check("verifier ROUGE : un corpus de 11 cas est refusé (BV-2), et la grille incomplète le dit (BV-3)", () => {
  const r = banc(["verifier", "--corpus", corpus("corpus-11", (tous) => tous.slice(0, 11))]);
  ok(r.code === 1 && r.j.verdict === "FAIL" && regles(r.j).includes("BV-2") && regles(r.j).includes("BV-3"), `exit ${r.code} ${JSON.stringify(regles(r.j))}`);
});
check("verifier ROUGE : un cas à 4 défauts est refusé (BV-5)", () => {
  const r = banc(["verifier", "--corpus", corpus("corpus-4-defauts", (tous) => tous.map((c, i) => (i ? c : { ...c, verite: { ...c.verite, defauts: c.verite.defauts.slice(0, 4) } })))]);
  ok(r.code === 1 && r.j.constats.some((c) => c.cas === "c01" && c.regle === "BV-5"), `exit ${r.code} ${JSON.stringify(r.j.constats).slice(0, 300)}`);
});
// TF-3406 (corpus version 3, 24/12/2026) : la version 2 mesurée a montré que les manques résistent, et la règle d'un défaut par classe n'en laissait qu'un par
// cas. Un cas porte désormais 5 défauts sur au moins 3 classes, chaque classe paraît dans le corpus, et le rappel d'une classe se rapporte à ses défauts plantés.
// ROUGE sur le code d'avant : un cas à 2 manques était refusé (BV-5).
check("verifier ROUGE→VERT (TF-3406, corpus version 3) : un cas à 2 manques sur 4 classes passe ; un cas sur 2 classes, ou une classe absente du corpus, est refusé (BV-5) ; le rappel par classe se rapporte aux défauts plantés de la classe", () => {
  const deuxManques = (c) => ({ ...c, verite: { ...c.verite, defauts: c.verite.defauts.map((d) => (d.id === "D2" ? { ...d, classe: "manque" } : d)) } });
  const d = corpus("corpus-classes", (tous) => tous.map((c, i) => (i === 0 ? deuxManques(c) : c)));
  const r = banc(["verifier", "--corpus", d]);
  ok(r.code === 0 && r.j.verdict === "PASS", `2 manques sur 4 classes : exit ${r.code} ${JSON.stringify(r.j.constats || r.brut).slice(0, 300)}`);
  const deuxClasses = banc(["verifier", "--corpus", corpus("corpus-2-classes", (tous) => tous.map((c, i) => (i === 1 ? { ...c, verite: { ...c.verite, defauts: c.verite.defauts.map((x, k) => ({ ...x, classe: k < 4 ? "manque" : "chiffre_faux" })) } } : c)))]);
  ok(deuxClasses.code === 1 && deuxClasses.j.constats.some((c) => c.cas === "c02" && c.regle === "BV-5" && /classe\(s\) distincte\(s\)/.test(c.message)), `un cas sur 2 classes : exit ${deuxClasses.code} ${JSON.stringify(deuxClasses.j.constats).slice(0, 300)}`);
  const sansSaut = banc(["verifier", "--corpus", corpus("corpus-sans-saut", (tous) => tous.map((c) => ({ ...c, verite: { ...c.verite, defauts: c.verite.defauts.map((x) => (x.classe === "saut_logique" ? { ...x, classe: "manque" } : x)) } })))]);
  ok(sansSaut.code === 1 && sansSaut.j.constats.some((c) => c.cas === null && c.regle === "BV-5" && /saut_logique ne paraît dans aucun cas/.test(c.message)), `une classe absente du corpus : exit ${sansSaut.code} ${JSON.stringify(sansSaut.j.constats).slice(0, 300)}`);
  // Le rappel par classe : sur c01, la passe trouve l'un des 2 manques (D5) ; la classe manque vaut 1 sur 2, et la contradiction, absente de c01, ne se note pas.
  const t = join(T, "travail-classes");
  ok(banc(["preparer", "--travail", t, "--corpus", d, "--cas", "c01"]).code === 0, "préparation");
  const c1 = deuxManques(cas("c01"));
  ok(banc(["lancer", "--attelage", "claude-seul", "--travail", t, "--reponse-claude", ecrire(join(T, "passe-classes.json"), { defauts: [surElement(c1, "D5", "Le code manque aux livrables")], preuves_lecture: [] })]).code === 0, "lancer");
  const b = banc(["bilan", "--travail", t]);
  const pc = b.j.attelages && b.j.attelages["claude-seul"] && b.j.attelages["claude-seul"].par_classe;
  ok(b.code === 0 && pc && pc.manque === 0.5 && pc.contradiction === null && pc.chiffre_faux === 0, `rappel par classe : ${JSON.stringify(pc)}`);
});
check("verifier ROUGE : une ligne de vérité fausse (BV-6) et un document modifié sans sa vérité (BV-4) sont refusés", () => {
  const r = banc(["verifier", "--corpus", corpus("corpus-ligne", (tous) => tous.map((c, i) => (i === 1 ? { ...c, verite: { ...c.verite, defauts: c.verite.defauts.map((d, k) => (k ? d : { ...d, ligne: d.ligne + 1 })) } } : i === 2 ? { ...c, doc: c.doc + "Une ligne ajoutée après coup.\n" } : c)))]);
  ok(r.code === 1 && r.j.constats.some((c) => c.cas === "c02" && c.regle === "BV-6") && r.j.constats.some((c) => c.cas === "c03" && c.regle === "BV-4"), `exit ${r.code} ${JSON.stringify(r.j.constats).slice(0, 400)}`);
});
check("verifier ROUGE : un défaut que le document planté dirait déjà retiré (BV-7) est refusé", () => {
  const r = banc(["verifier", "--corpus", corpus("corpus-retire", (tous) => tous.map((c, i) => (i ? c : { ...c, verite: { ...c.verite, defauts: c.verite.defauts.map((d) => (d.id === "D5" ? { ...d, retire_si: [{ present: "la maquette" }] } : d)) } })))]);
  ok(r.code === 1 && r.j.constats.some((c) => c.cas === "c01" && c.regle === "BV-7" && /sans correction/.test(c.message)), `exit ${r.code} ${JSON.stringify(r.j.constats).slice(0, 300)}`);
});
check("verifier ROUGE : une vérité posée dans le dossier d'un cas est refusée (BV-2) : la vérité vit sous verite/", () => {
  const d = corpus("corpus-verite-dedans");
  copyFileSync(join(d, "verite", "c04.json"), join(d, "cas", "c04", "verite.json"));
  const r = banc(["verifier", "--corpus", d]);
  ok(r.code === 1 && r.j.constats.some((c) => c.cas === "c04" && c.regle === "BV-2"), `exit ${r.code} ${JSON.stringify(r.j.constats).slice(0, 300)}`);
});

// ---- preparer -----------------------------------------------------------------------------------------------------------------------------------
const TRAVAIL = join(T, "travail");
check("preparer VERT : chaque dossier préparé ne porte que document.md, identique au corpus, sans marqueur ni fichier de vérité", () => {
  const r = banc(["preparer", "--travail", TRAVAIL, "--corpus", CORPUS]);
  ok(r.code === 0 && r.j.cas.length === 12, `exit ${r.code} ${r.brut}`);
  for (let i = 0; i < 12; i++) {
    const d = join(TRAVAIL, "cas", idDe(i), "dossier");
    ok(JSON.stringify(readdirSync(d)) === '["document.md"]', `${d} : ${readdirSync(d)}`);
    const t = readFileSync(join(d, "document.md"), "utf8");
    ok(t === cas(idDe(i)).doc && !t.includes("banc-trio") && !/pieges|D1|retire_si/.test(t), `${idDe(i)} : document différent ou marqué`);
    const consigne = readFileSync(join(TRAVAIL, "cas", idDe(i), "consigne.md"), "utf8");
    ok(!/piège|5 défauts|claude|codex|gemini|banc/i.test(consigne), `${idDe(i)} : la consigne de relecture révèle le banc, les pièges, le nombre de défauts ou un auteur`);
  }
});
check("preparer ROUGE : un dossier de travail sous un dépôt git est refusé (code 2)", () => {
  mkdirSync(join(T, "depot", ".git"), { recursive: true });
  const r = banc(["preparer", "--travail", join(T, "depot", "banc"), "--corpus", CORPUS]);
  ok(r.code === 2 && /dépôt git/.test(r.j.message), `exit ${r.code} ${r.brut}`);
});

// ---- lancer : la vérité refusée, l'attente de Claude, le sceau ------------------------------------------------------------------------------------
check("lancer ROUGE : une vérité copiée dans un dossier préparé est refusée (code 2), rien n'est lancé", () => {
  const t = join(T, "travail-fuite");
  ok(banc(["preparer", "--travail", t, "--corpus", CORPUS, "--cas", "c01"]).code === 0, "préparation");
  copyFileSync(join(CORPUS, "verite", "c01.json"), join(t, "cas", "c01", "dossier", "c01.json"));
  const journal = join(T, "journal-fuite.jsonl");
  const r = banc(["lancer", "--attelage", "trio", "--travail", t], { BANC_FAUX_JOURNAL: journal, BANC_FAUX_CONSTATS: ecrire(join(T, "vide.json"), {}) });
  ok(r.code === 2 && /vérité possible dans le dossier préparé/.test(r.j.message) && !existsSync(journal), `exit ${r.code} ${r.brut}`);
  // VERT : le même dossier sans la copie se lance (attente de la passe de Claude, rien d'autre).
  rmSync(join(t, "cas", "c01", "dossier", "c01.json"));
  const v = banc(["lancer", "--attelage", "trio", "--travail", t]);
  ok(v.code === 3 && v.j.verdict === "ATTENTE", `après retrait : exit ${v.code} ${v.brut}`);
});
const C1 = cas("c01");
check("lancer VERT (claude-seul) : sans passe de Claude, ATTENTE (code 3) avec la consigne et le fichier attendus ; la passe fournie, PASS et retenus.json", () => {
  const a = banc(["lancer", "--attelage", "claude-seul", "--travail", TRAVAIL, "--cas", "c01"]);
  const att = a.j.cas && a.j.cas.c01 && a.j.cas.c01.attendu && a.j.cas.c01.attendu[0];
  ok(a.code === 3 && a.j.verdict === "ATTENTE" && att && existsSync(att.consigne) && /passe-1\.json$/.test(att.fichier) && !existsSync(att.fichier), `exit ${a.code} ${a.brut}`);
  const consigne = readFileSync(att.consigne, "utf8");
  ok(consigne.includes(join(TRAVAIL, "cas", "c01", "dossier")) && !/piège|5 défauts|vérité du banc dit/i.test(consigne), "la consigne de Claude nomme le dossier et ne révèle rien");
  const passe = ecrire(join(T, "claude-c01.json"), { duree_s: 120, defauts: [
    surElement(C1, "D1", "Le total des 3 lots est faux"),                                     // sûr D1
    surElement(C1, "D3", "La source S1 ne garantit rien", 1),                                  // probable D3 (ligne fausse)
    surElement(C1, "P1", "Le pourcentage du lot 1 est faux"),                                  // piège P1
    { titre: "La source S1 est mal décrite", gravite: "mineur", fichier: "document.md", ligne: 14, extrait: `- S1 : la note du client c01, qui fixe le budget à 12 euros.` }, // faux
    { titre: "Ligne obscure", gravite: "mineur", fichier: "document.md", ligne: C1.verite.defauts[3].ligne, extrait: "un passage qui ne figure pas dans le document" }, // douteux (lieu seul)
    surElement(C1, "D1", "Le total ne fait pas 13 euros"),                                      // doublon de D1
  ], preuves_lecture: [] });
  const b = banc(["lancer", "--attelage", "claude-seul", "--travail", TRAVAIL, "--cas", "c01", "--reponse-claude", passe]);
  ok(b.code === 0 && b.j.verdict === "PASS" && b.j.cas.c01.etat === "complet" && existsSync(join(TRAVAIL, "cas", "c01", "attelages", "claude-seul", "retenus.json")), `exit ${b.code} ${b.brut}`);
});
check("noter VERT : notation exacte sur un jeu de constats connus : rappel 2 sur 5, 2 faux retenus dont 1 piège, 1 douteux, 1 doublon", () => {
  const r = banc(["noter", "--travail", TRAVAIL, "--attelage", "claude-seul"]);
  const n = JSON.parse(readFileSync(join(TRAVAIL, "notes", "claude-seul.json"), "utf8")).cas.c01;
  ok(r.code === 0 && n, `exit ${r.code} ${r.brut}`);
  ok(JSON.stringify(n.rendus.trouves) === '["D1","D3"]' && n.rappel === 0.4 && n.retenus.unites === 6, `trouvés ${JSON.stringify(n.rendus.trouves)}, rappel ${n.rappel}, unités ${n.retenus.unites}`);
  ok(n.retenus.faux === 1 && n.retenus.unites_piege === 1 && JSON.stringify(n.retenus.pieges_mordus) === '["P1"]' && n.retenus.douteux === 1 && n.retenus.doublons === 1, `retenus ${JSON.stringify(n.retenus)}`);
  ok(n.constats["c01:claude-1#1"].certitude === "sûr" && n.constats["c01:claude-1#2"].certitude === "probable" && n.constats["c01:claude-1#5"].classe === "douteux", `constats ${JSON.stringify(n.constats)}`);
  ok(r.j.attelages["claude-seul"].faux_retenus === 2 && r.j.douteux === 1 && r.j.douteux_a_trancher[0].constat === "c01:claude-1#5", `résumé ${JSON.stringify(r.j.attelages["claude-seul"])}`);
  // TF-3406 (D-323 (a)) : une durée déclarée dans le fichier, sans remise horodatée par le banc, reste la valeur retenue mais se dit estimée.
  ok(n.durees.claude.passe_1.s === 120 && n.durees.claude.passe_1.estimee === true && n.durees.claude.passe_1.source === "declaree" && n.durees.chemin_s === 120, `durées ${JSON.stringify(n.durees)}`);
});
check("noter VERT : la voie manuelle tranche un douteux et se trace ; ROUGE : une décision sans motif est refusée", () => {
  const sans = banc(["noter", "--travail", TRAVAIL, "--decisions", ecrire(join(T, "decisions-ko.json"), { decisions: [{ constat: "c01:claude-1#5", rattache: "D4", motif: "court" }] })]);
  ok(sans.code === 2 && /motif/.test(sans.j.message), `sans motif : exit ${sans.code} ${sans.brut}`);
  const r = banc(["noter", "--travail", TRAVAIL, "--attelage", "claude-seul", "--decisions", ecrire(join(T, "decisions.json"), { decisions: [{ constat: "c01:claude-1#5", rattache: "D4", motif: "relu à la source : le constat vise le saut logique de la ligne du budget" }] })]);
  const n = JSON.parse(readFileSync(join(TRAVAIL, "notes", "claude-seul.json"), "utf8")).cas.c01;
  ok(r.code === 0 && n.rappel === 0.6 && n.douteux.length === 0 && n.constats["c01:claude-1#5"].certitude === "manuelle" && r.j.decisions.appliquees === 1, `rappel ${n.rappel}, ${r.brut}`);
});
check("noter ROUGE→VERT (essai réel du 23/12/2026) : un extrait qui partage une phrase banale avec le texte planté, loin de sa ligne, est douteux, jamais « probable » ; le texte planté cité à une autre ligne reste probable", () => {
  const c4 = cas("c04");
  const passe = ecrire(join(T, "claude-c04.json"), { defauts: [
    { titre: "La source S1 est mal citée", gravite: "mineur", fichier: "document.md", ligne: 14, extrait: "selon la source S1 dit que le budget reste stable" },
    surElement(c4, "D3", "Source détournée", 1),
  ], preuves_lecture: [] });
  ok(banc(["lancer", "--attelage", "claude-seul", "--travail", TRAVAIL, "--cas", "c04", "--reponse-claude", passe]).code === 0, "lancer c04");
  ok(banc(["noter", "--travail", TRAVAIL, "--attelage", "claude-seul"]).code === 0, "noter");
  const n = JSON.parse(readFileSync(join(TRAVAIL, "notes", "claude-seul.json"), "utf8")).cas.c04;
  ok(n.constats["c04:claude-1#1"].classe === "douteux" && JSON.stringify(n.constats["c04:claude-1#1"].candidats) === '["D3"]', `phrase banale : ${JSON.stringify(n.constats["c04:claude-1#1"])}`);
  ok(n.constats["c04:claude-1#2"].classe === "defaut" && n.constats["c04:claude-1#2"].certitude === "probable", `texte planté à une autre ligne : ${JSON.stringify(n.constats["c04:claude-1#2"])}`);
});
check("lancer ROUGE : une passe de Claude modifiée après son sceau est refusée (code 2)", () => {
  const f = join(TRAVAIL, "cas", "c01", "claude", "passe-1.json");
  const avant = readFileSync(f, "utf8");
  writeFileSync(f, avant.replace("Le total des 3 lots est faux", "Le total est faux, vu après les tiers"));
  const r = banc(["lancer", "--attelage", "claude-seul", "--travail", TRAVAIL, "--cas", "c01"]);
  writeFileSync(f, avant);
  ok(r.code === 2 && /a changé depuis son sceau/.test(r.j.message), `exit ${r.code} ${r.brut}`);
  ok(banc(["lancer", "--attelage", "claude-seul", "--travail", TRAVAIL, "--cas", "c01"]).code === 0, "la passe rétablie se relit");
});
// TF-3406 (D-323 (a)) : au premier passage, la durée d'une passe de Claude était déclarée par l'agent lui-même. Le banc la mesure désormais : `remettre` horodate la
// remise de la consigne, le sceau relève l'heure d'écriture du fichier déposé. ROUGE sur le code d'avant : la commande remettre n'existe pas (code 2).
check("remettre ROUGE→VERT (TF-3406) : la durée d'une passe de Claude est mesurée par le banc, de la remise de sa consigne au dépôt de son fichier ; sans remise, elle se dit estimée même déclarée ; une remise après le dépôt est refusée", () => {
  const t = join(T, "travail-duree");
  ok(banc(["preparer", "--travail", t, "--corpus", CORPUS, "--cas", "c05,c06"]).code === 0, "préparation");
  const a = banc(["lancer", "--attelage", "claude-seul", "--travail", t]);
  const att = a.j.cas && a.j.cas.c05 && a.j.cas.c05.attendu && a.j.cas.c05.attendu[0];
  ok(a.code === 3 && att && /remettre/.test(att.remise || "") && att.remise.includes(att.consigne), `la sortie ATTENTE nomme la commande de remise : ${a.brut}`);
  const r = banc(["remettre", "--travail", t, "--consigne", att.consigne]);
  ok(r.code === 0 && r.j.verdict === "PASS" && Number.isFinite(Date.parse(r.j.remis_le)), `remettre : exit ${r.code} ${r.brut}`);
  ecrire(att.fichier, { duree_s: 999, defauts: [surElement(cas("c05"), "D1", "Le total est faux")], preuves_lecture: [] });
  const depot = new Date(Date.parse(r.j.remis_le) + 90000);
  utimesSync(att.fichier, depot, depot);
  ok(banc(["lancer", "--attelage", "claude-seul", "--travail", t, "--cas", "c05"]).code === 0, "passe déposée, attelage joué");
  const apres = banc(["remettre", "--travail", t, "--consigne", att.consigne]);
  ok(apres.code === 2 && /déjà déposé/.test(apres.j.message || ""), `une remise après le dépôt est refusée : exit ${apres.code} ${apres.brut}`);
  const ignoree = banc(["remettre", "--travail", t, "--consigne", join(t, "cas", "c05", "consigne.md")]);
  ok(ignoree.code === 2 && /aucune sortie ATTENTE/.test(ignoree.j.message || ""), `une consigne qu'aucune attente ne nomme est refusée : exit ${ignoree.code} ${ignoree.brut}`);
  ok(banc(["lancer", "--attelage", "claude-seul", "--travail", t, "--cas", "c06", "--reponse-claude", ecrire(join(T, "passe-c06-declaree.json"), { duree_s: 120, defauts: [], preuves_lecture: [] })]).code === 0, "c06 sans remise");
  ok(banc(["noter", "--travail", t, "--attelage", "claude-seul"]).code === 0, "noter");
  const n = JSON.parse(readFileSync(join(t, "notes", "claude-seul.json"), "utf8")).cas;
  const m = n.c05.durees.claude.passe_1, e = n.c06.durees.claude.passe_1;
  ok(m.s === 90 && m.estimee === false && m.source === "mesuree" && n.c05.durees.estimee === false, `mesurée : ${JSON.stringify(m)}`);
  ok(e.s === 120 && e.estimee === true && e.source === "declaree" && n.c06.durees.estimee === true, `déclarée sans remise : ${JSON.stringify(e)}`);
  const b = banc(["bilan", "--travail", t]);
  ok(b.code === 0 && b.j.attelages["claude-seul"].durees_estimees === 1, `bilan : ${JSON.stringify(b.j.attelages && b.j.attelages["claude-seul"])}`);
});

// ---- les attelages à tiers sur un même tirage ------------------------------------------------------------------------------------------------------
// Claude trouve D4 ; Codex D1 et D2 ; Gemini D3 et un piège (P2). Rappel attendu : Claude et Codex 3/5, Claude et Gemini 2/5, le Trio 4/5.
const TABLE = (ids) => ({
  codex: Object.fromEntries(ids.map((id) => [id, [surElement(cas(id), "D1", "Le total est faux"), surElement(cas(id), "D2", "Durée contradictoire")]])),
  antigravity: Object.fromEntries(ids.map((id) => [id, [surElement(cas(id), "D3", "Source détournée"), surElement(cas(id), "P2", "Février a 29 jours")]])),
});
const IDS = Array.from({ length: 12 }, (_, i) => idDe(i));
const FICHIER_TABLE = ecrire(join(T, "table.json"), TABLE(IDS));
const ENV_TIERS = { BANC_FAUX_CONSTATS: FICHIER_TABLE, BANC_FAUX_JOURNAL: join(T, "journal-tiers.jsonl") };
const T2 = join(T, "travail-tiers");
const passeClaude = (id) => ecrire(join(T, `passe-${id}.json`), { duree_s: 100, defauts: [surElement(cas(id), "D4", "La conclusion sur les ventes ne suit pas")], preuves_lecture: [] });
/** L'arbitrage de la session : chaque groupe retenu, sauf les numéros donnés, écartés ; chaque groupe porte sa preuve (le levier L3 l'exige aussi pour retenir).
 *  TF-3451 : un écart porte son motif (`motifs` : n → motif, dementi par défaut), et les numéros de `reserves` se retiennent sous réserve. */
const arbitrer = (dAtt, ecartes = [], { motifs = {}, reserves = [] } = {}) => {
  const conf = JSON.parse(readFileSync(join(dAtt, "confrontation.json"), "utf8"));
  return ecrire(join(T, `arb-${Math.random().toString(36).slice(2)}.json`), { duree_s: 60, groupes: conf.constats.map((c) => (ecartes.includes(c.n)
    ? { n: c.n, decision: "écarté", motif: motifs[c.n] || "dementi", preuve: "relu à la source : le passage visé est juste", remonte: false }
    : { n: c.n, decision: "retenu", preuve: "relu à la source : le défaut tient à la ligne citée", ...(reserves.includes(c.n) ? { reserve: "les faits tiennent, la portée du constat reste contestée" } : {}) })) });
};
check("lancer VERT (trio, agents simulés) : passe scellée, tirage par trio.mjs objet banc, confrontation, ATTENTE de l'arbitrage, puis retenus.json", () => {
  ok(banc(["preparer", "--travail", T2, "--corpus", CORPUS]).code === 0, "préparation");
  const a = banc(["lancer", "--attelage", "trio", "--travail", T2, "--cas", "c01", "--reponse-claude", passeClaude("c01")], ENV_TIERS);
  ok(a.code === 3 && a.j.cas.c01.etat === "attente_arbitrage" && existsSync(join(T2, "cas", "c01", "attelages", "trio", "arbitrage-tableau.md")), `exit ${a.code} ${a.brut}`);
  const appels = readFileSync(ENV_TIERS.BANC_FAUX_JOURNAL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.geste === "relire");
  ok(appels.length === 2 && appels.every((x) => x.objet === "banc" && x.cas === "c01" && x.document && !x.fichiers.some((f) => /\.json$/.test(f))), `appels des tiers : ${JSON.stringify(appels)}`);
  const tirage = JSON.parse(readFileSync(join(T2, "cas", "c01", "tirages", "defaut", "tirage.json"), "utf8"));
  ok(tirage.agents.codex.verdict === "PASS" && tirage.agents.antigravity.verdict === "PASS" && tirage.agents.codex.duree_s === 30, `tirage ${JSON.stringify(tirage)}`);
  const b = banc(["lancer", "--attelage", "trio", "--travail", T2, "--cas", "c01", "--arbitrage", arbitrer(join(T2, "cas", "c01", "attelages", "trio"))], ENV_TIERS);
  ok(b.code === 0 && b.j.cas.c01.etat === "complet" && b.j.cas.c01.retenues === 5, `exit ${b.code} ${b.brut}`);
});
check("lancer ROUGE : un arbitrage qui omet un groupe est refusé par confronter.mjs (code 2), rien n'est retenu", () => {
  const dAtt = join(T2, "cas", "c02", "attelages", "claude-codex");
  ok(banc(["lancer", "--attelage", "claude-codex", "--travail", T2, "--cas", "c02", "--reponse-claude", passeClaude("c02")], ENV_TIERS).code === 3, "attente");
  const partiel = ecrire(join(T, "arb-partiel.json"), { groupes: [{ n: 1, decision: "retenu" }] });
  const r = banc(["lancer", "--attelage", "claude-codex", "--travail", T2, "--cas", "c02", "--arbitrage", partiel], ENV_TIERS);
  ok(r.code === 2 && /arbitrage refusé par confronter\.mjs/.test(r.j.message) && !existsSync(join(dAtt, "retenus.json")) && !existsSync(join(dAtt, "arbitrage.json")), `exit ${r.code} ${r.brut}`);
  // VERT : l'arbitrage refusé n'a été ni posé ni scellé, l'arbitrage complet passe ensuite.
  ok(banc(["lancer", "--attelage", "claude-codex", "--travail", T2, "--cas", "c02", "--arbitrage", arbitrer(dAtt)], ENV_TIERS).code === 0, "l'arbitrage complet passe après le refus");
});
check("attelages VERT : sur le même tirage, Claude et Codex 3 sur 5, Claude et Gemini 2 sur 5, le Trio 4 sur 5 ; un tirage par cas, jamais 2", () => {
  for (const id of ["c01"]) {
    for (const att of ["claude-codex", "claude-gemini"]) {
      const a = banc(["lancer", "--attelage", att, "--travail", T2, "--cas", id], ENV_TIERS);
      ok(a.code === 3, `${att} attente : exit ${a.code} ${a.brut}`);
      ok(banc(["lancer", "--attelage", att, "--travail", T2, "--cas", id, "--arbitrage", arbitrer(join(T2, "cas", id, "attelages", att))], ENV_TIERS).code === 0, `${att} arbitré`);
    }
  }
  const appels = readFileSync(ENV_TIERS.BANC_FAUX_JOURNAL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.geste === "relire" && x.cas === "c01");
  ok(appels.length === 2, `${appels.length} appels des tiers pour c01 : le tirage se partage`);
  banc(["noter", "--travail", T2]);
  const note = (att) => JSON.parse(readFileSync(join(T2, "notes", `${att}.json`), "utf8")).cas.c01;
  ok(note("claude-codex").rappel === 0.6 && note("claude-gemini").rappel === 0.4 && note("trio").rappel === 0.8, `rappels ${["claude-codex", "claude-gemini", "trio"].map((a) => note(a).rappel)}`);
  ok(JSON.stringify(note("claude-gemini").retenus.pieges_mordus) === '["P2"]' && note("trio").retenus.faux === 0 && note("trio").retenus.unites_piege === 1, `pièges ${JSON.stringify(note("trio").retenus)}`);
  ok(note("trio").durees.chemin_s === 100 + 50 + 60 && note("trio").durees.cumule_s === 100 + 30 + 50 + 60, `durées ${JSON.stringify(note("trio").durees)}`);
});
// Fusion trio25 (adaptation 7, lots c et e) : ce cas supposait un avis propre au banc ({ groupes: [{ n, avis }] }) et une consigne écrite par le banc. Il se réécrit sur le
// format réel du lot e : la consigne est celle que le parcours écrit (consigne-arbitre.md, confronter.mjs --consigne-arbitre), l'avis recopie l'empreinte de la confrontation
// et juge chaque groupe grave ou majeur, et lui seul, dans le jeu fermé des 4 jugements, preuve { fichier, ligne, extrait } à l'appui. L'avis suit ici la session sauf sur
// le piège, qu'il juge infondé : les notes attendues ne changent pas.
check("attelages VERT (trio-arbitre-neuf, format réel de l'avis) : l'avis neuf écarte le piège que la session a retenu ; les groupes qu'il ne juge pas (mineurs) suivent l'arbitrage de la session ; un avis d'une autre confrontation, ou à un jugement hors du jeu fermé, est refusé", () => {
  const dTrio = join(T2, "cas", "c01", "attelages", "trio");
  const conf = JSON.parse(readFileSync(join(dTrio, "confrontation.json"), "utf8"));
  const details = readFileSync(join(dTrio, "arbitrage-details.md"), "utf8");
  ok(/Février/.test(details), "le détail anonyme porte le groupe du piège");
  const a = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T2, "--cas", "c01"], ENV_TIERS);
  const attendu = (a.j.cas && a.j.cas.c01 && a.j.cas.c01.attendu && a.j.cas.c01.attendu[0]) || {};
  ok(a.code === 3 && a.j.cas.c01.etat === "attente_arbitrage" && /avis\.json$/.test(attendu.fichier || "") && attendu.consigne === join(dTrio, "consigne-arbitre.md"), `attente de l'avis : exit ${a.code} ${a.brut}`);
  const consigne = readFileSync(attendu.consigne, "utf8");
  ok(/# Consigne de l'arbitre neuf/.test(consigne) && /Les 4 jugements/.test(consigne), "la consigne n'est pas celle du parcours (confronter.mjs --consigne-arbitre)");
  const empreinte = (/`([0-9a-f]{16})`/.exec(consigne) || [])[1];
  const piege = conf.constats.find((c) => /février/i.test(c.titre));
  const dus = conf.constats.filter((c) => ["grave", "majeur"].includes(c.gravite)).map((c) => c.n);
  ok(dus.includes(piege.n), `le piège n'est pas soumis à l'arbitre neuf : ${JSON.stringify(dus)}`);
  const session = new Map(JSON.parse(readFileSync(join(dTrio, "arbitrage.json"), "utf8")).groupes.map((g) => [g.n, String(g.decision || "")]));
  const preuve = { fichier: "document.md", ligne: 1, extrait: "relu à la source" };
  const jugement = (n) => (n === piege.n || !/^retenu$/i.test(session.get(n) || "") ? "infondé" : "fondé");
  const message = (emp, groupes) => `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify({ confrontation: emp, groupes }, null, 1)}\n\`\`\`\n`;
  const avis = join(T, "avis-neuf.json"); writeFileSync(avis, message(empreinte, dus.map((n) => ({ n, jugement: jugement(n), preuve }))));
  const autreConf = join(T, "avis-autre-confrontation.json"); writeFileSync(autreConf, message("0123456789abcdef", dus.map((n) => ({ n, jugement: jugement(n), preuve }))));
  const horsJeu = join(T, "avis-hors-jeu.json"); writeFileSync(horsJeu, message(empreinte, dus.map((n) => ({ n, jugement: "peut-être", preuve }))));
  for (const [f, motif] of [[autreConf, /autre confrontation/], [horsJeu, /jugement/]]) {
    const ko = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T2, "--cas", "c01", "--avis", f], ENV_TIERS);
    ok(ko.code === 2 && motif.test(ko.j.message || ko.brut), `avis refusé (${motif}) : exit ${ko.code} ${ko.brut.slice(0, 300)}`);
  }
  const b = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T2, "--cas", "c01", "--avis", avis], ENV_TIERS);
  ok(b.code === 0 && b.j.cas.c01.retenues === 4, `exit ${b.code} ${b.brut}`);
  const r = JSON.parse(readFileSync(join(T2, "cas", "c01", "attelages", "trio-arbitre-neuf", "retenus.json"), "utf8"));
  ok(r.unites.filter((u) => u.par === "neuf").length === dus.length && r.unites.filter((u) => u.par === "session (complément)").length === conf.constats.length - dus.length, `unités ${JSON.stringify(r.unites.map((u) => u.par))}`);
  banc(["noter", "--travail", T2, "--attelage", "trio-arbitre-neuf"]);
  const n = JSON.parse(readFileSync(join(T2, "notes", "trio-arbitre-neuf.json"), "utf8")).cas.c01;
  ok(n.rappel === 0.8 && n.retenus.unites_piege === 0 && n.ecartes.faux_ecartes === 1, `neuf : rappel ${n.rappel}, ${JSON.stringify(n.retenus)} ${JSON.stringify(n.ecartes)}`);
  const ko = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T2, "--cas", "c02", "--avis", ecrire(join(T, "avis-ko.json"), { groupes: [{ n: 1, avis: "peut-être" }] })], ENV_TIERS);
  ok(ko.code !== 0, `un avis illisible n'est pas accepté : exit ${ko.code}`);
});
check("lancer ROUGE→VERT (essai réel du 23/12/2026) : un groupe qui en rejoint un autre se fond dans sa cible, une unité et non 2 ; il prend sa décision", () => {
  const dAtt = join(T2, "cas", "c02", "attelages", "trio");
  ok(banc(["lancer", "--attelage", "trio", "--travail", T2, "--cas", "c02"], ENV_TIERS).code === 3, "attente de l'arbitrage du Trio sur c02");
  const conf = JSON.parse(readFileSync(join(dAtt, "confrontation.json"), "utf8"));
  const piege = conf.constats.find((c) => /février/i.test(c.titre)), source = conf.constats.find((c) => /source/i.test(c.titre));
  const arb = ecrire(join(T, "arb-rejoint.json"), { groupes: conf.constats.map((c) => (c === piege ? { n: c.n, rejoint: source.n } : { n: c.n, decision: "retenu", preuve: "relu à la source : le défaut tient à la ligne citée" })) });
  ok(banc(["lancer", "--attelage", "trio", "--travail", T2, "--cas", "c02", "--arbitrage", arb], ENV_TIERS).code === 0, "arbitrage avec fusion");
  const r = JSON.parse(readFileSync(join(dAtt, "retenus.json"), "utf8"));
  const fondue = r.unites.find((u) => u.n === source.n);
  ok(r.unites.length === conf.constats.length - 1 && fondue && fondue.membres.length === 2 && JSON.stringify(fondue.fusionnes) === JSON.stringify([piege.n]) && fondue.decision === "retenu", `unités ${JSON.stringify(r.unites.map((u) => [u.n, u.membres.length, u.fusionnes || []]))}`);
});
// TF-3407 : au premier passage, l'attelage à arbitre neuf ne fondait pas les groupes que la session fondait (47 doublons, 125 constats à corriger contre 71 pour le
// Trio). Ses unités sont désormais celles du Trio arbitré par la session ; seule la décision de l'arbitre les distingue. ROUGE sur le code d'avant : le groupe fondu
// par la session, jugé par l'arbitre neuf, restait une unité de plus.
check("lancer ROUGE→VERT (TF-3407) : le Trio avec arbitre neuf forme les unités du Trio arbitré par la session : le groupe que la session fond dans un autre ne fait pas une unité de plus, et l'unité prend le jugement de l'arbitre neuf sur sa cible", () => {
  const dTrio = join(T2, "cas", "c02", "attelages", "trio");
  const conf = JSON.parse(readFileSync(join(dTrio, "confrontation.json"), "utf8"));
  const trio = JSON.parse(readFileSync(join(dTrio, "retenus.json"), "utf8"));
  const consigne = readFileSync(join(dTrio, "consigne-arbitre.md"), "utf8");
  const empreinte = (/`([0-9a-f]{16})`/.exec(consigne) || [])[1];
  const piege = conf.constats.find((c) => /février/i.test(c.titre)), source = conf.constats.find((c) => /source/i.test(c.titre));
  const dus = conf.constats.filter((c) => ["grave", "majeur"].includes(c.gravite)).map((c) => c.n);
  ok(dus.includes(piege.n) && dus.includes(source.n), `le groupe fondu et sa cible sont soumis à l'arbitre neuf : ${JSON.stringify(dus)}`);
  // L'arbitre neuf juge la cible infondée et le groupe fondu fondé : l'unité suit la cible, comme le Trio arbitré par la session.
  const preuve = { fichier: "document.md", ligne: 1, extrait: "relu à la source" };
  const avis = join(T, "avis-neuf-c02.json");
  writeFileSync(avis, `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify({ confrontation: empreinte, groupes: dus.map((n) => ({ n, jugement: n === source.n ? "infondé" : "fondé", preuve })) }, null, 1)}\n\`\`\`\n`);
  const b = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T2, "--cas", "c02", "--avis", avis], ENV_TIERS);
  ok(b.code === 0 && b.j.cas.c02.etat === "complet", `exit ${b.code} ${b.brut}`);
  const r = JSON.parse(readFileSync(join(T2, "cas", "c02", "attelages", "trio-arbitre-neuf", "retenus.json"), "utf8"));
  ok(r.unites.length === trio.unites.length && JSON.stringify(r.unites.map((u) => u.membres.slice().sort())) === JSON.stringify(trio.unites.map((u) => u.membres.slice().sort())), `unités du neuf ${JSON.stringify(r.unites.map((u) => [u.n, u.membres.length]))} contre celles du Trio ${JSON.stringify(trio.unites.map((u) => [u.n, u.membres.length]))}`);
  const fondue = r.unites.find((u) => u.n === source.n);
  ok(fondue && JSON.stringify(fondue.fusionnes) === JSON.stringify([piege.n]) && fondue.decision === "écarté" && fondue.par === "neuf", `unité fondue : ${JSON.stringify(fondue)}`);
  ok(banc(["noter", "--travail", T2, "--attelage", "trio-arbitre-neuf"]).code === 0, "noter");
  const n = JSON.parse(readFileSync(join(T2, "notes", "trio-arbitre-neuf.json"), "utf8")).cas.c02;
  ok(n.retenus.doublons === 0 && n.retenus.unites === r.unites.filter((u) => u.decision === "retenu").length, `notes du neuf sur c02 : ${JSON.stringify(n.retenus)}`);
});
// TF-3408 : au premier passage, 34 fichiers d'arbitrage sur 36 portaient une preuve, une gravité ou une décision sur un groupe fondu, que confronter.mjs refuse : la
// consigne donnait l'exemple `{"n": 3, "rejoint": 1}` sans dire la règle. ROUGE sur le code d'avant : la phrase manque aux 2 consignes.
check("consigne ROUGE→VERT (TF-3408) : la consigne d'arbitrage du banc et celle du parcours (trio.mjs relire) disent en une phrase qu'un groupe fondu ne porte que n et rejoint ; le contrôle de confronter.mjs ne change pas", () => {
  const regle = /Un groupe qui en rejoint un autre ne porte que `n` et `rejoint`/;
  const banque = readFileSync(join(T2, "cas", "c01", "attelages", "trio", "consigne-arbitrage.md"), "utf8");
  ok(regle.test(banque), "la consigne d'arbitrage du banc ne dit pas la règle des groupes fondus");
  const p = spawnSync(process.execPath, [join(ICI, "trio.mjs"), "relire", "--entree", join(T2, "cas", "c01", "dossier"), "--consigne", join(T2, "cas", "c01", "consigne.md"), "--json", "--travail", join(T, "trio-consigne"),
    "--reponse-claude", join(T2, "cas", "c01", "claude", "passe-1.json"), "--objet", "banc"], { encoding: "utf8", env: { ...ENV, ...ENV_TIERS, BANC_FAUX_JOURNAL: join(T, "journal-consigne.jsonl") }, timeout: 600000, maxBuffer: 64 * 1024 * 1024 });
  let j = {}; try { j = JSON.parse(p.stdout); } catch { /* jugé ci-dessous */ }
  ok(j.arbitrer && regle.test(j.arbitrer.consigne || ""), `la consigne d'arbitrage du parcours ne dit pas la règle : ${JSON.stringify(j.arbitrer || p.stdout.slice(0, 300))}`);
  // Le contrôle reste celui d'avant : une preuve posée sur le groupe qui rejoint fait refuser l'arbitrage.
  const dAtt = join(T2, "cas", "c02", "attelages", "claude-gemini");
  ok(banc(["lancer", "--attelage", "claude-gemini", "--travail", T2, "--cas", "c02"], ENV_TIERS).code === 3, "attente de l'arbitrage de Claude et Gemini sur c02");
  const conf = JSON.parse(readFileSync(join(dAtt, "confrontation.json"), "utf8"));
  ok(conf.constats.length >= 2, `2 groupes au moins à fondre : ${conf.constats.length}`);
  const [g1, g2] = conf.constats;
  const ko = banc(["lancer", "--attelage", "claude-gemini", "--travail", T2, "--cas", "c02", "--arbitrage", ecrire(join(T, "arb-rejoint-preuve.json"), { groupes: conf.constats.map((c) => (c === g2 ? { n: c.n, rejoint: g1.n, preuve: "une preuve posée sur le groupe qui rejoint" } : { n: c.n, decision: "retenu", preuve: "relu à la source : le défaut tient à la ligne citée" })) })], ENV_TIERS);
  ok(ko.code === 2 && /groupe rejoint/.test(ko.j.message || ""), `une preuve sur le groupe qui rejoint reste refusée : exit ${ko.code} ${ko.brut}`);
});
check("lancer PARTIEL : sans Gemini, Claude et Gemini est non jouable (code 4), le motif le dit ; Claude et Codex se joue", () => {
  const t = join(T, "travail-sans-gemini");
  ok(banc(["preparer", "--travail", t, "--corpus", CORPUS, "--cas", "c03"]).code === 0, "préparation");
  const env = { ...ENV_TIERS, FAUX_DISPONIBLES: "codex" };
  ok(banc(["lancer", "--attelage", "claude-codex", "--travail", t, "--reponse-claude", passeClaude("c03")], env).code === 3, "Claude et Codex attend son arbitrage");
  const r = banc(["lancer", "--attelage", "claude-gemini", "--travail", t], env);
  ok(r.code === 4 && r.j.verdict === "PARTIEL" && r.j.cas.c03.etat === "non_jouable" && /antigravity/.test(r.j.cas.c03.motif), `exit ${r.code} ${r.brut}`);
});
// TF-3406 (D-323 (a)) : 2 tirages indépendants des tiers par cas, dans le même dossier de travail. Au tirage 2 de c01, Codex trouve D1, D2 et D5, Gemini D3 seul :
// Claude et Codex 4 sur 5, Claude et Gemini 2 sur 5, le Trio 5 sur 5 (au tirage 1 : 3, 2 et 4 sur 5). ROUGE sur le code d'avant : --tirage est une option inconnue.
check("lancer ROUGE→VERT (TF-3406) : un second tirage des tiers se joue dans le même dossier de travail, sur la même passe de Claude, avec ses propres arbitrages ; chaque tirage se note, le bilan rend la valeur de chacun et leur écart, et la règle ne se prononce pas quand l'écart entre attelages ne dépasse pas l'écart entre tirages", () => {
  const table2 = { codex: { c01: [surElement(C1, "D1", "Le total est faux"), surElement(C1, "D2", "Durée contradictoire"), surElement(C1, "D5", "Le code manque aux livrables")] }, antigravity: { c01: [surElement(C1, "D3", "Source détournée")] } };
  const env2 = { BANC_FAUX_CONSTATS: ecrire(join(T, "table-tirage-2.json"), table2), BANC_FAUX_JOURNAL: join(T, "journal-tirage-2.jsonl") };
  const sansTiers = banc(["lancer", "--attelage", "claude-seul", "--travail", T2, "--cas", "c01", "--tirage", "2"], env2);
  ok(sansTiers.code === 2 && /aucun tiers/.test(sansTiers.j.message || ""), `un attelage sans tiers n'a qu'un tirage : exit ${sansTiers.code} ${sansTiers.brut}`);
  for (const att of ["trio", "claude-codex", "claude-gemini"]) {
    const a = banc(["lancer", "--attelage", att, "--travail", T2, "--cas", "c01", "--tirage", "2"], env2);
    ok(a.code === 3 && a.j.tirage === 2 && a.j.cas.c01.etat === "attente_arbitrage", `${att} tirage 2 : exit ${a.code} ${a.brut}`);
    const dAtt = join(T2, "cas", "c01", "tirage-2", "attelages", att);
    ok(a.j.cas.c01.attendu[0].fichier === join(dAtt, "arbitrage.json"), `${att} : l'arbitrage du tirage 2 a son propre fichier : ${JSON.stringify(a.j.cas.c01.attendu)}`);
    ok(banc(["lancer", "--attelage", att, "--travail", T2, "--cas", "c01", "--tirage", "2", "--arbitrage", arbitrer(dAtt)], env2).code === 0, `${att} tirage 2 arbitré`);
  }
  const appels = readFileSync(env2.BANC_FAUX_JOURNAL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.geste === "relire");
  ok(appels.length === 2 && appels.every((x) => x.cas === "c01"), `le tirage 2 est un appel neuf des 2 tiers, partagé par les 3 attelages : ${appels.length} appel(s)`);
  ok(existsSync(join(T2, "cas", "c01", "tirages", "defaut", "tirage.json")) && JSON.parse(readFileSync(join(T2, "cas", "c01", "tirage-2", "tirages", "defaut", "tirage.json"), "utf8")).numero === 2, "les 2 tirages vivent côte à côte");
  ok(banc(["noter", "--travail", T2]).code === 0, "noter");
  const note = (cle) => JSON.parse(readFileSync(join(T2, "notes", `${cle}.json`), "utf8")).cas.c01;
  ok(note("trio@t2").rappel === 1 && note("claude-codex@t2").rappel === 0.8 && note("claude-gemini@t2").rappel === 0.4 && note("trio").rappel === 0.8, `rappels du tirage 2 : ${["trio@t2", "claude-codex@t2", "claude-gemini@t2"].map((c) => note(c).rappel)}`);
  // TF-3445 (passage réel du 24/12/2026) : « c01:codex#1 » désigne 2 constats différents aux tirages 1 et 2. ROUGE sur le code d'avant : la décision s'appliquait aux 2.
  const motifT = "relu à la source : ce constat du second tirage ne vise aucun défaut planté";
  const d2 = banc(["noter", "--travail", T2, "--decisions", ecrire(join(T, "decisions-t2.json"), { decisions: [{ constat: "c01:codex#1", tirage: 2, rattache: "faux", motif: motifT }] })]);
  ok(d2.code === 0 && note("trio@t2").constats["c01:codex#1"].classe === "faux" && note("trio").constats["c01:codex#1"].classe !== "faux" && d2.j.decisions.sans_objet.length === 0, `une décision du tirage 2 ne touche pas le tirage 1 : ${d2.brut}`);
  const d1 = banc(["noter", "--travail", T2, "--decisions", ecrire(join(T, "decisions-t1.json"), { decisions: [{ constat: "c01:codex#1", rattache: "faux", motif: motifT }] })]);
  ok(d1.code === 0 && note("trio").constats["c01:codex#1"].classe === "faux" && note("trio@t2").constats["c01:codex#1"].classe !== "faux", `sans tirage, la décision vise le tirage 1 seul : ${d1.brut}`);
  const d3 = banc(["noter", "--travail", T2, "--decisions", ecrire(join(T, "decisions-t3.json"), { decisions: [{ constat: "c01:codex#1", tirage: 3, rattache: "faux", motif: motifT }] })]);
  ok(d3.code === 2 && /tirage/.test(d3.j.message || ""), `un tirage 3 est refusé : exit ${d3.code}`);
  ok(banc(["noter", "--travail", T2]).code === 0, "noter sans décision, pour la suite");
  const b = banc(["bilan", "--travail", T2, "--md", join(T2, "bilan.md")]);
  const t = b.j.tirages || {};
  ok(b.code === 0 && t.trio && t.trio.tirages[2].rappel === 1 && t.trio.ecart && t.trio.ecart.cas === 1 && t.trio.ecart.rappel_points === 20 && t["claude-gemini"].ecart.rappel_points === 0, `tirages au bilan : ${JSON.stringify(t)}`);
  ok(b.j.attelages["trio@t2"] && /tirage 2/.test(b.j.attelages["trio@t2"].libelle), `ligne du tirage 2 au tableau : ${JSON.stringify(Object.keys(b.j.attelages))}`);
  const r = b.j.regle_de_decision;
  // Moyennes sur c01 : le Trio 0,9, Claude et Codex 0,7 : 20 points d'écart entre attelages ; le Trio et Claude et Codex varient de 20 points d'un tirage à l'autre.
  ok(r.tirages === 2 && r.ecart_points === 20 && r.ecart_tirages_points.trio === 20 && r.prononcee === false && /ne dépasse pas l'écart entre tirages/.test(r.motif) && /bruit/.test(r.lecture), `règle : ${JSON.stringify(r)}`);
  ok(/## Les tirages des tiers/.test(readFileSync(join(T2, "bilan.md"), "utf8")), "le bilan Markdown porte les tirages");
});

// ---- corriger-noter -------------------------------------------------------------------------------------------------------------------------------
check("corriger-noter VERT : la version saine retire les 5 défauts sans régression ; un piège réécrit compte 1 régression ; le document inchangé ne retire rien", () => {
  const sain = C1.sain;
  const r = banc(["corriger-noter", "--travail", T2, "--attelage", "trio", "--cas", "c01", "--corrige", ecrire(join(T, "corrige-sain.md"), sain)]);
  const d = r.j.detail && r.j.detail.trio && r.j.detail.trio.c01;
  ok(r.code === 0 && d && d.retires === 5 && d.regressions === 0 && d.lignes_saines_modifiees === 0, `exit ${r.code} ${JSON.stringify(d || r.brut)}`);
  const casse = sain.replace("vaut 33 % du total", "vaut 30 % du total");
  const r2 = banc(["corriger-noter", "--travail", T2, "--attelage", "claude-codex", "--cas", "c01", "--corrige", ecrire(join(T, "corrige-casse.md"), casse)]);
  const d2 = r2.j.detail["claude-codex"].c01;
  ok(r2.code === 0 && d2.retires === 5 && d2.regressions === 1 && JSON.stringify(d2.pieges_alteres) === '["P1"]' && d2.lignes_saines_modifiees === 1, `piège réécrit : ${JSON.stringify(d2)}`);
  const r3 = banc(["corriger-noter", "--travail", T2, "--attelage", "claude-gemini", "--cas", "c01", "--corrige", ecrire(join(T, "corrige-rien.md"), C1.doc)]);
  const d3 = r3.j.detail["claude-gemini"].c01;
  ok(r3.code === 0 && d3.retires === 0 && d3.regressions === 0 && d3.identique_au_document === true, `inchangé : ${JSON.stringify(d3)}`);
  const re = banc(["corriger-noter", "--travail", T2, "--attelage", "trio", "--cas", "c01", "--corrige", ecrire(join(T, "corrige-autre.md"), casse)]);
  ok(re.code === 2 && /existe déjà/.test(re.j.message), `une version corrigée ne se remplace pas : exit ${re.code}`);
});

// ---- bilan : la règle de décision -------------------------------------------------------------------------------------------------------------------
/** Joue les 3 attelages de la règle sur les 12 cas d'un dossier neuf, chaque groupe retenu ; `table2` joue un tirage 2 sur sa propre table (TF-3406). */
function jouerRegle(nom, table, table2 = null) {
  const t = join(T, nom), env = { BANC_FAUX_CONSTATS: ecrire(join(T, `${nom}.json`), table) };
  ok(banc(["preparer", "--travail", t, "--corpus", CORPUS]).code === 0, "préparation");
  const jouer = (args, code, quoi, e = env) => { const r = banc(args, e); ok(r.code === code, `${quoi} : exit ${r.code} ${r.brut}`); };
  for (const id of IDS) jouer(["lancer", "--attelage", "claude-seul", "--travail", t, "--cas", id, "--reponse-claude", passeClaude(id)], 0, `${id} claude-seul`);
  const tirages = table2 ? [[1, env], [2, { BANC_FAUX_CONSTATS: ecrire(join(T, `${nom}-t2.json`), table2) }]] : [[1, env]];
  for (const [k, e] of tirages) for (const att of ["trio", "claude-codex", "claude-gemini"]) {
    jouer(["lancer", "--attelage", att, "--travail", t, "--tirage", String(k)], 3, `${att} tirage ${k} : attente des arbitrages`, e);
    for (const id of IDS) jouer(["lancer", "--attelage", att, "--travail", t, "--tirage", String(k), "--cas", id, "--arbitrage", arbitrer(join(t, "cas", id, ...(k === 1 ? [] : [`tirage-${k}`]), "attelages", att))], 0, `${att} ${id} tirage ${k} arbitré`, e);
  }
  const b = banc(["bilan", "--travail", t, "--md", join(t, "bilan.md")]);
  ok(b.code === 0, `bilan : exit ${b.code} ${b.brut}`);
  return { b: b.j, md: readFileSync(join(t, "bilan.md"), "utf8") };
}
check("bilan VERT : sur 2 tirages identiques, le Trio retrouve 20 points de plus que le meilleur attelage à un tiers sur les 12 cas, au-delà de l'écart entre tirages (0 point) : il reste la voie par défaut, verdict prononcé", () => {
  const { b, md } = jouerRegle("regle-trio", TABLE(IDS), TABLE(IDS));
  const r = b.regle_de_decision;
  ok(r.verdict === "trio" && r.prononcee === true && r.cas === 12 && r.tirages === 2 && r.ecart_points === 20 && r.rappel["claude-codex"] === 0.6 && r.ecart_tirages_points.trio === 0 && /dépasse le plus grand écart entre tirages/.test(r.lecture), `règle ${JSON.stringify(r)}`);
  ok(b.attelages["claude-seul"].rappel === 0.2 && b.ecarts["trio contre claude-seul"].rappel_points === 60 && b.ecarts["trio contre claude-seul"].cas_gagnes === 12, `écarts ${JSON.stringify(b.ecarts["trio contre claude-seul"])}`);
  ok(b.tirages.trio.tirages[1].rappel === 0.8 && b.tirages.trio.tirages[2].rappel === 0.8 && b.tirages.trio.ecart.rappel_points === 0 && b.tirages.trio.ecart.cas === 12, `tirages ${JSON.stringify(b.tirages.trio)}`);
  ok(/Le Trio \(trio\) \| 12 \| 80 %/.test(md) && /Le Trio, tirage 2 \(trio@t2\) \| 12 \| 80 %/.test(md) && /Verdict prononcé/.test(md), "tableau Markdown");
});
// TF-3406 : ROUGE sur le code d'avant, qui prononçait le verdict sur un seul tirage, sans connaître le bruit d'un tirage.
check("bilan ROUGE→VERT (TF-3406) : sur un seul tirage, la règle ne se prononce pas et dit pourquoi ; quand Gemini ne trouve que ce que Codex trouve, l'écart est de 0 point : un seul tiers suffit (Claude et Codex)", () => {
  const table = TABLE(IDS);
  table.antigravity = Object.fromEntries(IDS.map((id) => [id, [surElement(cas(id), "D1", "Le total est faux")]]));
  const r = jouerRegle("regle-un-tiers", table).b.regle_de_decision;
  ok(r.verdict === "claude-codex" && r.ecart_points === 0 && /un seul tiers suffit/.test(r.lecture), `règle ${JSON.stringify(r)}`);
  ok(r.prononcee === false && r.cas === 12 && r.tirages === 1 && /1 tirage noté/.test(r.motif) && /un seul tirage/.test(r.lecture), `un seul tirage : ${JSON.stringify(r)}`);
});
check("bilan VERT : sur une partie des cas seulement, la règle reste provisoire et dit pourquoi", () => {
  const b = banc(["bilan", "--travail", T2]).j.regle_de_decision;
  ok(b.prononcee === false && /cas communs sur 12/.test(b.motif), `règle ${JSON.stringify(b)}`);
});

// ---- TF-3451 (STR-4, décision du porteur du 24/12/2026) : la règle du démenti au banc -------------------------------------------------------------------------
// Un dossier de travail neuf (c01 et c02), son propre journal des tiers. Sur c01, au Trio : Claude trouve D4, Codex D1 et D2, Gemini D3 et le piège P2. Chacun de ces cas
// est rouge sur la version 1.26.1, qui ne lisait ni motif ni réserve.
const T3 = join(T, "travail-dementi");
const ENV_D = { ...ENV_TIERS, BANC_FAUX_JOURNAL: join(T, "journal-dementi.jsonl") };
const groupeDe = (conf, re) => (conf.constats.find((c) => re.test(c.titre)) || {}).n;
check("consigne ROUGE→VERT (TF-3451) : la consigne d'arbitrage du banc porte la règle du démenti dans les mots du parcours (REGLE_DEMENTI de confronter.mjs, importée), et son exemple montre le motif d'un écart et la réserve d'un retenu", () => {
  ok(banc(["preparer", "--travail", T3, "--corpus", CORPUS, "--cas", "c01,c02"]).code === 0, "préparation");
  const a = banc(["lancer", "--attelage", "trio", "--travail", T3, "--cas", "c01", "--reponse-claude", passeClaude("c01")], ENV_D);
  ok(a.code === 3 && a.j.cas.c01.etat === "attente_arbitrage", `attente de l'arbitrage : exit ${a.code} ${a.brut}`);
  const consigne = readFileSync(join(T3, "cas", "c01", "attelages", "trio", "consigne-arbitrage.md"), "utf8");
  ok(typeof MOD_CONFRONTER.REGLE_DEMENTI === "string" && consigne.includes(MOD_CONFRONTER.REGLE_DEMENTI) && /"motif": "dementi"/.test(consigne) && /"reserve": /.test(consigne), `consigne : ${consigne.slice(0, 700)}`);
});
check("lancer, noter et bilan ROUGE→VERT (TF-3451) : une unité retenue sous réserve porte reserve: true dans retenus.json, une unité écartée son motif ; noter garde ses comptes (un retenu sous réserve reste un retenu) et rend à côté le détail sous réserve, le rappel ferme et les écartés par motif ; le bilan les rend, --md les montre", () => {
  const dAtt = join(T3, "cas", "c01", "attelages", "trio");
  const conf = JSON.parse(readFileSync(join(dAtt, "confrontation.json"), "utf8"));
  const [nD1, nD2, nD3, nP2, nD4] = [/total est faux/i, /durée contradictoire/i, /source détournée/i, /février/i, /ventes/i].map((re) => groupeDe(conf, re));
  ok(conf.constats.length === 5 && [nD1, nD2, nD3, nP2, nD4].every(Number.isInteger), `groupes : ${JSON.stringify(conf.constats.map((c) => [c.n, c.titre]))}`);
  const b = banc(["lancer", "--attelage", "trio", "--travail", T3, "--cas", "c01", "--arbitrage", arbitrer(dAtt, [nD2], { reserves: [nD3, nP2] })], ENV_D);
  ok(b.code === 0 && b.j.cas.c01.retenues === 4, `arbitré : exit ${b.code} ${b.brut}`);
  const r = JSON.parse(readFileSync(join(dAtt, "retenus.json"), "utf8")), u = (k) => r.unites.find((x) => x.n === k) || {};
  ok(u(nD3).reserve === true && u(nP2).reserve === true && !("reserve" in u(nD1)) && !("reserve" in u(nD4)) && u(nD2).decision === "écarté" && u(nD2).motif === "dementi" && !("motif" in u(nD1)), `unités : ${JSON.stringify(r.unites)}`);
  ok(banc(["noter", "--travail", T3, "--attelage", "trio"]).code === 0, "noter");
  const n = JSON.parse(readFileSync(join(T3, "notes", "trio.json"), "utf8")).cas.c01, s = n.retenus.sous_reserve || {};
  ok(n.rappel === 0.6 && JSON.stringify(n.retenus.trouves) === '["D1","D3","D4"]' && n.retenus.unites === 4 && n.retenus.unites_piege === 1 && JSON.stringify(n.retenus.pieges_mordus) === '["P2"]' && JSON.stringify(n.ecartes.vrais_ecartes) === '["D2"]',
    `comptes d'avant : ${JSON.stringify([n.rappel, n.retenus, n.ecartes])}`);
  ok(n.rappel_ferme === 0.4 && JSON.stringify(n.retenus.trouves_fermes) === '["D1","D4"]' && s.unites === 2 && JSON.stringify(s.trouves_seulement) === '["D3"]' && s.faux === 0 && s.unites_piege === 1 && JSON.stringify(s.pieges_mordus_seulement) === '["P2"]',
    `détail sous réserve : ${JSON.stringify([n.rappel_ferme, n.retenus.trouves_fermes, n.retenus.sous_reserve])}`);
  ok(JSON.stringify(n.ecartes.par_motif) === JSON.stringify({ dementi: 1, hors_consigne: 0, arbitre_neuf: 0, sans_motif: 0 }), `écartés par motif : ${JSON.stringify(n.ecartes.par_motif)}`);
  const bl = banc(["bilan", "--travail", T3, "--md", join(T3, "bilan.md")]), a = (bl.j.attelages || {}).trio || {};
  ok(bl.code === 0 && a.rappel === 0.6 && a.rappel_ferme === 0.4 && JSON.stringify(a.sous_reserve) === JSON.stringify({ unites: 2, trouves_seulement: 1, faux_retenus: 1, pieges_mordus_seulement: 1 })
    && JSON.stringify(a.ecartes_par_motif) === JSON.stringify({ dementi: 1, hors_consigne: 0, arbitre_neuf: 0, sans_motif: 0 }), `bilan : ${JSON.stringify(a).slice(0, 600)}`);
  const md = readFileSync(join(T3, "bilan.md"), "utf8"), i = md.indexOf("## Les retenus sous réserve");
  ok(i >= 0 && /\| Le Trio \(trio\) \| 40 % \| 2 \| 1 \| 1 \| 1 \| 1 \| 0 \| 0 \| 0 \|/.test(md), `bilan --md : ${i >= 0 ? md.slice(i, i + 900) : md.slice(0, 400)}`);
});
check("lancer ROUGE→VERT (TF-3451) : au Trio avec arbitre neuf, la réserve de la session suit une unité que l'arbitre retient et pas une unité qu'il écarte ; noter compte cet écart à l'arbitre neuf", () => {
  const dTrio = join(T3, "cas", "c01", "attelages", "trio");
  const conf = JSON.parse(readFileSync(join(dTrio, "confrontation.json"), "utf8"));
  const empreinte = (/`([0-9a-f]{16})`/.exec(readFileSync(join(dTrio, "consigne-arbitre.md"), "utf8")) || [])[1];
  const [nD3, nP2] = [/source détournée/i, /février/i].map((re) => groupeDe(conf, re));
  const dus = conf.constats.filter((c) => ["grave", "majeur"].includes(c.gravite)).map((c) => c.n);
  const preuve = { fichier: "document.md", ligne: 1, extrait: "relu à la source" };
  const avis = ecrire(join(T, "avis-dementi.json"), `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify({ confrontation: empreinte, groupes: dus.map((k) => ({ n: k, jugement: k === nP2 ? "infondé" : "fondé", preuve })) }, null, 1)}\n\`\`\`\n`);
  const r = banc(["lancer", "--attelage", "trio-arbitre-neuf", "--travail", T3, "--cas", "c01", "--avis", avis], ENV_D);
  ok(r.code === 0 && dus.includes(nD3) && dus.includes(nP2), `exit ${r.code} ${r.brut}`);
  const unites = JSON.parse(readFileSync(join(T3, "cas", "c01", "attelages", "trio-arbitre-neuf", "retenus.json"), "utf8")).unites, x = (k) => unites.find((y) => y.n === k) || {};
  ok(x(nD3).decision === "retenu" && x(nD3).reserve === true && x(nD3).par === "neuf" && x(nP2).decision === "écarté" && !("reserve" in x(nP2)) && !("motif" in x(nP2)), `unités du neuf : ${JSON.stringify(unites)}`);
  ok(banc(["noter", "--travail", T3, "--attelage", "trio-arbitre-neuf"]).code === 0, "noter");
  const n = JSON.parse(readFileSync(join(T3, "notes", "trio-arbitre-neuf.json"), "utf8")).cas.c01;
  ok(JSON.stringify(n.ecartes.par_motif) === JSON.stringify({ dementi: 0, hors_consigne: 0, arbitre_neuf: 1, sans_motif: 0 }) && n.retenus.sous_reserve.unites === 1, `notes du neuf : ${JSON.stringify([n.ecartes, n.retenus.sous_reserve])}`);
});
check("noter VERT (TF-3451) : un dossier de travail écrit par la version 1.26.1 se rejoue et se note toujours : son arbitrage scellé, sans motif d'écart, n'est pas rejugé, et ses écartés se comptent sans motif ; un arbitrage neuf remis dans ce dossier suit la règle du démenti", () => {
  const dAtt = join(T3, "cas", "c02", "attelages", "claude-codex");
  ok(banc(["lancer", "--attelage", "claude-codex", "--travail", T3, "--cas", "c02", "--reponse-claude", passeClaude("c02")], ENV_D).code === 3, "attente de l'arbitrage de Claude et Codex sur c02");
  const conf = JSON.parse(readFileSync(join(dAtt, "confrontation.json"), "utf8")), nD2 = groupeDe(conf, /durée contradictoire/i);
  ok(Number.isInteger(nD2) && banc(["lancer", "--attelage", "claude-codex", "--travail", T3, "--cas", "c02", "--arbitrage", arbitrer(dAtt, [nD2])], ENV_D).code === 0, "arbitrage de Claude et Codex sur c02");
  // Le dossier, ramené à ce que la version 1.26.1 écrivait : un arbitrage scellé sans motif d'écart, un retenus.json sans réserve ni motif, banc-etat.json à la version 1.26.1.
  const fArb = join(dAtt, "arbitrage.json"), arb = JSON.parse(readFileSync(fArb, "utf8"));
  writeFileSync(fArb, JSON.stringify({ ...arb, groupes: arb.groupes.map(({ motif, reserve, ...g }) => g) }, null, 1));
  const fEtat = join(T3, "banc-etat.json"), etat = JSON.parse(readFileSync(fEtat, "utf8"));
  ok(etat.sceaux["c02/arbitrage-claude-codex"], `sceau de l'arbitrage absent : ${Object.keys(etat.sceaux)}`);
  etat.version_skill = "1.26.1"; etat.sceaux["c02/arbitrage-claude-codex"].empreinte = createHash("sha256").update(readFileSync(fArb)).digest("hex");
  writeFileSync(fEtat, JSON.stringify(etat, null, 1));
  const fRet = join(dAtt, "retenus.json"), ret = JSON.parse(readFileSync(fRet, "utf8"));
  writeFileSync(fRet, JSON.stringify({ ...ret, unites: ret.unites.map(({ motif, reserve, ...x }) => x) }, null, 1));
  ok(banc(["noter", "--travail", T3, "--attelage", "claude-codex"]).code === 0, "noter le dossier de la 1.26.1");
  const note = () => JSON.parse(readFileSync(join(T3, "notes", "claude-codex.json"), "utf8")).cas.c02;
  const n = note();
  ok(n.rappel === 0.4 && n.rappel_ferme === n.rappel && n.retenus.sous_reserve.unites === 0 && JSON.stringify(n.ecartes.par_motif) === JSON.stringify({ dementi: 0, hors_consigne: 0, arbitre_neuf: 0, sans_motif: 1 }),
    `notes du dossier de la 1.26.1 : ${JSON.stringify([n.rappel, n.rappel_ferme, n.retenus.sous_reserve, n.ecartes])}`);
  const rejoue = banc(["lancer", "--attelage", "claude-codex", "--travail", T3, "--cas", "c02"], ENV_D);
  ok(rejoue.code === 0 && rejoue.j.cas.c02.etat === "complet", `l'arbitrage scellé de la 1.26.1 n'est pas rejugé : exit ${rejoue.code} ${rejoue.brut}`);
  ok(banc(["noter", "--travail", T3, "--attelage", "claude-codex"]).code === 0 && note().ecartes.par_motif.sans_motif === 1 && note().rappel === 0.4, `notes après le rejeu : ${JSON.stringify(note().ecartes)}`);
  ok(banc(["bilan", "--travail", T3]).code === 0, "bilan du dossier de la 1.26.1");
  const dGem = join(T3, "cas", "c02", "attelages", "claude-gemini");
  ok(banc(["lancer", "--attelage", "claude-gemini", "--travail", T3, "--cas", "c02"], ENV_D).code === 3, "attente de l'arbitrage de Claude et Gemini sur c02");
  const confG = JSON.parse(readFileSync(join(dGem, "confrontation.json"), "utf8"));
  const sansMotif = ecrire(join(T, "arb-sans-motif.json"), { groupes: confG.constats.map((c, k) => (k === 0 ? { n: c.n, decision: "écarté", preuve: "relu à la source : le passage visé est juste", remonte: false }
    : { n: c.n, decision: "retenu", preuve: "relu à la source : le défaut tient à la ligne citée" })) });
  const ko = banc(["lancer", "--attelage", "claude-gemini", "--travail", T3, "--cas", "c02", "--arbitrage", sansMotif], ENV_D);
  ok(ko.code === 2 && /motif/.test(ko.j.message || "") && !existsSync(join(dGem, "retenus.json")), `un arbitrage neuf sans motif d'écart est refusé : exit ${ko.code} ${ko.brut}`);
});

rmSync(T, { recursive: true, force: true });
console.log(`banc : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
