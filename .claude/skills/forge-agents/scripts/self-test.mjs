#!/usr/bin/env node
/**
 * self-test.mjs — rejoue les fixtures du compilateur (1 verte, 3 rouges), le champ `modele`
 * (D-1 (a) du pilot, 25/09/2026 : 3 vertes, 1 rouge), le cycle ledger et le relevé de la
 * version servie.
 * Exit 0 si tous les contrôles passent, 1 sinon. À rejouer après toute modification du skill.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, mkdtempSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "..", "fixtures");
const compile = join(here, "compile-agent-def.mjs");
const ledger = join(here, "ledger.mjs");
const oracledefs = join(here, "oracle-defs.mjs");
const otlpProject = join(here, "otlp-project.mjs");
const oracleAgentEvals = join(here, "oracle-agent-evals.mjs");
let pass = 0, failCount = 0;

function check(name, fn) {
  try { fn(); console.log(`  [PASS] ${name}`); pass++; }
  catch (e) { console.error(`  [FAIL] ${name} — ${e.message}`); failCount++; }
}
async function checkAsync(name, fn) {
  try { await fn(); console.log(`  [PASS] ${name}`); pass++; }
  catch (e) { console.error(`  [FAIL] ${name} — ${e.message}`); failCount++; }
}
function spawnAppend(file, obj) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [ledger, "append", file, JSON.stringify(obj)], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(err || `exit ${code}`))));
  });
}
function run(script, args) { return execFileSync("node", [script, ...args], { encoding: "utf8" }); }
function mustRefuse(script, args, motif) {
  try { execFileSync("node", [script, ...args], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const err = String(e.stderr || "");
    if (!err.includes("[REFUS]")) throw new Error(`refus attendu, autre erreur : ${err.slice(0, 120)}`);
    if (motif && !err.includes(motif)) throw new Error(`motif « ${motif} » absent du refus`);
    return;
  }
  throw new Error("aurait dû refuser, a accepté");
}

const out = mkdtempSync(join(tmpdir(), "fa-selftest-"));

check("verte : agent.def valide compile avec tools restreints et frontières", () => {
  run(compile, [join(fixtures, "verte-review.yaml"), "--out", out]);
  const md = readFileSync(join(out, "propale-review.md"), "utf8");
  for (const attendu of ["tools: Read", "arbitrage à charge", "seules lectures autorisées", "en-tête de provenance", "digit-ai-propale-review"])
    if (!md.includes(attendu)) throw new Error(`sortie compilée : « ${attendu} » absent`);
});

check("rouge 1 : champ obligatoire manquant (arbitre) → refus", () =>
  mustRefuse(compile, [join(fixtures, "rouge-sans-arbitre.yaml"), "--out", out], "arbitre"));

check("rouge 2 : champ inconnu (budget) → refus fail-closed", () =>
  mustRefuse(compile, [join(fixtures, "rouge-champ-inconnu.yaml"), "--out", out], "champ inconnu"));

check("rouge 3 : lot avec un def invalide → refus sans écriture partielle", () => {
  const out2 = mkdtempSync(join(tmpdir(), "fa-lot-"));
  mustRefuse(compile, [join(fixtures, "verte-review.yaml"), join(fixtures, "rouge-sans-arbitre.yaml"), "--out", out2]);
  let ecrit = false;
  try { readFileSync(join(out2, "propale-review.md")); ecrit = true; } catch {}
  rmSync(out2, { recursive: true, force: true });
  if (ecrit) throw new Error("écriture partielle détectée : le def valide du lot a été écrit malgré le refus");
});

check("ledger : run_open + append + verify PASS, corruption → FAIL", () => {
  const lf = join(out, "ledger.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "self-test" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "fixture" })]);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("verify aurait dû passer");
  appendFileSync(lf, JSON.stringify({ seq: 9, ts: "2020-01-01T00:00:00Z", type: "triche" }) + "\n");
  try { execFileSync("node", [ledger, "verify", lf], { stdio: "pipe" }); }
  catch { return; }
  throw new Error("ledger corrompu accepté");
});

// TF-0385 (19/08) — FORME DU PAYLOAD de `oracles_verdict`. Le fait mesuré : 8 entrées de ce
// type dans un même ledger réel, SIX formes de champs différentes ; la liste des oracles qui
// ont tourné sur un run n'était donc pas calculable, et un juge de l'enclenchement n'avait pas
// d'entrée. Quatre sens joués, et le troisième est celui qui empêche le contrôle d'être
// désactivé au premier usage.
check("ledger TF-0385 : `oracles_verdict` conforme sous schéma déclaré → PASS", () => {
  const lf = join(out, "ledger-schema-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0" })]);
  run(ledger, ["append", lf, JSON.stringify({
    type: "oracles_verdict", oracle: "oracle-conformite-projet", verdict: "PASS",
    cible: "racine du projet", journal: "forge/oracles/conformite.json",
  })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("une entrée conforme doit passer");
  if (!v.includes("forme vérifiée sur 1 entrée")) throw new Error("le verdict doit DIRE ce qu il a vérifié : " + v);
});

// TF-1204 (13/09, retour produit) — UNE CLOTURE D ETAPE DIT CE QU ELLE FERME. Un appel lance
// pour lire l usage du journal a ecrit une entree `etape_close` sans etape ni resume ; le contrat
// nommait les champs, rien ne les exigeait, et le journal en ajout seul garde l entree vide.
check("ledger TF-1204 : `etape_close` sans `etape` ni `resume` → FAIL qui NOMME les deux champs", () => {
  const lf = join(out, "ledger-cloture-rouge.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0" })]);
  // TF-1366 (b)/(c), 21/09/2026 : `append` refuse DÉSORMAIS cette entrée à l'écriture, avant
  // même `verify` — une `etape_close` sans rien d'autre que son type est aussi une entrée « sans
  // contenu » (b), et un type contraint auquel manque un champ dû sous schéma déclaré (c).
  let refusApp = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "etape_close" })], { stdio: "pipe" }); }
  catch (e) { refusApp = String(e.stderr || ""); }
  if (refusApp === null) throw new Error("append aurait dû refuser une `etape_close` sans contenu (TF-1366 b)");
  if (!refusApp.includes("[LEDGER FAIL]")) throw new Error("refus attendu avec [LEDGER FAIL] : " + refusApp);

  // Le fait mesuré le 13/09 reste possible via un AUTRE écrivain que cet `append` durci (un
  // autre outil, un ledger antérieur au correctif) : `verify` doit continuer à le voir, après
  // coup, sur un ledger qu'il n'a pas lui-même gardé — c'est le fait mesuré original, inchangé.
  // TF-1401 : horodatée APRÈS la naissance de la règle (22/09/2026) — avant, elle est antérieure.
  const lfTiers = join(out, "ledger-cloture-rouge-tiers.jsonl");
  ecrireBrut(lfTiers, [
    { seq: 1, ts: "2026-09-23T10:00:00Z", type: "run_open", schema_ledger: "1.0" },
    { seq: 2, ts: "2026-09-23T10:00:01Z", type: "etape_close" },
  ]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lfTiers], { stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || "") + String(e.stdout || ""); }
  if (sortie === null) throw new Error("une cloture d etape vide a ete acceptee — c est le fait mesure du 13/09");
  if (!sortie.includes("`etape`")) throw new Error("l echec ne NOMME pas le champ etape : " + sortie);
  if (!sortie.includes("`resume`")) throw new Error("l echec ne NOMME pas le champ resume : " + sortie);
});

// TF-1401 (24/09, corrigé le 12/10) — la règle du 22/09 ne juge pas les clôtures écrites avant
// elle : 2 ledgers réels du parc, en schéma 1.0, rendaient FAIL pour cette seule raison.
check("ledger TF-1401 : `etape_close` sans `resume` ANTÉRIEURE au 22/09 → PASS, comptée [ANTÉRIEUR] ; la même le 22/09 → FAIL", () => {
  const lfAvant = join(out, "ledger-cloture-anterieure.jsonl");
  ecrireBrut(lfAvant, [
    { seq: 1, ts: "2026-09-05T16:28:49Z", type: "run_open", schema_ledger: "1.0" },
    { seq: 2, ts: "2026-09-21T23:59:59Z", type: "etape_close", etape: "conception" },
  ]);
  const v = run(ledger, ["verify", lfAvant]);
  if (!v.includes("[PASS]")) throw new Error("une cloture antérieure à sa règle doit passer : " + v);
  if (!v.includes("[ANTÉRIEUR]") || !v.includes("seq 2")) throw new Error("l antériorité doit se DIRE, avec le seq : " + v);
  const lfApres = join(out, "ledger-cloture-posterieure.jsonl");
  ecrireBrut(lfApres, [
    { seq: 1, ts: "2026-09-05T16:28:49Z", type: "run_open", schema_ledger: "1.0" },
    { seq: 2, ts: "2026-09-22T00:00:00Z", type: "etape_close", etape: "conception" },
  ]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lfApres], { stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || "") + String(e.stdout || ""); }
  if (sortie === null) throw new Error("une cloture sans resume datée du jour de la règle a été acceptée");
  if (!sortie.includes("`resume`")) throw new Error("l echec ne NOMME pas le champ resume : " + sortie);
});

check("ledger TF-1204 : une `etape_close` complete passe — la regle ne deborde pas", () => {
  const lf = join(out, "ledger-cloture-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_close", etape: "tests", resume: "audit forge_tests exit 0, 3 seuils tenus" })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("une cloture complete doit passer : " + v);
});

check("ledger TF-0385 : `oracles_verdict` sans `oracle` → FAIL qui NOMME le champ", () => {
  const lf = join(out, "ledger-schema-rouge.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0" })]);
  // La forme réellement rencontrée : un `oracles` imbriqué, aucun verdict de premier niveau.
  // TF-1366 (c), 21/09/2026 : `append` refuse DÉSORMAIS cette entrée à l'écriture, sous le
  // schéma déclaré par le `run_open` qui précède — avant même `verify`.
  let refusApp = null;
  try {
    execFileSync("node", [ledger, "append", lf, JSON.stringify({
      type: "oracles_verdict", etape: "tests", oracles: { forge_tests: "PARTIEL" },
    })], { stdio: "pipe" });
  } catch (e) { refusApp = String(e.stderr || ""); }
  if (refusApp === null) throw new Error("append aurait dû refuser un oracles_verdict sans oracle/verdict sous schéma déclaré (TF-1366 c)");
  if (!refusApp.includes("`oracle`") || !refusApp.includes("`verdict`")) throw new Error("le refus d'append ne nomme pas les deux champs dus : " + refusApp);

  // La forme réellement rencontrée le 19/08 reste possible via un AUTRE écrivain que cet
  // `append` durci : `verify` doit continuer à la voir, après coup, sur un ledger qu'il n'a pas
  // lui-même gardé — c'est le fait mesuré original (TF-0385), inchangé.
  const lfTiers = join(out, "ledger-schema-rouge-tiers.jsonl");
  ecrireBrut(lfTiers, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", schema_ledger: "1.0" },
    { seq: 2, ts: "2026-01-01T10:00:01Z", type: "oracles_verdict", etape: "tests", oracles: { forge_tests: "PARTIEL" } },
  ]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lfTiers], { stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || "") + String(e.stdout || ""); }
  if (sortie === null) throw new Error("une entrée sans `oracle` ni `verdict` a été acceptée");
  if (!sortie.includes("`oracle`")) throw new Error("l échec ne NOMME pas le champ manquant : " + sortie);
  if (!sortie.includes("`verdict`")) throw new Error("le second champ manquant n est pas nommé : " + sortie);
  if (!sortie.includes("aucun juge ne peut savoir ce qui a tourne")) {
    throw new Error("l échec ne dit pas POURQUOI le champ est dû : " + sortie);
  }
});

// LE SENS QUI COMPTE LE PLUS. Sans lui, ce contrôle mettrait en échec les trois ledgers du parc
// dès son premier passage — et un contrôle qui met tout l'existant en échec se fait désactiver
// (c'est le motif que R-33 bis donne pour ne pas armer d'office le verdict websec : « armer un
// gate que personne n'a exercé le ferait désarmer au premier faux positif »). L'antériorité se
// DÉCLARE, sur le modèle exact de R-32 bis du pilot.
check("ledger TF-0385 : un ledger SANS `schema_ledger` est DÉCLARÉ non vérifié, jamais mis en échec", () => {
  const lf = join(out, "ledger-anterieur.jsonl");
  // TF-2686 (22/11/2026) : `append` refuse désormais l'entrée amputée même sans schéma ; le ledger ANTÉRIEUR, lui, existe déjà
  // sur le disque avec ses entrées amputées (1 444 entrées hors vocabulaire sur 7 243 au parc, TF-2245). On le pose donc tel qu'il
  // a été écrit, brut : l'assertion de `verify` ci-dessous ne bouge pas.
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "avant le schema" },
    { seq: 2, ts: "2026-01-01T10:01:00Z", type: "oracles_verdict", etape: "tests", oracles: { forge_tests: "PARTIEL" } },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un ledger antérieur au schéma ne doit PAS échouer");
  if (!v.includes("[NON VÉRIFIÉ]")) throw new Error("l antériorité doit être DITE, pas tue : " + v);
  if (!v.includes("l'histoire ne se réécrit pas")) {
    throw new Error("le remède doit viser le PROCHAIN run, jamais la réécriture : " + v);
  }
});

check("ledger TF-0385 : les autres types ne sont PAS contraints", () => {
  // Un ledger sur-contraint cesse d accepter ce qu un run a besoin de consigner. Seul le type
  // dont l absence de forme rendait un fait incalculable est jugé.
  const lf = join(out, "ledger-autres-types.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", n_importe_quoi: true })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "libre" })]);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) {
    throw new Error("un type non contraint doit rester libre");
  }
});

check("ledger --fichier : payload lu depuis un fichier (avec BOM UTF-8 PowerShell) → mêmes validations", () => {
  const lf = join(out, "ledger-fichier.jsonl");
  const p1 = join(out, "payload-1.json");
  const p2 = join(out, "payload-2-bom.json");
  writeFileSync(p1, JSON.stringify({ type: "run_open", substrat: "self-test-fichier" }));
  run(ledger, ["append", lf, "--fichier", p1]);
  // BOM UTF-8 : Out-File/Set-Content PowerShell 5.1 l'écrivent par défaut sur un fichier —
  // --fichier doit l'absorber sans « Unexpected token » (raison d'être de l'option, RA-1).
  writeFileSync(p2, "﻿" + JSON.stringify({ type: "etape_open", detail: "fixture --fichier" }));
  run(ledger, ["append", lf, "--fichier", p2]);
  const verif = run(ledger, ["verify", lf]);
  if (!verif.includes("[PASS]")) throw new Error("verify aurait dû passer sur un ledger alimenté par --fichier");
  const lignes = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (lignes.length !== 2) throw new Error(`2 entrées attendues, ${lignes.length} trouvées`);
  if (lignes[1].detail !== "fixture --fichier") throw new Error("payload BOM mal décodé (JSON.parse aurait dû échouer sans le retrait du BOM)");
});

check("ledger --fichier : chemin manquant après --fichier → refus explicite", () => {
  const lf = join(out, "ledger-fichier-2.jsonl");
  try { execFileSync("node", [ledger, "append", lf, "--fichier"], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    if (!String(e.stderr || "").includes("[LEDGER FAIL]")) throw new Error("refus attendu avec [LEDGER FAIL]");
    return;
  }
  throw new Error("aurait dû refuser --fichier sans chemin");
});

await checkAsync("ledger : verrou — appends concurrents (2 process × N) sans collision de seq", async () => {
  const lf2 = join(out, "ledger-concurrence.jsonl");
  run(ledger, ["append", lf2, JSON.stringify({ type: "run_open", substrat: "self-test-concurrence" })]);
  const N = 15;
  const appels = [];
  for (let i = 0; i < N; i++) {
    appels.push(spawnAppend(lf2, { type: "etape_open", proc: "a", i }));
    appels.push(spawnAppend(lf2, { type: "etape_open", proc: "b", i }));
  }
  await Promise.all(appels);
  const verifOut = run(ledger, ["verify", lf2]);
  if (!verifOut.includes("[PASS]")) throw new Error("verify aurait dû passer après appends concurrents");
  const lignes = readFileSync(lf2, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (lignes.length !== 2 * N + 1) throw new Error(`nb lignes ${lignes.length} attendu ${2 * N + 1}`);
  const seqs = lignes.map((l) => l.seq);
  if (new Set(seqs).size !== seqs.length) throw new Error("collision de seq détectée entre process concurrents");
});

// --- TF-0410 (20/08) : HORODATAGES — accumulation, garde à l'append, rectification déclarée.
// Le fait mesuré : un ledger réel de 138 entrées portait DEUX reculs d'horodatage et le second
// est resté invisible trois jours, parce que `verify` sortait au premier écart. Le sens qui
// compte le plus ici est le test ANTI-FAIL-FAST : il ne suffit pas que le verdict soit rouge,
// il faut que les DEUX seq soient nommés — un contrôle qui cesse de compter ne dit pas
// « un défaut », il dit « au moins un défaut ».
//
// Les fixtures rouges sont écrites À LA MAIN et non par `append` : `append` refuse désormais un
// ts qui remonte, donc il ne peut plus fabriquer le défaut. Cette impossibilité EST le correctif.
function ecrireBrut(chemin, entrees) {
  writeFileSync(chemin, entrees.map((e) => JSON.stringify(e)).join("\n") + "\n");
}
// Deux reculs, et un seul serait vu par un vérificateur fail-fast : seq 3 (09:00 sous 12:00)
// et seq 5 (11:00 sous 13:00).
const DEUX_RECULS = [
  { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-ts" },
  { seq: 2, ts: "2026-01-01T12:00:00Z", type: "note", detail: "en ordre" },
  { seq: 3, ts: "2026-01-01T09:00:00Z", type: "mise_en_production", detail: "horodatée à l heure de l action" },
  { seq: 4, ts: "2026-01-01T13:00:00Z", type: "note", detail: "en ordre" },
  { seq: 5, ts: "2026-01-01T11:00:00Z", type: "mise_en_production", detail: "second recul, celui qui restait masqué" },
];
const DECL_3 = { seq: 3, ts_consigne: "2026-01-01T09:00:00Z", ts_reel_estime: "2026-01-01T12:30:00Z", cause: "heure de l action et non de consignation" };
const DECL_5 = { seq: 5, ts_consigne: "2026-01-01T11:00:00Z", ts_reel_estime: "2026-01-01T13:30:00Z", cause: "heure de l action et non de consignation" };
function verifyRouge(lf) {
  try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { return { sortie: String(e.stdout || "") + String(e.stderr || ""), code: e.status }; }
  throw new Error("verify aurait dû sortir en échec (exit 1)");
}

check("ledger TF-0410 : ledger sans recul → PASS exit 0 (le contrôle plus strict ne casse pas le vert)", () => {
  const lf = join(out, "ts-vert.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-ts" },
    { seq: 2, ts: "2026-01-01T10:00:00Z", type: "note", detail: "ts égal : non décroissant, donc accepté" },
    { seq: 3, ts: "2026-01-01T11:00:00Z", type: "note", detail: "croissant" },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un ledger monotone doit passer");
  if (v.includes("[RECTIFIÉ]")) throw new Error("aucune rectification n est déclarée : rien ne doit s imprimer");
});

check("ledger TF-0410 : DEUX reculs → FAIL qui nomme les DEUX seq et les deux horodatages (anti-fail-fast)", () => {
  const lf = join(out, "ts-deux-reculs.jsonl");
  ecrireBrut(lf, DEUX_RECULS);
  const { sortie } = verifyRouge(lf);
  for (const attendu of [
    "seq 3 : horodatage décroissant (2026-01-01T09:00:00Z après 2026-01-01T12:00:00Z)",
    "seq 5 : horodatage décroissant (2026-01-01T11:00:00Z après 2026-01-01T13:00:00Z)",
  ]) if (!sortie.includes(attendu)) throw new Error(`écart non nommé : « ${attendu} » absent de la sortie`);
  if (!sortie.includes("2 écart(s)")) throw new Error("le compte des écarts doit être dit (2), pas seulement le premier écart");
});

check("ledger TF-0410 : rectification déclarant les DEUX seq → exit 0 avec DEUX lignes [RECTIFIÉ]", () => {
  const lf = join(out, "ts-rectifie-deux.jsonl");
  ecrireBrut(lf, [...DEUX_RECULS, {
    seq: 6, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage", entrees: [DECL_3, DECL_5],
  }]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("les deux écarts sont déclarés : le ledger doit passer");
  const rectifies = v.split("\n").filter((l) => l.includes("[RECTIFIÉ]"));
  if (rectifies.length !== 2) throw new Error(`2 lignes [RECTIFIÉ] attendues, ${rectifies.length} trouvée(s) — rectifié n est pas effacé`);
  for (const s of ["seq 3", "seq 5", "déclaré par la rectification du seq 6"])
    if (!v.includes(s)) throw new Error(`« ${s} » absent des lignes [RECTIFIÉ]`);
  if (!v.includes("rectifié(s) (seq 3, 5)")) throw new Error("le verdict PASS doit compter les écarts rectifiés, jamais les taire");
});

check("ledger TF-0410 : rectification partielle (un seul des deux) → exit 1, un FAIL ET un [RECTIFIÉ]", () => {
  const lf = join(out, "ts-rectifie-partiel.jsonl");
  ecrireBrut(lf, [...DEUX_RECULS, {
    seq: 6, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage", entrees: [DECL_3],
  }]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("[RECTIFIÉ] seq 3")) throw new Error("le seq déclaré doit s imprimer [RECTIFIÉ] même quand le verdict est rouge");
  if (!sortie.includes("1 écart(s) non rectifié(s)")) throw new Error("l écart NON déclaré doit rester un FAIL compté");
  if (!sortie.includes("seq 5 : horodatage décroissant")) throw new Error("l écart non déclaré doit être nommé");
  if (sortie.includes("[RECTIFIÉ] seq 5")) throw new Error("un seq NON déclaré ne doit jamais passer pour rectifié");
});

check("ledger TF-0410 : la rectification ne couvre pas un seq POSTÉRIEUR — on ne se dédouane pas d'avance", () => {
  const lf = join(out, "ts-rectif-future.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-ts" },
    { seq: 2, ts: "2026-01-01T12:00:00Z", type: "rectification_horodatage", entrees: [
      { seq: 3, ts_consigne: "2026-01-01T09:00:00Z", ts_reel_estime: "2026-01-01T12:30:00Z", cause: "tentative de couverture anticipée" }] },
    { seq: 3, ts: "2026-01-01T09:00:00Z", type: "note", detail: "recul couvert d avance ?" },
  ]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("ne lui est pas ANTÉRIEUR")) throw new Error("la déclaration d un seq postérieur doit être refusée explicitement");
  if (!sortie.includes("seq 3 : horodatage décroissant")) throw new Error("l écart doit rester un FAIL : la couverture anticipée ne vaut rien");
  if (sortie.includes("[RECTIFIÉ]")) throw new Error("rien ne doit être rectifié par une déclaration anticipée");
});

check("ledger TF-0410 : `ts_consigne` qui ne correspond pas à l'histoire ne couvre rien", () => {
  const lf = join(out, "ts-rectif-menteuse.jsonl");
  ecrireBrut(lf, [...DEUX_RECULS, {
    seq: 6, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage",
    entrees: [{ ...DECL_3, ts_consigne: "2026-01-01T08:00:00Z" }, DECL_5],
  }]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("ne correspond pas à")) throw new Error("un ts_consigne qui ne colle pas au ts réel doit être dit");
  if (sortie.includes("[RECTIFIÉ] seq 3")) throw new Error("seq 3 ne doit PAS être rectifié : la déclaration ne correspond pas");
  if (!sortie.includes("[RECTIFIÉ] seq 5")) throw new Error("seq 5, correctement déclaré, doit rester rectifié");
});

check("ledger TF-0410 : déclaration incomplète (cause absente) → écart, jamais une couverture", () => {
  const lf = join(out, "ts-rectif-incomplete.jsonl");
  const { cause, ...sansCause } = DECL_3;
  ecrireBrut(lf, [...DEUX_RECULS, {
    seq: 6, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage", entrees: [sansCause, DECL_5],
  }]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("déclaration incomplète") || !sortie.includes("`cause`")) throw new Error("le champ dû manquant doit être nommé");
  if (sortie.includes("[RECTIFIÉ] seq 3")) throw new Error("une déclaration incomplète ne couvre rien");
});

// --- TF-2494 (14/11/2026) : LE SAUT DE SEQ EN AVANT A SES DEUX VOIES, comme R-42 du pilot (a86f397d). Jusqu'ici ce
// test-ci, écrit sous TF-0410, FIGEAIT le contraire : « un seq SAUTÉ reste FAIL, même nommé par une rectification ». La
// décision de TF-2494 renverse cette règle pour le seul saut en avant — la fixture de ce vieux test (la rectification qui
// nomme le seq 3 avec son ts) devient le cas VERT ci-dessous, et le FAIL reste dû à tout saut que rien ne couvre.
const SAUT_ENTREES = [
  { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-saut" },
  { seq: 2, ts: "2026-01-01T10:30:00Z", type: "note", detail: "avant la lacune" },
  { seq: 6, ts: "2026-01-01T11:00:00Z", type: "note", detail: "seq 3 à 5 jamais écrits" },
];
const RECTIF_SAUT = (seq, tsConsigne, cause = "trois entrées écrites par une session dont le dépôt a été perdu") => ({
  seq, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage", entrees: [{ seq: 6, ts_consigne: tsConsigne, ts_reel_estime: tsConsigne, cause }],
});
check("ledger TF-2494 (rouge) : un saut en avant que rien ne déclare reste FAIL, il nomme la lacune (seq 3 à 5) et dit le remède", () => {
  const lf = join(out, "t2494-saut-nu.jsonl");
  ecrireBrut(lf, SAUT_ENTREES);
  const { sortie, code } = verifyRouge(lf);
  if (code !== 1) throw new Error(`exit 1 attendu, ${code}`);
  if (!sortie.includes("seq 6 attendu 3") || !sortie.includes("saut en avant, seq 3 à 5 jamais écrits")) throw new Error("la lacune doit être nommée : " + sortie.slice(0, 400));
  if (!sortie.includes("rectification_horodatage") || !sortie.includes("anteriorite_ledger")) throw new Error("les deux voies du remède doivent être dites : " + sortie.slice(0, 500));
});
check("ledger TF-2494 (vert) : une rectification ultérieure qui nomme le seq qui SUIT la lacune, avec son ts, couvre le saut → exit 0, [RECTIFIÉ] saut en avant imprimé et compté", () => {
  const lf = join(out, "t2494-saut-rectifie.jsonl");
  ecrireBrut(lf, [...SAUT_ENTREES, RECTIF_SAUT(7, "2026-01-01T11:00:00Z")]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("le saut rectifié doit passer : " + v);
  if (!/\[RECTIFIÉ\][^\n]*seq 6 attendu 3[^\n]*saut en avant, seq 3 à 5 jamais écrits/.test(v)) throw new Error("le saut doit s'imprimer [RECTIFIÉ], jamais disparaître : " + v);
  if (!v.includes("1 saut(s) de seq en avant DÉCLARÉ(S)") || v.includes("[SANS OBJET]")) throw new Error("le saut couvert doit être compté au verdict, la déclaration appliquée : " + v);
});
check("ledger TF-2494 (rouge) : une rectification dont `ts_consigne` ne colle pas à l'entrée qui suit la lacune ne couvre rien → FAIL, la divergence nommée", () => {
  const lf = join(out, "t2494-saut-ts-diverge.jsonl");
  ecrireBrut(lf, [...SAUT_ENTREES, RECTIF_SAUT(7, "2026-01-01T11:30:00Z")]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("saut en avant") || !sortie.includes("une déclaration qui ne correspond pas à l'histoire ne couvre rien")) throw new Error("la divergence doit être nommée : " + sortie.slice(0, 500));
});
check("ledger TF-2494 (rouge) : une rectification de saut incomplète (cause absente) reste un écart, et le saut reste FAIL", () => {
  const lf = join(out, "t2494-saut-incomplet.jsonl");
  const r = RECTIF_SAUT(7, "2026-01-01T11:00:00Z");
  delete r.entrees[0].cause;
  ecrireBrut(lf, [...SAUT_ENTREES, r]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("déclaration incomplète") || !sortie.includes("saut en avant")) throw new Error("déclaration incomplète ET saut non couvert attendus : " + sortie.slice(0, 500));
});
check("ledger TF-2494 (vert) : une antériorité bornée (`avant` après le ts de l'entrée qui suit la lacune, cause ≥ 20) couvre le saut → exit 0, [ANTÉRIORITÉ] saut en avant imprimé", () => {
  const lf = join(out, "t2494-saut-anteriorite.jsonl");
  ecrireBrut(lf, [...SAUT_ENTREES,
    { seq: 7, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z", cause: "lacune de seq du 01/01, antérieure à la session qui la révèle" }]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("le saut antérieur déclaré doit passer : " + v);
  if (!/\[ANTÉRIORITÉ\][^\n]*seq 6 attendu 3[^\n]*saut en avant, seq 3 à 5 jamais écrits/.test(v)) throw new Error("le saut doit s'imprimer [ANTÉRIORITÉ] : " + v);
  if (!v.includes("1 saut(s) de seq en avant DÉCLARÉ(S)")) throw new Error("le saut couvert doit être compté au verdict : " + v);
});
check("ledger TF-2494 (rouge) : une antériorité qui ne couvre pas — `avant` au plus tôt que le saut, ou cause de 19 caractères — laisse le saut FAIL", () => {
  const tropTot = join(out, "t2494-anteriorite-trop-tot.jsonl");
  ecrireBrut(tropTot, [...SAUT_ENTREES,
    { seq: 7, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant: "2026-01-01T11:00:00Z", cause: "lacune de seq du 01/01, antérieure à la session qui la révèle" }]);
  if (!verifyRouge(tropTot).sortie.includes("saut en avant")) throw new Error("`avant` égal au ts du saut (strictement antérieur exigé) ne couvre pas");
  const courte = join(out, "t2494-anteriorite-cause-courte.jsonl");
  ecrireBrut(courte, [...SAUT_ENTREES,
    { seq: 7, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z", cause: "x".repeat(19) }]);
  if (!verifyRouge(courte).sortie.includes("saut en avant")) throw new Error("une cause de 19 caractères ne couvre pas (R-42 en demande 20)");
});
check("ledger TF-2494 (anti-fail-fast) : deux sauts, un seul couvert → FAIL qui ne nomme que le second, le premier [RECTIFIÉ]", () => {
  const lf = join(out, "t2494-deux-sauts.jsonl");
  ecrireBrut(lf, [
    ...SAUT_ENTREES,
    { seq: 7, ts: "2026-01-01T12:00:00Z", type: "note", detail: "en ordre" },
    { seq: 10, ts: "2026-01-01T13:00:00Z", type: "note", detail: "seq 8 et 9 jamais écrits, personne ne les déclare" },
    RECTIF_SAUT(11, "2026-01-01T11:00:00Z"),
  ]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("seq 10 attendu 8") || !sortie.includes("seq 8 à 9 jamais écrits")) throw new Error("le second saut doit être nommé : " + sortie.slice(0, 500));
  if (!sortie.includes("[RECTIFIÉ]") || !sortie.includes("1 écart(s) non rectifié(s)")) throw new Error("le premier saut est couvert et le compte dit 1 écart : " + sortie.slice(0, 500));
});
// TF-2540 RENVERSE ce cas, par décision (14/11/2026) : TF-2494 figeait « l'antériorité ne couvre ici que le saut en avant » alors que R-42
// du pilot couvre aussi une collision ; la décision de TF-2540 est que les deux juges rendent le même verdict. La même fixture (seq 2 en
// double, horodaté 10:45, sous une antériorité `avant` 12:00) est donc désormais couverte [ANTÉRIORITÉ] ; le FAIL reste dû à l'écart
// qu'aucune antériorité ne précède (cas « collision nue », « égal à `avant` » du bloc TF-2540 plus bas).
check("ledger TF-2494 → TF-2540 : un seq en double antérieur à `avant` est couvert [ANTÉRIORITÉ], comme R-42 le couvre (TF-2494 le laissait FAIL)", () => {
  const lf = join(out, "t2494-recul-hors-anteriorite.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-saut" },
    { seq: 2, ts: "2026-01-01T10:30:00Z", type: "note", detail: "en ordre" },
    { seq: 2, ts: "2026-01-01T10:45:00Z", type: "note", detail: "seq 2 en double, deuxième écrivain" },
    { seq: 3, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z", cause: "lacune de seq du 01/01, antérieure à la session qui la révèle" },
  ]);
  const sortie = run(ledger, ["verify", lf]);
  if (!sortie.includes("[PASS]") || !sortie.includes("[ANTÉRIORITÉ]") || !sortie.includes("seq en collision")) throw new Error("une collision antérieure à `avant` est couverte, imprimée [ANTÉRIORITÉ] : " + sortie.slice(0, 400));
});

check("ledger TF-0410 : append refuse un `ts` de payload ANTÉRIEUR au maximum, sans rien écrire", () => {
  const lf = join(out, "ts-append-garde.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "self-test-garde", ts: "2026-01-01T12:00:00Z" })]);
  const avant = readFileSync(lf, "utf8");
  try {
    execFileSync("node", [ledger, "append", lf, JSON.stringify({
      type: "etape_open", ts: "2026-01-01T09:00:00Z", detail: "heure du run Azure",
    })], { encoding: "utf8", stdio: "pipe" });
    throw new Error("append aurait dû refuser un ts antérieur");
  } catch (e) {
    if (!e.status) throw e; // relance l'échec du test lui-même, jamais confondu avec un refus
    const err = String(e.stderr || "");
    if (!err.includes("[LEDGER FAIL]") || !err.includes("ANTÉRIEUR")) throw new Error(`refus attendu nommant l antériorité, reçu : ${err.slice(0, 200)}`);
    if (!err.includes("ts_action")) throw new Error("le refus doit dire OÙ consigner l heure de l action (ts_action)");
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("le fichier a été modifié malgré le refus — un refus doit être sans écriture");
  // Et le sens inverse : un ts fourni qui NE remonte PAS reste accepté, mais annoncé.
  const okOut = run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", ts: "2026-01-01T13:00:00Z", detail: "consignation fixée" })]);
  if (!okOut.includes("[ATTENTION]")) throw new Error("un ts imposé par le payload doit être annoncé, jamais silencieux");
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre après un ts imposé non décroissant");
  const lignes = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (lignes.length !== 2) throw new Error(`2 entrées attendues, ${lignes.length} — le refus n a rien laissé passer`);
});

// --- TF-1422 (28/09/2026) : DES INSTANTS, JAMAIS DES CHAÎNES. Le fait mesuré chez un produit le
// 25/09 : `append` horodate en UTC, le produit écrit l'heure de Paris avec son décalage, et la
// monotonie se jugeait en comparant des chaînes. Les deux ledgers jetables du lot, tels quels :
// (a) seq 2 postérieure de 15 minutes mais écrite en UTC, accusée de recul à tort (exit 1) ;
// (b) seq 2 antérieure de 15 minutes, écrite avec décalage, passée à tort (exit 0).
check("ledger TF-1422 (a) : entrée POSTÉRIEURE écrite en UTC après une heure à décalage → PASS, aucun faux recul", () => {
  const lf = join(out, "ts-instant-a.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-09-25T09:30:00+02:00", type: "run_open" },
    { seq: 2, ts: "2026-09-25T07:45:00.000Z", type: "retour" },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("07:45Z est postérieur de 15 minutes à 09:30+02:00 : aucun recul");
});

check("ledger TF-1422 (b) : entrée ANTÉRIEURE écrite avec décalage après une heure UTC → FAIL qui nomme le recul", () => {
  const lf = join(out, "ts-instant-b.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-09-25T07:45:00.000Z", type: "run_open" },
    { seq: 2, ts: "2026-09-25T09:30:00+02:00", type: "retour" },
  ]);
  const { sortie } = verifyRouge(lf);
  if (!sortie.includes("seq 2 : horodatage décroissant (2026-09-25T09:30:00+02:00 après 2026-09-25T07:45:00.000Z)"))
    throw new Error("le recul masqué par le fuseau doit être nommé avec ses deux horodatages : " + sortie);
});

check("ledger TF-1422 : `ts` illisible ou absent → FAIL qui nomme les deux, jamais un PASS muet", () => {
  const lf = join(out, "ts-illisible-absent.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-09-25T07:45:00.000Z", type: "run_open", substrat: "self-test-ts" },
    { seq: 2, ts: "25/09/2026 09:50", type: "note", detail: "heure écrite à la française" },
    { seq: 3, type: "note", detail: "ts absent" },
  ]);
  const { sortie } = verifyRouge(lf);
  for (const attendu of ['seq 2 : horodatage illisible ("25/09/2026 09:50")', "seq 3 : horodatage absent", "2 écart(s)"])
    if (!sortie.includes(attendu)) throw new Error(`« ${attendu} » absent de la sortie : ${sortie}`);
});

check("ledger TF-1422 : un `ts` illisible cité tel quel par `ts_consigne` se rectifie → PASS avec [RECTIFIÉ]", () => {
  const lf = join(out, "ts-illisible-rectifie.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-09-25T07:45:00.000Z", type: "run_open", substrat: "self-test-ts" },
    { seq: 2, ts: "25/09/2026 09:50", type: "note", detail: "heure écrite à la française" },
    { seq: 3, ts: "2026-09-25T08:10:00.000Z", type: "rectification_horodatage", entrees: [
      { seq: 2, ts_consigne: "25/09/2026 09:50", ts_reel_estime: "2026-09-25T07:50:00.000Z", cause: "heure écrite à la main" }] },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]") || !v.includes('[RECTIFIÉ] seq 2 : horodatage illisible ("25/09/2026 09:50")'))
    throw new Error("la rectification qui cite l illisible doit le couvrir, et l imprimer : " + v);
});

check("ledger TF-1422 : la garde d'`append` compare des instants dans les deux sens, et refuse un `ts` illisible", () => {
  const lf = join(out, "ts-append-instants.jsonl");
  ecrireBrut(lf, [{ seq: 1, ts: "2026-09-25T09:30:00+02:00", type: "run_open", substrat: "self-test-ts" }]);
  // Vert : 07:45Z est postérieur à 09:30+02:00 (07:30Z), alors que la chaîne est « plus petite ».
  const ok = run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", ts: "2026-09-25T07:45:00.000Z", detail: "postérieur, écrit en UTC" })]);
  if (!ok.includes("[OK] entrée 2")) throw new Error("un ts postérieur écrit en UTC doit être accepté : " + ok);
  const avant = readFileSync(lf, "utf8");
  // Rouge : 09:40+02:00 (07:40Z) précède le maximum 07:45Z, alors que la chaîne est « plus grande ».
  for (const [ts, motif] of [["2026-09-25T09:40:00+02:00", "ANTÉRIEUR"], ["hier soir", "ILLISIBLE"]]) {
    let err = null;
    try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "etape_open", ts, detail: "refus attendu" })], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { err = String(e.stderr || ""); }
    if (err === null) throw new Error(`append aurait dû refuser le ts ${ts}`);
    if (!err.includes("[LEDGER FAIL]") || !err.includes(motif)) throw new Error(`refus attendu nommant ${motif}, reçu : ${err.slice(0, 200)}`);
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("le fichier a été modifié malgré un refus — un refus doit être sans écriture");
  // Le remède que le refus propose se joue (TF-1013) : sans `ts`, l'outil pose l'horodatage machine.
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "ts laissé à l outil" })]);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre après le remède");
});

// ============================================================================================
// TF-1366 (a) — ARGUMENT EN SURNOMBRE REFUSÉ. Fait mesuré chez un produit (21/09) : un script de
// journal réécrit ignorait tout argument sans « -- ». `append <ledger> '<json>' --etape x` est
// l'exemple exact du fait mesuré.
// ============================================================================================
check("ledger TF-1366 (a) : `append` avec un argument en surnombre → refus qui NOMME l'argument et redonne l'usage", () => {
  const lf = join(out, "ledger-surnombre.jsonl");
  let sortie = null;
  try {
    execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "run_open", substrat: "x" }), "--etape", "x"],
      { encoding: "utf8", stdio: "pipe" });
  } catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("append aurait dû refuser l'argument en surnombre --etape x");
  if (!sortie.includes("[LEDGER FAIL]")) throw new Error("refus attendu avec [LEDGER FAIL] : " + sortie);
  if (!sortie.includes("`--etape`") || !sortie.includes("`x`")) throw new Error("le refus ne NOMME pas l'argument en trop : " + sortie);
  if (!sortie.toLowerCase().includes("usage")) throw new Error("le refus ne redonne pas l'usage : " + sortie);
  if (existsSync(lf)) throw new Error("le fichier a été créé malgré le refus — un refus doit être sans écriture");
});

check("ledger TF-1366 (a) : `append` en forme reconnue (payload JSON seul) → accepté, non-régression", () => {
  const lf = join(out, "ledger-surnombre-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "forme reconnue" })]);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("un append en forme reconnue doit rester accepté");
});

check("ledger TF-1366 (a) : `verify` avec un argument en surnombre → refus qui NOMME l'argument", () => {
  const lf = join(out, "ledger-surnombre-verify.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "x" })]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lf, "--etape", "x"], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("verify aurait dû refuser l'argument en surnombre --etape x");
  if (!sortie.includes("`--etape`")) throw new Error("le refus ne NOMME pas l'argument en trop : " + sortie);
});

// ============================================================================================
// TF-1366 (b) — ENTRÉE SANS TYPE, OU SANS CONTENU AU-DELÀ DE SON TYPE (ET UN `ts` ÉVENTUEL) :
// REFUSÉE À L'ÉCRITURE. Une entrée sans contenu reste pour toujours dans un journal en ajout
// seul, et se lit ensuite comme une preuve — c'est le mécanisme exact du fait mesuré du 21/09.
// ============================================================================================
check("ledger TF-1366 (b) : `append` refuse une entrée sans `type`", () => {
  const lf = join(out, "ledger-sans-type.jsonl");
  let sortie = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ substrat: "sans type" })], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("append aurait dû refuser une entrée sans `type`");
  if (!sortie.includes("`type`")) throw new Error("le refus ne nomme pas le champ type : " + sortie);
  if (existsSync(lf)) throw new Error("le fichier a été créé malgré le refus");
});

check("ledger TF-1366 (b) : `append` refuse une entrée réduite à son `type` (et un `ts` éventuel)", () => {
  const lf = join(out, "ledger-reduite-type.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "amorce" })]);
  let sortie = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "etape_open" })], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("append aurait dû refuser une entrée réduite à son seul type");
  if (!sortie.includes("aucun contenu")) throw new Error("le refus ne dit pas pourquoi (aucun contenu) : " + sortie);
  // Le même refus vaut avec un `ts` fourni explicite — « et un ts éventuel » (b).
  let sortie2 = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "etape_open", ts: "2026-01-01T00:00:00Z" })], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie2 = String(e.stderr || ""); }
  if (sortie2 === null) throw new Error("append aurait dû refuser une entrée réduite à son type + ts");
  const lignes = readFileSync(lf, "utf8").split("\n").filter(Boolean);
  if (lignes.length !== 1) throw new Error(`1 entrée attendue (l amorce), ${lignes.length} — un refus a laissé passer une écriture`);
});

check("ledger TF-1366 (b) : une entrée avec du contenu au-delà de `type`/`ts` reste acceptée (la règle ne déborde pas)", () => {
  const lf = join(out, "ledger-avec-contenu.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "x" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "un contenu" })]);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("une entrée avec contenu doit rester acceptée");
});

// TF-1366 (d) — l'écho `[OK]` NOMME le type et les champs écrits.
check("ledger TF-1366 (d) : l'écho `[OK]` NOMME le type et les champs écrits", () => {
  const lf = join(out, "ledger-echo.jsonl");
  const okOut = run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0", substrat: "echo" })]);
  if (!okOut.includes("type run_open")) throw new Error("l'écho ne nomme pas le type : " + okOut);
  if (!okOut.includes("schema_ledger") || !okOut.includes("substrat")) throw new Error("l'écho ne nomme pas les champs écrits : " + okOut);
});

// ============================================================================================
// TF-1366 (e) — `verify` SIGNALE LES ENTRÉES SANS CONTENU écrites par un AUTRE outil (ou avant ce
// correctif, `append` les refusant désormais lui-même) : non bloquant sous un schéma absent ou
// `1.0`, FAIL sous `1.1` (D-18) — on ne met JAMAIS en échec un journal existant.
// ============================================================================================
check("ledger TF-1366 (e) : entrée sans contenu, schéma ABSENT → [SANS CONTENU] non bloquant, PASS", () => {
  const lf = join(out, "ledger-sanscontenu-absent.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "sans schema" },
    { seq: 2, ts: "2026-01-01T10:00:01Z", type: "note" },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("une entrée sans contenu ne doit PAS bloquer sans schéma déclaré : " + v);
  if (!v.includes("[SANS CONTENU]")) throw new Error("l'entrée sans contenu doit être SIGNALÉE, pas tue : " + v);
  if (!v.includes("1 entrée")) throw new Error("le compte doit être dit : " + v);
});

check("ledger TF-1366 (e) : entrée sans contenu, schéma 1.0 → [SANS CONTENU] non bloquant, PASS (D-18, sans rien de neuf)", () => {
  const lf = join(out, "ledger-sanscontenu-1-0.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", schema_ledger: "1.0", substrat: "1.0" },
    { seq: 2, ts: "2026-01-01T10:00:01Z", type: "note" },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un journal 1.0 existant ne doit PAS passer au rouge pour une entrée sans contenu (D-18) : " + v);
  if (!v.includes("[SANS CONTENU]")) throw new Error("l'entrée sans contenu doit être SIGNALÉE, pas tue : " + v);
});

check("ledger TF-1366 (e) : entrée sans contenu, schéma 1.1 → FAIL bloquant", () => {
  const lf = join(out, "ledger-sanscontenu-1-1.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents"], substrat: "1.1" },
    { seq: 2, ts: "2026-01-01T10:00:01Z", type: "note" },
  ]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stdout || "") + String(e.stderr || ""); }
  if (sortie === null) throw new Error("une entrée sans contenu doit FAIL sous le schéma 1.1");
  if (!sortie.includes("sans contenu")) throw new Error("le FAIL doit dire « sans contenu » : " + sortie);
});

// ============================================================================================
// TF-1367, 21/09/2026 — DEUX ÉCRIVAINS, UN MÊME SEQ. `append` verrouille déjà l'écriture ; deux
// appends CONCURRENTS DE CE SCRIPT reçoivent deux seq distincts (prouvé plus haut, test de
// verrou). Le défaut visé ici est un ledger écrit par un AUTRE outil sans ce verrou commun.
// ============================================================================================
// TF-1367, 27/09/2026 — LE NUMÉRO N'APPARTIENT QU'À L'OUTIL. Un `seq` fourni par le payload
// écrasait celui qu'`append` calcule sous verrou (spread après `seq`) : deux entrées pouvaient
// porter le même numéro sans aucune concurrence. Rouge : refusé, rien d'écrit, verify reste
// intègre. Vert : la même entrée sans `seq` reçoit le numéro suivant.
check("ledger TF-1367 : `append` refuse un `seq` fourni par le payload, et la même entrée sans lui reçoit le numéro suivant", () => {
  const lf = join(out, "ledger-seq-fourni.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "numero fourni" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "deuxieme" })]);
  let sortie = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "etape_open", detail: "recopie", seq: 2 })], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("append aurait dû refuser un `seq` fourni par le payload");
  if (!sortie.includes("`seq`")) throw new Error("le refus ne nomme pas le champ seq : " + sortie);
  const avant = readFileSync(lf, "utf8").split("\n").filter(Boolean);
  if (avant.length !== 2) throw new Error(`2 entrées attendues après le refus, ${avant.length} — un refus a laissé passer une écriture`);
  run(ledger, ["append", lf, JSON.stringify({ type: "etape_open", detail: "recopie" })]);
  const apres = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).seq);
  if (apres.join(",") !== "1,2,3") throw new Error(`numéros attendus 1,2,3 — obtenus ${apres.join(",")}`);
  run(ledger, ["verify", lf]);
});

check("ledger TF-1367 : seq porté par deux entrées → NOMMÉ en tête des écarts, distinct d'une rupture ordinaire", () => {
  const lf = join(out, "ledger-doublon-seq.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "deux ecrivains" },
    { seq: 2, ts: "2026-01-01T10:00:01Z", type: "note", detail: "session a" },
    { seq: 2, ts: "2026-01-01T10:00:02Z", type: "note", detail: "session b — meme seq" },
    { seq: 3, ts: "2026-01-01T10:00:03Z", type: "note", detail: "suite" },
  ]);
  let sortie = null;
  try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortie = String(e.stdout || "") + String(e.stderr || ""); }
  if (sortie === null) throw new Error("un seq porté par deux entrées doit FAIL");
  if (!sortie.includes("seq 2 porté par 2 entrées")) throw new Error("le défaut n'est pas NOMMÉ avec seq et compte : " + sortie);
  if (!sortie.includes("lignes 2, 3")) throw new Error("les numéros de ligne ne sont pas cités : " + sortie);
  if (!sortie.includes("deux écrivains sans verrou commun")) throw new Error("le sens du défaut n'est pas dit : " + sortie);
  // EN TÊTE : le message du doublon précède toute autre rupture dans le rapport d'intégrité.
  const idxDoublon = sortie.indexOf("porté par 2 entrées");
  const idxRompu = sortie.indexOf("append-only rompu");
  if (idxRompu >= 0 && idxDoublon > idxRompu) throw new Error("le doublon doit être nommé EN TÊTE, avant les ruptures génériques : " + sortie);
});

// ============================================================================================
// TF-1425, 28/09/2026 — LA RECTIFICATION COUVRE AUSSI UNE COLLISION DE SEQ, comme R-42 du pilot
// la consomme depuis TF-0794. Le ledger jetable du lot « Produit-77 - RETOURS - 20260925b »
// (deux branches parallèles fusionnées) rendait PASS chez R-42 et exit 1 ici. Le vert se joue
// tel quel ; les rouges disent ce que la rectification ne couvre pas : rien sans elle, pas un seq
// qu'elle ne nomme pas, pas une entrée dont elle ne cite pas le ts, pas une entrée écrite après.
// ============================================================================================
const COLLISION = [
  { seq: 1, ts: "2026-09-25T09:00:00+02:00", type: "run_open" },
  { seq: 2, ts: "2026-09-25T09:10:00+02:00", type: "retour" },
  { seq: 3, ts: "2026-09-25T09:20:00+02:00", type: "retour" },
  { seq: 2, ts: "2026-09-25T09:30:00+02:00", type: "retour" },
  { seq: 3, ts: "2026-09-25T09:40:00+02:00", type: "retour" },
];
const DECL_COLLISION_2 = { seq: 2, ts_consigne: "2026-09-25T09:30:00+02:00", ts_reel_estime: "2026-09-25T09:30:00+02:00", cause: "deux branches, meme queue (1), fusionnees l'une apres l'autre" };
const DECL_COLLISION_3 = { seq: 3, ts_consigne: "2026-09-25T09:40:00+02:00", ts_reel_estime: "2026-09-25T09:40:00+02:00", cause: "meme collision" };
const rectifCollision = (declarations) => ({
  seq: 4, ts: "2026-09-25T09:50:00+02:00", type: "rectification_horodatage",
  resume: "collision de seq par deux branches paralleles", entrees: declarations,
});

check("ledger TF-1425 : le ledger du lot, collision des seq 2 et 3 rectifiée avec les quatre champs → PASS, chaque collision imprimée [RECTIFIÉ]", () => {
  const lf = join(out, "collision-rectifiee.jsonl");
  ecrireBrut(lf, [...COLLISION, rectifCollision([DECL_COLLISION_2, DECL_COLLISION_3])]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("la collision déclarée doit passer, comme chez R-42 : " + v);
  for (const attendu of [
    "[RECTIFIÉ] ligne 4 : seq 2 attendu 4 (seq en collision)",
    "[RECTIFIÉ] ligne 5 : seq 3 attendu 4 (seq en collision)",
    "[RECTIFIÉ] seq 2 porté par 2 entrées, lignes 2, 4",
    "[RECTIFIÉ] seq 3 porté par 2 entrées, lignes 3, 5",
    "2 collision(s) de seq DÉCLARÉE(S) et rectifiée(s) (seq 2, 3)",
  ]) if (!v.includes(attendu)) throw new Error(`« ${attendu} » absent : rectifié n est pas effacé — ${v}`);
  if (v.includes("[SANS OBJET]")) throw new Error("les deux déclarations couvrent une collision : aucune n est sans objet");
});

check("ledger TF-1425 : la même collision SANS rectification → FAIL, doublons en tête et les DEUX entrées nommées", () => {
  const lf = join(out, "collision-nue.jsonl");
  ecrireBrut(lf, COLLISION);
  const { sortie } = verifyRouge(lf);
  // La seconde entrée en collision (ligne 5) se juge contre le PLUS HAUT seq vu : comparée à la
  // précédente, elle passait (3 après 2) et la collision n'était vue qu'à moitié.
  for (const attendu of ["seq 2 porté par 2 entrées", "seq 3 porté par 2 entrées",
    "ligne 4 : seq 2 attendu 4 (append-only rompu)", "ligne 5 : seq 3 attendu 4 (append-only rompu)", "4 écart(s)"])
    if (!sortie.includes(attendu)) throw new Error(`« ${attendu} » absent : ${sortie}`);
  if (sortie.includes("[RECTIFIÉ]")) throw new Error("rien n est déclaré : rien ne doit s imprimer rectifié");
});

check("ledger TF-1425 : ce que la rectification ne couvre pas — un seq non nommé, un ts non cité, une entrée écrite après elle", () => {
  // (1) Partielle : seule la collision du seq 2 est nommée.
  let lf = join(out, "collision-partielle.jsonl");
  ecrireBrut(lf, [...COLLISION, rectifCollision([DECL_COLLISION_2])]);
  let { sortie } = verifyRouge(lf);
  if (!sortie.includes("[RECTIFIÉ] ligne 4 : seq 2")) throw new Error("la collision nommée reste rectifiée : " + sortie);
  if (!sortie.includes("ligne 5 : seq 3 attendu 4 (append-only rompu)") || !sortie.includes("seq 3 porté par 2 entrées"))
    throw new Error("la collision NON nommée doit rester un FAIL, doublon compris : " + sortie);
  // (2) La déclaration cite le ts de la PREMIÈRE entrée au seq 2, pas celui de l'entrée en collision.
  lf = join(out, "collision-ts-premiere.jsonl");
  ecrireBrut(lf, [...COLLISION, rectifCollision([{ ...DECL_COLLISION_2, ts_consigne: "2026-09-25T09:10:00+02:00" }, DECL_COLLISION_3])]);
  ({ sortie } = verifyRouge(lf));
  if (!sortie.includes("ligne 4 : seq 2 attendu 4 (append-only rompu)") || !sortie.includes("ne correspond pas à"))
    throw new Error("un ts_consigne qui ne cite pas l entrée en collision ne couvre rien, et le dit : " + sortie);
  // (3) La rectification est écrite AVANT la collision qu'elle nomme : on ne se dédouane pas d'avance.
  lf = join(out, "collision-couverte-d-avance.jsonl");
  ecrireBrut(lf, [...COLLISION.slice(0, 3), rectifCollision([DECL_COLLISION_2]), { seq: 2, ts: "2026-09-25T09:30:00+02:00", type: "retour" }]);
  ({ sortie } = verifyRouge(lf));
  if (!sortie.includes("ligne 5 : seq 2 attendu 5 (append-only rompu)")) throw new Error("la collision écrite après la rectification doit rester un FAIL : " + sortie);
  if (sortie.includes("[RECTIFIÉ]")) throw new Error("une rectification écrite avant la collision ne couvre rien : " + sortie);
});

check("ledger TF-1425 : une branche plus ancienne fusionnée après (collision ET recul) → une déclaration couvre les deux, la suite reprend au plus haut seq vu", () => {
  const lf = join(out, "collision-et-recul.jsonl");
  ecrireBrut(lf, [
    { seq: 1, ts: "2026-09-25T09:00:00Z", type: "run_open", substrat: "deux branches" },
    { seq: 2, ts: "2026-09-25T09:10:00Z", type: "note", detail: "branche A" },
    { seq: 3, ts: "2026-09-25T09:20:00Z", type: "note", detail: "branche A" },
    { seq: 4, ts: "2026-09-25T09:30:00Z", type: "note", detail: "branche A" },
    { seq: 2, ts: "2026-09-25T09:15:00Z", type: "note", detail: "branche B, fusionnée après A" },
    { seq: 5, ts: "2026-09-25T09:40:00Z", type: "rectification_horodatage", entrees: [
      { seq: 2, ts_consigne: "2026-09-25T09:15:00Z", ts_reel_estime: "2026-09-25T09:15:00Z", cause: "branche B fusionnée après la branche A" }] },
    { seq: 6, ts: "2026-09-25T09:50:00Z", type: "note", detail: "la suite reprend au plus haut seq vu" },
  ]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("collision et recul d une même entrée, déclarés, doivent passer : " + v);
  for (const attendu of [
    "[RECTIFIÉ] ligne 5 : seq 2 attendu 5 (seq en collision)",
    "[RECTIFIÉ] seq 2 : horodatage décroissant (2026-09-25T09:15:00Z après 2026-09-25T09:30:00Z)",
    "1 écart(s) d'horodatage DÉCLARÉ(S) et rectifié(s) (seq 2)",
    "1 collision(s) de seq DÉCLARÉE(S) et rectifiée(s) (seq 2)",
  ]) if (!v.includes(attendu)) throw new Error(`« ${attendu} » absent — ${v}`);
});

// ============================================================================================
// D-18 (a), décision humaine du 26/09/2026 — SCHÉMA 1.1 : `forges_mobilisees` DEVIENT UN CHAMP
// DÛ DE `run_open`. Un journal qui déclare `1.0` reste jugé selon SES règles, sans rien de neuf.
// ============================================================================================
check("ledger D-18 (a) : `run_open` en 1.1 SANS `forges_mobilisees` → refusé à l'écriture (c), et FAIL à verify sur un ledger tiers", () => {
  const lf = join(out, "ledger-1-1-sans-forges.jsonl");
  let sortie = null;
  try {
    execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.1", substrat: "x" })],
      { encoding: "utf8", stdio: "pipe" });
  } catch (e) { sortie = String(e.stderr || ""); }
  if (sortie === null) throw new Error("append aurait dû refuser un run_open 1.1 sans forges_mobilisees");
  if (!sortie.includes("forges_mobilisees")) throw new Error("le refus ne nomme pas le champ dû : " + sortie);

  // Un ledger tiers (écrit hors de cet `append` durci, ex. avant le correctif) : `verify` doit
  // continuer à voir le manque, après coup.
  const lfTiers = join(out, "ledger-1-1-sans-forges-tiers.jsonl");
  ecrireBrut(lfTiers, [{ seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", schema_ledger: "1.1", substrat: "x" }]);
  let sortieV = null;
  try { execFileSync("node", [ledger, "verify", lfTiers], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { sortieV = String(e.stdout || "") + String(e.stderr || ""); }
  if (sortieV === null) throw new Error("verify aurait dû FAIL sur un run_open 1.1 sans forges_mobilisees");
  if (!sortieV.includes("forges_mobilisees")) throw new Error("verify ne nomme pas le champ dû : " + sortieV);
});

check("ledger D-18 (a) : `run_open` en 1.1 avec `forges_mobilisees` (noms complets, courts, annotés) → accepté, PASS", () => {
  const lf = join(out, "ledger-1-1-avec-forges.jsonl");
  run(ledger, ["append", lf, JSON.stringify({
    type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents", "design (aval)"], substrat: "x",
  })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un run_open 1.1 avec forges_mobilisees valide doit passer : " + v);
});

check("ledger D-18 (a) : `forges_mobilisees` tableau VIDE, ou avec un élément vide → refusé à l'écriture", () => {
  const lfVide = join(out, "ledger-1-1-forges-vide.jsonl");
  let s1 = null;
  try {
    execFileSync("node", [ledger, "append", lfVide, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: [], substrat: "x" })],
      { encoding: "utf8", stdio: "pipe" });
  } catch (e) { s1 = String(e.stderr || ""); }
  if (s1 === null) throw new Error("un tableau vide de forges_mobilisees doit être refusé");

  const lfElemVide = join(out, "ledger-1-1-forges-elem-vide.jsonl");
  let s2 = null;
  try {
    execFileSync("node", [ledger, "append", lfElemVide, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents", "  "], substrat: "x" })],
      { encoding: "utf8", stdio: "pipe" });
  } catch (e) { s2 = String(e.stderr || ""); }
  if (s2 === null) throw new Error("un élément vide dans forges_mobilisees doit être refusé");
  if (!s2.includes("element")) throw new Error("le refus ne dit pas ce qui est vide : " + s2);
});

check("ledger D-18 (a) : un journal qui déclare 1.0 reste jugé selon 1.0 — `run_open` SANS `forges_mobilisees` reste accepté", () => {
  const lf = join(out, "ledger-1-0-sans-forges.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.0", substrat: "x" })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un run_open 1.0 sans forges_mobilisees ne doit PAS être mis en échec (D-18, sans rien de neuf) : " + v);
});

// ============================================================================================
// TF-1722 (15/10/2026) — une `rectification_forges_mobilisees` (TF-1715 du pilot) sans liste non
// vide ou sans `cause` est REFUSÉE à l'écriture, quel que soit le schéma : le juge de
// l'enclenchement l'ignorerait. Sur le code d'avant, les quatre rouges s'écrivaient (type libre).
// ============================================================================================
const RECTIF_COMPLETE = { type: "rectification_forges_mobilisees", forges_mobilisees: ["agents", "design"], cause: "le run_open déclarait ops à tort : aucune MEP dans ce run" };
const RECTIF_ROUGES = [
  ["sans liste", { type: "rectification_forges_mobilisees", cause: "x" }, "`forges_mobilisees` absent"],
  ["liste vide", { type: "rectification_forges_mobilisees", forges_mobilisees: [], cause: "x" }, "`forges_mobilisees` vide"],
  ["sans cause", { type: "rectification_forges_mobilisees", forges_mobilisees: ["agents"] }, "`cause` absent"],
  ["cause blanche", { type: "rectification_forges_mobilisees", forges_mobilisees: ["agents"], cause: "  " }, "`cause` vide"],
];
for (const [schema, ouverture] of [["1.1", { type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents", "ops"], substrat: "x" }],
  ["absent", { type: "run_open", substrat: "ledger antérieur au schéma" }]]) {
  check(`ledger TF-1722 : schéma ${schema} — une rectification_forges_mobilisees incomplète (${RECTIF_ROUGES.map((r) => r[0]).join(", ")}) est refusée, nommée, rien n'est écrit`, () => {
    const lf = join(out, `ledger-rectif-forges-${schema}.jsonl`);
    run(ledger, ["append", lf, JSON.stringify(ouverture)]);
    const avant = readFileSync(lf, "utf8");
    for (const [nom, payload, motif] of RECTIF_ROUGES) {
      let err = null;
      try { execFileSync("node", [ledger, "append", lf, JSON.stringify(payload)], { encoding: "utf8", stdio: "pipe" }); }
      catch (e) { err = String(e.stderr || ""); }
      if (err === null) throw new Error(`rectification « ${nom} » acceptée — elle aurait dû être refusée`);
      if (!err.includes(motif) || !err.includes("TF-1722")) throw new Error(`refus de « ${nom} » sans le motif « ${motif} » : ${err.slice(0, 200)}`);
      if (readFileSync(lf, "utf8") !== avant) throw new Error(`le refus de « ${nom} » a quand même écrit dans le ledger`);
    }
    // Sens vert : la rectification complète s'écrit, et le journal reste intègre.
    run(ledger, ["append", lf, JSON.stringify(RECTIF_COMPLETE)]);
    const v = run(ledger, ["verify", lf]);
    if (!v.includes("[PASS]")) throw new Error("une rectification complète doit laisser le ledger intègre : " + v);
  });
}
// Accord avec le juge du pilot (lecture seule) : ce que `append` refuse, `rectificationsForges` le
// rend invalide ; ce qu'il accepte, le juge le retient. Pilot absent : non joué, et dit.
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-enclenchement.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-1722 : accord avec oracle-enclenchement — juge du pilot introuvable (${juge})`);
  else await checkAsync("ledger TF-1722 : accord avec le juge du pilot — les rectifications refusées à l'écriture sont celles qu'oracle-enclenchement ignore", async () => {
    const { rectificationsForges } = await import(new URL(`file:///${juge.split("\\").join("/")}`).href);
    const lus = rectificationsForges([...RECTIF_ROUGES.map((r) => r[1]), RECTIF_COMPLETE].map((e, i) => ({ seq: i + 2, ...e })));
    const valides = lus.map((r) => r.valide).join(",");
    if (valides !== "false,false,false,false,true") throw new Error(`le juge rend ${valides} pour [4 rouges, 1 verte], attendu false,false,false,false,true`);
  });
}

check("ledger D-18 (a) : `schema_ledger` déclaré mais INCONNU de ce vérificateur → [NON VÉRIFIÉ], jamais mis en échec", () => {
  const lf = join(out, "ledger-schema-inconnu.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "9.9", substrat: "version future" })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("une version inconnue ne doit PAS être mise en échec : " + v);
  if (!v.includes("[NON VÉRIFIÉ]")) throw new Error("la version inconnue doit être DITE : " + v);
  if (!v.includes("9.9")) throw new Error("la version déclarée doit être citée : " + v);
});

check("oracle-defs : graphe def→def cohérent (fixture verte) → PASS", () => {
  const j = JSON.parse(run(oracledefs, [join(fixtures, "oracle-defs", "green")]));
  if (j.verdict !== "PASS") throw new Error(`verdict ${j.verdict} attendu PASS`);
});

check("oracle-defs : lien de:/vers: brisé (fixture rouge) → FAIL localisant", () => {
  try { execFileSync("node", [oracledefs, join(fixtures, "oracle-defs", "red")], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const j = JSON.parse(String(e.stdout || ""));
    if (j.verdict !== "FAIL") throw new Error(`verdict ${j.verdict} attendu FAIL`);
    if (!j.findings.some((f) => f.where && f.where.includes("cons-b"))) throw new Error("finding localisant (cons-b) attendu");
    return;
  }
  throw new Error("aurait dû sortir FAIL (exit 1)");
});

// --- TF-0106 (1) : otlp-project.mjs — projection OTLP GenAI du ledger --------------------
check("otlp-project : ledger valide → spans OTLP conformes (traceId/spanId hex, gen_ai.* présents, hiérarchie parent/enfant)", () => {
  const outFile = join(out, "spans-verte.json");
  const stdout = run(otlpProject, [join(fixtures, "otlp", "run-verte.jsonl"), "--out", outFile]);
  if (!stdout.includes("[OK]")) throw new Error("sortie [OK] attendue");
  const doc = JSON.parse(readFileSync(outFile, "utf8"));
  const spans = doc.resourceSpans[0].scopeSpans[0].spans;
  if (spans.length !== 4) throw new Error(`4 spans attendus (1 racine + 3 entrées), ${spans.length} trouvés`);
  if (!/^[0-9a-f]{32}$/.test(spans[0].traceId)) throw new Error("traceId non conforme (32 car. hex attendus)");
  if (!/^[0-9a-f]{16}$/.test(spans[0].spanId)) throw new Error("spanId non conforme (16 car. hex attendus)");
  const agentSpan = spans.find((s) => s.name === "invoke_agent agent-a");
  if (!agentSpan) throw new Error("span d'agent « invoke_agent agent-a » attendu");
  const attrKeys = agentSpan.attributes.map((a) => a.key);
  for (const k of ["gen_ai.system", "gen_ai.operation.name", "gen_ai.agent.name"])
    if (!attrKeys.includes(k)) throw new Error(`attribut GenAI « ${k} » absent du span d'agent`);
  if (agentSpan.parentSpanId !== spans[0].spanId) throw new Error("le span d'agent doit être enfant du span racine du run");
  if (agentSpan.status.code !== 1) throw new Error(`status OK (1) attendu pour verdict "ok", trouvé ${agentSpan.status.code}`);
});

check("otlp-project : ledger non intègre (pas de run_open en tête) → refus [REFUS], aucun fichier de spans écrit", () => {
  const outFile = join(out, "spans-rouge.json");
  mustRefuse(otlpProject, [join(fixtures, "otlp", "run-rouge.jsonl"), "--out", outFile]);
  let ecrit = false;
  try { readFileSync(outFile); ecrit = true; } catch {}
  if (ecrit) throw new Error("fichier de spans écrit malgré un ledger refusé par ledger.mjs verify");
});

// Bonus (pas une preuve exigée par le contrat, cf. fixtures verte/rouge ci-dessus) : le
// ledger.jsonl racine est un vrai ledger de run passé, mais lui aussi exclu du dépôt public
// par `.gitignore` (motif `ledger*.jsonl`) — absent par construction sur un clone frais.
// SKIP motivé plutôt qu'un échec sur un fichier structurellement absent de ce checkout.
{
  const repoLedger = join(here, "..", "..", "..", "..", "ledger.jsonl");
  if (existsSync(repoLedger)) {
    check("otlp-project : ledger réel du dépôt (ledger.jsonl racine, run P3-jouet) → projection sans erreur (bonus, non exigé par le contrat)", () => {
      const outFile = join(out, "spans-reel.json");
      run(otlpProject, [repoLedger, "--out", outFile]);
      const doc = JSON.parse(readFileSync(outFile, "utf8"));
      const spans = doc.resourceSpans[0].scopeSpans[0].spans;
      if (spans.length < 5) throw new Error(`peu de spans projetés depuis un ledger réel non trivial : ${spans.length}`);
    });
  } else {
    console.log("  [SKIP] otlp-project sur ledger réel (bonus) : ledger.jsonl racine absent de ce checkout (exclu du dépôt public par .gitignore)");
  }
}

// --- TF-0106 (3) : oracle-agent-evals.mjs — régression des sorties d'agents sur fixtures --
check("oracle-agent-evals : cas vert (critères mécaniques EXISTS/CONTAINS/REGEX satisfaits) → PASS", () => {
  const j = JSON.parse(run(oracleAgentEvals, [join(fixtures, "agent-evals", "verte")]));
  if (j.verdict !== "PASS") throw new Error(`verdict ${j.verdict} attendu PASS — findings: ${JSON.stringify(j.findings)}`);
});

check("oracle-agent-evals : cas rouge (critère CONTAINS manquant) → FAIL localisant la bonne raison", () => {
  try { execFileSync("node", [oracleAgentEvals, join(fixtures, "agent-evals", "rouge-contains")], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const j = JSON.parse(String(e.stdout || ""));
    if (j.verdict !== "FAIL") throw new Error(`verdict ${j.verdict} attendu FAIL`);
    if (!j.findings.some((f) => f.msg.includes("CONTAINS") && f.msg.includes("## Structure")))
      throw new Error(`finding localisant le critère CONTAINS manquant attendu, trouvé : ${JSON.stringify(j.findings)}`);
    return;
  }
  throw new Error("aurait dû sortir FAIL (exit 1)");
});

check("oracle-agent-evals : artefact absent → FAIL sur EXISTS (jamais un faux PASS sur une sortie d'agent manquante)", () => {
  try { execFileSync("node", [oracleAgentEvals, join(fixtures, "agent-evals", "rouge-absent")], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const j = JSON.parse(String(e.stdout || ""));
    if (j.verdict !== "FAIL") throw new Error(`verdict ${j.verdict} attendu FAIL`);
    if (!j.findings.some((f) => f.msg.includes("EXISTS"))) throw new Error("finding localisant le critère EXISTS attendu");
    return;
  }
  throw new Error("aurait dû sortir FAIL (exit 1)");
});

check("oracle-agent-evals : cas.json absent ou invalide → SKIP motivé, jamais un PASS de complaisance", () => {
  try { execFileSync("node", [oracleAgentEvals, join(out, "dossier-inexistant")], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const j = JSON.parse(String(e.stdout || ""));
    if (j.verdict !== "SKIP") throw new Error(`verdict ${j.verdict} attendu SKIP`);
    return;
  }
  throw new Error("aurait dû sortir SKIP (exit 2)");
});

// ---- D-1 (a) du pilot, 25/09/2026 : un agent désigne son modèle par FAMILLE, et le ledger note la
// version SERVIE. Le fait : les 8 agents compilés de la forge ne déclaraient aucun modèle et
// héritaient de la session (Opus 5.5, effort max), et le ledger ne notait que la famille.
function ecrireDef(nom, supplement) {
  const base = readFileSync(join(fixtures, "verte-review.yaml"), "utf8").replace(/^id: .*$/m, `id: ${nom}`);
  const chemin = join(out, `${nom}.yaml`);
  writeFileSync(chemin, base.replace(/\s*$/, "\n") + (supplement ? `${supplement}\n` : ""));
  return chemin;
}
function compilerUn(nom, supplement) {
  const outM = mkdtempSync(join(tmpdir(), "fa-modele-"));
  try { run(compile, [ecrireDef(nom, supplement), "--out", outM]); return readFileSync(join(outM, `${nom}.md`), "utf8"); }
  finally { rmSync(outM, { recursive: true, force: true }); }
}
check("D-1 : `modele: haiku` compile en `model: haiku` dans le frontmatter", () => {
  if (!/^model: haiku$/m.test(compilerUn("modele-haiku", "modele: haiku"))) throw new Error("`model: haiku` absent du frontmatter");
});
check("D-1 : sans `modele`, l'agent compile sur `model: sonnet`, le défaut du routage, et le DIT — il n'hérite plus en silence de la session", () => {
  const md = compilerUn("modele-absent", "");
  if (!/^model: sonnet$/m.test(md)) throw new Error("`model: sonnet` absent du frontmatter");
  if (!md.includes("défaut du routage")) throw new Error("le défaut n'est pas dit dans le corps de l'agent");
});
check("D-1 : `modele: inherit` reste possible, par choix déclaré", () => {
  const md = compilerUn("modele-inherit", "modele: inherit");
  if (!/^model: inherit$/m.test(md) || !md.includes("celui de la session")) throw new Error("`inherit` mal compilé");
});
check("D-1 rouge : un identifiant (`claude-opus-5-5`) épinglerait une version → refus qui exige le NOM DE FAMILLE", () =>
  mustRefuse(compile, [ecrireDef("modele-identifiant", "modele: claude-opus-5-5"), "--out", out], "NOM DE FAMILLE"));

// ---- TF-1561 (D-5 (a) du 01/10/2026, sur le rejeu D-6 (a)) : l'effort se DÉCLARE par agent au lieu
// d'hériter de celui de la session (456 réponses Sonnet 5 à `max` par héritage, mesuré le 01/10).
check("TF-1561 : `effort: medium` compile en `effort: medium` dans le frontmatter", () => {
  if (!/^effort: medium$/m.test(compilerUn("effort-medium", "effort: medium"))) throw new Error("`effort: medium` absent du frontmatter");
});
check("TF-1561 : sans `effort`, un agent sonnet compile sur `effort: high`, le défaut du rejeu, et le DIT", () => {
  const md = compilerUn("effort-absent", "");
  if (!/^effort: high$/m.test(md)) throw new Error("`effort: high` absent du frontmatter");
  if (!md.includes("défaut du rejeu")) throw new Error("le défaut n'est pas dit dans le corps de l'agent");
});
check("TF-1561 : `effort: inherit`, ou `modele: inherit` sans effort, ou `haiku` sans effort → aucune ligne `effort:`, et le corps le dit", () => {
  for (const [nom, sup] of [["effort-inherit", "effort: inherit"], ["effort-modele-inherit", "modele: inherit"], ["effort-haiku", "modele: haiku"]]) {
    const md = compilerUn(nom, sup);
    if (/^effort:/m.test(md)) throw new Error(`${nom} : une ligne effort a été compilée`);
    if (!/Effort : celui de la session/.test(md)) throw new Error(`${nom} : l'héritage n'est pas dit`);
  }
});
check("TF-1561 rouge : un effort hors des niveaux de Claude Code (`maximal`) → refus qui nomme les niveaux admis", () =>
  mustRefuse(compile, [ecrireDef("effort-inconnu", "effort: maximal"), "--out", out], "niveaux admis"));

// ---- TF-2620 (décision humaine du 16/11/2026) : la définition d'un agent dont le rapport est la seule sortie
// ne lui prescrit pas d'écrire au ledger. Le fait : la phrase « Consigner chaque étape au ledger du run »,
// écrite pour tout agent, contredisait le contrat d'agent de campagne du pilot (le rapport est la seule
// sortie, la session écrit le ledger) et le pilot la remplaçait à la compilation. Le défaut ne change pas :
// un agent d'un produit qui écrit légitimement au ledger du run garde sa consigne.
const PHRASE_LEDGER_ECRITURE = "Consigner chaque étape au ledger du run.";
check("TF-2620 : `ledger: rapport` → la définition compilée ne prescrit plus d'écrire au ledger, l'agent propose ses entrées dans son rapport", () => {
  const md = compilerUn("ledger-rapport", "ledger: rapport");
  if (/Consigner chaque étape au ledger/.test(md)) throw new Error("la consigne d'écriture au ledger figure encore dans la définition compilée");
  if (!md.includes("Proposer chaque étape comme entrée de ledger dans le rapport final")) throw new Error("la prescription du rapport est absente");
  if (!md.includes("jamais l'agent")) throw new Error("la définition ne dit pas qui écrit le ledger");
});
check("TF-2620 (non-régression) : sans `ledger`, ou `ledger: ecriture`, la consigne d'écriture au ledger du run reste — un agent de produit qui écrit au ledger n'est pas touché", () => {
  for (const [nom, sup] of [["ledger-absent", ""], ["ledger-ecriture", "ledger: ecriture"]]) {
    const md = compilerUn(nom, sup);
    if (!md.includes(PHRASE_LEDGER_ECRITURE)) throw new Error(`${nom} : la consigne d'écriture au ledger a disparu`);
    if (md.includes("Proposer chaque étape comme entrée de ledger")) throw new Error(`${nom} : la prescription du rapport s'est glissée dans une définition qui ne la demande pas`);
  }
});
check("TF-2620 rouge : un `ledger` hors des valeurs admises (`fichier`) → refus qui nomme les valeurs admises", () =>
  mustRefuse(compile, [ecrireDef("ledger-inconnu", "ledger: fichier"), "--out", out], "valeurs admises"));

const SID = "00000000-aaaa-bbbb-cccc-000000000001";
function racineTranscripts(principal, sousAgent) {
  const racine = mkdtempSync(join(tmpdir(), "fa-transcripts-"));
  const projet = join(racine, "projects", "projet-essai");
  mkdirSync(join(projet, SID, "subagents"), { recursive: true });
  const ligne = (m) => JSON.stringify({ parentUuid: "p", message: { model: m, role: "assistant", content: [] }, type: "assistant" });
  if (principal) writeFileSync(join(projet, `${SID}.jsonl`), principal.map(ligne).join("\n") + "\n");
  if (sousAgent) writeFileSync(join(projet, SID, "subagents", "agent-essai.jsonl"), sousAgent.map(ligne).join("\n") + "\n");
  return racine;
}
function appendAvec(lf, obj, env) {
  return execFileSync(process.execPath, [ledger, "append", lf, JSON.stringify(obj)], { encoding: "utf8", env: { ...process.env, ...env } });
}
const OUVERTURE_D1 = { type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["digit-ai-forge-agents"] };
check("D-1 : `append` relève `modele_version` dans le transcript de la session — sous-agent sonnet, fil principal opus [1m]", () => {
  const racine = racineTranscripts(["claude-opus-5-5[1m]"], ["claude-sonnet-5"]);
  const lf = join(out, "ledger-version.jsonl");
  const env = { FORGE_TRANSCRIPTS_RACINE: racine, CLAUDE_CODE_SESSION_ID: SID };
  try {
    appendAvec(lf, OUVERTURE_D1, env);
    const sortie = appendAvec(lf, { type: "invocation", forge: "agents", modele: "sonnet" }, env);
    appendAvec(lf, { type: "invocation", forge: "agents", modele: "opus" }, env);
    const e = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    if (e[1].modele_version !== "claude-sonnet-5") throw new Error(`sonnet : ${e[1].modele_version} au lieu de claude-sonnet-5`);
    if (e[2].modele_version !== "claude-opus-5-5") throw new Error(`opus : ${e[2].modele_version} au lieu de claude-opus-5-5`);
    if (!sortie.includes("[VERSION]")) throw new Error("le relevé n'est pas annoncé");
    run(ledger, ["verify", lf]);
  } finally { rmSync(racine, { recursive: true, force: true }); }
});
check("D-1 : sans transcript de la famille, l'entrée est écrite SANS version et c'est dit `[NON VÉRIFIÉ]` — jamais refusée", () => {
  const racine = racineTranscripts(["claude-opus-5-5"], null);
  const lf = join(out, "ledger-sans-version.jsonl");
  const env = { FORGE_TRANSCRIPTS_RACINE: racine, CLAUDE_CODE_SESSION_ID: SID };
  try {
    appendAvec(lf, OUVERTURE_D1, env);
    const sortie = appendAvec(lf, { type: "invocation", forge: "agents", modele: "haiku" }, env);
    const e = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    if ("modele_version" in e[1]) throw new Error("une version a été inventée");
    if (!sortie.includes("[NON VÉRIFIÉ] modele_version")) throw new Error("l'absence n'est pas dite");
  } finally { rmSync(racine, { recursive: true, force: true }); }
});
check("D-1 : une version déjà fournie par le payload est gardée telle quelle, et la forme imbriquée `invocation.modele` est complétée", () => {
  const racine = racineTranscripts(null, ["claude-sonnet-5"]);
  const lf = join(out, "ledger-version-fournie.jsonl");
  const env = { FORGE_TRANSCRIPTS_RACINE: racine, CLAUDE_CODE_SESSION_ID: SID };
  try {
    appendAvec(lf, OUVERTURE_D1, env);
    appendAvec(lf, { type: "invocation", modele: "opus", modele_version: "claude-opus-5" }, env);
    appendAvec(lf, { type: "invocation", invocation: { forge: "agents", modele: "sonnet" } }, env);
    const e = readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    if (e[1].modele_version !== "claude-opus-5") throw new Error("la version fournie a été réécrite");
    if (e[2].invocation.modele_version !== "claude-sonnet-5") throw new Error("la forme imbriquée n'est pas complétée");
  } finally { rmSync(racine, { recursive: true, force: true }); }
});

// ---- TF-1319, décision humaine D-5 (b) du 17/10/2026 : `consigner` écrit UNE entrée oracles_verdict
// PAR oracle depuis le rapport d'un lanceur. Sens vert : les trois formes de rapport du parc, la
// commande lancée sans shell, l'UTF-16 de PowerShell 5.1. Sens rouge : un lot fautif n'écrit RIEN,
// un ledger absent ne fait rien lancer, une source manquante ou doublée est refusée.
function ledgerOuvert(nom) {
  const lf = join(out, nom);
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["conception"] })]);
  return lf;
}
const lignesDe = (lf) => readFileSync(lf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const RAPPORT_LANCEUR = {
  runner: "run-oracles-conception", cible: "EXIGENCES.json", verdict: "FAIL",
  oracles: [
    { oracle: "oracle-exigences", verdict: "PASS", exit: 0, resume: "aucune règle en échec" },
    { oracle: "oracle-ears", verdict: "FAIL", exit: 1, resume: "E2 en échec" },
    { oracle: "oracle-tracabilite", verdict: "NON_JUGE", exit: 2, resume: "cascade absente" },
  ],
};
check("consigner (vert) : un rapport de lanceur à 3 oracles → 3 entrées oracles_verdict, une par oracle, même lot, verify PASS", () => {
  const lf = ledgerOuvert("ledger-consigner-vert.jsonl");
  const rp = join(out, "rapport-lanceur.json");
  writeFileSync(rp, JSON.stringify(RAPPORT_LANCEUR), "utf8");
  const sortie = run(ledger, ["consigner", lf, "--rapport", rp, "--forge", "conception"]);
  if (!sortie.includes("3 entrée(s) oracles_verdict ajoutée(s)")) throw new Error(`écho inattendu : ${sortie.slice(0, 160)}`);
  const e = lignesDe(lf).slice(1);
  if (e.length !== 3) throw new Error(`3 entrées attendues, ${e.length} écrites`);
  if (e.map((x) => x.oracle).join() !== "oracle-exigences,oracle-ears,oracle-tracabilite") throw new Error("noms d'oracles ou ordre perdus");
  if (e.map((x) => x.seq).join() !== "2,3,4") throw new Error(`seq ${e.map((x) => x.seq).join()} au lieu de 2,3,4`);
  if (!e.every((x) => x.type === "oracles_verdict" && x.consigne_par === "ledger.mjs consigner" && x.lanceur === "run-oracles-conception"
    && x.cible === "EXIGENCES.json" && x.forge === "conception")) throw new Error("champs communs du lot manquants");
  if (new Set(e.map((x) => x.lot.id)).size !== 1 || e.map((x) => `${x.lot.rang}/${x.lot.total}`).join() !== "1/3,2/3,3/3") throw new Error("lot mal numéroté");
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("verify aurait dû passer");
});
check("consigner (vert) : un verdict écrit autrement par un lanceur (NON_JUGE) devient SKIP, l'original GARDÉ en verdict_brut", () => {
  const e = lignesDe(join(out, "ledger-consigner-vert.jsonl"));
  const t = e.find((x) => x.oracle === "oracle-tracabilite");
  if (t.verdict !== "SKIP" || t.verdict_brut !== "NON_JUGE") throw new Error(`verdict ${t.verdict}, brut ${t.verdict_brut}`);
  const p = e.find((x) => x.oracle === "oracle-exigences");
  if ("verdict_brut" in p) throw new Error("verdict_brut posé sur un verdict déjà canonique");
});
check("consigner (vert) : la forme d'UN oracle ({oracle, verdict}) et une LISTE sont consignées ; un rapport UTF-16 à BOM (`>` de PowerShell 5.1) se lit", () => {
  const lf = ledgerOuvert("ledger-consigner-formes.jsonl");
  const r1 = join(out, "rapport-oracle.json");
  writeFileSync(r1, JSON.stringify({ oracle: "oracle-enclenchement", verdict: "FAIL", findings: [{}, {}] }), "utf8");
  run(ledger, ["consigner", lf, "--rapport", r1]);
  const r2 = join(out, "rapport-liste-utf16.json");
  writeFileSync(r2, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(JSON.stringify([{ oracle: "oracle-é", verdict: "pass" }, { oracle: "oracle-b", verdict: "SANS OBJET" }]), "utf16le")]));
  run(ledger, ["consigner", lf, "--rapport", r2, "--cible", "page.html"]);
  const e = lignesDe(lf).slice(1);
  if (e.length !== 3) throw new Error(`3 entrées attendues, ${e.length}`);
  if (e[0].oracle !== "oracle-enclenchement" || e[0].verdict !== "FAIL" || e[0].constats !== 2) throw new Error("forme d'un oracle mal lue");
  if (e[1].oracle !== "oracle-é" || e[1].verdict !== "PASS" || e[1].cible !== "page.html") throw new Error(`UTF-16 mal lu : ${JSON.stringify(e[1])}`);
  if (e[2].verdict !== "NA" || e[2].verdict_brut !== "SANS OBJET") throw new Error("SANS OBJET non ramené à NA");
});
check("consigner (vert) : `-- <commande>` lance le lanceur SANS shell, consigne sa sortie et rend son code (exit_commande), sortie 0", () => {
  const lf = ledgerOuvert("ledger-consigner-commande.jsonl");
  const lanceur = join(out, "faux-lanceur.mjs");
  writeFileSync(lanceur, `process.stderr.write("progression\\n");\nconsole.log(JSON.stringify(${JSON.stringify(RAPPORT_LANCEUR)}));\nprocess.exit(1);\n`, "utf8");
  const sortie = run(ledger, ["consigner", lf, "--", "node", lanceur]);
  if (!sortie.includes("la commande a rendu exit 1")) throw new Error("le code du lanceur n'est pas rendu");
  const e = lignesDe(lf).slice(1);
  if (e.length !== 3 || !e.every((x) => x.exit_commande === 1 && x.commande.includes("faux-lanceur.mjs"))) throw new Error("commande ou code non portés par chaque entrée");
});
check("consigner (rouge) : un élément sans nom ET un verdict inconnu → lot REFUSÉ, chacun nommé, le ledger inchangé à l'octet", () => {
  const lf = ledgerOuvert("ledger-consigner-rouge.jsonl");
  const avant = readFileSync(lf, "utf8");
  const rp = join(out, "rapport-fautif.json");
  writeFileSync(rp, JSON.stringify({ oracles: [{ oracle: "oracle-a", verdict: "PASS" }, { verdict: "FAIL" }, { oracle: "oracle-c", verdict: "BOF" }] }), "utf8");
  try { execFileSync("node", [ledger, "consigner", lf, "--rapport", rp], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    const err = String(e.stderr || "");
    if (!err.includes("AUCUNE entrée écrite") || !err.includes("élément 2/3") || !err.includes("« BOF » inconnu")) throw new Error(`refus mal nommé : ${err.slice(0, 200)}`);
    if (readFileSync(lf, "utf8") !== avant) throw new Error("écriture partielle : oracle-a a été écrit malgré le refus du lot");
    return;
  }
  throw new Error("aurait dû refuser le lot, l'a accepté");
});
check("consigner (rouge) : un rapport vide (`oracles: []`) ou non JSON est refusé — rien n'a tourné, rien ne s'écrit", () => {
  const lf = ledgerOuvert("ledger-consigner-vide.jsonl");
  const avant = readFileSync(lf, "utf8");
  const vide = join(out, "rapport-vide.json");
  writeFileSync(vide, JSON.stringify({ runner: "x", oracles: [] }), "utf8");
  const texte = join(out, "rapport-texte.txt");
  writeFileSync(texte, "PASS — tout va bien\n", "utf8");
  for (const [rp, motif] of [[vide, "AUCUN verdict"], [texte, "rapport non JSON"]]) {
    let refuse = false;
    try { execFileSync("node", [ledger, "consigner", lf, "--rapport", rp], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { refuse = String(e.stderr || "").includes(motif); }
    if (!refuse) throw new Error(`refus « ${motif} » attendu`);
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("le ledger a changé");
});
check("consigner (rouge) : ledger absent → refus AVANT de lancer la commande (le lanceur ne tourne pas, aucun fichier créé)", () => {
  const lf = join(out, "ledger-consigner-absent.jsonl");
  const temoin = join(out, "temoin-lance.txt");
  const lanceur = join(out, "lanceur-temoin.mjs");
  writeFileSync(lanceur, `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(temoin)}, "lancé");\nconsole.log(JSON.stringify({ oracle: "x", verdict: "PASS" }));\n`, "utf8");
  let refuse = false;
  try { execFileSync("node", [ledger, "consigner", lf, "--", "node", lanceur], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { refuse = String(e.stderr || "").includes("run OUVERT"); }
  if (!refuse) throw new Error("refus « run OUVERT » attendu");
  if (existsSync(lf)) throw new Error("un ledger a été créé");
  if (existsSync(temoin)) throw new Error("le lanceur a tourné alors que son relevé ne pouvait aller nulle part");
});
check("consigner (rouge) : aucune source, deux sources, ou un argument inconnu → refusé et NOMMÉ", () => {
  const lf = ledgerOuvert("ledger-consigner-args.jsonl");
  const rp = join(out, "rapport-lanceur.json");
  for (const [args, motif] of [
    [[], "une source de verdicts, et une seule"],
    [["--rapport", rp, "--", "node", "-e", "1"], "une source de verdicts, et une seule"],
    [["--rapport", rp, "--bavard"], "`--bavard`"],
    [["--rapport"], "`--rapport` sans valeur"],
  ]) {
    let err = "";
    try { execFileSync("node", [ledger, "consigner", lf, ...args], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { err = String(e.stderr || ""); }
    if (!err.includes(motif)) throw new Error(`args ${JSON.stringify(args)} : refus « ${motif} » attendu, reçu « ${err.slice(0, 120)} »`);
  }
  if (lignesDe(lf).length !== 1) throw new Error("une entrée a été écrite malgré un refus d'arguments");
});

// ---- TF-2153 (05/11/2026) : le rapport --json de forge-tests a la forme `adaptateurs[{nom, pan, verdict}]`
// (forge_tests/noyau.py, clé « adaptateurs » du dict rendu par `rapport`) ; `consigner` la refusait
// (« forme de rapport non reconnue »), constaté sur un rapport réel par l'agent de TF-2124 le 04/11/2026.
const RAPPORT_FORGE_TESTS = {
  adaptateurs: [
    { nom: "api", pan: "api", verdict: "PASS" },
    { nom: "personas", pan: "parcours-personas", verdict: "FAIL" },
    { nom: "migrations", pan: "migrations", verdict: "NA" },
  ],
  couverture_par_pan: {}, pans_non_couverts: [], findings: [{ pan: "parcours-personas" }], verdict: "FAIL",
};
check("consigner (vert TF-2153) : le rapport --json de forge-tests (`adaptateurs[{nom, pan, verdict}]`) → une entrée par pan, oracle `forge-tests:<pan>`, verify PASS", () => {
  const lf = ledgerOuvert("ledger-consigner-forge-tests.jsonl");
  const rp = join(out, "rapport-forge-tests.json");
  writeFileSync(rp, JSON.stringify(RAPPORT_FORGE_TESTS), "utf8");
  const sortie = run(ledger, ["consigner", lf, "--rapport", rp, "--forge", "tests", "--cible", "C:/produit"]);
  if (!sortie.includes("3 entrée(s) oracles_verdict ajoutée(s)")) throw new Error(`écho inattendu : ${sortie.slice(0, 160)}`);
  const e = lignesDe(lf).slice(1);
  if (e.map((x) => `${x.oracle}=${x.verdict}`).join() !== "forge-tests:api=PASS,forge-tests:parcours-personas=FAIL,forge-tests:migrations=NA")
    throw new Error(`oracle/verdict par pan : ${e.map((x) => `${x.oracle}=${x.verdict}`).join()}`);
  if (!e.every((x) => x.type === "oracles_verdict" && x.consigne_par === "ledger.mjs consigner" && x.lanceur === "forge-tests" && x.cible === "C:/produit" && x.forge === "tests"))
    throw new Error("champs communs du lot manquants");
  if (e.map((x) => x.adaptateur).join() !== "api,personas,migrations") throw new Error("le nom de l'adaptateur n'est pas gardé");
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("verify aurait dû passer");
});
check("consigner (rouge TF-2153) : un pan absent et un verdict inconnu dans `adaptateurs` → lot REFUSÉ, chacun nommé, ledger inchangé ; `adaptateurs: []` refusé", () => {
  const lf = ledgerOuvert("ledger-consigner-forge-tests-rouge.jsonl");
  const avant = readFileSync(lf, "utf8");
  const rp = join(out, "rapport-forge-tests-fautif.json");
  writeFileSync(rp, JSON.stringify({ adaptateurs: [{ nom: "api", pan: "api", verdict: "PASS" }, { nom: "x", verdict: "PASS" }, { nom: "c", pan: "back", verdict: "BOF" }] }), "utf8");
  const vide = join(out, "rapport-forge-tests-vide.json");
  writeFileSync(vide, JSON.stringify({ adaptateurs: [], verdict: "PARTIEL" }), "utf8");
  for (const [fichier, motifs] of [[rp, ["AUCUNE entrée écrite", "élément 2/3", "`pan` absent", "« BOF » inconnu"]], [vide, ["AUCUN verdict"]]]) {
    let err = null;
    try { execFileSync("node", [ledger, "consigner", lf, "--rapport", fichier], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { err = String(e.stderr || ""); }
    if (err === null) throw new Error(`le rapport ${fichier} aurait dû être refusé`);
    for (const m of motifs) if (!err.includes(m)) throw new Error(`refus sans « ${m} » : ${err.slice(0, 240)}`);
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("écriture partielle malgré le refus");
});

// ---- TF-2152 (05/11/2026) : un run_close « prêt » joue R-61 bis (oracle-conformite-projet du pilot,
// `--declarer-pret`) AVANT d'être écrit, et `append` refuse sur FAIL. Le jour se fixe pour la recette par
// LEDGER_AUJOURDHUI (l'option --aujourd-hui de l'oracle) : avertissement jusqu'au 18/11/2026, FAIL dès le 19.
// Pilot absent de ce poste : non joué, et dit.
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-conformite-projet.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-2152 : R-61 bis — oracle-conformite-projet du pilot introuvable (${juge})`);
  else {
    const produit = (nom) => {
      const racine = mkdtempSync(join(out, `produit-${nom}-`));
      mkdirSync(join(racine, "forge"));
      const lf = join(racine, "forge", "ledger.jsonl");
      run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents"], substrat: "essai TF-2152" })]);
      return lf;
    };
    const avec = (jour, extra = {}) => ({ ...process.env, FORGE_ORACLE_CONFORMITE_PROJET: juge, ...(jour ? { LEDGER_AUJOURDHUI: jour } : {}), ...extra });
    const ecrire = (lf, payload, env) => {
      try { return { code: 0, sortie: execFileSync("node", [ledger, "append", lf, JSON.stringify(payload)], { encoding: "utf8", stdio: "pipe", env }), err: "" }; }
      catch (e) { return { code: e.status, sortie: String(e.stdout || ""), err: String(e.stderr || "") }; }
    };
    const CLOTURE_PRETE = { type: "run_close", statut: "pret_client", resume: "run clos prêt, essai TF-2152" };
    const VERDICTS_USAGE = [
      { type: "oracles_verdict", oracle: "forge-tests:parcours-personas", verdict: "PASS" },
      { type: "oracles_verdict", oracle: "oracle-exploitabilite", verdict: "PASS" },
    ];

    check("ledger TF-2152 (rouge) : un run_close pret_* sans les deux contrôles d'usage, à partir du 19/11/2026 → REFUSÉ par R-61 bis, nommé, ledger inchangé", () => {
      const lf = produit("rouge");
      const avant = readFileSync(lf, "utf8");
      const r = ecrire(lf, CLOTURE_PRETE, avec("2026-11-20"));
      if (r.code === 0) throw new Error("le run_close prêt a été écrit alors que R-61 bis est en échec");
      for (const m of ["R-61 bis", "TF-2152", "parcours-personas", "oracle-exploitabilite", "Aucune écriture"])
        if (!r.err.includes(m)) throw new Error(`refus sans « ${m} » : ${r.err.slice(0, 300)}`);
      if (readFileSync(lf, "utf8") !== avant) throw new Error("le refus a quand même écrit dans le ledger");
      // `en_production` se juge comme `pret_*`
      if (ecrire(lf, { type: "run_close", statut: "en_production", resume: "x" }, avec("2026-11-20")).code === 0) throw new Error("en_production aurait dû être refusé aussi");
    });
    check("ledger TF-2152 (vert) : les deux contrôles consignés PASS au ledger du run → le run_close prêt s'écrit, journal intègre ; le geste que le refus propose est joué", () => {
      const lf = produit("vert");
      const rp = join(out, "rapport-usage-r61.json");
      writeFileSync(rp, JSON.stringify(VERDICTS_USAGE), "utf8");
      run(ledger, ["consigner", lf, "--rapport", rp]);
      const r = ecrire(lf, CLOTURE_PRETE, avec("2026-11-20"));
      if (r.code !== 0) throw new Error(`le run_close aurait dû s'écrire : ${r.err.slice(0, 300)}`);
      if (!lignesDe(lf).some((x) => x.type === "run_close" && x.statut === "pret_client")) throw new Error("run_close absent du ledger");
      if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("verify aurait dû passer");
    });
    check("ledger TF-2152 : avant le 19/11/2026 R-61 bis AVERTIT (écrit, `[ATTENTION]` dit le manque) ; un statut non prêt n'appelle pas l'oracle", () => {
      const lf = produit("avertissement");
      const r = ecrire(lf, CLOTURE_PRETE, avec("2026-11-10"));
      if (r.code !== 0) throw new Error(`l'avertissement ne doit pas refuser : ${r.err.slice(0, 200)}`);
      if (!r.sortie.includes("[ATTENTION]") || !r.sortie.includes("R-61 bis") || !r.sortie.includes("AVERTISSEMENT")) throw new Error(`avertissement non dit : ${r.sortie.slice(0, 300)}`);
      const lf2 = produit("non-pret");
      // Oracle désigné inexistant : s'il était consulté pour un statut non prêt, la sortie le dirait.
      const r2 = ecrire(lf2, { type: "run_close", statut: "abandonne", resume: "run abandonné" }, avec("2026-11-20", { FORGE_ORACLE_CONFORMITE_PROJET: join(out, "n-existe-pas.mjs") }));
      if (r2.code !== 0 || r2.sortie.includes("R-61 bis")) throw new Error(`un statut non prêt ne se juge pas : ${r2.err.slice(0, 200)}${r2.sortie.slice(0, 200)}`);
    });
    check("ledger TF-2152 : oracle introuvable, ou ledger hors d'un dossier forge/ → écrit mais `[NON VÉRIFIÉ]` le dit, jamais un vert muet", () => {
      const lf = produit("sans-oracle");
      const r = ecrire(lf, CLOTURE_PRETE, avec("2026-11-20", { FORGE_ORACLE_CONFORMITE_PROJET: join(out, "n-existe-pas.mjs") }));
      if (r.code !== 0 || !r.sortie.includes("[NON VÉRIFIÉ]") || !r.sortie.includes("introuvable")) throw new Error(`oracle absent non dit : ${r.err.slice(0, 200)}${r.sortie.slice(0, 200)}`);
      const nu = join(out, "ledger-hors-forge.jsonl");
      run(ledger, ["append", nu, JSON.stringify({ type: "run_open", substrat: "hors forge/" })]);
      const r2 = ecrire(nu, CLOTURE_PRETE, avec("2026-11-20"));
      if (r2.code !== 0 || !r2.sortie.includes("[NON VÉRIFIÉ]") || !r2.sortie.includes("forge")) throw new Error(`ledger hors forge/ non dit : ${r2.err.slice(0, 200)}${r2.sortie.slice(0, 200)}`);
    });
  }
}

// ---- TF-2163 (05/11/2026) : le rétablissement des pseudonymes se fait par MOTIF, pas par chaîne exacte.
// Le fait (Produit-86, RA-2) : le modèle a ôté les crochets de `[Client-A]` ; 3 propositions sur 3 sont
// restées sur leur pseudonyme et ont été refusées « hors périmètre ». Sens rouge : la chaîne exacte
// (l'ancien rétablissement) laisse le pseudonyme nu. Sens vert : le motif le rétablit. Gardes : une
// borne, la casse, un crochet d'une autre phrase, un `$` de la valeur réelle, un pseudonyme orphelin.
{
  const { retablirPseudonymes } = await import(new URL(`file:///${join(here, "retablir-pseudonymes.mjs").split("\\").join("/")}`).href);
  const TABLE = { "Client-A": "Société Exemple", "Client-AB": "Autre & Cie", "Produit-12": "Outil $& interne" };
  const parExacte = (texte) => Object.entries(TABLE).reduce((t, [p, v]) => t.split(`[${p}]`).join(v), texte);
  check("pseudonymes TF-2163 (rouge) : la chaîne exacte `[Client-A]` laisse le pseudonyme nu quand le modèle a ôté les crochets", () => {
    const repondu = "Je propose de relancer Client-A sur le Produit-12.";
    if (parExacte(repondu) !== repondu) throw new Error("la chaîne exacte aurait dû ne rien rétablir : le sens rouge ne prouve plus rien");
    const r = retablirPseudonymes(repondu, TABLE);
    if (r.texte !== "Je propose de relancer Société Exemple sur le Outil $& interne.") throw new Error(`motif : ${r.texte}`);
    if (r.retablis.length !== 2 || r.retablis.some((x) => x.sansCrochets !== 1)) throw new Error(`comptes : ${JSON.stringify(r.retablis)}`);
  });
  check("pseudonymes TF-2163 (vert) : avec crochets, crochets doubles, espaces, ouvrant ou fermant perdu, séparateur changé → rétabli, sans crochet résiduel", () => {
    const cas = [
      ["[Client-A] a signé", "Société Exemple a signé"],
      ["[[Client-A]] a signé", "Société Exemple a signé"],
      ["[ Client-A ] a signé", "Société Exemple a signé"],
      ["[Client-A a signé", "Société Exemple a signé"],
      ["Client-A] a signé", "Société Exemple a signé"],
      ["Client A a signé, puis Client_A", "Société Exemple a signé, puis Société Exemple"],
      ["Client-A, Client-A.", "Société Exemple, Société Exemple."],
    ];
    for (const [entree, attendu] of cas) {
      const r = retablirPseudonymes(entree, TABLE).texte;
      if (r !== attendu) throw new Error(`« ${entree} » → « ${r} », attendu « ${attendu} »`);
    }
  });
  check("pseudonymes TF-2163 (gardes) : borne (Client-AB ≠ Client-A), casse, crochet d'une autre phrase gardé, `$` littéral, sans table → texte inchangé", () => {
    const g = (t) => retablirPseudonymes(t, TABLE).texte;
    if (g("Client-AB et Client-A") !== "Autre & Cie et Société Exemple") throw new Error(`borne : ${g("Client-AB et Client-A")}`);
    if (g("Client-A2 reste") !== "Client-A2 reste") throw new Error("Client-A2 ne doit pas devenir Client-A suivi de 2");
    if (g("le client a signé") !== "le client a signé") throw new Error("la casse doit protéger le français ordinaire");
    if (g("[voir Client-A] puis fin") !== "[voir Société Exemple] puis fin") throw new Error(`crochet d'une autre phrase : ${g("[voir Client-A] puis fin")}`);
    if (g("Client-A-bis") !== "Client-A-bis") throw new Error("Client-A-bis est un autre mot");
    if (retablirPseudonymes("Client-A", {}).texte !== "Client-A") throw new Error("table vide : texte inchangé");
  });
  check("pseudonymes TF-2163 : un pseudonyme de la forme de la table mais absent d'elle (Client-Z) est RENDU dans `inconnus`, et la CLI sort 1", () => {
    const r = retablirPseudonymes("Client-A puis [Client-Z] et Produit-99", TABLE);
    if (r.inconnus.join("|") !== "Client-Z|Produit-99") throw new Error(`inconnus : ${JSON.stringify(r.inconnus)}`);
    if (!r.texte.startsWith("Société Exemple puis")) throw new Error("le connu doit être rétabli malgré l'orphelin");
    const tf = join(out, "table-pseudo.json"), rf = join(out, "reponse-pseudo.txt");
    writeFileSync(tf, JSON.stringify(TABLE), "utf8");
    writeFileSync(rf, "Client-A puis Client-Z", "utf8");
    let code = 0;
    try { execFileSync("node", [join(here, "retablir-pseudonymes.mjs"), "--table", tf, "--fichier", rf], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { code = e.status; }
    if (code !== 1) throw new Error(`exit ${code} attendu 1 sur un orphelin`);
    writeFileSync(rf, "Client-A seul", "utf8");
    if (!JSON.parse(run(join(here, "retablir-pseudonymes.mjs"), ["--table", tf, "--fichier", rf])).texte.startsWith("Société Exemple")) throw new Error("CLI : texte non rétabli");
  });
}

check("qualification_enclenchement (vert) : `fonde` ou `a_tort` avec sa cause → écrite", () => {
  const lf = ledgerOuvert("ledger-qualification-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "qualification_enclenchement", qualification: "a_tort", cause: "forge mobilisée pour son journal, pas pour ses oracles" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "qualification_enclenchement", qualification: "fonde", cause: "oracle-ears n'a pas tourné" })]);
  if (lignesDe(lf).length !== 3) throw new Error("les deux qualifications auraient dû être écrites");
});
check("qualification_enclenchement (rouge) : valeur inconnue, ou cause absente → refusée à l'écriture, quel que soit le schéma", () => {
  const lf = join(out, "ledger-qualification-rouge.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "sans schéma" })]);
  for (const [payload, motif] of [
    [{ type: "qualification_enclenchement", qualification: "peut-être", cause: "x" }, "`fonde` ou `a_tort`"],
    [{ type: "qualification_enclenchement", qualification: "a_tort" }, "`cause` absent"],
  ]) {
    let err = "";
    try { execFileSync("node", [ledger, "append", lf, JSON.stringify(payload)], { encoding: "utf8", stdio: "pipe" }); }
    catch (e) { err = String(e.stderr || ""); }
    if (!err.includes(motif) || !err.includes("TF-1319")) throw new Error(`refus « ${motif} » attendu, reçu « ${err.slice(0, 160)} »`);
  }
  if (lignesDe(lf).length !== 1) throw new Error("une qualification invalide a été écrite");
});

// ============================================================================================
// TF-1841 du pilot (17/10/2026) — `parties_mobilisees`, facultatif, borne la promesse d'une
// forge-outil au juge de l'enclenchement. Présent et mal formé : refusé à l'écriture, quel que soit
// le schéma. Sur le code d'avant, les quatre rouges s'écrivaient (champ libre), et le juge les
// aurait ignorés en gardant la promesse entière.
// ============================================================================================
check("parties_mobilisees (rouge TF-1841) : objet vide, tableau, liste vide, élément vide → refusé à l'écriture, nommé, rien n'est écrit", () => {
  for (const [schema, extra] of [["1.1", { schema_ledger: "1.1", forges_mobilisees: ["agents"] }], ["absent", {}]]) {
    for (const [nom, parties] of [["objet vide", {}], ["tableau", ["forge-agents"]], ["liste vide", { agents: [] }], ["élément vide", { agents: ["forge-agents", " "] }]]) {
      const lf = join(out, `ledger-parties-${schema}-${nom.replace(/\W+/g, "-")}.jsonl`);
      let err = null;
      try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "run_open", substrat: "x", ...extra, parties_mobilisees: parties })], { encoding: "utf8", stdio: "pipe" }); }
      catch (e) { err = String(e.stderr || ""); }
      if (err === null) throw new Error(`schéma ${schema}, « ${nom} » accepté — il aurait dû être refusé`);
      if (!err.includes("parties_mobilisees") || !err.includes("TF-1841")) throw new Error(`refus de « ${nom} » sans le champ ni TF-1841 : ${err.slice(0, 200)}`);
      if (existsSync(lf) && readFileSync(lf, "utf8").trim()) throw new Error(`le refus de « ${nom} » a quand même écrit`);
    }
  }
  // Même garde sur une rectification, qui porte la déclaration ENTIÈRE.
  const lf = join(out, "ledger-parties-rectif.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents"], substrat: "x" })]);
  let err = null;
  try { execFileSync("node", [ledger, "append", lf, JSON.stringify({ type: "rectification_forges_mobilisees", forges_mobilisees: ["agents"], cause: "x", parties_mobilisees: { agents: [] } })], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) { err = String(e.stderr || ""); }
  if (err === null || !err.includes("TF-1841")) throw new Error("une rectification aux parties mal formées doit être refusée");
});
check("parties_mobilisees (vert TF-1841) : bien formé sur run_open et rectification → écrit, journal intègre ; absent → rien n'est exigé", () => {
  const lf = join(out, "ledger-parties-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents", "design"], parties_mobilisees: { agents: ["forge-agents"] }, substrat: "x" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "rectification_forges_mobilisees", forges_mobilisees: ["agents"], parties_mobilisees: { "digit-ai-forge-agents": ["forge-agents", "quality-oracles"] }, cause: "design déclarée à tort" })]);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("des parties bien formées doivent laisser le journal intègre : " + v);
  const lfSans = join(out, "ledger-parties-absent.jsonl");
  run(ledger, ["append", lfSans, JSON.stringify({ type: "run_open", schema_ledger: "1.1", forges_mobilisees: ["agents"], substrat: "x" })]);
  if (lignesDe(lfSans).length !== 1) throw new Error("un run_open sans parties doit rester accepté (compatibilité)");
});
// Accord avec le juge du pilot (lecture seule) : ce que `append` accepte, le juge le lit sans
// invalide ; ce qu'il refuse, le juge le rend invalide. Pilot absent : non joué, et dit.
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-enclenchement.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] parties_mobilisees TF-1841 : accord avec oracle-enclenchement — juge du pilot introuvable (${juge})`);
  else await checkAsync("parties_mobilisees TF-1841 : accord avec le juge du pilot — formes refusées à l'écriture = formes que `partiesDeclarees` rend invalides", async () => {
    const m = await import(new URL(`file:///${juge.split("\\").join("/")}`).href);
    if (typeof m.partiesDeclarees !== "function") throw new Error("le juge du pilot n'expose pas `partiesDeclarees` (TF-1841 non livré au pilot ?)");
    for (const p of [["forge-agents"], { agents: [] }, { agents: ["forge-agents", " "] }]) {
      if (!m.partiesDeclarees(p).invalides.length) throw new Error(`le juge lit comme valide ce que append refuse : ${JSON.stringify(p)}`);
    }
    const ok = m.partiesDeclarees({ agents: ["forge-agents"] });
    if (ok.invalides.length || ok.parties["digit-ai-forge-agents"]?.join() !== "forge-agents") throw new Error(`le juge ne lit pas ce que append accepte : ${JSON.stringify(ok)}`);
  });
}

// --- TF-2245 (06/11/2026) : ledger.mjs reprend le vocabulaire des types du CONTRAT-INTERFACE §3, les
// contrôles de `remplace` / `artefacts_remplaces` et le journal hors run de `gabarits/ledger.py` du pilot.
// Le fait : les deux écrivains du même ledger divergeaient — ledger.mjs acceptait tout type et ne contrôlait pas ces
// champs ; ledger.py refusait. Un écrivain refuse (exit 1, aucune écriture), l'autre doit refuser le même cas.
const refuse = (lf, payload, nom = "append") => {
  const avant = existsSync(lf) ? readFileSync(lf, "utf8") : null;
  try { execFileSync("node", [ledger, nom, lf, JSON.stringify(payload)], { encoding: "utf8", stdio: "pipe" }); }
  catch (e) {
    if (!e.status) throw e;
    const apres = existsSync(lf) ? readFileSync(lf, "utf8") : null;
    if (apres !== avant) throw new Error("le fichier a changé malgré le refus — un refus est sans écriture");
    return String(e.stderr || "");
  }
  throw new Error(`aurait dû refuser ${JSON.stringify(payload).slice(0, 120)}`);
};
const TYPES_ATTENDUS = ["run_open", "etape_open", "invocation", "oracles_verdict", "escalade_modele", "question_humain",
  "reponse_humain", "etape_close", "retour", "relais_arme", "run_close", "rectification_versions_forges",
  "rectification_run_open", "rectification_horodatage", "rectification_forges_mobilisees", "go_publication",
  "conflit_regles", "demande_emise", "demande_recue", "deplacement_effectue", "deplacement_en_attente",
  "demande_humain", "qualification_enclenchement", "anteriorite_ledger", "rectification_doublon", "decision_retiree", "lot_remis", "action_externe", "constat", "secret_range", "rectification_retour", "rectification"];
check("ledger TF-2245 (rouge/vert) : un type hors vocabulaire est refusé à l'écriture, le message nomme le vocabulaire, rien n'est écrit", () => {
  const lf = join(out, "t2245-vocabulaire.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2245" })]);
  const err = refuse(lf, { type: "decision_humaine", detail: "type improvisé" });
  if (!err.includes("[LEDGER FAIL]") || !err.includes("decision_humaine") || !err.includes("reponse_humain")) {
    throw new Error("le refus doit citer le type refusé et le vocabulaire (dont reponse_humain) : " + err.slice(0, 300));
  }
  if (lignesDe(lf).length !== 1) throw new Error("le refus a laissé une écriture");
  // Le vocabulaire que le refus annonce est EXACTEMENT celui de la liste attendue (ni type manquant, ni type en trop).
  const annonce = (err.match(/attendus ([a-z_, ]+) \(/) || [])[1];
  if (!annonce || annonce !== [...TYPES_ATTENDUS].sort().join(", ")) throw new Error("le vocabulaire annoncé diverge de la liste attendue : " + annonce);
});
check("ledger TF-2245 : les 32 types du vocabulaire sont acceptés à l'écriture (sauf `rectification_doublon`, qui exige un doublon réel : test dédié, TF-2424)", () => {
  const lf = join(out, "t2245-24-types.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2245" })]);
  const payload = {
    oracles_verdict: { oracle: "x", verdict: "PASS" },
    rectification_forges_mobilisees: { forges_mobilisees: ["agents"], cause: "x" },
    qualification_enclenchement: { qualification: "fonde", cause: "x" },
    rectification_horodatage: { entrees: [{ seq: 1, ts_consigne: "x", ts_reel_estime: "2026-01-01T12:00:00Z", cause: "x" }] },
    anteriorite_ledger: { avant: "2026-01-01T00:00:00Z", cause: "lacune antérieure à la session qui la révèle" },
    decision_retiree: { decision: "D-12", cause: "la question ne se pose plus depuis ce lot" },
    secret_range: { nom: "X", remplace: false },
    rectification_retour: { seq_vise: 1, champ: "verdict", valeur: "PASS", cause: "x" },
    rectification: { corrige_seq: 1, champ: "detail", valeur: "t2245 corrigé", cause: "la valeur d'origine était fausse" },
  };
  for (const t of TYPES_ATTENDUS.filter((x) => x !== "run_open" && x !== "rectification_doublon")) {
    run(ledger, ["append", lf, JSON.stringify({ type: t, detail: "t2245", ...(payload[t] || {}) })]);
  }
  const n = lignesDe(lf).length;
  if (n !== TYPES_ATTENDUS.length - 1) throw new Error(`${TYPES_ATTENDUS.length - 1} entrées attendues, ${n}`);
});
{
  const gabarit = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "gabarits", "ledger.py");
  if (!existsSync(gabarit)) console.log(`  [NON JOUÉ] ledger TF-2245 : parité avec gabarits/ledger.py — gabarit du pilot introuvable (${gabarit})`);
  else check("ledger TF-2245 : parité avec gabarits/ledger.py du pilot — mêmes types, mêmes types hors run, mêmes sorts de remplacement", () => {
    const py = readFileSync(gabarit, "utf8");
    const mots = (re) => { const m = py.match(re); if (!m) throw new Error(`motif ${re} introuvable dans ledger.py`); return [...m[1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]).sort().join(","); };
    const attendu = (l) => [...l].sort().join(",");
    if (mots(/^TYPES = \{([^}]*)\}/m) !== attendu(TYPES_ATTENDUS)) throw new Error("le vocabulaire des types diverge de ledger.py : " + mots(/^TYPES = \{([^}]*)\}/m));
    if (mots(/^HORS_RUN = \{([^}]*)\}/m) !== attendu(["retour", "question_humain", "reponse_humain", "demande_humain", "rectification_retour", "rectification"])) throw new Error("les types hors run divergent de ledger.py");
    if (mots(/^SORTS = \(([^)]*)\)/m) !== attendu(["retire", "conserve", "a_decider"])) throw new Error("les sorts de remplacement divergent de ledger.py");
  });
}
// --- TF-2686 (22/11/2026) : l'entrée amputée et le type `lot_remis`, que `gabarits/ledger.py` du pilot refuse / admet depuis le
// 16/11 (TF-2630) et le 13/11 (TF-2652) et que ce script ignorait. Sans `schema_ledger` au `run_open`, rien n'exigeait `oracle` ni
// `verdict` à l'écriture : l'entrée amputée s'écrivait, code 0, et `verify` la déclarait antérieure.
check("ledger TF-2686 (vert) : `lot_remis` est écrit (lot, sas, verdict) et le ledger reste intègre", () => {
  const lf = join(out, "t2686-lot-remis.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2686" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "lot_remis", lot: "digit-ai-exemple - RETOURS - 20261122a", sas: "input/00-retours/_arrivee", verdict: "PASS" })]);
  const e = lignesDe(lf);
  if (e.length !== 2 || e[1].type !== "lot_remis" || e[1].lot !== "digit-ai-exemple - RETOURS - 20261122a") throw new Error("`lot_remis` aurait dû être écrit tel quel : " + JSON.stringify(e[1]));
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre");
  // Le journal hors run ne l'admet pas : la remise d'un lot s'écrit au ledger du run, comme le fait ledger.py (HORS_RUN).
  const horsRun = join(out, "t2686-hors-run", "hors-run.jsonl");
  mkdirSync(dirname(horsRun), { recursive: true });
  run(ledger, ["append", horsRun, JSON.stringify({ type: "retour", source: "produit", detail: "t2686" })]);
  const err = refuse(horsRun, { type: "lot_remis", lot: "x" });
  if (!err.includes("hors run")) throw new Error("le journal hors run doit refuser `lot_remis` en le disant : " + err.slice(0, 200));
});
check("ledger TF-2686 (rouge) : une clé « champ », ou un `oracles_verdict` sans `oracle` ou sans `verdict` (absent, vide, blanc, non texte), est refusé sans schéma comme sous schéma, rien n'est écrit", () => {
  for (const [nom, ouverture] of [["sans-schema", { type: "run_open", substrat: "t2686" }], ["schema-1.1", { type: "run_open", substrat: "t2686", schema_ledger: "1.1", forges_mobilisees: ["agents"] }]]) {
    const lf = join(out, `t2686-amputee-${nom}.jsonl`);
    run(ledger, ["append", lf, JSON.stringify(ouverture)]);
    const champ = refuse(lf, { type: "oracles_verdict", champ: "oracle=oracle-x" });
    if (!champ.includes("TF-2686") || !champ.includes("`champ` n'est pas un nom de champ") || !champ.includes("oracle-conformite-projet")) throw new Error(`${nom} : le refus d'une clé « champ » doit nommer TF-2686, dire que ce n'est pas un nom de champ et donner l'exemple : ` + champ.slice(0, 300));
    refuse(lf, { type: "retour", champ: "x=y" });
    const sansOracle = refuse(lf, { type: "oracles_verdict", verdict: "PASS" });
    if (!sansOracle.includes("`oracle`") || sansOracle.includes("`verdict` ")) throw new Error(`${nom} : sans \`oracle\`, le refus nomme \`oracle\` seul : ` + sansOracle.slice(0, 300));
    const sansVerdict = refuse(lf, { type: "oracles_verdict", oracle: "oracle-x" });
    if (!sansVerdict.includes("`verdict`")) throw new Error(`${nom} : sans \`verdict\`, le refus nomme \`verdict\` : ` + sansVerdict.slice(0, 300));
    const aucun = refuse(lf, { type: "oracles_verdict", cible: "forge" });
    if (!aucun.includes("`oracle` ni `verdict`")) throw new Error(`${nom} : sans les deux, le refus les nomme tous deux : ` + aucun.slice(0, 300));
    refuse(lf, { type: "oracles_verdict", oracle: "  ", verdict: "PASS" });
    refuse(lf, { type: "oracles_verdict", oracle: "oracle-x", verdict: "" });
    refuse(lf, { type: "oracles_verdict", oracle: "oracle-x", verdict: 1 });
    refuse(lf, { type: "oracles_verdict", oracle: ["oracle-x"], verdict: "PASS" });
    if (lignesDe(lf).length !== 1) throw new Error(`${nom} : aucune entrée amputée ne doit être écrite (1 entrée attendue, le run_open) : ` + lignesDe(lf).length);
  }
});
check("ledger TF-2686 (remède joué) : l'exemple que le refus donne est écrit tel quel, et un `oracles_verdict` complet passe sans schéma", () => {
  const lf = join(out, "t2686-remede.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2686" })]);
  const err = refuse(lf, { type: "oracles_verdict", verdict: "PASS" });
  const m = err.match(/append <ledger\.jsonl> '(\{[^']*\})'/);
  if (!m) throw new Error("le refus doit porter un exemple `append <ledger.jsonl> '{…}'` : " + err.slice(0, 300));
  run(ledger, ["append", lf, m[1]]);
  const e = lignesDe(lf);
  if (e.length !== 2 || e[1].type !== "oracles_verdict" || e[1].oracle !== "oracle-conformite-projet" || e[1].verdict !== "PASS") throw new Error("l'exemple du refus doit s'écrire tel quel : " + JSON.stringify(e[1]));
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre");
});
{
  const gabarit = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "gabarits", "ledger.py");
  if (!existsSync(gabarit)) console.log(`  [NON JOUÉ] ledger TF-2686 : parité de la forme avec gabarits/ledger.py — gabarit du pilot introuvable (${gabarit})`);
  else check("ledger TF-2686 : parité de la forme avec gabarits/ledger.py du pilot — mêmes champs dus d'un verdict, même refus d'une clé « champ »", () => {
    const py = readFileSync(gabarit, "utf8");
    const m = py.match(/^CHAMPS_VERDICT = \(([^)]*)\)/m);
    if (!m) throw new Error("CHAMPS_VERDICT introuvable dans ledger.py");
    const champs = [...m[1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]).join(",");
    if (champs !== "oracle,verdict") throw new Error("les champs dus d'un verdict divergent de ledger.py : " + champs);
    if (!/if "champ" in champs(?: and type_ != "rectification_retour")?:/.test(py)) throw new Error("ledger.py ne refuse plus une clé « champ » : les deux écrivains divergent");
  });
}
check("ledger TF-2245 (rouge/vert) : `remplace` vide, `artefacts_remplaces` sans `remplace` ou de forme fausse → refus ; forme juste → écrite", () => {
  const lf = join(out, "t2245-remplace.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2245" })]);
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: "  " });
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: [] });
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: ["D-46", ""] });
  const sansRemplace = refuse(lf, { type: "reponse_humain", decision: "D-49", artefacts_remplaces: [{ artefact: "a", sort: "retire" }] });
  if (!sansRemplace.includes("remplace")) throw new Error("le refus doit nommer `remplace` : " + sansRemplace.slice(0, 200));
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: "D-46", artefacts_remplaces: [] });
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: "D-46", artefacts_remplaces: [{ artefact: "a", sort: "supprime" }] });
  refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: "D-46", artefacts_remplaces: [{ artefact: " ", sort: "retire" }] });
  const sorts = refuse(lf, { type: "reponse_humain", decision: "D-49", remplace: "D-46", artefacts_remplaces: "tout" });
  if (!sorts.includes("retire") || !sorts.includes("conserve") || !sorts.includes("a_decider")) throw new Error("le refus doit nommer les trois sorts : " + sorts.slice(0, 300));
  const ok = run(ledger, ["append", lf, JSON.stringify({ type: "reponse_humain", decision: "D-49", remplace: ["D-46", "D-47"],
    artefacts_remplaces: [{ artefact: "onze ressources", sort: "retire" }, { artefact: "deux exigences", sort: "a_decider" }] })]);
  if (ok.includes("[À PORTER]")) throw new Error("une forme complète ne doit rien réclamer");
  if (lignesDe(lf).length !== 2) throw new Error("2 entrées attendues (run_open + la forme juste), " + lignesDe(lf).length);
});
check("ledger TF-2245 : `remplace` sans `artefacts_remplaces` est écrit et le dit [À PORTER] ; `secret_range` (remplace booléen) reste hors contrôle", () => {
  const lf = join(out, "t2245-a-porter.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2245" })]);
  const o = run(ledger, ["append", lf, JSON.stringify({ type: "reponse_humain", decision: "D-49", remplace: "D-46" })]);
  if (!o.includes("[À PORTER]") || !o.includes("artefacts_remplaces")) throw new Error("l'oubli doit se dire à l'écriture : " + o);
  const s = run(ledger, ["append", lf, JSON.stringify({ type: "secret_range", nom: "SUPABASE_TOKEN", empreinte: "ab12", remplace: true })]);
  if (s.includes("[À PORTER]")) throw new Error("secret_range n'est pas une décision remplaçante");
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un oubli déjà écrit ne met jamais en échec : " + v);
  const declares = v.split("\n").filter((l) => l.includes("[DÉCLARÉ]") && l.includes("remplace"));
  if (declares.length !== 1 || !declares[0].includes("seq 2")) throw new Error("verify doit déclarer le seul seq 2 (pas secret_range) : " + v);
});
check("ledger TF-2245 : verify DÉCLARE les types hors vocabulaire déjà écrits (non bloquant), avec le compte et sans borne silencieuse", () => {
  const lf = join(out, "t2245-verify-vocabulaire.jsonl");
  const e = [{ seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "t2245" }];
  for (let i = 0; i < 8; i++) e.push({ seq: i + 2, ts: `2026-01-01T10:00:0${i + 1}Z`, type: i < 7 ? "observation" : "decision", detail: "antérieur" });
  ecrireBrut(lf, e);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]")) throw new Error("un type hors vocabulaire déjà écrit ne met jamais en échec : " + v);
  if (!/\[DÉCLARÉ\][^\n]*7 entrée\(s\)[^\n]*observation/.test(v) || !/\[DÉCLARÉ\][^\n]*1 entrée\(s\)[^\n]*decision/.test(v)) {
    throw new Error("le compte par type doit être dit (7 observation, 1 decision) : " + v);
  }
  if (!v.includes("reponse_humain")) throw new Error("le remède doit être dit : " + v);
});
check("ledger TF-2245 (rouge/vert) : journal hors run — un retour s'écrit comme première entrée à hors-run.jsonl, marqué hors_run, seq 1 puis 2, verify PASS", () => {
  const dossier = join(out, "t2245-forge");
  mkdirSync(dossier, { recursive: true });
  const hr = join(dossier, "hors-run.jsonl");
  const sans = join(dossier, "ledger.jsonl");
  // Rouge : sans journal hors run, le même retour est refusé en première entrée d'un ledger, avec l'indication du journal.
  const err = refuse(sans, { type: "retour", source: "produit", detail: "t2245" });
  if (!err.includes("hors-run.jsonl")) throw new Error("le refus d'une première entrée `retour` doit pointer le journal hors run : " + err.slice(0, 300));
  // Vert.
  run(ledger, ["append", hr, JSON.stringify({ type: "retour", source: "produit", detail: "premier" })]);
  run(ledger, ["append", hr, JSON.stringify({ type: "demande_humain", texte: "mot pour mot" })]);
  const l = lignesDe(hr);
  if (l.length !== 2 || l[0].seq !== 1 || l[1].seq !== 2 || !l.every((x) => x.hors_run === true)) throw new Error("seq 1, 2 et hors_run:true attendus : " + JSON.stringify(l));
  if (!run(ledger, ["verify", hr]).includes("[PASS]")) throw new Error("un journal hors run intègre doit passer verify sans run_open");
  // Le journal hors run ne porte que les quatre types hors run.
  refuse(hr, { type: "oracles_verdict", oracle: "x", verdict: "PASS" });
  refuse(hr, { type: "run_open", substrat: "x" });
  // Et la même première entrée hors d'un journal hors run reste un FAIL de verify : la règle R-42 n'est pas assouplie.
  const lf = join(dossier, "ledger-sans-run-open.jsonl");
  ecrireBrut(lf, [{ seq: 1, ts: "2026-01-01T10:00:00Z", type: "retour", detail: "x" }]);
  if (!verifyRouge(lf).sortie.includes("run_open")) throw new Error("un ledger de run sans run_open doit rester un FAIL");
});

// TF-2494 : le remède écrit par `append` (après la définition de `refuse`, section TF-2245 ci-dessus).
check("ledger TF-2494 : `anteriorite_ledger` est écrite par `append` (le remède prescrit par R-42, joué de bout en bout) et un saut ancien devient intègre ; sans `avant` lisible ou cause de 20 caractères → refus, rien d'écrit", () => {
  const lf = join(out, "t2494-remede-joue.jsonl");
  ecrireBrut(lf, SAUT_ENTREES);
  verifyRouge(lf);
  const avant = readFileSync(lf, "utf8");
  for (const [payload, motif] of [
    [{ type: "anteriorite_ledger", cause: "lacune de seq du 01/01, antérieure à la session" }, "`avant` absent"],
    [{ type: "anteriorite_ledger", avant: "pas une date", cause: "lacune de seq du 01/01, antérieure à la session" }, "date ISO lisible"],
    [{ type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z" }, "`cause` absent"],
    [{ type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z", cause: "trop courte" }, "au moins 20"],
  ]) {
    const err = refuse(lf, payload);
    if (!err.includes(motif) || !err.includes("TF-2494")) throw new Error(`le refus doit dire « ${motif} » : ` + err.slice(0, 300));
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("un refus est sans écriture");
  const o = run(ledger, ["append", lf, JSON.stringify({ type: "anteriorite_ledger", avant: "2099-01-01T00:00:00Z", cause: "lacune de seq du 01/01, antérieure à la session qui la révèle" })]);
  if (!o.includes("[OK]") || !o.includes("anteriorite_ledger")) throw new Error("la forme juste doit s'écrire : " + o);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]") || !v.includes("[ANTÉRIORITÉ]")) throw new Error("le saut ancien déclaré par le remède doit passer, imprimé [ANTÉRIORITÉ] : " + v);
});

// TF-2494 : ACCORD avec le juge du pilot — le même fichier est intègre ou rompu pour R-42 (oracle-conformite-projet) comme pour
// `verify` (le défaut de TF-1425 : deux juges, deux verdicts). Quatre fixtures, mêmes verdicts ; pilot absent : non joué, et dit.
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-conformite-projet.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-2494 : accord avec R-42 — oracle-conformite-projet du pilot introuvable (${juge})`);
  else check("ledger TF-2494 : accord avec R-42 du pilot — le saut nu est rompu, le saut rectifié ou antérieur déclaré est intègre, chez les DEUX juges", () => {
    const anteriorite = { seq: 7, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant: "2026-01-01T12:00:00Z", cause: "lacune de seq du 01/01, antérieure à la session qui la révèle" };
    const cas = [
      ["nu", SAUT_ENTREES, false],
      ["rectifié", [...SAUT_ENTREES, RECTIF_SAUT(7, "2026-01-01T11:00:00Z")], true],
      ["antériorité", [...SAUT_ENTREES, anteriorite], true],
      ["antériorité trop tôt (`avant` égal au ts du saut)", [...SAUT_ENTREES, { ...anteriorite, avant: "2026-01-01T11:00:00Z" }], false],
    ];
    // DIVERGENCE CONNUE, volontairement hors de ce test : une rectification dont `ts_consigne` ne colle PAS à l'entrée visée
    // (ici 11:30 au lieu de 11:00) est un écart pour `verify` (TF-1425 : « ts_consigne doit correspondre EXACTEMENT »), que R-42
    // laisse passer — il ne contrôle que l'antériorité de la rectification sur le ts cité (TF-1466). Mesuré le 14/11/2026 pour le
    // saut comme pour la collision ; R-42 est au pilot, hors de ce lot : rapporté, non aligné à la baisse ici (TF-2540, part pilot :
    // R-42 doit vérifier `ts_consigne`). L'AUTRE divergence de TF-2540, l'étendue de l'antériorité, est fermée ici : sept cas d'accord plus bas.
    for (const [nom, entrees, integre] of cas) {
      const racine = mkdtempSync(join(out, "r42-"));
      mkdirSync(join(racine, "forge"));
      const lf = join(racine, "forge", "ledger.jsonl");
      ecrireBrut(lf, entrees);
      let verifyPasse = true;
      try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); } catch { verifyPasse = false; }
      const r = spawnSync(process.execPath, [juge, racine], { encoding: "utf8" });
      const r42 = (JSON.parse(r.stdout || "{}").findings || []).filter((f) => f.regle === "R-42");
      if (!r42.length) throw new Error(`${nom} : R-42 n'a rendu aucun constat : ${(r.stdout || r.stderr || "").slice(0, 200)}`);
      const r42Passe = !r42.some((f) => f.statut === "FAIL");
      if (verifyPasse !== integre || r42Passe !== integre) throw new Error(`${nom} : intègre attendu ${integre}, verify ${verifyPasse}, R-42 ${r42Passe} (${r42.map((f) => f.message).join(" ").slice(0, 200)})`);
    }
  });
}

// --- TF-2540 (14/11/2026) : L'ANTÉRIORITÉ COUVRE AUSSI UNE COLLISION DE SEQ ET UN RECUL D'HORODATAGE, comme R-42 du pilot (TF-1203).
// Le fait (lot fa2, TF-2494) : R-42 couvrait par `anteriorite_ledger` tout écart dont l'horodatage précède `avant`, `verify` seulement le
// saut en avant ; le même ledger était intègre pour R-42 et rompu pour `verify`. Sens rouge : sur l'ancien `verify`, les deux cas « avant »
// ci-dessous échouent ; sens vert : la déclaration couvre, imprimée [ANTÉRIORITÉ] et comptée ; et trois bornes qui restent FAIL — l'entrée
// qui n'est pas STRICTEMENT antérieure à `avant`, un `ts` illisible (sans instant à comparer) et l'écart que rien ne déclare.
const BASE_3 = [
  { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "self-test-anteriorite" },
  { seq: 2, ts: "2026-01-01T10:30:00Z", type: "note", detail: "avant l'écart" },
  { seq: 3, ts: "2026-01-01T11:00:00Z", type: "note", detail: "dernière entrée saine" },
];
const ANTERIORITE_COLLISION = [...BASE_3, { seq: 3, ts: "2026-01-01T11:10:00Z", type: "note", detail: "seq 3 écrit par un second écrivain" }, { seq: 4, ts: "2026-01-01T11:20:00Z", type: "note", detail: "la suite reprend" }];
const ANTERIORITE_RECUL = [...BASE_3, { seq: 4, ts: "2026-01-01T10:45:00Z", type: "note", detail: "horodatage en recul" }];
const ANTERIORITE_ILLISIBLE = [...BASE_3, { seq: 4, ts: "pas-une-date", type: "note", detail: "horodatage illisible" }];
const ANTERIORITE_SEQ = (seq, avant) => ({ seq, ts: "2026-01-02T09:00:00Z", type: "anteriorite_ledger", avant, cause: "écart du 01/01 antérieur à la session qui le révèle" });
const CAS_ANTERIORITE = [
  ["collision nue", ANTERIORITE_COLLISION, false],
  ["collision couverte par une antériorité postérieure à son horodatage", [...ANTERIORITE_COLLISION, ANTERIORITE_SEQ(5, "2026-01-01T12:00:00Z")], true],
  ["collision, `avant` égal à son horodatage (pas STRICTEMENT antérieure)", [...ANTERIORITE_COLLISION, ANTERIORITE_SEQ(5, "2026-01-01T11:10:00Z")], false],
  ["recul nu", ANTERIORITE_RECUL, false],
  ["recul couvert par une antériorité postérieure à son horodatage", [...ANTERIORITE_RECUL, ANTERIORITE_SEQ(5, "2026-01-01T12:00:00Z")], true],
  ["recul, `avant` égal à son horodatage", [...ANTERIORITE_RECUL, ANTERIORITE_SEQ(5, "2026-01-01T10:45:00Z")], false],
  ["horodatage illisible, même sous une antériorité lointaine (aucun instant à comparer)", [...ANTERIORITE_ILLISIBLE, ANTERIORITE_SEQ(5, "2099-01-01T00:00:00Z")], false],
];
check("ledger TF-2540 : l'antériorité déclarée couvre une collision de seq et un recul d'horodatage antérieurs à `avant`, et ne couvre ni l'égalité, ni un `ts` illisible, ni un écart nu", () => {
  for (const [nom, entrees, integre] of CAS_ANTERIORITE) {
    const lf = join(out, "t2540-" + nom.replace(/[^a-z]+/gi, "-").slice(0, 40) + ".jsonl");
    ecrireBrut(lf, entrees);
    let sortie = "", passe = true;
    try { sortie = execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); } catch (e) { passe = false; sortie = String(e.stdout || "") + String(e.stderr || ""); }
    if (passe !== integre) throw new Error(`${nom} : intègre attendu ${integre}, verify ${passe} — ${sortie.slice(0, 300)}`);
    if (integre) {
      if (!sortie.includes("[ANTÉRIORITÉ]") || !/1 écart\(s\) de seq en collision ou d'horodatage ANTÉRIEUR\(S\)/.test(sortie)) throw new Error(`${nom} : l'écart couvert doit s'imprimer [ANTÉRIORITÉ] et se compter au verdict — ${sortie.slice(0, 400)}`);
    }
  }
});
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-conformite-projet.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-2540 : accord avec R-42 — oracle-conformite-projet du pilot introuvable (${juge})`);
  else {
    // Les deux juges lisent le MÊME fichier : `verify` (ce script) et R-42 (oracle-conformite-projet du pilot). Même verdict, ou l'accord est rompu.
    const accord = (cas) => {
      for (const [nom, entrees, integre] of cas) {
        const racine = mkdtempSync(join(out, "r42a-"));
        mkdirSync(join(racine, "forge"));
        const lf = join(racine, "forge", "ledger.jsonl");
        ecrireBrut(lf, entrees);
        let verifyPasse = true;
        try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); } catch { verifyPasse = false; }
        const r = spawnSync(process.execPath, [juge, racine], { encoding: "utf8" });
        const r42 = (JSON.parse(r.stdout || "{}").findings || []).filter((f) => f.regle === "R-42");
        if (!r42.length) throw new Error(`${nom} : R-42 n'a rendu aucun constat : ${(r.stdout || r.stderr || "").slice(0, 200)}`);
        const r42Passe = !r42.some((f) => f.statut === "FAIL");
        if (verifyPasse !== integre || r42Passe !== integre) throw new Error(`${nom} : intègre attendu ${integre}, verify ${verifyPasse}, R-42 ${r42Passe} (${r42.map((f) => f.message).join(" ").slice(0, 200)})`);
      }
    };
    check("ledger TF-2540 : ACCORD avec R-42 du pilot — mêmes verdicts, chez les deux juges, sur les sept cas d'antériorité (collision, recul, égalité, illisible)", () => accord(CAS_ANTERIORITE));
    // L'AUTRE divergence de TF-2540 : une rectification dont `ts_consigne` ne colle pas à l'entrée visée. `verify` l'exige depuis TF-1425 ; R-42 la
    // laissait passer jusqu'à TF-2540 (part pilot) : ce cas d'accord est rouge contre un pilot dont R-42 ne vérifie pas `ts_consigne`.
    const rectifTs = (seq, tsConsigne, parSeq) => ({ seq: parSeq, ts: "2026-01-02T09:00:00Z", type: "rectification_horodatage", entrees: [{ seq, ts_consigne: tsConsigne, ts_reel_estime: tsConsigne, cause: "heure de l'action et non de consignation" }] });
    check("ledger TF-2540 : ACCORD avec R-42 du pilot sur `ts_consigne` — la déclaration qui colle à l'entrée visée couvre, celle qui diverge ne couvre rien, chez les deux juges (saut, collision, recul)", () => accord([
      ["saut, ts_consigne exact", [...SAUT_ENTREES, RECTIF_SAUT(7, "2026-01-01T11:00:00Z")], true],
      ["saut, ts_consigne qui diverge", [...SAUT_ENTREES, RECTIF_SAUT(7, "2026-01-01T11:30:00Z")], false],
      ["collision, ts_consigne exact", [...ANTERIORITE_COLLISION, rectifTs(3, "2026-01-01T11:10:00Z", 5)], true],
      ["collision, ts_consigne qui diverge", [...ANTERIORITE_COLLISION, rectifTs(3, "2026-01-01T11:05:00Z", 5)], false],
      ["recul, ts_consigne exact", [...ANTERIORITE_RECUL, rectifTs(4, "2026-01-01T10:45:00Z", 5)], true],
      ["recul, ts_consigne qui diverge", [...ANTERIORITE_RECUL, rectifTs(4, "2026-01-01T10:50:00Z", 5)], false],
    ]));
  }
}

// --- TF-2573 (15/11/2026) : LES FORMES DE `ts_reel_estime`, UN CAS D'ACCORD PAR FORME (part forge-agents ; part pilot : R-42 d'oracle-conformite-projet).
// Le fait (lot ph, seconde campagne du 14/11) : R-42 couvrait une rectification avec `ts_consigne` OU `ts_reel_estime` (TF-1466) ; `verify` tient depuis TF-1425
// les quatre champs de la déclaration pour DUS (`CHAMPS_RECTIFICATION`) et une déclaration incomplète pour sans effet. Mesuré le 15/11/2026 sur 14 formes, une
// collision de seq déclarée par une rectification : `verify` rend FAIL sur 6 (champ absent, null, vide ou fait d'espaces, `ts_consigne` absent), R-42 du pilot
// PASS sur 6 d'entre elles. Le verdict de `verify` est la cible : les quatre champs sont ce qui rend une rectification vérifiable, et R-42 s'y aligne (lot pb) — `verify`
// ne change donc pas, ses cas d'accord s'écrivent. Une valeur PRÉSENTE mais illisible (« vers midi », un nombre, une date sans heure) passe chez les deux juges : ni l'un ni l'autre
// ne lit `ts_reel_estime`, constat rapporté, non corrigé ici. TF-2587 (même jour) le corrige : `verify` refuse désormais ces trois formes (voir plus bas), pour une
// rectification écrite à partir du 15/11/2026 ; la rectification de ces fixtures porte donc un `ts` du 15/11/2026.
const TS_CONSIGNE_2573 = "2026-01-01T11:10:00Z";
const CAUSE_2573 = "heure de l'action et non de consignation";
const declTs2573 = (extra, base = { seq: 3, ts_consigne: TS_CONSIGNE_2573, cause: CAUSE_2573 }) => ({ ...base, ...extra });
// [forme, déclaration, intègre ?, champ(s) que le refus doit nommer]
const FORMES_TS_REEL = [
  ["ISO UTC postérieur à ts_consigne", declTs2573({ ts_reel_estime: "2026-01-01T12:30:00Z" }), true, []],
  ["ISO avec décalage +02:00 (même instant que ts_consigne)", declTs2573({ ts_reel_estime: "2026-01-01T13:10:00+02:00" }), true, []],
  ["ISO antérieur à ts_consigne", declTs2573({ ts_reel_estime: "2026-01-01T09:00:00Z" }), true, []],
  ["ISO postérieur à la rectification elle-même", declTs2573({ ts_reel_estime: "2026-03-01T09:00:00Z" }), true, []],
  ["absent", declTs2573({}), false, ["ts_reel_estime"]],
  ["chaîne vide", declTs2573({ ts_reel_estime: "" }), false, ["ts_reel_estime"]],
  ["blancs seuls", declTs2573({ ts_reel_estime: "   " }), false, ["ts_reel_estime"]],
  ["null", declTs2573({ ts_reel_estime: null }), false, ["ts_reel_estime"]],
  ["texte illisible (TF-2587 : présent mais pas un instant, refusé)", declTs2573({ ts_reel_estime: "vers midi" }), false, ["ts_reel_estime"]],
  ["nombre", declTs2573({ ts_reel_estime: 1767266400000 }), false, ["ts_reel_estime"]],
  ["date sans heure", declTs2573({ ts_reel_estime: "2026-01-01" }), false, ["ts_reel_estime"]],
  ["ts_consigne absent, ts_reel_estime ISO exact", { seq: 3, ts_reel_estime: TS_CONSIGNE_2573, cause: CAUSE_2573 }, false, ["ts_consigne"]],
  ["ts_consigne absent, ts_reel_estime illisible", { seq: 3, ts_reel_estime: "vers midi", cause: CAUSE_2573 }, false, ["ts_consigne"]],
  ["ts_consigne et ts_reel_estime absents", { seq: 3, cause: CAUSE_2573 }, false, ["ts_consigne", "ts_reel_estime"]],
];
const TS_RECTIF_2587 = "2026-11-15T09:00:00Z";   // TF-2587 : après la naissance de la lisibilité de `ts_reel_estime` (15/11/2026)
const entreesForme2573 = (d, tsRectif = TS_RECTIF_2587) => [...ANTERIORITE_COLLISION, { seq: 5, ts: tsRectif, type: "rectification_horodatage", entrees: [d] }];
const verifierForme2573 = (script, nom, d) => {
  const lf = join(out, "t2573-" + nom.replace(/[^a-z]+/gi, "-").slice(0, 40) + ".jsonl");
  ecrireBrut(lf, entreesForme2573(d));
  try { execFileSync("node", [script, "verify", lf], { encoding: "utf8", stdio: "pipe" }); return { passe: true, sortie: "" }; }
  catch (e) { return { passe: false, sortie: String(e.stdout || "") + String(e.stderr || "") }; }
};
check("ledger TF-2573 : `verify` juge chaque forme de `ts_reel_estime` — les quatre champs dus font la déclaration, une valeur présente couvre, un champ absent, null, vide ou fait d'espaces ne couvre rien et est nommé", () => {
  for (const [nom, d, integre, nommes] of FORMES_TS_REEL) {
    const { passe, sortie } = verifierForme2573(ledger, nom, d);
    if (passe !== integre) throw new Error(`${nom} : intègre attendu ${integre}, verify ${passe} — ${sortie.slice(0, 300)}`);
    if (!integre) {
      if (!sortie.includes("déclaration incomplète")) throw new Error(`${nom} : le refus doit dire « déclaration incomplète » — ${sortie.slice(0, 300)}`);
      for (const c of nommes) if (!sortie.includes("`" + c + "`")) throw new Error(`${nom} : le refus doit nommer le champ \`${c}\` — ${sortie.slice(0, 300)}`);
    }
  }
});
check("ledger TF-2573 (sens rouge) : un `verify` qui ne tiendrait plus `ts_reel_estime` pour dû (la lecture de R-42 avant TF-2573) rend PASS sur absent, vide, blancs et null — les cas ci-dessus discriminent", () => {
  const source = readFileSync(ledger, "utf8");
  const ligne = 'const CHAMPS_RECTIFICATION = ["seq", "ts_consigne", "ts_reel_estime", "cause"];';
  if (!source.includes(ligne)) throw new Error("la constante CHAMPS_RECTIFICATION a changé : adapter le mutant de ce cas");
  const dossier = mkdtempSync(join(out, "t2573-mutant-"));
  const mutant = join(dossier, "ledger.mjs");
  // TF-2587 : `tsReelLisible` refuse aussi l'absent ; l'ancien `verify` (avant TF-2573) n'avait NI le champ dû NI cette lisibilité.
  const ligneLisible = source.split("\n").find((l) => l.startsWith("const tsReelLisible = "));
  if (!ligneLisible) throw new Error("tsReelLisible a changé : adapter le mutant de ce cas");
  writeFileSync(mutant, source.replace(ligne, 'const CHAMPS_RECTIFICATION = ["seq", "ts_consigne", "cause"];').replace(ligneLisible, "const tsReelLisible = () => true;"), "utf8");
  for (const nom of ["absent", "chaîne vide", "blancs seuls", "null"]) {
    const [, d] = FORMES_TS_REEL.find(([n]) => n === nom);
    if (!verifierForme2573(mutant, nom + " (mutant)", d).passe) throw new Error(`${nom} : le mutant (sans ts_reel_estime dû) devait rendre PASS, sinon le cas ne discrimine rien`);
  }
});
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-conformite-projet.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-2573 : accord avec R-42 — oracle-conformite-projet du pilot introuvable (${juge})`);
  else check("ledger TF-2573 : ACCORD avec R-42 du pilot — mêmes verdicts, chez les deux juges, sur les 14 formes de `ts_reel_estime`, les divergences de TF-2587 tolérées et nommées tant que le lot pc n'est pas fusionné", () => {
    // Les six formes de TF-2573 (absent, chaîne vide, blancs seuls, null, ts_consigne absent ×2) s'accordent depuis la fusion du lot pb au
    // pilot (e7d8e261, 15/11/2026). TF-2587 (part forge-agents) ajoute trois formes que `verify` refuse et que R-42 du pilot passe encore
    // tant que sa part (lot pc) n'est pas fusionnée : tolérées ET nommées ici, la liste se vide à la fusion (le cas le dit alors).
    // Vidée le 15/11/2026 à la fusion du lot pc au pilot (85153344) : R-42 tient ts_reel_estime pour un instant, comme verify.
    const DIVERGENCES_R42_AVANT_TF2587 = new Set([]);
    const tolerees = [], accordees = [];
    for (const [nom, d, integre] of FORMES_TS_REEL) {
      const racine = mkdtempSync(join(out, "r42t-"));
      mkdirSync(join(racine, "forge"));
      const lf = join(racine, "forge", "ledger.jsonl");
      ecrireBrut(lf, entreesForme2573(d));
      let verifyPasse = true;
      try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); } catch { verifyPasse = false; }
      const r = spawnSync(process.execPath, [juge, racine], { encoding: "utf8" });
      const r42 = (JSON.parse(r.stdout || "{}").findings || []).filter((f) => f.regle === "R-42");
      if (!r42.length) throw new Error(`${nom} : R-42 n'a rendu aucun constat : ${(r.stdout || r.stderr || "").slice(0, 200)}`);
      const r42Passe = !r42.some((f) => f.statut === "FAIL");
      if (verifyPasse !== integre) throw new Error(`${nom} : intègre attendu ${integre}, verify ${verifyPasse}`);
      if (r42Passe === integre) { if (DIVERGENCES_R42_AVANT_TF2587.has(nom)) accordees.push(nom); continue; }
      if (!DIVERGENCES_R42_AVANT_TF2587.has(nom)) throw new Error(`${nom} : intègre attendu ${integre}, verify ${verifyPasse}, R-42 ${r42Passe} (${r42.map((f) => f.message).join(" ").slice(0, 200)})`);
      tolerees.push(nom);
    }
    if (tolerees.length) console.log(`  [DIVERGENCE PILOTE] TF-2587 : R-42 du pilot rend encore PASS là où \`verify\` rend FAIL, ${tolerees.length} forme(s) sur ${FORMES_TS_REEL.length} (lot pc) : ${tolerees.join(" · ")}`);
    if (accordees.length) console.log(`  [ACCORD ATTEINT] TF-2587 : ${accordees.length} forme(s) listées comme divergentes s'accordent désormais — retirer de DIVERGENCES_R42_AVANT_TF2587 : ${accordees.join(" · ")}`);
  });
}

// --- TF-2586 (15/11/2026) : `append` REFUSE AVANT ÉCRITURE UNE RECTIFICATION D'HORODATAGE INOPÉRANTE. Le fait (lot pb, troisième campagne du 15/11) :
// depuis TF-2573, R-42 du pilot et `verify` exigent les quatre champs d'une déclaration (`seq`, `ts_consigne`, `ts_reel_estime`, `cause`) ; `append`
// écrivait une `rectification_horodatage` sans `entrees`, ou sans cause, ou sans `ts_reel_estime`, que les deux juges tiennent pour sans effet : elle
// restait pour toujours dans un journal en ajout seul. Sens rouge : sur l'ancien `append`, les seize cas ci-dessous sont ÉCRITS (exit 0) — le mutant
// du dernier cas rejoue cet ancien comportement ; sens vert : refus nommé, exit 1, octets du ledger identiques, aucun verrou, et la forme complète, celle que le refus
// prescrit, s'écrit et rend `verify` PASS avec la collision [RECTIFIÉ]. `--essai` joue la même garde.
const lancer2586 = (...args) => spawnSync(process.execPath, [ledger, ...args], { encoding: "utf8" });   // `lancer` (TF-2549) est défini plus bas
const DECL_2586 = { seq: 3, ts_consigne: TS_CONSIGNE_2573, ts_reel_estime: "2026-01-01T12:30:00Z", cause: CAUSE_2573 };
const sansChamp2586 = (champ) => { const { [champ]: _, ...reste } = DECL_2586; return reste; };
const RECTIF_2586 = (entrees) => ({ type: "rectification_horodatage", entrees });
const RECTIFS_INOPERANTES_2586 = [
  ["sans `entrees`", { type: "rectification_horodatage", cause: "x" }, ["`entrees` absent ou vide"]],
  ["`entrees` vide", RECTIF_2586([]), ["`entrees` absent ou vide"]],
  ["`entrees` qui n'est pas une liste", RECTIF_2586("seq 3"), ["`entrees` absent ou vide"]],
  ["déclaration nulle", RECTIF_2586([null]), ["entrees[0]", "déclaration incomplète"]],
  ["sans `cause`", RECTIF_2586([sansChamp2586("cause")]), ["`cause`"]],
  ["`cause` faite d'espaces", RECTIF_2586([{ ...DECL_2586, cause: "  " }]), ["`cause`"]],
  ["sans `ts_reel_estime`", RECTIF_2586([sansChamp2586("ts_reel_estime")]), ["`ts_reel_estime`"]],
  ["sans `ts_consigne`", RECTIF_2586([sansChamp2586("ts_consigne")]), ["`ts_consigne`"]],
  ["sans `seq`", RECTIF_2586([sansChamp2586("seq")]), ["`seq`"]],
  ["`seq` décimal", RECTIF_2586([{ ...DECL_2586, seq: 3.5 }]), ["`seq` déclaré invalide"]],
  ["`seq` écrit en chaîne", RECTIF_2586([{ ...DECL_2586, seq: "3" }]), ["`seq` déclaré invalide"]],
  ["`seq` nul", RECTIF_2586([{ ...DECL_2586, seq: 0 }]), ["`seq` déclaré invalide"]],
  ["`ts_reel_estime` en texte libre", RECTIF_2586([{ ...DECL_2586, ts_reel_estime: "vers midi" }]), ["`ts_reel_estime` illisible"]],
  ["`ts_reel_estime` en nombre", RECTIF_2586([{ ...DECL_2586, ts_reel_estime: 1767266400000 }]), ["`ts_reel_estime` illisible"]],
  ["`ts_reel_estime` en date sans heure", RECTIF_2586([{ ...DECL_2586, ts_reel_estime: "2026-01-01" }]), ["`ts_reel_estime` illisible"]],
  ["une bonne déclaration suivie d'une fautive", RECTIF_2586([DECL_2586, sansChamp2586("cause")]), ["entrees[1]", "`cause`"]],
];
const ledgerCollision2586 = (nom) => { const lf = join(out, nom); ecrireBrut(lf, ANTERIORITE_COLLISION); return lf; };
check("ledger TF-2586 (rouge) : `append` REFUSE une rectification sans `entrees`, sans l'un de ses quatre champs, au `seq` invalide ou au `ts_reel_estime` illisible — refus nommé, exit 1, ledger intact, aussi sous `--essai`", () => {
  const lf = ledgerCollision2586("t2586-refus.jsonl");
  const avant = readFileSync(lf, "utf8");
  for (const [nom, payload, attendus] of RECTIFS_INOPERANTES_2586) {
    for (const args of [["append", lf, JSON.stringify(payload)], ["append", lf, JSON.stringify(payload), "--essai"]]) {
      const r = lancer2586(...args);
      if (r.status !== 1) throw new Error(`${nom} (${args.length > 3 ? "--essai" : "écriture"}) : exit 1 attendu, ${r.status} — ${r.stdout.slice(0, 200)}${r.stderr.slice(0, 200)}`);
      if (!r.stderr.includes("TF-2586")) throw new Error(`${nom} : le refus doit citer TF-2586 — ${r.stderr.slice(0, 300)}`);
      for (const a of attendus) if (!r.stderr.includes(a)) throw new Error(`${nom} : le refus doit dire « ${a} » — ${r.stderr.slice(0, 400)}`);
    }
    if (readFileSync(lf, "utf8") !== avant) throw new Error(`${nom} : un refus ne change pas un octet du ledger`);
    if (existsSync(lf + ".lock")) throw new Error(`${nom} : un refus ne laisse aucun verrou`);
  }
});
check("ledger TF-2586 (vert) : la rectification complète — celle que le refus prescrit — s'écrit, sous `--essai` elle n'écrit rien, et `verify` rend PASS avec la collision [RECTIFIÉ]", () => {
  const lf = ledgerCollision2586("t2586-vert.jsonl");
  const avant = readFileSync(lf, "utf8");
  const essai = lancer2586("append", lf, JSON.stringify(RECTIF_2586([DECL_2586])), "--essai");
  if (essai.status !== 0 || readFileSync(lf, "utf8") !== avant) throw new Error("l'essai de la forme complète rend 0 et n'écrit rien : " + essai.stderr.slice(0, 200));
  const r = lancer2586("append", lf, JSON.stringify(RECTIF_2586([DECL_2586])));
  if (r.status !== 0 || !r.stdout.includes("[OK]")) throw new Error("la forme complète doit s'écrire : " + r.stdout.slice(0, 200) + r.stderr.slice(0, 300));
  const v = lancer2586("verify", lf);
  if (v.status !== 0 || !v.stdout.includes("[PASS]") || !v.stdout.includes("[RECTIFIÉ]")) throw new Error("verify doit rendre PASS avec la collision [RECTIFIÉ] : " + v.stdout.slice(0, 400) + v.stderr.slice(0, 300));
});
check("ledger TF-2586 (sens rouge) : sans la garde de `append`, les seize rectifications inopérantes sont ÉCRITES — les cas ci-dessus discriminent", () => {
  const source = readFileSync(ledger, "utf8");
  const ligne = "if (obj.type === TYPE_RECTIFICATION) {\n    const fautes = [];";
  if (!source.includes(ligne)) throw new Error("la garde de append a changé : adapter le mutant de ce cas");
  const dossier = mkdtempSync(join(out, "t2586-mutant-"));
  const mutant = join(dossier, "ledger.mjs");
  writeFileSync(mutant, source.replace(ligne, "if (false && obj.type === TYPE_RECTIFICATION) {\n    const fautes = [];"), "utf8");
  for (const [nom, payload] of RECTIFS_INOPERANTES_2586) {
    const lf = ledgerCollision2586("t2586-mutant-" + RECTIFS_INOPERANTES_2586.findIndex(([n]) => n === nom) + ".jsonl");
    const r = spawnSync(process.execPath, [mutant, "append", lf, JSON.stringify(payload)], { encoding: "utf8" });
    // `entrees` absent ou non liste : sans la garde, l'entrée est écrite (hors « aucun contenu » : `cause` porte le contenu du premier cas).
    if (r.status !== 0) throw new Error(`${nom} : le mutant (sans garde) devait ÉCRIRE, sinon le cas ne discrimine rien — exit ${r.status} ${r.stderr.slice(0, 200)}`);
  }
});

// --- TF-2587 (15/11/2026) : LES FORMES QUE R-42 ET `verify` JUGEAIENT DIFFÉREMMENT, ET LA VALEUR DE `ts_reel_estime` QUE PERSONNE NE LISAIT (part forge-agents ;
// part pilot : R-42 d'oracle-conformite-projet, lot pc). Lu au code par le lot pb : cause absente (R-42 écrit « cause non dite », `verify` refuse), `seq` non entier ou
// inférieur à 1 ; mesuré par le lot ag : « vers midi », un nombre et « 2026-01-01 » passaient chez les deux. `verify` refuse déjà les deux premières ; il refuse
// désormais la troisième, pour une rectification écrite à partir du 15/11/2026 (naissance de la règle : jamais mettre en échec un ledger existant, TF-1401 —
// chez un produit (relevé au ledger de ce produit le 15/11/2026), quatre déclarations d'octobre 2026 portent « inconnu, antérieur à 2026-10-02T05:36:52.000Z »). Les cas d'accord avec R-42 s'étendent à ces formes ;
// la divergence tolérée est nommée, et le cas dit quand elle se ferme.
const ISO_2587 = "2026-01-01T12:30:00Z";
const INCONNU_2587 = "inconnu, antérieur à 2026-10-02T05:36:52.000Z";
// [forme, déclaration, ce que le refus doit dire]
const FORMES_DECLARATION_2587 = [
  ["cause absente", { seq: 3, ts_consigne: TS_CONSIGNE_2573, ts_reel_estime: ISO_2587 }, "`cause`"],
  ["cause faite d'espaces", { ...DECL_2586, cause: "   " }, "`cause`"],
  ["cause null", { ...DECL_2586, cause: null }, "`cause`"],
  ["seq écrit en chaîne", { ...DECL_2586, seq: "3" }, "`seq` déclaré invalide"],
  ["seq décimal", { ...DECL_2586, seq: 3.5 }, "`seq` déclaré invalide"],
  ["seq nul", { ...DECL_2586, seq: 0 }, "`seq` déclaré invalide"],
  ["seq négatif", { ...DECL_2586, seq: -1 }, "`seq` déclaré invalide"],
  ["ts_reel_estime « inconnu, antérieur à … » (honnête, mais pas un instant)", { ...DECL_2586, ts_reel_estime: INCONNU_2587 }, "`ts_reel_estime` illisible"],
];
check("ledger TF-2587 : `verify` refuse cause absente, `seq` non entier ou inférieur à 1, et un `ts_reel_estime` qui n'est pas un instant, chacun nommé ; la forme complète passe", () => {
  for (const [nom, d, dit] of FORMES_DECLARATION_2587) {
    const { passe, sortie } = verifierForme2573(ledger, nom, d);
    if (passe) throw new Error(`${nom} : verify devait refuser`);
    if (!sortie.includes(dit)) throw new Error(`${nom} : le refus doit dire « ${dit} » — ${sortie.slice(0, 400)}`);
  }
  const vert = verifierForme2573(ledger, "forme complete", DECL_2586);
  if (!vert.passe) throw new Error("la forme complète doit passer : " + vert.sortie.slice(0, 300));
});
check("ledger TF-2587 (naissance) : une rectification écrite AVANT le 15/11/2026 n'est pas jugée sur la lisibilité de `ts_reel_estime` — imprimée [ANTÉRIEUR], PASS ; la même forme écrite après est refusée", () => {
  for (const ts of ["vers midi", 1767266400000, "2026-01-01", INCONNU_2587]) {
    const d = { ...DECL_2586, ts_reel_estime: ts };
    const lf = join(out, "t2587-anterieur-" + String(ts).replace(/[^a-z0-9]+/gi, "-").slice(0, 20) + ".jsonl");
    ecrireBrut(lf, entreesForme2573(d, "2026-10-02T09:00:00Z"));
    const r = lancer2586("verify", lf);
    if (r.status !== 0 || !r.stdout.includes("[ANTÉRIEUR] ts_reel_estime")) throw new Error(`${JSON.stringify(ts)} : écrit avant la règle, il doit passer et se dire [ANTÉRIEUR] — exit ${r.status} ${r.stdout.slice(0, 300)}${r.stderr.slice(0, 300)}`);
    if (verifierForme2573(ledger, "apres " + String(ts), d).passe) throw new Error(`${JSON.stringify(ts)} : écrit après la règle, il doit être refusé`);
  }
});
check("ledger TF-2587 (sens rouge) : un `verify` pour qui toute valeur de `ts_reel_estime` est lisible (l'ancien comportement) rend PASS sur « vers midi », un nombre, une date sans heure et « inconnu, antérieur à … » — les cas discriminent", () => {
  const source = readFileSync(ledger, "utf8");
  const ligne = source.split("\n").find((l) => l.startsWith("const tsReelLisible = "));
  if (!ligne) throw new Error("tsReelLisible a changé : adapter le mutant de ce cas");
  const dossier = mkdtempSync(join(out, "t2587-mutant-"));
  const mutant = join(dossier, "ledger.mjs");
  writeFileSync(mutant, source.replace(ligne, "const tsReelLisible = () => true;"), "utf8");
  for (const ts of ["vers midi", 1767266400000, "2026-01-01", INCONNU_2587]) {
    if (!verifierForme2573(mutant, "mutant " + String(ts), { ...DECL_2586, ts_reel_estime: ts }).passe) throw new Error(`${JSON.stringify(ts)} : le mutant devait rendre PASS`);
  }
});
{
  const juge = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "oracle-conformite-projet.mjs");
  if (!existsSync(juge)) console.log(`  [NON JOUÉ] ledger TF-2587 : accord avec R-42 — oracle-conformite-projet du pilot introuvable (${juge})`);
  else check("ledger TF-2587 : ACCORD avec R-42 du pilot sur cause absente, `seq` non entier ou nul, et ts_reel_estime « inconnu » — mêmes verdicts, divergences tolérées et nommées tant que le lot pc n'est pas fusionné", () => {
    // Mesuré le 15/11/2026 sur le pilot d'avant le lot pc : R-42 PASSE ces cinq formes, `verify` les refuse. Les autres s'accordent déjà (la collision reste non couverte).
    // Vidée le 15/11/2026 à la fusion du lot pc au pilot (85153344) : R-42 refuse cause absente, blanche ou nulle et seq non entier, comme verify.
    const DIVERGENCES_R42_AVANT_TF2587_FORMES = new Set([]);
    const tolerees = [], accordees = [];
    for (const [nom, d] of FORMES_DECLARATION_2587) {
      const racine = mkdtempSync(join(out, "r42d-"));
      mkdirSync(join(racine, "forge"));
      const lf = join(racine, "forge", "ledger.jsonl");
      ecrireBrut(lf, entreesForme2573(d));
      let verifyPasse = true;
      try { execFileSync("node", [ledger, "verify", lf], { encoding: "utf8", stdio: "pipe" }); } catch { verifyPasse = false; }
      const r = spawnSync(process.execPath, [juge, racine], { encoding: "utf8" });
      const r42 = (JSON.parse(r.stdout || "{}").findings || []).filter((f) => f.regle === "R-42");
      if (!r42.length) throw new Error(`${nom} : R-42 n'a rendu aucun constat : ${(r.stdout || r.stderr || "").slice(0, 200)}`);
      const r42Passe = !r42.some((f) => f.statut === "FAIL");
      if (verifyPasse) throw new Error(`${nom} : verify devait refuser`);
      if (!r42Passe) { if (DIVERGENCES_R42_AVANT_TF2587_FORMES.has(nom)) accordees.push(nom); continue; }
      if (!DIVERGENCES_R42_AVANT_TF2587_FORMES.has(nom)) throw new Error(`${nom} : verify refuse, R-42 passe, et la divergence n'est pas tolérée (${r42.map((f) => f.message).join(" ").slice(0, 200)})`);
      tolerees.push(nom);
    }
    if (tolerees.length) console.log(`  [DIVERGENCE PILOTE] TF-2587 : R-42 du pilot rend encore PASS là où \`verify\` rend FAIL, ${tolerees.length} forme(s) sur ${FORMES_DECLARATION_2587.length} (lot pc) : ${tolerees.join(" · ")}`);
    if (accordees.length) console.log(`  [ACCORD ATTEINT] TF-2587 : ${accordees.length} forme(s) listées comme divergentes s'accordent désormais — retirer de DIVERGENCES_R42_AVANT_TF2587_FORMES : ${accordees.join(" · ")}`);
  });
}

// --- TF-2527 (14/11/2026) : `decision_retiree`, le type que `oracles/lib-decisions.mjs` du pilot lit depuis TF-2415 (décision posée, puis
// retirée : elle n'est plus rappelée comme ouverte). Ni `gabarits/ledger.py` ni ce script ne l'acceptaient à l'écriture : une retraite
// s'écrivait en `reponse_humain --decision D-M --remplace D-N`. Sens rouge : l'ancien écrivain refuse le type (« type inconnu ») ; sens vert :
// une décision nommée au format D-N et une cause de 20 caractères au moins s'écrivent, sous chacun des trois champs que lib-decisions lit.
const CAUSE_RETRAIT = "la question ne se pose plus depuis ce lot";
check("ledger TF-2527 (vert) : `decision_retiree` s'écrit quand elle nomme la décision (`decision`, `decisions` ou `decisions_retirees`, chaîne ou liste) et sa cause", () => {
  const lf = join(out, "t2527-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2527" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "decision_retiree", decision: "D-12", cause: CAUSE_RETRAIT })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "decision_retiree", decisions: ["D-13", "d-14"], cause: CAUSE_RETRAIT })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "decision_retiree", decisions_retirees: "D-15", cause: CAUSE_RETRAIT })]);
  if (lignesDe(lf).filter((e) => e.type === "decision_retiree").length !== 3) throw new Error("3 entrées decision_retiree attendues");
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre : le type est au vocabulaire");
});
check("ledger TF-2527 (rouge) : sans décision nommée au format D-N, ou sans cause de 20 caractères, l'écriture est refusée et rien n'est écrit", () => {
  const lf = join(out, "t2527-rouge.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2527" })]);
  for (const [libelle, payload, motif] of [
    ["aucune décision", { type: "decision_retiree", cause: CAUSE_RETRAIT }, "doit nommer"],
    ["décision au mauvais format", { type: "decision_retiree", decision: "12", cause: CAUSE_RETRAIT }, "doit nommer"],
    ["liste dont un élément n'est pas une décision", { type: "decision_retiree", decisions: ["D-12", "bientôt"], cause: CAUSE_RETRAIT }, "doit nommer"],
    ["cause absente", { type: "decision_retiree", decision: "D-12" }, "doit dire pourquoi"],
    ["cause de 19 caractères", { type: "decision_retiree", decision: "D-12", cause: "x".repeat(19) }, "doit dire pourquoi"],
    ["cause qui n'est pas une chaîne", { type: "decision_retiree", decision: "D-12", cause: 12345678901234567890 }, "doit dire pourquoi"],
  ]) {
    const err = refuse(lf, payload);
    if (!err.includes("TF-2527") || !err.includes(motif)) throw new Error(`${libelle} : le refus doit nommer TF-2527 et dire « ${motif} » : ${err.slice(0, 300)}`);
  }
  if (lignesDe(lf).length !== 1) throw new Error("un refus est sans écriture : 1 entrée attendue, " + lignesDe(lf).length);
});
{
  const lib = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "oracles", "lib-decisions.mjs");
  if (!existsSync(lib)) console.log(`  [NON JOUÉ] ledger TF-2527 : accord avec lib-decisions — lib-decisions.mjs du pilot introuvable (${lib})`);
  else await checkAsync("ledger TF-2527 : ACCORD avec lib-decisions du pilot — la décision qu'écrit `decision_retiree` n'est plus rappelée comme ouverte, la même sans la retraite l'est", async () => {
    const m = await import(pathToFileURL(lib).href);
    if (typeof m.decisionsSansReponse !== "function") throw new Error("lib-decisions n'expose pas `decisionsSansReponse`");
    const produit = mkdtempSync(join(out, "t2527-produit-"));
    mkdirSync(join(produit, "forge"));
    const lf = join(produit, "forge", "ledger.jsonl");
    run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2527" })]);
    run(ledger, ["append", lf, JSON.stringify({ type: "question_humain", decisions_posees: { "D-12": "Faut-il garder le lot de la semaine passée ?" } })]);
    const ouvertes = m.decisionsSansReponse(produit).map((d) => d.n).join();
    if (ouvertes !== "D-12") throw new Error("avant la retraite, D-12 doit être rappelée comme ouverte : " + ouvertes);
    run(ledger, ["append", lf, JSON.stringify({ type: "decision_retiree", decision: "D-12", cause: CAUSE_RETRAIT })]);
    const apres = m.decisionsSansReponse(produit).map((d) => d.n).join();
    if (apres !== "") throw new Error("après la retraite écrite par ledger.mjs, D-12 ne doit plus être rappelée : " + apres);
  });
}

// --- TF-2913 (28/11/2026, décision R-58 du pilot) : `rectification_retour` — la rectification d'une valeur d'une entrée `retour` déjà écrite,
// par ajout (un ledger ne se réécrit pas). Champs : `seq_vise` (le seq de l'entrée rectifiée, entier ≥ 1), `champ` (le champ rectifié),
// `valeur` (la valeur juste), `cause`. `gabarits/ledger.py` du pilot l'admet avec les mêmes noms de champs, à l'identique. Sens rouge :
// l'ancien écrivain refuse le type (« type inconnu ») ; sens vert : il s'écrit quand `seq_vise` est numérique et `champ` nommé, et il est
// refusé, sans rien écrire, sans `seq_vise` numérique ou sans `champ`. Le champ `champ` y est un vrai nom de champ : le refus de l'entrée
// amputée (TF-2686) ne le vise plus pour ce type seulement.
check("ledger TF-2913 (vert) : `rectification_retour` s'écrit avec seq_vise numérique, champ, valeur et cause ; ses champs sont relus à l'identique et le ledger reste intègre", () => {
  const lf = join(out, "t2913-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2913" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "retour", lot: "exemple - RETOURS - 20261128a", verdict: "PASS" })]);
  run(ledger, ["append", lf, JSON.stringify({ type: "rectification_retour", seq_vise: 2, champ: "verdict", valeur: "FAIL", cause: "le verdict du lot avait été recopié d'un autre lot" })]);
  const e = lignesDe(lf);
  const r = e[e.length - 1];
  if (r.type !== "rectification_retour" || r.seq_vise !== 2 || r.champ !== "verdict" || r.valeur !== "FAIL" || !r.cause) throw new Error("les champs écrits ne sont pas ceux fournis : " + JSON.stringify(r));
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre : le type est au vocabulaire");
});
check("ledger TF-2913 (rouge) : sans seq_vise numérique ou sans champ, l'écriture est refusée, TF-2913 nommé, et rien n'est écrit", () => {
  const lf = join(out, "t2913-rouge.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2913" })]);
  const ok = { champ: "verdict", valeur: "FAIL", cause: "x" };
  for (const [libelle, payload, motif] of [
    ["sans seq_vise", { type: "rectification_retour", ...ok }, "seq_vise"],
    ["seq_vise en texte", { type: "rectification_retour", seq_vise: "2", ...ok }, "seq_vise"],
    ["seq_vise non entier", { type: "rectification_retour", seq_vise: 1.5, ...ok }, "seq_vise"],
    ["seq_vise nul", { type: "rectification_retour", seq_vise: 0, ...ok }, "seq_vise"],
    ["sans champ", { type: "rectification_retour", seq_vise: 2, valeur: "FAIL", cause: "x" }, "champ"],
    ["champ vide", { type: "rectification_retour", seq_vise: 2, champ: "  ", valeur: "FAIL", cause: "x" }, "champ"],
    ["champ qui n'est pas du texte", { type: "rectification_retour", seq_vise: 2, champ: 7, valeur: "FAIL", cause: "x" }, "champ"],
  ]) {
    const err = refuse(lf, payload);
    if (!err.includes("TF-2913") || !err.includes(`\`${motif}\``)) throw new Error(`${libelle} : le refus doit nommer TF-2913 et \`${motif}\` : ${err.slice(0, 300)}`);
  }
  if (lignesDe(lf).length !== 1) throw new Error("un refus est sans écriture : 1 entrée attendue, " + lignesDe(lf).length);
});
check("ledger TF-2913 : le refus de l'entrée amputée (TF-2686) tient toujours pour les autres types — une clé « champ » reste refusée hors rectification_retour", () => {
  const lf = join(out, "t2913-amputee.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2913" })]);
  const err = refuse(lf, { type: "oracles_verdict", champ: "oracle=x" });
  if (!err.includes("TF-2686")) throw new Error("la clé « champ » doit rester refusée pour oracles_verdict (TF-2686) : " + err.slice(0, 300));
  const err2 = refuse(lf, { type: "retour", champ: "verdict=PASS" });
  if (!err2.includes("TF-2686")) throw new Error("la clé « champ » doit rester refusée pour retour (TF-2686) : " + err2.slice(0, 300));
});
// --- TF-2549 (14/11/2026) : LE MODE D'ESSAI. Le 14/11/2026, un agent vérificateur en lecture seule a joué `oracles_verdict --etape x` « pour
// voir » : l'entrée 84 est entrée au ledger d'un run, et aucun type de rectification ne neutralise une entrée. `--essai` joue tous les
// contrôles de `append` et de `consigner` et n'écrit RIEN — ni journal, ni verrou (il ne prend pas le verrou et ne libère jamais celui d'un
// autre processus). Sens rouge : l'ancien écrivain refuse `--essai` comme argument inconnu (exit 1) ; sens vert : exit 0, entrée montrée,
// fichier identique à l'octet, aucun `.lock`, et la même commande sans `--essai` écrit bien l'entrée montrée.
const lancer = (...args) => spawnSync(process.execPath, [ledger, ...args], { encoding: "utf8" });
check("ledger TF-2549 (vert) : `append --essai` rend 0, montre l'entrée et son seq, ne change pas un octet, ne laisse aucun verrou ; sans `--essai`, la même commande écrit l'entrée montrée", () => {
  const lf = join(out, "t2549-append.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2549" })]);
  const avant = readFileSync(lf, "utf8");
  const payload = JSON.stringify({ type: "oracles_verdict", oracle: "oracle-x", verdict: "PASS", etape: "x" });
  for (const args of [["append", lf, payload, "--essai"], ["append", lf, "--essai", payload]]) {
    const r = lancer(...args);
    if (r.status !== 0) throw new Error(`exit 0 attendu, ${r.status} : ${r.stderr.slice(0, 300)}`);
    // TF-2575 : le canal est celui de ledger.py — l'annonce sur l'erreur standard, l'entrée SEULE sur la sortie standard (une ligne JSON que `JSON.parse` lit telle quelle).
    if (!r.stderr.includes("[ESSAI] rien n'est écrit") || !r.stderr.includes("seq 2") || r.stdout.includes("[ESSAI]")) throw new Error("l'essai doit dire sur l'ERREUR standard qu'il n'écrit rien, avec son seq, et rien de tel sur la sortie : " + r.stderr.slice(0, 300) + " | " + r.stdout.slice(0, 200));
    let montre; try { montre = JSON.parse(r.stdout); } catch { throw new Error("la sortie standard d'un essai doit être l'entrée seule, en JSON : " + r.stdout.slice(0, 300)); }
    if (montre.seq !== 2 || montre.oracle !== "oracle-x") throw new Error("l'entrée montrée doit porter le seq 2 et l'oracle : " + r.stdout.slice(0, 300));
    if (readFileSync(lf, "utf8") !== avant) throw new Error("un essai ne change pas un octet du ledger");
    if (existsSync(lf + ".lock")) throw new Error("un essai ne laisse aucun verrou");
  }
  const reel = lancer("append", lf, payload);
  if (reel.status !== 0 || lignesDe(lf).length !== 2) throw new Error("sans --essai, la même commande écrit : " + reel.stdout + reel.stderr);
  const e = lignesDe(lf)[1];
  if (e.seq !== 2 || e.oracle !== "oracle-x" || e.etape !== "x") throw new Error("l'entrée écrite n'est pas celle que l'essai montrait : " + JSON.stringify(e));
});
check("ledger TF-2549 (rouge) : l'essai joue TOUS les contrôles — type inconnu, `decision_retiree` sans cause, première entrée qui n'est pas run_open : refus, exit 1, ledger absent ou intact", () => {
  const lf = join(out, "t2549-controles.jsonl");
  const absent = lancer("append", lf, JSON.stringify({ type: "oracles_verdict", etape: "x" }), "--essai");
  if (absent.status !== 1 || !absent.stderr.includes("run_open exigé") || existsSync(lf)) throw new Error("sans ledger, une première entrée non run_open est refusée et rien n'est créé : " + absent.stderr.slice(0, 200));
  const ouverture = lancer("append", lf, JSON.stringify({ type: "run_open", substrat: "t2549" }), "--essai");
  if (ouverture.status !== 0 || existsSync(lf)) throw new Error("un run_open en essai ne crée pas le ledger : " + ouverture.stderr.slice(0, 200));
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2549" })]);
  const avant = readFileSync(lf, "utf8");
  for (const payload of [{ type: "type_improvise", detail: "x" }, { type: "decision_retiree", decision: "D-12" }]) {
    const r = lancer("append", lf, JSON.stringify(payload), "--essai");
    if (r.status !== 1 || !r.stderr.includes("[LEDGER FAIL]")) throw new Error(`l'essai doit refuser ${payload.type} (exit 1) : ${r.status} ${r.stderr.slice(0, 200)}`);
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("un essai refusé ne change rien");
});
check("ledger TF-2549 : l'essai ne prend pas le verrou et ne libère pas celui d'un autre processus ; il ne crée pas le journal hors run", () => {
  const lf = join(out, "t2549-verrou.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2549" })]);
  writeFileSync(lf + ".lock", "");                                                      // le verrou d'une autre écriture, en cours
  const r = lancer("append", lf, JSON.stringify({ type: "etape_open", etape: "x" }), "--essai");
  if (r.status !== 0) throw new Error("l'essai n'attend pas un verrou qu'il ne prend pas : " + r.stderr.slice(0, 200));
  if (!existsSync(lf + ".lock")) throw new Error("l'essai a LIBÉRÉ le verrou d'un autre processus");
  rmSync(lf + ".lock", { force: true });
  const dossier = join(out, "t2549-forge");
  mkdirSync(dossier);
  const horsRun = join(dossier, "hors-run.jsonl");
  const h = lancer("append", horsRun, JSON.stringify({ type: "retour", detail: "essai" }), "--essai");
  if (h.status !== 0 || existsSync(horsRun)) throw new Error("l'essai ne crée pas le journal hors run : " + h.stderr.slice(0, 200));
});
check("ledger TF-2549 : `consigner --essai` ne change pas un octet, montre le lot ; `verify --essai` reste refusé (argument inconnu : verify n'écrit pas)", () => {
  const lf = join(out, "t2549-consigner.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2549" })]);
  const rapport = join(out, "t2549-rapport.json");
  writeFileSync(rapport, JSON.stringify({ oracles: [{ oracle: "oracle-x", verdict: "PASS" }, { oracle: "oracle-y", verdict: "FAIL" }] }));
  const avant = readFileSync(lf, "utf8");
  const r = lancer("consigner", lf, "--rapport", rapport, "--essai");
  if (r.status !== 0 || !r.stderr.includes("[ESSAI] rien n'est écrit : 2 entrée(s)") || r.stdout.includes("[ESSAI]") || !r.stdout.includes('"oracle":"oracle-y"')) throw new Error("l'essai du lot doit dire qu'il n'écrit rien et le montrer : " + r.stdout.slice(0, 400) + r.stderr.slice(0, 200));
  if (readFileSync(lf, "utf8") !== avant || existsSync(lf + ".lock")) throw new Error("un essai de consigner ne change rien et ne laisse aucun verrou");
  const v = lancer("verify", lf, "--essai");
  if (v.status !== 1 || !v.stderr.includes("non reconnu")) throw new Error("verify --essai doit rester refusé : " + v.stderr.slice(0, 200));
});

// --- TF-2424 (14/11/2026) : LE DOUBLON. Un script de clôture rejoué a écrit 6 entrées en double (seq 835 à 840 pour 830 à 834)
// chez un produit ; `append` ne bronchait pas, et aucun type ne désignait un doublon. Sens rouge : l'ancien écrivain écrit le second
// exemplaire (les trois premiers cas ci-dessous rendent FAIL contre lui) ; sens vert : le refus nomme la première, et le remède écrit.
const CLOTURE = { type: "etape_close", etape: "cloture", resume: "clôture du lot A" };
check("ledger TF-2424 (rouge) : le même `append` rejoué est REFUSÉ — le message nomme le seq de la première, rien n'est écrit, hors seq, ts et ordre des champs", () => {
  const lf = join(out, "t2424-rejeu.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2424" })]);
  run(ledger, ["append", lf, JSON.stringify(CLOTURE)]);
  const err = refuse(lf, CLOTURE);
  if (!err.includes("IDENTIQUE") || !err.includes("seq 2") || !err.includes("rectification_doublon") || !err.includes("ts_action")) throw new Error("le refus doit nommer la première (seq 2) et les deux gestes : " + err.slice(0, 400));
  refuse(lf, { resume: CLOTURE.resume, etape: CLOTURE.etape, type: CLOTURE.type });                       // autre ordre des champs
  refuse(lf, { ...CLOTURE, ts: new Date(Date.now() + 60000).toISOString() });                             // autre ts imposé
  if (lignesDe(lf).length !== 2) throw new Error("un refus est sans écriture : 2 entrées attendues, " + lignesDe(lf).length);
});
check("ledger TF-2424 (vert) : un second événement DISTINCT (champ de contenu), un run_open neuf et deux entrées de runs différents s'écrivent — le doublon est celui du même run", () => {
  const lf = join(out, "t2424-distincts.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2424" })]);
  run(ledger, ["append", lf, JSON.stringify(CLOTURE)]);
  run(ledger, ["append", lf, JSON.stringify({ ...CLOTURE, ts_action: "2026-11-14T09:00:00+01:00" })]);       // distingué par ts_action
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2424" })]);                       // run neuf, même contenu que le premier
  run(ledger, ["append", lf, JSON.stringify(CLOTURE)]);                                                        // même contenu qu'au run précédent, run différent
  if (lignesDe(lf).length !== 5) throw new Error("5 entrées attendues, " + lignesDe(lf).length);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre");
});
check("ledger TF-2424 : `consigner` rejoué écrit deux lots — un verdict rejoué est une preuve neuve, pas un doublon", () => {
  const lf = join(out, "t2424-consigner.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2424" })]);
  const rapport = join(out, "t2424-rapport.json");
  writeFileSync(rapport, JSON.stringify({ oracles: [{ oracle: "oracle-x", verdict: "PASS" }] }));
  run(ledger, ["consigner", lf, "--rapport", rapport]);
  run(ledger, ["consigner", lf, "--rapport", rapport]);
  if (lignesDe(lf).length !== 3) throw new Error("3 entrées attendues (run_open + 2 verdicts), " + lignesDe(lf).length);
});
check("ledger TF-2424 : le journal hors run refuse aussi un retour rejoué", () => {
  const dossier = join(out, "t2424-forge");
  mkdirSync(dossier, { recursive: true });
  const hr = join(dossier, "hors-run.jsonl");
  const retour = { type: "retour", source: "produit", detail: "t2424" };
  run(ledger, ["append", hr, JSON.stringify(retour)]);
  if (!refuse(hr, retour).includes("IDENTIQUE")) throw new Error("le retour rejoué doit être refusé comme doublon");
  if (lignesDe(hr).length !== 1) throw new Error("un refus est sans écriture");
});
/** Le cas du produit : 5 entrées (seq 2 à 4 puis un rejeu, seq 5 à 7 = copies de 2 à 4), écrites par un autre outil, sans verrou. */
const AVEC_DOUBLONS = [
  { seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "t2424" },
  { seq: 2, ts: "2026-01-01T10:01:00Z", type: "etape_close", etape: "a", resume: "clôture a" },
  { seq: 3, ts: "2026-01-01T10:02:00Z", type: "etape_close", etape: "b", resume: "clôture b" },
  { seq: 4, ts: "2026-01-01T11:01:00Z", type: "etape_close", etape: "a", resume: "clôture a" },
  { seq: 5, ts: "2026-01-01T11:02:00Z", type: "etape_close", etape: "b", resume: "clôture b" },
];
const RECTIF_DOUBLON = (seq, entrees) => ({ seq, ts: "2026-01-01T12:00:00Z", type: "rectification_doublon", entrees });
check("ledger TF-2424 (vert) : verify DÉCLARE les doublons déjà écrits ([DOUBLON], non bloquant, compté, premiers seq nommés) et leur rectification les désigne ([RECTIFIÉ], vérifiée)", () => {
  const lf = join(out, "t2424-verify.jsonl");
  ecrireBrut(lf, AVEC_DOUBLONS);
  const nu = run(ledger, ["verify", lf]);
  if (!nu.includes("[PASS]") || !/\[DOUBLON\] 2 entrée\(s\)[^\n]*seq 4 = 2, 5 = 3/.test(nu) || !nu.includes("2 doublon(s) non déclaré(s)")) throw new Error("deux doublons non déclarés, non bloquants, nommés : " + nu);
  ecrireBrut(lf, [...AVEC_DOUBLONS, RECTIF_DOUBLON(6, [
    { seq: 4, doublon_de: 2, cause: "script de clôture rejoué" }, { seq: 5, doublon_de: 3, cause: "script de clôture rejoué" }])]);
  const rect = run(ledger, ["verify", lf]);
  if (!rect.includes("[PASS]") || !rect.includes("[RECTIFIÉ] doublon — le seq 4 est identique au seq 2") || !rect.includes("2 doublon(s) DÉCLARÉ(S)") || rect.includes("[DOUBLON]")) throw new Error("deux doublons désignés, plus rien de non déclaré : " + rect);
  ecrireBrut(lf, [...AVEC_DOUBLONS, RECTIF_DOUBLON(6, [{ seq: 4, doublon_de: 2, cause: "script de clôture rejoué" }])]);
  const part = run(ledger, ["verify", lf]);
  if (!/\[DOUBLON\] 1 entrée\(s\)[^\n]*seq 5 = 3/.test(part) || !part.includes("1 doublon(s) DÉCLARÉ(S)")) throw new Error("un seul désigné : l'autre reste déclaré non désigné : " + part);
});
check("ledger TF-2424 (rouge) : une rectification qui désigne comme doublon une entrée DISTINCTE, un seq absent ou incomplète → FAIL à verify, la raison nommée", () => {
  const faux = join(out, "t2424-faux-doublon.jsonl");
  ecrireBrut(faux, [...AVEC_DOUBLONS, RECTIF_DOUBLON(6, [{ seq: 3, doublon_de: 2, cause: "ce ne sont pas des copies" }])]);
  if (!verifyRouge(faux).sortie.includes("DIFFÈRENT")) throw new Error("une entrée distincte ne se désigne pas comme doublon");
  const absent = join(out, "t2424-doublon-absent.jsonl");
  ecrireBrut(absent, [...AVEC_DOUBLONS, RECTIF_DOUBLON(6, [{ seq: 9, doublon_de: 2, cause: "seq inexistant" }])]);
  if (!verifyRouge(absent).sortie.includes("n'existe pas")) throw new Error("un seq absent doit être nommé");
  const incomplet = join(out, "t2424-doublon-incomplet.jsonl");
  ecrireBrut(incomplet, [...AVEC_DOUBLONS, RECTIF_DOUBLON(6, [{ seq: 4, doublon_de: 2 }])]);
  if (!verifyRouge(incomplet).sortie.includes("déclaration incomplète")) throw new Error("une déclaration sans cause est incomplète");
  const vide = join(out, "t2424-doublon-vide.jsonl");
  ecrireBrut(vide, [...AVEC_DOUBLONS, { seq: 6, ts: "2026-01-01T12:00:00Z", type: "rectification_doublon", detail: "sans entrees" }]);
  if (!verifyRouge(vide).sortie.includes("`entrees` absent ou vide")) throw new Error("une rectification sans entrees ne rectifie rien");
});
check("ledger TF-2424 : `append` écrit une `rectification_doublon` juste (le remède du message de refus, joué) et refuse celle qui désigne une entrée distincte, un seq hors ordre, une cause absente, ou rien", () => {
  const lf = join(out, "t2424-remede.jsonl");
  ecrireBrut(lf, AVEC_DOUBLONS);
  const avant = readFileSync(lf, "utf8");
  for (const [entrees, motif] of [
    [[{ seq: 3, doublon_de: 2, cause: "pas des copies" }], "n'est PAS identique"],
    [[{ seq: 9, doublon_de: 2, cause: "postérieur à la rectification" }], "la rectification elle-même"],
    [[{ seq: 4, doublon_de: 2 }], "`cause`"],
    [[{ seq: 2, doublon_de: 4, cause: "à l'envers" }], "doublon_de (4) < seq (2)"],
    [[], "`entrees` absent ou vide"],
  ]) {
    const err = refuse(lf, { type: "rectification_doublon", entrees });
    if (!err.includes(motif) || !err.includes("TF-2424")) throw new Error(`le refus doit dire « ${motif} » : ` + err.slice(0, 300));
  }
  if (readFileSync(lf, "utf8") !== avant) throw new Error("un refus est sans écriture");
  const o = run(ledger, ["append", lf, JSON.stringify({ type: "rectification_doublon", entrees: [
    { seq: 4, doublon_de: 2, cause: "script de clôture rejoué" }, { seq: 5, doublon_de: 3, cause: "script de clôture rejoué" }] })]);
  if (!o.includes("[OK] entrée 6 ajoutée")) throw new Error("la rectification juste doit s'écrire : " + o);
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]") || !v.includes("2 doublon(s) DÉCLARÉ(S)") || v.includes("[DOUBLON]")) throw new Error("le remède joué solde les deux doublons : " + v);
});

