#!/usr/bin/env node
/**
 * confronter.mjs — confronte À L'AVEUGLE les constats de Claude, de Codex et de Gemini sur une même demande du Trio
 * (T8 de la revue « Challenge du Trio par le Trio » du 15/12/2026).
 *
 * LE FAIT. Le 23/11/2026, Gemini a relevé qu'« un juge Claude notait seul Claude face aux 2 autres modèles ». La doctrine ne le
 * corrigeait pas : en relecture, Claude retenait ou écartait les défauts des tiers sans trace, en sachant qui les avait vus. Les
 * 3 membres du Trio ont refait ce constat le 15/12/2026, chacun de son côté.
 *
 * CE QUE FAIT LE SCRIPT. Il lit la réponse de Claude, écrite et scellée avant de lire les 2 autres, et les sorties de Codex et de
 * Gemini : un JSON de constats, ou la sortie du lanceur, dont il lit le champ `json` et le `controle_extraits`. Il regroupe les
 * constats qui parlent du même endroit (même fichier, lignes à 3 près) ou dont les titres se ressemblent, étiquette les sources
 * A, B et C au hasard, rend la matrice « vu par 1, 2 ou 3 », passe la réponse de Claude au contrôle des extraits du lanceur
 * (`agent-tiers.mjs verifier-extraits`, appelé et jamais recopié) et écrit un tableau d'arbitrage à remplir : constat, sources,
 * retenu ou écarté, preuve. La correspondance des étiquettes ne sort jamais sur la sortie standard : elle vit dans le fichier
 * --sortie, champ `revelation`, à lire après l'arbitrage.
 *
 * Usage :
 *   node confronter.mjs --claude <c.json> [--codex <x.json>] [--antigravity <g.json>] --dossier <d> [--sortie <f>] [--md <f>]
 *   --dossier : le dossier où se lisent les fichiers que cite la réponse de Claude (l'entrée du Trio).
 *   --sortie absent : le JSON complet s'écrit dans le dossier temporaire du poste, et la sortie standard en donne le chemin.
 *   TRIO_LANCEUR_JS (recettes seulement) : un faux lanceur à la place d'agent-tiers.mjs.
 * Sortie standard : {verdict, sources, constats, matrice, controle_extraits_claude, tableau, revelation: {fichier, consigne}}
 * Exit : 0 PASS · 4 PARTIEL (un extrait de Claude introuvable ou non vérifiable, ou contrôle non joué : motif dit) · 2 usage refusé.
 * Non jugé : le sens d'un constat. Le regroupement est une proposition : deux constats distincts sur une même ligne se
 * regroupent, deux paraphrases sans lieu commun peuvent rester séparées ; l'arbitrage corrige le tableau, il ne le recopie pas.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { randomInt } from "node:crypto";

const ICI = fileURLToPath(import.meta.url);
export const lanceur = () => process.env.TRIO_LANCEUR_JS || join(dirname(ICI), "agent-tiers.mjs");

// Mêmes clés que le contrôle des extraits du lanceur (agent-tiers.mjs, TF-3098). Le lanceur s'exécute dès son import : ses listes ne
// s'importent pas. Une clé ajoutée là s'ajoute ici.
const CLES_EXTRAIT = ["extrait", "citation", "quote", "extract", "verbatim", "texte_cite"];
const CLES_FICHIER = ["fichier", "file", "chemin", "path"];
const CLES_LIGNE = ["ligne", "lignes", "line", "lines"];
const LOC_CHAINE = /^(.+?\.[A-Za-z0-9]{1,8}):L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/;
// Ce qui fait d'un élément de liste un constat : un titre. La gravité se lit sous l'un de ces noms, puis se ramène à 4 classes.
const CLES_TITRE = ["titre", "title", "constat", "defaut", "défaut", "probleme", "problème", "proposition", "intitule", "intitulé", "resume", "résumé", "description", "texte", "nom"];
const CLES_GRAVITE = ["gravite", "gravité", "severite", "sévérité", "severity", "classe", "niveau", "priorite", "priorité"];
export const ECART_LIGNES = 3;
export const SEUIL_TITRE = 0.5;
export const SOURCES = ["claude", "codex", "antigravity"];
const ORDRE_GRAVITE = { grave: 0, majeur: 1, "non classé": 2, mineur: 3 };
// V14 : les listes d'un JSON de relecture qui ne sont pas des constats (preuve de lecture, ce que le relecteur écarte, ses sources) : un objet
// `{nom}` de `fichiers_lus` n'est pas un constat, même quand sa clé `nom` ou `texte` ressemble à un titre.
const LISTES_HORS_CONSTATS = new Set(["fichiers_lus", "preuves_lecture", "non_verifie", "ce_qui_tient", "constats_ecartes", "sources"]);

const premiereChaine = (n, cles) => { for (const k of cles) if (typeof n[k] === "string" && n[k].trim()) return n[k].trim(); return ""; };

/**
 * La gravité d'un constat ramenée à grave, majeur, mineur ou « non classé ». V31 : « medium », « moyen », « moyenne » et « modéré » ne sont
 * plus rangés en majeur : un relecteur qui dit « moyen » n'a pas dit « majeur », et l'arbitrage lit le constat à la source.
 */
