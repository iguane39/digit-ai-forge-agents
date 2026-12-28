#!/usr/bin/env node
/**
 * self-test.mjs — recette d'agent-tiers.mjs, sans lancer aucun agent (voie --a-blanc).
 *   VERT  : relire chez Codex est en lecture seule (-s read-only) ; concevoir chez Codex est en
 *           workspace-write sans %TEMP% ; relire chez Antigravity est en mode plan sans droit
 *           d'écriture ; concevoir chez Antigravity écrit dans son seul dossier ; le modèle par
 *           défaut est gpt-6.2-sol et gemini-4-neon-high ;
 *   ROUGE : un dossier sous un dépôt git est refusé (exit 2) ; un agent inconnu, un geste inconnu,
 *           une image sans --nom ou avec un chemin dans --nom sont refusés ;
 *   BORNES : aucune commande construite ne porte un drapeau de levée du bac à sable.
 *   PARTIEL (TF-2856) : délai atteint avec les livrables écrits → PARTIEL, code 4, fichiers nommés ;
 *           délai atteint sans livrable, ou livrable déclaré manquant, ou plantage sans délai → FAIL ;
 *           la consigne du geste concevoir borne la vérification que l'agent tiers se donne.
 *   RÈGLES JUGÉES (TF-2908) : concevoir joint l'extrait de references/regles-jugees-concevoir.md, lu dans
 *           le fichier (marqueur jetable), entre la consigne et la borne ; relire n'en porte pas ; un
 *           fichier de référence absent est un refus (code 2).
 *   CONFIGURÉ OU RIEN : sans agent, `etat` rend CLAUDE_SEUL en code 0 et l'annonce une seule fois ;
 *           un geste vers un agent absent rend ABSENT en code 0 ; un agent installé mais non
 *           connecté n'est pas disponible ; avec les 2 agents, aucune annonce.
 *   CHAÎNE CR (TF-3184) : transcrire-reunion.mjs, geste transcrire simulé par un faux Antigravity sur un MP3 factice : chaîne
 *           complète PASS ; contexte absent refusé en code 2 ; tranches aux contextes divergents refusées et nommées, remède
 *           rejoué ; reprise, dérive recalée, tranche en FAIL écartée, ABSENT, fichier qui n'est pas un MP3.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "agent-tiers.mjs");
let pass = 0, fail = 0;
// TF-3289 : un délai atteint n'est ni un PASS ni un FAIL d'assertion : la sous-recette n'a rien prononcé. Il se compte à part (`delais`) et se dit « DÉLAI ATTEINT ».
class DelaiAtteint extends Error {}
const delais = [];
const check = (nom, fn) => {
  try { fn(); console.log(`  [PASS] ${nom}`); pass++; }
  catch (e) {
    if (e instanceof DelaiAtteint) { console.error(`  [DÉLAI ATTEINT] ${nom} — ${e.message}`); delais.push(nom); }
    else { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; }
  }
};
const ok = (c, m) => { if (!c) throw new Error(m); };

const T = mkdtempSync(join(tmpdir(), "agent-tiers-test-"));
// TF-2989 : le lanceur passe le dossier à la porte des noms avant tout envoi. Les tables de la recette sont des fixtures jetables aux
// noms inventés, désignées par les variables d'environnement : la recette ne lit ni n'affiche jamais la table réelle du poste.
const NOM_FICTIF = "Zorglub-Fictif";
const TABLE_NOMS = join(T, "table-noms-fictive.json"); writeFileSync(TABLE_NOMS, JSON.stringify({ noms: [NOM_FICTIF], identifiants: [] }));
const TABLE_PRODUITS = join(T, "table-produits-fictive.json"); writeFileSync(TABLE_PRODUITS, JSON.stringify({ produits: { "Produit-Fictif-Quark": "Produit-00" } }));
process.env.FORGE_NOMS_INTERDITS = TABLE_NOMS; process.env.FORGE_PRODUITS_PSEUDO = TABLE_PRODUITS;
// T18 (campagne trio-1.13) : quand le lanceur porte jouerOraclesDesign (lot v2), le geste concevoir joue les oracles de design du pilote sur chaque page
// HTML livrée. Les cas de cette recette jugent le lanceur, pas ces oracles (recette-verdicts.mjs les teste).
// Trio25 (STR-2, TF-3315, C18) : une page que les oracles n'ont pas jugée en entier, coupure comprise, rend PARTIEL ; ces cas jouent donc des doubles qui rendent PASS (un render_page.py
// et un run-oracles-design.mjs factices) au lieu de couper l'appel.
const PARC_PASS = join(T, "parc-oracles-pass"); mkdirSync(join(PARC_PASS, "digit-ai-forge-design", "oracles"), { recursive: true });
writeFileSync(join(PARC_PASS, "digit-ai-forge-design", "oracles", "run-oracles-design.mjs"), 'process.stdout.write(JSON.stringify({ verdict: "PASS", oracles: [] })); process.exit(0);\n');
const RENDER_PASS = join(T, "render-pass.js"); writeFileSync(RENDER_PASS, 'process.stdout.write(JSON.stringify({ verdict: "PASS", breakpoints: {} })); process.exit(0);\n');
// Fusion trio25 : ces 2 doubles valent pour les cas de ce fichier, jamais pour les sous-recettes, qui jugent les oracles du poste (T18 VERT de recette-trio.mjs lit le vrai
// run-oracles-design.mjs du parc) ; jouerSousRecette leur rend les valeurs d'origine, gardées ici avant le remplacement.
const ENV_ORIGINE_SOUS_RECETTES = { FORGE_ROOT: process.env.FORGE_ROOT, AGENT_TIERS_RENDER_PAGE: process.env.AGENT_TIERS_RENDER_PAGE };
delete process.env.AGENT_TIERS_ORACLES_DESIGN; process.env.AGENT_TIERS_RENDER_PAGE = RENDER_PASS; process.env.FORGE_ROOT = PARC_PASS;
const J = join(T, "jetable"); mkdirSync(J);
const D = join(T, "depot", "sous"); mkdirSync(join(T, "depot", ".git"), { recursive: true }); mkdirSync(D, { recursive: true });
const C = join(T, "consigne.md"); writeFileSync(C, "Relis le fichier et rends un JSON.");
const jouer = (...a) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...a, "--a-blanc"], { encoding: "utf8" });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* refus non JSON : jugé par le code */ }
  return { code: r.status, j, argv: (j.argv || []).join(" ") };
};

check("VERT : relire chez Codex en lecture seule, modèle gpt-6.2-sol", () => {
  const r = jouer("relire", "--agent", "codex", "--dossier", J, "--consigne", C);
  ok(r.code === 0, `exit ${r.code} ${r.j.message || ""}`);
  ok(r.argv.includes("-s read-only") && !r.argv.includes("workspace-write"), r.argv);
  ok(r.j.modele === "gpt-6.2-sol", r.j.modele);
});
check("VERT : concevoir chez Codex en workspace-write, %TEMP% exclu", () => {
  const r = jouer("concevoir", "--agent", "codex", "--dossier", J, "--consigne", C);
  ok(r.argv.includes("-s workspace-write") && r.argv.includes("exclude_tmpdir_env_var=true"), r.argv);
});
check("VERT : relire chez Antigravity en mode plan, modèle gemini-4-neon-high", () => {
  const r = jouer("relire", "--agent", "antigravity", "--dossier", J, "--consigne", C);
  ok(r.code === 0 && r.argv.includes("--mode plan") && r.argv.includes("--sandbox"), r.argv);
  ok(r.j.modele === "gemini-4-neon-high", r.j.modele);
});
check("VERT : image chez Antigravity en accept-edits dans son dossier", () => {
  const r = jouer("image", "--agent", "antigravity", "--dossier", J, "--prompt", "un phare", "--nom", "phare.png");
  ok(r.code === 0 && r.argv.includes("--mode accept-edits"), r.argv);
});
check("ROUGE : dossier sous un dépôt git refusé", () => {
  const r = jouer("relire", "--agent", "codex", "--dossier", D, "--consigne", C);
  ok(r.code === 2 && /dépôt git/.test(r.j.message || ""), `exit ${r.code}`);
});
check("ROUGE : agent inconnu, geste inconnu refusés", () => {
  ok(jouer("relire", "--agent", "autre", "--dossier", J, "--consigne", C).code === 2, "agent inconnu accepté");
  ok(jouer("publier", "--agent", "codex", "--dossier", J).code === 2, "geste inconnu accepté");
});
check("ROUGE : image sans --nom, ou --nom avec un chemin, refusée", () => {
  ok(jouer("image", "--agent", "codex", "--dossier", J, "--prompt", "x").code === 2, "sans --nom accepté");
  ok(jouer("image", "--agent", "codex", "--dossier", J, "--prompt", "x", "--nom", "../x.png").code === 2, "chemin accepté");
});
check("BORNES : aucun drapeau de levée du bac à sable, dans aucune commande", () => {
  for (const ag of ["codex", "antigravity"]) for (const g of ["relire", "concevoir"]) {
    const r = jouer(g, "--agent", ag, "--dossier", J, "--consigne", C);
    ok(!/dangerously|danger-full-access|bypass/i.test(r.argv), `${ag} ${g} : ${r.argv}`);
  }
});

// Configuré ou rien (consigne du porteur du 23/11/2026) : un poste factice par cas, dont les
// variables d'environnement pointent vers des dossiers jetables ; aucun agent réel n'est lancé.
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
  // Trio-25 (C1) : --objet est obligatoire sur relire, concevoir, image et transcrire du lanceur (hors --a-blanc) et sur transcrire-reunion.mjs ; la recette pose recette quand l'appel ne le donne pas.
  const sansObjet = (script, a) => (/transcrire-reunion\.mjs$/.test(script) ? !a.includes("--aide") : ["relire", "concevoir", "image", "transcrire"].includes(a[0]) && !a.includes("--a-blanc")) && !a.includes("--objet");
  const lancer = (script, a) => { const r = spawnSync(process.execPath, [script, ...a, ...(sansObjet(script, a) ? ["--objet", "recette"] : [])], { encoding: "utf8", env }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ } return { code: r.status, j, H }; };
  const run = (...a) => lancer(SCRIPT, a);
  run.avec = (script, ...a) => lancer(script, a);   // TF-2908 : le même poste factice, un autre exemplaire du lanceur
  return run;
};

