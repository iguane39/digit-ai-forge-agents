#!/usr/bin/env node
/**
 * compile-agent-def.mjs — façade Claude Code de forge-agents.
 * Compile des définitions agent.def (sous-ensemble YAML documenté dans references/agent-def.md)
 * en subagents `.claude/agents/<id>.md`. Fail-closed : champ obligatoire manquant, champ
 * inconnu, liste d'outils vide ou id invalide => refus (exit 1), aucune écriture partielle.
 *
 * MODÈLE — décision humaine D-1 (a) du pilot, 25/09/2026. Un agent compilé ne déclarait aucun
 * modèle : Claude Code lui donnait celui de la session, effort compris, et le tableau de routage
 * du pilot (CONTRAT-INTERFACE §4 : Sonnet par défaut, Haiku pour le mécanique) ne s'appliquait à
 * aucun agent de la forge. Mesuré le 24/09 : les 2 agents d'inventaire tournaient sur Opus 5.5 à
 * l'effort maximal. Le champ optionnel `modele` porte désormais un NOM DE FAMILLE (haiku, sonnet,
 * opus, fable) ou `inherit`, compilé en `model:` ; absent, il vaut `sonnet`, le défaut du tableau.
 * Un identifiant (`claude-opus-5-5`, `claude-sonnet-4-5-20250929`) est REFUSÉ : il épinglerait une
 * version, et l'agent ne suivrait plus la suivante.
 *
 * EFFORT — TF-1561, décision D-5 (a) du 01/10/2026, sur le résultat du rejeu D-6 (a). Mesuré le
 * 01/10/2026 : les sous-agents du pilot servaient leurs réponses à l'effort de la session (456
 * réponses Sonnet 5 à `max`, par héritage). Le rejeu figé (6 tâches, 38 exécutions,
 * `output/03-etudes/20261001-etude-resultats-rejeu-opus-5-5.md` du pilot) retient `high` sur les 6
 * tâches, et `medium` sur 5 seulement : il échoue 2 fois sur 2 sur la réparation de code. Le champ
 * optionnel `effort` (low | medium | high | xhigh | max | inherit) est compilé en `effort:` ;
 * absent, il vaut `high`, le seul niveau retenu partout. Deux exceptions, dites dans le corps de
 * l'agent : `modele: inherit` sans effort reprend celui de la session, et `haiku`, absent du rejeu,
 * ne reçoit pas de défaut — un effort déclaré lui est compilé tel quel.
 *
 * LEDGER — TF-2620, décision humaine du 16/11/2026. Le corps de tout agent prescrivait « Consigner chaque étape au
 * ledger du run », y compris à un agent dont le contrat fait du rapport la seule sortie (agents de campagne du pilot) :
 * le pilot remplaçait la phrase après la compilation. Le champ optionnel `ledger` (ecriture | rapport) se déclare à la
 * source : `rapport` compile la prescription « proposer les entrées de ledger dans le rapport final, la session les
 * écrit » ; absent ou `ecriture`, la phrase d'avant reste, car un agent de produit écrit légitimement au ledger du run.
 *
 * Usage : node compile-agent-def.mjs <def1.yaml> [def2.yaml ...] --out <dir>
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { pathToFileURL } from "node:url";

const MANDATORY = ["id", "mandat", "outils", "arbitre", "entrees", "sorties"];
const OPTIONAL = ["parallel", "skill", "expert_refs", "provenance", "modele", "effort", "ledger"];
// Noms de famille admis (CONTRAT-INTERFACE §4 du pilot) ; `inherit` reprend le modèle de la session.
export const MODELES = ["haiku", "sonnet", "opus", "fable", "inherit"];
export const MODELE_DEFAUT = "sonnet";
// TF-1561 — niveaux d'effort de Claude Code ; `inherit` reprend l'effort de la session.
export const EFFORTS = ["low", "medium", "high", "xhigh", "max", "inherit"];
export const EFFORT_DEFAUT = "high";
// TF-2620 — qui écrit le ledger du run. `ecriture` (défaut) : l'agent consigne ses étapes lui-même, comme un agent de
// produit qui tient le ledger du run. `rapport` : le rapport de l'agent est sa seule sortie, il y propose ses entrées de
// ledger et la session qui l'a lancé les écrit (contrat d'agent de campagne du pilot).
export const LEDGERS = ["ecriture", "rapport"];
export const LEDGER_DEFAUT = "ecriture";
/** L'effort compilé d'une définition, ou null quand l'agent hérite (aucune ligne `effort:`). */
export function effortDe(def) {
  const declare = typeof def.effort === "string" ? def.effort.trim() : "";
  if (declare) return declare === "inherit" ? null : declare;
  const modele = def.modele ? def.modele.trim() : MODELE_DEFAUT;
  return modele === "inherit" || modele === "haiku" ? null : EFFORT_DEFAUT;
}

function fail(msg) { console.error(`[REFUS] ${msg}`); process.exit(1); }

function stripQuotes(s) {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))
    return s.slice(1, -1);
  return s;
}