// --- TF-2425 (14/11/2026) : S90 RAPPELÉE À L'ÉCRITURE. Une session a consigné « 12 demandes, 7 autorisées et 12 jobs » d'après une liste
// tronquée (recompte par requête : 11, 6 et 6) ; S90 ne juge que la restitution. Sens rouge : l'ancien écrivain n'imprime aucun rappel.
check("ledger TF-2425 (rouge) : un compte écrit sans provenance est RAPPELÉ [RAPPEL S90] (chiffre, nature, champ nommés), l'entrée est écrite et la sortie reste exit 0", () => {
  const lf = join(out, "t2425-rappel.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2425" })]);
  const o = run(ledger, ["append", lf, JSON.stringify({ type: "etape_close", etape: "cloture", resume: "12 demandes consignées, 7 autorisées et 12 jobs, 34 minutes de campagne" })]);
  if (!o.includes("[RAPPEL S90]") || !o.includes("« 12 demandes » (compte, champ `resume`)") || !o.includes("« 34 minutes » (durée, champ `resume`)")) throw new Error("le rappel doit nommer les chiffres, leur nature et leur champ : " + o);
  if (!o.includes("[OK] entrée 2 ajoutée") || lignesDe(lf).length !== 2) throw new Error("le rappel n'empêche pas l'écriture (S90 est avertissante) : " + o);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger reste intègre");
});
check("ledger TF-2425 (vert) : un chiffre qui dit sa provenance, ou non mesuré, estimé, rapporté — ou en code en ligne, dans `commande`, dans une date — n'est pas rappelé", () => {
  const lf = join(out, "t2425-vert.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2425" })]);
  const sans = (payload) => {
    const o = run(ledger, ["append", lf, JSON.stringify({ type: "etape_close", etape: "x", ...payload })]);
    if (o.includes("[RAPPEL S90]")) throw new Error(`aucun rappel attendu pour ${JSON.stringify(payload)} : ${o}`);
  };
  sans({ resume: "11 demandes recomptées par requête SELECT count(*)" });
  sans({ resume: "6 jobs autorisés, 12 fichiers mesurés par wc -l" });
  sans({ resume: "environ 40 minutes, non mesurées" });
  sans({ resume: "12 demandes (rapporté par l'agent, non recompté)" });
  sans({ resume: "le script `lancer 12 tests` a rendu exit 0" });
  sans({ resume: "clôture du 14/11/2026 à 12:45, sans compte" });
  sans({ commande: "node cible.mjs --max 12 tests", resume: "commande jouée" });
  if (lignesDe(lf).length !== 8) throw new Error("toutes les entrées sont écrites : 8 attendues, " + lignesDe(lf).length);
});
check("ledger TF-2425 : `consigner` ne rappelle rien (ses verdicts viennent d'oracles, pas d'un compte écrit par l'agent)", () => {
  const lf = join(out, "t2425-consigner.jsonl");
  run(ledger, ["append", lf, JSON.stringify({ type: "run_open", substrat: "t2425" })]);
  const rapport = join(out, "t2425-rapport.json");
  writeFileSync(rapport, JSON.stringify({ oracles: [{ oracle: "oracle-x", verdict: "FAIL", message: "12 fichiers en défaut sur 40" }] }));
  const o = run(ledger, ["consigner", lf, "--rapport", rapport]);
  if (o.includes("[RAPPEL S90]")) throw new Error("consigner ne rappelle pas S90 : " + o);
});

