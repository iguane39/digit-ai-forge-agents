#!/usr/bin/env node
/**
 * verifier-regles-jugees.mjs — l'extrait des règles jointes à `concevoir` dérive des oracles qui jugeront la page (T18 de la revue
 * « Challenge du Trio par le Trio » du 15/12/2026).
 *
 * LE FAIT. `references/regles-jugees-concevoir.md` se tenait à la main et a dérivé 2 fois : le 27/11/2026, 12 maquettes de Codex et
 * de Gemini comptaient de 11 à 911 constats bloquants par page parce que l'extrait ne transmettait pas les règles (TF-2908) ; le
 * 14/12/2026, T8, B-T1, B-T3 et SC4 échouaient 6 fois sur 6 parce que l'extrait ne les citait pas (TF-3186).
 *
 * CE QUE FAIT LE SCRIPT. Il lit, dans le code des oracles et jamais dans une liste recopiée, chaque règle BLOQUANTE qu'ils jugent sur
 * une page HTML :
 *   - les oracles que `run-oracles-design.mjs` lance dans sa passe de fichier (`function passeFichier`), et dans chacun les règles
 *     émises par `add('bloquant', '<règle>', …)` ;
 *   - les familles de `render_page.py` (table `FAMILLES`) de sévérité « bloquant », sous l'identifiant qui ouvre leur libellé (V1, L2…)
 *     ou, à défaut, sous leur clé (`contenu_rogne`) ;
 *   - les codes de `check_html.py` (`--version-regles`), dont la sévérité n'est pas lisible : ils comptent comme bloquants.
 * Chaque règle bloquante doit être CITÉE dans l'extrait (son identifiant, sur une consigne), ou EXCLUE avec un motif dans
 * `references/regles-jugees-exclusions.json` (par couple oracle et règle, ou pour un oracle entier : V30). Sinon : FAIL, la règle et son oracle nommés.
 *
 * Usage : node verifier-regles-jugees.mjs [--extrait <f.md>] [--exclusions <f.json>] [--oracles-design <dossier>] [--page-html <dossier>]
 *   défauts : l'extrait et les exclusions du skill ; `<FORGE_ROOT>/digit-ai-forge-design/oracles` ; `scripts/` du skill frère digit-ai-page-html.
 * Sortie : JSON {verdict, regles_bloquantes, citees, exclues, manquantes: [{regle, oracle}], oracles_lus, oracles_exclus, avertissements, non_juge}
 * Exit : 0 PASS · 1 FAIL (une règle bloquante ni citée ni exclue avec motif, ou une exclusion sans motif) · 3 prérequis absent (oracles introuvables).
 */