check("VIDE : aucun agent, etat rend CLAUDE_SEUL en code 0, puis l'annonce une seule fois", () => {
  const p = poste("vide");
  const r1 = p("etat");
  ok(r1.code === 0 && r1.j.verdict === "CLAUDE_SEUL" && r1.j.disponibles.length === 0, `exit ${r1.code} ${r1.j.verdict}`);
  ok(/abonnement payant/.test(r1.j.annonce || "") && /procédure Codex et Gemini/.test(r1.j.annonce || ""), `annonce : ${r1.j.annonce}`);
  ok(/installés et connectés/.test(r1.j.annonce || ""), `accord au pluriel absent : ${r1.j.annonce}`);
  ok(existsSync(r1.j.procedure || ""), `procédure absente : ${r1.j.procedure}`);
  const r2 = p("etat");
  ok(r2.code === 0 && r2.j.annonce === null, `2e annonce : ${r2.j.annonce}`);
});
check("VIDE : un geste vers un agent absent rend ABSENT en code 0, sans refus", () => {
  const p = poste("vide-geste");
  const r = p("relire", "--agent", "codex", "--dossier", J, "--consigne", C);
  ok(r.code === 0 && r.j.verdict === "ABSENT", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  ok(/pas une erreur/.test(r.j.message || "") && r.j.annonce, "message ou annonce manquants");
});
check("VIDE : etat --a-blanc ne pose pas la marque de l'annonce", () => {
  const p = poste("a-blanc");
  ok(p("etat", "--a-blanc").j.annonce, "pas d'annonce");
  ok(p("etat").j.annonce, "la marque a été posée par --a-blanc");
});
check("UN SEUL : Codex prêt, Gemini absent ; l'annonce nomme celui qui manque", () => {
  const r = poste("codex", { codex: true })("etat");
  ok(r.j.verdict === "PRET" && r.j.disponibles.join() === "codex", `${r.j.verdict} ${r.j.disponibles}`);
  ok(/Codex travaille déjà/.test(r.j.annonce || "") && /Gemini/.test(r.j.annonce || ""), `annonce : ${r.j.annonce}`);
});
check("LES DEUX : PRET, aucune annonce", () => {
  const r = poste("deux", { codex: true, agy: true })("etat");
  ok(r.j.verdict === "PRET" && r.j.disponibles.length === 2 && r.j.annonce === null, `${r.j.verdict} ${r.j.annonce}`);
});
check("INSTALLÉ SANS CONNEXION : Antigravity installé, non connecté, n'est pas disponible", () => {
  const p = poste("agy-sans-connexion");
  mkdirSync(join(p("etat", "--a-blanc").H, "Local", "agy", "bin"), { recursive: true });
  writeFileSync(join(T, "agy-sans-connexion", "Local", "agy", "bin", "agy.exe"), "");
  const r = p("etat", "--a-blanc");
  ok(r.j.agents.antigravity.installe && !r.j.agents.antigravity.disponible, JSON.stringify(r.j.agents));
});

// PARTIEL (TF-2856, RT-50 du lot Produit-82 20261125b) : un faux Codex (un script node posé là où le
// lanceur cherche codex.js) écrit ses livrables puis ne rend jamais la main ; le délai du lanceur
// (--delai 1, marge ramenée à 1 s par AGENT_TIERS_MARGE_S) le coupe. Aucun agent réel n'est lancé.
const FAUX_ECRIT = `const fs = require("fs"), path = require("path");
const d = process.argv[process.argv.indexOf("-C") + 1];
fs.writeFileSync(path.join(d, "maquette.html"), "<html>complet</html>");
fs.writeFileSync(path.join(d, "DIRECTION.md"), "# Direction");
fs.writeFileSync(path.join(d, "consigne-recue.txt"), fs.existsSync(path.join(d, "CONSIGNE-AGENT.md")) ? fs.readFileSync(path.join(d, "CONSIGNE-AGENT.md"), "utf8") : process.argv[process.argv.length - 1]);
`;
const FAUX_BLOQUE = FAUX_ECRIT + "setInterval(() => {}, 1000);\n";
const FAUX_PLANTE = FAUX_ECRIT + "process.exit(1);\n";
const FAUX_MUET = "setInterval(() => {}, 1000);\n";
const FAUX_UN_SEUL = `const fs = require("fs"), path = require("path");
const d = process.argv[process.argv.indexOf("-C") + 1];
fs.writeFileSync(path.join(d, "maquette.html"), "<html>complet</html>");
setInterval(() => {}, 1000);
`;
const FAUX_BREF = FAUX_ECRIT + `const o = process.argv.indexOf("-o"); fs.writeFileSync(process.argv[o + 1], "direction rendue"); `;
const concevoirFaux = (nom, js, ...plus) => {
  const p = poste(nom, { codex: true, codexJs: js, env: { AGENT_TIERS_MARGE_S: "1" } });
  const d = join(T, `dossier-${nom}`); mkdirSync(d);
  return p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "1", ...plus);
};
check("PARTIEL : délai atteint, livrables écrits (déclarés) → PARTIEL, code 4, fichiers nommés", () => {
  const r = concevoirFaux("partiel-declare", FAUX_BLOQUE, "--livrables", "maquette.html,DIRECTION.md");
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(["maquette.html", "DIRECTION.md"].every((f) => (r.j.livrables || []).includes(f)), JSON.stringify(r.j.livrables));
  ok(/délai/.test(r.j.motif || "") && /juge/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
});
check("PARTIEL : délai atteint, livrables écrits (non déclarés) → PARTIEL, fichiers écrits nommés", () => {
  const r = concevoirFaux("partiel-nu", FAUX_BLOQUE);
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(["maquette.html", "DIRECTION.md"].every((f) => (r.j.livrables || []).includes(f)), JSON.stringify(r.j.livrables));
});
check("ROUGE : délai atteint, aucun fichier écrit → FAIL, code 1", () => {
  const r = concevoirFaux("muet", FAUX_MUET);
  ok(r.j.verdict === "FAIL" && r.code === 1, `verdict ${r.j.verdict}, exit ${r.code}`);
});
check("ROUGE : délai atteint, un livrable déclaré manque → FAIL qui nomme le manquant", () => {
  const r = concevoirFaux("un-seul", FAUX_UN_SEUL, "--livrables", "maquette.html,DIRECTION.md");
  ok(r.j.verdict === "FAIL" && r.code === 1, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok((r.j.livrables_manquants || []).join() === "DIRECTION.md", JSON.stringify(r.j.livrables_manquants));
});
check("ROUGE : plantage sans délai atteint, fichiers écrits → FAIL (un plantage n'est pas un délai)", () => {
  const r = concevoirFaux("plante", FAUX_PLANTE, "--livrables", "maquette.html,DIRECTION.md");
  ok(r.j.verdict === "FAIL" && r.code === 1, `verdict ${r.j.verdict}, exit ${r.code}`);
});
check("VERT : un agent qui rend dans le délai reste PASS, code 0", () => {
  const p = poste("bref", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, "dossier-bref"); mkdirSync(d);
  const r = p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code}`);
});
check("BORNE : la consigne de concevoir borne la vérification de l'agent ; celle de relire n'en porte pas", () => {
  const p = poste("borne", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, "dossier-borne"); mkdirSync(d);
  p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  const recue = readFileSync(join(d, "consigne-recue.txt"), "utf8");
  ok(/Borne de vérification/.test(recue) && /10 secondes/.test(recue) && /40 secondes/.test(recue), recue.slice(-400));
  ok(recue.indexOf("Relis le fichier") < recue.indexOf("Borne de vérification"), "la borne doit suivre la consigne");
  const d2 = join(T, "dossier-borne-relire"); mkdirSync(d2);
  p("relire", "--agent", "codex", "--dossier", d2, "--consigne", C, "--delai", "40");
  ok(!/Borne de vérification/.test(readFileSync(join(d2, "consigne-recue.txt"), "utf8")), "borne présente dans relire");
});

// TF-2908 (RT-69 du lot Produit-82 20261127e) : le geste concevoir joint l'extrait des règles jugées par les oracles du socle.
// Un faux Codex écrit la consigne qu'il reçoit ; l'extrait se lit dans references/regles-jugees-concevoir.md, jamais dans le code.
check("TF-2908 VERT : concevoir joint l'extrait des règles jugées et les commandes à rejouer, entre la consigne et la borne", () => {
  const p = poste("regles", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5", FORGE_ROOT: "C:\\racine-test" } });
  const d = join(T, "dossier-regles"); mkdirSync(d);
  p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  const recue = readFileSync(join(d, "consigne-recue.txt"), "utf8");
  for (const motif of [/data-overlap-ok/, /multiple de 4/, /4,5:1/, /\[data-theme="dark"\]/, /`:root`/, /render_page\.py/, /run-oracles-design\.mjs/])
    ok(motif.test(recue), `l'extrait ne porte pas ${motif} : ${recue.slice(-600)}`);
  ok(/C:\/racine-test\/digit-ai-forge-design\/oracles\/run-oracles-design\.mjs/.test(recue) && !recue.includes("{FORGE_ROOT}"), "{FORGE_ROOT} doit être remplacé par la racine du parc");
  ok(recue.indexOf("Relis le fichier") < recue.indexOf("Règles que la Factory juge") && recue.indexOf("Règles que la Factory juge") < recue.indexOf("Borne de vérification"), "ordre : consigne, règles, borne");
});
check("TF-2908 ROUGE : relire n'en porte pas ; concevoir sans racine de parc le dit", () => {
  const p = poste("regles-relire", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5", FORGE_ROOT: "" } });
  const d = join(T, "dossier-regles-relire"); mkdirSync(d);
  p("relire", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  ok(!/Règles que la Factory juge|data-overlap-ok/.test(readFileSync(join(d, "consigne-recue.txt"), "utf8")), "relire porte l'extrait");
  const d2 = join(T, "dossier-regles-sans-racine"); mkdirSync(d2);
  p("concevoir", "--agent", "codex", "--dossier", d2, "--consigne", C, "--delai", "40");
  ok(/<racine du parc>/.test(readFileSync(join(d2, "consigne-recue.txt"), "utf8")), "sans FORGE_ROOT, la racine doit rester nommée « <racine du parc> »");
});
check("TF-2908 ROUGE : l'extrait se lit dans le fichier de référence (marqueur jetable), et son absence est un refus", () => {
  const copie = join(T, "copie-skill"); mkdirSync(join(copie, "scripts"), { recursive: true }); mkdirSync(join(copie, "references")); writeFileSync(join(copie, "references", "modeles-tiers.json"), readFileSync(join(dirname(SCRIPT), "..", "references", "modeles-tiers.json")));
  writeFileSync(join(copie, "scripts", "agent-tiers.mjs"), readFileSync(SCRIPT, "utf8"));
  const p = poste("regles-copie", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5" } });
  const sans = p.avec(join(copie, "scripts", "agent-tiers.mjs"), "concevoir", "--agent", "codex", "--dossier", J, "--consigne", C, "--delai", "40");
  ok(sans.code === 2 && /référence absent/.test(sans.j.message || ""), `fichier absent : exit ${sans.code} ${sans.j.message}`);
  writeFileSync(join(copie, "references", "regles-jugees-concevoir.md"), "## Règles que la Factory juge\nMARQUEUR-JETABLE-2908 {FORGE_ROOT}\n");
  // TF-3253 : le lanceur exige l'oracle des secrets du skill frère quality-oracles avant concevoir ; la copie le trouve à côté, comme un skill installé.
  // Lot 1 du challenge ISTO (1.20.0) : sans porte des noms, la copie rendrait NON_VERIFIE et n'enverrait rien ; elle trouve donc aussi la porte réelle et la garde
  // des formules de nommage, comme un skill installé (la table fictive de cette recette est posée sur le poste).
  const qo = join(T, "quality-oracles", "scripts"); mkdirSync(join(qo, "lib"), { recursive: true });
  for (const f of ["oracle-secrets.mjs", "lib/contrat.mjs", "lib/perimetre.mjs", "oracle-nom-client-publie.mjs", "lib/noms-texte.mjs"]) writeFileSync(join(qo, ...f.split("/")), readFileSync(join(dirname(SCRIPT), "..", "..", "quality-oracles", "scripts", ...f.split("/"))));
  const d = join(T, "dossier-regles-copie"); mkdirSync(d);
  const avec = p.avec(join(copie, "scripts", "agent-tiers.mjs"), "concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  ok(avec.code === 0 && /MARQUEUR-JETABLE-2908/.test(readFileSync(join(d, "consigne-recue.txt"), "utf8")), `marqueur absent : exit ${avec.code}`);
});

// TF-3186 (14/12/2026, récidive de TF-2908, classe brief-sans-regles-de-socle) — L'EXTRAIT CITE LES RÈGLES QUE CODEX ET GEMINI ÉCHOUAIENT.
// LE FAIT. Sur 6 slides conçues par Codex et Gemini, oracle-tokens T8 et oracle-bascule B-T3 échouaient 6 fois sur 6, B-T1 et oracle-surcouche SC4
// 3 fois sur 3 chez Gemini ; les slides de Claude passaient. L'extrait n'en disait rien. Le contrôle lit le fichier de référence : chaque identifiant
// y figure sur une ligne qui porte aussi le jeton ou le motif concret de la règle (un identifiant seul ne dit pas quoi écrire), et le même contrôle
// refuse l'extrait d'avant (les règles 6 à 8 retirées). Le lanceur les transmet : un faux Codex écrit la consigne qu'il reçoit.
const REGLES_3186 = [
  ["T8", ["--focus-anneau", "--focus-decalage"]],
  ["B-T1", [".theme-toggle"]],
  ["B-T3", ["localStorage"]],
  ["SC4", ["color-scheme: light", "color-scheme: dark"]],
];
const regleManquante = (texte) => {
  const manques = [];
  const lignes = texte.split("\n");
  for (const [id, motifs] of REGLES_3186) {
    const porteuses = lignes.filter((l) => new RegExp(`(^|[^A-Za-z0-9-])${id}([^A-Za-z0-9]|$)`).test(l));
    const complet = porteuses.some((l) => motifs.every((m) => l.includes(m)));
    if (!complet) manques.push(`${id} (${porteuses.length ? "sans " + motifs.join(" + ") + " sur sa ligne" : "absent"})`);
  }
  return manques;
};
check("TF-3186 VERT : l'extrait cite T8, B-T1, B-T3 et SC4, chacun avec son jeton ou son motif concret", () => {
  const texte = readFileSync(join(dirname(SCRIPT), "..", "references", "regles-jugees-concevoir.md"), "utf8");
  const manques = regleManquante(texte);
  ok(manques.length === 0, `règle(s) absente(s) de l'extrait : ${manques.join(" ; ")}`);
});
check("TF-3186 ROUGE : l'extrait d'avant (règles 6 à 8 retirées) est refusé pour les 4 identifiants, et un identifiant sans son motif l'est aussi", () => {
  const texte = readFileSync(join(dirname(SCRIPT), "..", "references", "regles-jugees-concevoir.md"), "utf8");
  // T18 (15/12/2026) : l'extrait ne porte plus de « Commandes à rejouer » (le pilote joue les oracles au retour) ; les règles 6 à 8 finissent
  // où commence la règle 9, et l'extrait d'avant reste celui des règles 1 à 5 et 9 et suivantes.
  const debut = texte.indexOf("6. **Anneau de focus"), fin = texte.indexOf("\n9. **");
  ok(debut > 0 && fin > debut, "les règles 6 à 8 sont introuvables dans le fichier de référence");
  const ancien = texte.slice(0, debut) + texte.slice(fin);
  const manquesAncien = regleManquante(ancien);
  ok(manquesAncien.length === 4 && ["T8", "B-T1", "B-T3", "SC4"].every((id) => manquesAncien.some((m) => m.startsWith(id + " "))), `l'extrait d'avant n'est pas refusé pour les 4 : ${manquesAncien.join(" ; ")}`);
  const sansMotif = regleManquante("7. **Bascule (B-T1, B-T3).** Un bouton persisté.\n6. **Focus (T8).** Un anneau.\n8. **color-scheme (SC4).** Un schéma.\n");
  ok(sansMotif.length === 4 && sansMotif.every((m) => /sans /.test(m)), `un identifiant sans son motif doit être refusé : ${sansMotif.join(" ; ")}`);
});
check("TF-3186 : concevoir transmet T8, B-T1, B-T3 et SC4 à l'agent tiers, entre la consigne et la borne", () => {
  const p = poste("regles-3186", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5", FORGE_ROOT: "C:\\racine-test" } });
  const d = join(T, "dossier-regles-3186"); mkdirSync(d);
  p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  const recue = readFileSync(join(d, "consigne-recue.txt"), "utf8");
  const manques = regleManquante(recue);
  ok(manques.length === 0, `la consigne reçue par Codex ne porte pas : ${manques.join(" ; ")}`);
  ok(recue.indexOf("Relis le fichier") < recue.indexOf("--focus-anneau") && recue.indexOf("color-scheme: dark") < recue.indexOf("Borne de vérification"), "ordre : consigne, règles, borne");
});

// TF-2907 (RT-68 du lot Produit-82 20261127d) : « pour chaque LLM, Claude, Codex et Gemini » a été lu comme un tableau de bord par modèle
// suivi, sans charger ce skill. La description nomme le cas et le corps prescrit le compte des livrables avant le premier fichier.
check("TF-2907 : la description nomme le concepteur tiers d'un livrable (≤ 1024 car.) et le corps prescrit le compte avant le premier fichier", () => {
  const skill = readFileSync(join(dirname(SCRIPT), "..", "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(skill);
  ok(fm, "frontmatter introuvable");
  const m = /^description:\s*>\s*\n((?:  .*\n?)+)/m.exec(fm[1] + "\n");
  ok(m, "description introuvable");
  const description = m[1].split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
  ok(description.length <= 1024, `description de ${description.length} caractères`);
  ok(/une demande nomme Codex, Gemini ou un autre modèle comme concepteur d'un livrable/.test(description), "le cas n'est pas nommé dans la description");
  const corps = skill.slice(fm[0].length);
  const i = corps.indexOf("## Avant le premier fichier : compter les livrables"), j = corps.search(/## Les \d+ gestes/);
  ok(i >= 0 && j > i, "section « Avant le premier fichier » absente ou après les 3 gestes");
  const section = corps.slice(i, j);
  ok(/types de livrable × concepteurs ×\s+variantes par concepteur = total/.test(section) && /2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18/.test(section), "le compte des livrables n'est pas prescrit avec son exemple");
});

// TF-3133 : pour un document, le challenge du Trio produit dans le même tour la version corrigée, sous un nouvel indice, jugée par l'oracle
// du domaine (consigne du porteur : « C'est bien l'objectif du challenge du Trio. »). Le prédicat se joue sur la ligne d'avant (rouge : il refuse)
// et sur la ligne du SKILL.md (vert : il accepte) ; les 5 autres lignes de la table du Trio restent en place.
check("TF-3133 ROUGE→VERT : la ligne « un document » de la table du Trio prescrit la version corrigée, sous un nouvel indice, jugée par l'oracle du domaine", () => {
  const ligneDocument = (texte) => texte.split("\n").find((l) => l.startsWith("| un document, un prompt, une analyse |")) || "";
  const prescrit = (ligne) => /version corrigée/.test(ligne) && /même tour/.test(ligne) && /nouvel indice/.test(ligne) && /oracle du domaine/.test(ligne);
  const avant = "| un document, un prompt, une analyse | l'écrit | `relire` à charge ; un défaut vu par un seul se recompte à la source |";
  ok(!prescrit(avant), "le prédicat accepte la ligne d'avant : le cas rouge ne prouve rien");
  const skill = readFileSync(join(dirname(SCRIPT), "..", "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
  const ligne = ligneDocument(skill);
  ok(ligne, "ligne « un document » absente de la table du Trio");
  ok(prescrit(ligne), `la ligne ne prescrit pas la version corrigée : ${ligne.slice(0, 160)}`);
  ok(/`relire` à charge ; un défaut vu par un seul se recompte à la source/.test(ligne), "la part de Codex et de Gemini a changé");
  for (const debut of ["| un design, une maquette, une direction |", "| une question, un choix, une étude |", "| une image |", "| un enregistrement audio |", "| du code |"]) ok(skill.includes(debut), `ligne de la table disparue : ${debut}`);
});

// TF-2915 (RT du lot Produit-79, ledger seq 1278) : `relire --agent antigravity --json` a rendu FAIL en 16 s, « json illisible », parce que
// le modèle a tenté une commande que le mode sans interaction refuse (« a tool required the "command" permission that headless mode
// cannot prompt for ») ; le même geste réussit quand la consigne interdit les commandes en tête. Un faux Antigravity (script JS posé par
// AGENT_TIERS_AGY_JS, jamais l'agent réel) écrit la consigne qu'il reçoit et rend la sortie simulée de chaque cas.
const REFUS_PERMISSION = 'a tool required the "command" permission that headless mode cannot prompt for';
const fauxAgy = (nom, corps) => { const f = join(T, `faux-agy-${nom}.js`); writeFileSync(f, `const fs = require("fs"), path = require("path");
fs.writeFileSync(path.join(process.cwd(), "consigne-recue.txt"), fs.existsSync(path.join(process.cwd(), "CONSIGNE-AGENT.md")) ? fs.readFileSync(path.join(process.cwd(), "CONSIGNE-AGENT.md"), "utf8") : process.argv[process.argv.indexOf("-p") + 1]);
${corps}
`); return f; };
const relireFaux = (nom, js, geste = "relire", ...plus) => {
  const p = poste(`agy-${nom}`, { agy: true, env: { AGENT_TIERS_AGY_JS: js, AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, `dossier-agy-${nom}`); mkdirSync(d);
  writeFileSync(join(d, "note.md"), "Note à relire en entier.\n");   // T1 puis V4 (trio-1.14) : un JSON de relecture ne rend PASS que s'il prouve sa lecture par un contenu ; la ligne que les faux agents citent (15 caractères au moins, V6)
  const r = p(geste, "--agent", "antigravity", "--dossier", d, "--consigne", C, "--delai", "40", ...plus);
  return { ...r, d, consigne: existsSync(join(d, "consigne-recue.txt")) ? readFileSync(join(d, "consigne-recue.txt"), "utf8") : "" };
};
const FAUX_AGY_REFUS_STDERR = fauxAgy("refus-stderr", `process.stderr.write(${JSON.stringify(`Error: ${REFUS_PERMISSION}\n`)}); process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Je n'ai pas pu terminer la relecture." })); process.exit(0);`);
const FAUX_AGY_REFUS_ECHEC = fauxAgy("refus-echec", `process.stdout.write(JSON.stringify({ status: "ERROR", response: 'Error: ${REFUS_PERMISSION}' })); process.exit(1);`);
const FAUX_AGY_JSON = fauxAgy("json", `process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "\`\`\`json\\n{\\"score\\": 8, \\"fichiers_lus\\": [\\"note.md\\"], \\"preuves_lecture\\": [{\\"fichier\\": \\"note.md\\", \\"ligne\\": 1, \\"extrait\\": \\"Note à relire en entier.\\"}]}\\n\`\`\`" })); process.exit(0);`);
const FAUX_AGY_PROSE = fauxAgy("prose", `process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Voici ma relecture en prose, sans JSON." })); process.exit(0);`);
const FAUX_AGY_REPRIS = fauxAgy("repris", `process.stderr.write(${JSON.stringify(`Warning: ${REFUS_PERMISSION}\n`)}); process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "\`\`\`json\\n{\\"score\\": 7, \\"fichiers_lus\\": [\\"note.md\\"], \\"preuves_lecture\\": [{\\"fichier\\": \\"note.md\\", \\"ligne\\": 1, \\"extrait\\": \\"Note à relire en entier.\\"}]}\\n\`\`\`" })); process.exit(0);`);
check("TF-2915 ROUGE→VERT : une commande refusée en mode sans interaction (erreur sur stderr) rend un motif lisible, plus « json illisible »", () => {
  const r = relireFaux("refus-stderr", FAUX_AGY_REFUS_STDERR, "relire", "--json");
  ok(r.j.verdict === "FAIL" && r.code === 1, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(!/json illisible/.test(r.j.statut || ""), `statut : ${r.j.statut}`);
  ok(/permission refusée/.test(r.j.statut || "") && /command/.test(r.j.statut || ""), `statut : ${r.j.statut}`);
  ok(/mode sans interaction/.test(r.j.motif || "") && /commande/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
  ok(r.j.outil_refuse === "command", `outil_refuse : ${r.j.outil_refuse}`);
});
check("TF-2915 ROUGE→VERT : le même refus rendu dans la réponse d'un agent en échec porte le même motif", () => {
  const r = relireFaux("refus-echec", FAUX_AGY_REFUS_ECHEC, "relire", "--json");
  ok(r.j.verdict === "FAIL" && r.code === 1 && /permission refusée/.test(r.j.statut || "") && r.j.outil_refuse === "command", `verdict ${r.j.verdict}, statut ${r.j.statut}`);
});
check("TF-2915 VERT : un JSON valide reste PASS (code 0), et un refus tenté puis repris est noté sans casser le verdict", () => {
  const a = relireFaux("json", FAUX_AGY_JSON, "relire", "--json");
  ok(a.j.verdict === "PASS" && a.code === 0 && a.j.json && a.j.json.score === 8 && !a.j.motif, `verdict ${a.j.verdict}, exit ${a.code}`);
  const b = relireFaux("repris", FAUX_AGY_REPRIS, "relire", "--json");
  ok(b.j.verdict === "PASS" && b.code === 0 && b.j.json && b.j.json.score === 7, `verdict ${b.j.verdict}, exit ${b.code}`);
  ok(b.j.refus_permission_tente === "command", `refus tenté non noté : ${b.j.refus_permission_tente}`);
});
check("TF-2915 ROUGE : une prose sans JSON, sans refus de permission, reste « json illisible » (le motif ne masque pas les autres échecs)", () => {
  const r = relireFaux("prose", FAUX_AGY_PROSE, "relire", "--json");
  // TF-3283 : ce cas posait `!r.j.motif` (un FAIL sans motif) ; la garde de fin() donne désormais un motif à tout FAIL. L'intention du cas tient : le motif de
  // permission ne masque pas l'échec, et le motif posé nomme le statut « json illisible », sans outil refusé.
  ok(r.j.verdict === "FAIL" && r.j.statut === "json illisible" && !r.j.outil_refuse && !/permission/.test(r.j.motif || "") && /json illisible/.test(r.j.motif || ""), `verdict ${r.j.verdict}, statut ${r.j.statut}, motif ${r.j.motif}`);
});
check("TF-2915 VERT : la consigne de relire chez Antigravity interdit les commandes, en tête ; celle de concevoir ne l'interdit pas", () => {
  const r = relireFaux("consigne-relire", FAUX_AGY_JSON, "relire", "--json");
  ok(/N'exécute AUCUNE commande/.test(r.consigne), `consigne reçue : ${r.consigne.slice(0, 400)}`);
  ok(r.consigne.indexOf("N'exécute AUCUNE commande") < r.consigne.indexOf("Relis le fichier"), "l'interdit doit précéder la consigne de l'appelant");
  ok(r.consigne.indexOf("N'exécute AUCUNE commande") < 400, "l'interdit doit ouvrir la consigne (en tête)");
  ok(!/Une seule commande par appel/.test(r.consigne), "la consigne de relire ne doit pas autoriser « une commande par appel »");
  const c = relireFaux("consigne-concevoir", FAUX_AGY_JSON, "concevoir");
  ok(!/N'exécute AUCUNE commande/.test(c.consigne) && /Une seule commande par appel/.test(c.consigne), `concevoir : ${c.consigne.slice(0, 300)}`);
});
check("TF-2915 BORNES : le geste relire d'Antigravity n'accorde que read_file, et aucun drapeau de levée de permissions n'est construit", () => {
  const r = jouer("relire", "--agent", "antigravity", "--dossier", J, "--consigne", C);
  ok(!/dangerously|skip-permissions|bypass|danger-full-access/i.test(r.argv), r.argv);
  const src = readFileSync(SCRIPT, "utf8");
  ok(/if \(geste !== "relire"\) allow\.push\(`write_file/.test(src), "les droits d'écriture et de commande ne s'ajoutent qu'hors relire");
});

// TF-2916 (RT du lot Produit-82, ledger seq 438) : 3 maquettes rendues par `concevoir` portaient encore `/*__CHARTE_CSS__*/`, `/*__MOTEUR_JS__*/`
// et `/*__THEME_JS__*/` non remplis, le lanceur a rendu PASS (les fichiers existaient, non vides) et la page plantait au chargement. Avant PASS,
// le lanceur cherche les emplacements de gabarit non remplis et, quand un navigateur de banc est disponible, charge la page et relève les
// erreurs JavaScript ; sinon PARTIEL (code 4) avec le motif, ou PASS qui dit que le chargement n'a pas été vérifié. Un faux Codex écrit les
// maquettes ; le banc est simulé par un script JS (AGENT_TIERS_BANC) ou absent (AGENT_TIERS_PYTHON introuvable) ; le banc réel est joué
// s'il existe sur le poste (SKIP dit sinon).
const PAGE_VIDE = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maquette</title><style>/*__CHARTE_CSS__*/</style></head><body><h1>Tableau de bord</h1><script>/*__MOTEUR_JS__*/ /*__THEME_JS__*/</script></body></html>';
const PAGE_REMPLIE = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maquette</title><style>:root{--c:#123456}body{color:var(--c)}</style></head><body><h1>Tableau de bord</h1><script>document.title = "ok";</script></body></html>';
const PAGE_QUI_PLANTE = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maquette</title></head><body><h1>Tableau de bord</h1><script>initialiserTheme();</script></body></html>';
const fauxMaquette = (html) => `const fs = require("fs"), path = require("path");
const d = process.argv[process.argv.indexOf("-C") + 1];
fs.writeFileSync(path.join(d, "maquette.html"), ${JSON.stringify(html)});
fs.writeFileSync(path.join(d, "DIRECTION.md"), "# Direction");
const o = process.argv.indexOf("-o"); fs.writeFileSync(process.argv[o + 1], "direction rendue");
`;
const BANC_SIMULE = (sortie, code) => { const f = join(T, `banc-${code}-${sortie.erreurs.length}.js`); writeFileSync(f, `process.stdout.write(${JSON.stringify(JSON.stringify(sortie))}); process.exit(${code});\n`); return f; };
const concevoirPage = (nom, html, env = {}, ...plus) => {
  const p = poste(`m-${nom}`, { codex: true, codexJs: fauxMaquette(html), env: { AGENT_TIERS_MARGE_S: "5", ...env } });
  const d = join(T, `dossier-m-${nom}`); mkdirSync(d);
  return p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40", "--livrables", "maquette.html,DIRECTION.md", ...plus);
};
const SANS_BANC = { AGENT_TIERS_PYTHON: join(T, "python-introuvable.exe") };
check("TF-2916 ROUGE→VERT : des emplacements /*__X__*/ non remplis ne rendent plus PASS : PARTIEL (code 4), emplacements nommés dans le motif", () => {
  const r = concevoirPage("gabarit", PAGE_VIDE, SANS_BANC);
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  for (const e of ["/*__CHARTE_CSS__*/", "/*__MOTEUR_JS__*/", "/*__THEME_JS__*/"]) ok((r.j.motif || "").includes(e), `motif sans ${e} : ${r.j.motif}`);
  ok(/maquette\.html/.test(r.j.motif || "") && (r.j.livrables_suspects || []).join() === "maquette.html", `suspects : ${JSON.stringify(r.j.livrables_suspects)}`);
});
check("TF-2916 VERT : une page remplie, banc sans erreur JavaScript → PASS (code 0), le contrôle déclare ce qu'il a vérifié", () => {
  const r = concevoirPage("remplie", PAGE_REMPLIE, { AGENT_TIERS_BANC: BANC_SIMULE({ disponible: true, erreurs: [] }, 0) });
  ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code}, motif ${r.j.motif}`);
  ok(r.j.controle && r.j.controle.emplacements === "aucun emplacement non rempli" && /sans erreur JavaScript/.test(r.j.controle.chargement || ""), JSON.stringify(r.j.controle));
});
check("TF-2916 ROUGE→VERT : une page propre qui lève une erreur JavaScript au chargement (banc) → PARTIEL, erreur citée", () => {
  const r = concevoirPage("plante", PAGE_REMPLIE, { AGENT_TIERS_BANC: BANC_SIMULE({ disponible: true, erreurs: ["pageerror: ReferenceError: initialiserTheme is not defined"] }, 1) });
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(/initialiserTheme is not defined/.test(r.j.motif || "") && /JavaScript/.test(r.j.motif || ""), `motif : ${r.j.motif}`);
  ok(Object.keys(r.j.erreurs_chargement || {}).join() === "maquette.html", JSON.stringify(r.j.erreurs_chargement));
});
check("TF-2916 VERT : sans navigateur de banc, une page sans emplacement vide reste PASS et le dit (« non vérifié »), jamais un faux « sans erreur »", () => {
  const r = concevoirPage("sans-banc", PAGE_REMPLIE, SANS_BANC);
  ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(/^non vérifié/.test((r.j.controle || {}).chargement || "") && !/sans erreur/.test((r.j.controle || {}).chargement || ""), JSON.stringify(r.j.controle));
});
check("TF-2916 VERT : relire ne passe pas ce contrôle (il ne vise que les livrables de concevoir)", () => {
  const p = poste("m-relire", { codex: true, codexJs: fauxMaquette(PAGE_VIDE), env: { AGENT_TIERS_MARGE_S: "5", ...SANS_BANC } });
  const d = join(T, "dossier-m-relire"); mkdirSync(d);
  const r = p("relire", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  ok(r.j.verdict === "PASS" && r.code === 0 && !r.j.controle, `verdict ${r.j.verdict}, controle ${JSON.stringify(r.j.controle)}`);
});
check("TF-2916 ROUGE : un motif du gabarit hors /*__X__*/ (<!--__X__-->, {{X}}, %%X%%, __X__) est vu aussi ; du code ordinaire (__proto__, __dirname, {{x}}) ne l'est pas", () => {
  const vus = concevoirPage("equivalents", '<html><body><!--__CONTENU__--> {{TITRE}} %%PIED%% __MOTEUR__ </body></html>', SANS_BANC);
  ok(vus.j.verdict === "PARTIEL" && ["<!--__CONTENU__-->", "{{TITRE}}", "%%PIED%%", "__MOTEUR__"].every((e) => (vus.j.motif || "").includes(e)), `motif : ${vus.j.motif}`);
  const ordinaire = concevoirPage("ordinaire", '<html><body><script>const o = {}; o.__proto__ = null; const a = {{x:1}}; var __dirname2 = 1; </script></body></html>', SANS_BANC);
  ok(ordinaire.j.verdict === "PASS", `faux positif : ${ordinaire.j.verdict} ${ordinaire.j.motif}`);
});
check("TF-2916 : le délai atteint avec un emplacement non rempli reste PARTIEL et le motif le dit", () => {
  const p = poste("m-delai", { codex: true, codexJs: fauxMaquette(PAGE_VIDE) + "setInterval(() => {}, 1000);\n", env: { AGENT_TIERS_MARGE_S: "1", ...SANS_BANC } });
  const d = join(T, "dossier-m-delai"); mkdirSync(d);
  const r = p("concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "1", "--livrables", "maquette.html,DIRECTION.md");
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /\/\*__CHARTE_CSS__\*\//.test(r.j.motif || ""), `verdict ${r.j.verdict}, motif ${r.j.motif}`);
});
// Le banc réel (Playwright + Chromium), joué seulement s'il existe sur le poste : un script qui plante au chargement, un script correct.
{
  // Le poste factice déplace LOCALAPPDATA : les navigateurs de Playwright se cherchent là où le poste réel les a posés.
  const NAVIGATEURS_REELS = { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "ms-playwright") };
  const essai = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [join(dirname(SCRIPT), "charger-page.py"), "--disponible"], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, timeout: 60000 });
  if (essai.status !== 0) console.log(`  [SKIP] TF-2916 banc réel : navigateur de banc indisponible sur ce poste (${(essai.stdout || essai.stderr || "python absent").toString().trim().slice(0, 160)}) — le chargement n'est pas joué ici`);
  else {
    check("TF-2916 BANC RÉEL ROUGE : une page dont le script appelle une fonction absente est refusée en PARTIEL, l'erreur JavaScript citée", () => {
      const r = concevoirPage("reel-plante", PAGE_QUI_PLANTE, NAVIGATEURS_REELS);
      ok(r.j.verdict === "PARTIEL" && r.code === 4 && /initialiserTheme/.test(r.j.motif || ""), `verdict ${r.j.verdict}, motif ${r.j.motif}`);
    });
    check("TF-2916 BANC RÉEL VERT : une page propre passe, chargement déclaré sans erreur JavaScript", () => {
      const r = concevoirPage("reel-propre", PAGE_REMPLIE, NAVIGATEURS_REELS);
      ok(r.j.verdict === "PASS" && /sans erreur JavaScript/.test((r.j.controle || {}).chargement || ""), `verdict ${r.j.verdict}, ${JSON.stringify(r.j.controle)} ${r.j.motif}`);
    });
  }
}

// TF-3047 (RT-124 du lot Produit-82 20261205a, récidive de TF-2915) : une consigne de relecture commune à Codex et à Antigravity interdisait
// les commandes, comme TF-2915 le demande pour Antigravity. Codex lit ses fichiers par des commandes : il n'a rien lu et a rendu en 48 s un
// JSON au schéma, notes nulles et preuves vides, que le lanceur a classé PASS. Le lanceur donne donc à chaque agent SA consigne d'outil, après
// celle de l'appelant (la dernière prime), et rend PARTIEL un JSON qui ne porte aucune valeur. Les faux agents écrivent la consigne reçue.
const fauxCodexRend = (rendu) => `const fs = require("fs"), path = require("path");
const d = process.argv[process.argv.indexOf("-C") + 1];
fs.writeFileSync(path.join(d, "consigne-recue.txt"), fs.existsSync(path.join(d, "CONSIGNE-AGENT.md")) ? fs.readFileSync(path.join(d, "CONSIGNE-AGENT.md"), "utf8") : process.argv[process.argv.length - 1]);
const o = process.argv.indexOf("-o"); fs.writeFileSync(process.argv[o + 1], ${JSON.stringify(rendu)});
`;
const fauxAgyRend = (nom, rendu) => fauxAgy(nom, `process.stdout.write(JSON.stringify({ status: "SUCCESS", response: ${JSON.stringify(rendu)} })); process.exit(0);`);
const geste = (nom, agent, rendu, { consigne = "Relis le fichier et rends un JSON.", fichiers = {}, args = [], env = {}, verbe = "relire" } = {}) => {
  const js = agent === "codex" ? fauxCodexRend(rendu) : fauxAgyRend(nom, rendu);
  const p = poste(`g-${nom}`, { codex: agent === "codex", agy: agent === "antigravity", codexJs: js, env: { AGENT_TIERS_MARGE_S: "5", ...(agent === "antigravity" ? { AGENT_TIERS_AGY_JS: js } : {}), ...env } });
  const d = join(T, `dossier-g-${nom}`); mkdirSync(d);
  for (const [f, t] of Object.entries(fichiers)) writeFileSync(join(d, f), t);
  const c = join(T, `consigne-g-${nom}.md`); writeFileSync(c, consigne);
  const r = p(verbe, "--agent", agent, "--dossier", d, ...(verbe === "image" ? [] : ["--consigne", c]), "--delai", "40", ...args);
  const recue = join(d, "consigne-recue.txt");
  return { ...r, d, lance: existsSync(recue), consigne: existsSync(recue) ? readFileSync(recue, "utf8") : "" };
};
const JSON_VIDE = '```json\n{"note_globale": null, "notes": {"clarte": null, "rigueur": 0}, "defauts": [], "preuves": [""], "citations": [], "premisses_verifiees": 0, "details": {"vu": false}}\n```';
// T1 : une relecture ne rend PASS que si le JSON prouve la lecture (un extrait vérifié, ou `fichiers_lus` dont un fichier existe dans le dossier). Ces JSON
// déclarent donc les fichiers que les cas qui les emploient posent dans leur dossier (note.md, f0001.py, racine.md) : un seul suffit, les autres sont ignorés.
// Leur défaut porte une `description` et non une `citation` : une citation sans fichier ni ligne est « non vérifiable » et, au-delà de 20 % (T4), rend PARTIEL.
const JSON_PLEIN = '```json\n{"note_globale": 7, "defauts": [{"description": "ligne 12 : « N\'exécute aucune commande »", "gravite": "majeur"}], "fichiers_lus": ["note.md", "f0001.py", "racine.md"]}\n```';
// V4 (campagne trio-1.14) : un nom de fichiers_lus ne prouve plus la lecture. Un cas qui attend PASS rend donc le JSON plein avec, sur son défaut, un extrait
// retrouvé dans SON dossier (15 caractères au moins, V6) ; JSON_PLEIN reste tel quel pour les cas qui ne jugent pas le verdict.
const pleinPour = (fichier, ligne, extrait) => "```json\n" + JSON.stringify({ note_globale: 7, defauts: [{ description: "ligne 12 : « N'exécute aucune commande »", gravite: "majeur", fichier, ligne, extrait }], fichiers_lus: ["note.md", "f0001.py", "racine.md"] }) + "\n```";
const JSON_NOTE_SANS_DEFAUT = '```json\n{"note_globale": null, "defauts": [], "preuves": ["ligne 3 relue : rien à signaler"], "fichiers_lus": ["note.md"], "preuves_lecture": [{"fichier": "note.md", "ligne": 1, "extrait": "Note à relire en entier."}]}\n```';
const CONSIGNE_SANS_COMMANDE = "N'exécute aucune commande, de quelque sorte que ce soit. Relis le fichier note.md et rends un JSON.";
check("TF-3047 ROUGE→VERT : une consigne d'appelant qui interdit les commandes ne vaut pas pour Codex, le lanceur ajoute la consigne inverse APRÈS la sienne", () => {
  const r = geste("codex-sans-commande", "codex", JSON_PLEIN, { consigne: CONSIGNE_SANS_COMMANDE, args: ["--json"] });
  ok(r.lance, `l'agent n'a pas été lancé : ${r.j.message || r.j.verdict}`);
  const i = r.consigne.indexOf("N'exécute aucune commande"), k = r.consigne.lastIndexOf("commandes de lecture seule");
  ok(i >= 0 && k > i, `la consigne inverse (« commandes de lecture seule ») doit suivre celle de l'appelant : ${r.consigne.slice(-600)}`);
  ok(/Get-Content/.test(r.consigne.slice(k - 400)) && /prime/.test(r.consigne.slice(k - 400)), "la consigne d'outil de Codex doit nommer ses commandes de lecture et dire qu'elle prime");
  ok(!/Rappel d'outil \(Antigravity/.test(r.consigne), "la consigne d'Antigravity ne vaut pas pour Codex");
});
check("TF-3047 ROUGE→VERT : chez Antigravity, une consigne d'appelant qui exige des commandes est suivie de l'interdit, qui prime", () => {
  const r = geste("agy-avec-commande", "antigravity", JSON_PLEIN, { consigne: "Lis le fichier avec des commandes shell (cat, grep) puis rends un JSON.", args: ["--json"] });
  ok(r.lance, `l'agent n'a pas été lancé : ${r.j.message || r.j.verdict}`);
  const i = r.consigne.indexOf("avec des commandes shell"), k = r.consigne.lastIndexOf("N'exécute AUCUNE commande");
  ok(i >= 0 && k > i && /prime/.test(r.consigne.slice(k - 300)), `l'interdit doit suivre la consigne de l'appelant : ${r.consigne.slice(-500)}`);
  ok(!/commandes de lecture seule/.test(r.consigne), "la consigne de Codex ne vaut pas pour Antigravity");
});
check("TF-3047 VERT : concevoir et image n'ajoutent aucun rappel d'outil de relire", () => {
  const r = geste("codex-concevoir", "codex", "direction rendue", { verbe: "concevoir" });
  ok(r.lance && !/Rappel d'outil/.test(r.consigne), `rappel présent hors relire : ${r.consigne.slice(-400)}`);
});
check("TF-3047 ROUGE→VERT : un JSON dont aucune valeur n'est renseignée (notes nulles, preuves vides) rend PARTIEL, code 4, jamais PASS — Codex", () => {
  const r = geste("codex-json-vide", "codex", JSON_VIDE, { args: ["--json"] });
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(/vide/.test(r.j.motif || "") && /lu aucun fichier|relu|relance|refais/i.test(r.j.motif || ""), `motif : ${r.j.motif}`);
  ok(r.j.json && r.j.json.note_globale === null, "le JSON rendu reste dans la sortie, pour que Claude le voie");
});
check("TF-3047 ROUGE→VERT : le même JSON vide rend PARTIEL chez Antigravity", () => {
  const r = geste("agy-json-vide", "antigravity", JSON_VIDE, { args: ["--json"] });
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
});
// TF-3053 (RP-229, nouvelle occurrence de TF-3047) : la consigne interdisait les commandes, Codex a rendu en 32 s
// {defauts: [], verdict: null, erreur: "sans exécuter de commande"}, classé PASS ; relancé avec les commandes de lecture : 3 graves, 18 majeurs.
// La phrase d'erreur est une valeur, donc le JSON n'était pas « vide » au sens de TF-3047. Un JSON qui avoue une erreur et ne porte rien d'autre rend FAIL.
const JSON_ERREUR_SEULE = '```json\n{"defauts": [], "verdict": null, "erreur": "sans exécuter de commande"}\n```';
const JSON_ERREUR_ET_DEFAUT = '```json\n{"defauts": [{"description": "ligne 4 : « N\'exécute aucune commande »", "gravite": "majeur", "fichier": "note.md", "ligne": 1, "extrait": "Note à relire en entier."}], "verdict": null, "erreur": "relecture partielle, le fichier annexe était illisible", "fichiers_lus": ["note.md"]}\n```';
check("TF-3053 ROUGE→VERT : un JSON qui porte une clé erreur et un verdict nul, sans autre valeur, rend FAIL (code 1), jamais PASS — Codex et Antigravity", () => {
  for (const [nom, agent] of [["codex-json-erreur", "codex"], ["agy-json-erreur", "antigravity"]]) {
    const r = geste(nom, agent, JSON_ERREUR_SEULE, { args: ["--json"] });
    ok(r.j.verdict === "FAIL" && r.code === 1, `${agent} : verdict ${r.j.verdict}, exit ${r.code}`);
    ok(/sans exécuter de commande/.test(r.j.motif || "") && /rien n'a été lu/.test(r.j.motif || ""), `${agent} : le motif cite la phrase d'erreur de l'agent : ${r.j.motif}`);
    ok(r.j.json && r.j.json.verdict === null, `${agent} : le JSON rendu reste dans la sortie`);
  }
});
check("TF-3053 VERT : une clé erreur à côté d'un défaut renseigné reste PASS (la lecture a eu lieu) ; sans --json aucun contrôle", () => {
  const a = geste("codex-json-erreur-et-defaut", "codex", JSON_ERREUR_ET_DEFAUT, { args: ["--json"], fichiers: { "note.md": "Note à relire en entier.\n" } });
  ok(a.j.verdict === "PASS" && a.code === 0, `un défaut renseigné prouve la lecture : verdict ${a.j.verdict}, exit ${a.code}`);
  const b = geste("codex-erreur-sans-json", "codex", JSON_ERREUR_SEULE);
  ok(b.j.verdict === "PASS" && b.j.json === null, `sans --json : ${b.j.verdict}`);
});
check("TF-3047 VERT : un JSON qui porte une note, ou une seule preuve, reste PASS (code 0) ; sans --json aucun contrôle de JSON", () => {
  ok(geste("codex-json-plein", "codex", pleinPour("note.md", 1, "Note à relire en entier."), { args: ["--json"], fichiers: { "note.md": "Note à relire en entier.\n" } }).j.verdict === "PASS", "JSON plein refusé");
  const b = geste("codex-json-une-preuve", "codex", JSON_NOTE_SANS_DEFAUT, { args: ["--json"], fichiers: { "note.md": "Note à relire en entier.\n" } });
  ok(b.j.verdict === "PASS" && b.code === 0, `une preuve non vide suffit : verdict ${b.j.verdict}, exit ${b.code}`);
  const c = geste("codex-sans-json", "codex", "Relecture en prose : rien à signaler.");
  ok(c.j.verdict === "PASS" && c.j.json === null, `sans --json : ${c.j.verdict}`);
});

// TF-2989 (RT-93 du lot Produit-82 20261201c, récidive de TF-2089, 2105, 2131, 2895, 2924) : `concevoir` envoyait le kit à des services
// tiers sans contrôler les noms réels ; un nom de client réel était à un geste d'être envoyé. Le lanceur passe le dossier jetable (contenu
// et noms de fichiers), et la consigne qui part avec, à la porte des noms avant tout lancement ; un nom trouvé refuse l'envoi, et la sortie
// ne répète jamais le nom : elle dit le nombre d'occurrences et l'emplacement. Les tables de la recette sont des fixtures à noms inventés.
const sansLeNom = (r) => !JSON.stringify(r.j).includes(NOM_FICTIF) && !/Zorglub/i.test(JSON.stringify(r.j));
check(`TF-2989 ROUGE→VERT : un nom interdit dans un fichier du dossier refuse l'envoi (code 2), l'agent n'est pas lancé, le nom n'est pas répété`, () => {
  const r = geste("noms-contenu", "codex", JSON_PLEIN, { fichiers: { "note.md": `# Note\n\nLe client ${NOM_FICTIF} a demandé une refonte.\n`, "propre.md": "rien" }, args: ["--json"] });
  ok(r.code === 2 && r.j.verdict === "REFUS", `exit ${r.code}, verdict ${r.j.verdict}`);
  ok(!r.lance, "l'agent a été lancé alors qu'un nom interdit était dans le dossier");
  ok(/nom interdit/.test(r.j.message || "") && /note\.md:3/.test(r.j.message || "") && !/propre\.md/.test(r.j.message || ""), `message : ${r.j.message}`);
  ok(sansLeNom(r), `le nom est répété dans la sortie : ${JSON.stringify(r.j)}`);
});
check("TF-2989 ROUGE→VERT : un nom interdit dans la consigne, ou dans le prompt d'une image, refuse l'envoi", () => {
  const a = geste("noms-consigne", "codex", JSON_PLEIN, { consigne: `Relis la note du client ${NOM_FICTIF}.`, fichiers: { "note.md": "rien" } });
  ok(a.code === 2 && !a.lance && /consigne/.test(a.j.message || "") && sansLeNom(a), `consigne : exit ${a.code}, ${a.j.message}`);
  const p = poste("g-noms-image", { codex: true, codexJs: fauxCodexRend("ok"), env: { AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, "dossier-g-noms-image"); mkdirSync(d);
  const b = p("image", "--agent", "codex", "--dossier", d, "--prompt", `un phare pour ${NOM_FICTIF}`, "--nom", "phare.png", "--delai", "40");
  ok(b.code === 2 && b.j.verdict === "REFUS" && sansLeNom(b) && !existsSync(join(d, "consigne-recue.txt")), `image : exit ${b.code}, ${b.j.message}`);
});
check("TF-2989 ROUGE→VERT : un nom interdit dans le NOM d'un fichier refuse l'envoi sans afficher le chemin", () => {
  const r = geste("noms-chemin", "codex", JSON_PLEIN, { fichiers: { [`${NOM_FICTIF}-brief.md`]: "rien" } });
  ok(r.code === 2 && !r.lance && /chemin/.test(r.j.message || "") && sansLeNom(r), `exit ${r.code}, message ${r.j.message}`);
});
check("TF-2989 ROUGE→VERT : un nom de PRODUIT de la table des produits refuse l'envoi de même, et concevoir est couvert", () => {
  const r = geste("noms-produit", "codex", "direction rendue", { verbe: "concevoir", fichiers: { "brief.md": "Maquette pour Produit-Fictif-Quark, tableau de bord." } });
  ok(r.code === 2 && !r.lance && /nom interdit/.test(r.j.message || "") && !/Quark/.test(JSON.stringify(r.j)), `exit ${r.code}, message ${r.j.message}`);
});
check("TF-2989 VERT : un dossier propre part, et la sortie dit ce que la porte a contrôlé (controle_noms)", () => {
  const r = geste("noms-propre", "codex", pleinPour("note.md", 1, "Une note sans aucun nom de la table."), { fichiers: { "note.md": "Une note sans aucun nom de la table." }, args: ["--json"] });
  ok(r.j.verdict === "PASS" && r.code === 0 && r.lance, `verdict ${r.j.verdict}, exit ${r.code}`);
  ok(r.j.controle_noms && r.j.controle_noms.verdict === "PASS" && r.j.controle_noms.fichiers === 1 && r.j.controle_noms.produits === "jouée", JSON.stringify(r.j.controle_noms));
});
// Lot 1 du challenge ISTO (1.20.0, contrainte « aucun nom de client chez un tiers ») : ce cas attendait l'envoi parti, nom compris, faute de table ; rien ne part plus.
check("TF-2989 et lot 1 du challenge ISTO ROUGE→VERT : sans table des noms sur le poste, rien ne part (NON_VERIFIE en code 0, agent non lancé, Claude fait le geste seul), jamais un faux « sans nom »", () => {
  const r = geste("noms-sans-table", "codex", pleinPour("note.md", 1, `un nom ${NOM_FICTIF}`), { fichiers: { "note.md": `un nom ${NOM_FICTIF}` }, args: ["--json"],
    env: { FORGE_NOMS_INTERDITS: join(T, "table-introuvable.json"), FORGE_PRODUITS_PSEUDO: join(T, "table-introuvable.json"), FORGE_ROOT: join(T, "racine-sans-canal") } });
  ok(r.code === 0 && r.j.verdict === "NON_VERIFIE" && !r.lance && /Claude fait le geste seul/.test(r.j.message || "") && sansLeNom(r), `exit ${r.code} ${r.j.verdict} ${r.j.message || ""} ; agent lancé : ${r.lance}`);
  ok(r.j.controle_noms && r.j.controle_noms.verdict === "NON_VERIFIE" && /table/.test(r.j.controle_noms.motif || ""), JSON.stringify(r.j.controle_noms));
});
check("TF-2989 ROUGE→VERT : la voie --a-blanc refuse aussi un nom interdit (la recette voit le même refus que le vrai lancement)", () => {
  const d = join(T, "dossier-noms-a-blanc"); mkdirSync(d); writeFileSync(join(d, "note.md"), `client ${NOM_FICTIF}`);
  const r = jouer("relire", "--agent", "codex", "--dossier", d, "--consigne", C);
  ok(r.code === 2 && r.j.verdict === "REFUS" && !JSON.stringify(r.j).includes(NOM_FICTIF), `exit ${r.code}`);
});

// RP-231 et RP-232 du produit digit-ai-marketing (05/12/2026) : faute de geste de transcription, 9 h 36 d'audio ont été transcrites par
// l'API Gemini sur une clé, alors que l'abonnement du porteur suffisait (18 min 45 s en 503 s par Antigravity, 88,4 % des mots de l'API
// retrouvés). Le geste transcrire confie l'audio à Antigravity seul et juge le transcript rendu. Un faux Antigravity écrit le transcript.
const TOURS_OK = { tours: [{ t: "00:00", locuteur: "Locuteur 1", texte: "Bonjour à tous." }, { t: "07:30", locuteur: "Nicolas", texte: "On regarde la feuille de route." }, { t: "18:40", locuteur: "Locuteur 1", texte: "Merci, à mercredi." }] };
const transcrireFaux = (nom, ecrit, ...plus) => {
  const js = fauxAgy(`tr-${nom}`, `${ecrit === null ? "" : `fs.writeFileSync(path.join(process.cwd(), "transcript.json"), ${JSON.stringify(typeof ecrit === "string" ? ecrit : JSON.stringify(ecrit))});`}
process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Transcript écrit." })); process.exit(0);`);
  const p = poste(`tr-${nom}`, { agy: true, env: { AGENT_TIERS_AGY_JS: js, AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, `dossier-tr-${nom}`); mkdirSync(d); writeFileSync(join(d, "extrait.mp3"), "ID3 audio factice");
  const r = p("transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3", "--delai", "40", ...plus);
  return { ...r, consigne: existsSync(join(d, "consigne-recue.txt")) ? readFileSync(join(d, "consigne-recue.txt"), "utf8") : "" };
};
check("RP-232 VERT : transcrire chez Antigravity écrit dans son dossier (accept-edits, bac à sable), délai 900 s, sans drapeau de levée", () => {
  const d = join(T, "dossier-tr-a-blanc"); mkdirSync(d); writeFileSync(join(d, "extrait.mp3"), "x");
  const r = jouer("transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3");
  ok(r.code === 0 && r.argv.includes("--mode accept-edits") && r.argv.includes("--sandbox") && r.argv.includes("--print-timeout 900s"), `exit ${r.code} ${r.j.message || ""} ${r.argv}`);
  ok(!/dangerously|skip-permissions|bypass|danger-full-access/i.test(r.argv), r.argv);
});
check("RP-232 ROUGE : transcrire chez Codex, sans --audio, avec un chemin, ou sur un audio absent est refusé (code 2)", () => {
  const d = join(T, "dossier-tr-refus"); mkdirSync(d); writeFileSync(join(d, "extrait.mp3"), "x");
  ok(jouer("transcrire", "--agent", "codex", "--dossier", d, "--audio", "extrait.mp3").code === 2, "Codex accepté");
  ok(jouer("transcrire", "--agent", "antigravity", "--dossier", d).code === 2, "sans --audio accepté");
  ok(jouer("transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "../extrait.mp3").code === 2, "chemin accepté");
  ok(jouer("transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "absent.mp3").code === 2, "audio absent accepté");
  ok(jouer("transcrire", "--agent", "antigravity", "--dossier", d, "--audio", "extrait.mp3", "--nom", "t.txt").code === 2, "--nom non JSON accepté");
});
check("RP-232 VERT : un transcript complet rend PASS, le contrôle compte tours, mots, dernier horodatage et locuteurs ; la consigne nomme l'audio, sans règles de maquette", () => {
  const r = transcrireFaux("ok", TOURS_OK, "--duree", "1125");
  ok(r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code}, motif ${r.j.motif}`);
  ok(r.j.controle && r.j.controle.tours === 3 && r.j.controle.dernier === "18:40" && r.j.controle.locuteurs.length === 2 && r.j.controle.couverture === "100 %", JSON.stringify(r.j.controle));
  ok(/extrait\.mp3/.test(r.consigne) && /aucun programme de transcription/.test(r.consigne) && /"tours"/.test(r.consigne), r.consigne.slice(0, 500));
  ok(!/Règles que la Factory juge|Borne de vérification|Rappel d'outil/.test(r.consigne), "règles de maquette ou borne de concevoir présentes");
});
check("RP-232 ROUGE : un agent qui dit ne pas entendre l'audio rend FAIL (code 1) avec son motif ; aucun fichier écrit rend FAIL", () => {
  const a = transcrireFaux("sourd", { tours: [], erreur: "aucun outil ne lit ce fichier audio" });
  ok(a.j.verdict === "FAIL" && a.code === 1 && /ne pas entendre.*aucun outil ne lit/.test(a.j.motif || ""), `verdict ${a.j.verdict}, motif ${a.j.motif}`);
  const b = transcrireFaux("muet", null);
  ok(b.j.verdict === "FAIL" && b.code === 1 && /aucun transcript/.test(b.j.motif || ""), `verdict ${b.j.verdict}, motif ${b.j.motif}`);
  const c = transcrireFaux("prose", "Voici la transcription : bonjour à tous.");
  ok(c.j.verdict === "FAIL" && /pas un JSON/.test(c.j.motif || ""), `verdict ${c.j.verdict}, motif ${c.j.motif}`);
});
check("RP-232 ROUGE→PARTIEL : un transcript tronqué (sous 85 % de --duree) ou aux horodatages en recul rend PARTIEL (code 4), jamais PASS", () => {
  const a = transcrireFaux("tronque", { tours: TOURS_OK.tours.slice(0, 2) }, "--duree", "1125");
  ok(a.j.verdict === "PARTIEL" && a.code === 4 && /tronqué/.test(a.j.motif || ""), `verdict ${a.j.verdict}, motif ${a.j.motif}`);
  const b = transcrireFaux("recul", { tours: [TOURS_OK.tours[0], TOURS_OK.tours[2], TOURS_OK.tours[1]] });
  ok(b.j.verdict === "PARTIEL" && b.code === 4 && /recul/.test(b.j.motif || ""), `verdict ${b.j.verdict}, motif ${b.j.motif}`);
});
check("RP-232 ROUGE→PARTIEL : des horodatages au-delà de l'audio (dernier à 21:57 pour 1 125 s, recette réelle du 05/12/2026) rendent PARTIEL", () => {
  const r = transcrireFaux("au-dela", { tours: [...TOURS_OK.tours, { t: "21:57", locuteur: "Locuteur 2", texte: "Tu vois ?" }] }, "--duree", "1125");
  ok(r.j.verdict === "PARTIEL" && r.code === 4 && /au-delà de l'audio/.test(r.j.motif || "") && r.j.controle.couverture === "117 %", `verdict ${r.j.verdict}, motif ${r.j.motif}`);
});

// TF-3097 (Produit-82 20261206f, RT-155) : la copie remise au relecteur tiers est pseudonymisée, donc les noms de ses fichiers changent ; Codex a
// plafonné sa note à 40 sur un « fichier absent » qui n'existait que sous son nom d'emprunt (note sans plafond : 74). Le lanceur dit donc, dans
// la consigne de relire, qu'un chemin sous nom d'emprunt ne se juge pas par son existence, et `--correspondance <table>` remet au relecteur la
// table nom d'emprunt => chemin lisible, déposée dans le dossier jetable ; la table passe par la porte des noms comme tout le dossier.
const TABLE_CHEMINS = join(T, "table-chemins.txt");
writeFileSync(TABLE_CHEMINS, "# nom d'emprunt => chemin lisible\nf0001.py => app/vues.py\nf0002.py => app/modeles.py\nf0009.py => app/fantome.py\n");
check("TF-3097 ROUGE→VERT : relire dit qu'un chemin sous nom d'emprunt ne se juge pas par son existence, après la consigne de l'appelant, avant le rappel d'outil — Codex et Antigravity", () => {
  for (const agent of ["codex", "antigravity"]) {
    const r = geste(`prem-${agent}`, agent, JSON_PLEIN, { args: ["--json"] });
    ok(r.lance, `${agent} : l'agent n'a pas été lancé : ${r.j.message || r.j.verdict}`);
    const i = r.consigne.indexOf("Relis le fichier"), k = r.consigne.indexOf("nom d'emprunt"), m = r.consigne.lastIndexOf("Rappel d'outil");
    ok(i >= 0 && k > i && m > k, `${agent} : ordre attendu consigne, prémisses, rappel d'outil : ${r.consigne.slice(-900)}`);
    ok(/ne se juge pas par son existence/.test(r.consigne) && /plafonn/.test(r.consigne) && /non vérifiable/.test(r.consigne), `${agent} : la consigne doit interdire de plafonner une note sur un fichier absent : ${r.consigne.slice(-900)}`);
    ok(!/CORRESPONDANCE-CHEMINS/.test(r.consigne), `${agent} : sans --correspondance la consigne ne nomme pas de table`);
  }
});
check("TF-3097 VERT : concevoir et image n'ajoutent pas la consigne des noms d'emprunt", () => {
  const c = geste("prem-concevoir", "codex", "direction rendue", { verbe: "concevoir" });
  ok(c.lance && !/nom d'emprunt/.test(c.consigne), `présente hors relire : ${c.consigne.slice(-300)}`);
});
check("TF-3097 ROUGE→VERT : --correspondance dépose la table dans le dossier, la consigne la nomme, la sortie compte les entrées et les noms d'emprunt absents du dossier", () => {
  const r = geste("corr", "codex", pleinPour("app/vues.py", 1, "x = 1  # valeur de départ"), { fichiers: { "f0001.py": "x = 1  # valeur de départ\n", "f0002.py": "y = 2\n" }, args: ["--json", "--correspondance", TABLE_CHEMINS] });
  ok(r.lance && r.j.verdict === "PASS" && r.code === 0, `verdict ${r.j.verdict}, exit ${r.code} ${r.j.message || ""}`);
  const t = existsSync(join(r.d, "CORRESPONDANCE-CHEMINS.txt")) ? readFileSync(join(r.d, "CORRESPONDANCE-CHEMINS.txt"), "utf8") : "";
  ok(/f0001\.py => app\/vues\.py/.test(t) && /f0002\.py => app\/modeles\.py/.test(t), `table déposée : ${t}`);
  ok(/CORRESPONDANCE-CHEMINS\.txt/.test(r.consigne) && /avant de déclarer un fichier absent/.test(r.consigne), `consigne : ${r.consigne.slice(-700)}`);
  ok(r.j.correspondance && r.j.correspondance.entrees === 3 && r.j.correspondance.alias_absents.join() === "f0009.py", JSON.stringify(r.j.correspondance));
  ok(!(r.j.fichiers_ecrits || []).includes("CORRESPONDANCE-CHEMINS.txt"), "la table du lanceur ne compte pas parmi les fichiers écrits par l'agent");
});
check("TF-3097 ROUGE→VERT : un nom interdit dans un chemin lisible de la table refuse l'envoi (code 2), l'agent n'est pas lancé, le nom n'est pas répété", () => {
  const f = join(T, "table-chemins-nom.txt"); writeFileSync(f, `f0001.py => clients/${NOM_FICTIF}/vues.py\n`);
  const r = geste("corr-nom", "codex", JSON_PLEIN, { fichiers: { "f0001.py": "x = 1\n" }, args: ["--json", "--correspondance", f] });
  ok(r.code === 2 && r.j.verdict === "REFUS" && !r.lance && /nom interdit/.test(r.j.message || "") && sansLeNom(r), `exit ${r.code}, message ${r.j.message}`);
});
check("TF-3097 ROUGE : --correspondance refusée hors relire, table absente, ligne illisible, table vide (code 2)", () => {
  const c = geste("corr-concevoir", "codex", "direction rendue", { verbe: "concevoir", args: ["--correspondance", TABLE_CHEMINS] });
  ok(c.code === 2 && !c.lance && /relire/.test(c.j.message || ""), `concevoir : exit ${c.code} ${c.j.message}`);
  const a = geste("corr-absente", "codex", JSON_PLEIN, { args: ["--correspondance", join(T, "table-introuvable.txt")] });
  ok(a.code === 2 && !a.lance, `table absente : exit ${a.code} ${a.j.message}`);
  const f = join(T, "table-illisible.txt"); writeFileSync(f, "f0001.py => app/vues.py\nune ligne sans flèche\n");
  const b = geste("corr-illisible", "codex", JSON_PLEIN, { args: ["--correspondance", f] });
  ok(b.code === 2 && !b.lance && /ligne 2/.test(b.j.message || ""), `ligne illisible : exit ${b.code} ${b.j.message}`);
  const v = join(T, "table-vide.txt"); writeFileSync(v, "# rien\n");
  const e = geste("corr-vide", "codex", JSON_PLEIN, { args: ["--correspondance", v] });
  ok(e.code === 2 && !e.lance, `table vide : exit ${e.code} ${e.j.message}`);
});
check("TF-3097 VERT : la table peut être un objet JSON {nom d'emprunt: chemin lisible}", () => {
  const f = join(T, "table-chemins.json"); writeFileSync(f, JSON.stringify({ "f0001.py": "app/vues.py" }));
  const r = geste("corr-json", "codex", pleinPour("f0001.py", 1, "x = 1  # valeur de départ"), { fichiers: { "f0001.py": "x = 1  # valeur de départ\n" }, args: ["--json", "--correspondance", f] });
  ok(r.j.verdict === "PASS" && r.j.correspondance && r.j.correspondance.entrees === 1, `verdict ${r.j.verdict} ${JSON.stringify(r.j.correspondance)} ${r.j.message || ""}`);
});

// TF-3098 (Produit-82 20261206g, RT-156) : `relire --json` a rendu PASS alors que Gemini citait, pour vues.py:3902, un extrait absent du fichier,
// recomposé. Le recompte de Claude ne porte que sur les graves et les constats d'un seul modèle : un extrait recomposé sur un défaut vu par
// deux modèles passerait. Le lanceur compare donc chaque extrait cité à la ligne citée, à 2 lignes près, dans le dossier jetable, et liste les
// extraits introuvables dans la sortie. Le verdict de la relecture ne change pas (une citation fausse sur 70 constats n'annule pas les 69 autres).
const VUES_PY = ["import os", "", "def charger(chemin):", "    lignes = open(chemin).read().splitlines()", "    return [l.strip() for l in lignes if l]", "", "def total(valeurs):", "    return sum(valeurs)", "", "def rapport(items):", "    return \"\\n\".join(str(i) for i in items)", ""].join("\n");
const enJson = (o) => "```json\n" + JSON.stringify(o) + "\n```";
const CITATIONS_MIXTES = enJson({ defauts: [
  { fichier: "vues.py", ligne: 4, extrait: "lignes = open(chemin).read().splitlines()", gravite: "grave" },
  { fichier: "vues.py", ligne: 6, extrait: "return   sum(valeurs)", gravite: "majeur" },
  { localisation: "vues.py:5", extrait: "return [l.strip() for l in lignes if l]", gravite: "mineur" },
  { fichier: "vues.py", ligne: 4, extrait: "lignes = lire(chemin).decouper()", gravite: "grave" },
  { fichier: "vues.py", ligne: 1, extrait: "return sum(valeurs)", gravite: "majeur" },
  { fichier: "absent.py", ligne: 3, extrait: "def x():", gravite: "mineur" },
  { citation: "ligne 12 sans nom de fichier", gravite: "mineur" },
] });
// T4 (campagne trio-1.13) : 4 extraits sur 7 sont introuvables ou non vérifiables (plus de 20 %, et 2 introuvables) : le verdict n'est plus PASS mais PARTIEL.
check("TF-3098 ROUGE→VERT : un extrait recomposé, ou hors des 2 lignes, est listé dans controle_extraits ; les extraits exacts et à 2 lignes près sont vérifiés ; le verdict est PARTIEL (T4)", () => {
  const r = geste("extraits-mixtes", "codex", CITATIONS_MIXTES, { fichiers: { "vues.py": VUES_PY }, args: ["--json"] });
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `verdict ${r.j.verdict}, exit ${r.code}`);
  const c = r.j.controle_extraits;
  ok(c && c.verifies === 3, `3 extraits vérifiés attendus : ${JSON.stringify(c)}`);
  ok(c.introuvables.map((x) => x.chemin).join() === "defauts[3],defauts[4]", `introuvables attendus defauts[3] (recomposé) et defauts[4] (à 7 lignes) : ${JSON.stringify(c.introuvables)}`);
  ok(c.introuvables[0].fichier === "vues.py" && c.introuvables[0].ligne === 4 && /lire\(chemin\)/.test(c.introuvables[0].extrait), JSON.stringify(c.introuvables[0]));
  ok(c.non_verifiables.map((x) => x.chemin).join() === "defauts[5],defauts[6]" && /absent/.test(c.non_verifiables[0].motif) && /localisation/.test(c.non_verifiables[1].motif), JSON.stringify(c.non_verifiables));
  ok(/2 extrait\(s\)/.test(r.j.avertissement || "") && /recompte/.test(r.j.avertissement || ""), `avertissement : ${r.j.avertissement}`);
});
check("TF-3098 VERT : des extraits tous exacts ne donnent aucun avertissement ; sans --json, aucun contrôle ; un JSON sans extrait compte zéro", () => {
  const vert = geste("extraits-verts", "antigravity", enJson({ defauts: [{ fichier: "vues.py", ligne: 3, extrait: "def charger(chemin):" }, { fichier: "vues.py", lignes: "7-8", extrait: "def total(valeurs): … return sum(valeurs)" }] }), { fichiers: { "vues.py": VUES_PY }, args: ["--json"] });
  ok(vert.j.verdict === "PASS" && vert.j.controle_extraits.verifies === 2 && vert.j.controle_extraits.introuvables.length === 0 && !/extrait/.test(vert.j.avertissement || "") && (!vert.j.avertissement || /consigne-recue\.txt/.test(vert.j.avertissement)), JSON.stringify(vert.j.controle_extraits));
  const prose = geste("extraits-prose", "codex", "Relecture en prose.", { fichiers: { "vues.py": VUES_PY } });
  ok(prose.j.verdict === "PASS" && prose.j.controle_extraits === undefined, `sans --json : ${JSON.stringify(prose.j.controle_extraits)}`);
  // T1 : un JSON sans extrait compte zéro. V4 (trio-1.14) met à jour l'attendu : `fichiers_lus` seul ne prouve plus la lecture, PARTIEL comme sans preuve.
  // T22 (lot v2) : le fichier neuf écrit par le faux agent (consigne-recue.txt) ajoute un avertissement, admis ici.
  const sans = geste("extraits-sans", "codex", enJson({ note_globale: 7, fichiers_lus: ["vues.py"] }), { fichiers: { "vues.py": VUES_PY }, args: ["--json"] });
  ok(sans.j.verdict === "PARTIEL" && sans.j.controle_extraits.verifies === 0 && !/extrait/.test(sans.j.avertissement || "") && (!sans.j.avertissement || /consigne-recue\.txt/.test(sans.j.avertissement)), JSON.stringify(sans.j.controle_extraits));
  const sansPreuve = geste("extraits-sans-preuve", "codex", enJson({ note_globale: 7 }), { fichiers: { "vues.py": VUES_PY }, args: ["--json"] });
  ok(sansPreuve.j.verdict === "PARTIEL" && sansPreuve.j.controle_extraits.total === 0, `${sansPreuve.j.verdict} ${JSON.stringify(sansPreuve.j.controle_extraits)}`);
});
check("TF-3098 BORNE : la tolérance est de 2 lignes, dans les deux sens (l'extrait de la ligne 8 passe cité à 6 et à 10, échoue cité à 5 et à 11)", () => {
  const cite = (ligne) => geste(`extraits-borne-${ligne}`, "codex", enJson({ defauts: [{ fichier: "vues.py", ligne, extrait: "return sum(valeurs)" }] }), { fichiers: { "vues.py": VUES_PY }, args: ["--json"] }).j.controle_extraits;
  for (const l of [6, 7, 8, 9, 10]) { const c = cite(l); ok(c.verifies === 1, `ligne ${l} (écart ${Math.abs(l - 8)}) : ${JSON.stringify(c)}`); }
  for (const l of [5, 11]) { const c = cite(l); ok(c.introuvables.length === 1, `ligne ${l} (écart ${Math.abs(l - 8)}) doit être introuvable : ${JSON.stringify(c)}`); }
});
// T10 (revue 20261217a) met à jour ce cas : un chemin cité avec un dossier (`dossier/f0001.py`) ne se vérifie plus sur le fichier de même nom de base ; le repli par
// le nom de base ne sert qu'à un nom nu (cas T10 de recette-verdicts.mjs). Il devient non vérifiable, la table de correspondance et l'extrait faux restent jugés comme avant.
check("TF-3098 ROUGE→VERT, mis à jour par T10 : un fichier cité sous son chemin lisible se retrouve par la table de correspondance (TF-3097) ; un chemin avec un dossier qui n'est pas dans la table n'est pas vérifié sur un fichier de même nom de base", () => {
  const f = join(T, "table-extraits.txt"); writeFileSync(f, "f0001.py => app/vues.py\n");
  const json = enJson({ defauts: [{ fichier: "app/vues.py", ligne: 8, extrait: "return sum(valeurs)" }, { fichier: "dossier/f0001.py", ligne: 3, extrait: "def charger(chemin):" }, { fichier: "app/vues.py", ligne: 8, extrait: "return sum(autre)" }] });
  const r = geste("extraits-table", "codex", json, { fichiers: { "f0001.py": VUES_PY }, args: ["--json", "--correspondance", f] });
  const c = r.j.controle_extraits;
  ok(c && c.verifies === 1 && c.introuvables.length === 1 && c.introuvables[0].chemin === "defauts[2]" && c.introuvables[0].verifie_sur === "f0001.py", JSON.stringify(c));
  ok(c.non_verifiables.length === 1 && c.non_verifiables[0].chemin === "defauts[1]" && c.non_verifiables[0].fichier === "dossier/f0001.py", `dossier/f0001.py non vérifiable : ${JSON.stringify(c.non_verifiables)}`);
  ok(!JSON.stringify(c).includes("CORRESPONDANCE-CHEMINS"), "la table du lanceur n'est pas un fichier cité");
});

// TF-3135 : --pseudonymes <table> pseudonymise le dossier jetable (contenus et noms de fichiers), puis la porte des noms le juge. Il contrôle les
// résidus (un emprunt qui contient le nom réel, un binaire qui le porte) et les doublons de remplacement (l'emprunt « services managés » posé sur
// « <nom> managés » rend « services managés managés ») : l'un ou l'autre refuse, sans rien écrire, et sans répéter le nom. Avant la correction,
// l'option était ignorée : la porte des noms refusait le dossier tel quel (les cas verts échouaient), et aucun résidu ni doublon n'était contrôlé.
const pseudo = (nom, fichiers, table, { agent = "codex", args = [], rendu = JSON_PLEIN } = {}) => {
  const f = join(T, `table-${nom}.txt`); writeFileSync(f, table);
  return geste(nom, agent, rendu, { fichiers, args: ["--json", "--pseudonymes", f, ...args] });
};
const lu = (d, f) => (existsSync(join(d, f)) ? readFileSync(join(d, f), "utf8") : null);
check("TF-3135 ROUGE→VERT : --pseudonymes remplace le nom dans les contenus et dans les noms de fichiers, la porte des noms laisse passer, l'agent est lancé, les comptes sont rendus sans le nom", () => {
  const note = `# Note\n\nLe client ${NOM_FICTIF} a demandé une refonte. ${NOM_FICTIF.toLowerCase()} rappelle.\n`;
  // Lot 2a du challenge ISTO (contrainte C-2, changement 13) : un binaire qui n'est pas une image ne part plus ; le binaire sans nom de ce cas est donc une image (signature PNG).
  const r = pseudo("pseudo-ok", { "note.md": note, [`${NOM_FICTIF}-vue.py`]: "x = 1\n", "propre.md": "rien", "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]) }, `# nom réel => nom d'emprunt\n${NOM_FICTIF} => Client-Test\n`, { rendu: pleinPour("note.md", 3, "a demandé une refonte.") });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.lance, `exit ${r.code}, verdict ${r.j.verdict}, lancé ${r.lance} : ${r.j.message || ""}`);
  const n = lu(r.d, "note.md");
  ok(n === note.replace(NOM_FICTIF, "Client-Test").replace(NOM_FICTIF.toLowerCase(), "Client-Test"), `contenu : ${n}`);
  ok(lu(r.d, "Client-Test-vue.py") === "x = 1\n" && !existsSync(join(r.d, `${NOM_FICTIF}-vue.py`)), "le fichier au nom réel doit être renommé, contenu gardé");
  ok(lu(r.d, "propre.md") === "rien" && existsSync(join(r.d, "logo.png")) && readFileSync(join(r.d, "logo.png")).length === 9, "un fichier sans nom reste intact, un binaire sans nom aussi");
  const p = r.j.pseudonymisation;
  ok(p && p.entrees === 1 && p.fichiers === 4 && p.fichiers_modifies === 1 && p.fichiers_renommes === 1 && p.remplacements === 3, JSON.stringify(p));
  ok(sansLeNom(r), `le nom est répété dans la sortie : ${JSON.stringify(r.j)}`);
});
check("TF-3135 VERT : une table JSON et un dossier à sous-dossier (le nom réel dans le nom du dossier) : le sous-dossier est renommé, l'ancien disparaît", () => {
  const p = poste("g-pseudo-sousdossier", { codex: true, codexJs: fauxCodexRend(pleinPour("Client-Test/vues.py", 1, "# vues de Client-Test")), env: { AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, "dossier-g-pseudo-sousdossier"); mkdirSync(join(d, NOM_FICTIF), { recursive: true });
  writeFileSync(join(d, NOM_FICTIF, "vues.py"), `# vues de ${NOM_FICTIF}\n`); writeFileSync(join(d, "racine.md"), "rien");
  const c = join(T, "consigne-g-pseudo-sousdossier.md"); writeFileSync(c, "Relis le fichier et rends un JSON.");
  const f = join(T, "table-pseudo-json.json"); writeFileSync(f, JSON.stringify({ [NOM_FICTIF]: "Client-Test" }));
  const r = p("relire", "--agent", "codex", "--dossier", d, "--consigne", c, "--delai", "40", "--json", "--pseudonymes", f);
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, verdict ${r.j.verdict} : ${r.j.message || ""}`);
  ok(lu(d, "Client-Test/vues.py") === "# vues de Client-Test\n" && !existsSync(join(d, NOM_FICTIF)), `sous-dossier : ${lu(d, "Client-Test/vues.py")}`);
  ok(r.j.pseudonymisation.fichiers_renommes === 1 && r.j.pseudonymisation.fichiers_modifies === 1, JSON.stringify(r.j.pseudonymisation));
});
check("TF-3135 ROUGE : un emprunt qui contient le nom réel, ou un binaire qui le porte, refuse l'envoi (code 2), le dossier garde son état d'origine, le nom n'est pas répété", () => {
  const note = `Le client ${NOM_FICTIF} a demandé une refonte.\n`;
  const a = pseudo("pseudo-residu", { "note.md": note }, `${NOM_FICTIF} => ${NOM_FICTIF}-bis\n`);
  ok(a.code === 2 && a.j.verdict === "REFUS" && !a.lance && /résidu/.test(a.j.message || "") && /pseudonymisation refusée/.test(a.j.message || ""), `emprunt qui contient le nom : exit ${a.code}, ${a.j.message}`);
  ok(lu(a.d, "note.md") === note && sansLeNom(a), "le dossier doit rester tel quel et la sortie ne répète pas le nom");
  const b = pseudo("pseudo-binaire", { "note.md": note, "donnees.bin": Buffer.concat([Buffer.from([0, 7]), Buffer.from(NOM_FICTIF), Buffer.from([0])]) }, `${NOM_FICTIF} => Client-Test\n`);
  ok(b.code === 2 && /résidu \(binaire non pseudonymisable\) fichier \d/.test(b.j.message || "") && !b.lance && lu(b.d, "note.md") === note && sansLeNom(b), `binaire : exit ${b.code}, ${b.j.message}`);
});
check("TF-3135 ROUGE→VERT : un doublon de remplacement (« <nom> managés » avec l'emprunt « services managés ») refuse l'envoi ; sans voisin répété, le même emprunt passe", () => {
  const doublon = `Le client ${NOM_FICTIF} managés a signé.\nservices ${NOM_FICTIF} est cité.\n`;
  const a = pseudo("pseudo-doublon", { "note.md": doublon }, `${NOM_FICTIF} => services managés\n`);
  ok(a.code === 2 && a.j.verdict === "REFUS" && !a.lance && /2 doublon\(s\) de remplacement/.test(a.j.message || "") && /doublon fichier 1, ligne 1/.test(a.j.message || "") && /doublon fichier 1, ligne 2/.test(a.j.message || ""), `exit ${a.code}, ${a.j.message}`);
  ok(lu(a.d, "note.md") === doublon && sansLeNom(a), "le dossier doit rester tel quel et la sortie ne répète pas le nom");
  const b = pseudo("pseudo-sans-doublon", { "note.md": `Le client ${NOM_FICTIF} gère le parc.\n` }, `${NOM_FICTIF} => services managés\n`, { rendu: pleinPour("note.md", 1, "services managés gère le parc.") });
  ok(b.code === 0 && b.lance && lu(b.d, "note.md") === "Le client services managés gère le parc.\n", `exit ${b.code}, ${b.j.message || ""}, contenu ${lu(b.d, "note.md")}`);
});
check("TF-3135 ROUGE : --pseudonymes refusée hors relire et concevoir, table absente, ligne illisible, table vide (code 2)", () => {
  const a = geste("pseudo-image", "codex", "ok", { verbe: "image", args: ["--prompt", "un phare", "--nom", "phare.png", "--pseudonymes", TABLE_NOMS] });
  ok(a.code === 2 && /relire et concevoir/.test(a.j.message || ""), `image : exit ${a.code}, ${a.j.message}`);
  const b = geste("pseudo-absente", "codex", JSON_PLEIN, { fichiers: { "note.md": "rien" }, args: ["--pseudonymes", join(T, "table-pseudo-introuvable.txt")] });
  ok(b.code === 2 && /--pseudonymes attendu/.test(b.j.message || ""), `table absente : exit ${b.code}, ${b.j.message}`);
  const c = pseudo("pseudo-illisible", { "note.md": "rien" }, "pas de fleche ici\n");
  ok(c.code === 2 && /ligne 1 illisible/.test(c.j.message || ""), `ligne illisible : exit ${c.code}, ${c.j.message}`);
  const e = pseudo("pseudo-vide", { "note.md": "rien" }, "# rien que des commentaires\n");
  ok(e.code === 2 && /table des pseudonymes vide/.test(e.j.message || "") && !e.lance, `table vide : exit ${e.code}, ${e.j.message}`);
});

// TF-3184 (chaîne enregistrement → compte rendu) : chez un produit, 3 dossiers datés portaient chacun une copie des scripts de découpe et
// d'assemblage et un lanceur shell recopié ; le 10/12/2026, 9 tranches sur 23 sont parties avec le contexte d'un AUTRE client, resté écrit
// en dur dans le lanceur. transcrire-reunion.mjs enchaîne découpe (decouper.py), geste transcrire du lanceur et assemblage (assembler.py).
// La recette simule le geste par un faux Antigravity (AGENT_TIERS_AGY_JS) sur un poste factice, sur un MP3 factice généré ici ; tous les
// noms sont fictifs.
const REUNION = join(dirname(SCRIPT), "transcrire-reunion.mjs");
const ASSEMBLEUR = join(dirname(SCRIPT), "assembler.py");
const PYTHON_RECETTE = process.env.AGENT_TIERS_PYTHON || "python";
// MPEG-2 couche III, 32 kbit/s, 16 kHz, mono : trames de 144 octets (576 échantillons, 36 ms), 4 000 octets par seconde, le débit d'un
// enregistreur de réunion ; une étiquette ID3v2 en tête et une ID3v1 en fin, que la découpe doit sauter.
const mp3Factice = (secondes) => {
  const trame = Buffer.alloc(144); trame[0] = 0xff; trame[1] = 0xf3; trame[2] = 0x48; trame[3] = 0xc0;
  const id3 = Buffer.concat([Buffer.from("ID3"), Buffer.from([3, 0, 0, 0, 0, 0, 20]), Buffer.alloc(20)]);
  return Buffer.concat([id3, ...Array.from({ length: Math.ceil(secondes / 0.036) }, () => trame), Buffer.from("TAG"), Buffer.alloc(125)]);
};
const AUDIO_CR = join(T, "enregistrement-fictif.mp3"); writeFileSync(AUDIO_CR, mp3Factice(75));   // 2 084 trames, 75,024 s
const CONTEXTE_A = "Atelier fictif entre Alice (Société Fictive A) et Bob (Société Fictive B), feuille de route du produit.";
const CONTEXTE_AUTRE = "Atelier fictif avec Carole (Société Fictive C), un autre client.";
// Le faux Antigravity écrit la consigne reçue, compte ses appels dans le dossier de travail, et rend un transcript qui couvre sa tranche
// (durée lue à 4 000 octets par seconde) ; `etirement` > 1 simule la dérive des horodatages mesurée le 05/12/2026 (21:57 pour 18:45).
// `planteSur` (un nom de tranche) : l'agent écrit son transcript puis plante sur cette tranche.
// T7 (campagne trio-1.13) : la chaîne fait écrire à chaque essai SON fichier (--nom essai-K.transcript.json) ; le faux agent écrit le fichier
// que la consigne lui nomme (« écris le fichier X »), cherché dans l'invite et dans les fichiers texte du dossier, et à défaut transcript.json.
const fauxTranscripteur = (nom, etirement, planteSur) => fauxAgy(`cr-${nom}`, `// T21 (revue 20261217a) : la sonde d'etat --verifier, jouée par la chaîne avant la découpe, est une invite « Réponds par le seul mot OK » dans un dossier vide.
if (/^Réponds par le seul mot OK/.test(process.argv[process.argv.indexOf("-p") + 1])) { process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "OK" })); process.exit(0); }
const mp3 = fs.readdirSync(process.cwd()).find((f) => f.endsWith(".mp3"));
fs.appendFileSync(path.join(process.cwd(), "..", "appels.txt"), mp3 + "\\n");
const d = fs.statSync(path.join(process.cwd(), mp3)).size / 4000 * ${etirement};
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const brut = [process.argv[process.argv.indexOf("-p") + 1], ...fs.readdirSync(process.cwd()).filter((f) => /\\.(txt|md)$/.test(f)).map((f) => fs.readFileSync(path.join(process.cwd(), f), "utf8"))].join("\\n");
const cible = (/écris le fichier (\\S+\\.json)/.exec(brut) || [])[1] || "transcript.json";
fs.writeFileSync(path.join(process.cwd(), cible), JSON.stringify({ tours: [
  { t: "00:00", locuteur: "Locuteur 1", texte: "Bonjour, on ouvre " + mp3 + "." },
  { t: mmss(d * 0.4), locuteur: "Alice", texte: "On regarde la feuille de route." },
  { t: mmss(d * 0.92), locuteur: "Locuteur 2", texte: "Merci, à mercredi." }] }));
if (${JSON.stringify(planteSur)} && mp3.includes(${JSON.stringify(planteSur)})) { process.stdout.write(JSON.stringify({ status: "ERROR", response: "plantage simulé" })); process.exit(1); }
process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Transcript écrit." })); process.exit(0);`);
const reunionCr = (nom, { agy = true, etirement = 1, planteSur = "" } = {}) => {
  const p = poste(`cr-${nom}`, { agy, env: { AGENT_TIERS_AGY_JS: fauxTranscripteur(nom, etirement, planteSur), AGENT_TIERS_MARGE_S: "5" } });
  const travail = join(T, `travail-cr-${nom}`), md = join(T, `cr-${nom}.md`);
  const run = ({ contexte = ["--contexte", CONTEXTE_A], audio = AUDIO_CR, trancheS = "30", plus = [] } = {}) => p.avec(REUNION, "--audio", audio,
    "--travail", travail, "--transcript", md, ...contexte, "--titre", "Atelier fictif", "--date", "2026-12-10", "--debut", "09:30",
    "--participants", "Alice ; Bob", "--tranche-s", trancheS, "--delai", "40", ...plus);
  return { run, travail, md };
};
check("TF-3184 VERT : la chaîne complète coupe le MP3 sur des en-têtes de trame, transcrit chaque tranche par le lanceur avec le contexte écrit dans son dossier, et assemble un transcript horodaté, la réunion identifiée en tête", () => {
  const c = reunionCr("vert");
  const r = c.run();
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, verdict ${r.j.verdict}, ${r.j.message || r.j.motif || ""}`);
  const idx = JSON.parse(readFileSync(join(c.travail, "index.json"), "utf8"));
  ok(idx.tranches.length === 3 && idx.tranches.every((t) => t.duree_s <= 30) && idx.duree_s === 75.024, JSON.stringify(idx.tranches.map((t) => t.duree_s)));
  ok(idx.tranches[0].octet_debut === 30, `l'étiquette ID3v2 de tête n'est pas sautée : octet ${idx.tranches[0].octet_debut}`);
  let octets = 0;
  for (const t of idx.tranches) {
    const b = readFileSync(join(c.travail, t.dossier, t.fichier));
    ok(b[0] === 0xff && b[1] === 0xf3 && b.length % 144 === 0, `${t.fichier} : ne commence pas sur un en-tête de trame, ou porte une trame coupée`);
    octets += b.length;
    ok(readFileSync(join(c.travail, t.dossier, "contexte.txt"), "utf8").trim() === CONTEXTE_A, `${t.dossier} : contexte.txt absent ou différent`);
    ok(readFileSync(join(c.travail, t.dossier, "consigne-recue.txt"), "utf8").includes(CONTEXTE_A), `${t.dossier} : le contexte n'a pas atteint la consigne du transcripteur`);
  }
  ok(octets === 2084 * 144, `${octets} octets découpés : l'étiquette ID3v1 de fin doit être exclue, et aucune trame perdue`);
  const md = readFileSync(c.md, "utf8");
  ok(/^---\ntitre: "Atelier fictif"\ndate: 2026-12-10\ndebut: "09:30:00"\n/.test(md), md.slice(0, 200));
  ok(/participants_declares: "Alice ; Bob"/.test(md) && /- Participants déclarés : Alice, Bob\./.test(md), "les participants déclarés manquent à l'en-tête");
  ok(md.includes(`> ${CONTEXTE_A}`) && /contexte_verifie: "identique sur 3 tranche\(s\) transcrite\(s\) sur 3"/.test(md), "le contexte manque à l'identification de la réunion");
  ok(md.includes("\n**[00:00:25] Locuteur 1** — Bonjour, on ouvre audio-t02.mp3.\n") && md.includes("## Tranche 3 — 00:00:50 à 00:01:15 (heure : 09:30 à 09:31)"), "horodatages non décalés du début de leur tranche");
  ok(r.j.assemblage.tours === 9 && r.j.tranches.every((t) => t.verdict === "PASS" && !t.reprise), JSON.stringify(r.j.assemblage));
});
check("TF-3184 ROUGE : sans contexte (absent, blanc, fichier vide), la chaîne refuse l'usage en code 2, et rien n'est découpé ni transcrit", () => {
  const vide = join(T, "contexte-vide.txt"); writeFileSync(vide, "  \r\n");
  for (const [nom, contexte] of [["sans", []], ["blanc", ["--contexte", "   "]], ["fichier-vide", ["--fichier-contexte", vide]]]) {
    const c = reunionCr(`refus-${nom}`);
    const r = c.run({ contexte });
    ok(r.code === 2 && r.j.verdict === "REFUS" && /contexte de la réunion obligatoire/.test(r.j.message || ""), `${nom} : exit ${r.code}, ${r.j.message}`);
    ok(!existsSync(c.travail) && !existsSync(c.md), `${nom} : un dossier de travail ou un transcript a été écrit`);
  }
  const deux = reunionCr("refus-deux").run({ contexte: ["--contexte", CONTEXTE_A, "--fichier-contexte", vide] });
  ok(deux.code === 2 && /s'excluent/.test(deux.j.message || ""), `deux contextes : exit ${deux.code}, ${deux.j.message}`);
});
check("TF-3184 ROUGE→VERT : des tranches aux contextes divergents refusent l'assemblage, nommées avec leur cause, rien n'est écrit ; le remède du message (--refaire-tranches) rend PASS", () => {
  const c = reunionCr("divergent");
  ok(c.run().code === 0, "chaîne de départ en échec");
  const avant = readFileSync(c.md, "utf8");
  // L'incident du 10/12/2026 rejoué : la tranche 2 transcrite sous le contexte d'un autre client, la tranche 3 par un lanceur qui n'écrivait aucun contexte.
  writeFileSync(join(c.travail, "t02", "contexte.txt"), `${CONTEXTE_AUTRE}\n`);
  rmSync(join(c.travail, "t03", "contexte.txt"));
  const md2 = join(T, "cr-divergent-2.md");
  const a = spawnSync(PYTHON_RECETTE, ["-I", ASSEMBLEUR, "--travail", c.travail, "--transcript", md2], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" } });
  let ja = {}; try { ja = JSON.parse(a.stdout); } catch { /* jugé par le code */ }
  ok(a.status === 1 && ja.verdict === "FAIL" && !existsSync(md2), `assembler.py : exit ${a.status}, ${a.stdout}${a.stderr}`);
  ok((ja.tranches_divergentes || []).map((d) => `${d.dossier}:${d.cause}`).join() === "t02:contexte différent,t03:contexte absent", JSON.stringify(ja.tranches_divergentes));
  ok(/t02 \(contexte différent\), t03 \(contexte absent\)/.test(ja.motif || "") && /--refaire-tranches 2,3/.test(ja.motif || ""), `motif : ${ja.motif}`);
  const b = c.run();
  ok(b.code === 1 && b.j.verdict === "FAIL" && b.j.transcript_ecrit === false && (b.j.tranches_divergentes || []).length === 2, `reprise : exit ${b.code}, ${b.j.motif}`);
  ok(/t02/.test(b.j.motif || "") && /t03/.test(b.j.motif || "") && readFileSync(c.md, "utf8") === avant, "le refus doit nommer t02 et t03, et ne rien réécrire");
  ok(readFileSync(join(c.travail, "appels.txt"), "utf8").trim().split("\n").length === 3, "la garde doit refuser AVANT toute transcription");
  const e = c.run({ plus: ["--refaire-tranches", "2,3"] });
  ok(e.code === 0 && e.j.verdict === "PASS", `remède : exit ${e.code}, ${e.j.motif || e.j.message || ""}`);
  ok(e.j.tranches.map((t) => `${t.tranche}:${t.reprise}`).join() === "1:true,2:false,3:false", JSON.stringify(e.j.tranches));
  ok(["t02", "t03"].every((d) => readFileSync(join(c.travail, d, "contexte.txt"), "utf8").trim() === CONTEXTE_A), "les tranches refaites doivent porter le contexte de la réunion");
});
check("TF-3184 VERT : un dossier repris ne refait aucune tranche déjà transcrite, --fichier-contexte (BOM, fins de ligne CRLF) vaut le même contexte, un autre audio sur le même dossier est refusé", () => {
  const c = reunionCr("reprise");
  ok(c.run().code === 0, "chaîne de départ en échec");
  const f = join(T, "contexte-crlf.txt"); writeFileSync(f, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(`${CONTEXTE_A}\r\n`)]));   // marque UTF-8 en octets
  const r = c.run({ contexte: ["--fichier-contexte", f] });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.decoupe.reprise === true && r.j.tranches.every((t) => t.reprise), `exit ${r.code}, ${JSON.stringify(r.j.tranches)}`);
  ok(readFileSync(join(c.travail, "appels.txt"), "utf8").trim().split("\n").length === 3, "une tranche reprise a été retranscrite");
  const autre = join(T, "autre-enregistrement.mp3"); writeFileSync(autre, mp3Factice(40));
  const x = c.run({ audio: autre });
  ok(x.code === 2 && x.j.verdict === "REFUS" && /déjà découpé d'un autre audio/.test(x.j.message || ""), `autre audio : exit ${x.code}, ${x.j.message}`);
});
check("TF-3184 PARTIEL : des horodatages au-delà de leur tranche (dérive) sont recalés linéairement, aucun repère ne dépasse l'audio, la chaîne rend PARTIEL (code 4)", () => {
  const c = reunionCr("derive", { etirement: 1.25 });
  const r = c.run();
  ok(r.code === 4 && r.j.verdict === "PARTIEL" && r.j.transcript_ecrit === true, `exit ${r.code}, verdict ${r.j.verdict}, ${r.j.motif || r.j.message || ""}`);
  ok(r.j.tranches.every((t) => t.verdict === "PARTIEL") && r.j.assemblage.recalees.length === 3, JSON.stringify(r.j.assemblage));
  const md = readFileSync(c.md, "utf8");
  const reperes = [...md.matchAll(/\*\*\[(\d\d):(\d\d):(\d\d)\]/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
  ok(reperes.length === 9 && Math.max(...reperes) <= 75 && /tranches_recalees: "tranche 1 x0\.\d+, tranche 2 x0\.\d+, tranche 3 x0\.\d+"/.test(md), `repères ${reperes.join(",")}`);
});
check("TF-3184 PARTIEL : une tranche que le lanceur rend FAIL (agent planté après avoir écrit) voit son transcript écarté et se dit non transcrite à sa place ; la chaîne rend PARTIEL (code 4)", () => {
  const c = reunionCr("plante", { planteSur: "t02" });
  const r = c.run();
  ok(r.code === 4 && r.j.verdict === "PARTIEL" && r.j.transcript_ecrit === true, `exit ${r.code}, verdict ${r.j.verdict}, ${r.j.motif || r.j.message || ""}`);
  ok(r.j.tranches.map((t) => t.verdict).join() === "PASS,FAIL,PASS" && (r.j.assemblage.manquantes || []).join() === "2", JSON.stringify(r.j.assemblage));
  ok(existsSync(join(c.travail, "t02", "transcript-fail.json")) && !existsSync(join(c.travail, "t02", "transcript.json")), "le transcript d'une tranche en FAIL doit être écarté");
  const md = readFileSync(c.md, "utf8");
  ok(/## Tranche 2 — [^\n]*\n\n_Tranche non transcrite\._\n/.test(md) && !md.includes("audio-t02.mp3") && /tranches_manquantes: "2"/.test(md), "la tranche 2 doit être dite non transcrite à sa place");
});
check("TF-3184 ABSENT et ROUGE : sans Antigravity, ABSENT en code 0 sans transcript ; un fichier qui n'est pas un MP3 rend FAIL ; une tranche de plus de 20 minutes ou inconnue est refusée", () => {
  const c = reunionCr("absent", { agy: false });
  const r = c.run();
  ok(r.code === 0 && r.j.verdict === "ABSENT" && /pas une erreur/.test(r.j.message || "") && !existsSync(c.md) && existsSync(join(c.travail, "index.json")), `exit ${r.code}, ${r.j.verdict}, ${r.j.message}`);
  const pasMp3 = join(T, "pas-un-enregistrement.mp3"); writeFileSync(pasMp3, "ceci n'est pas un enregistrement ".repeat(200));
  const d = reunionCr("pas-mp3");
  const x = d.run({ audio: pasMp3 });
  ok(x.code === 1 && x.j.verdict === "FAIL" && /aucune trame MPEG audio lisible/.test(x.j.motif || ""), `pas un MP3 : exit ${x.code}, ${x.j.motif}`);
  const y = reunionCr("trop-long").run({ trancheS: "1500" });
  ok(y.code === 2 && /20 minutes/.test(y.j.message || ""), `tranche de 25 min : exit ${y.code}, ${y.j.message}`);
  const z = reunionCr("inconnue").run({ plus: ["--refaire-tranches", "9"] });
  ok(z.code === 2 && /inconnue/.test(z.j.message || ""), `tranche inconnue : exit ${z.code}, ${z.j.message}`);
});
check("TF-3184 VERT : decouper.py lit aussi un MPEG-1 (128 kbit/s, 44,1 kHz) à bourrage variable, saute la trame Info du codeur et se resynchronise après des octets parasites", () => {
  // Trames de 417 octets, ou 418 avec le bit de bourrage (une sur trois) ; 1 152 échantillons chacune, soit 1 152 / 44 100 s.
  const trame = (bourrage) => { const b = Buffer.alloc(417 + bourrage); b[0] = 0xff; b[1] = 0xfb; b[2] = 0x90 | (bourrage << 1); b[3] = 0xc0; return b; };
  const info = trame(0); info.write("Info", 21);
  const trames = Array.from({ length: 1500 }, (_, i) => trame(i % 3 === 2 ? 1 : 0));
  const parasites = Buffer.from([0x13, 0x37, 0x00, 0x42, 0x2a, 0x10, 0x01]);
  const f = join(T, "mpeg1.mp3"); writeFileSync(f, Buffer.concat([info, ...trames.slice(0, 700), parasites, ...trames.slice(700)]));
  const travail = join(T, "travail-mpeg1");
  const r = spawnSync(PYTHON_RECETTE, ["-I", join(dirname(SCRIPT), "decouper.py"), "--audio", f, "--travail", travail, "--tranche-s", "15"], { encoding: "utf8" });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  ok(r.status === 0 && j.format && j.format.version === "MPEG-1" && j.format.frequence_hz === 44100, `exit ${r.status}, ${r.stdout}${r.stderr}`);
  ok(j.tranches.reduce((s, t) => s + t.trames, 0) === 1500 && Math.abs(j.duree_s - (1500 * 1152) / 44100) < 0.002, `trames ${j.tranches.map((t) => t.trames)}, durée ${j.duree_s}`);
  ok(j.tranches.length === 3 && j.tranches[0].octet_debut === 417, `la trame Info doit être sautée : ${JSON.stringify(j.tranches.map((t) => t.octet_debut))}`);
  ok(j.tranches.every((t) => { const b = readFileSync(join(travail, t.dossier, t.fichier)); return b[0] === 0xff && b[1] === 0xfb; }), "une tranche ne commence pas sur un en-tête de trame");
});
check("TF-3184 VERT : SKILL.md et references/transcription.md documentent la chaîne (lanceur, contexte obligatoire, garde des contextes, simulation de la recette)", () => {
  const racineSkill = dirname(dirname(SCRIPT));
  const skill = readFileSync(join(racineSkill, "SKILL.md"), "utf8") + "\n" + readFileSync(join(racineSkill, "references", "transcription.md"), "utf8");
  ok(/transcrire-reunion\.mjs/.test(skill) && /--fichier-contexte/.test(skill) && /--refaire-tranches/.test(skill) && /AGENT_TIERS_AGY_JS/.test(skill), "la chaîne n'est pas documentée au SKILL.md ni à references/transcription.md");
  ok(/contexte[^.]*obligatoire/i.test(skill) && /contextes? divergent/i.test(skill), "le contexte obligatoire ou la garde des contextes manquent au SKILL.md et à references/transcription.md");
});

// Campagne trio-1.13 (revue 20261215a) : chaque lot porte ses cas neufs dans sa recette autonome ; le self-test les joue toutes et
// compte une recette en échec comme un échec. Chacune finit par une ligne « <lot> : N PASS, M FAIL ».
// Campagne trio-1.14 (revue 20261215b) : la recette de la confrontation (lot l2b) et la recette d'intégration (V11, lot l2a) s'y ajoutent ;
// l'intégration se joue avec `--exiger tout` : après la fusion des 5 lots, aucun de ses cas n'est plus « attendu ».
// TF-3289 (campagne Trio 1.19.0, 17/12/2026) : chaque sous-recette se jouait avec un délai fixe de 900 s ; sous 7 recettes parallèles, recette-verdicts et
// recette-lancement sont mortes en ETIMEDOUT sans aucune assertion rouge, et le verdict rendu ne distinguait pas « n'a rien prononcé » de « une assertion échoue ».
// Le délai de chaque sous-recette est maintenant une donnée datée et sourcée (references/delais-sous-recettes.json : durée MESURÉE seule, marge écrite, délai),
// que SELF_TEST_DELAI_FACTEUR (nombre positif, 2 pour doubler) allonge ; un délai atteint se dit « délai atteint » pour la sous-recette nommée, se compte à part
// d'un FAIL, et fait sortir le self-test en code 3 (verdict non prononcé) au lieu de 1.
// TF-3310 (campagne trio25, levier L1 de l'étude 20261222c du pilot, STR-5) : la recette du banc de mesure du Trio (banc.mjs) s'y ajoute.
// Lot trio-phases (décision 330 (c) du porteur, 28/12/2026) : la recette de l'enchaînement par phases (trio.mjs phases, phases.mjs) s'y ajoute.
const SOUS_RECETTES = [["recette-verdicts.mjs"], ["recette-lancement.mjs"], ["recette-chaine-audio.mjs"], ["recette-trio.mjs"], ["recette-confronter.mjs"], ["recette-integration.mjs", "--exiger", "tout"], ["recette-banc.mjs"], ["recette-phases.mjs"]];
const FICHIER_DELAIS = join(dirname(dirname(SCRIPT)), "references", "delais-sous-recettes.json");
const lireDelais = () => { try { return JSON.parse(readFileSync(FICHIER_DELAIS, "utf8")); } catch (e) { throw new Error(`référentiel des délais absent ou illisible (${FICHIER_DELAIS}) : ${e.code || e.message}`); } };
const facteurDelai = () => { const f = Number(process.env.SELF_TEST_DELAI_FACTEUR); return Number.isFinite(f) && f > 0 ? f : 1; };
const delaiDe = (recette, table) => {
  const e = table.recettes && table.recettes[recette];
  const base = e && Number(e.delai_s) > 0 ? Number(e.delai_s) : Number(table.defaut_s);
  ok(base > 0, `aucun délai pour ${recette} dans ${FICHIER_DELAIS} (ni entrée, ni defaut_s)`);
  return Math.round(base * facteurDelai());
};
/** L'environnement d'une sous-recette : celui de ce fichier, FORGE_ROOT et AGENT_TIERS_RENDER_PAGE rendus à leur valeur d'origine (absente : retirée). */
const envSousRecette = () => {
  const env = { ...process.env };
  for (const [k, v] of Object.entries(ENV_ORIGINE_SOUS_RECETTES)) { if (v === undefined) delete env[k]; else env[k] = v; }
  return env;
};
/** Joue une sous-recette seule, délai en secondes. `vus` compte les cas déjà rendus avant une coupure : un délai atteint se lit avec ce qu'il avait prononcé. */
const jouerSousRecette = (script, args, delaiS) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, timeout: delaiS * 1000, env: envSousRecette() });
  const texte = `${r.stdout || ""}\n${r.stderr || ""}`;
  return { r, duree_s: Math.round((Date.now() - t0) / 1000), delaiAtteint: !!(r.error && r.error.code === "ETIMEDOUT"),
    vus: { pass: (texte.match(/\[PASS\]/g) || []).length, fail: (texte.match(/\[FAIL\]/g) || []).length }, fin: String(r.stdout || "").trim().split("\n").pop() };
};
/** Le compte final : un FAIL d'assertion prime (code 1) ; sinon un délai atteint (code 3, verdict non prononcé) ; sinon 0. */
const bilanFinal = ({ pass: p, fail: f, delais: d }) => ({
  ligne: `agent-tiers : ${p} PASS, ${f} FAIL${d.length ? `, délai atteint pour ${d.length} sous-recette${d.length > 1 ? "s" : ""} (${d.join(" ; ")}) : verdict non prononcé, ce n'est pas un échec d'assertion` : ""}`,
  code: f ? 1 : d.length ? 3 : 0,
});
const FAUSSE_LENTE = join(T, "fausse-recette-lente.mjs"); writeFileSync(FAUSSE_LENTE, 'console.log("  [PASS] premier cas");\nconsole.log("  [PASS] second cas");\nsetTimeout(() => {}, 30000);\n');
const FAUSSE_ROUGE = join(T, "fausse-recette-rouge.mjs"); writeFileSync(FAUSSE_ROUGE, 'console.log("  [PASS] premier cas");\nconsole.error("  [FAIL] second cas — assertion rouge");\nconsole.log("fausse : 1 PASS, 1 FAIL");\nprocess.exit(1);\n');
check("TF-3289 ROUGE→VERT : une sous-recette plus longue que son délai rend « délai atteint » (ETIMEDOUT), avec les cas déjà rendus ; une assertion rouge n'est pas un délai atteint", () => {
  const lente = jouerSousRecette(FAUSSE_LENTE, [], 2);
  ok(lente.delaiAtteint === true && lente.duree_s >= 2 && lente.duree_s < 25 && lente.vus.pass === 2 && lente.vus.fail === 0, `lente : ${JSON.stringify({ ...lente, r: undefined })}`);
  const rouge = jouerSousRecette(FAUSSE_ROUGE, [], 30);
  ok(rouge.delaiAtteint === false && rouge.r.status === 1 && rouge.vus.pass === 1 && rouge.vus.fail === 1 && / 1 FAIL$/.test(rouge.fin), `rouge : ${JSON.stringify({ ...rouge, r: undefined })}`);
});
check("TF-3289 ROUGE→VERT : le compte final distingue un délai atteint (code 3, sous-recette nommée, « délai atteint ») d'un FAIL d'assertion (code 1) ; un FAIL prime ; sans l'un ni l'autre, code 0", () => {
  const delai = bilanFinal({ pass: 5, fail: 0, delais: ["recette-lancement.mjs"] });
  ok(delai.code === 3 && /0 FAIL, délai atteint pour 1 sous-recette \(recette-lancement\.mjs\)/.test(delai.ligne) && /pas un échec d'assertion/.test(delai.ligne), `${delai.code} ${delai.ligne}`);
  const rouge = bilanFinal({ pass: 5, fail: 1, delais: [] });
  ok(rouge.code === 1 && /1 FAIL$/.test(rouge.ligne) && !/délai/.test(rouge.ligne), `${rouge.code} ${rouge.ligne}`);
  const les2 = bilanFinal({ pass: 5, fail: 2, delais: ["a", "b"] });
  ok(les2.code === 1 && /2 FAIL, délai atteint pour 2 sous-recettes \(a ; b\)/.test(les2.ligne), `${les2.code} ${les2.ligne}`);
  const vert = bilanFinal({ pass: 5, fail: 0, delais: [] });
  ok(vert.code === 0 && vert.ligne === "agent-tiers : 5 PASS, 0 FAIL", `${vert.code} ${vert.ligne}`);
  // check() lui-même : un DelaiAtteint ne compte pas comme FAIL (cas simulé, retiré du compte aussitôt).
  const avant = { pass, fail, delais: delais.length };
  check("TF-3289 simulé (attendu : délai atteint, retiré du compte)", () => { throw new DelaiAtteint("simulé"); });
  const ajoute = delais.length - avant.delais, echecs = fail - avant.fail;
  delais.length = avant.delais;
  ok(ajoute === 1 && echecs === 0, `un DelaiAtteint doit compter 1 délai (${ajoute}) et 0 FAIL (${echecs})`);
});
check("TF-3289 VERT : references/delais-sous-recettes.json couvre chaque sous-recette, chaque délai tient la marge écrite sur la durée mesurée, SELF_TEST_DELAI_FACTEUR l'allonge", () => {
  const t = lireDelais();
  ok(t.mesure && t.mesure.date && t.mesure.source && t.mesure.charge_du_poste && t.marge && Number(t.marge.facteur) > 1 && t.marge.motif && Number(t.defaut_s) > 0, `en-tête incomplet : ${JSON.stringify({ mesure: t.mesure, marge: t.marge, defaut_s: t.defaut_s })}`);
  for (const [recette] of SOUS_RECETTES) {
    const e = t.recettes[recette];
    // Une durée mesurée seule porte la marge écrite ; une durée non mesurée (mesure_s nul) le dit dans sa provenance et garde un délai d'au moins 1 800 s, jamais les 900 s qui ont manqué le 17/12/2026.
    const mesuree = e && e.mesure_s !== null;
    ok(e && typeof e.provenance === "string" && e.provenance.trim() && (mesuree ? Number(e.mesure_s) > 0 && Number(e.delai_s) >= Math.ceil(Number(t.marge.facteur) * Number(e.mesure_s)) : /^non mesurée/.test(e.provenance) && Number(e.delai_s) >= 1800), `${recette} : ${JSON.stringify(e)} (mesurée : au moins ${t.marge.facteur} fois la durée ; non mesurée : provenance « non mesurée… » et au moins 1800 s)`);
  }
  const garde = process.env.SELF_TEST_DELAI_FACTEUR;
  try {
    delete process.env.SELF_TEST_DELAI_FACTEUR; const un = delaiDe("recette-verdicts.mjs", t);
    process.env.SELF_TEST_DELAI_FACTEUR = "2"; const deux = delaiDe("recette-verdicts.mjs", t);
    process.env.SELF_TEST_DELAI_FACTEUR = "abc"; const illisible = delaiDe("recette-verdicts.mjs", t);
    ok(un === t.recettes["recette-verdicts.mjs"].delai_s && deux === 2 * un && illisible === un, `facteur : ${un} / ${deux} / ${illisible}`);
  } finally { if (garde === undefined) delete process.env.SELF_TEST_DELAI_FACTEUR; else process.env.SELF_TEST_DELAI_FACTEUR = garde; }
});
// Fusion trio25 : la recette complète du 23/12/2026 a rendu recette-trio.mjs à 1 FAIL (T18 VERT) que la recette seule ne rendait pas : FORGE_ROOT, que ce fichier pose sur
// un parc factice pour ses propres cas (lot f, C18), fuyait dans les sous-recettes, dont T18 lisait alors un run-oracles-design.mjs factice.
const FAUSSE_ENV = join(T, "fausse-recette-env.mjs"); writeFileSync(FAUSSE_ENV, 'console.log(JSON.stringify({ forge_root: process.env.FORGE_ROOT ?? null, render: process.env.AGENT_TIERS_RENDER_PAGE ?? null }));\n');
check("Fusion trio25 ROUGE→VERT : une sous-recette reçoit FORGE_ROOT et AGENT_TIERS_RENDER_PAGE d'origine, jamais les doubles que ce fichier pose pour ses propres cas", () => {
  const lire = (r) => { try { return JSON.parse(String(r.stdout || "").trim().split("\n").pop()); } catch { return {}; } };
  const herite = lire(spawnSync(process.execPath, [FAUSSE_ENV], { encoding: "utf8" }));
  ok(herite.forge_root === PARC_PASS && herite.render === RENDER_PASS, `le rouge ne prouve rien : un enfant sans environnement dit ne reçoit pas les doubles (${JSON.stringify(herite)})`);
  const recu = lire(jouerSousRecette(FAUSSE_ENV, [], 30).r);
  ok(recu.forge_root === (ENV_ORIGINE_SOUS_RECETTES.FORGE_ROOT ?? null) && recu.render === (ENV_ORIGINE_SOUS_RECETTES.AGENT_TIERS_RENDER_PAGE ?? null), `sous-recette : ${JSON.stringify(recu)}, attendu ${JSON.stringify(ENV_ORIGINE_SOUS_RECETTES)}`);
  ok(process.env.FORGE_ROOT === PARC_PASS, "les cas de ce fichier ont perdu leur parc factice");
});
for (const [recette, ...args] of SOUS_RECETTES) {
  check(`campagnes trio-1.13 et trio-1.14 : ${recette} passe en entier`, () => {
    const delaiS = delaiDe(recette, lireDelais());
    const s = jouerSousRecette(join(dirname(SCRIPT), recette), args, delaiS);
    if (s.delaiAtteint) throw new DelaiAtteint(`${recette} : délai atteint après ${s.duree_s} s (délai ${delaiS} s ; ${s.vus.pass} PASS et ${s.vus.fail} FAIL vus avant la coupure), aucun verdict prononcé : poste chargé, ou recette plus lente que sa mesure (references/delais-sous-recettes.json) ; la rejouer seule, ou allonger tous les délais par SELF_TEST_DELAI_FACTEUR=2`);
    ok(s.r.status === 0 && / 0 FAIL$/.test(s.fin), `exit ${s.r.status} : ${s.fin}${s.r.error ? ` (${s.r.error.code})` : ""}`);
    console.log(`    ${s.fin} (${s.duree_s} s sur ${delaiS} s accordées)`);
  });
}

rmSync(T, { recursive: true, force: true });
const bilan = bilanFinal({ pass, fail, delais });
console.log(bilan.ligne);
process.exit(bilan.code);