export function normaliserGravite(g) {
  const s = String(g || "").toLowerCase();
  if (/mineur|minor|faible|low|cosm/.test(s)) return "mineur";
  if (/majeur|major|high|élev|elev|important/.test(s)) return "majeur";
  if (/grave|critique|critical|bloquant|blocker|s[ée]v[èe]re/.test(s)) return "grave";
  return "non classé";
}

/**
 * Le lieu d'un constat : { fichier, ligne } lu sur le nœud, puis sur ses enfants (une preuve imbriquée), ou null. V14, dans l'ordre du lanceur
 * (`localiser` d'agent-tiers.mjs) : le couple explicite `fichier` et `ligne` d'abord, puis une chaîne « fichier:ligne » d'un autre champ, jamais
 * celle d'un champ extrait (une citation « v2.1:3 » n'est pas un lieu), puis le fichier seul.
 */
function localiser(n) {
  const f = premiereChaine(n, CLES_FICHIER);
  if (f) {
    const lg = CLES_LIGNE.map((k) => n[k]).find((v) => v !== undefined && v !== null && v !== "");
    const m = lg === undefined ? null : /^L?(\d+)/.exec(String(lg).trim());
    if (m) return { fichier: f, ligne: Number(m[1]) };
  }
  for (const [k, v] of Object.entries(n)) {
    if (CLES_EXTRAIT.includes(k) || typeof v !== "string") continue;
    const m = LOC_CHAINE.exec(v.trim());
    if (m) return { fichier: m[1], ligne: Number(m[2]) };
  }
  if (f) return { fichier: f, ligne: null };
  for (const v of Object.values(n)) {
    if (v === null || typeof v !== "object") continue;
    for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === "object" && !Array.isArray(x)) { const l = localiser(x); if (l) return l; }
  }
  return null;
}
function extraitDe(n) {
  const e = premiereChaine(n, CLES_EXTRAIT);
  if (e) return e;
  for (const v of Object.values(n)) {
    if (v === null || typeof v !== "object") continue;
    for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === "object" && !Array.isArray(x)) { const s = extraitDe(x); if (s) return s; }
  }
  return "";
}

/**
 * Les constats d'un JSON de relecture : tout objet ÉLÉMENT D'UNE LISTE qui porte un titre (titre, constat, défaut, proposition…).
 * `chemin` suit la forme du contrôle des extraits du lanceur (`propositions[2]`), pour relier un constat à un extrait introuvable.
 */
export function extraireConstats(json) {
  const out = [];
  const marche = (v, chemin, dansListe) => {
    if (Array.isArray(v)) return v.forEach((x, i) => marche(x, `${chemin}[${i}]`, true));
    if (v === null || typeof v !== "object") return;
    const titre = dansListe ? premiereChaine(v, CLES_TITRE) : "";
    if (titre) {
      const loc = localiser(v);
      out.push({ chemin: chemin || "(racine)", titre: titre.replace(/\s+/g, " ").slice(0, 200), gravite: normaliserGravite(premiereChaine(v, CLES_GRAVITE)),
        fichier: loc ? loc.fichier : null, ligne: loc ? loc.ligne : null, extrait: extraitDe(v) || null });
      return;
    }
    for (const [k, x] of Object.entries(v)) if (x !== null && typeof x === "object" && !LISTES_HORS_CONSTATS.has(k)) marche(x, chemin ? `${chemin}.${k}` : k, false);
  };
  marche(json, "", false);
  return out;
}