// --- TF-3009, TF-2994, TF-2822 (05/12/2026, lot fa4) : trois changements que `gabarits/ledger.py` du pilot a reçus au commit 3d6b99a5 (lot p1b), portés ici -----------------
// Les deux écrivains du même ledger doivent refuser et écrire les mêmes cas. Chaque changement a son témoin ROUGE (le ledger.mjs privé du changement, par chirurgie vérifiée :
// un témoin qui ne diffère pas du fichier ne prouve rien) et son cas VERT. La parité se joue contre le gabarit du pilot, comme TF-2245.
const SOURCE_LEDGER_FA4 = readFileSync(ledger, "utf8");
const ENV_SANS_SESSION_FA4 = (() => { const e = { ...process.env }; delete e.FORGE_SESSION_ID; delete e.CLAUDE_CODE_SESSION_ID; return e; })();
const ecrireFa4 = (script, lf, payload, { env = ENV_SANS_SESSION_FA4, essai = false } = {}) =>
  spawnSync(process.execPath, [script, "append", lf, JSON.stringify(payload), ...(essai ? ["--essai"] : [])], { encoding: "utf8", env });
const sortieFa4 = (r) => `${r.stdout || ""}${r.stderr || ""}`;
/** Un ledger.mjs privé d'une ligne de son source : le témoin rouge. La chirurgie est VÉRIFIÉE (elle change le fichier). */
function mutantFa4(nom, ancien, nouveau) {
  if (!SOURCE_LEDGER_FA4.includes(ancien)) throw new Error(`le source de ledger.mjs a changé : adapter le mutant ${nom}`);
  const dossier = mkdtempSync(join(out, `${nom}-mutant-`));
  const mutant = join(dossier, "ledger.mjs");
  writeFileSync(mutant, SOURCE_LEDGER_FA4.replace(ancien, nouveau), "utf8");
  return mutant;
}
const ouvertureFa4 = (nom, extra = {}) => {
  const lf = join(out, nom);
  const r = ecrireFa4(ledger, lf, { type: "run_open", substrat: nom, ...extra });
  if (r.status !== 0) throw new Error(`run_open refusé : ${sortieFa4(r)}`);
  return lf;
};

