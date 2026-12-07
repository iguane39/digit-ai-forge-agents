#!/usr/bin/env node
/**
 * etat-file.test.mjs — recette d'etat-file.mjs sur un pilot jetable (TF-3137, 07/12/2026).
 *
 * Le fait : le 07/12/2026, etat-file.mjs a rendu « reste 0 : la boucle peut s'arrêter » avec 19 lots au sas
 * d'arrivée ; l'accueil a ensuite fait entrer 31 candidats. Un lot au sas compte dans « reste ».
 *
 * Le pilot jetable porte une copie de todo/lib-action.mjs du vrai pilot (lu, jamais écrit), un registre vide et un juge
 * de boîte qui rend PASS. Usage : node etat-file.test.mjs [--pilot <dossier du pilot>] · exit 0 tout vert, 1 sinon.
 */
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, "etat-file.mjs");
const i = process.argv.indexOf("--pilot");
const vraiPilot = i > 0 ? process.argv[i + 1] : [process.env.FORGE_ROOT && join(process.env.FORGE_ROOT, "digit-ai-factory"), "c:/dev/digit-ai-factory"].filter(Boolean).find((d) => existsSync(join(d, "todo", "lib-action.mjs")));
if (!vraiPilot) { console.error("etat-file.test : pilot introuvable (lib-action.mjs), --pilot <dossier>"); process.exit(2); }

const T = mkdtempSync(join(tmpdir(), "etat-file-"));
mkdirSync(join(T, "todo"), { recursive: true });
mkdirSync(join(T, "oracles"), { recursive: true });
mkdirSync(join(T, "input", "00-retours", "_arrivee"), { recursive: true });
writeFileSync(join(T, "todo", "TODO.jsonl"), "", "utf8");
copyFileSync(join(vraiPilot, "todo", "lib-action.mjs"), join(T, "todo", "lib-action.mjs"));
writeFileSync(join(T, "oracles", "oracle-boite-entree.mjs"), 'console.log(JSON.stringify({ verdict: "PASS", findings: [] }));\n', "utf8");

let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const jouer = () => {
  const r = spawnSync(process.execPath, [OUTIL, "--racine", T, "--pilot", T, "--json"], { encoding: "utf8", windowsHide: true });
  return { code: r.status, j: JSON.parse(r.stdout || "{}"), sortie: (r.stdout || "") + (r.stderr || "") };
};

check("vert — sas vide, registre vide : reste 0, exit 0", () => {
  const r = jouer();
  if (r.code !== 0 || r.j.reste !== 0) throw new Error(`exit ${r.code}, reste ${r.j.reste} : ${r.sortie.slice(0, 300)}`);
});

const NOM_REEL = "Client-Reel-Inconnu - RETOURS - 20261207a";
writeFileSync(join(T, "input", "00-retours", "_arrivee", `${NOM_REEL}.tf.jsonl`), "{}\n", "utf8");
check("TF-3137 rouge — un lot au sas : reste 1, exit 1, rubrique « sas d'arrivée » sans le nom du lot", () => {
  const r = jouer();
  if (r.code !== 1 || r.j.reste !== 1) throw new Error(`exit ${r.code}, reste ${r.j.reste}, attendus 1 et 1 : ${r.sortie.slice(0, 300)}`);
  if (!r.j.files || r.j.files["sas d'arrivée"]?.length !== 1) throw new Error("la rubrique « sas d'arrivée » ne porte pas le lot");
  if (r.sortie.includes("Client-Reel-Inconnu")) throw new Error("le nom réel du lot est imprimé");
});

rmSync(T, { recursive: true, force: true });
console.log(`\netat-file.test : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