import { existsSync, readFileSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SKILL = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const CONNUES = ["--extrait", "--exclusions", "--oracles-design", "--page-html"];
const sortir = (verdict, corps, code) => { process.stdout.write(JSON.stringify({ verdict, ...corps }, null, 1) + "\n"); process.exit(code); };
for (let i = 0; i < args.length; i += 2) {
  if (!CONNUES.includes(args[i]) || args[i + 1] === undefined || args[i + 1].startsWith("--")) sortir("REFUS", { message: `option inconnue ou sans valeur : ${args[i]} (attendues : ${CONNUES.join(", ")})` }, 2);
}
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
// La racine du parc : FORGE_ROOT, sinon le dossier qui porte le dépôt de ce skill (<racine>/<dépôt>/.claude/skills/<skill>).
const racine = process.env.FORGE_ROOT || dirname(dirname(dirname(dirname(SKILL))));
const fichierExtrait = resolve(opt("--extrait") || join(SKILL, "references", "regles-jugees-concevoir.md"));
const fichierExclusions = resolve(opt("--exclusions") || join(SKILL, "references", "regles-jugees-exclusions.json"));
const dossierDesign = resolve(opt("--oracles-design") || join(racine, "digit-ai-forge-design", "oracles"));
const dossierPage = resolve(opt("--page-html") || join(dirname(SKILL), "digit-ai-page-html", "scripts"));
export const MOTIF_MIN = 30;   // un motif d'exclusion est une phrase, pas un mot

const lanceurDesign = join(dossierDesign, "run-oracles-design.mjs"), renderPage = join(dossierPage, "render_page.py"), checkHtml = join(dossierPage, "check_html.py");
for (const [f, nom] of [[fichierExtrait, "extrait"], [lanceurDesign, "run-oracles-design.mjs"], [renderPage, "render_page.py"]])
  if (!existsSync(f)) sortir("PREREQUIS_ABSENT", { message: `${nom} introuvable : ${f}` }, 3);

const non_juge = [
  "règles émises sous une autre forme que add('bloquant', …) dans les oracles de forge-design (un constat construit en objet `{ sev, regle }`) : non lues",
  "oracles joués hors de la passe de fichier (instance servie, options --corpus, --dtcg, --composition…), et oracle-a11y.py de quality-oracles sous --rendu : non lus",
  "échéances d'echeances.json qui durcissent une famille de render_page.py après une date : seule la sévérité écrite dans FAMILLES est lue",
  "le sens de la consigne : une règle citée est comptée couverte, que sa phrase soit juste ou non",
];

// 1. La passe de fichier de run-oracles-design.mjs : le corps de `function passeFichier(`, accolades comptées.
const srcLanceur = readFileSync(lanceurDesign, "utf8");
const debut = srcLanceur.indexOf("function passeFichier(");
if (debut < 0) sortir("PREREQUIS_ABSENT", { message: "run-oracles-design.mjs ne porte plus de function passeFichier : la passe de fichier n'est pas lisible" }, 3);
// La liste des paramètres se saute d'abord (elle peut porter une accolade : `{ muet = false } = {}`), puis le corps se borne.
let i = srcLanceur.indexOf("(", debut), prof = 0, finPasse = -1;
for (; i < srcLanceur.length; i++) { if (srcLanceur[i] === "(") prof++; else if (srcLanceur[i] === ")" && --prof === 0) break; }
for (i = srcLanceur.indexOf("{", i), prof = 0; i >= 0 && i < srcLanceur.length; i++) { if (srcLanceur[i] === "{") prof++; else if (srcLanceur[i] === "}" && --prof === 0) { finPasse = i; break; } }
if (finPasse < 0) sortir("PREREQUIS_ABSENT", { message: "run-oracles-design.mjs : le corps de passeFichier ne se borne pas" }, 3);
const passe = srcLanceur.slice(debut, finPasse + 1);
const oraclesDesign = [...new Set([...passe.matchAll(/lancer\(\s*['"](oracle-[a-z0-9-]+\.mjs)['"]/g)].map((m) => m[1]))];

const regles = new Map();   // identifiant -> Set(oracles)
const ajouter = (id, oracle) => { if (!regles.has(id)) regles.set(id, new Set()); regles.get(id).add(oracle); };
const oracles_lus = [];
for (const o of oraclesDesign) {
  const f = join(dossierDesign, o);
  if (!existsSync(f)) { non_juge.push(`${o} : lancé par la passe de fichier, absent du dossier`); continue; }
  const ids = [...readFileSync(f, "utf8").matchAll(/\badd\(\s*['"]bloquant['"]\s*,\s*['"`]([A-Z][A-Za-z0-9-]*\d+)['"`]/g)].map((m) => m[1]);
  oracles_lus.push({ oracle: o, bloquantes: [...new Set(ids)].length });
  for (const id of ids) ajouter(id, o);
}

// 2. render_page.py : la table FAMILLES, tuples ("clé", "libellé", "sévérité").
const srcRender = readFileSync(renderPage, "utf8");
const blocFamilles = /^FAMILLES = \[([\s\S]*?)^\]/m.exec(srcRender);
if (!blocFamilles) sortir("PREREQUIS_ABSENT", { message: "render_page.py ne porte plus de table FAMILLES lisible" }, 3);
let nRender = 0;
for (const m of blocFamilles[1].matchAll(/\(\s*"([a-z0-9_]+)"\s*,\s*"([^"]+)"\s*,\s*"([a-z]+)"\s*\)/g)) {
  if (m[3] !== "bloquant") continue;
  const id = (/^([A-Z]{1,3}\d+)\b/.exec(m[2]) || [])[1] || m[1];
  ajouter(id, "render_page.py"); nRender++;
}
oracles_lus.push({ oracle: "render_page.py", bloquantes: nRender });

// 3. Les exclusions motivées : par règle ({regle, oracle, motif}) ou pour un oracle entier ({oracle, motif}).
let exclusions = { regles: [], oracles: [] };
if (existsSync(fichierExclusions)) {
  const brut = readFileSync(fichierExclusions, "utf8");
  try { exclusions = JSON.parse(brut.charCodeAt(0) === 0xfeff ? brut.slice(1) : brut); } catch { sortir("FAIL", { message: `exclusions illisibles (JSON) : ${fichierExclusions}` }, 1); }
}
const motive = (e) => typeof e.motif === "string" && e.motif.trim().length >= MOTIF_MIN;
const sansMotif = [...(exclusions.regles || []), ...(exclusions.oracles || [])].filter((e) => !motive(e)).map((e) => e.regle || e.oracle);
const oraclesExclus = new Map((exclusions.oracles || []).filter(motive).map((e) => [e.oracle, e.motif.trim()]));
// V30 : une exclusion de règle vise le COUPLE oracle et règle : un identifiant que 2 oracles émettent ne s'exclut pas d'un oracle par l'autre.
const cleCouple = (regle, oracle) => `${oracle}|${regle}`;
const reglesExclues = new Map((exclusions.regles || []).filter(motive).filter((e) => e.oracle).map((e) => [cleCouple(e.regle, e.oracle), e]));

// check_html.py : ses codes se lisent par son interface (--version-regles) ; exclu pour l'oracle entier, il n'est pas exigé.
if (existsSync(checkHtml)) {
  const r = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [checkHtml, "--version-regles"], { encoding: "utf8", timeout: 60000, env: { ...process.env, PYTHONUTF8: "1" } });
  let codes = null; try { codes = JSON.parse(r.stdout).regles; } catch { /* jugé ci-dessous */ }
  if (!Array.isArray(codes)) non_juge.push("check_html.py : --version-regles illisible (Python absent ?), ses codes ne sont pas lus");
  else {
    oracles_lus.push({ oracle: "check_html.py", bloquantes: codes.length, note: "sévérité non lisible : chaque code compte comme bloquant" });
    for (const c of codes) ajouter(c, "check_html.py");
  }
} else non_juge.push(`check_html.py absent : ${checkHtml}`);

// 4. Ce que cite l'extrait : un identifiant compte quand il paraît entre deux bornes qui ne le prolongent pas (T4 n'est pas cité par T4-1).
const extrait = readFileSync(fichierExtrait, "utf8");
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cite = (id) => new RegExp(`(^|[^A-Za-z0-9_-])${echapper(id)}(?![A-Za-z0-9_]|-[A-Za-z0-9])`, "m").test(extrait);

const manquantes = [], citees = [], exclues = [];
for (const [id, os] of [...regles.entries()].sort((a, b) => a[0].localeCompare(b[0], "fr", { numeric: true }))) {
  const exigeants = [...os].filter((o) => !oraclesExclus.has(o));
  if (!exigeants.length) continue;
  if (cite(id)) { citees.push(id); continue; }
  const sansExclusion = exigeants.filter((o) => !reglesExclues.has(cleCouple(id, o)));
  if (!sansExclusion.length) exclues.push(id);
  else manquantes.push({ regle: id, oracle: sansExclusion.join(", ") });
}
const avertissements = [...reglesExclues.values()].filter((e) => !(regles.has(e.regle) && regles.get(e.regle).has(e.oracle))).map((e) => `exclusion périmée : ${e.regle} n'est plus émise en bloquant par ${e.oracle} parmi les oracles lus`);
for (const e of (exclusions.regles || []).filter((x) => motive(x) && !x.oracle)) avertissements.push(`exclusion sans oracle : ${e.regle}, elle ne couvre rien (une exclusion de règle nomme son oracle)`);
for (const o of oraclesExclus.keys()) if (!oracles_lus.some((x) => x.oracle === o) && !oraclesDesign.includes(o)) avertissements.push(`exclusion d'oracle périmée : ${o} n'est pas lu`);
for (const id of sansMotif) avertissements.push(`exclusion sans motif (au moins ${MOTIF_MIN} caractères) : ${id}, elle ne couvre rien`);

const corps = { regles_bloquantes: regles.size, citees: citees.length, exclues: exclues.length, manquantes, exclusions_sans_motif: sansMotif,
  oracles_lus, oracles_exclus: [...oraclesExclus].map(([oracle, motif]) => ({ oracle, motif })), extrait: basename(fichierExtrait), avertissements, non_juge };
if (manquantes.length || sansMotif.length)
  sortir("FAIL", { ...corps, motif: `${manquantes.length} règle(s) bloquante(s) sans consigne dans l'extrait ni exclusion motivée${sansMotif.length ? `, ${sansMotif.length} exclusion(s) sans motif` : ""} : ajouter la consigne (avec l'identifiant) à ${basename(fichierExtrait)}, ou l'exclusion motivée à ${basename(fichierExclusions)}` }, 1);
sortir("PASS", corps, 0);
