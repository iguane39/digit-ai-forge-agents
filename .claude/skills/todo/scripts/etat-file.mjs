#!/usr/bin/env node
/**
 * etat-file.mjs — mesure ce qui reste à traiter, retours et TODOs, et dit si la boucle du skill `todo` peut s'arrêter.
 *
 * Pourquoi il existe. Le 03/12/2026, la première passe de « Traite les retours et TODOs » s'est arrêtée avec 11 sujets
 * « travail de la session » encore ouverts ; la relecture d'intention les a jugés dus et le porteur a dû répondre
 * D-266 (a) pour faire reprendre le travail. Une boucle qui s'arrête sur une impression s'arrête trop tôt. Ce script
 * rend l'arrêt mesurable : `reste` = 0 et exit 0, sinon exit 1 avec la liste de ce qui reste.
 *
 * Il ne porte aucune doctrine et n'écrit rien. Il lit les sources du pilot (registre `todo/TODO.jsonl`, libellés
 * `todo/lib-action.mjs`, juge `oracles/oracle-boite-entree.mjs`) et, chez un produit, la bibliothèque
 * `oracles/lib-retours-produit.mjs` et `scripts/detecter-demandes-recues.mjs` du pilot.
 *
 * Usage :
 *   node etat-file.mjs [--racine <dossier>] [--pilot <dossier du pilot>] [--json] [--max <n>]
 *     --racine  le projet à mesurer (défaut : dossier courant) ; pilot si il porte todo/TODO.jsonl, produit s'il porte forge/
 *     --pilot   le pilot (défaut : $FORGE_ROOT/digit-ai-factory, parent du projet, c:/dev/digit-ai-factory, ~/.digit-ai-forge/…)
 *     --max     nombre de sujets listés par file en sortie texte (défaut 40 ; --json les rend tous)
 * Sortie : texte lisible, ou une ligne JSON avec --json.
 * Exit : 0 = rien ne reste pour la session · 1 = du travail reste · 2 = usage, pilot introuvable ou source illisible.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : undefined; };
const JSON_SORTIE = args.includes("--json");
const MAX = Number(opt("--max") || 40);
if (args.includes("--aide") || args.includes("-h")) {
  console.log("Usage : node etat-file.mjs [--racine <dossier>] [--pilot <dossier>] [--json] [--max <n>]");
  process.exit(0);
}

const racine = resolve(opt("--racine") || process.cwd());
const estPilot = (d) => d && existsSync(join(d, "todo", "TODO.jsonl")) && existsSync(join(d, "todo", "lib-action.mjs"));

function trouverPilot() {
  const candidats = [opt("--pilot"), process.env.FORGE_ROOT && join(process.env.FORGE_ROOT, "digit-ai-factory"),
    estPilot(racine) ? racine : null, join(dirname(racine), "digit-ai-factory"), join(dirname(dirname(racine)), "digit-ai-factory"),
    "c:/dev/digit-ai-factory", join(homedir(), ".digit-ai-forge", "digit-ai-factory")].filter(Boolean);
  return { pilot: candidats.find(estPilot) || null, essayes: candidats };
}

function sortir(rapport, code) {
  if (JSON_SORTIE) console.log(JSON.stringify(rapport));
  else console.log(texte(rapport));
  process.exit(code);
}

const { pilot, essayes } = trouverPilot();
if (!pilot) sortir({ outil: "etat-file", erreur: "pilot introuvable", essayes }, 2);

const lireJsonl = (f) => readFileSync(f, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));

// ---- pilot : la boîte d'entrée et le registre ----------------------------------------------------------------------
async function mesurerPilot() {
  const { actionDe, LIBELLE_ACTION } = await import(pathToFileURL(join(pilot, "todo", "lib-action.mjs")).href);
  const non_juge = [];

  // Boîte : le juge du pilot, joué tel quel. Ses FAIL sont du travail (lot non ingéré, sas oublié…).
  let boite = { verdict: "NON_RELEVE", fail: [] };
  const r = spawnSync(process.execPath, [join(pilot, "oracles", "oracle-boite-entree.mjs")], { cwd: pilot, encoding: "utf8", timeout: 180000, windowsHide: true });
  try {
    const j = JSON.parse(r.stdout);
    boite = { verdict: j.verdict, fail: (j.findings || []).filter((f) => f.statut === "FAIL").map((f) => ({ regle: f.regle, ou: f.ou, message: String(f.message || "").slice(0, 160) })) };
  } catch { non_juge.push(`oracle-boite-entree illisible (exit ${r.status}${r.error ? ", " + r.error.code : ""}) : boîte non relevée, ce n'est pas « vide »`); }
  let auSas = 0;
  try { auSas = readdirSync(join(pilot, "input", "00-retours", "_arrivee")).filter((n) => /\.tf\.jsonl$/i.test(n)).length; } catch { /* sas absent */ }

  // Registre : chaque sujet replié (création puis mises à jour), comme generer-vue.mjs.
  const etats = new Map();
  for (const e of lireJsonl(join(pilot, "todo", "TODO.jsonl"))) {
    if (e.ev === "creation") etats.set(e.id, { ...e });
    else if (e.ev === "maj" && etats.has(e.id)) Object.assign(etats.get(e.id), e);
  }
  const parAction = {};
  const session = [], nonTries = [];
  const ligne = (e) => ({ id: e.id, statut: e.statut, score: e.score?.valeur ?? null, titre: String(e.titre || "").slice(0, 140),
    forge: (e.forges_cibles_reelles || e.forges_cibles_initiales || [null])[0] });
  for (const e of etats.values()) {
    const a = actionDe(e);
    if (a === "aucune") continue;
    parAction[a] = (parAction[a] || 0) + 1;
    if (a === "session") session.push(ligne(e));
    // Un candidat est TRIÉ quand son ressort est écrit (R-58) : humain avec son motif, ou non humain avec son pourquoi.
    if (e.statut === "candidat" && !e.ressort && !e.fiche_decision?.ressort) nonTries.push(ligne(e));
  }
  const parScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || a.id.localeCompare(b.id);
  session.sort(parScore); nonTries.sort(parScore);
  const boiteReste = boite.verdict === "NON_RELEVE" ? 1 : boite.fail.length;
  // TF-3137 (07/12/2026) : un lot au sas est du travail dès son arrivée. oracle-boite-entree ne le juge en défaut qu'après
  // 24 h ; le 07/12, « reste 0 » a été rendu avec 19 lots au sas, et l'accueil a fait entrer 31 candidats. Les noms des
  // lots ne s'impriment pas : au sas, ils sont réels.
  const sas = auSas ? [{ regle: "SAS", ou: "input/00-retours/_arrivee", message: `${auSas} lot(s) à accueillir : node todo/accueillir-lot.mjs, puis node todo/ingerer-lot.mjs <sidecar> pour chacun` }] : [];
  return {
    outil: "etat-file", lieu: "pilot", racine: pilot,
    boite: { ...boite, sidecars_au_sas: auSas },
    ouverts_par_action: Object.fromEntries(Object.entries(parAction).sort((a, b) => b[1] - a[1]).map(([k, v]) => [LIBELLE_ACTION[k] || k, v])),
    files: { "sas d'arrivée": sas, "boîte d'entrée": boite.fail, "travail de la session": session, "candidats sans ressort": nonTries },
    reste: auSas + boiteReste + session.length + nonTries.length,
    non_juge: [...non_juge,
      "un sujet en attente déclarée (produit, échéance, autre poste, décision humaine) ne compte pas dans « reste » : la déclaration se relit, elle ne se mesure pas",
      "un candidat qui porte son ressort est tenu pour trié ; la justesse du ressort n'est pas jugée ici (revue-hebdo.mjs)"],
  };
}