// ---- TF-3009 : le type `rectification` (ledger seq 607 de Produit-82, 01/12/2026) -------------------------------------------------------------------------------------
const VOCABULAIRE_FA4 = '"rectification_retour",\n  "rectification"];';
check("ledger TF-3009 rouge — sans le type au vocabulaire, `rectification` est refusé comme type inconnu (le défaut du 01/12)", () => {
  const mutant = mutantFa4("t3009-vocabulaire", VOCABULAIRE_FA4, '"rectification_retour"];');
  const lf = ouvertureFa4("t3009-vocabulaire.jsonl");
  ecrireFa4(ledger, lf, { type: "constat", resume: "heure fausse" });
  const r = ecrireFa4(mutant, lf, { type: "rectification", corrige_seq: 2, champ: "heure", valeur: "10:15", cause: "heure consignée à la main, fausse" });
  if (r.status === 0 || !/type inconnu : rectification\b/.test(r.stderr || "") || lignesDe(lf).length !== 2) throw new Error(`le témoin n'est pas refusé comme en production : exit ${r.status} ${sortieFa4(r)}`);
});
const RECTIF_OK_FA4 = { type: "rectification", corrige_seq: 2, champ: "heure", valeur: "10:15", cause: "heure consignée à la main, fausse" };
const REFUS_RECTIF_FA4 = (() => {
  const sans = (cle) => { const { [cle]: _, ...reste } = RECTIF_OK_FA4; return reste; };
  const avec = (cle, v) => ({ ...RECTIF_OK_FA4, [cle]: v });
  return [
    ["corrige_seq absent", sans("corrige_seq"), /corrige_seq/],
    ["corrige_seq non numérique", avec("corrige_seq", "deux"), /corrige_seq/],
    ["corrige_seq écrit en texte (« 2 » ne se compare à aucun seq)", avec("corrige_seq", "2"), /corrige_seq/],
    ["corrige_seq décimal", avec("corrige_seq", 2.5), /corrige_seq/],
    ["corrige_seq sans entrée dans le journal", avec("corrige_seq", 99), /aucune entrée de seq 99/],
    ["champ absent", sans("champ"), /`champ` manquant/],
    ["champ blanc", avec("champ", " "), /`champ` manquant/],
    ["champ seq (identité)", avec("champ", "seq"), /ne se rectifie pas/],
    ["champ ts (identité)", avec("champ", "ts"), /ne se rectifie pas/],
    ["champ type (identité)", avec("champ", "type"), /ne se rectifie pas/],
    ["valeur absente", sans("valeur"), /`valeur` manquante/],
    ["valeur vide", avec("valeur", ""), /`valeur` manquante/],
    ["valeur nulle", avec("valeur", null), /`valeur` manquante/],
    ["cause courte", avec("cause", "trop court"), /d'au moins 20 caractères/],
    ["cause absente", sans("cause"), /d'au moins 20 caractères/],
  ];
})();
check("ledger TF-3009 vert — `rectification` s'écrit pour une entrée d'un autre type que `retour`, `corrige_seq` en NOMBRE, la clé `champ` n'est pas refusée, `verify` PASS", () => {
  const lf = ouvertureFa4("t3009-vert.jsonl");
  ecrireFa4(ledger, lf, { type: "constat", resume: "heure fausse", heure: "09:00" });
  const r = ecrireFa4(ledger, lf, RECTIF_OK_FA4);
  if (r.status !== 0) throw new Error(`refusée : exit ${r.status} ${sortieFa4(r)}`);
  const e = lignesDe(lf).at(-1);
  if (e.type !== "rectification" || e.seq !== 3 || e.corrige_seq !== 2 || e.champ !== "heure" || e.valeur !== "10:15" || !/fausse/.test(e.cause)) throw new Error(JSON.stringify(e));
  const v = run(ledger, ["verify", lf]);
  if (!v.includes("[PASS]") || /\[DÉCLARÉ\] vocabulaire/.test(v)) throw new Error("verify : `rectification` doit être au vocabulaire — " + v);
  // une valeur fausse en apparence (0, false) est une valeur : seule l'absence, le vide et null sont refusés, comme chez le pilot
  for (const [i, valeur] of [0, false].entries()) {
    const z = ecrireFa4(ledger, lf, { ...RECTIF_OK_FA4, champ: `compte${i}`, valeur });
    if (z.status !== 0 || lignesDe(lf).at(-1).valeur !== valeur) throw new Error(`valeur ${JSON.stringify(valeur)} refusée ou altérée : ${sortieFa4(z)}`);
  }
});
check("ledger TF-3009 rouge — refusée AVANT d'écrire : cible absente ou non numérique, `champ` absent ou d'identité, `valeur` absente, `cause` courte ; sans schéma comme sous schéma 1.1 ; `--essai` aussi", () => {
  for (const [nom, extra] of [["sans-schema", {}], ["schema-1.1", { schema_ledger: "1.1", forges_mobilisees: ["conception"] }]]) {
    const lf = ouvertureFa4(`t3009-refus-${nom}.jsonl`, extra);
    ecrireFa4(ledger, lf, { type: "constat", resume: "heure fausse" });
    const n = lignesDe(lf).length;
    for (const [cas, payload, motif] of REFUS_RECTIF_FA4) {
      for (const essai of [false, true]) {
        const r = ecrireFa4(ledger, lf, payload, { essai });
        if (r.status !== 1 || !motif.test(r.stderr || "") || !/rien n'est écrit/.test(r.stderr || "")) throw new Error(`${nom} / ${cas}${essai ? " (--essai)" : ""} : exit ${r.status} ${sortieFa4(r).slice(0, 300)}`);
      }
      if (lignesDe(lf).length !== n) throw new Error(`${nom} / ${cas} : une entrée a été écrite malgré le refus`);
    }
  }
});
check("ledger TF-3009 rouge — sans le contrôle, les mêmes cas sont ÉCRITS (le témoin ne refuse plus ni la cible absente, ni la cause courte, ni l'identité)", () => {
  const mutant = mutantFa4("t3009-garde", "const defautRectification = problemeRectificationGenerale(obj, seqsExistants);", "const defautRectification = null;");
  const lf = ouvertureFa4("t3009-garde.jsonl");
  ecrireFa4(ledger, lf, { type: "constat", resume: "heure fausse" });
  for (const cas of ["corrige_seq sans entrée dans le journal", "champ seq (identité)", "cause courte", "valeur absente"]) {
    const [, payload] = REFUS_RECTIF_FA4.find(([nom]) => nom === cas);
    const r = ecrireFa4(mutant, lf, payload);
    if (r.status !== 0) throw new Error(`${cas} : le témoin devait ÉCRIRE, sinon le cas ne discrimine rien — exit ${r.status} ${sortieFa4(r).slice(0, 200)}`);
  }
});
check("ledger TF-3009 vert — le remède que le refus donne est écrit tel quel (corrige_seq 1, entrée du même journal) et `verify` reste PASS", () => {
  const lf = ouvertureFa4("t3009-remede.jsonl");
  const refus = ecrireFa4(ledger, lf, { type: "rectification", champ: "heure" });
  const m = (refus.stderr || "").match(/append <ledger\.jsonl> '(\{[^']*\})'/);
  if (!m) throw new Error("le refus doit porter un exemple `append <ledger.jsonl> '{…}'` : " + (refus.stderr || "").slice(0, 300));
  const r = spawnSync(process.execPath, [ledger, "append", lf, m[1]], { encoding: "utf8", env: ENV_SANS_SESSION_FA4 });
  const e = lignesDe(lf);
  if (r.status !== 0 || e.length !== 2 || e[1].type !== "rectification" || e[1].corrige_seq !== 1) throw new Error(`l'exemple du refus doit s'écrire tel quel : exit ${r.status} ${sortieFa4(r)}`);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("le ledger doit rester intègre");
});
check("ledger TF-3009 vert — hors run, la rectification d'une entrée du journal hors run s'écrit au même journal (marquée hors_run) ; sans entrée à viser, elle y est refusée", () => {
  const dossier = join(out, "t3009-forge");
  mkdirSync(dossier, { recursive: true });
  const hr = join(dossier, "hors-run.jsonl");
  const seule = ecrireFa4(ledger, hr, RECTIF_OK_FA4);
  if (seule.status !== 1 || !/aucune entrée de seq 2/.test(seule.stderr || "") || existsSync(hr)) throw new Error(`une rectification sans entrée à viser ne s'écrit pas : exit ${seule.status} ${sortieFa4(seule)}`);
  const retour = ecrireFa4(ledger, hr, { type: "retour", resume: "hors run" });
  if (retour.status !== 0) throw new Error("retour hors run refusé : " + sortieFa4(retour));
  const r = ecrireFa4(ledger, hr, { type: "rectification", corrige_seq: 1, champ: "resume", valeur: "hors run, corrigé", cause: "résumé inexact, corrigé après relecture" });
  const l = lignesDe(hr);
  if (r.status !== 0 || l.length !== 2 || l[1].type !== "rectification" || l[1].corrige_seq !== 1 || l[1].hors_run !== true || existsSync(join(dossier, "ledger.jsonl"))) throw new Error(`exit ${r.status} ${sortieFa4(r)} ${JSON.stringify(l)}`);
});

// ---- TF-2994 : pas d'avertissement « remplace sans artefacts_remplaces » à tort (ledger seq 571 de Produit-82, 01/12/2026) ------------------------------------------------
const SECRET_FA4 = { type: "secret_range", variable: "ESSAI_CLE", fichier: "secrets.local", empreinte_sha256: "ab12", date: "2026-12-01" };
check("ledger TF-2994 rouge — l'avertissement d'avant (`remplace` présent, quelle que soit sa valeur, sans artefacts) tombe à tort sur `secret_range --remplace false` : le témoin avertit", () => {
  const mutant = mutantFa4("t2994", 'const remplaceSansArtefacts = (e) => e.type !== "secret_range" && Boolean(e.remplace) && !e.artefacts_remplaces;', 'const remplaceSansArtefacts = (e) => "remplace" in e && !e.artefacts_remplaces;');
  const lf = ouvertureFa4("t2994-rouge.jsonl");
  const r = ecrireFa4(mutant, lf, { ...SECRET_FA4, remplace: false });
  if (r.status !== 0 || !/\[À PORTER\][^\n]*remplace sans artefacts_remplaces/.test(sortieFa4(r))) throw new Error(`le témoin n'avertit pas : exit ${r.status} ${sortieFa4(r)}`);
});
check("ledger TF-2994 vert — `secret_range` s'écrit sans l'avertissement, `--remplace` à false comme à true", () => {
  const lf = ouvertureFa4("t2994-vert.jsonl");
  for (const remplace of [false, true]) {
    const r = ecrireFa4(ledger, lf, { ...SECRET_FA4, remplace });
    if (r.status !== 0 || /À PORTER/.test(sortieFa4(r))) throw new Error(`--remplace ${remplace} : exit ${r.status} ${sortieFa4(r)}`);
  }
  const e = lignesDe(lf);
  if (e.at(-1).remplace !== true || e.at(-2).remplace !== false) throw new Error("les deux entrées ne portent pas leur booléen : " + JSON.stringify(e.slice(-2)));
  if (/\[DÉCLARÉ\] remplacement/.test(run(ledger, ["verify", lf]))) throw new Error("verify déclare un `remplace` booléen de secret_range");
});
check("ledger TF-2994 vert — le vrai positif reste : une décision qui remplace D-46 sans artefacts_remplaces avertit toujours (écrite, exit 0), et la forme complète ne réclame rien", () => {
  const lf = ouvertureFa4("t2994-positif.jsonl");
  const r = ecrireFa4(ledger, lf, { type: "reponse_humain", decision: "D-49", remplace: "D-46" });
  if (r.status !== 0 || !/\[À PORTER\][^\n]*remplace sans artefacts_remplaces/.test(sortieFa4(r))) throw new Error(`l'oubli doit se dire : exit ${r.status} ${sortieFa4(r)}`);
  const complet = ecrireFa4(ledger, lf, { type: "reponse_humain", decision: "D-50", remplace: "D-46", artefacts_remplaces: [{ artefact: "onze ressources", sort: "retire" }] });
  if (complet.status !== 0 || /À PORTER/.test(sortieFa4(complet))) throw new Error(`la forme complète ne doit rien réclamer : ${sortieFa4(complet)}`);
});

// ---- TF-2822 : la signature de session de chaque entrée (D-218 (b), item I1 ; `session_courante` de gabarits/ledger.py) ------------------------------------------------
const envSession = (extra) => ({ ...ENV_SANS_SESSION_FA4, ...extra });
const CAS_SESSION_FA4 = [
  ["FORGE_SESSION_ID l'emporte sur l'héritée", { FORGE_SESSION_ID: "abcdef0123456789", CLAUDE_CODE_SESSION_ID: "99999999-aaaa" }, "abcdef01", "session_start"],
  ["seule CLAUDE_CODE_SESSION_ID répond : héritée possible", { CLAUDE_CODE_SESSION_ID: "12345678-aaaa-bbbb" }, "12345678", "heritee_possible"],
  ["une FORGE_SESSION_ID blanche ne compte pas", { FORGE_SESSION_ID: "   ", CLAUDE_CODE_SESSION_ID: "87654321-cccc" }, "87654321", "heritee_possible"],
  ["aucune variable : inconnue", {}, null, "inconnue"],
];
check("ledger TF-2822 rouge — sans la signature, l'entrée ne porte ni `session` ni `session_source` (le défaut de D-218 : on ne sait pas qui a écrit)", () => {
  const mutant = mutantFa4("t2822", "const signature = signatureSession(corps);", "const signature = {};");
  const lf = join(out, "t2822-rouge.jsonl");
  const r = ecrireFa4(mutant, lf, { type: "run_open", substrat: "t2822" }, { env: envSession({ FORGE_SESSION_ID: "abcdef0123456789" }) });
  const e = lignesDe(lf)[0];
  if (r.status !== 0 || "session" in e || "session_source" in e) throw new Error(`le témoin signe encore : ${JSON.stringify(e)}`);
});
check("ledger TF-2822 vert — chaque entrée porte `session` (8 premiers caractères) et `session_source`, dans l'ordre des sources de ledger.py", () => {
  for (const [i, [cas, variables, session, source]] of CAS_SESSION_FA4.entries()) {
    const lf = join(out, `t2822-vert-${i}.jsonl`);
    const r = ecrireFa4(ledger, lf, { type: "run_open", substrat: "t2822" }, { env: envSession(variables) });
    const e = lignesDe(lf)[0];
    if (r.status !== 0 || e.session !== session || e.session_source !== source) throw new Error(`${cas} : attendu ${session}/${source}, écrit ${JSON.stringify(e)}`);
  }
});
check("ledger TF-2822 vert — un `session` donné par le payload est gardé avec la source `argument` (ou celle qu'il donne) ; l'`--essai` montre l'entrée signée sans l'écrire", () => {
  const lf = ouvertureFa4("t2822-argument.jsonl");
  const env = envSession({ FORGE_SESSION_ID: "abcdef0123456789" });
  ecrireFa4(ledger, lf, { type: "constat", resume: "signé à la main", session: "sess-x" }, { env });
  ecrireFa4(ledger, lf, { type: "constat", resume: "signé avec sa source", session: "sess-y", session_source: "session_start" }, { env });
  const e = lignesDe(lf);
  if (e[1].session !== "sess-x" || e[1].session_source !== "argument") throw new Error("session donnée : " + JSON.stringify(e[1]));
  if (e[2].session !== "sess-y" || e[2].session_source !== "session_start") throw new Error("session et source données : " + JSON.stringify(e[2]));
  const essai = ecrireFa4(ledger, lf, { type: "constat", resume: "pour voir" }, { env, essai: true });
  const montree = JSON.parse(essai.stdout.trim().split("\n").at(-1));
  if (essai.status !== 0 || montree.session !== "abcdef01" || montree.session_source !== "session_start" || lignesDe(lf).length !== 3) throw new Error(`--essai : exit ${essai.status} ${sortieFa4(essai)}`);
});
check("ledger TF-2822 vert — la signature couvre le journal hors run et `consigner` (une entrée par oracle), et `verify` PASS sur un ledger qui mêle entrées anciennes non signées et signées", () => {
  const env = envSession({ CLAUDE_CODE_SESSION_ID: "12345678-aaaa" });
  const dossier = join(out, "t2822-forge");
  mkdirSync(dossier, { recursive: true });
  const hr = join(dossier, "hors-run.jsonl");
  ecrireFa4(ledger, hr, { type: "retour", resume: "hors run" }, { env });
  const h = lignesDe(hr)[0];
  if (h.session !== "12345678" || h.session_source !== "heritee_possible" || h.hors_run !== true) throw new Error("hors run : " + JSON.stringify(h));
  const lf = join(out, "t2822-mixte.jsonl");
  ecrireBrut(lf, [{ seq: 1, ts: "2026-01-01T10:00:00Z", type: "run_open", substrat: "t2822 ancien" }, { seq: 2, ts: "2026-01-01T10:01:00Z", type: "constat", resume: "écrit avant la signature" }]);
  const rapport = join(out, "t2822-rapport.json");
  writeFileSync(rapport, JSON.stringify({ oracles: [{ oracle: "oracle-a", verdict: "PASS" }, { oracle: "oracle-b", verdict: "FAIL" }] }));
  const c = spawnSync(process.execPath, [ledger, "consigner", lf, "--rapport", rapport], { encoding: "utf8", env });
  const e = lignesDe(lf);
  if (c.status !== 0 || e.length !== 4 || e.slice(0, 2).some((x) => "session" in x) || e.slice(2).some((x) => x.session !== "12345678" || x.session_source !== "heritee_possible")) throw new Error(`consigner : exit ${c.status} ${sortieFa4(c)} ${JSON.stringify(e)}`);
  if (!run(ledger, ["verify", lf]).includes("[PASS]")) throw new Error("verify doit rendre PASS sur un ledger mêlant entrées anciennes et signées");
});
check("ledger TF-2822 vert — la signature ne fait pas partie de l'identité : le même payload rejoué par une AUTRE session reste refusé comme doublon (TF-2424) ; ses champs distincts passent", () => {
  const lf = ouvertureFa4("t2822-doublon.jsonl");
  const payload = { type: "constat", resume: "écrit deux fois" };
  const a = ecrireFa4(ledger, lf, payload, { env: envSession({ FORGE_SESSION_ID: "aaaaaaaa11111111" }) });
  const b = ecrireFa4(ledger, lf, payload, { env: envSession({ FORGE_SESSION_ID: "bbbbbbbb22222222" }) });
  if (a.status !== 0 || b.status !== 1 || !/IDENTIQUE/.test(b.stderr || "") || lignesDe(lf).length !== 2) throw new Error(`un script rejoué par une autre session doit être refusé : exit ${b.status} ${sortieFa4(b)}`);
  const c = ecrireFa4(ledger, lf, { ...payload, ts_action: "2026-12-05T10:00:00Z" }, { env: envSession({ FORGE_SESSION_ID: "bbbbbbbb22222222" }) });
  if (c.status !== 0) throw new Error("un champ de contenu distinct doit passer : " + sortieFa4(c));
});

// ---- La parité de vocabulaire avec `gabarits/ledger.py` du pilot pour ces trois changements (le pendant de TF-2245 et TF-2686) ----------------------------------------------
{
  const gabarit = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "gabarits", "ledger.py");
  if (!existsSync(gabarit)) console.log(`  [NON JOUÉ] ledger TF-3009, TF-2822 : parité avec gabarits/ledger.py — gabarit du pilot introuvable (${gabarit})`);
  else {
    const py = readFileSync(gabarit, "utf8").replace(/\r\n/g, "\n");
    const entre = (texte, re, nom) => { const m = texte.match(re); if (!m) throw new Error(`${nom} introuvable`); return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]); };
    check("ledger TF-3009, TF-2822 : parité avec gabarits/ledger.py du pilot — mêmes champs non rectifiables, même seuil de cause, mêmes sources de session, même exemption de la clé `champ`", () => {
      const pyNonRectifiables = entre(py, /^CHAMPS_NON_RECTIFIABLES = \(([^)]*)\)/m, "CHAMPS_NON_RECTIFIABLES de ledger.py").join(",");
      const mjsNonRectifiables = entre(SOURCE_LEDGER_FA4, /^const CHAMPS_NON_RECTIFIABLES = \[([^\]]*)\]/m, "CHAMPS_NON_RECTIFIABLES de ledger.mjs").join(",");
      if (pyNonRectifiables !== mjsNonRectifiables) throw new Error(`champs non rectifiables : ledger.py « ${pyNonRectifiables} », ledger.mjs « ${mjsNonRectifiables} »`);
      const causePy = (py.match(/^CAUSE_MIN = (\d+)/m) || [])[1], causeMjs = (SOURCE_LEDGER_FA4.match(/^const CAUSE_RECTIFICATION_MIN = (\d+)/m) || [])[1];
      if (!causePy || causePy !== causeMjs) throw new Error(`seuil de cause : ledger.py ${causePy}, ledger.mjs ${causeMjs}`);
      // ledger.py nomme la première variable par la constante VARIABLE_SESSION, dont la valeur se lit à côté : on la résout avant de comparer.
      const variablePy = (py.match(/^VARIABLE_SESSION = "([^"]+)"/m) || [])[1];
      if (!variablePy) throw new Error("VARIABLE_SESSION de ledger.py introuvable");
      const pySources = entre(py.replace("(VARIABLE_SESSION,", `("${variablePy}",`), /^SOURCES_SESSION = \((.*)\)\s*$/m, "SOURCES_SESSION de ledger.py").join(",");
      const mjsSources = entre(SOURCE_LEDGER_FA4, /^const SOURCES_SESSION = \[(.*)\];\s*$/m, "SOURCES_SESSION de ledger.mjs").join(",");
      if (pySources !== mjsSources) throw new Error(`sources de session : ledger.py « ${pySources} », ledger.mjs « ${mjsSources} »`);
      if (!/if type_ == "rectification":\s*\n\s*pass/.test(py)) throw new Error("ledger.py ne laisse plus passer la clé `champ` d'une `rectification` : les deux écrivains divergent");
      if (!/type_ != "secret_range" and champs\.get\("remplace"\)/.test(py)) throw new Error("ledger.py n'exempte plus `secret_range` ni `remplace` à false de l'avertissement (TF-2994) : les deux écrivains divergent");
    });
    const PYTHON_FA4 = ["python", "python3", "py"].find((bin) => { const r = spawnSync(bin, ["--version"], { encoding: "utf8" }); return !r.error && r.status === 0; });
    if (!PYTHON_FA4) console.log("  [NON JOUÉ] ledger TF-3009, TF-2822 : comportement croisé avec ledger.py — aucun interpréteur python sur ce poste");
    else check("ledger TF-3009, TF-2822 : les deux écrivains font la même chose sur les mêmes cas — même refus de la `rectification`, mêmes valeurs écrites, même signature de session", () => {
      const racine = mkdtempSync(join(out, "t3009-croise-"));
      mkdirSync(join(racine, "forge"));
      const script = join(racine, "forge", "ledger.py");
      writeFileSync(script, py, "utf8");
      const envPy = (extra = {}) => ({ ...ENV_SANS_SESSION_FA4, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8", ...extra });
      const ecrirePy = (type, options, env = envPy()) => spawnSync(PYTHON_FA4, [script, type, ...Object.entries(options).flatMap(([k, v]) => [`--${k}`, String(v)])], { encoding: "utf8", env, cwd: racine });
      const ouvert = ecrirePy("run_open", { run_id: "croise" });
      if (ouvert.status !== 0) throw new Error("run_open de ledger.py refusé : " + ouvert.stderr);
      ecrirePy("constat", { resume: "heure fausse" });
      const lfMjs = ouvertureFa4("t3009-croise.jsonl");
      ecrireFa4(ledger, lfMjs, { type: "constat", resume: "heure fausse" });
      const ligneMjs = () => lignesDe(lfMjs).length;
      const lignesPy = () => readFileSync(join(racine, "forge", "ledger.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      // « corrige_seq en texte » et le nombre décimal ne se comparent pas : la ligne de commande de ledger.py convertit un entier écrit en chiffres, un JSON non.
      for (const [cas, payload] of [["la forme juste", RECTIF_OK_FA4], ...REFUS_RECTIF_FA4.filter(([nom]) => !/texte|décimal/.test(nom)).map(([nom, p]) => [nom, p])]) {
        const { type, ...options } = payload;
        const optionsPy = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== null && v !== undefined));
        const py1 = ecrirePy(type, optionsPy);
        const mjs1 = ecrireFa4(ledger, lfMjs, payload);
        if ((py1.status === 0) !== (mjs1.status === 0)) throw new Error(`${cas} : ledger.py ${py1.status === 0 ? "écrit" : "refuse"}, ledger.mjs ${mjs1.status === 0 ? "écrit" : "refuse"} — ${py1.stderr.slice(0, 160)} | ${mjs1.stderr.slice(0, 160)}`);
      }
      const dernierPy = lignesPy().at(-1), dernierMjs = lignesDe(lfMjs).at(-1);
      for (const k of ["type", "corrige_seq", "champ", "valeur", "cause"]) if (dernierPy[k] !== dernierMjs[k]) throw new Error(`le champ ${k} écrit diverge : ledger.py ${JSON.stringify(dernierPy[k])}, ledger.mjs ${JSON.stringify(dernierMjs[k])}`);
      if (ligneMjs() !== lignesPy().length) throw new Error(`le nombre d'entrées écrites diverge : ledger.py ${lignesPy().length}, ledger.mjs ${ligneMjs()}`);
      for (const [cas, variables, session, source] of CAS_SESSION_FA4) {
        ecrirePy("constat", { resume: `session ${cas}` }, envPy(variables));
        const p = lignesPy().at(-1);
        if (p.session !== session || p.session_source !== source) throw new Error(`${cas} : ledger.py écrit ${p.session}/${p.session_source}, attendu ${session}/${source} — les deux écrivains divergent`);
      }
    });
  }
}

