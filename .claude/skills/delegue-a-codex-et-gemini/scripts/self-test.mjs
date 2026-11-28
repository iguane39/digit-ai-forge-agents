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
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "agent-tiers.mjs");
let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };

const T = mkdtempSync(join(tmpdir(), "agent-tiers-test-"));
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
  const lancer = (script, a) => { const r = spawnSync(process.execPath, [script, ...a], { encoding: "utf8", env }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ } return { code: r.status, j, H }; };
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
fs.writeFileSync(path.join(d, "consigne-recue.txt"), process.argv[process.argv.length - 1]);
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
  const copie = join(T, "copie-skill"); mkdirSync(join(copie, "scripts"), { recursive: true }); mkdirSync(join(copie, "references"));
  writeFileSync(join(copie, "scripts", "agent-tiers.mjs"), readFileSync(SCRIPT, "utf8"));
  const p = poste("regles-copie", { codex: true, codexJs: FAUX_BREF, env: { AGENT_TIERS_MARGE_S: "5" } });
  const sans = p.avec(join(copie, "scripts", "agent-tiers.mjs"), "concevoir", "--agent", "codex", "--dossier", J, "--consigne", C, "--delai", "40");
  ok(sans.code === 2 && /référence absent/.test(sans.j.message || ""), `fichier absent : exit ${sans.code} ${sans.j.message}`);
  writeFileSync(join(copie, "references", "regles-jugees-concevoir.md"), "## Règles que la Factory juge\nMARQUEUR-JETABLE-2908 {FORGE_ROOT}\n");
  const d = join(T, "dossier-regles-copie"); mkdirSync(d);
  const avec = p.avec(join(copie, "scripts", "agent-tiers.mjs"), "concevoir", "--agent", "codex", "--dossier", d, "--consigne", C, "--delai", "40");
  ok(avec.code === 0 && /MARQUEUR-JETABLE-2908/.test(readFileSync(join(d, "consigne-recue.txt"), "utf8")), `marqueur absent : exit ${avec.code}`);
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
  const i = corps.indexOf("## Avant le premier fichier : compter les livrables"), j = corps.indexOf("## Les 3 gestes");
  ok(i >= 0 && j > i, "section « Avant le premier fichier » absente ou après les 3 gestes");
  const section = corps.slice(i, j);
  ok(/types de livrable × concepteurs ×\s+variantes par concepteur = total/.test(section) && /2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18/.test(section), "le compte des livrables n'est pas prescrit avec son exemple");
});

// TF-2915 (RT du lot Produit-79, ledger seq 1278) : `relire --agent antigravity --json` a rendu FAIL en 16 s, « json illisible », parce que
// le modèle a tenté une commande que le mode sans interaction refuse (« a tool required the "command" permission that headless mode
// cannot prompt for ») ; le même geste réussit quand la consigne interdit les commandes en tête. Un faux Antigravity (script JS posé par
// AGENT_TIERS_AGY_JS, jamais l'agent réel) écrit la consigne qu'il reçoit et rend la sortie simulée de chaque cas.
const REFUS_PERMISSION = 'a tool required the "command" permission that headless mode cannot prompt for';
const fauxAgy = (nom, corps) => { const f = join(T, `faux-agy-${nom}.js`); writeFileSync(f, `const fs = require("fs"), path = require("path");
fs.writeFileSync(path.join(process.cwd(), "consigne-recue.txt"), process.argv[process.argv.indexOf("-p") + 1]);
${corps}
`); return f; };
const relireFaux = (nom, js, geste = "relire", ...plus) => {
  const p = poste(`agy-${nom}`, { agy: true, env: { AGENT_TIERS_AGY_JS: js, AGENT_TIERS_MARGE_S: "5" } });
  const d = join(T, `dossier-agy-${nom}`); mkdirSync(d);
  const r = p(geste, "--agent", "antigravity", "--dossier", d, "--consigne", C, "--delai", "40", ...plus);
  return { ...r, d, consigne: existsSync(join(d, "consigne-recue.txt")) ? readFileSync(join(d, "consigne-recue.txt"), "utf8") : "" };
};
const FAUX_AGY_REFUS_STDERR = fauxAgy("refus-stderr", `process.stderr.write(${JSON.stringify(`Error: ${REFUS_PERMISSION}\n`)}); process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Je n'ai pas pu terminer la relecture." })); process.exit(0);`);
const FAUX_AGY_REFUS_ECHEC = fauxAgy("refus-echec", `process.stdout.write(JSON.stringify({ status: "ERROR", response: 'Error: ${REFUS_PERMISSION}' })); process.exit(1);`);
const FAUX_AGY_JSON = fauxAgy("json", `process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "\`\`\`json\\n{\\"score\\": 8}\\n\`\`\`" })); process.exit(0);`);
const FAUX_AGY_PROSE = fauxAgy("prose", `process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Voici ma relecture en prose, sans JSON." })); process.exit(0);`);
const FAUX_AGY_REPRIS = fauxAgy("repris", `process.stderr.write(${JSON.stringify(`Warning: ${REFUS_PERMISSION}\n`)}); process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "\`\`\`json\\n{\\"score\\": 7}\\n\`\`\`" })); process.exit(0);`);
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
  ok(r.j.verdict === "FAIL" && r.j.statut === "json illisible" && !r.j.motif, `verdict ${r.j.verdict}, statut ${r.j.statut}, motif ${r.j.motif}`);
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

rmSync(T, { recursive: true, force: true });
console.log(`agent-tiers : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