// ---- produit : ses retours sans lot, ses lots non remis, les demandes et travaux reçus --------------------------------
async function mesurerProduit() {
  const lib = await import(pathToFileURL(join(pilot, "oracles", "lib-retours-produit.mjs")).href);
  const non_juge = [];
  const sansLot = lib.retoursSansLot(racine, pilot, { seuilH: 0 });
  if (sansLot === null) non_juge.push("ni forge/ledger.jsonl ni forge/hors-run.jsonl lisibles : retours non relevés, ce n'est pas « zéro »");
  let aRemettre = [];
  try { aRemettre = await lib.lotsARemettre(racine, pilot, { seuilH: 0 }); } catch (e) { non_juge.push(`lots à remettre non relevés : ${e.message}`); }
  let demandes = { verdict: "SANS_OBJET", constats: [] };
  try {
    const { verifier } = await import(pathToFileURL(join(pilot, "scripts", "detecter-demandes-recues.mjs")).href);
    demandes = verifier(racine);
  } catch (e) { non_juge.push(`demandes reçues non relevées : ${e.message}`); }
  let travaux = [];
  try { travaux = readdirSync(join(racine, "input", "00-travaux")).filter((n) => /^pilot - TRAVAUX - .+\.md$/i.test(n)); } catch { /* boîte absente */ }
  non_juge.push(`${travaux.length} lot(s) de travaux du pilot dans input/00-travaux : leur traitement se lit aux « Écarts assumés » et au carnet docs/projet/TODO-PRODUIT.md, pas ici`);
  non_juge.push("le reste-à-faire de docs/projet/TODO-PRODUIT.md n'est pas compté : sa forme varie d'un produit à l'autre");
  const demandesFail = (demandes.constats || []).filter((c) => c.statut === "FAIL").map((c) => ({ fichier: c.fichier, message: c.message }));
  const sl = (sansLot || []).map((x) => ({ seq: x.seq, jours: x.jours, classe: x.classe, horsRun: x.horsRun, classeInconnue: x.classeInconnue }));
  return {
    outil: "etat-file", lieu: "produit", racine, pilot,
    files: { "retours sans lot": sl, "lots à remettre": aRemettre, "demandes reçues non enregistrées": demandesFail },
    lots_de_travaux_recus: travaux.length,
    reste: sl.length + aRemettre.length + demandesFail.length + (sansLot === null ? 1 : 0),
    non_juge,
  };
}