// --- TF-3080 (campagne du 05/12/2026, lot fa8) : une `question_humain` qui nomme un D-N déjà posé est refusée, comme `gabarits/ledger.py` du pilot (TF-3078, commit 59b92a0c) ------
// Le fait (RP-234 d'un produit, ledger seq 1173-1174, 05/12/2026) : D-241 posée par `reserver-decision.mjs`, puis réécrite par un écrivain de ledger qui répondait code 0. Rouge : le
// ledger.mjs privé du contrôle (chirurgie vérifiée) écrit les deux entrées. Vert : le même appel est refusé, rien n'est écrit, le refus nomme l'entrée et le remède ; le vrai positif
// reste (un numéro neuf s'écrit), et la réservation de l'outil du pilot passe, puis sa répétition est refusée. Les cas sont ceux de la recette de `gabarits/ledger.test.mjs` du pilot.
const Q241_FA8 = "Quel hébergement retient-on pour le poste ?";
const dossierFa8 = (nom) => { const d = mkdtempSync(join(out, `${nom}-`)); mkdirSync(join(d, "forge")); return d; };
const posteFa8 = (script, lf, n, q = Q241_FA8) => ecrireFa4(script, lf, { type: "question_humain", decisions_posees: { [n]: q } });
const nommantFa8 = (lf, n) => lignesDe(lf).filter((x) => x.type === "question_humain" && JSON.stringify(x).includes(n));
const ouvertFa8 = (d, script = ledger) => { const lf = join(d, "forge", "ledger.jsonl"); const r = ecrireFa4(script, lf, { type: "run_open", substrat: "t3080" }); if (r.status !== 0) throw new Error(`run_open refusé : ${sortieFa4(r)}`); return lf; };
const gitFa8 = (d) => { if (spawnSync("git", ["init", "-q", d], { encoding: "utf8" }).status !== 0) throw new Error("git init refusé"); return d; };
const registreCommunFa8 = (d, entrees) => writeFileSync(join(d, ".git", "forge-decisions.jsonl"), entrees.map((x) => JSON.stringify(x)).join("\n") + "\n", "utf8");
const SANS_CONTROLE_FA8 = ["const defautDecision = problemeDecisionPosee(obj, journaux, resolve(dirname(file)));", "const defautDecision = null;"];
const REFUS_DECISION_FA8 = (r, motifs) => r.status !== 0 && motifs.every((m) => m.test(r.stderr || ""));