// La proximité de deux titres : coefficient de Dice sur les mots d'au moins 4 lettres, accents retirés, mots vides ôtés.
const VIDES = new Set("dans pour avec sans sous entre elle elles leur leurs cette ces sont tout tous toute toutes plus moins mais donc comme quand dont alors aussi encore jamais rien chaque meme ainsi apres avant the and for with from that this into are not".split(" "));
// Les diacritiques combinants (U+0300 à U+036F) se construisent par leur code : un échappement écrit par un outil peut devenir le caractère
// littéral, invisible (TF-2826).
const DIACRITIQUES = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, "g");
export function mots(t) {
  return new Set(String(t).normalize("NFD").replace(DIACRITIQUES, "").toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 4 && !VIDES.has(x)));
}
export function dice(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0; for (const x of a) if (b.has(x)) n++;
  return (2 * n) / (a.size + b.size);
}
const normChemin = (f) => String(f).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").toLowerCase();
// V14 : le nom seul ne rapproche 2 chemins que si l'un des deux n'a pas de dossier (« doc.md » et « scripts/doc.md ») : « a/doc.md » et
// « b/doc.md » sont 2 fichiers. Un chemin qui en prolonge un autre par ses dossiers (« src/scripts/doc.md ») reste le même fichier.
export function memeFichier(f1, f2) {
  const a = normChemin(f1), b = normChemin(f2);
  return a === b || a.endsWith("/" + b) || b.endsWith("/" + a);
}
/** 2 et plus : même fichier, lignes à ECART_LIGNES près ; de SEUIL_TITRE à 1 : titres proches, lieux compatibles ; 0 : sans rapport. */
export function proximite(c, m) {
  const t = dice(mots(c.titre), mots(m.titre));
  if (c.fichier && m.fichier) {
    if (!memeFichier(c.fichier, m.fichier)) return 0;
    if (c.ligne !== null && m.ligne !== null && Math.abs(c.ligne - m.ligne) <= ECART_LIGNES) return 2 + t;
  }
  return t >= SEUIL_TITRE ? t : 0;
}

/** Regroupe les constats de chaque source ; un groupe porte au plus un constat par source. parSource : [{ source, constats }]. */
export function regrouper(parSource) {
  const groupes = [];
  for (const { source, constats } of parSource) for (const c of constats) {
    let meilleur = null, score = 0;
    for (const g of groupes) {
      if (g.membres.some((m) => m.source === source)) continue;
      const s = Math.max(...g.membres.map((m) => proximite(c, m)));
      if (s > score) { score = s; meilleur = g; }
    }
    const membre = { source, ...c };
    if (meilleur) meilleur.membres.push(membre); else groupes.push({ membres: [membre] });
  }
  for (const g of groupes) {
    g.sources = [...new Set(g.membres.map((m) => m.source))];
    g.gravite = g.membres.map((m) => m.gravite).sort((x, y) => ORDRE_GRAVITE[x] - ORDRE_GRAVITE[y])[0];
    const lieu = g.membres.find((m) => m.fichier);
    g.lieu = lieu ? `${lieu.fichier}${lieu.ligne !== null ? `:${lieu.ligne}` : ""}` : null;
    g.titre = g.membres.find((m) => m.gravite === g.gravite).titre;
  }
  return groupes.sort((x, y) => ORDRE_GRAVITE[x.gravite] - ORDRE_GRAVITE[y.gravite] || y.sources.length - x.sources.length);
}

/** La matrice « vu par 1, 2 ou 3 » et, par source, le nombre de groupes qu'elle porte et de ceux qu'elle porte seule. */
export function matrice(groupes, sources) {
  const vu = { 1: 0, 2: 0, 3: 0 };
  const par = Object.fromEntries(sources.map((s) => [s, { constats: 0, seul: 0 }]));
  for (const g of groupes) {
    vu[g.sources.length] = (vu[g.sources.length] || 0) + 1;
    for (const s of g.sources) { par[s].constats++; if (g.sources.length === 1) par[s].seul++; }
  }
  return { vu_par_1: vu[1], vu_par_2: vu[2], vu_par_3: vu[3], par_source: par };
}