function texte(r) {
  if (r.erreur) return `etat-file : ${r.erreur}\nChemins essayés :\n- ${(r.essayes || []).join("\n- ")}`;
  const l = [`État de la file — ${r.lieu} (${basename(r.racine)}) — reste ${r.reste}${r.reste ? "" : " : la boucle peut s'arrêter"}`];
  if (r.boite) l.push(`Boîte d'entrée : ${r.boite.verdict}, ${r.boite.fail.length} défaut(s), ${r.boite.sidecars_au_sas} sidecar(s) au sas`);
  if (r.ouverts_par_action) l.push(`Ouverts par action : ${Object.entries(r.ouverts_par_action).map(([k, v]) => `${k} ${v}`).join(" · ") || "aucun"}`);
  for (const [nom, items] of Object.entries(r.files)) {
    l.push(`\n## ${nom} : ${items.length}`);
    for (const it of items.slice(0, MAX)) {
      if (it.id) l.push(`- ${it.id} [${it.statut}, score ${it.score ?? "?"}${it.forge ? ", " + it.forge : ""}] ${it.titre}`);
      else if (it.regle) l.push(`- ${it.regle} ${it.ou || ""} — ${it.message}`);
      else if (it.seq !== undefined) l.push(`- seq ${it.seq}${it.horsRun ? " (hors run)" : ""}, ${it.jours ?? "?"} j, classe ${it.classe || "absente"}${it.classeInconnue ? " (inconnue du pilot)" : ""}`);
      else l.push(`- ${it.nom || it.fichier} ${it.message || (it.parvenu === false ? "— jamais parvenu au pilot" : it.parvenu ? "— parvenu, statut à mettre à jour" : "")}`);
    }
    if (items.length > MAX) l.push(`- … et ${items.length - MAX} autre(s) (--max ou --json)`);
  }
  if (r.lots_de_travaux_recus !== undefined) l.push(`\nLots de travaux du pilot reçus : ${r.lots_de_travaux_recus}`);
  l.push(`\nNon jugé :\n- ${r.non_juge.join("\n- ")}`);
  return l.join("\n");
}

try {
  const rapport = estPilot(racine) ? await mesurerPilot()
    : existsSync(join(racine, "forge")) ? await mesurerProduit()
    : null;
  if (!rapport) sortir({ outil: "etat-file", erreur: `${racine} n'est ni le pilot (todo/TODO.jsonl) ni un produit instancié (forge/)`, essayes: [racine] }, 2);
  sortir(rapport, rapport.reste === 0 ? 0 : 1);
} catch (e) {
  sortir({ outil: "etat-file", erreur: `source illisible : ${e.message}`, essayes: [pilot] }, 2);
}