check("ledger TF-3080 rouge — sans le contrôle, D-241 s'écrit deux fois, par deux entrées de questions différentes (le défaut du 05/12)", () => {
  const mutant = mutantFa4("t3080", ...SANS_CONTROLE_FA8);
  const lf = ouvertFa8(dossierFa8("t3080-rouge"));
  const a = posteFa8(mutant, lf, "D-241"), b = ecrireFa4(mutant, lf, { type: "question_humain", decision: "D-241", question: "Autre sujet entièrement ?" });
  if (a.status !== 0 || b.status !== 0 || nommantFa8(lf, "D-241").length !== 2) throw new Error(`le témoin ne reproduit pas le défaut : ${a.status}/${b.status} ${sortieFa4(b)}`);
});
check("ledger TF-3080 vert — la seconde `question_humain` du même D-N est refusée, par `decision`, `decisions_posees` et `decisions`, `--essai` compris, et rien n'est écrit", () => {
  const lf = ouvertFa8(dossierFa8("t3080-vert"));
  if (posteFa8(ledger, lf, "D-241").status !== 0) throw new Error("la première réservation est refusée");
  const n = lignesDe(lf).length;
  const motifs = [/D-241 est déjà posée par l'entrée seq 2 de ledger\.jsonl/, /reserver-decision\.mjs/, /rien n'est écrit/];
  for (const payload of [{ decision: "D-241", question: "Autre sujet entièrement ?" }, { decisions_posees: { "D-241": "Autre sujet entièrement ?" } },
    { decisions_posees: { "D-241": Q241_FA8 } }, { decisions: ["D-250", "D-241"], question: Q241_FA8 }]) {
    const r = ecrireFa4(ledger, lf, { type: "question_humain", ...payload });
    if (!REFUS_DECISION_FA8(r, motifs)) throw new Error(`${JSON.stringify(payload)} : exit ${r.status} ${sortieFa4(r)}`);
  }
  if (lignesDe(lf).length !== n) throw new Error("une entrée a été écrite malgré le refus");
  if (ecrireFa4(ledger, lf, { type: "question_humain", decision: "D-241", question: "x ?" }, { essai: true }).status === 0) throw new Error("--essai accepte la seconde réservation");
});
check("ledger TF-3080 vert — le vrai positif reste : un numéro neuf s'écrit, une `reponse_humain` du D-N posé s'écrit, une question sans numéro s'écrit", () => {
  const lf = ouvertFa8(dossierFa8("t3080-positif"));
  posteFa8(ledger, lf, "D-241");
  const a = posteFa8(ledger, lf, "D-242", "Autre question ?"), b = ecrireFa4(ledger, lf, { type: "reponse_humain", decision: "D-241", reponse: "a" });
  const c = ecrireFa4(ledger, lf, { type: "question_humain", resume: "sans numéro" });
  if (a.status !== 0 || b.status !== 0 || c.status !== 0 || nommantFa8(lf, "D-242").length !== 1) throw new Error(`exit ${a.status}/${b.status}/${c.status} ${sortieFa4(a)}${sortieFa4(b)}${sortieFa4(c)}`);
});
check("ledger TF-3080 vert — hors run, la seconde réservation est refusée au journal hors run ; un run ouvert ensuite la refuse aussi, en nommant le journal hors run", () => {
  const d = dossierFa8("t3080-hors-run"), hr = join(d, "forge", "hors-run.jsonl");
  if (posteFa8(ledger, hr, "D-12", "Garde-t-on le gabarit ?").status !== 0) throw new Error("hors run : première réservation refusée");
  const motifs = [/D-12 est déjà posée par l'entrée seq 1 de hors-run\.jsonl/];
  const b = posteFa8(ledger, hr, "D-12", "Un autre sujet ?");
  if (!REFUS_DECISION_FA8(b, motifs)) throw new Error(`hors run : exit ${b.status} ${sortieFa4(b)}`);
  const lf = ouvertFa8(d);
  const c = posteFa8(ledger, lf, "D-12", "Un autre sujet ?");
  if (!REFUS_DECISION_FA8(c, motifs)) throw new Error(`run ouvert : exit ${c.status} ${sortieFa4(c)}`);
  if (lignesDe(lf).length !== 1) throw new Error("une entrée a été écrite au ledger malgré le refus");
});
check("ledger TF-3080 rouge → vert — le registre commun du poste : un D-N pris pour une AUTRE question est refusé ; la MÊME question passe (casse et espaces près) ; sans question dite, seul le ledger juge", () => {
  const d = gitFa8(dossierFa8("t3080-commun"));
  registreCommunFa8(d, [{ type: "decision", n: 301, question: Q241_FA8 }, { type: "decision", n: 302, question: "Autre ?" }]);
  const lf = ouvertFa8(d);
  const meme = posteFa8(ledger, lf, "D-301", "  quel   HÉBERGEMENT retient-on pour le poste ?  ");
  if (meme.status !== 0) throw new Error(`la même question est refusée : ${sortieFa4(meme)}`);
  const autre = posteFa8(ledger, lf, "D-302", "Une question sans rapport ?");
  if (!REFUS_DECISION_FA8(autre, [/D-302 est prise au registre commun du poste \(forge-decisions\.jsonl\) pour une AUTRE question/]) || nommantFa8(lf, "D-302").length !== 0) throw new Error(`autre question : exit ${autre.status} ${sortieFa4(autre)}`);
  const sansTexte = ecrireFa4(ledger, lf, { type: "question_humain", decision: "D-302" });
  if (sansTexte.status !== 0) throw new Error(`une entrée sans question n'est pas comparable au registre : ${sortieFa4(sansTexte)}`);
  const t = gitFa8(dossierFa8("t3080-commun-temoin"));
  registreCommunFa8(t, [{ type: "decision", n: 302, question: "Autre ?" }]);
  const temoin = mutantFa4("t3080-commun", ...SANS_CONTROLE_FA8), tlf = ouvertFa8(t, temoin);
  if (posteFa8(temoin, tlf, "D-302", "Une question sans rapport ?").status !== 0) throw new Error("le témoin sans contrôle devrait écrire D-302 sur la question d'un autre");
});
{
  const reserver = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "scripts", "reserver-decision.mjs");
  if (!existsSync(reserver)) console.log(`  [NON JOUÉ] ledger TF-3080 : remède joué avec reserver-decision.mjs — outil du pilot introuvable (${reserver})`);
  else check("ledger TF-3080 vert — le remède joué : la réservation de `reserver-decision.mjs` passe cet écrivain, et sa répétition par `ledger.mjs` est refusée (D-N pris deux fois impossible)", () => {
    // reserver-decision cherche l'écrivain sous `<racine du parc>/digit-ai-forge-agents/.claude/skills/forge-agents/scripts/ledger.mjs` : un parc jetable y range CE ledger.mjs, pas celui du poste.
    const parc = mkdtempSync(join(out, "t3080-parc-")), scripts = join(parc, "digit-ai-forge-agents", ".claude", "skills", "forge-agents", "scripts");
    mkdirSync(scripts, { recursive: true });
    writeFileSync(join(scripts, "ledger.mjs"), SOURCE_LEDGER_FA4, "utf8");
    const d = gitFa8(dossierFa8("t3080-remede"));
    mkdirSync(join(d, "forge", "retours"), { recursive: true });
    const lf = ouvertFa8(d);
    const env = { ...ENV_SANS_SESSION_FA4, FORGE_ROOT: parc, PYTHONUTF8: "1" };
    const reserve = (question) => { const r = spawnSync(process.execPath, [reserver, "--question", question, "--produit", d, "--sans-fetch"], { encoding: "utf8", env }); let s = {}; try { s = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* ci-dessous */ } return { r, s }; };
    const { r, s } = reserve(Q241_FA8);
    if (r.status !== 0 || !/^D-\d+$/.test(s.reserve || "")) throw new Error(`réservation refusée : exit ${r.status} ${r.stdout} ${r.stderr}`);
    if (nommantFa8(lf, s.reserve).length !== 1) throw new Error(`la réservation n'est pas inscrite une fois : ${nommantFa8(lf, s.reserve).length}`);
    const deuxieme = ecrireFa4(ledger, lf, { type: "question_humain", decision: s.reserve, question: "Une autre session pose autre chose ?" });
    if (!REFUS_DECISION_FA8(deuxieme, [/est déjà posée par l'entrée seq/]) || nommantFa8(lf, s.reserve).length !== 1) throw new Error(`seconde réservation : exit ${deuxieme.status} ${sortieFa4(deuxieme)}`);
    const suivante = reserve("Une autre question encore ?");
    if (suivante.r.status !== 0 || suivante.s.reserve === s.reserve) throw new Error(`la réservation suivante rend le même numéro : ${suivante.r.stdout}`);
  });
}
{
  const gabarit = join(process.env.FORGE_ROOT || join(here, "..", "..", "..", "..", ".."), "digit-ai-factory", "gabarits", "ledger.py");
  const PYTHON_FA8 = ["python", "python3", "py"].find((bin) => { const r = spawnSync(bin, ["--version"], { encoding: "utf8" }); return !r.error && r.status === 0; });
  if (!existsSync(gabarit)) console.log(`  [NON JOUÉ] ledger TF-3080 : parité avec gabarits/ledger.py — gabarit du pilot introuvable (${gabarit})`);
  else if (!PYTHON_FA8) console.log("  [NON JOUÉ] ledger TF-3080 : comportement croisé avec ledger.py — aucun interpréteur python sur ce poste");
  else check("ledger TF-3080 : parité avec gabarits/ledger.py du pilot — mêmes refus et mêmes écritures sur les mêmes cas (ledger du run, journal hors run, registre commun), même entrée nommée", () => {
    const py = readFileSync(gabarit, "utf8").replace(/\r\n/g, "\n");
    if (!py.includes("def controler_decision_posee")) throw new Error("ledger.py ne porte pas `controler_decision_posee` (TF-3078) : il n'y a rien à égaler");
    const envPy = { ...ENV_SANS_SESSION_FA4, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
    // Deux produits jetables par cas : l'un écrit par ledger.py, l'autre par ledger.mjs, avec le même registre commun.
    const paire = (nom, commun) => {
      const racinePy = gitFa8(dossierFa8(`${nom}-py`)), racineMjs = gitFa8(dossierFa8(`${nom}-mjs`));
      writeFileSync(join(racinePy, "forge", "ledger.py"), py, "utf8");
      if (commun) { registreCommunFa8(racinePy, commun); registreCommunFa8(racineMjs, commun); }
      return { racinePy, racineMjs, lfMjs: join(racineMjs, "forge", "ledger.jsonl"), hrMjs: join(racineMjs, "forge", "hors-run.jsonl") };
    };
    const ecrirePy = (racine, type, options) => spawnSync(PYTHON_FA8, [join(racine, "forge", "ledger.py"), type, ...Object.entries(options).flatMap(([k, v]) => [`--${k}`, typeof v === "string" ? v : JSON.stringify(v)])], { encoding: "utf8", env: envPy, cwd: racine });
    const memeVerdict = (cas, p, m) => {
      if ((p.status === 0) !== (m.status === 0)) throw new Error(`${cas} : ledger.py ${p.status === 0 ? "écrit" : "refuse"}, ledger.mjs ${m.status === 0 ? "écrit" : "refuse"} — ${(p.stderr || "").slice(0, 200)} | ${(m.stderr || "").slice(0, 200)}`);
      const nomme = (t) => ((t || "").match(/(D-\d+) est (déjà posée par l'entrée seq \d+ de \S+|prise au registre commun du poste \(forge-decisions\.jsonl\) pour une AUTRE question)/) || [])[0];
      if (nomme(p.stderr) !== nomme(m.stderr)) throw new Error(`${cas} : l'entrée nommée diverge — ledger.py « ${nomme(p.stderr)} », ledger.mjs « ${nomme(m.stderr)} »`);
      return p.status === 0;
    };
    const a = paire("t3080-croise");
    ecrirePy(a.racinePy, "run_open", { run_id: "croise" }); ecrireFa4(ledger, a.lfMjs, { type: "run_open", substrat: "croise" });
    let refus = 0;
    for (const [cas, type, options, payload] of [
      ["première réservation", "question_humain", { decisions_posees: { "D-241": Q241_FA8 } }, { decisions_posees: { "D-241": Q241_FA8 } }],
      ["seconde, autre question, par `decision`", "question_humain", { decision: "D-241", question: "Autre sujet entièrement ?" }, { decision: "D-241", question: "Autre sujet entièrement ?" }],
      ["seconde, même question, par `decisions_posees`", "question_humain", { decisions_posees: { "D-241": Q241_FA8 } }, { decisions_posees: { "D-241": Q241_FA8 } }],
      ["numéro neuf", "question_humain", { decisions_posees: { "D-242": "Autre question ?" } }, { decisions_posees: { "D-242": "Autre question ?" } }],
      ["réponse du D-N posé", "reponse_humain", { decision: "D-241", reponse: "a" }, { decision: "D-241", reponse: "a" }],
      ["question sans numéro", "question_humain", { resume: "sans numéro" }, { resume: "sans numéro" }],
    ]) {
      if (!memeVerdict(cas, ecrirePy(a.racinePy, type, options), ecrireFa4(ledger, a.lfMjs, { type, ...payload }))) refus++;
    }
    if (refus !== 2) throw new Error(`les deux écrivains devaient refuser 2 cas sur 6, ils en refusent ${refus}`);
    const h = paire("t3080-croise-hors-run");
    for (const [cas, question] of [["hors run, première réservation", "Garde-t-on le gabarit ?"], ["hors run, seconde réservation", "Un autre sujet ?"]]) {
      memeVerdict(cas, ecrirePy(h.racinePy, "question_humain", { decisions_posees: { "D-12": question } }), ecrireFa4(ledger, h.hrMjs, { type: "question_humain", decisions_posees: { "D-12": question } }));
    }
    ecrirePy(h.racinePy, "run_open", { run_id: "croise" }); ecrireFa4(ledger, h.lfMjs, { type: "run_open", substrat: "croise" });
    if (memeVerdict("run ouvert après le hors run", ecrirePy(h.racinePy, "question_humain", { decisions_posees: { "D-12": "Un autre sujet ?" } }), ecrireFa4(ledger, h.lfMjs, { type: "question_humain", decisions_posees: { "D-12": "Un autre sujet ?" } }))) throw new Error("le run ouvert devait refuser D-12, déjà posée hors run");
    const c = paire("t3080-croise-commun", [{ type: "decision", n: 301, question: Q241_FA8 }, { type: "decision", n: 302, question: "Autre ?" }]);
    ecrirePy(c.racinePy, "run_open", { run_id: "croise" }); ecrireFa4(ledger, c.lfMjs, { type: "run_open", substrat: "croise" });
    for (const [cas, n, question] of [["registre commun, même question", "D-301", "  quel   HÉBERGEMENT retient-on pour le poste ?  "], ["registre commun, autre question", "D-302", "Une question sans rapport ?"]]) {
      memeVerdict(cas, ecrirePy(c.racinePy, "question_humain", { decisions_posees: { [n]: question } }), ecrireFa4(ledger, c.lfMjs, { type: "question_humain", decisions_posees: { [n]: question } }));
    }
    memeVerdict("registre commun, entrée sans question", ecrirePy(c.racinePy, "question_humain", { decision: "D-302" }), ecrireFa4(ledger, c.lfMjs, { type: "question_humain", decision: "D-302" }));
  });
}

// --- TF-3507 du pilot, D-345 (a) : banc-metier.mjs — rejeu d'un jeu de cas figé sur plusieurs
// configurations. Toutes les fixtures passent par l'exécutant de recette : aucun modèle appelé.
{
  const banc = join(here, "banc-metier.mjs");
  const fx = join(fixtures, "banc-metier");
  const simulateur = join(fx, "simulateur.mjs");
  const etatSim = join(out, "banc-etat"); mkdirSync(etatSim, { recursive: true });
  const jouerBanc = (args, mode = "honnete") => {
    const r = spawnSync(process.execPath, [banc, ...args], { encoding: "utf8", env: { ...process.env, BANC_METIER_SIMULATEUR: simulateur, BANC_METIER_SIMULATEUR_MODE: mode, BANC_METIER_SIMULATEUR_ETAT: etatSim } });
    let json = null; try { json = JSON.parse(r.stdout); } catch { /* sortie hors contrat */ }
    return { code: r.status, json, brut: r.stdout + r.stderr };
  };
  const jeuVert = join(fx, "jeu-vert");
  const vertes = join(fx, "configurations-vertes.json");
  const partie = (nom, configs, plafond = "40") => ["jouer", jeuVert, "--configurations", join(fx, configs), "--passage", join(out, nom), "--plafond", plafond];

  check("banc-metier : jeu vert vérifié → PASS, empreinte de 64 caractères", () => {
    const r = jouerBanc(["verifier", jeuVert]);
    if (r.code !== 0 || r.json.verdict !== "PASS" || !/^[0-9a-f]{64}$/.test(r.json.empreinte) || r.json.cas !== 4) throw new Error(r.brut.slice(0, 300));
  });
  check("banc-metier : un cas sans source → refus BM-3 avant tout appel, aucun passage ouvert (double sens)", () => {
    const v = jouerBanc(["verifier", join(fx, "jeu-rouge-sans-source")]);
    if (v.code !== 1 || !v.json.constats.some((c) => c.regle === "BM-3" && c.message.includes("c2"))) throw new Error(`verifier : ${v.brut.slice(0, 300)}`);
    const r = jouerBanc(["jouer", join(fx, "jeu-rouge-sans-source"), "--configurations", vertes, "--passage", join(out, "banc-sans-source"), "--plafond", "40"]);
    if (r.code !== 2 || r.json.appels !== 0 || existsSync(join(out, "banc-sans-source"))) throw new Error(`jouer : ${r.brut.slice(0, 300)}`);
  });
  check("banc-metier : le témoin privé de contexte perd → PASS, et le juge est le contrôle voisin", () => {
    const r = jouerBanc(partie("banc-vert", "configurations-vertes.json"));
    if (r.code !== 0 || r.json.verdict !== "PASS" || r.json.appels !== 36) throw new Error(r.brut.slice(0, 300));
    const b = JSON.parse(readFileSync(join(out, "banc-vert", "bilan.json"), "utf8"));
    const temoin = b.configurations.find((c) => c.temoin);
    if (temoin.moyenne !== 0 || b.configurations.find((c) => c.id === "a").moyenne !== 1) throw new Error("taux inattendus");
    if (b.comparaisons.find((c) => c.a === "a" && c.b === "sans-contexte").verdict !== "devant") throw new Error("a devait être devant le témoin");
    if (b.comparaisons.find((c) => c.a === "a" && c.b === "b").verdict !== "pareil") throw new Error("a et b devaient être à égalité");
    if (!b.simulation || !readFileSync(join(out, "banc-vert", "bilan.md"), "utf8").includes("SIMULATION")) throw new Error("un passage simulé doit le dire au bilan");
    const cas = JSON.parse(readFileSync(join(out, "banc-vert", "reponses", "a", "c1", "r1", "cas.json"), "utf8"));
    if (cas.artefact !== "sortie.md" || !cas.criteres[0].startsWith("REGEX:")) throw new Error("le dossier de cas remis à oracle-agent-evals est absent");
  });
  check("banc-metier : le témoin ne perd pas (réponses devinées sans matière) → FAIL, le jeu ne discrimine pas (double sens)", () => {
    const r = jouerBanc(partie("banc-devin", "configurations-vertes.json"), "devin");
    if (r.code !== 1 || r.json.verdict !== "FAIL" || !r.json.message.includes("ne discrimine pas")) throw new Error(r.brut.slice(0, 300));
  });
  check("banc-metier : modèle hors Claude → refus motivé BM-5, aucun appel, aucun passage ouvert", () => {
    const r = jouerBanc(partie("banc-hors-claude", "configurations-hors-claude.json"));
    if (r.code !== 2 || r.json.regle !== "BM-5" || r.json.appels !== 0 || !r.json.constats[0].message.includes("mistral-small") || existsSync(join(out, "banc-hors-claude"))) throw new Error(r.brut.slice(0, 300));
  });
  check("banc-metier : modèle non autorisé à lire la matière → BM-6 ; sans témoin → BM-7", () => {
    const a = jouerBanc(partie("banc-non-autorise", "configurations-non-autorisees.json"));
    if (a.code !== 2 || !a.json.constats.some((c) => c.regle === "BM-6")) throw new Error(a.brut.slice(0, 300));
    const t = jouerBanc(partie("banc-sans-temoin", "configurations-sans-temoin.json"));
    if (t.code !== 2 || !t.json.constats.some((c) => c.regle === "BM-7")) throw new Error(t.brut.slice(0, 300));
  });
  check("banc-metier : shell entier dans autorises → BM-12 ; commande nommée → admise (double sens)", () => {
    const base = JSON.parse(readFileSync(vertes, "utf8"));
    const ecrire = (nom, regle) => { const f = join(out, nom); const d = structuredClone(base); d.configurations[0].outils = ["Read", "Bash"]; d.configurations[0].autorises = [regle]; writeFileSync(f, JSON.stringify(d)); return f; };
    const entier = jouerBanc(["jouer", jeuVert, "--configurations", ecrire("banc-shell-entier.json", "Bash"), "--passage", join(out, "banc-shell-entier"), "--plafond", "40"]);
    if (entier.code !== 2 || !entier.json.constats.some((c) => c.regle === "BM-12") || existsSync(join(out, "banc-shell-entier"))) throw new Error(`entier : ${entier.brut.slice(0, 300)}`);
    const borne = jouerBanc(["jouer", jeuVert, "--configurations", ecrire("banc-shell-borne.json", "Bash(node *)"), "--passage", join(out, "banc-shell-borne"), "--plafond", "40"]);
    if (borne.code !== 0 || borne.json.verdict !== "PASS") throw new Error(`borné : ${borne.brut.slice(0, 300)}`);
  });
  check("banc-metier : plafond absent ou trop bas → BM-8 avant tout appel", () => {
    const sans = jouerBanc(["jouer", jeuVert, "--configurations", vertes, "--passage", join(out, "banc-sans-plafond")]);
    if (sans.code !== 2 || sans.json.regle !== "BM-8") throw new Error(sans.brut.slice(0, 300));
    const bas = jouerBanc(partie("banc-plafond-bas", "configurations-vertes.json", "35"));
    if (bas.code !== 2 || bas.json.regle !== "BM-8" || existsSync(join(out, "banc-plafond-bas"))) throw new Error(bas.brut.slice(0, 300));
  });
  check("banc-metier : exécutant en panne → SKIP sans verdict, puis reprise du même passage → PASS", () => {
    const panne = jouerBanc(partie("banc-reprise", "configurations-vertes.json", "80"), "panne");
    if (panne.code !== 2 || panne.json.verdict !== "SKIP" || !panne.json.message.includes("sans réponse jugée")) throw new Error(`panne : ${panne.brut.slice(0, 300)}`);
    const b = JSON.parse(readFileSync(join(out, "banc-reprise", "bilan.json"), "utf8"));
    if (b.comparaisons.some((c) => c.verdict !== "non-rendu")) throw new Error("une panne ne doit rendre aucun verdict de comparaison");
    const reprise = jouerBanc(partie("banc-reprise", "configurations-vertes.json", "80"));
    if (reprise.code !== 0 || reprise.json.verdict !== "PASS" || reprise.json.appels !== 72) throw new Error(`reprise : ${reprise.brut.slice(0, 300)}`);
  });
  check("banc-metier : un rejeu qui se trompe une fois → « non départagé », jamais 2 verdicts opposés", () => {
    const r = jouerBanc(partie("banc-instable", "configurations-vertes.json"), "instable");
    const b = JSON.parse(readFileSync(join(out, "banc-instable", "bilan.json"), "utf8"));
    const ab = b.comparaisons.find((c) => c.a === "a" && c.b === "b");
    const cb = b.configurations.find((c) => c.id === "b");
    if (r.code !== 0 || ab.verdict !== "non-departage" || cb.etendue !== 0.25 || cb.cas_instables.join() !== "c4") throw new Error(`${ab.verdict}, étendue ${cb.etendue}, ${cb.cas_instables}`);
  });
  check("banc-metier : jeu modifié après l'ouverture du passage → BM-11, le rejeu ne reprend pas", () => {
    const copie = join(out, "banc-jeu-copie");
    mkdirSync(join(copie, "matiere"), { recursive: true });
    writeFileSync(join(copie, "jeu.json"), readFileSync(join(jeuVert, "jeu.json")));
    writeFileSync(join(copie, "matiere", "regles-de-vente.md"), readFileSync(join(jeuVert, "matiere", "regles-de-vente.md")));
    const args = ["jouer", copie, "--configurations", vertes, "--passage", join(out, "banc-fige"), "--plafond", "80"];
    if (jouerBanc(args).code !== 0) throw new Error("premier passage attendu vert");
    appendFileSync(join(copie, "matiere", "regles-de-vente.md"), "\n- Ligne ajoutée après coup.\n");
    const r = jouerBanc(args);
    if (r.code !== 2 || r.json.regle !== "BM-11") throw new Error(r.brut.slice(0, 300));
  });
}

rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
console.log(`\nSelf-test forge-agents : ${pass} PASS, ${failCount} FAIL`);
process.exit(failCount === 0 ? 0 : 1);