function parseInlineArray(s) {
  const inner = s.trim().replace(/^\[/, "").replace(/\]$/, "").trim();
  if (inner === "") return [];
  return inner.split(",").map((x) => stripQuotes(x));
}

function parseInlineObject(s) {
  const inner = s.trim().replace(/^\{/, "").replace(/\}$/, "").trim();
  const obj = {};
  for (const part of inner.split(",")) {
    const i = part.indexOf(":");
    if (i === -1) fail(`objet inline invalide : ${s}`);
    obj[stripQuotes(part.slice(0, i))] = stripQuotes(part.slice(i + 1));
  }
  return obj;
}

/** Parseur du sous-ensemble YAML d'agent.def (clés racine, listes "- ", inline [..] et {..}). */
export function parseAgentDef(text, file) {
  const doc = {};
  let currentKey = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^[A-Za-z_][\w]*:/.test(line)) {
      const i = line.indexOf(":");
      const key = line.slice(0, i).trim();
      const val = line.slice(i + 1).trim();
      currentKey = key;
      if (val === "") doc[key] = [];
      else if (val.startsWith("[")) doc[key] = parseInlineArray(val);
      else if (val.startsWith("{")) doc[key] = parseInlineObject(val);
      else doc[key] = stripQuotes(val);
    } else if (/^\s+-\s+/.test(line)) {
      if (!currentKey || !Array.isArray(doc[currentKey]))
        fail(`${file}: élément de liste hors liste (« ${line.trim()} »)`);
      const item = line.replace(/^\s+-\s+/, "").trim();
      doc[currentKey].push(item.startsWith("{") ? parseInlineObject(item) : stripQuotes(item));
    } else {
      fail(`${file}: ligne non reconnue par le sous-ensemble agent.def : « ${line.trim()} »`);
    }
  }
  return doc;
}

export function validate(def, file) {
  for (const k of Object.keys(def))
    if (!MANDATORY.includes(k) && !OPTIONAL.includes(k))
      fail(`${file}: champ inconnu « ${k} » (6 champs obligatoires max + ${OPTIONAL.join("/")})`);
  for (const k of MANDATORY) {
    const v = def[k];
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0))
      fail(`${file}: champ obligatoire manquant ou vide « ${k} »`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(def.id)) fail(`${file}: id invalide « ${def.id} » (slug attendu)`);
  if (!Array.isArray(def.outils)) fail(`${file}: outils doit être une liste fermée`);
  if (!Array.isArray(def.arbitre)) fail(`${file}: arbitre doit être une liste de critères`);
  for (const side of ["entrees", "sorties"])
    for (const e of def[side])
      if (typeof e !== "object" || !e.artefact)
        fail(`${file}: ${side} — chaque élément doit être { artefact: …, ${side === "entrees" ? "de" : "vers"}: … }`);
  // modele (optionnel) — un nom de famille, jamais un identifiant qui épinglerait une version.
  if (def.modele !== undefined) {
    const m = typeof def.modele === "string" ? def.modele.trim() : "";
    if (!MODELES.includes(m))
      fail(`${file}: modele « ${def.modele} » refusé — un agent désigne son modèle par NOM DE FAMILLE ` +
        `(${MODELES.join(" | ")}), jamais par identifiant : un identifiant épingle une version et l'agent ` +
        `ne suit plus la suivante (CONTRAT-INTERFACE §4 du pilot, décision D-1 (a) du 25/09/2026)`);
  }
  // effort (optionnel) — un niveau de Claude Code, ou `inherit` (TF-1561).
  if (def.effort !== undefined) {
    const e = typeof def.effort === "string" ? def.effort.trim() : "";
    if (!EFFORTS.includes(e))
      fail(`${file}: effort « ${def.effort} » refusé — niveaux admis : ${EFFORTS.join(" | ")} (TF-1561)`);
  }
  // ledger (optionnel) — qui écrit le ledger du run : l'agent (`ecriture`, défaut) ou la session, sur proposition du rapport (TF-2620).
  if (def.ledger !== undefined) {
    const l = typeof def.ledger === "string" ? def.ledger.trim() : "";
    if (!LEDGERS.includes(l))
      fail(`${file}: ledger « ${def.ledger} » refusé — valeurs admises : ${LEDGERS.join(" | ")} (TF-2620)`);
  }
  // provenance (optionnel) — traçabilité d'une capacité importée d'une source externe.
  // { source, author, confidence, date } ; confidence ∈ [0,1]. Fail-closed si présent mais mal formé.
  if (def.provenance !== undefined) {
    const p = def.provenance;
    if (typeof p !== "object" || Array.isArray(p))
      fail(`${file}: provenance doit être un objet { source: …, author: …, confidence: …, date: … }`);
    for (const k of ["source", "author", "confidence", "date"])
      if (p[k] === undefined || p[k] === "")
        fail(`${file}: provenance — sous-champ obligatoire manquant « ${k} »`);
    const c = Number(p.confidence);
    if (!Number.isFinite(c) || c < 0 || c > 1)
      fail(`${file}: provenance.confidence « ${p.confidence} » hors bornes — attendu un nombre dans [0,1]`);
  }
}

