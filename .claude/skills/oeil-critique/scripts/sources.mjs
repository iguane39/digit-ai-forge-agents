#!/usr/bin/env node
/**
 * sources.mjs — ce que la conversation ne montre pas, relevé pour l'analyse : les produits, l'existant,
 * les process silencieux. Chaque relevé est un résumé chiffré, pseudonymisé, que l'agent de la mission
 * lit comme une donnée.
 *
 * Pourquoi il existe (D-95 (b) du 29/10/2026, fiche `output/03-etudes/Digit-AI - Fiche - Oeil critique
 * actions pour tenir les 8 demandes - 20261029c.md` du pilot, actions 1 à 3). La version 1.1 ne lisait
 * que les transcripts et le journal git. Elle ne voyait donc ni une correction qui n'atteint pas les
 * produits (demande du 03/09), ni le code et les items clos (17/09), ni un process coûteux dont
 * personne ne parle (20/10). Chaque source avait déjà son script ou son fichier au pilot : ce module
 * les lit, il ne relance rien qui écrive.
 *
 * Usage :
 *   node sources.mjs produits   --depuis <iso> [--pilot <chemin>]
 *       → héritage des produits au dernier relevé d'ouverture (`todo/HERITAGE-RELEVES.jsonl`), items
 *         corrigés de la période (sans « descente déclarée » : vraie pour 106 sur 106 le 29/10/2026,
 *         elle ne disait rien), traces de mobilisation des forges
 *         (`forge/mobilisation.jsonl` des produits relevés à l'ouverture), chaque produit nommé par
 *         `scripts/lib-pseudonyme-produit.mjs` du pilot : un produit hors table n'est jamais nommé.
 *   node sources.mjs existant   --depuis <iso> [--pilot <chemin>]
 *       → contrôles sans appelant (`scripts/relever-appelants.mjs --json`), contrôles injoignables
 *         (`oracles/oracle-controles-injoignables.mjs --json`), items clos de la période sans gain
 *         constaté, lots de retours de la période et le sort de leurs items.
 *   node sources.mjs silencieux --depuis <iso> [--profils <d1;d2>] [--pilot <chemin>]
 *       → durée des hooks lue aux transcripts (jamais relancés ; au-dessus de `PLAFOND_HOOK_MS`, 1.6.4, une exécution se compte à
 *         part dans `hors_plafond`, hors médiane, maximum et total), familles d'avertissements du relevé
 *         d'ouverture par nombre de sessions, domaines d'oracle sans un échec sur la période. Un nom de
 *         répertoire du parc cité par un avertissement passe par `pseudonymeProduit` comme celui d'un
 *         produit (1.3.3, D-106 (b)) ; les dépôts de l'écosystème (`estDepotEcosysteme`) restent nommés.
 *   node sources.mjs --self-test
 * Sortie JSON, exit 0 / 1 (refus) / 2 (usage).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { homedir, tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { pilot, valeur, transcripts } from "./lib.mjs";

const lignesJson = (f) => existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];

/** L'état courant de chaque item du registre : ses événements fusionnés dans l'ordre. */
export function etatRegistre(racine) {
  const etats = new Map();
  for (const ev of lignesJson(join(racine, "todo", "TODO.jsonl"))) if (ev.id) etats.set(ev.id, { ...(etats.get(ev.id) || {}), ...ev });
  return etats;
}

const jourDe = (iso) => String(iso).slice(0, 10);
const corrigesDepuis = (etats, depuis) => [...etats.values()].filter((x) => x.statut === "corrige" && jourDe(x.date_correction || x.ts) >= jourDe(new Date(Date.parse(depuis)).toISOString()));