/** Lit une entrée : la sortie du lanceur (champs `json` et `controle_extraits`) ou un JSON de constats nu. */
export function lireEntree(fichier) {
  const brut = readFileSync(fichier, "utf8");
  const o = JSON.parse(brut.charCodeAt(0) === 0xfeff ? brut.slice(1) : brut);
  if (o && typeof o === "object" && !Array.isArray(o) && "json" in o && ("verdict" in o || "geste" in o))
    return { json: o.json, controle: o.controle_extraits || null, verdict: o.verdict || null, sortie_lanceur: true };
  return { json: o, controle: null, verdict: null, sortie_lanceur: false };
}

/** L'état de l'extrait d'un constat d'après le contrôle de sa source (le chemin JSON relie l'un à l'autre). */
export function etatExtrait(constat, controle) {
  if (!constat.extrait) return "sans extrait";
  if (!controle) return "non contrôlé";
  const vise = (x) => x.chemin === constat.chemin || String(x.chemin).startsWith(constat.chemin + ".") || String(x.chemin).startsWith(constat.chemin + "[");
  if ((controle.introuvables || []).some(vise)) return "introuvable";
  if ((controle.non_verifiables || []).some(vise)) return "non vérifiable";
  return "vérifié";
}

/**
 * La réponse de Claude passe par le geste `verifier-extraits` du lanceur (interface 5) : mêmes règles que `relire --json`. V14 : une entrée tierce
 * en JSON nu (sans le contrôle d'une sortie du lanceur) y passe aussi, et `--correspondance <table>` lui est relayée.
 */