function render(def) {
  const lines = [];
  lines.push("---");
  lines.push(`name: ${def.id}`);
  lines.push(`description: ${def.mandat}`);
  lines.push(`tools: ${def.outils.join(", ")}`);
  const modele = def.modele ? def.modele.trim() : MODELE_DEFAUT;
  lines.push(`model: ${modele}`);
  const effort = effortDe(def);
  if (effort) lines.push(`effort: ${effort}`);
  lines.push("---");
  lines.push("");
  lines.push(`# ${def.id}`);
  lines.push("");
  lines.push(modele === "inherit"
    ? "Modèle : celui de la session (`inherit`), effort compris, par choix explicite de la définition ; la version servie se lit au ledger du run (`modele_version`)."
    : `Modèle : famille \`${modele}\`${def.modele ? "" : " (défaut du routage, aucun modèle déclaré)"} ; le nom suit la dernière version, et la version servie se lit au ledger du run (\`modele_version\`).`);
  const declare = typeof def.effort === "string" && def.effort.trim();
  lines.push(effort
    ? `Effort : \`${effort}\`${declare ? "" : " (défaut du rejeu D-6 (a) du 01/10/2026, aucun effort déclaré)"} (TF-1561).`
    : declare
      ? "Effort : celui de la session (`inherit`), par choix explicite de la définition (TF-1561)."
      : modele === "inherit"
        ? "Effort : celui de la session, avec le modèle (TF-1561)."
        : "Effort : celui de la session — `haiku` est absent du rejeu D-6 (a) et ne reçoit pas de défaut ; déclarer `effort` pour le fixer (TF-1561).");
  lines.push("");
  lines.push(`## Mandat`);
  lines.push(def.skill ? `${def.mandat} — mandat opératoire : charger le skill \`${def.skill}\`.` : def.mandat);
  lines.push("");
  lines.push(`## Arbitre — critères binaires figés (arbitrage à charge)`);
  for (const c of def.arbitre) lines.push(`- [ ] ${c} — ✓ seulement avec preuve citable, ✗ avec raison réexploitable`);
  lines.push("");
  lines.push(`## Entrées (seules lectures autorisées)`);
  for (const e of def.entrees) lines.push(`- ${e.artefact} (de : ${e.de ?? "entrant humain"})`);
  lines.push("");
  lines.push(`## Sorties (chacune avec en-tête de provenance)`);
  for (const s of def.sorties) lines.push(`- ${s.artefact} (vers : ${s.vers ?? "livrable final"})`);
  if (def.expert_refs?.length) {
    lines.push("");
    lines.push(`## Experts consommés (fiches en statut « ok » uniquement)`);
    for (const x of def.expert_refs) lines.push(`- ${x}`);
  }
  if (def.provenance) {
    const p = def.provenance;
    lines.push("");
    lines.push(`## Provenance (capacité importée)`);
    lines.push(`- source : ${p.source} · auteur : ${p.author} · confiance : ${p.confidence} · date : ${p.date}`);
    lines.push(`- Capacité issue d'une source externe — à traiter comme hypothèse pondérée par la confiance, jamais comme vérité établie.`);
  }
  lines.push("");
  lines.push(`## Règles de frontière`);
  lines.push(`- Ne lire que les entrées déclarées ci-dessus — jamais le contexte d'autres agents.`);
  lines.push(`- Chaque sortie porte un en-tête de provenance : agent émetteur, verdict d'arbitre, hypothèses non résolues.`);
  lines.push(`- Un ✗ traverse la frontière signalé — jamais masqué. ${(def.ledger ?? LEDGER_DEFAUT).trim() === "rapport"
    ? "Proposer chaque étape comme entrée de ledger dans le rapport final : la session qui a lancé l'agent l'écrit, jamais l'agent."
    : "Consigner chaque étape au ledger du run."}`);
  return lines.join("\n") + "\n";
}

// --- main (exécution directe seulement ; sinon module réutilisable par les oracles) ---
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  if (outIdx === -1 || !args[outIdx + 1]) fail("usage : compile-agent-def.mjs <defs…> --out <dir>");
  const outDir = args[outIdx + 1];
  const files = args.slice(0, outIdx);
  if (files.length === 0) fail("aucun fichier agent.def fourni");

  const compiled = [];
  const ids = new Set();
  for (const f of files) {
    if (!existsSync(f)) fail(`fichier introuvable : ${f}`);
    const def = parseAgentDef(readFileSync(f, "utf8"), basename(f));
    validate(def, basename(f));
    if (ids.has(def.id)) fail(`id dupliqué dans le run : « ${def.id} »`);
    ids.add(def.id);
    compiled.push({ id: def.id, content: render(def) });
  }
  // écriture atomique après validation de TOUT le lot (aucune écriture partielle)
  mkdirSync(outDir, { recursive: true });
  for (const c of compiled) writeFileSync(join(outDir, `${c.id}.md`), c.content, "utf8");
  console.log(`[OK] ${compiled.length} agent(s) compilé(s) → ${outDir}`);
}