function jouer(racine, script, args) {
  const r = spawnSync(process.execPath, [join(racine, script), ...args], { cwd: racine, encoding: "utf8", timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
  try { const s = String(r.stdout); return JSON.parse(s.slice(s.indexOf("{"))); } catch { return { illisible: true, exit: r.status, tete: String(r.stderr || r.stdout || "").slice(0, 200) }; }
}

/** Les forges du parc : les dossiers `digit-ai-forge-*` voisins du pilot qui portent un dépôt git. */
const forgesDu = (racine) => {
  const parc = join(racine, "..");
  try { return readdirSync(parc, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith("digit-ai-forge-") && existsSync(join(parc, d.name, ".git"))).map((d) => join(parc, d.name)); } catch { return []; }
};

/** Items en cours ou décidés dont le dernier événement a plus de `jours` jours (1.3.0, D-97 (a)). */
export function itemsDormants(racine, maintenant = Date.now(), jours = 14) {
  const etats = new Map(), dernier = new Map();
  for (const ev of lignesJson(join(racine, "todo", "TODO.jsonl"))) if (ev.id) { etats.set(ev.id, { ...(etats.get(ev.id) || {}), ...ev }); dernier.set(ev.id, ev.ts); }
  return [...etats.values()].filter((x) => x.statut === "en_cours" || x.statut === "decide")
    .map((x) => ({ id: x.id, statut: x.statut, jours: Math.floor((maintenant - Date.parse(dernier.get(x.id))) / 864e5), titre: String(x.titre || "").slice(0, 120) }))
    .filter((x) => x.jours > jours).sort((a, b) => b.jours - a.jours);
}

// ── Action 1 : les produits ─────────────────────────────────────────────────────────────────────
// 1.3.0 : `lotsDe(chemin)` rend les lots restés « a_remettre » chez un produit (lotsARemettre du pilot) ;
// seuls le pseudonyme du produit et des comptes sortent, jamais le nom d'un lot, qui porte le nom réel.
export async function produits(racine, depuis, pseudoProduit, lotsDe = null) {
  const her = lignesJson(join(racine, "todo", "HERITAGE-RELEVES.jsonl")).pop() || null;
  const heritage = her ? {
    releve_le: her.ts, contrat: her.contrat,
    produits: her.produits.map((p) => ({ produit: p.produit, absents: p.absents, divergents: p.divergents, incomplets: p.incomplets, total: p.total }))
      .sort((a, b) => (b.absents + b.divergents) - (a.absents + a.divergents)),
  } : null;
  const corrections = corrigesDepuis(etatRegistre(racine), depuis).map((x) => ({ id: x.id, titre: String(x.titre || "").slice(0, 140), date_correction: x.date_correction || null }));
  let chemins = [];
  try { chemins = Object.keys(JSON.parse(readFileSync(join(racine, ".oracles", "produits-au-demarrage.json"), "utf8")).produits || {}); } catch { /* aucun relevé des produits : dit par la liste vide */ }
  const depuisMs = Date.parse(depuis);
  const mobilisation = chemins.map((p) => {
    const lignes = lignesJson(join(p, "forge", "mobilisation.jsonl")).filter((l) => Date.parse(l.ts) >= depuisMs);
    const ecartees = {};
    for (const l of lignes) for (const [forge, v] of Object.entries(l.verdicts || {})) if (v && v.verdict === "ecartee") ecartees[forge] = (ecartees[forge] || 0) + 1;
    return { produit: pseudoProduit(relative(join(racine, ".."), p).replaceAll("\\", "/")), demandes_tracees: lignes.length, ecartees };
  });
  const lotsEnAttente = [];
  if (lotsDe) for (const p of chemins) {
    let l = [];
    try { l = await lotsDe(p); } catch { continue; }
    if (l.length) lotsEnAttente.push({ produit: pseudoProduit(relative(join(racine, ".."), p).replaceAll("\\", "/")), a_remettre: l.length, jamais_parvenus: l.filter((x) => x.parvenu === false).length, plus_ancien_j: Math.max(...l.map((x) => x.jours)) });
  }
  return { heritage, corrections, mobilisation, produits_sans_trace: mobilisation.filter((m) => !m.demandes_tracees).length, lots_a_remettre: lotsEnAttente };
}

// ── Action 2 : l'existant ───────────────────────────────────────────────────────────────────────
export function lots(racine, depuis, etats) {
  const dossier = join(racine, "input", "00-retours");
  const noms = [];
  const marcher = (d) => { if (!existsSync(d)) return; for (const n of readdirSync(d, { withFileTypes: true })) { if (n.isDirectory()) marcher(join(d, n.name)); else if (/ - RETOURS - \d{8}[a-z]*\.md$/.test(n.name)) noms.push(n.name.replace(/\.md$/, "")); } };
  marcher(dossier);
  const borne = jourDe(new Date(Date.parse(depuis)).toISOString()).replaceAll("-", "");
  const items = [...etats.values()];
  return noms.filter((n) => (/(\d{8})[a-z]*$/.exec(n) || [])[1] >= borne).sort().map((n) => {
    const lies = items.filter((x) => JSON.stringify(x).includes(n));
    const statuts = {};
    for (const x of lies) statuts[x.statut || "?"] = (statuts[x.statut || "?"] || 0) + 1;
    return { lot: n, items: lies.length, statuts };
  });
}

/** Code non appelé d'un dépôt, contrôles et tous scripts ; une forge à 0 contrôle est dite aveugle (1.3.0). */
export function appelantsDe(depot, jouerAppelants) {
  const c = jouerAppelants(depot, false), s = jouerAppelants(depot, true);
  if (c.illisible || s.illisible) return { illisible: true };
  return { controles: c.controles, controles_sans_appelant: c.nombre_sans_appelant, scripts: s.controles, scripts_sans_appelant: s.nombre_sans_appelant, aveugle: c.controles === 0 };
}

/** Écarts entre versions livrées et montées, par forge (`maj-versions-livrees.mjs --constat`). */
export function versionsLivrees(forges) {
  return forges.filter((f) => existsSync(join(f, "maj-versions-livrees.mjs"))).map((f) => {
    const r = spawnSync(process.execPath, [join(f, "maj-versions-livrees.mjs"), "--constat"], { cwd: f, encoding: "utf8", timeout: 60000 });
    return { forge: f.split(/[\\/]/).pop(), ecarts: (r.stdout.match(/^\s+· .*$/gm) || []).map((l) => l.trim().slice(2)) };
  }).filter((v) => v.ecarts.length);
}

// 1.5.0 (10/11/2026, demande humaine « coupler avec simplify & code-review », A-1) : le code dupliqué.
// `code-review` et `simplify` ne lisent que les modifications de la période ; une copie ancienne entre
// deux forges ne s'y voit jamais. Le relevé compare des fenêtres de lignes utiles entre fichiers suivis.
const EST_CODE = /\.(mjs|cjs|js|py|ps1|sh)$/i;
// Écartés : dépendances, environnements, copies de travail, fixtures (une fixture copie exprès), sorties.
const HORS_DOUBLONS = /(^|\/)(node_modules|\.venv|venv|worktrees|fixtures?|vendor|dist|build)\//i;
export const FENETRE_DOUBLON = 12;
/** Une ligne normalisée, ou null si elle ne porte rien : vide, commentaire, ponctuation seule. */
export const ligneUtile = (l) => {
  const t = String(l).trim().replace(/\s+/g, " ");
  return t.length < 4 || /^(\/\/|\/\*|\*|#)/.test(t) || /^[\s{}()[\];,.]+$/.test(t) ? null : t;
};
// Empreinte non cryptographique (cyrb53, 53 bits) : une clé de regroupement, jamais une preuve d'intégrité.
const cle = (s) => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
};
const fichiersSuivis = (depot) => {
  const r = spawnSync("git", ["-C", depot, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.split("\0").filter(Boolean) : [];
};
/**
 * Les paires de fichiers qui partagent au moins une fenêtre de `fenetre` lignes utiles consécutives,
 * entre les dépôts donnés (le pilot et ses forges). Une répétition dans un même fichier ne compte pas.
 * `fenetres_communes` + `fenetre` - 1 donne le nombre de lignes communes quand la copie est d'un seul tenant.
 */
export function doublons(depots, lister = fichiersSuivis, fenetre = FENETRE_DOUBLON) {
  const vus = new Map();
  let lus = 0;
  for (const depot of depots) {
    const nom = depot.split(/[\\/]/).pop();
    for (const rel of lister(depot)) {
      if (!EST_CODE.test(rel) || HORS_DOUBLONS.test(rel)) continue;
      let texte; try { texte = readFileSync(join(depot, rel), "utf8"); } catch { continue; }
      lus++;
      const lignes = texte.split(/\r?\n/).map(ligneUtile).filter(Boolean);
      const id = `${nom}:${rel}`, deja = new Set();
      for (let i = 0; i + fenetre <= lignes.length; i++) {
        const k = cle(lignes.slice(i, i + fenetre).join("\n"));
        if (deja.has(k)) continue;
        deja.add(k);
        const ids = vus.get(k);
        if (ids) ids.push(id); else vus.set(k, [id]);
      }
    }
  }
  const paires = new Map();
  for (const ids of vus.values()) {
    if (ids.length < 2) continue;
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const p = ids[a] < ids[b] ? `${ids[a]}\t${ids[b]}` : `${ids[b]}\t${ids[a]}`;
      paires.set(p, (paires.get(p) || 0) + 1);
    }
  }
  const liste = [...paires].map(([p, n]) => { const [a, b] = p.split("\t"); return { a, b, fenetres_communes: n, entre_depots: a.split(":")[0] !== b.split(":")[0] }; })
    .sort((x, y) => y.fenetres_communes - x.fenetres_communes);
  return { fenetre, fichiers_lus: lus, paires: liste.length, paires_entre_depots: liste.filter((x) => x.entre_depots).length, liste: liste.slice(0, 30) };
}

export function existant(racine, depuis) {
  // D-97 (a) : le relevé du pilot exclut désormais les copies de travail ; il se joue aussi sur chaque forge.
  const jouerAppelants = (depot, tous) => jouer(racine, "scripts/relever-appelants.mjs", ["--racine", depot, "--json", ...(tous ? ["--tous-scripts"] : [])]);
  const app = jouer(racine, "scripts/relever-appelants.mjs", ["--json"]);
  const scripts = jouer(racine, "scripts/relever-appelants.mjs", ["--json", "--tous-scripts"]);
  const inj = jouer(racine, "oracles/oracle-controles-injoignables.mjs", ["--json"]);
  const etats = etatRegistre(racine);
  const clos = corrigesDepuis(etats, depuis);
  const forges = forgesDu(racine);
  const copies = existsSync(join(racine, "scripts", "nettoyer-copies.mjs")) ? jouer(racine, "scripts/nettoyer-copies.mjs", ["--json"]) : { illisible: true, tete: "scripts/nettoyer-copies.mjs absent" };
  return {
    sans_appelant: app.illisible ? app : { controles: app.controles, nombre: app.nombre_sans_appelant, liste: (app.sansAppelant || []).slice(0, 40) },
    scripts_sans_appelant: scripts.illisible ? scripts : { scripts: scripts.controles, nombre: scripts.nombre_sans_appelant, liste: (scripts.sansAppelant || []).slice(0, 40) },
    forges: forges.map((f) => ({ forge: f.split(/[\\/]/).pop(), ...appelantsDe(f, jouerAppelants) })),
    versions_livrees: versionsLivrees(forges),
    doublons: doublons([racine, ...forges]),
    items_dormants: itemsDormants(racine),
    copies_et_branches: copies.illisible ? copies : { copies: copies.copies.length, copies_supprimables: copies.supprimables.copies, branches_sans_copie: copies.branches.length, branches_supprimables: copies.supprimables.branches },
    injoignables: inj.illisible ? inj : { verdict: inj.verdict, en_defaut: (inj.findings || []).filter((f) => f.statut === "FAIL").map((f) => ({ regle: f.regle, message: String(f.message).slice(0, 300) })) },
    items_clos: clos.length,
    clos_sans_gain_constate: clos.filter((x) => !String(x.gains_constates || "").trim()).map((x) => ({ id: x.id, titre: String(x.titre || "").slice(0, 140) })),
    lots: lots(racine, depuis, etats),
  };
}

// ── Action 3 : les process silencieux ───────────────────────────────────────────────────────────
/** Le nom court d'une commande de hook : le script, et le mot qui le suit s'il n'est pas une option. */
export const nomCommande = (c) => {
  const m = /([\w.-]+\.(?:mjs|cjs|js|py|cmd|sh|ps1))["']?(?:\s+([a-z][\w-]*))?/i.exec(String(c));
  return m ? (m[2] ? `${m[1]} ${m[2]}` : m[1]) : String(c).slice(0, 60);
};
/** Une ligne d'avertissement du relevé, réduite à sa famille : chiffres et chemins effacés. */
export const famille = (l) => l.replace(/[A-Z]:[\\/][^\s,;)]*|`[^`]*`/g, "…").replace(/\d+([.,]\d+)?/g, "N").replace(/\s+/g, " ").trim().slice(0, 110);
const ALERTE = /\[avert\]|DÉFAUT|DÉRIVE|NON mesur|NON PROTÉG|ILLISIBLE|verdict FAIL|\bFAIL\b|DÉCLENCHEUR|À TRAITER/;

// 1.6.4 (A3-20261223) — PLAFOND D'UNE DURÉE DE HOOK. Le fait, mesuré le 23/12/2026 sur 3 197 exécutions du 16 au 23/12 (36 hooks) : la plus
// longue durée plausible est de 123 091 ms, mais un hook de fin de tour compte 35 178 697 ms (9,8 heures) et 10 hooks d'avant outil un maximum
// de 775 104 à 775 353 ms. Le plus long réglage synchrone du pilot est de 240 s (`hook-ouverture`) : ces durées dépassent le délai que le harnais
// laisse à ces hooks, et mesurent le poste en veille ou la session suspendue (lecture probable), pas le hook. Au-dessus du plafond, une exécution
// se compte à part, par hook (`hors_plafond`), et sort de la médiane, du maximum et du total. Le plafond, 300 000 ms, est ce réglage de 240 s
// plus une marge de 60 s. LIMITE DÉCLARÉE : une durée longue et VRAIE au-dessus du plafond est écartée aussi. Le hook asynchrone
// `hook-suivi-agents --veille` déclare 1 200 s ; aucune de ses exécutions mesurées ne dépasse 16 s, et toute exécution écartée reste visible
// dans `hors_plafond`, avec son nombre et son maximum.
export const PLAFOND_HOOK_MS = 300000;

export function lireHooks(fichiers, depuisMs, anonymiser) {
  const durees = new Map(), horsPlafond = new Map(), familles = new Map(), items = new Map();
  let sessions = 0;
  for (const f of fichiers) {
    let vue = false;
    const vues = new Set();
    for (const l of readFileSync(f, "utf8").split("\n")) {
      if (!l || !l.includes('"attachment"')) continue;
      let o; try { o = JSON.parse(l); } catch { continue; }
      if (o.type !== "attachment" || !o.attachment || Date.parse(o.timestamp) < depuisMs) continue;
      const a = o.attachment;
      vue = true;
      if (Number.isFinite(a.durationMs) && a.command) {
        const k = `${a.hookEvent || "?"} ${nomCommande(anonymiser(a.command).texte)}`;
        const cible = a.durationMs > PLAFOND_HOOK_MS ? horsPlafond : durees;
        if (!cible.has(k)) cible.set(k, []);
        cible.get(k).push(a.durationMs);
      }
      if (a.hookEvent === "SessionStart" && /hook-ouverture/.test(String(a.command))) {
        let texte = String(a.stdout || "");
        try { texte = JSON.parse(texte).hookSpecificOutput.additionalContext || texte; } catch { /* sortie texte brute */ }
        // Les numéros d'item se lisent AVANT la normalisation, qui efface les chiffres (1.3.0).
        for (const ligne of texte.split("\n")) if (ALERTE.test(ligne)) { const f = famille(anonymiser(ligne).texte); vues.add(f); for (const id of ligne.match(/\bTF-\d+\b/g) || []) { if (!items.has(f)) items.set(f, new Set()); items.get(f).add(id); } }
      }
    }
    if (vue) sessions++;
    for (const v of vues) familles.set(v, (familles.get(v) || 0) + 1);
  }
  const med = (t) => { const s = [...t].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  return {
    sessions_lues: sessions,
    hooks: [...durees].map(([k, t]) => ({ hook: k, executions: t.length, mediane_ms: med(t), max_ms: Math.max(...t), total_ms: t.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total_ms - a.total_ms).slice(0, 15),
    hors_plafond: { plafond_ms: PLAFOND_HOOK_MS, executions: [...horsPlafond.values()].reduce((a, t) => a + t.length, 0), hooks: [...horsPlafond].map(([k, t]) => ({ hook: k, executions: t.length, max_ms: Math.max(...t) })).sort((a, b) => b.executions - a.executions || b.max_ms - a.max_ms) },
    avertissements: [...familles].map(([famille, sessions]) => ({ famille, sessions, items: [...(items.get(famille) || [])] })).sort((a, b) => b.sessions - a.sessions).slice(0, 20),
  };
}

/** Chaque famille d'avertissements rapprochée de ses items : une famille qui revient après la
 *  correction de son item survit à sa correction ; une famille sans item n'a pas de porteur (1.3.0). */
export function rapprocher(avertissements, etats) {
  return avertissements.map((a) => {
    const lies = a.items.map((id) => ({ id, statut: (etats.get(id) || {}).statut || "inconnu" }));
    return { ...a, items: lies, survit_a_sa_correction: lies.some((x) => x.statut === "corrige"), sans_porteur: !lies.length };
  });
}

export function domainesMuets(racine, depuis) {
  const depuisIso = new Date(Date.parse(depuis)).toISOString();
  const passages = new Map(), echecs = new Map();
  const marcher = (d) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      if (n.isDirectory()) { if (![".git", "node_modules", "worktrees"].includes(n.name)) marcher(p); continue; }
      if (!n.name.endsWith(".oracles.json") || !p.includes(`${sep}.oracles${sep}`)) continue;
      let j; try { j = JSON.parse(readFileSync(p, "utf8")); } catch { continue; }
      const histo = lignesJson(p.replace(/\.oracles\.json$/, ".oracles-historique.jsonl")).filter((h) => String(h.date_iso) >= depuisIso);
      if (!histo.length) continue;
      for (const r of j.resultats || []) passages.set(r.domaine, (passages.get(r.domaine) || 0) + histo.length);
      for (const h of histo) for (const f of h.fails || []) { const dom = String(f).split(":")[0]; echecs.set(dom, (echecs.get(dom) || 0) + 1); }
    }
  };
  marcher(join(racine, ".oracles"));
  return [...passages].map(([domaine, n]) => ({ domaine, passages: n, echecs: echecs.get(domaine) || 0 })).filter((d) => !d.echecs).sort((a, b) => b.passages - a.passages);
}

/** Décisions réservées au registre du pilot depuis la date (1.3.0 : décisions posées, indicateur). */
export const decisionsReservees = (racine, depuisMs) => lignesJson(join(racine, "decisions", "REGISTRE.jsonl")).filter((d) => d.type === "decision" && Date.parse(d.ts) >= depuisMs).length;

/**
 * Les noms de répertoire du parc qu'un avertissement d'ouverture peut citer (1.3.3, D-106 (b)) : les
 * répertoires voisins du pilot, et le dernier segment de chaque produit relevé au démarrage (un produit
 * peut vivre sous un dossier de client). Les dépôts de l'écosystème, `estPublic(nom)`, restent nommés.
 * Un fichier du parc n'est pas un nom de produit : seuls les répertoires comptent.
 */
export function nomsDuParc(racine, estPublic) {
  const noms = new Set();
  try { for (const d of readdirSync(join(racine, ".."), { withFileTypes: true })) if (d.isDirectory()) noms.add(d.name); } catch { /* parc illisible : dit par l'absence de noms */ }
  try { for (const c of Object.keys(JSON.parse(readFileSync(join(racine, ".oracles", "produits-au-demarrage.json"), "utf8")).produits || {})) noms.add(c.split(/[\\/]/).pop()); } catch { /* aucun relevé des produits */ }
  return [...noms].filter((n) => n && !estPublic(n));
}

/**
 * Remplace, dans un texte, chaque nom de répertoire du parc par son nom publiable (`pseudoProduit` :
 * `Produit-NN`, ou « (produit hors table) »). UNE SEULE PASSE sur une alternance, noms longs d'abord :
 * des passes successives réécriraient le marqueur lui-même si un répertoire porte un mot du marqueur.
 * Le nom se cherche en entier (ni lettre, chiffre, souligné ni tiret de part et d'autre), sans casse.
 * Prix déclaré : un répertoire au nom d'un mot courant masque aussi ce mot dans une ligne d'alerte.
 * 1.5.1 : `composesDes` (absent : jamais) étend la recherche aux noms d'au moins ce nombre de caractères quand un
 * tiret les touche (« <client>-<nom> » dans un chemin de transcripts, « <nom>-05 » pour une session) : un nom assez
 * long pour être distinctif reste le nom du produit au bout d'un tiret. Les noms plus courts gardent la règle entière.
 */
export function pseudonymiserParc(texte, noms, pseudoProduit, composesDes = Infinity) {
  if (!noms.length) return String(texte);
  const parNom = new Map(noms.map((n) => [n.toLowerCase(), n]));
  const alterner = (liste) => [...liste].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const entiers = `(?<![\\p{L}\\p{N}_-])(?:${alterner(parNom.values())})(?![\\p{L}\\p{N}_-])`;
  const longs = [...parNom.values()].filter((n) => n.length >= composesDes);
  const motif = longs.length ? `${entiers}|(?<![\\p{L}\\p{N}_])(?:${alterner(longs)})(?![\\p{L}\\p{N}_])` : entiers;
  return String(texte).replace(new RegExp(motif, "giu"), (m) => pseudoProduit(parNom.get(m.toLowerCase())));
}

/** Jetons des relectures d'intention lus au relevé de la flotte ; un relevé illisible rend son motif, jamais un null muet
 *  (œil critique du 10/11/2026, A5 : le relevé avait rendu null sur un délai dépassé, lu comme « aucune relecture »). */
export function jetonsRelectures(flotte) {
  if (!flotte || flotte.illisible) return { jetons: null, motif: `relevé de flotte illisible (exit ${flotte ? flotte.exit : "?"}, délai dépassé ou sortie non JSON) : ${String((flotte && flotte.tete) || "").slice(0, 120)}` };
  const essai = flotte.indicateurs && flotte.indicateurs.essai_relecture_intention;
  if (!essai || !Number.isFinite(essai.jetons)) return { jetons: null, motif: "relevé de flotte lu, sans indicateur essai_relecture_intention.jetons" };
  return { jetons: essai.jetons, motif: null };
}

export function silencieux(racine, depuis, profils, anonymiser, pseudoProduit, estPublic) {
  // Refuser plutôt que relever en clair : sans pseudonymeur de produit, aucun nom de répertoire ne se masque.
  if (typeof pseudoProduit !== "function" || typeof estPublic !== "function") throw new Error("silencieux : pseudonymeur de produit manquant, relevé refusé");
  const depuisMs = Date.parse(depuis);
  const fichiers = profils.flatMap((p) => transcripts(p, depuisMs));
  const noms = nomsDuParc(racine, estPublic);
  // Les noms du parc d'abord : l'anonymiseur peut déformer un nom de répertoire sans l'effacer.
  const h = lireHooks(fichiers, depuisMs, (t) => anonymiser(pseudonymiserParc(t, noms, pseudoProduit)));
  // Jetons des relectures d'intention sur la période, par le relevé de la flotte du pilot.
  const jours = Math.max(1, Math.ceil((Date.now() - depuisMs) / 864e5));
  const j = jetonsRelectures(jouer(racine, "scripts/relever-flotte.mjs", ["--jours", String(jours), "--json"]));
  return {
    ...h,
    avertissements: rapprocher(h.avertissements, etatRegistre(racine)),
    domaines_sans_echec: domainesMuets(racine, depuis),
    indicateurs: { decisions_reservees: decisionsReservees(racine, depuisMs), jetons_relectures: j.jetons, ...(j.motif ? { jetons_relectures_motif: j.motif } : {}), fenetre_jetons_jours: jours },
  };
}

// ── Self-test ───────────────────────────────────────────────────────────────────────────────────
async function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), "oeil-critique-sources-"));
  const casse = [];
  const ecrire = (f, t) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, t); };
  const anonymiser = (t) => ({ texte: String(t).replaceAll("Produit-Reel", "Produit-99") });
  try {
    const racine = join(tmp, "pilot"), produit = join(tmp, "Produit-Reel");
    ecrire(join(racine, "todo", "TODO.jsonl"), [
      { ev: "creation", id: "TF-1", ts: "2026-10-25T10:00:00Z", titre: "ancien", statut: "candidat", source: "Produit-02 - RETOURS - 20261025a" },
      { ev: "maj", id: "TF-1", ts: "2026-10-27T10:00:00Z", statut: "corrige", date_correction: "2026-10-27", gains_constates: "mesuré" },
      { ev: "creation", id: "TF-2", ts: "2026-10-28T10:00:00Z", titre: "sans gain", statut: "corrige", date_correction: "2026-10-28", source: "Produit-02 - RETOURS - 20261028a" },
      { ev: "creation", id: "TF-3", ts: "2026-10-20T10:00:00Z", titre: "clos avant", statut: "corrige", date_correction: "2026-10-21" },
      { ev: "creation", id: "TF-4", ts: "2026-10-01T10:00:00Z", titre: "en cours endormi", statut: "en_cours" },
      { ev: "creation", id: "TF-5", ts: "2026-10-27T10:00:00Z", titre: "en cours récent", statut: "en_cours" },
    ].map((o) => JSON.stringify(o)).join("\n") + "\n");
    ecrire(join(racine, "decisions", "REGISTRE.jsonl"), [{ type: "decision", n: 1, ts: "2026-10-20T10:00:00Z" }, { type: "decision", n: 2, ts: "2026-10-28T10:00:00Z" }].map((o) => JSON.stringify(o)).join("\n") + "\n");
    ecrire(join(racine, "todo", "HERITAGE-RELEVES.jsonl"), JSON.stringify({ ts: "2026-10-29T08:00:00Z", contrat: "1.0.0", produits: [{ produit: "Produit-77", absents: 2, divergents: 1, incomplets: 0, total: 27 }, { produit: "Produit-78", absents: 9, divergents: 0, incomplets: 0, total: 27 }] }) + "\n");
    ecrire(join(racine, ".oracles", "produits-au-demarrage.json"), JSON.stringify({ produits: { [produit]: {}, [join(tmp, "Sans-Trace")]: {} } }));
    ecrire(join(produit, "forge", "mobilisation.jsonl"), [
      { ts: "2026-10-28T10:00:00Z", verdicts: { audit: { verdict: "ecartee" }, development: { verdict: "mobilisee" } } },
      { ts: "2026-10-10T10:00:00Z", verdicts: { audit: { verdict: "ecartee" } } },
    ].map((o) => JSON.stringify(o)).join("\n") + "\n");
    for (const n of ["Produit-02 - RETOURS - 20261028a.md", "Produit-02 - RETOURS - 20261025a.md", "old/Produit-02 - RETOURS - 20261001a.md"]) ecrire(join(racine, "input", "00-retours", n), "lot");
    const depuis = "2026-10-26T15:15:00+01:00";

    const pseudoProduit = (c) => (c.endsWith("Produit-Reel") ? "Produit-99" : "(produit hors table)");
    const lotsDe = async (c) => (c.endsWith("Produit-Reel") ? [{ nom: "Produit-Reel - RETOURS - 20261013a.md", jours: 16, parvenu: false }, { nom: "Produit-Reel - RETOURS - 20261026a.md", jours: 3, parvenu: true }] : []);
    const p = await produits(racine, depuis, pseudoProduit, lotsDe);
    const la = p.lots_a_remettre;
    if (la.length !== 1 || la[0].produit !== "Produit-99" || la[0].a_remettre !== 2 || la[0].jamais_parvenus !== 1 || la[0].plus_ancien_j !== 16) casse.push(`lots à remettre : Produit-99, 2 lots dont 1 jamais parvenu, 16 jours attendus, ${JSON.stringify(la)}`);
    if (p.heritage.produits[0].produit !== "Produit-78") casse.push("héritage : le produit le plus en retard ne vient pas en tête");
    if (p.corrections.map((c) => c.id).join(",") !== "TF-1,TF-2") casse.push(`corrections de la période : TF-1,TF-2 attendus, ${p.corrections.map((c) => c.id)}`);
    const m = p.mobilisation.find((x) => x.produit === "Produit-99");
    if (!m || m.demandes_tracees !== 1 || m.ecartees.audit !== 1) casse.push(`mobilisation : 1 demande de la période et audit écartée 1 fois attendus, ${JSON.stringify(p.mobilisation)}`);
    if (JSON.stringify(p).includes("Produit-Reel")) casse.push("un nom réel de produit sort du relevé");
    if (p.produits_sans_trace !== 1) casse.push(`1 produit sans trace attendu, ${p.produits_sans_trace}`);

    const etats = etatRegistre(racine);
    const lo = lots(racine, depuis, etats);
    if (lo.map((x) => x.lot).join(",") !== "Produit-02 - RETOURS - 20261028a" || lo[0].items !== 1) casse.push(`lots de la période : 1 lot du 28/10 avec 1 item attendu, ${JSON.stringify(lo)}`);
    const sansGain = corrigesDepuis(etats, depuis).filter((x) => !String(x.gains_constates || "").trim()).map((x) => x.id);
    if (sansGain.join(",") !== "TF-2") casse.push(`clos sans gain constaté : TF-2 attendu, ${sansGain}`);

    const tr = join(tmp, "projects", "C--dev-Produit-Reel", "s-a.jsonl");
    const att = (ts, a) => JSON.stringify({ type: "attachment", timestamp: ts, attachment: a });
    ecrire(tr, [
      att("2026-10-27T10:00:00Z", { type: "hook_success", hookEvent: "Stop", command: 'node "${CLAUDE_PROJECT_DIR}/oracles/hook-restitution.mjs"', durationMs: 4000 }),
      att("2026-10-27T11:00:00Z", { type: "hook_success", hookEvent: "Stop", command: 'node "${CLAUDE_PROJECT_DIR}/oracles/hook-restitution.mjs"', durationMs: 6000 }),
      att("2026-10-27T11:00:00Z", { type: "hook_success", hookEvent: "PreToolUse", command: "node C:/dev/Produit-Reel/forge/hooks/factory.mjs ecriture --x", durationMs: 50 }),
      att("2026-10-20T11:00:00Z", { type: "hook_success", hookEvent: "Stop", command: "node ancien.mjs", durationMs: 99999 }),
      att("2026-10-27T09:00:00Z", { type: "async_hook_response", hookEvent: "SessionStart", command: "node hook-ouverture.mjs --contexte-json", stdout: JSON.stringify({ hookSpecificOutput: { additionalContext: "## Relevé\n- Visibilité NON mesurée pour 3 dépôt(s) à C:\\dev\\Produit-Reel\n- tout va bien" } }) }),
    ].join("\n") + "\n");
    const h = lireHooks([tr], Date.parse(depuis), anonymiser);
    const stop = h.hooks.find((x) => x.hook === "Stop hook-restitution.mjs");
    if (!stop || stop.executions !== 2 || stop.total_ms !== 10000 || stop.max_ms !== 6000) casse.push(`durées : Stop hook-restitution 2 exécutions, 10 000 ms attendus, ${JSON.stringify(h.hooks)}`);
    if (!h.hooks.some((x) => x.hook === "PreToolUse factory.mjs ecriture")) casse.push("le sous-commande d'un lanceur de produit n'est pas gardée dans le nom du hook");
    if (h.hooks.some((x) => x.max_ms === 99999)) casse.push("une exécution antérieure au repère est comptée");
    if (h.avertissements.length !== 1 || h.avertissements[0].famille !== "- Visibilité NON mesurée pour N dépôt(s) à …") casse.push(`avertissements : 1 famille normalisée attendue, ${JSON.stringify(h.avertissements)}`);
    if (JSON.stringify(h).includes("Produit-Reel")) casse.push("un nom réel sort des durées de hooks");

    // 1.6.4 (A3-20261223) : une durée au-dessus du plafond se compte à part et sort de la médiane, du maximum et du total ; une durée longue
    // égale au plafond reste comptée (témoin) ; une durée longue et vraie juste au-dessus du plafond est écartée aussi (limite déclarée).
    const dur = (hookEvent, command, durationMs) => att("2026-10-27T10:00:00Z", { type: "hook_success", hookEvent, command, durationMs });
    const tr4 = join(tmp, "projects", "C--dev-x", "s-d.jsonl");
    ecrire(tr4, [dur("Stop", "node hook-fin.mjs", 4000), dur("Stop", "node hook-fin.mjs", 6000), dur("Stop", "node hook-fin.mjs", 35178697),
      dur("PostToolUse", "node hook-lent.mjs", PLAFOND_HOOK_MS), dur("PostToolUse", "node hook-lent.mjs", PLAFOND_HOOK_MS + 1)].join("\n") + "\n");
    const hp = lireHooks([tr4], Date.parse(depuis), anonymiser);
    const fin = hp.hooks.find((x) => x.hook === "Stop hook-fin.mjs"), lent = hp.hooks.find((x) => x.hook === "PostToolUse hook-lent.mjs");
    if (!fin || fin.executions !== 2 || fin.mediane_ms !== 6000 || fin.max_ms !== 6000 || fin.total_ms !== 10000) casse.push(`plafond : une durée de 9,8 heures doit sortir de la médiane, du maximum et du total (2 exécutions, 6 000 ms, 10 000 ms attendus), ${JSON.stringify(fin)}`);
    if (!lent || lent.executions !== 1 || lent.max_ms !== PLAFOND_HOOK_MS) casse.push(`plafond : une durée égale au plafond reste comptée, ${JSON.stringify(lent)}`);
    const hors = hp.hors_plafond, horsFin = hors.hooks.find((x) => x.hook === "Stop hook-fin.mjs"), horsLent = hors.hooks.find((x) => x.hook === "PostToolUse hook-lent.mjs");
    if (hors.plafond_ms !== PLAFOND_HOOK_MS || hors.executions !== 2 || !horsFin || horsFin.executions !== 1 || horsFin.max_ms !== 35178697 || !horsLent || horsLent.max_ms !== PLAFOND_HOOK_MS + 1) casse.push(`plafond : les 2 durées au-dessus du plafond se comptent à part, par hook, ${JSON.stringify(hors)}`);
    if (h.hors_plafond.executions !== 0) casse.push(`plafond : aucune durée de la fixture d'origine ne dépasse le plafond, ${JSON.stringify(h.hors_plafond)}`);

    // 1.3.0 (D-97 (a)) : avertissements rapprochés de leur item, items dormants, forge aveugle, décisions.
    const ra = rapprocher([{ famille: "a", sessions: 5, items: ["TF-1"] }, { famille: "b", sessions: 5, items: [] }], etats);
    if (!ra[0].survit_a_sa_correction || ra[0].items[0].statut !== "corrige" || !ra[1].sans_porteur) casse.push(`rapprochement : une famille liée à un item corrigé survit à sa correction, une famille sans item n a pas de porteur, ${JSON.stringify(ra)}`);
    const tr2 = join(tmp, "projects", "C--dev-x", "s-b.jsonl");
    ecrire(tr2, att("2026-10-27T09:00:00Z", { type: "async_hook_response", hookEvent: "SessionStart", command: "node hook-ouverture.mjs --contexte-json", stdout: JSON.stringify({ hookSpecificOutput: { additionalContext: "- [avert] relevé NON mesuré malgré TF-1676 corrigé" } }) }) + "\n");
    const h2 = lireHooks([tr2], Date.parse(depuis), anonymiser);
    if (!h2.avertissements[0] || h2.avertissements[0].items.join(",") !== "TF-1676") casse.push(`le numéro d item d une ligne d avertissement est perdu à la normalisation, ${JSON.stringify(h2.avertissements)}`);
    const dormants = itemsDormants(racine, Date.parse("2026-10-29T12:00:00Z"));
    if (dormants.map((x) => x.id).join(",") !== "TF-4") casse.push(`items dormants : TF-4 seul attendu, ${JSON.stringify(dormants)}`);
    const av = appelantsDe("x", (d, tous) => ({ controles: tous ? 5 : 0, nombre_sans_appelant: tous ? 2 : 0 }));
    if (!av.aveugle || av.scripts_sans_appelant !== 2) casse.push(`forge à 0 contrôle : aveugle et 2 scripts sans appelant attendus, ${JSON.stringify(av)}`);
    if (decisionsReservees(racine, Date.parse(depuis)) !== 1) casse.push("décisions réservées : 1 attendue depuis le repère, l ancienne exclue");

    ecrire(join(racine, ".oracles", "doc.md.oracles.json"), JSON.stringify({ resultats: [{ domaine: "Sécurité / secrets" }, { domaine: "Lisibilité" }] }));
    ecrire(join(racine, ".oracles", "doc.md.oracles-historique.jsonl"), [{ date_iso: "2026-10-27T10:00:00Z", fails: ["Lisibilité:doc.md"] }, { date_iso: "2026-10-28T10:00:00Z", fails: [] }, { date_iso: "2026-10-01T10:00:00Z", fails: ["Sécurité / secrets:doc.md"] }].map((o) => JSON.stringify(o)).join("\n") + "\n");
    const d = domainesMuets(racine, depuis);
    if (d.length !== 1 || d[0].domaine !== "Sécurité / secrets" || d[0].passages !== 2) casse.push(`domaines sans échec : Sécurité / secrets, 2 passages attendus (l'échec ancien hors période), ${JSON.stringify(d)}`);

    // 1.3.3 (D-106 (b)) : un nom de répertoire du parc dans un avertissement d'ouverture ne sort pas.
    // Noms inventés ; le parc de l'essai est le dossier temporaire, voisin de `pilot`.
    for (const n of ["Repertoire-Fictif", "Table-Fictive", "digit-ai-forge-fictive"]) ecrire(join(tmp, n, ".garde"), "");
    ecrire(join(tmp, "Fichier-Fictif.zip"), "pas un répertoire");
    const avert = ["- [avert] Repertoire-Fictif — répertoire NON versionné portant un nom de l'écosystème",
      "- [avert] Table-Fictive — répertoire NON versionné portant un nom de l'écosystème",
      "- [avert] digit-ai-forge-fictive — 3 modification(s) locale(s) non enregistrée(s)",
      "- REPERTOIRE-FICTIF : 2 absent(s), 1 divergent(s) — DÉFAUT : SANS lanceur de hooks"].join("\n");
    const tr3 = join(tmp, "profil-parc", "s-c.jsonl");
    ecrire(tr3, att("2026-10-27T09:00:00Z", { type: "async_hook_response", hookEvent: "SessionStart", command: "node hook-ouverture.mjs --contexte-json", stdout: JSON.stringify({ hookSpecificOutput: { additionalContext: avert } }) }) + "\n");
    const estPublic = (n) => /^digit-ai/.test(n);
    const pseudoParc = (n) => (n === "Table-Fictive" ? "Produit-98" : "(produit hors table)");
    // Le témoin rouge : sans la correction, l'anonymiseur seul laisse sortir le nom (la fixture prouve le défaut).
    if (!JSON.stringify(lireHooks([tr3], Date.parse(depuis), anonymiser)).includes("Repertoire-Fictif")) casse.push("témoin : sans pseudonymisation du parc, le nom de répertoire devrait sortir (fixture sans défaut)");
    const sil = silencieux(racine, depuis, [join(tmp, "profil-parc")], anonymiser, pseudoParc, estPublic);
    if (/repertoire-fictif/i.test(JSON.stringify(sil))) casse.push(`un nom de répertoire du parc sort du relevé silencieux, ${JSON.stringify(sil.avertissements)}`);
    const fams = sil.avertissements.map((a) => a.famille);
    if (!fams.some((f) => f.startsWith("- [avert] (produit hors table) — répertoire NON versionné")) || !fams.some((f) => f.startsWith("- [avert] Produit-N — répertoire NON versionné")) || !fams.some((f) => f.startsWith("- (produit hors table) : N absent(s)"))) casse.push(`répertoire hors table : « (produit hors table) », répertoire de la table : son pseudonyme, y compris en majuscules, ${JSON.stringify(fams)}`);
    const noms = nomsDuParc(racine, estPublic);
    if (!noms.includes("Repertoire-Fictif") || !noms.includes("Table-Fictive") || noms.includes("digit-ai-forge-fictive") || noms.includes("Fichier-Fictif.zip") || !fams.some((f) => f.includes("digit-ai-forge-fictive"))) casse.push(`noms du parc : répertoires du parc masqués, dépôt de l'écosystème et fichier laissés, ${JSON.stringify(noms)}`);

    // 1.5.0 : le code dupliqué entre dépôts. Un bloc de 14 lignes copié d'une forge à l'autre, réindenté
    // et commenté autrement, forme une paire ; sa copie dans une fixture et sa répétition dans un même
    // fichier n'en forment pas.
    const bloc = Array.from({ length: 14 }, (_, i) => `const v${i} = calcul(${i}, "x${i}");`);
    const depA = join(tmp, "dep-a"), depB = join(tmp, "dep-b");
    ecrire(join(depA, "lib", "a.mjs"), ["// tête", ...bloc, "", "export default 1;"].join("\n"));
    ecrire(join(depB, "scripts", "b.mjs"), ["/* autre tête */", ...bloc.map((l) => `    ${l}   `), "# fin"].join("\r\n"));
    ecrire(join(depB, "fixtures", "copie.mjs"), bloc.join("\n"));
    ecrire(join(depB, "seul.mjs"), [...bloc, ...bloc].join("\n"));
    ecrire(join(depB, "notes.md"), bloc.join("\n"));
    // Un second bloc que 2 fichiers seulement partagent : la plus petite copie compte.
    const bloc2 = bloc.map((l) => l.replace("calcul", "autre"));
    ecrire(join(depA, "lib", "c.mjs"), bloc2.join("\n"));
    ecrire(join(depB, "deux.mjs"), bloc2.join("\n"));
    const lister = (d) => (d === depA ? ["lib/a.mjs", "lib/c.mjs"] : ["scripts/b.mjs", "fixtures/copie.mjs", "seul.mjs", "notes.md", "deux.mjs"]);
    const dbl = doublons([depA, depB], lister);
    if (!dbl.liste.some((x) => x.a === "dep-a:lib/c.mjs" && x.b === "dep-b:deux.mjs")) casse.push(`doublons : un bloc partagé par 2 fichiers seulement n'est pas vu, ${JSON.stringify(dbl.liste)}`);
    const ab = dbl.liste.find((x) => x.a === "dep-a:lib/a.mjs" && x.b === "dep-b:scripts/b.mjs");
    if (!ab || ab.fenetres_communes !== 3 || !ab.entre_depots) casse.push(`doublons : la copie réindentée entre 2 dépôts, 3 fenêtres de 12 sur 14 lignes attendues, ${JSON.stringify(dbl.liste)}`);
    if (dbl.liste.some((x) => /fixtures\/|notes\.md/.test(x.a + x.b))) casse.push("doublons : une fixture ou un fichier .md est compté");
    if (dbl.liste.some((x) => x.a === x.b)) casse.push("doublons : la répétition dans un même fichier forme une paire");
    if (dbl.fichiers_lus !== 5) casse.push(`doublons : 5 fichiers de code lus attendus (fixture et .md écartés), ${dbl.fichiers_lus}`);
    // Témoin rouge : une ligne changée au milieu du bloc coupe les fenêtres qui la contiennent.
    ecrire(join(depB, "scripts", "b.mjs"), bloc.map((l, i) => (i === 7 ? "const change = 1;" : l)).join("\n"));
    const t = doublons([depA, depB], (d) => (d === depA ? ["lib/a.mjs"] : ["scripts/b.mjs"]));
    if (t.liste.some((x) => x.b === "dep-b:scripts/b.mjs")) casse.push("doublons témoin : une copie altérée au milieu est encore vue comme une fenêtre de 12 commune");
    if (ligneUtile("   // commentaire") !== null || ligneUtile("});") !== null || ligneUtile("  const  a =  1;") !== "const a = 1;") casse.push("doublons : la normalisation d'une ligne ne retire pas commentaires et ponctuation seule, ou ne resserre pas les espaces");
    // A5 (œil critique du 10/11/2026) : un relevé de flotte illisible rend son motif, un relevé lu rend le nombre.
    const ji = jetonsRelectures({ illisible: true, exit: null, tete: "" });
    if (ji.jetons !== null || !/illisible/.test(ji.motif || "")) casse.push(`jetons des relectures : un relevé illisible doit rendre un motif, ${JSON.stringify(ji)}`);
    const jl = jetonsRelectures({ indicateurs: { essai_relecture_intention: { jetons: 1234 } } });
    if (jl.jetons !== 1234 || jl.motif !== null) casse.push(`jetons des relectures : 1234 sans motif attendus, ${JSON.stringify(jl)}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  console.log(JSON.stringify({ outil: "sources", self_test: casse.length ? "FAIL" : "PASS", cas: 32, casse }));
  process.exit(casse.length ? 1 : 0);
}

// 1.5.0 : la ligne de commande ne se joue que si le module est lancé, pas s'il est importé.
const lance = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const args = process.argv.slice(2);
if (!lance) { /* importé : les fonctions exportées seules */ }
else if (args.includes("--self-test")) await selfTest();
else {
  const quoi = args[0], depuis = valeur(args, "--depuis");
  if (!["produits", "existant", "silencieux"].includes(quoi) || !Number.isFinite(Date.parse(depuis))) {
    console.log(JSON.stringify({ outil: "sources", erreur: "usage : produits | existant | silencieux --depuis <iso> | --self-test" }));
    process.exit(2);
  }
  try {
    const racine = pilot(args);
    const { anonymiser } = await import(pathToFileURL(join(racine, "todo", "anonymiser-entrant.mjs")).href);
    anonymiser("essai"); // lève si un référentiel manque : refuser plutôt que relever en clair
    const p = valeur(args, "--profils");
    const profils = p ? p.split(";") : [join(homedir(), ".claude", "projects"), join(homedir(), ".claude-b", "projects")];
    const { pseudonymeProduit } = await import(pathToFileURL(join(racine, "scripts", "lib-pseudonyme-produit.mjs")).href);
    const { lotsARemettre } = await import(pathToFileURL(join(racine, "oracles", "lib-retours-produit.mjs")).href);
    const { estDepotEcosysteme } = await import(pathToFileURL(join(racine, "scripts", "lib-parc.mjs")).href);
    const r = quoi === "produits" ? await produits(racine, depuis, pseudonymeProduit, (c) => lotsARemettre(c, racine)) : quoi === "existant" ? existant(racine, depuis) : silencieux(racine, depuis, profils, anonymiser, pseudonymeProduit, estDepotEcosysteme);
    console.log(JSON.stringify({ outil: "sources", quoi, depuis, ...r }, null, 1));
  } catch (e) { console.log(JSON.stringify({ outil: "sources", refus: e.message })); process.exit(1); }
}