export function verifierExtraitsClaude(fichierJson, dossier, correspondance = null) {
  const l = lanceur();
  if (!existsSync(l)) return { joue: false, motif: `lanceur absent : ${l}` };
  const r = spawnSync(process.execPath, [l, "verifier-extraits", "--json", fichierJson, "--dossier", dossier, ...(correspondance ? ["--correspondance", correspondance] : [])], { encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé plus bas */ }
  if (!j || !j.controle_extraits || !["PASS", "PARTIEL"].includes(j.verdict))
    return { joue: false, motif: `le lanceur n'a pas rendu de contrôle des extraits (code ${r.status}${j && j.message ? ` : ${j.message}` : ""})` };
  return { joue: true, verdict: j.verdict, controle_extraits: j.controle_extraits };
}

const cellule = (s) => String(s ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();

/** Le tableau d'arbitrage, en Markdown : seules les étiquettes y paraissent. */
export function tableauMarkdown({ groupes, etiquette, mat, ctlClaude, revelation, sourcesEcartees = [] }) {
  const lignes = [];
  const lettres = (g) => g.sources.map((s) => etiquette[s]).sort().join(", ");
  const extraits = (g) => g.membres.map((m) => `${etiquette[m.source]} ${m.etat_extrait}`).sort().join(" ; ");
  const ligne = (g, i) => `| ${i + 1} | ${g.gravite} | ${cellule(g.titre)} | ${cellule(g.lieu || "—")} | ${lettres(g)} | ${g.sources.length} | ${cellule(extraits(g))} |  |  |`;
  const entete = "| N° | Gravité | Constat | Lieu | Sources | Vu par | Extraits | Retenu ou écarté | Preuve |\n|---|---|---|---|---|---|---|---|---|";
  const principaux = groupes.filter((g) => g.gravite !== "mineur"), mineurs = groupes.filter((g) => g.gravite === "mineur");
  lignes.push("# Arbitrage à l'aveugle du Trio", "",
    `Sources : ${Object.values(etiquette).sort().join(", ")}, tirées au hasard. La correspondance se lit après l'arbitrage, champ \`revelation\` de ${revelation}.`, "",
    `Matrice : vu par 3 : ${mat.vu_par_3} ; vu par 2 : ${mat.vu_par_2} ; vu par 1 : ${mat.vu_par_1}.`, "",
    ...(sourcesEcartees.length ? [`Source(s) écartée(s), hors des groupes et de la matrice : ${sourcesEcartees.map((x) => `${x.etiquette} (verdict ${x.verdict} du lanceur)`).join(", ")}.`, ""] : []),
    `Contrôle des extraits de la réponse de Claude : ${ctlClaude.joue ? `${ctlClaude.verdict} (${ctlClaude.controle_extraits.verifies ?? 0} vérifié(s), ${(ctlClaude.controle_extraits.introuvables || []).length} introuvable(s), ${(ctlClaude.controle_extraits.non_verifiables || []).length} non vérifiable(s))` : `non joué : ${ctlClaude.motif}`}.`, "",
    "Règles : un constat vu par une seule source se recompte à la source avant d'être retenu. Aucun constat posé sur un extrait introuvable n'est retenu. Un défaut grave écarté remonte au porteur, avec sa preuve. La colonne Preuve cite le fichier et la ligne relus, ou la mesure rejouée.", "",
    "## Défauts graves, majeurs et non classés", "", entete, ...principaux.map(ligne), "");
  if (mineurs.length) lignes.push("## Défauts mineurs", "", entete, ...mineurs.map((g, i) => ligne(g, principaux.length + i)), "");
  return lignes.join("\n");
}

function principal() {
  const args = process.argv.slice(2);
  const refus = (message) => { process.stdout.write(JSON.stringify({ verdict: "REFUS", message }, null, 1) + "\n"); process.exit(2); };
  const CONNUES = ["--claude", "--codex", "--antigravity", "--dossier", "--correspondance", "--sortie", "--md"];
  for (let i = 0; i < args.length; i += 2) {
    if (!CONNUES.includes(args[i])) refus(`option inconnue : ${args[i]} (attendues : ${CONNUES.join(", ")})`);
    if (args[i + 1] === undefined || args[i + 1].startsWith("--")) refus(`${args[i]} attend une valeur`);
  }
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  if (!opt("--claude")) refus("--claude attendu : la réponse de Claude, écrite et scellée avant de lire celles de Codex et de Gemini");
  if (!opt("--dossier") || !existsSync(opt("--dossier"))) refus("--dossier attendu : le dossier où se lisent les fichiers cités");
  if (opt("--correspondance") && !existsSync(opt("--correspondance"))) refus(`--correspondance : fichier absent (${opt("--correspondance")}), la table « nom d'emprunt => chemin lisible » du lanceur`);
  const correspondance = opt("--correspondance") ? resolve(opt("--correspondance")) : null;
  const entrees = {};
  for (const s of SOURCES) {
    const f = opt(`--${s}`);
    if (!f) continue;
    if (!existsSync(f)) refus(`--${s} : fichier absent (${f})`);
    try { entrees[s] = lireEntree(f); } catch { refus(`--${s} : JSON illisible (${f})`); }
  }
  const sources = Object.keys(entrees);
  // L'étiquette de chaque source, tirée au hasard (Fisher-Yates) : A, B, C dans l'ordre du tirage.
  const tirage = [...sources];
  for (let i = tirage.length - 1; i > 0; i--) { const j = randomInt(i + 1); [tirage[i], tirage[j]] = [tirage[j], tirage[i]]; }
  const etiquette = Object.fromEntries(tirage.map((s, i) => [s, "ABC"[i]]));

  // La réponse de Claude passe le contrôle des extraits du lanceur ; une sortie du lanceur passée pour Claude est ramenée à son JSON.
  let fichierClaude = resolve(opt("--claude")), tmp = null;
  if (entrees.claude.sortie_lanceur) { tmp = mkdtempSync(join(tmpdir(), "confronter-")); fichierClaude = join(tmp, "claude.json"); writeFileSync(fichierClaude, JSON.stringify(entrees.claude.json)); }
  const ctlClaude = verifierExtraitsClaude(fichierClaude, resolve(opt("--dossier")), correspondance);
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  if (ctlClaude.joue) entrees.claude.controle = ctlClaude.controle_extraits;
  // V14 : une entrée tierce en JSON nu n'a pas de contrôle de lanceur : ses extraits passent par verifier-extraits comme ceux de Claude. Un
  // contrôle non joué laisse l'état « non contrôlé » dans le tableau, sans rien conclure sur la source.
  for (const s of sources) if (s !== "claude" && !entrees[s].sortie_lanceur) {
    const ctl = verifierExtraitsClaude(resolve(opt(`--${s}`)), resolve(opt("--dossier")), correspondance);
    if (ctl.joue) entrees[s].controle = ctl.controle_extraits;
  }

  // V13 : une source dont le verdict du lanceur est FAIL ou REFUS n'entre ni dans les groupes ni dans la matrice : son JSON (un aveu d'erreur,
  // une réponse refusée) ne ferait que faire passer un constat de « vu par 1 » à « vu par 2 ». La sortie la nomme par son étiquette.
  const ecartees = sources.filter((s) => ["FAIL", "REFUS"].includes(entrees[s].verdict));
  const retenues = sources.filter((s) => !ecartees.includes(s));
  const parSource = retenues.map((s) => ({ source: s, constats: extraireConstats(entrees[s].json).map((c) => ({ ...c, etat_extrait: etatExtrait(c, entrees[s].controle) })) }));
  const groupes = regrouper(parSource);
  const mat = matrice(groupes, retenues);
  const sortie = resolve(opt("--sortie") || join(tmpdir(), `confronter-${new Date().toISOString().replace(/[:.]/g, "-")}.json`));
  const aveugle = (g, i) => ({ n: i + 1, gravite: g.gravite, titre: g.titre, lieu: g.lieu, sources: g.sources.map((s) => etiquette[s]).sort(), vu_par: g.sources.length,
    extraits: Object.fromEntries(g.membres.map((m) => [etiquette[m.source], m.etat_extrait])) });
  const matAveugle = { ...mat, par_source: Object.fromEntries(Object.entries(mat.par_source).map(([s, v]) => [etiquette[s], v]).sort()) };
  const motifs = [];
  // V13 (interface 8) : PARTIEL au PREMIER extrait faux de Claude, lu dans `introuvables` et `non_verifiables`, et non dans le seul verdict du
  // lanceur, qui ne passe en PARTIEL qu'au-delà de 20 % ou de 3 introuvables.
  const introuvablesClaude = ctlClaude.joue ? (ctlClaude.controle_extraits.introuvables || []).length : 0;
  const nonVerifiablesClaude = ctlClaude.joue ? (ctlClaude.controle_extraits.non_verifiables || []).length : 0;
  if (!ctlClaude.joue) motifs.push(`contrôle des extraits de Claude non joué : ${ctlClaude.motif}`);
  else if (ctlClaude.verdict !== "PASS" || introuvablesClaude || nonVerifiablesClaude)
    motifs.push(`la réponse de Claude cite des extraits introuvables ou non vérifiables (${introuvablesClaude} introuvable(s), ${nonVerifiablesClaude} non vérifiable(s)) : Claude les corrige avant l'arbitrage`);
  const sansJson = retenues.filter((s) => entrees[s].json === null || entrees[s].json === undefined).map((s) => etiquette[s]);
  if (sansJson.length) motifs.push(`source(s) ${sansJson.join(", ")} sans JSON de constats`);
  const sourcesEcartees = ecartees.map((s) => ({ etiquette: etiquette[s], verdict: entrees[s].verdict })).sort((a, b) => a.etiquette.localeCompare(b.etiquette));
  if (sourcesEcartees.length) motifs.push(`source(s) ${sourcesEcartees.map((x) => `${x.etiquette} (verdict ${x.verdict} du lanceur)`).join(", ")} écartée(s) : hors des groupes et de la matrice`);
  const corps = {
    verdict: motifs.length ? "PARTIEL" : "PASS", ...(motifs.length ? { motif: motifs.join(" ; ") } : {}),
    sources: Object.values(etiquette).sort(), sources_ecartees: sourcesEcartees.map((x) => x.etiquette), constats: groupes.map(aveugle), matrice: matAveugle,
    controle_extraits_claude: ctlClaude.joue ? { joue: true, verdict: ctlClaude.verdict, verifies: ctlClaude.controle_extraits.verifies ?? 0, introuvables: (ctlClaude.controle_extraits.introuvables || []).length, non_verifiables: (ctlClaude.controle_extraits.non_verifiables || []).length } : ctlClaude,
    tableau: opt("--md") ? resolve(opt("--md")) : null,
  };
  if (opt("--md")) writeFileSync(opt("--md"), tableauMarkdown({ groupes, etiquette, mat, ctlClaude, revelation: sortie, sourcesEcartees }) + "\n");
  writeFileSync(sortie, JSON.stringify({ ...corps, revelation: Object.fromEntries(Object.entries(etiquette).map(([s, l]) => [l, s]).sort()) }, null, 1) + "\n");
  process.stdout.write(JSON.stringify({ ...corps, revelation: { fichier: sortie, consigne: "la correspondance des étiquettes se lit après l'arbitrage, jamais avant" } }, null, 1) + "\n");
  process.exit(motifs.length ? 4 : 0);
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === resolve(ICI).toLowerCase()) principal();
