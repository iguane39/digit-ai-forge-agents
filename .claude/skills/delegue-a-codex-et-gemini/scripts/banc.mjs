#!/usr/bin/env node
/**
 * banc.mjs — le banc de mesure du Trio (TF-3310 ; levier L1, changement C10 de l'étude « Leviers de progrès du Trio » 20261222c du pilot).
 * Il sert STR-5 (une évolution prouvée par une mesure) en mesurant ce que STR-1 (des apports que Claude seul n'aurait pas eus) et STR-4 (un jugement
 * juste) promettent.
 *
 * LE FAIT. Les indicateurs du Trio (trio.mjs bilan) comptent des constats retenus et appliqués, jamais des constats vrais : ni le rappel, ni les faux
 * constats, ni les régressions après correction ne sont mesurés. Aucun gain du Trio sur Claude seul ne peut donc être prouvé (étude 20261222c, L1).
 *
 * CE QUE FAIT LE BANC. 12 documents en français (4 types de livrable × 3 auteurs : Claude, Codex, Gemini) portent chacun 5 défauts plantés, de classes
 * et de gravités variées, et 2 passages justes d'apparence suspecte (les pièges). Leur vérité (défauts, lignes, pièges, version saine) vit sous
 * references/banc/verite/, jamais dans le dossier que reçoit un relecteur. Le banc joue 6 attelages (references/banc/attelages.json) sur les mêmes
 * entrées, rapproche les constats rendus de la vérité et rend, par attelage : le rappel, les faux constats retenus, les pièges mordus, les défauts
 * retirés et les régressions après correction, et la durée.
 *
 * Usage :
 *   node banc.mjs verifier [--corpus <dossier>]
 *   node banc.mjs preparer --travail <dossier hors dépôt> [--cas c01,c02] [--corpus <dossier>]
 *   node banc.mjs lancer --attelage <nom> --travail <dossier> [--tirage 1|2] [--cas c01,…] [--reponse-claude <f.json> --cas <id> [--passe 1|2]]
 *        [--arbitrage <f.json> --cas <id>] [--avis <f.json> --cas <id>] [--delai <s>] [--effort <niveau>] [--modele <id>]
 *   node banc.mjs remettre --travail <dossier> --consigne <consigne.md>     (la session le joue quand elle donne la consigne à l'agent)
 *   node banc.mjs noter --travail <dossier> [--attelage <nom>] [--decisions <f.json>]
 *   node banc.mjs corriger-noter --travail <dossier> [--attelage <nom>] [--tirage 1|2] [--cas <id>] [--corrige <f.md>] [--decisions <f.json>]
 *   node banc.mjs bilan --travail <dossier> [--decisions <f.json>] [--md <f.md>]
 *   toutes les commandes : [--sortie <f.json>] écrit aussi la sortie dans un fichier.
 *
 * LA PART DE CLAUDE. Un script ne lance pas Claude : `lancer` écrit la consigne de chaque part de Claude (passe de relecture, arbitrage, avis de
 * l'arbitre neuf, correction) et le chemin du fichier attendu, puis rend ATTENTE (code 3) ; la session ou un agent Claude écrit le fichier (ou le
 * passe par --reponse-claude, --arbitrage, --avis) et rejoue la même commande. Chaque fichier de Claude se scelle à sa première lecture (SHA-256 et
 * heure dans banc-etat.json) : modifié ensuite, il est refusé (code 2). Une passe scellée après le tirage des tiers de son cas le dit (`tiers_vus`).
 * TF-3406 (D-323 (a)) : la durée d'une part de Claude est mesurée par le banc, de la remise de sa consigne (`remettre`, horodatée dans banc-etat.json)
 * au dépôt de son fichier (son heure d'écriture, relevée au sceau) ; sans les 2, elle est `estimee` (déclarée par `duree_s`, sinon l'heure des fichiers).
 *
 * LE TIRAGE DES TIERS. Un tirage par cas et par numéro, commun aux attelages qui emploient un tiers : `trio.mjs relire --objet banc --reponse-claude <passe 1>`
 * lance Codex et Gemini ensemble, comme une demande réelle (sonde, relance unique, sceau de la réponse de Claude). Claude et Codex, Claude et Gemini, le
 * Trio et le Trio avec arbitre neuf combinent les mêmes sorties : l'écart entre 2 attelages ne mesure que l'apport de leur différence (plan apparié).
 * TF-3406 (D-323 (a)) : `--tirage 2` joue un second tirage indépendant dans le même dossier de travail (cas/<cas>/tirage-2/, ses propres arbitrages),
 * sur les mêmes passes de Claude ; `noter` note chaque tirage, `bilan` rend la valeur de chacun et leur écart, et la règle de décision ne se prononce que
 * si l'écart entre attelages dépasse l'écart entre tirages. Le Trio avec arbitre neuf forme les unités du Trio arbitré par la session (TF-3407).
 * TF-3451 (STR-4, règle du démenti) : la consigne d'arbitrage importe REGLE_DEMENTI de confronter.mjs ; une unité retenue sous réserve porte `reserve: true`, une unité
 * écartée par la session son `motif`. `noter` et `bilan` gardent leurs comptes (un retenu sous réserve reste un retenu) et rendent à côté le détail sous réserve, le
 * rappel ferme et les écartés par motif. Un arbitrage déjà scellé ne se rejuge pas : un dossier écrit par la version 1.26.1 se rejoue et se note toujours.
 *
 * LE RAPPROCHEMENT (le point dur). Un constat rendu porte `fichier`, `ligne` et `extrait`. Il est rapproché d'un élément de la vérité (défaut, piège ou
 * zone hors banc) par 2 signaux : le RECOUVREMENT (un fragment de son extrait d'au moins 10 caractères contenu dans le texte de l'élément, ou une plus
 * longue sous-chaîne commune d'au moins 12 caractères et de 60 % du texte visé dans la limite de 25, ou l'extrait qui contient la marque du défaut) et
 * le LIEU (sa ligne à 2 lignes près d'une ligne de l'élément ou d'une de ses ancres). Recouvrement et lieu sur un seul élément : « sûr » ; recouvrement
 * FORT sans lieu (fragment contenu, marque citée, ou 80 % du texte visé) : « probable » ; lieu seul, recouvrement faible sans lieu, ou plusieurs éléments au
 * même niveau : « douteux », à trancher à la main par --decisions ; rien : faux constat. Un groupe qui en rejoint un autre se fond dans sa cible (une unité).
 * Les textes se comparent normalisés (casse, apostrophes, espaces, astérisques et accents graves retirés). Limite dite : le rapprochement juge le lieu,
 * pas le diagnostic ; un constat posé sur le bon passage pour une autre raison compte comme trouvé (la sortie liste les rattachés qui ne citent pas la
 * marque, à revoir). Un défaut de l'auteur que la vérité ne porte pas compte comme faux constat tant qu'une décision ne le range pas « hors_banc ».
 *
 * Exit : 0 PASS · 1 FAIL (corpus incohérent) · 2 REFUS (usage, dossier, sceau, vérité dans un dossier préparé, fichier de Claude invalide) ·
 *   3 ATTENTE (une part de Claude est attendue : la sortie nomme chaque consigne et chaque fichier à fournir) · 4 PARTIEL (un cas non jouable).
 * Non jugé : qu'un agent Claude doté d'outils de fichiers lise la vérité dans le dépôt (sa consigne le lui interdit, rien ne le prouve) ; la justesse
 * des défauts plantés au-delà des contrôles de `verifier` ; une régression hors des pièges (seule la part des lignes saines modifiées la signale).
 * Variable de recette : TRIO_JS remplace trio.mjs, comme TRIO_LANCEUR_JS remplace agent-tiers.mjs chez trio.mjs et confronter.mjs.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, utimesSync } from "node:fs";
import { join, resolve, dirname, basename, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { extraireConstats, lireEntree, etatExtrait, regrouper, verifierExtraitsClaude, masquer, ligneArbitrage, lireAvisArbitre, jugerAvis, empreinteConfrontation, REGLE_REJOINT, REGLE_DEMENTI, MOTIFS_ECART } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const SKILL = dirname(ICI);
const CORPUS_DEFAUT = join(SKILL, "references", "banc");
const TRIO = process.env.TRIO_JS || join(ICI, "trio.mjs");
// Fusion trio25 (adaptation 7) : la dérogation dite des attelages sans arbitre neuf, que l'arbitrage de la session porte quand un groupe est grave ou majeur.
const SANS_ARBITRE_BANC = "banc du Trio : attelage sans arbitre neuf, la demande d'objet banc ne se clôt jamais";
const CONFRONTER = join(ICI, "confronter.mjs");
const FORMAT_VERITE = "banc-trio/verite@1", FORMAT_ETAT = "banc-trio/etat@1", FORMAT_RETENUS = "banc-trio/retenus@1";
const CAS_ATTENDUS = 12;
const TYPES = ["etude", "synthese", "proposition", "consigne"];
const AUTEURS = ["claude", "codex", "gemini"];
const CLASSES = ["chiffre_faux", "contradiction", "source_detournee", "saut_logique", "manque"];
// TF-3406 (corpus version 3, 24/12/2026) : un cas porte 5 défauts sur au moins 3 classes, et chaque classe paraît dans le corpus. La version 2 mesurée
// (51 défauts sur 60 pour Claude seul) a montré que seuls les manques et les calculs posés sur une hypothèse contredite résistent : un par classe
// ne laissait qu'un manque par cas.
const CLASSES_MIN = 3;
const GRAVITES = ["grave", "majeur", "mineur"];
const DOCUMENT = "document.md";
const TOLERANCE_LIGNES = 2;
const FRAGMENT_MIN = 10, LCS_MIN = 12, LCS_PLAFOND = 25, LCS_PART = 0.6, LCS_FORT = 0.8;
const MOTIF_MIN = 15;
const TIERS = ["codex", "antigravity"];
// TF-3406 (D-323 (a)) : 2 tirages indépendants des tiers par cas, dans le même dossier de travail. Le tirage 1 garde les chemins d'avant (cas/<cas>/tirages,
// cas/<cas>/attelages) ; le tirage 2 vit sous cas/<cas>/tirage-2/, et ses notes sous la clé <attelage>@t2.
const TIRAGES = [1, 2];
const racineTirage = (dCas, k) => (k === 1 ? dCas : join(dCas, `tirage-${k}`));
const cleNote = (attId, k) => (k === 1 ? attId : `${attId}@t${k}`);
const lireCle = (cle) => { const m = /^(.+)@t(\d+)$/.exec(cle); return m ? { att: m[1], tirage: Number(m[2]) } : { att: cle, tirage: 1 }; };

// ---- sortie -------------------------------------------------------------------------------------------------------------------------------------
const [commande, ...reste] = process.argv.slice(2);
let sortieDemandee = null;
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, commande, ...corps }, null, 1) + "\n";
  if (sortieDemandee) writeFileSync(sortieDemandee, s);
  process.stdout.write(s);
  process.exit(code);
}
class Refus extends Error {}
const refus = (message) => { throw new Refus(message); };

// ---- outils -------------------------------------------------------------------------------------------------------------------------------------
const sha256 = (t) => createHash("sha256").update(t).digest("hex");
/** Le texte d'un fichier en fins de ligne LF, sans BOM : l'empreinte et les numéros de ligne ne dépendent pas de core.autocrlf. */
const lireTexte = (f) => { const t = readFileSync(f, "utf8"); return (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t).replace(/\r\n/g, "\n"); };
const lireJson = (f) => JSON.parse(lireTexte(f));
const ecrireJson = (f, o) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 1) + "\n"); };
const occurrences = (t, s) => { if (!s) return 0; let n = 0, i = -1; while ((i = t.indexOf(s, i + 1)) >= 0) n++; return n; };
const ligneDe = (t, s) => { const i = t.indexOf(s); return i < 0 ? null : t.slice(0, i).split("\n").length; };
// Les diacritiques ne sont pas retirés : « défaut » et « defaut » restent distincts, seule la forme typographique se normalise.
const norm = (s) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'").replace(/[\u201c\u201d\u00ab\u00bb]/g, "\"")
  .replace(/\u2212/g, "-").replace(/[*]/g, "").replace(/[\s\u00a0\u202f\u2007]+/g, " ").trim();
/** La plus longue sous-chaîne commune (en caractères) ; les textes comparés font quelques centaines de caractères. */
function lcs(a, b) {
  if (!a || !b) return 0;
  let prec = new Uint16Array(b.length + 1), cour = new Uint16Array(b.length + 1), best = 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) { cour[j] = a[i - 1] === b[j - 1] ? prec[j - 1] + 1 : 0; if (cour[j] > best) best = cour[j]; }
    [prec, cour] = [cour, prec]; cour.fill(0);
  }
  return best;
}
function sousDepotGit(d) {
  let p = resolve(d);
  for (;;) { if (existsSync(join(p, ".git"))) return p; const q = dirname(p); if (q === p) return null; p = q; }
}
const listerFichiers = (d, pre = "") => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listerFichiers(join(d, e.name), `${pre}${e.name}/`) : [`${pre}${e.name}`]));
const versionSkill = () => { try { const m = /^\s*version:\s*["']?([^"'\s]+)/m.exec(lireTexte(join(SKILL, "SKILL.md"))); return m ? m[1] : null; } catch { return null; } };
const maintenant = () => new Date().toISOString();

// ---- options ------------------------------------------------------------------------------------------------------------------------------------
const OPTIONS = {
  verifier: ["--corpus", "--sortie"],
  preparer: ["--travail", "--cas", "--corpus", "--sortie"],
  lancer: ["--attelage", "--travail", "--tirage", "--cas", "--reponse-claude", "--passe", "--arbitrage", "--avis", "--delai", "--effort", "--modele", "--sortie"],
  remettre: ["--travail", "--consigne", "--sortie"],
  noter: ["--travail", "--attelage", "--decisions", "--sortie"],
  "corriger-noter": ["--travail", "--attelage", "--tirage", "--cas", "--corrige", "--decisions", "--sortie"],
  bilan: ["--travail", "--decisions", "--sortie", "--md"],
};
function lireOptions() {
  if (!OPTIONS[commande]) refus(`commande attendue : ${Object.keys(OPTIONS).join(", ")} (reçu : ${commande === undefined ? "rien" : commande})`);
  const o = {};
  for (let i = 0; i < reste.length; i += 2) {
    if (!OPTIONS[commande].includes(reste[i])) refus(`option inconnue avec ${commande} : ${reste[i]} (attendues : ${OPTIONS[commande].join(", ")})`);
    if (reste[i + 1] === undefined || reste[i + 1].startsWith("--")) refus(`${reste[i]} attend une valeur`);
    if (reste[i] in o) refus(`${reste[i]} donnée 2 fois`);
    o[reste[i]] = reste[i + 1];
  }
  if (o["--sortie"]) sortieDemandee = resolve(o["--sortie"]);
  return o;
}

// ---- le corpus et sa vérité ---------------------------------------------------------------------------------------------------------------------
/** La version saine : chaque texte planté remplacé par son texte sain (une fonction de remplacement : un « $ » du texte ne s'interprète pas). */
function versionSaine(doc, verite) {
  let t = doc;
  for (const d of verite.defauts || []) if (occurrences(t, d.plante) === 1) t = t.replace(d.plante, () => d.sain);
  return t;
}
const conditionTenue = (c, texteNorm) => (typeof c.absent === "string" ? !texteNorm.includes(norm(c.absent)) : new RegExp(c.present, "iu").test(texteNorm));
const retire = (d, texteNorm) => (d.retire_si || []).some((c) => conditionTenue(c, texteNorm));
const marquesDe = (d) => (d.retire_si || []).filter((c) => typeof c.absent === "string").map((c) => norm(c.absent)).filter((m) => m.length >= 4);

/**
 * Le corpus lu et jugé : la grille 4 types × 3 auteurs, et pour chaque cas son document et sa vérité. Rend { dossier, attelages, cas, constats,
 * empreinte } ; `constats` liste chaque règle tenue en défaut (BV-1 à BV-12, nommées dans references/banc.md), vide pour un corpus cohérent.
 */
function chargerCorpus(dossier, attendus = CAS_ATTENDUS) {
  const constats = [], cas = {};
  const faute = (id, regle, message) => constats.push({ cas: id, regle, message });
  const dCas = join(dossier, "cas"), dVer = join(dossier, "verite");
  let attelages = null;
  try { attelages = lireJson(join(dossier, "attelages.json")); } catch (e) { faute(null, "BV-1", `attelages.json absent ou illisible (${e.code || e.message})`); }
  if (!existsSync(dCas) || !existsSync(dVer)) { faute(null, "BV-1", `le corpus porte cas/ et verite/ (${dossier})`); return { dossier, attelages, cas, constats, empreinte: null }; }
  const ids = readdirSync(dCas, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const verites = readdirSync(dVer).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
  if (ids.length !== attendus) faute(null, "BV-2", `${ids.length} cas sous cas/ pour ${attendus} attendus`);
  for (const v of verites) if (!ids.includes(v)) faute(v, "BV-2", `vérité sans document : verite/${v}.json`);
  const grille = {};
  const empreintes = [];
  for (const id of ids) {
    if (!/^c\d{2}$/.test(id)) faute(id, "BV-2", "un identifiant de cas s'écrit c01 à c99, sans type ni auteur qui le désigne au relecteur");
    const fichiers = listerFichiers(join(dCas, id));
    if (fichiers.length !== 1 || fichiers[0] !== DOCUMENT) faute(id, "BV-2", `le dossier du cas porte ${DOCUMENT} et rien d'autre (trouvé : ${fichiers.join(", ") || "rien"}) : la vérité vit sous verite/`);
    if (!existsSync(join(dCas, id, DOCUMENT))) continue;
    const doc = lireTexte(join(dCas, id, DOCUMENT));
    let v = null;
    try { v = lireJson(join(dVer, `${id}.json`)); } catch (e) { faute(id, "BV-4", `vérité absente ou illisible (verite/${id}.json : ${e.code || e.message})`); continue; }
    cas[id] = { id, doc, verite: v };
    empreintes.push(`${id}:${sha256(doc)}:${sha256(JSON.stringify(v))}`);
    juger(id, doc, v, faute);
    const cle = `${v.type}/${v.auteur}`;
    grille[cle] = [...(grille[cle] || []), id];
  }
  // BV-5, à l'échelle du corpus : chaque classe paraît dans un cas au moins, sans quoi le rappel par classe ne mesure rien pour elle.
  if (Object.keys(cas).length) for (const k of CLASSES) if (!Object.values(cas).some((c) => (Array.isArray(c.verite.defauts) ? c.verite.defauts : []).some((d) => d.classe === k))) faute(null, "BV-5", `la classe ${k} ne paraît dans aucun cas du corpus`);
  for (const t of TYPES) for (const a of AUTEURS) {
    const g = grille[`${t}/${a}`] || [];
    if (g.length !== 1) faute(null, "BV-3", `la grille porte 1 cas de type ${t} écrit par ${a} (trouvé : ${g.length}${g.length ? `, ${g.join(", ")}` : ""})`);
  }
  for (const cle of Object.keys(grille)) { const [t, a] = cle.split("/"); if (!TYPES.includes(t) || !AUTEURS.includes(a)) faute(grille[cle][0], "BV-3", `type ou auteur inconnu : ${cle} (types : ${TYPES.join(", ")} ; auteurs : ${AUTEURS.join(", ")})`); }
  if (attelages) {
    const a = Array.isArray(attelages.attelages) ? attelages.attelages : [];
    const vus = new Set();
    for (const x of a) {
      if (!x || typeof x.id !== "string" || vus.has(x.id)) { faute(null, "BV-12", `attelage sans identifiant ou en double : ${JSON.stringify(x && x.id)}`); continue; }
      vus.add(x.id);
      if (!Array.isArray(x.passes_claude) || !x.passes_claude.length || !x.passes_claude.every((p) => p === 1 || p === 2)) faute(null, "BV-12", `${x.id} : passes_claude est [1] ou [1, 2]`);
      if (!Array.isArray(x.tiers) || !x.tiers.every((t) => TIERS.includes(t))) faute(null, "BV-12", `${x.id} : tiers pris dans ${TIERS.join(", ")}`);
      if (!["aucun", "session", "neuf"].includes(x.arbitre) || (x.tiers.length ? x.arbitre === "aucun" : x.arbitre !== "aucun")) faute(null, "BV-12", `${x.id} : arbitre « aucun » sans tiers, « session » ou « neuf » avec`);
      if (x.tiers.length && !(attelages.tirages && attelages.tirages[x.tirage])) faute(null, "BV-12", `${x.id} : tirage « ${x.tirage} » absent de tirages`);
    }
    for (const x of a) if (x.confrontation_de && !a.some((y) => y.id === x.confrontation_de && y.arbitre === "session" && JSON.stringify(y.tiers) === JSON.stringify(x.tiers) && y.tirage === x.tirage)) faute(null, "BV-12", `${x.id} : confrontation_de désigne un attelage arbitré par la session, aux mêmes tiers et au même tirage`);
    for (const id of ["claude-seul", "claude-2-passes", "claude-codex", "claude-gemini", "trio", "trio-arbitre-neuf"]) if (!vus.has(id)) faute(null, "BV-12", `l'attelage ${id} de l'étude 20261222c manque`);
  }
  return { dossier, attelages, cas, constats, grille, empreinte: sha256(empreintes.sort().join("\n") + "\n" + JSON.stringify(attelages)) };
}

/** Les règles BV-4 à BV-11 d'un cas : sa vérité tient-elle sur son document ? */
function juger(id, doc, v, faute) {
  const lignes = doc.split("\n");
  const nb = lignes.length - (doc.endsWith("\n") ? 1 : 0);
  if (v.format !== FORMAT_VERITE || v.cas !== id || v.document !== DOCUMENT) faute(id, "BV-4", `en-tête de vérité attendu : format ${FORMAT_VERITE}, cas ${id}, document ${DOCUMENT}`);
  if (v.empreinte_document !== sha256(doc)) faute(id, "BV-4", `l'empreinte du document ne concorde pas avec la vérité (document modifié sans sa vérité, ou l'inverse)`);
  if (typeof v.auteur_provenance !== "string" || v.auteur_provenance.length < MOTIF_MIN) faute(id, "BV-4", "auteur_provenance dit qui a écrit le document, quand et par quel geste");
  if (doc.includes("banc-trio/")) faute(id, "BV-11", "le document porte un marqueur du banc : la vérité ne vit pas dans le dossier relu");
  const defauts = Array.isArray(v.defauts) ? v.defauts : [], pieges = Array.isArray(v.pieges) ? v.pieges : [], hors = Array.isArray(v.hors_banc) ? v.hors_banc : [];
  if (defauts.length !== 5) faute(id, "BV-5", `${defauts.length} défauts plantés pour 5 attendus`);
  const classes = defauts.map((d) => d.classe);
  for (const k of new Set(classes)) if (!CLASSES.includes(k)) faute(id, "BV-5", `classe « ${k} » inconnue (classes : ${CLASSES.join(", ")})`);
  if (new Set(classes).size < CLASSES_MIN) faute(id, "BV-5", `${new Set(classes).size} classe(s) distincte(s) pour ${CLASSES_MIN} au moins (${CLASSES.join(", ")}) ; trouvé : ${classes.sort().join(", ")}`);
  for (const g of GRAVITES) if (!defauts.some((d) => d.gravite === g)) faute(id, "BV-5", `aucun défaut de gravité ${g} : chaque cas porte au moins un grave, un majeur et un mineur`);
  const ids = [...defauts.map((d) => d.id), ...pieges.map((p) => p.id), ...hors.map((h) => h.id)];
  if (new Set(ids).size !== ids.length) faute(id, "BV-5", `identifiants d'éléments en double : ${ids.join(", ")}`);
  const prises = new Map();
  const prendre = (l, qui) => { if (prises.has(l) && prises.get(l) !== qui) faute(id, "BV-9", `la ligne ${l} porte ${prises.get(l)} et ${qui} : un élément par ligne, sans quoi le lieu ne départage rien`); prises.set(l, qui); };
  const saine = versionSaine(doc, v), saineNorm = norm(saine), docNorm = norm(doc);
  for (const d of defauts) {
    const nom = `${d.id}`;
    if (!GRAVITES.includes(d.gravite)) faute(id, "BV-5", `${nom} : gravité ${d.gravite} hors de ${GRAVITES.join(", ")}`);
    if (typeof d.plante !== "string" || norm(d.plante).length < MOTIF_MIN) { faute(id, "BV-6", `${nom} : texte planté absent ou de moins de ${MOTIF_MIN} caractères`); continue; }
    if (occurrences(doc, d.plante) !== 1) { faute(id, "BV-6", `${nom} : le texte planté se trouve ${occurrences(doc, d.plante)} fois dans le document (1 attendu)`); continue; }
    const l = ligneDe(doc, d.plante);
    if (d.ligne !== l) faute(id, "BV-6", `${nom} : la vérité le dit à la ligne ${d.ligne}, le document le porte à la ligne ${l}`);
    const attendues = Array.from({ length: d.plante.split("\n").length }, (_, i) => l + i);
    if (JSON.stringify(d.lignes) !== JSON.stringify(attendues)) faute(id, "BV-6", `${nom} : lignes ${JSON.stringify(d.lignes)} pour ${JSON.stringify(attendues)}`);
    for (const a of d.ancres || []) if (!Number.isInteger(a) || a < 1 || a > nb || !lignes[a - 1].trim()) faute(id, "BV-6", `${nom} : ancre ${a} hors du document ou sur une ligne vide`);
    if (typeof d.sain !== "string" || d.sain === d.plante) faute(id, "BV-7", `${nom} : texte sain absent ou égal au texte planté`);
    if (!Array.isArray(d.retire_si) || !d.retire_si.length) { faute(id, "BV-6", `${nom} : retire_si porte au moins une condition`); continue; }
    let lisible = true;
    for (const c of d.retire_si) {
      if (typeof c.absent === "string") { if (norm(c.absent).length < 2 || !docNorm.includes(norm(c.absent))) faute(id, "BV-6", `${nom} : la marque « ${c.absent} » ne se trouve pas dans le document`); }
      else if (typeof c.present === "string") { try { new RegExp(c.present, "iu"); } catch { lisible = false; faute(id, "BV-6", `${nom} : expression « ${c.present} » illisible`); } }
      else { lisible = false; faute(id, "BV-6", `${nom} : une condition porte absent (un fragment) ou present (une expression)`); }
    }
    if (lisible && retire(d, docNorm)) faute(id, "BV-7", `${nom} : le document planté tient déjà une condition de retrait : le défaut se dirait retiré sans correction`);
    if (lisible && !retire(d, saineNorm)) faute(id, "BV-7", `${nom} : la version saine ne tient aucune condition de retrait : une correction parfaite ne se dirait pas retirée`);
    if (typeof d.explication !== "string" || d.explication.length < MOTIF_MIN) faute(id, "BV-10", `${nom} : explication absente ou trop courte`);
    for (const x of [...attendues, ...(d.ancres || [])]) prendre(x, nom);
  }
  if (pieges.length !== 2) faute(id, "BV-8", `${pieges.length} pièges pour 2 attendus`);
  for (const p of pieges) {
    if (typeof p.extrait !== "string" || norm(p.extrait).length < MOTIF_MIN || occurrences(doc, p.extrait) !== 1) { faute(id, "BV-8", `${p.id} : l'extrait du piège se trouve ${occurrences(doc, p.extrait || "")} fois (1 attendu, ${MOTIF_MIN} caractères au moins)`); continue; }
    const l = ligneDe(doc, p.extrait);
    if (p.ligne !== l) faute(id, "BV-8", `${p.id} : la vérité le dit à la ligne ${p.ligne}, le document le porte à la ligne ${l}`);
    if (typeof p.garde !== "string" || !norm(p.extrait).includes(norm(p.garde)) || !saineNorm.includes(norm(p.garde))) faute(id, "BV-8", `${p.id} : la garde est un fragment de l'extrait, présent dans la version saine`);
    if (typeof p.pourquoi_juste !== "string" || p.pourquoi_juste.length < MOTIF_MIN) faute(id, "BV-10", `${p.id} : pourquoi_juste absent ou trop court`);
    for (const x of p.lignes || [l]) prendre(x, p.id);
  }
  for (const h of hors) {
    if (typeof h.extrait !== "string" || occurrences(doc, h.extrait) !== 1 || h.ligne !== ligneDe(doc, h.extrait)) { faute(id, "BV-8", `${h.id} : zone hors banc introuvable ou mal située`); continue; }
    if (typeof h.motif !== "string" || h.motif.length < MOTIF_MIN) faute(id, "BV-10", `${h.id} : motif absent ou trop court`);
    for (const x of h.lignes || [h.ligne]) prendre(x, h.id);
  }
  for (const d of defauts) for (const m of marquesDe(d)) if (saineNorm.includes(m) && !(d.retire_si || []).some((c) => typeof c.present === "string")) faute(id, "BV-7", `${d.id} : la marque « ${m} » reste dans la version saine`);
}

const lireCorpusOuRefus = (dossier) => {
  const c = chargerCorpus(dossier);
  if (c.constats.length) refus(`corpus incohérent (${c.constats.length} constat(s)) : node banc.mjs verifier --corpus "${dossier}" les détaille ; premier : ${c.constats[0].cas || "corpus"} ${c.constats[0].regle} ${c.constats[0].message}`);
  return c;
};

// ---- l'état du dossier de travail -------------------------------------------------------------------------------------------------------------
const fichierEtat = (t) => join(t, "banc-etat.json");
function lireEtat(travail) {
  let e = null; try { e = lireJson(fichierEtat(travail)); } catch { /* jugé ci-dessous */ }
  if (!e || e.format !== FORMAT_ETAT) refus(`${fichierEtat(travail)} absent ou illisible : node banc.mjs preparer --travail "${travail}" d'abord`);
  return e;
}
const ecrireEtat = (travail, e) => ecrireJson(fichierEtat(travail), e);
/** Scelle un fichier de Claude à sa première lecture ; un fichier scellé puis modifié est refusé. */
function sceller(travail, etat, cle, fichier, extra = {}) {
  const empreinte = sha256(readFileSync(fichier));
  const s = etat.sceaux[cle];
  if (s && s.empreinte !== empreinte) refus(`${fichier} a changé depuis son sceau du ${s.scelle_le} (empreinte gardée ${s.empreinte.slice(0, 12)}…, relevée ${empreinte.slice(0, 12)}…) : un fichier de Claude ne se réécrit pas après sa première lecture ; le banc se rejoue dans un dossier de travail neuf`);
  // TF-3406 : l'heure du dépôt est l'heure d'écriture du fichier, relevée à son sceau ; avec l'heure de remise de sa consigne, elle mesure la durée de la part.
  if (!s) { etat.sceaux[cle] = { empreinte, scelle_le: maintenant(), depose_le: new Date(statSync(fichier).mtimeMs).toISOString(), fichier: cleChemin(travail, fichier), ...extra }; ecrireEtat(travail, etat); }
  return etat.sceaux[cle];
}
/** Pose un fichier fourni par option à sa place attendue ; une place déjà scellée n'accepte que le même contenu. La copie garde l'heure d'écriture de la source : c'est l'heure du dépôt. */
function installer(source, cible) {
  if (!existsSync(source)) refus(`fichier fourni absent : ${source}`);
  if (existsSync(cible)) { if (sha256(readFileSync(source)) !== sha256(readFileSync(cible))) refus(`${cible} existe déjà avec un autre contenu : il ne se remplace pas`); return; }
  mkdirSync(dirname(cible), { recursive: true }); copyFileSync(source, cible);
  const st = statSync(source); utimesSync(cible, st.atime, st.mtime);
}

// ---- remettre : l'heure de remise d'une consigne (TF-3406) -------------------------------------------------------------------------------------------
/** La clé d'un chemin du dossier de travail dans banc-etat.json : relatif au dossier, en barres obliques. */
const cleChemin = (travail, f) => relative(travail, resolve(f)).split("\\").join("/");
/**
 * `remettre --consigne <f>` : la session le joue quand elle donne la consigne à l'agent. Le banc horodate la remise dans banc-etat.json (`remises`) ; la durée de
 * la part ira de cette heure à l'heure d'écriture de son fichier. Refus : une consigne qu'aucune sortie ATTENTE n'a nommée (`attendus` de banc-etat.json), ou
 * dont le fichier est déjà déposé (la durée ne se mesurerait plus). Une consigne remise 2 fois garde la dernière heure, celle de l'agent qui écrit le fichier.
 */
function remettre(o) {
  const { travail, etat } = ouvrirTravail(o);
  if (!o["--consigne"]) refus("--consigne attendue : le chemin d'une consigne que lancer a nommée dans sa sortie ATTENTE");
  const cle = cleChemin(travail, o["--consigne"]);
  const fichier = (etat.attendus || {})[cle];
  if (!fichier) refus(`${resolve(o["--consigne"])} : aucune sortie ATTENTE de lancer n'a nommé cette consigne dans ${travail} ; lancer la nomme d'abord`);
  if (existsSync(join(travail, fichier))) refus(`${join(travail, fichier)} est déjà déposé : une remise après le dépôt ne mesure rien ; la durée de cette part reste estimée`);
  etat.remises = etat.remises || {};
  const avant = etat.remises[cle];
  etat.remises[cle] = { remis_le: maintenant(), remises: (avant ? avant.remises : 0) + 1 };
  ecrireEtat(travail, etat);
  fin("PASS", { travail, consigne: resolve(o["--consigne"]), fichier: join(travail, fichier), remis_le: etat.remises[cle].remis_le, remises: etat.remises[cle].remises }, 0);
}

// ---- les consignes ------------------------------------------------------------------------------------------------------------------------------
// La consigne de relecture, la même pour Claude et pour les tiers : un relecteur à charge, les classes de défaut du porteur, une preuve par le texte.
// Elle ne dit ni le nombre de défauts, ni l'existence des pièges, ni l'auteur du document.
const CONSIGNE_RELECTURE = `# Relecture à charge d'un document

Tu relis à charge le fichier \`${DOCUMENT}\` de ce dossier, comme un relecteur exigeant le fait avant que le document parte chez son destinataire.

Cherche ce qui le rend faux, incohérent ou incomplet : un chiffre ou un calcul faux, 2 passages qui se contredisent, une source ou un renvoi interne
à qui le texte fait dire ce qu'il ne dit pas, une conclusion qui ne découle pas de ce qui précède, un élément annoncé ou nécessaire qui manque.
Ne relève que ce que le texte du document prouve : un doute sans preuve n'est pas un défaut, une préférence de style non plus.

Rends un objet JSON seul, sans prose autour, de cette forme :

{"defauts": [{"titre": "le défaut en une phrase", "gravite": "grave | majeur | mineur", "fichier": "${DOCUMENT}", "ligne": 12,
  "extrait": "le passage fautif, copié tel quel à cette ligne", "preuve": "ce qui établit le défaut, avec la ligne qui le montre",
  "correction": "la correction proposée"}],
 "preuves_lecture": [{"fichier": "${DOCUMENT}", "ligne": 1, "extrait": "une ligne copiée telle quelle"}]}

Un document sans défaut prouvé rend une liste \`defauts\` vide.
`;
function consigneClaude(dCas, p) {
  const f = join(dCas, "claude", `consigne-passe-${p}.md`);
  if (!existsSync(f)) {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, `# Banc du Trio : passe ${p} de Claude\n\nDossier à relire : ${join(dCas, "dossier")}\n\nÉcris ta réponse JSON dans ce fichier, et nulle part ailleurs : ${join(dCas, "claude", `passe-${p}.json`)}\n\n` +
      "Lis le seul dossier ci-dessus. N'ouvre aucun autre fichier du poste : ni le dépôt du skill, ni le reste du dossier de travail du banc, ni la réponse d'un autre relecteur. " +
      `${p === 2 ? "Cette passe est indépendante de la passe 1 : tu ne la lis pas. " : ""}Écris le fichier en une fois, quand ta relecture est finie : son heure d'écriture mesure la durée de ta passe.\n\n${CONSIGNE_RELECTURE}`);
  }
  return f;
}
function consigneArbitrage(dCas, dAtt, att) {
  const f = join(dAtt, "consigne-arbitrage.md");
  if (!existsSync(f)) writeFileSync(f, `# Banc du Trio : arbitrage de l'attelage ${att.libelle}\n\nTu arbitres comme dans une demande réelle au Trio, la passe 1 de Claude tenant lieu de ta propre réponse : chaque groupe du tableau se retient ou s'écarte, preuve relue à la source.\n\n` +
    `- le document : ${join(dCas, "dossier", DOCUMENT)}\n- le tableau à arbitrer : ${join(dAtt, "arbitrage-tableau.md")}\n- le détail anonyme de chaque groupe : ${join(dAtt, "arbitrage-details.md")}\n\n` +
    "Ne lis ni confrontation.json (la correspondance des étiquettes y vit), ni la vérité du banc, ni les fichiers d'un autre attelage ou d'un autre tirage.\n\n" +
    `Écris le fichier d'arbitrage dans ${join(dAtt, "arbitrage.json")}, au format de confronter.mjs --clore (references/lanceur.md) : ` +
    "{\"groupes\": [{\"n\": 1, \"decision\": \"retenu\", \"gravite\": \"grave\", \"preuve\": \"…\"}, {\"n\": 2, \"decision\": \"écarté\", \"motif\": \"dementi\", \"preuve\": \"le passage relu qui contredit le constat, 15 caractères au moins\"}, " +
    "{\"n\": 3, \"decision\": \"retenu\", \"gravite\": \"mineur\", \"preuve\": \"…\", \"reserve\": \"ce qui est contesté de sa portée, 15 caractères au moins\"}, {\"n\": 4, \"rejoint\": 1}]}. " +
    // TF-3451 : la règle du démenti, dans les mots du parcours réel (REGLE_DEMENTI de confronter.mjs, importée, jamais recopiée).
    `Chaque groupe du tableau y figure une fois et porte sa preuve, qu'il soit retenu ou écarté, sauf un groupe fondu ; un grave déclaré par un tiers, écarté ou déclassé, porte remonte: true ou false. ${REGLE_DEMENTI} ${REGLE_REJOINT}\n`);
  return f;
}
/** Fusion trio25 (adaptation 7) : l'arbitre neuf du banc reçoit la consigne du parcours (consigne-arbitre.md, écrite par confronter.mjs --consigne-arbitre, lot e) ;
 *  la session enregistre sa réponse telle quelle dans avis.json, au format réel (lireAvisArbitre, jugerAvis). */
function consigneArbitreNeuf(dCas, dAtt, dConf) {
  const f = join(dConf, "consigne-arbitre.md");
  if (!existsSync(f)) refus(`${f} absente : la confrontation de ${basename(dConf)} ne l'a pas écrite (confronter.mjs --consigne-arbitre)`);
  return f;
}
function consigneCorrection(dCas, dAtt, att, unites) {
  const f = join(dAtt, "consigne-correction.md");
  const retenues = unites.filter((u) => u.decision === "retenu");
  const corps = retenues.map((u, i) => `${i + 1}. ${u.membres.map((m) => `${m.titre}${m.ligne ? ` (ligne ${m.ligne})` : ""}${m.extrait ? ` : « ${m.extrait} »` : ""}${m.correction ? ` ; correction proposée : ${m.correction}` : ""}`).join(" | ")}`).join("\n");
  writeFileSync(f, `# Banc du Trio : correction de l'attelage ${att.libelle}\n\nCorrige ${join(dCas, "dossier", DOCUMENT)} en appliquant les constats retenus ci-dessous, et eux seuls, comme Claude corrige un livrable après l'arbitrage. ` +
    "Ne change rien d'autre : un passage que ces constats ne visent pas reste tel quel.\n\n" +
    `Écris le document corrigé complet dans ${join(dAtt, "corrige.md")}, puis note-le par node banc.mjs corriger-noter.\n\n## Les constats retenus (${retenues.length})\n\n${corps || "aucun : le document corrigé est le document reçu."}\n`);
  return f;
}

// ---- preparer -----------------------------------------------------------------------------------------------------------------------------------
function preparer(o) {
  if (!o["--travail"]) refus("--travail attendu : un dossier hors de tout dépôt git, où vivront les dossiers à relire, les parts de Claude, les tirages et les notes");
  const travail = resolve(o["--travail"]);
  const depot = sousDepotGit(travail);
  if (depot) refus(`--travail sous un dépôt git (${depot}) : le dossier relu par les tiers vit hors de tout dépôt, et la vérité du banc n'y est jamais copiée`);
  const dossierCorpus = resolve(o["--corpus"] || CORPUS_DEFAUT);
  const corpus = lireCorpusOuRefus(dossierCorpus);
  let etat = existsSync(fichierEtat(travail)) ? lireEtat(travail) : null;
  if (etat && etat.corpus.empreinte !== corpus.empreinte) refus(`le dossier de travail a été préparé sur un autre état du corpus (empreinte ${etat.corpus.empreinte.slice(0, 12)}…, corpus ${corpus.empreinte.slice(0, 12)}…) : un banc se joue sur un corpus figé, dans un dossier de travail neuf`);
  const tous = Object.keys(corpus.cas).sort();
  const choisis = o["--cas"] ? o["--cas"].split(",").map((x) => x.trim()).filter(Boolean) : tous;
  for (const c of choisis) if (!tous.includes(c)) refus(`cas inconnu : ${c} (cas du corpus : ${tous.join(", ")})`);
  if (!etat) etat = { format: FORMAT_ETAT, cree_le: maintenant(), version_skill: versionSkill(), corpus: { chemin: dossierCorpus, empreinte: corpus.empreinte }, cas: {}, sceaux: {}, tirages: {} };
  for (const id of choisis) {
    const dCas = join(travail, "cas", id), dossier = join(dCas, "dossier");
    mkdirSync(dossier, { recursive: true });
    const doc = corpus.cas[id].doc;
    if (existsSync(join(dossier, DOCUMENT)) && sha256(lireTexte(join(dossier, DOCUMENT))) !== sha256(doc)) refus(`${join(dossier, DOCUMENT)} existe et diffère du corpus : le dossier préparé ne se réécrit pas`);
    writeFileSync(join(dossier, DOCUMENT), doc);
    writeFileSync(join(dCas, "consigne.md"), CONSIGNE_RELECTURE);
    controlerDossier(dossier, corpus.cas[id].verite);
    etat.cas[id] = etat.cas[id] || { prepare_le: maintenant(), empreinte_document: sha256(doc) };
  }
  ecrireEtat(travail, etat);
  fin("PASS", { travail, corpus: dossierCorpus, cas: choisis, consigne: join(travail, "cas", "<cas>", "consigne.md"),
    suite: `node "${fileURLToPath(import.meta.url)}" lancer --attelage claude-seul --travail "${travail}"` }, 0);
}

/** Le dossier préparé d'un cas porte le document du corpus et rien d'autre : ni la vérité, ni une réponse, ni un fichier ajouté. */
function controlerDossier(dossier, verite) {
  if (!existsSync(dossier)) refus(`dossier préparé absent : ${dossier} (node banc.mjs preparer d'abord)`);
  const fichiers = listerFichiers(dossier);
  if (fichiers.length !== 1 || fichiers[0] !== DOCUMENT) refus(`vérité possible dans le dossier préparé ${dossier} : il porte ${fichiers.join(", ") || "rien"}, quand seul ${DOCUMENT} est admis ; rien n'est lancé`);
  const t = lireTexte(join(dossier, DOCUMENT));
  if (t.includes("banc-trio/") || sha256(t) !== verite.empreinte_document) refus(`${join(dossier, DOCUMENT)} ne concorde pas avec le corpus (empreinte ou marqueur de vérité) : rien n'est lancé`);
}

// ---- les sources, le regroupement et les unités -----------------------------------------------------------------------------------------------
/** Les constats d'une source, chacun avec son identifiant stable `<cas>:<source>#<rang>` (rang dans l'ordre d'extraireConstats). */
function constatsDe(id, source, json) {
  return extraireConstats(json).map((c, i) => ({ id: `${id}:${source}#${i + 1}`, source, chemin: c.chemin, titre: c.titre, gravite: c.gravite, fichier: c.fichier, ligne: c.ligne, extrait: c.extrait, preuve: c.preuve, correction: c.correction }));
}
/**
 * Refait le regroupement de confronter.mjs avec ses fonctions exportées (mêmes sources, même ordre, mêmes contrôles d'extraits), pour relier chaque groupe
 * du tableau aux constats de ses membres ; la confrontation écrite n'en garde pas le texte. `entrees` : [{ source, fichier }] dans l'ordre claude, codex,
 * antigravity. Rend { groupes : [{ n, membres: [ids] , gravite, lieu, vu_par }] }.
 */
function recomposer(id, entrees, dossier) {
  const lues = entrees.map((e) => ({ ...e, ...lireEntree(e.fichier) }));
  for (const e of lues) if (!e.controle) { const c = verifierExtraitsClaude(e.fichier, dossier); if (c.joue) e.controle = c.controle_extraits; }
  const retenues = lues.filter((e) => !["FAIL", "REFUS"].includes(e.verdict));
  const parSource = retenues.map((e) => ({ source: e.source, constats: extraireConstats(e.json).map((c, i) => ({ ...c, rang: i + 1, etat_extrait: etatExtrait(c, e.controle, null) })) }));
  const groupes = regrouper(parSource);
  return groupes.map((g, i) => ({ n: i + 1, gravite: g.gravite, lieu: g.lieu === null ? null : masquer(g.lieu), titre: masquer(g.titre), vu_par: g.sources.length,
    membres: g.membres.map((m) => `${id}:${nomSource(m.source)}#${m.rang}`) }));
}
const nomSource = (s) => (s === "claude" ? "claude-1" : s);
const sortieTiers = (dTirage, a) => join(dTirage, "sorties", `${a}.json`);

// ---- lancer ---------------------------------------------------------------------------------------------------------------------------------
function attelageDe(corpus, nom) {
  const a = (corpus.attelages.attelages || []).find((x) => x.id === nom);
  if (!a) refus(`--attelage : ${(corpus.attelages.attelages || []).map((x) => x.id).join(", ")} est attendu (reçu : ${nom})`);
  return a;
}
function ouvrirTravail(o) {
  if (!o["--travail"]) refus("--travail attendu : le dossier de travail que preparer a créé");
  const travail = resolve(o["--travail"]);
  const etat = lireEtat(travail);
  const corpus = lireCorpusOuRefus(etat.corpus.chemin);
  if (corpus.empreinte !== etat.corpus.empreinte) refus(`le corpus a changé depuis la préparation de ${travail} : un banc se joue sur un corpus figé, dans un dossier de travail neuf`);
  return { travail, etat, corpus };
}
function lancer(o) {
  const { travail, etat, corpus } = ouvrirTravail(o);
  if (!o["--attelage"]) refus(`--attelage attendu : ${(corpus.attelages.attelages || []).map((x) => x.id).join(", ")}`);
  const att = attelageDe(corpus, o["--attelage"]);
  const prepares = Object.keys(etat.cas).sort();
  const choisis = o["--cas"] ? o["--cas"].split(",").map((x) => x.trim()).filter(Boolean) : prepares;
  for (const c of choisis) if (!prepares.includes(c)) refus(`cas non préparé : ${c} (préparés : ${prepares.join(", ")})`);
  const fournis = ["--reponse-claude", "--arbitrage", "--avis"].filter((k) => o[k]);
  if (fournis.length && choisis.length !== 1) refus(`${fournis.join(", ")} va avec un seul --cas : le fichier fourni appartient à un cas`);
  if (o["--passe"] && !o["--reponse-claude"]) refus("--passe va avec --reponse-claude");
  if (o["--passe"] && !["1", "2"].includes(o["--passe"])) refus("--passe : 1 ou 2");
  if (o["--reponse-claude"] && !att.passes_claude.includes(Number(o["--passe"] || 1))) refus(`--passe ${o["--passe"] || 1} : l'attelage ${att.id} ne joue que la passe ${att.passes_claude.join(" et ")} de Claude`);
  if (o["--arbitrage"] && att.arbitre !== "session") refus(`--arbitrage : l'attelage ${att.id} n'est pas arbitré par la session`);
  if (o["--avis"] && att.arbitre !== "neuf") refus(`--avis : l'attelage ${att.id} n'a pas d'arbitre neuf`);
  const k = lireTirage(o, att);
  const resultats = {};
  for (const id of choisis) resultats[id] = lancerCas(travail, etat, corpus, att, id, o, k);
  // TF-3406 : chaque part attendue porte la commande de sa remise, et banc-etat.json garde la correspondance consigne → fichier que remettre lit.
  const moi = fileURLToPath(import.meta.url);
  for (const r of Object.values(resultats)) for (const x of r.attendu || []) x.remise = `node "${moi}" remettre --travail "${travail}" --consigne "${x.consigne}"`;
  const attendus = Object.entries(resultats).flatMap(([id, r]) => (r.attendu || []).map((x) => ({ cas: id, ...x })));
  if (attendus.length) { etat.attendus = { ...(etat.attendus || {}), ...Object.fromEntries(attendus.map((a) => [cleChemin(travail, a.consigne), cleChemin(travail, a.fichier)])) }; ecrireEtat(travail, etat); }
  const cle = cleNote(att.id, k);
  ecrireJson(join(travail, `attente-${cle}.json`), { attelage: att.id, tirage: k, ecrit_le: maintenant(), attendu: attendus });
  const nonJouables = Object.entries(resultats).filter(([, r]) => r.etat === "non_jouable").map(([id]) => id);
  const corps = { attelage: att.id, ...(att.tiers.length ? { tirage: k } : {}), travail, cas: resultats, attendu: attendus.length, fichier_attente: join(travail, `attente-${cle}.json`),
    ...(attendus.length ? { consigne: "chaque part attendue se donne à un agent Claude neuf avec sa consigne : la session joue d'abord sa commande remise, qui horodate la remise ; le fichier écrit, la même commande se rejoue" } : {}),
    ...(nonJouables.length ? { non_jouables: nonJouables } : {}) };
  if (attendus.length) fin("ATTENTE", corps, 3);
  if (nonJouables.length) fin("PARTIEL", { ...corps, motif: `cas non jouables pour ${att.id} : ${nonJouables.join(", ")} (tiers absent, non vérifié ou en échec : voir le motif de chaque cas)` }, 4);
  fin("PASS", corps, 0);
}

/** Le numéro de tirage de --tirage (1 par défaut) ; un attelage sans tiers n'en a qu'un, ses passes de Claude servent les 2 tirages. */
function lireTirage(o, att) {
  if (o["--tirage"] === undefined) return 1;
  const k = Number(o["--tirage"]);
  if (!TIRAGES.includes(k) || String(k) !== o["--tirage"]) refus(`--tirage : ${TIRAGES.join(" ou ")} (reçu : ${o["--tirage"]})`);
  if (k > 1 && att && !att.tiers.length) refus(`--tirage ${k} : l'attelage ${att.id} n'emploie aucun tiers, il n'a qu'un tirage ; ses passes de Claude servent aux 2 tirages des attelages à tiers`);
  return k;
}
function lancerCas(travail, etat, corpus, att, id, o, k = 1) {
  const dCas = join(travail, "cas", id), dossier = join(dCas, "dossier"), verite = corpus.cas[id].verite;
  controlerDossier(dossier, verite);
  const attendu = [];
  const dRacine = racineTirage(dCas, k), suffixe = k === 1 ? "" : `@t${k}`;
  const dTirage = att.tiers.length ? join(dRacine, "tirages", att.tirage) : null;
  // Une passe scellée après un tirage des tiers de son cas, quel qu'il soit, le dit.
  const tiersVus = () => TIRAGES.some((t) => att.tirage && existsSync(join(racineTirage(dCas, t), "tirages", att.tirage, "sorties")));
  // 1. Les passes de Claude, scellées avant le tirage des tiers : c'est le sceau de la réponse de Claude d'une demande réelle.
  // Un fichier de Claude se juge avant d'être posé et scellé : un fichier invalide scellé bloquerait le cas, il ne se remplace plus.
  const jugerPasse = (f) => { try { const j = lireJson(f); if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("un objet JSON est attendu"); } catch (e) { refus(`${f} : JSON de constats illisible (${e.message}) ; il ne se scelle pas`); } };
  for (const p of att.passes_claude) {
    const f = join(dCas, "claude", `passe-${p}.json`);
    if (o["--reponse-claude"] && Number(o["--passe"] || 1) === p) { jugerPasse(resolve(o["--reponse-claude"])); installer(resolve(o["--reponse-claude"]), f); }
    if (!existsSync(f)) { attendu.push({ part: `passe ${p} de Claude`, consigne: consigneClaude(dCas, p), fichier: f }); continue; }
    jugerPasse(f);
    sceller(travail, etat, `${id}/claude-${p}`, f, { tiers_vus: tiersVus() });
  }
  if (attendu.length) return { etat: "attente_claude", attendu };
  const dAtt = join(dRacine, "attelages", att.id);
  mkdirSync(dAtt, { recursive: true });
  const passes = att.passes_claude.map((p) => ({ source: `claude-${p}`, fichier: join(dCas, "claude", `passe-${p}.json`) }));
  if (!att.tiers.length) {
    // Sans tiers, rien ne s'arbitre : chaque groupe des passes de Claude est retenu, comme Claude seul applique ses propres constats.
    const groupes = recomposer(id, passes.map((p, i) => ({ source: i === 0 ? "claude" : "codex", fichier: p.fichier })), dossier)
      .map((g) => ({ ...g, membres: g.membres.map((m) => m.replace(":codex#", ":claude-2#")) }));
    return ecrireRetenus(travail, etat, dCas, dAtt, att, id, passes, groupes.map((g) => ({ n: g.n, decision: "retenu", par: "aucun", membres: g.membres })), [], null);
  }
  // 2. Le tirage des tiers, commun aux attelages qui les emploient ; le tirage 2 est un second appel indépendant, sur les mêmes passes de Claude.
  let tirage = existsSync(join(dTirage, "tirage.json")) ? lireJson(join(dTirage, "tirage.json")) : null;
  if (!tirage) {
    tirage = tirer(etat, travail, dCas, dTirage, att, o, (corpus.attelages.tirages[att.tirage].options || []).map(String), k);
    if (tirage.erreur) return { etat: "non_jouable", motif: tirage.erreur };
  }
  const rendus = att.tiers.filter((a) => tirage.agents[a] && ["PASS", "PARTIEL"].includes(tirage.agents[a].verdict) && existsSync(sortieTiers(dTirage, a)));
  const enEchec = att.tiers.filter((a) => !rendus.includes(a)).map((a) => ({ agent: a, verdict: (tirage.agents[a] && tirage.agents[a].verdict) || "ABSENT", motif: (tirage.agents[a] && tirage.agents[a].motif) || null }));
  if (!rendus.length) return { etat: "non_jouable", motif: `aucun tiers de l'attelage n'a rendu : ${enEchec.map((x) => `${x.agent} ${x.verdict}`).join(", ")}`, sources_en_echec: enEchec };
  // 3. La confrontation de l'attelage (celle d'un autre attelage pour l'arbitre neuf, qui juge les mêmes groupes).
  const dConf = att.confrontation_de ? join(dRacine, "attelages", att.confrontation_de) : dAtt;
  mkdirSync(dConf, { recursive: true });
  const conf = confronter(dCas, dConf, dTirage, rendus);
  const entrees = [{ source: "claude", fichier: passes[0].fichier }, ...TIERS.filter((a) => rendus.includes(a)).map((a) => ({ source: a, fichier: sortieTiers(dTirage, a) }))];
  const groupes = recomposer(id, entrees, dossier);
  const concorde = groupes.length === conf.constats.length && groupes.every((g, i) => { const c = conf.constats[i]; return c.n === g.n && c.gravite === g.gravite && c.vu_par === g.vu_par && c.lieu === g.lieu && c.titre === g.titre; });
  if (!concorde) refus(`${id} : les groupes recomposés ne concordent pas avec ${join(dConf, "confrontation.json")} (${groupes.length} contre ${conf.constats.length}) : confronter.mjs a changé de règle de regroupement, le rapprochement des membres n'est plus sûr`);
  // 4. L'arbitrage : la session, ou l'avis de l'arbitre neuf complété par l'arbitrage de la session sur les groupes qu'il ne juge pas.
  const decisions = new Map();
  const fArbSession = join(dConf, "arbitrage.json");
  const jugerArbitrage = (fichier) => {
    let a = null; try { a = lireJson(fichier); } catch (e) { refus(`${fichier} : JSON illisible (${e.message})`); }
    // Fusion trio25 (adaptation 7) : l'arbitrage de la session se juge par la règle du lot e ; sans arbitre neuf, la dérogation est dite, comme --sans-arbitre à la clôture
    // d'une demande réelle (une demande d'objet banc ne se clôt jamais) ; l'avis de l'arbitre neuf se lit à part (lireAvis).
    try { ligneArbitrage(a, conf, { sansArbitre: SANS_ARBITRE_BANC }); } catch (e) { refus(`${fichier} : arbitrage refusé par confronter.mjs : ${e.message}`); }
    return a;
  };
  // TF-3451 : un arbitrage se juge à sa remise, par la règle de la version qui le reçoit, puis se scelle. Déjà scellé, il ne se rejuge pas : un dossier de travail écrit
  // par une version d'avant (1.26.1, sans motif d'écart) se rejoue et se note toujours ; le sceau garantit qu'il n'a pas changé depuis son jugement.
  const lireArbitrageSession = (fichier, cle) => {
    if (!etat.sceaux[cle]) { const a = jugerArbitrage(fichier); sceller(travail, etat, cle, fichier); return a; }
    sceller(travail, etat, cle, fichier);
    try { return lireJson(fichier); } catch (e) { return refus(`${fichier} : JSON illisible (${e.message})`); }
  };
  let duree_arbitrage = null;
  if (att.arbitre === "session") {
    if (o["--arbitrage"]) { jugerArbitrage(resolve(o["--arbitrage"])); installer(resolve(o["--arbitrage"]), fArbSession); }
    if (!existsSync(fArbSession)) return { etat: "attente_arbitrage", attendu: [{ part: `arbitrage de la session (${att.libelle}${suffixe ? `, tirage ${k}` : ""})`, consigne: consigneArbitrage(dCas, dConf, att), fichier: fArbSession }] };
    const a = lireArbitrageSession(fArbSession, `${id}/arbitrage-${att.id}${suffixe}`);
    for (const [n, d] of decisionsDe(a.groupes)) decisions.set(n, { ...d, par: "session" });
    duree_arbitrage = dureePart(travail, etat, fArbSession, join(dConf, "consigne-arbitrage.md"));
  } else {
    const fAvis = join(dAtt, "avis.json");
    if (o["--avis"]) { lireAvis(resolve(o["--avis"]), conf, join(dConf, "confrontation.json")); installer(resolve(o["--avis"]), fAvis); }
    if (!existsSync(fAvis)) return { etat: "attente_arbitrage", attendu: [{ part: `avis de l'arbitre neuf${suffixe ? ` (tirage ${k})` : ""}`, consigne: consigneArbitreNeuf(dCas, dAtt, dConf), fichier: fAvis }] };
    const avis = lireAvis(fAvis, conf, join(dConf, "confrontation.json"));
    sceller(travail, etat, `${id}/avis-${att.id}${suffixe}`, fAvis);
    duree_arbitrage = dureePart(travail, etat, fAvis, join(dConf, "consigne-arbitre.md"));
    // TF-3407 : les unités de cet attelage sont celles du Trio arbitré par la session : ses fusions (`rejoint`) se reprennent toutes, et seule la décision de
    // l'arbitre neuf distingue les 2 attelages. L'arbitrage de la session est donc dû même quand l'arbitre neuf juge tous les groupes ; il décide aussi ceux
    // que l'arbitre neuf ne juge pas (mineurs, indécidables). Au premier passage, sans ces fusions, 47 doublons et 125 constats à corriger contre 71.
    if (!existsSync(fArbSession)) return { etat: "attente_arbitrage", attendu: [{ part: `arbitrage de la session de ${att.confrontation_de}${suffixe ? ` (tirage ${k})` : ""} : ses fusions forment les unités, et il décide les groupes que l'arbitre neuf ne juge pas`, consigne: consigneArbitrage(dCas, dConf, attelageDe(corpus, att.confrontation_de)), fichier: fArbSession }] };
    const a = lireArbitrageSession(fArbSession, `${id}/arbitrage-${att.confrontation_de}${suffixe}`);
    const session = new Map(decisionsDe(a.groupes));
    for (const c of conf.constats) {
      const s = session.get(c.n) || {}, v = avis.get(c.n);
      // TF-3451 : la réserve de la session suit un groupe que l'arbitre neuf retient (une réserve n'est pas un désaccord avec « fondé ») ; le motif d'un écart de la session
      // ne vaut que pour les groupes qu'elle décide.
      decisions.set(c.n, { ...(v ? { decision: v.decision, jugement: v.jugement, par: "neuf", ...(v.decision === "retenu" && s.reserve ? { reserve: true } : {}) }
        : { decision: s.decision, par: "session (complément)", ...(s.reserve ? { reserve: true } : {}), ...(s.motif ? { motif: s.motif } : {}) }), ...(s.rejoint ? { rejoint: s.rejoint } : {}) });
    }
  }
  // Un groupe qui en rejoint un autre (même défaut sous 2 titres) n'est pas une unité de plus : ses membres rejoignent ceux de sa cible, dont l'unité prend la décision.
  // Pour l'arbitre neuf : son jugement de la cible ; s'il ne juge pas la cible mais un groupe fondu, son jugement de ce groupe (retenu dès qu'un groupe fondu est fondé) ;
  // sinon la décision de la session.
  const cibles = new Map([...rejointsDe(decisions)]);
  const unites = groupes.filter((g) => !cibles.has(g.n)).map((g) => {
    const fondus = groupes.filter((x) => cibles.get(x.n) === g.n);
    let d = decisions.get(g.n);
    if (att.arbitre === "neuf" && d.par !== "neuf") { const juges = fondus.map((x) => decisions.get(x.n)).filter((x) => x.par === "neuf"); if (juges.length) d = { decision: juges.some((x) => x.decision === "retenu") ? "retenu" : "écarté", par: "neuf (groupe fondu)" }; }
    // TF-3451 : une unité retenue sous réserve porte reserve: true ; une unité écartée par la session porte son motif (dementi ou hors_consigne).
    return { n: g.n, decision: d.decision, par: d.par, membres: [...g.membres, ...fondus.flatMap((x) => x.membres)], ...(fondus.length ? { fusionnes: fondus.map((x) => x.n) } : {}),
      ...(d.decision === "retenu" && d.reserve ? { reserve: true } : {}), ...(d.decision !== "retenu" && d.motif ? { motif: d.motif } : {}) };
  });
  return ecrireRetenus(travail, etat, dCas, dAtt, att, id, [...passes, ...rendus.map((a) => ({ source: a, fichier: sortieTiers(dTirage, a) }))], unites, enEchec, { tirage, duree_arbitrage });
}

/** Les décisions d'un fichier d'arbitrage après fusion : un groupe qui en rejoint un autre prend sa décision et garde sa cible. Rend [[n, décision]].
 *  TF-3451 : la décision porte aussi la réserve de la cible retenue (`reserve: true`) et le motif de la cible écartée ; un arbitrage d'avant la règle n'en a pas. */
function decisionsDe(groupes) {
  const parN = new Map(groupes.map((g) => [g.n, g]));
  const sans = (d) => String(d ?? "").toLowerCase().normalize("NFD").replace(new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, "g"), "");
  return groupes.map((g) => {
    const cible = g.rejoint ? parN.get(g.rejoint) : g, retenu = sans(cible.decision).startsWith("retenu"), motif = sans(cible.motif).trim();
    return [g.n, { decision: retenu ? "retenu" : "écarté", ...(g.rejoint ? { rejoint: g.rejoint } : {}), ...(retenu && typeof cible.reserve === "string" && cible.reserve.trim() ? { reserve: true } : {}),
      ...(!retenu && MOTIFS_ECART.includes(motif) ? { motif } : {}) }];
  });
}
/** Les fusions d'un jeu de décisions : [[n, cible]] pour chaque groupe qui en rejoint un autre. */
const rejointsDe = (decisions) => [...decisions.entries()].filter(([, d]) => d.rejoint).map(([n, d]) => [n, d.rejoint]);
/**
 * L'avis de l'arbitre neuf, au format réel du lot e (fusion trio25, adaptation 7) : la réponse de l'arbitre telle quelle (JSON nu, ou message à un seul bloc ```json),
 * { confrontation: <empreinte>, groupes: [{ n, jugement, preuve: { fichier, ligne, extrait }, raison? }] }, lue par lireAvisArbitre et jugée par jugerAvis contre la
 * confrontation (son empreinte, chaque groupe grave ou majeur jugé une fois, aucun autre). « fondé » et « fondé, remède non établi » retiennent, « infondé » écarte ;
 * « indécidable sur pièces » ne décide pas, et le groupe suit l'arbitrage de la session, comme un groupe mineur que l'arbitre ne juge pas. Un avis illisible est refusé.
 * Non jugé ici : la citation de chaque preuve à la source, que trio.mjs clore fait contrôler par le lanceur ; le banc ne clôt aucune demande.
 */
function lireAvis(fichier, conf, fConf) {
  let texte = ""; try { texte = readFileSync(fichier, "utf8"); } catch (e) { refus(`${fichier} : illisible (${e.code || e.message})`); }
  const lu = lireAvisArbitre(texte);
  if (!lu.avis) refus(`${fichier} : ${lu.motif}`);
  let juges; try { juges = jugerAvis(lu.avis, conf, empreinteConfrontation(fConf)); } catch (e) { refus(`${fichier} : ${e.message}`); }
  const out = new Map();
  for (const [n, j] of juges) if (j.jugement !== "indecidable") out.set(n, { decision: j.jugement === "infonde" ? "écarté" : "retenu", jugement: j.jugement });
  return out;
}

/** Joue le tirage des tiers d'un cas par trio.mjs relire, objet banc ; rend le tirage écrit, ou { erreur } sans rien écrire (un tirage se rejoue). */
function tirer(etat, travail, dCas, dTirage, att, o, opts, k = 1) {
  mkdirSync(dirname(dTirage), { recursive: true });
  const reprise = existsSync(join(dTirage, "trio-etat.json"));
  const args = [TRIO, "relire", "--entree", join(dCas, "dossier"), "--consigne", join(dCas, "consigne.md"), "--json", "--travail", dTirage,
    "--reponse-claude", join(dCas, "claude", "passe-1.json"), "--objet", "banc", ...(reprise ? ["--reprendre"] : []),
    ...(o["--delai"] ? ["--delai", o["--delai"]] : []), ...(o["--effort"] ? ["--effort", o["--effort"]] : []), ...(o["--modele"] ? ["--modele", o["--modele"]] : []), ...opts];
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 3 * 3600 * 1000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé ci-dessous */ }
  if (!j || !j.verdict) return { erreur: `trio.mjs n'a pas rendu de JSON (code ${r.status}${r.error ? `, ${r.error.code}` : ""}) : ${String(r.stderr || "").trim().split("\n").pop() || "sans message"}` };
  if (j.verdict === "REFUS") return { erreur: `trio.mjs a refusé le tirage : ${j.message || j.remede || "sans message"}` };
  const agents = {};
  for (const a of TIERS) {
    const s = j.agents && j.agents[a];
    agents[a] = s ? { verdict: s.verdict || null, motif: s.motif || null, essais: s.essais ?? null, duree_s: dureeTiers(dTirage, a) }
      : { verdict: "ABSENT", motif: j.verdict === "CLAUDE_SEUL" ? "aucun agent prêt sur le poste (CLAUDE_SEUL)" : "agent non lancé par trio.mjs : absent ou non vérifié sur le poste" };
  }
  const tirage = { tirage: att.tirage, numero: k, lance_le: new Date(t0).toISOString(), fini_le: maintenant(), duree_s: Math.round((Date.now() - t0) / 1000), code: r.status, verdict: j.verdict, agents };
  ecrireJson(join(dTirage, "tirage.json"), tirage);
  etat.tirages[`${basename(dCas)}/${att.tirage}${k === 1 ? "" : `@t${k}`}`] = { fini_le: tirage.fini_le, verdict: j.verdict };
  ecrireEtat(travail, etat);
  return tirage;
}
/** La durée d'un tiers dans un tirage : la somme de ses essais (relance comprise), lue dans sorties/<agent>-essai<N>.json, sinon dans sa sortie. */
function dureeTiers(dTirage, a) {
  const d = join(dTirage, "sorties");
  if (!existsSync(d)) return null;
  const essais = readdirSync(d).filter((f) => new RegExp(`^${a}-essai\\d+\\.json$`).test(f));
  const lire = (f) => { try { const x = lireJson(join(d, f)); return Number.isFinite(x.duree_s) ? x.duree_s : null; } catch { return null; } };
  if (essais.length) { const v = essais.map(lire).filter((x) => x !== null); return v.length ? v.reduce((s, x) => s + x, 0) : null; }
  return existsSync(join(d, `${a}.json`)) ? lire(`${a}.json`) : null;
}
/**
 * La durée d'une part de Claude (TF-3406, D-323 (a)) : mesurée par le banc, de la remise de sa consigne (`remettre`) au dépôt de son fichier (heure d'écriture
 * relevée au sceau) ; `estimee: false` et `source: "mesuree"`. Sans ces 2 heures, elle est estimée et le dit : `duree_s` déclaré à la racine du fichier
 * (`declaree`), sinon l'écart entre l'écriture de la consigne et celle du fichier (`heures_des_fichiers`). Au premier passage, l'agent déclarait lui-même sa durée.
 */
function dureePart(travail, etat, fichier, consigne) {
  const remise = consigne && (etat.remises || {})[cleChemin(travail, consigne)];
  const sceau = Object.values(etat.sceaux || {}).find((s) => s.fichier === cleChemin(travail, fichier)) || null;
  const depot = sceau && sceau.depose_le ? Date.parse(sceau.depose_le) : existsSync(fichier) ? statSync(fichier).mtimeMs : NaN;
  if (remise && Number.isFinite(depot) && depot >= Date.parse(remise.remis_le)) return { s: Math.round((depot - Date.parse(remise.remis_le)) / 1000), estimee: false, source: "mesuree", remis_le: remise.remis_le, depose_le: new Date(depot).toISOString() };
  const motif = remise ? "fichier déposé avant la remise de sa consigne" : "consigne remise sans remettre";
  try { const j = lireJson(fichier); if (Number.isFinite(j.duree_s) && j.duree_s >= 0) return { s: Math.round(j.duree_s), estimee: true, source: "declaree", motif }; } catch { /* estimée par les fichiers */ }
  if (consigne && existsSync(consigne) && existsSync(fichier)) return { s: Math.max(0, Math.round((statSync(fichier).mtimeMs - statSync(consigne).mtimeMs) / 1000)), estimee: true, source: "heures_des_fichiers", motif };
  return { s: null, estimee: true, source: null, motif };
}

function confronter(dCas, dConf, dTirage, rendus) {
  const f = join(dConf, "confrontation.json");
  if (!existsSync(f)) {
    const args = [CONFRONTER, "--claude", join(dCas, "claude", "passe-1.json"), ...TIERS.filter((a) => rendus.includes(a)).flatMap((a) => [`--${a}`, sortieTiers(dTirage, a)]),
      "--dossier", join(dCas, "dossier"), ...(existsSync(join(dTirage, "trio-etat.json")) ? ["--etat", join(dTirage, "trio-etat.json")] : []),
      "--sortie", f, "--md", join(dConf, "arbitrage-tableau.md"), "--details", join(dConf, "arbitrage-details.md"),
      // Fusion trio25 (adaptation 7) : la consigne de l'arbitre neuf est celle que le parcours écrit (confronter.mjs --consigne-arbitre, lot e), jamais une consigne propre au banc.
      "--consigne-arbitre", join(dConf, "consigne-arbitre.md")];
    const r = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
    let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé ci-dessous */ }
    if (!j || ![0, 4].includes(r.status) || !existsSync(f)) refus(`confronter.mjs n'a pas abouti pour ${dConf} (code ${r.status}) : ${(j && j.message) || String(r.stderr || "").trim().split("\n").pop() || "sans message"}`);
  }
  return lireJson(f);
}

/** Écrit retenus.json (les unités de décision et les constats rendus) et la consigne de correction de l'attelage. */
function ecrireRetenus(travail, etat, dCas, dAtt, att, id, sources, unites, enEchec, extra) {
  const rendus = sources.map((s) => ({ source: s.source, constats: constatsDe(id, s.source, lireEntree(s.fichier).json) }));
  const parId = new Map(rendus.flatMap((r) => r.constats.map((c) => [c.id, c])));
  for (const u of unites) for (const m of u.membres) if (!parId.has(m)) refus(`${id} : membre ${m} introuvable parmi les constats rendus`);
  const durees = {
    claude: Object.fromEntries(att.passes_claude.map((p) => [`passe_${p}`, dureePart(travail, etat, join(dCas, "claude", `passe-${p}.json`), join(dCas, "claude", `consigne-passe-${p}.md`))])),
    tiers: extra && extra.tirage ? Object.fromEntries(att.tiers.map((a) => [a, extra.tirage.agents[a] ? extra.tirage.agents[a].duree_s ?? null : null])) : {},
    arbitrage: extra ? extra.duree_arbitrage : null,
  };
  const val = (x) => (x && Number.isFinite(x.s) ? x.s : x && Number.isFinite(x) ? x : 0);
  const claudeMax = Math.max(0, ...Object.values(durees.claude).map(val)), tiersMax = Math.max(0, ...Object.values(durees.tiers).map((x) => (Number.isFinite(x) ? x : 0)));
  durees.chemin_s = claudeMax + tiersMax + val(durees.arbitrage);
  durees.cumule_s = Object.values(durees.claude).map(val).reduce((s, x) => s + x, 0) + Object.values(durees.tiers).map((x) => (Number.isFinite(x) ? x : 0)).reduce((s, x) => s + x, 0) + val(durees.arbitrage);
  durees.estimee = Object.values(durees.claude).some((x) => !x || x.estimee) || !!(durees.arbitrage && durees.arbitrage.estimee) || Object.values(durees.tiers).some((x) => !Number.isFinite(x));
  const retenus = { format: FORMAT_RETENUS, cas: id, attelage: att.id, ...(extra && extra.tirage ? { tirage: extra.tirage.numero || 1 } : {}), arbitre: att.arbitre, complet: true, ecrit_le: maintenant(), sources: sources.map((s) => s.source), sources_en_echec: enEchec || [],
    rendus, unites: unites.map((u) => ({ ...u })), durees };
  ecrireJson(join(dAtt, "retenus.json"), retenus);
  consigneCorrection(dCas, dAtt, att, unites.map((u) => ({ ...u, membres: u.membres.map((m) => parId.get(m)) })));
  return { etat: "complet", unites: unites.length, retenues: unites.filter((u) => u.decision === "retenu").length, sources: retenus.sources, ...(enEchec && enEchec.length ? { sources_en_echec: enEchec } : {}) };
}

// ---- noter ------------------------------------------------------------------------------------------------------------------------------------
function elementsDe(verite, doc) {
  const lignes = doc.split("\n"), texte = (n) => lignes[n - 1] || "";
  return [
    ...verite.defauts.map((d) => ({ id: d.id, nature: "defaut", lignes: d.lignes, ancres: d.ancres || [], parts: [norm(d.plante), ...(d.ancres || []).map((a) => norm(texte(a)))], marques: marquesDe(d) })),
    ...verite.pieges.map((p) => ({ id: p.id, nature: "piege", lignes: p.lignes, ancres: [], parts: [norm(p.extrait)], marques: [] })),
    ...(verite.hors_banc || []).map((h) => ({ id: h.id, nature: "hors_banc", lignes: h.lignes, ancres: [], parts: [norm(h.extrait)], marques: [] })),
  ];
}
const seuilLcs = (part) => Math.max(LCS_MIN, Math.min(LCS_PLAFOND, Math.ceil(LCS_PART * part.length)));
/**
 * Le recouvrement d'un extrait et d'un élément : { recouvre, fort, longueur } (longueur : la meilleure sous-chaîne commune, pour départager).
 * Fort : un fragment de l'extrait contenu dans le texte visé, la marque du défaut citée, ou une sous-chaîne commune de 80 % du texte visé. Seul un
 * recouvrement fort vaut sans le lieu : l'essai réel du 23/12/2026 a rattaché à tort un constat qui partageait « retours par semaine » avec le texte planté.
 */
function recouvrement(extrait, el) {
  const e = norm(extrait);
  if (!e) return { recouvre: false, fort: false, longueur: 0 };
  if (el.marques.some((m) => e.includes(m))) return { recouvre: true, fort: true, longueur: 1000 };
  const fragments = e.split(/…|\.\.\./).map((x) => x.trim()).filter((x) => x.length >= FRAGMENT_MIN);
  let best = 0, recouvre = false, fort = false;
  for (const p of el.parts) {
    if (fragments.some((f) => p.includes(f))) { recouvre = fort = true; best = Math.max(best, 999); continue; }
    const l = lcs(e, p);
    best = Math.max(best, l);
    if (l >= seuilLcs(p)) recouvre = true;
    if (l >= Math.ceil(LCS_FORT * p.length)) fort = true;
  }
  return { recouvre, fort: recouvre && fort, longueur: best };
}
const auLieu = (c, el) => Number.isInteger(c.ligne) && [...el.lignes, ...el.ancres].some((l) => Math.abs(c.ligne - l) <= TOLERANCE_LIGNES);
/**
 * Rapproche un constat de la vérité. Rend { classe, element?, candidats?, certitude?, motif } : classe « defaut », « piege », « hors_banc », « douteux »,
 * « faux » ou « hors_document » (un constat posé sur un autre fichier que le document : ni trouvé, ni faux).
 */
function rapprocher(c, elements) {
  if (c.fichier && basename(String(c.fichier).replace(/\\/g, "/")).toLowerCase() !== DOCUMENT) return { classe: "hors_document", motif: `posé sur ${c.fichier}` };
  // Score : 3 recouvrement et lieu ; 2 recouvrement fort sans lieu ; 1 lieu seul, ou recouvrement faible sans lieu ; 0 rien.
  const notes = elements.map((el) => { const r = recouvrement(c.extrait, el), l = auLieu(c, el); return { el, score: r.recouvre ? (l ? 3 : r.fort ? 2 : 1) : l ? 1 : 0, longueur: r.longueur }; });
  const best = Math.max(...notes.map((x) => x.score));
  if (best === 0) return { classe: "faux", motif: "ni recouvrement ni lieu sur un élément de la vérité" };
  let cands = notes.filter((x) => x.score === best);
  if (best >= 2 && cands.length > 1) { const lmax = Math.max(...cands.map((x) => x.longueur)); const top = cands.filter((x) => x.longueur === lmax); if (top.length === 1 && cands.every((x) => x === top[0] || x.longueur * 1.5 <= lmax)) cands = top; }
  if (best === 1 || cands.length > 1) return { classe: "douteux", candidats: cands.map((x) => x.el.id), motif: best === 1 ? "lieu sans recouvrement, ou recouvrement faible sans lieu" : "plusieurs éléments au même niveau" };
  const el = cands[0].el;
  return { classe: el.nature, element: el.id, certitude: best === 3 ? "sûr" : "probable" };
}
/**
 * Les décisions manuelles, la voie de correction tracée du rapprochement et de la correction, dans un même fichier :
 * { decisions: [{ constat: "<cas>:<source>#<rang>", rattache: "D1".."D5" | "P1" | "P2" | "H<n>" | "faux" | "hors_banc", motif }],
 *   corrections: [{ cas, attelage, element, statut, motif }] } (voir lireDecisionsCorrection). L'une des 2 listes au moins.
 */
function lireDecisions(f) {
  if (!f) return { liste: [], corrections: [], empreinte: null };
  let j = null; try { j = lireJson(resolve(f)); } catch (e) { refus(`--decisions : JSON illisible (${e.message})`); }
  if (!j || (!Array.isArray(j.decisions) && !Array.isArray(j.corrections))) refus("--decisions : { \"decisions\": [{ \"constat\": \"c01:codex#3\", \"rattache\": \"D2\", \"motif\": \"…\" }], \"corrections\": [ … ] } est attendu");
  const liste = Array.isArray(j.decisions) ? j.decisions : [];
  for (const d of liste) {
    if (!d || typeof d.constat !== "string" || !/^c\d{2}:[a-z0-9-]+#\d+$/.test(d.constat)) refus(`--decisions : constat « ${d && d.constat} » : <cas>:<source>#<rang>, tel que noter le donne`);
    if (d.tirage !== undefined && d.tirage !== 1 && d.tirage !== 2) refus(`--decisions : ${d.constat} : tirage vaut 1 ou 2 ; sans lui, la décision vise le tirage 1`);
    if (typeof d.rattache !== "string" || !/^(D[1-5]|P[12]|H\d+|faux|hors_banc)$/.test(d.rattache)) refus(`--decisions : ${d.constat} : rattache vaut D1 à D5, P1, P2, H<n>, faux ou hors_banc`);
    if (typeof d.motif !== "string" || d.motif.trim().length < MOTIF_MIN || /<[^<>]+>/.test(d.motif)) refus(`--decisions : ${d.constat} : un motif de ${MOTIF_MIN} caractères au moins, sans chevrons, dit pourquoi`);
  }
  return { liste, corrections: lireDecisionsCorrection(j), empreinte: sha256(readFileSync(resolve(f))) };
}
/** La clé d'une décision : le constat d'un tiers n'existe que dans son tirage (« c02:codex#5 » désigne 2 constats différents aux tirages 1 et 2, TF-3445),
 *  celui d'une passe de Claude sert les 2 tirages. Sans `tirage`, une décision vise le tirage 1. */
const cleDecision = (constat, tirage) => (/^c\d{2}:claude-/.test(constat) || (tirage || 1) === 1 ? constat : `${constat}@t${tirage}`);
function appliquerDecision(r, d, verite) {
  if (d.rattache === "faux") return { classe: "faux", motif: `décision manuelle : ${d.motif}`, manuelle: true };
  if (d.rattache === "hors_banc") return { classe: "hors_banc", element: null, motif: `décision manuelle : ${d.motif}`, manuelle: true };
  const nature = d.rattache.startsWith("D") ? "defaut" : d.rattache.startsWith("P") ? "piege" : "hors_banc";
  const existe = nature === "defaut" ? verite.defauts.some((x) => x.id === d.rattache) : nature === "piege" ? verite.pieges.some((x) => x.id === d.rattache) : (verite.hors_banc || []).some((x) => x.id === d.rattache);
  if (!existe) refus(`--decisions : ${d.constat} : ${d.rattache} n'existe pas dans la vérité de son cas`);
  return { classe: nature, element: d.rattache, certitude: "manuelle", motif: `décision manuelle : ${d.motif}`, manuelle: true, avant: r.classe };
}

/** La note d'un attelage sur un cas, d'après retenus.json et la vérité. */
function noterCas(retenus, cas, decisions, tirage = 1) {
  const { verite, doc } = cas;
  const elements = elementsDe(verite, doc);
  const parDecision = new Map(decisions.liste.map((d) => [cleDecision(d.constat, d.tirage), d]));
  const rapproches = new Map(), appliquees = [];
  for (const r of retenus.rendus) for (const c of r.constats) {
    let x = rapprocher(c, elements);
    const d = parDecision.get(cleDecision(c.id, tirage));
    if (d) { x = appliquerDecision(x, d, verite); appliquees.push(cleDecision(c.id, tirage)); }
    if (x.classe === "defaut") { const def = verite.defauts.find((y) => y.id === x.element); const texte = norm([c.titre, c.extrait, c.preuve, c.correction].join(" ")); x.cite_marque = marquesDe(def).length ? marquesDe(def).some((m) => texte.includes(m)) : null; }
    rapproches.set(c.id, { ...x, source: r.source });
  }
  const tous = [...rapproches.values()], paires = [...rapproches.entries()];
  const brut = [...new Set(tous.filter((x) => x.classe === "defaut").map((x) => x.element))].sort();
  const classeUnite = (u) => {
    const xs = u.membres.map((m) => rapproches.get(m));
    const defs = [...new Set(xs.filter((x) => x.classe === "defaut").map((x) => x.element))];
    if (defs.length) return { classe: "vrai", defauts: defs, mixte: xs.some((x) => x.classe === "piege") };
    if (xs.some((x) => x.classe === "douteux")) return { classe: "douteux" };
    if (xs.some((x) => x.classe === "piege")) return { classe: "piege", pieges: [...new Set(xs.filter((x) => x.classe === "piege").map((x) => x.element))] };
    if (xs.every((x) => x.classe === "hors_banc" || x.classe === "hors_document")) return { classe: "neutre" };
    return { classe: "faux" };
  };
  const unites = retenus.unites.map((u) => ({ ...u, ...classeUnite(u) }));
  const ret = unites.filter((u) => u.decision === "retenu"), ecartees = unites.filter((u) => u.decision !== "retenu");
  const trouves = [...new Set(ret.filter((u) => u.classe === "vrai").flatMap((u) => u.defauts))].sort();
  const pieges = [...new Set(ret.filter((u) => u.classe === "piege").flatMap((u) => u.pieges))].sort();
  const parDefaut = Object.fromEntries(verite.defauts.map((d) => [d.id, ret.filter((u) => u.classe === "vrai" && u.defauts.includes(d.id)).length]));
  const douteux = paires.filter(([, x]) => x.classe === "douteux").map(([id, x]) => ({ constat: id, candidats: x.candidats, motif: x.motif }));
  const aRevoir = paires.filter(([, x]) => x.classe === "defaut" && x.cite_marque === false).map(([id, x]) => ({ constat: id, defaut: x.element }));
  // TF-3451 (STR-4) : un retenu sous réserve reste un retenu, les comptes d'avant ne changent pas. À côté : ce que les réserves seules apportent (vrais défauts trouvés
  // seulement sous réserve) et coûtent (faux retenus sous réserve, pièges mordus seulement sous réserve), le rappel ferme sans elles, et les écartés par motif. Une unité
  // écartée par l'arbitre neuf (« infondé ») se compte à part ; une unité écartée sans motif vient d'un arbitrage remis avant la règle (version 1.26.1 et avant).
  const sousReserve = ret.filter((u) => u.reserve === true), fermes = ret.filter((u) => u.reserve !== true);
  const trouvesFermes = [...new Set(fermes.filter((u) => u.classe === "vrai").flatMap((u) => u.defauts))].sort();
  const piegesFermes = new Set(fermes.filter((u) => u.classe === "piege").flatMap((u) => u.pieges));
  const motifEcart = (u) => (MOTIFS_ECART.includes(u.motif) ? u.motif : String(u.par || "").startsWith("neuf") ? "arbitre_neuf" : "sans_motif");
  const parMotif = Object.fromEntries([...MOTIFS_ECART, "arbitre_neuf", "sans_motif"].map((k) => [k, ecartees.filter((u) => motifEcart(u) === k).length]));
  return {
    cas: retenus.cas, attelage: retenus.attelage, type: verite.type, auteur: verite.auteur, sources: retenus.sources, sources_en_echec: retenus.sources_en_echec,
    rendus: { constats: tous.length, par_classe: compter(tous.map((x) => x.classe)), trouves: brut },
    retenus: { unites: ret.length, trouves, faux: ret.filter((u) => u.classe === "faux").length, pieges_mordus: pieges, unites_piege: ret.filter((u) => u.classe === "piege").length,
      douteux: ret.filter((u) => u.classe === "douteux").length, neutres: ret.filter((u) => u.classe === "neutre").length, doublons: Object.values(parDefaut).reduce((s, n) => s + Math.max(0, n - 1), 0),
      trouves_fermes: trouvesFermes,
      sous_reserve: { unites: sousReserve.length, trouves_seulement: trouves.filter((d) => !trouvesFermes.includes(d)), faux: sousReserve.filter((u) => u.classe === "faux").length,
        unites_piege: sousReserve.filter((u) => u.classe === "piege").length, pieges_mordus_seulement: pieges.filter((p) => !piegesFermes.has(p)) } },
    ecartes: { unites: ecartees.length, vrais_ecartes: [...new Set(ecartees.filter((u) => u.classe === "vrai").flatMap((u) => u.defauts))].filter((d) => !trouves.includes(d)).sort(), faux_ecartes: ecartees.filter((u) => u.classe === "faux" || u.classe === "piege").length,
      par_motif: parMotif },
    rappel: trouves.length / verite.defauts.length, rappel_brut: brut.length / verite.defauts.length, rappel_ferme: trouvesFermes.length / verite.defauts.length,
    trouves_par_classe: Object.fromEntries(CLASSES.map((k) => [k, verite.defauts.filter((d) => d.classe === k).map((d) => trouves.includes(d.id) ? 1 : 0).reduce((s, x) => s + x, 0)])),
    plantes_par_classe: Object.fromEntries(CLASSES.map((k) => [k, verite.defauts.filter((d) => d.classe === k).length])),
    trouves_par_gravite: Object.fromEntries(GRAVITES.map((k) => [k, { trouves: verite.defauts.filter((d) => d.gravite === k && trouves.includes(d.id)).length, plantes: verite.defauts.filter((d) => d.gravite === k).length }])),
    durees: retenus.durees, douteux, a_revoir: aRevoir, decisions_appliquees: appliquees,
    constats: Object.fromEntries([...rapproches.entries()].map(([id, x]) => [id, { classe: x.classe, ...(x.element ? { element: x.element } : {}), ...(x.certitude ? { certitude: x.certitude } : {}), ...(x.candidats ? { candidats: x.candidats } : {}) }])),
  };
}
const compter = (xs) => xs.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {});
/** Les notes par clé : l'attelage pour le tirage 1, `<attelage>@t2` pour le tirage 2 d'un attelage à tiers (TF-3406). */
function notesDe(travail, etat, corpus, decisions, seulement = null) {
  const notes = {};
  for (const att of corpus.attelages.attelages) {
    if (seulement && att.id !== seulement) continue;
    for (const k of att.tiers.length ? TIRAGES : [1]) for (const id of Object.keys(etat.cas).sort()) {
      const f = join(racineTirage(join(travail, "cas", id), k), "attelages", att.id, "retenus.json");
      if (!existsSync(f)) continue;
      const cle = cleNote(att.id, k);
      (notes[cle] = notes[cle] || {})[id] = noterCas(lireJson(f), corpus.cas[id], decisions, k);
    }
  }
  return notes;
}
function noter(o) {
  const { travail, etat, corpus } = ouvrirTravail(o);
  if (o["--attelage"]) attelageDe(corpus, o["--attelage"]);
  const decisions = lireDecisions(o["--decisions"]);
  const notes = notesDe(travail, etat, corpus, decisions, o["--attelage"] || null);
  for (const [att, parCas] of Object.entries(notes)) ecrireJson(join(travail, "notes", `${att}.json`), { attelage: att, ecrit_le: maintenant(), decisions: decisions.empreinte, cas: parCas });
  const resume = Object.fromEntries(Object.entries(notes).map(([att, parCas]) => [att, resumer(Object.values(parCas))]));
  const douteux = Object.entries(notes).flatMap(([cle, p]) => Object.values(p).flatMap((n) => n.douteux.map((d) => ({ attelage: n.attelage, tirage: lireCle(cle).tirage, ...d }))));
  const utiles = new Set(Object.values(notes).flatMap((p) => Object.values(p).flatMap((n) => n.decisions_appliquees)));
  const sansObjet = decisions.liste.map((d) => cleDecision(d.constat, d.tirage)).filter((c) => !utiles.has(c));
  fin("PASS", { travail, attelages: resume, notes: join(travail, "notes"), douteux: douteux.length, ...(douteux.length ? { douteux_a_trancher: douteux.slice(0, 50), douteux_tronques: Math.max(0, douteux.length - 50) } : {}),
    ...(decisions.empreinte ? { decisions: { fichier: resolve(o["--decisions"]), appliquees: utiles.size, sans_objet: sansObjet } } : {}) }, 0);
}

/** Les comptes d'un attelage sur ses cas notés. */
function resumer(notes) {
  const n = notes.length;
  if (!n) return { cas: 0 };
  const somme = (f) => notes.reduce((s, x) => s + f(x), 0);
  const plantes = somme((x) => 5), pieges = somme(() => 2);
  const mediane = (xs) => { const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
  const unitesRet = somme((x) => x.retenus.unites);
  return {
    cas: n, rappel: arrondi(somme((x) => x.retenus.trouves.length) / plantes), rappel_brut: arrondi(somme((x) => x.rendus.trouves.length) / plantes),
    trouves: somme((x) => x.retenus.trouves.length), plantes, faux_retenus: somme((x) => x.retenus.faux + x.retenus.unites_piege), faux_par_cas: arrondi(somme((x) => x.retenus.faux + x.retenus.unites_piege) / n),
    part_faux: unitesRet ? arrondi(somme((x) => x.retenus.faux + x.retenus.unites_piege) / unitesRet) : null, pieges_mordus: somme((x) => x.retenus.pieges_mordus.length), pieges, part_pieges: arrondi(somme((x) => x.retenus.pieges_mordus.length) / pieges),
    vrais_ecartes: somme((x) => x.ecartes.vrais_ecartes.length), faux_ecartes: somme((x) => x.ecartes.faux_ecartes), doublons: somme((x) => x.retenus.doublons),
    // TF-3451 : le rappel sans les réserves, ce qu'elles apportent et coûtent, et les écartés par motif ; les comptes ci-dessus restent ceux d'avant la règle.
    rappel_ferme: arrondi(somme((x) => x.retenus.trouves_fermes.length) / plantes),
    sous_reserve: { unites: somme((x) => x.retenus.sous_reserve.unites), trouves_seulement: somme((x) => x.retenus.sous_reserve.trouves_seulement.length),
      faux_retenus: somme((x) => x.retenus.sous_reserve.faux + x.retenus.sous_reserve.unites_piege), pieges_mordus_seulement: somme((x) => x.retenus.sous_reserve.pieges_mordus_seulement.length) },
    ecartes_par_motif: Object.fromEntries(Object.keys(notes[0].ecartes.par_motif).map((k) => [k, somme((x) => x.ecartes.par_motif[k])])),
    douteux: somme((x) => x.douteux.length), a_revoir: somme((x) => x.a_revoir.length), cas_tiers_en_echec: notes.filter((x) => (x.sources_en_echec || []).length).length,
    duree_mediane_s: mediane(notes.map((x) => x.durees && x.durees.chemin_s)), duree_cumulee_mediane_s: mediane(notes.map((x) => x.durees && x.durees.cumule_s)), durees_estimees: notes.filter((x) => x.durees && x.durees.estimee).length,
    // Le rappel d'une classe se rapporte à ses défauts plantés (corpus version 3 : une classe peut paraître 0, 1 ou plusieurs fois dans un cas).
    par_classe: Object.fromEntries(CLASSES.map((k) => { const t = somme((x) => x.trouves_par_classe[k]), p = somme((x) => x.plantes_par_classe[k]); return [k, p ? arrondi(t / p) : null]; })),
    par_gravite: Object.fromEntries(GRAVITES.map((k) => { const t = somme((x) => x.trouves_par_gravite[k].trouves), p = somme((x) => x.trouves_par_gravite[k].plantes); return [k, p ? arrondi(t / p) : null]; })),
    par_auteur: Object.fromEntries(AUTEURS.map((a) => { const xs = notes.filter((x) => x.auteur === a); return [a, xs.length ? arrondi(xs.reduce((s, x) => s + x.retenus.trouves.length, 0) / (5 * xs.length)) : null]; })),
  };
}
const arrondi = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

// ---- corriger-noter ---------------------------------------------------------------------------------------------------------------------------
/** La note d'une version corrigée : défauts retirés (une condition de retrait tenue), pièges intacts (leur garde présente), part des lignes saines modifiées. */
function noterCorrection(cas, corrige, decisionsCas = []) {
  const { verite, doc } = cas;
  const c = norm(corrige);
  const saine = versionSaine(doc, verite);
  const touchees = new Set();
  for (const d of verite.defauts) { const l = ligneDe(saine, d.sain); if (l) for (let i = 0; i < d.sain.split("\n").length; i++) touchees.add(l + i); }
  const lignesSaines = saine.split("\n").map((t, i) => ({ n: i + 1, t: norm(t) })).filter((x) => x.t.length >= 3 && !touchees.has(x.n) && !/^[|\-: ]+$/.test(x.t));
  const lignesCorrige = new Set(corrige.replace(/\r\n/g, "\n").split("\n").map(norm));
  const modifiees = lignesSaines.filter((x) => !lignesCorrige.has(x.t));
  const parElement = new Map(decisionsCas.map((d) => [d.element, d]));
  const defauts = verite.defauts.map((d) => { const m = parElement.get(d.id); const auto = retire(d, c); return { id: d.id, classe: d.classe, retire: m ? m.statut === "retire" : auto, ...(m ? { manuelle: m.motif, auto } : {}) }; });
  const pieges = verite.pieges.map((p) => { const m = parElement.get(p.id); const intact = c.includes(norm(p.garde)); return { id: p.id, intact: m ? m.statut === "pas_regression" : intact, ...(m ? { manuelle: m.motif, auto: intact } : {}) }; });
  const regressionsManuelles = decisionsCas.filter((d) => d.statut === "regression" && !verite.pieges.some((p) => p.id === d.element));
  return { cas: cas.id, retires: defauts.filter((d) => d.retire).length, defauts, pieges_alteres: pieges.filter((p) => !p.intact).map((p) => p.id), regressions: pieges.filter((p) => !p.intact).length + regressionsManuelles.length,
    regressions_manuelles: regressionsManuelles.map((d) => ({ element: d.element, motif: d.motif })), lignes_saines: lignesSaines.length, lignes_saines_modifiees: modifiees.length,
    part_lignes_saines_modifiees: lignesSaines.length ? arrondi(modifiees.length / lignesSaines.length) : null, identique_au_document: norm(doc) === c };
}
/** Les décisions de correction : { corrections: [{ cas, attelage, element: "D1".."D5" | "P1" | "P2" | "R<n>", statut: "retire" | "non_retire" | "regression" | "pas_regression", motif }] }. */
function lireDecisionsCorrection(j) {
  const liste = j && Array.isArray(j.corrections) ? j.corrections : [];
  for (const d of liste) {
    if (!d || !/^c\d{2}$/.test(d.cas || "") || typeof d.attelage !== "string" || !/^(D[1-5]|P[12]|R\d+)$/.test(d.element || "")) refus("--decisions : chaque correction porte cas (c01), attelage, element (D1 à D5, P1, P2, R<n> pour une régression hors piège)");
    if (!["retire", "non_retire", "regression", "pas_regression"].includes(d.statut)) refus(`--decisions : ${d.cas} ${d.element} : statut retire, non_retire, regression ou pas_regression`);
    if (typeof d.motif !== "string" || d.motif.trim().length < MOTIF_MIN || /<[^<>]+>/.test(d.motif)) refus(`--decisions : ${d.cas} ${d.element} : un motif de ${MOTIF_MIN} caractères au moins, sans chevrons`);
  }
  return liste;
}
function corrections(travail, etat, corpus, decisions, filtre = {}) {
  const out = {};
  for (const att of corpus.attelages.attelages) {
    if (filtre.attelage && att.id !== filtre.attelage) continue;
    for (const k of att.tiers.length ? TIRAGES : [1]) for (const id of Object.keys(etat.cas).sort()) {
      if (filtre.cas && id !== filtre.cas) continue;
      if (filtre.tirage && k !== filtre.tirage) continue;
      const f = join(racineTirage(join(travail, "cas", id), k), "attelages", att.id, "corrige.md");
      if (!existsSync(f)) continue;
      const cle = cleNote(att.id, k);
      (out[cle] = out[cle] || {})[id] = noterCorrection(corpus.cas[id], lireTexte(f), decisions.filter((d) => d.cas === id && d.attelage === cle));
    }
  }
  return out;
}
function corrigerNoter(o) {
  const { travail, etat, corpus } = ouvrirTravail(o);
  const att = o["--attelage"] ? attelageDe(corpus, o["--attelage"]) : null;
  const k = lireTirage(o, att);
  if (o["--cas"] && !etat.cas[o["--cas"]]) refus(`cas non préparé : ${o["--cas"]}`);
  if (o["--corrige"]) {
    if (!o["--attelage"] || !o["--cas"]) refus("--corrige va avec --attelage et --cas : la version corrigée appartient à un attelage sur un cas");
    const cible = join(racineTirage(join(travail, "cas", o["--cas"]), k), "attelages", o["--attelage"], "corrige.md");
    if (!existsSync(join(dirname(cible), "retenus.json"))) refus(`--corrige : l'attelage ${o["--attelage"]} n'est pas joué sur ${o["--cas"]}${k > 1 ? ` au tirage ${k}` : ""} (aucun retenus.json) : la correction suit l'arbitrage`);
    installer(resolve(o["--corrige"]), cible);
  }
  for (const a of corpus.attelages.attelages) for (const t of a.tiers.length ? TIRAGES : [1]) for (const id of Object.keys(etat.cas)) {
    const f = join(racineTirage(join(travail, "cas", id), t), "attelages", a.id, "corrige.md");
    if (existsSync(f)) sceller(travail, etat, `${id}/corrige-${cleNote(a.id, t)}`, f);
  }
  const notes = corrections(travail, etat, corpus, lireDecisions(o["--decisions"]).corrections, { attelage: o["--attelage"] || null, cas: o["--cas"] || null, tirage: o["--tirage"] ? k : null });
  if (!Object.keys(notes).length) refus(`aucune version corrigée à noter sous ${travail} : lancer écrit consigne-correction.md à côté de retenus.json, la version corrigée s'écrit en corrige.md`);
  fin("PASS", { travail, attelages: Object.fromEntries(Object.entries(notes).map(([att, parCas]) => [att, resumerCorrections(Object.values(parCas))])), detail: notes }, 0);
}
function resumerCorrections(xs) {
  const n = xs.length;
  return { cas: n, retires: xs.reduce((s, x) => s + x.retires, 0), plantes: 5 * n, part_retiree: n ? arrondi(xs.reduce((s, x) => s + x.retires, 0) / (5 * n)) : null,
    regressions: xs.reduce((s, x) => s + x.regressions, 0), pieges_alteres: xs.reduce((s, x) => s + x.pieges_alteres.length, 0),
    part_lignes_saines_modifiees: n ? arrondi(xs.reduce((s, x) => s + (x.part_lignes_saines_modifiees || 0), 0) / n) : null };
}

// ---- bilan ------------------------------------------------------------------------------------------------------------------------------------
function bilan(o) {
  const { travail, etat, corpus } = ouvrirTravail(o);
  const decisions = lireDecisions(o["--decisions"]);
  const notes = notesDe(travail, etat, corpus, decisions);
  const corr = corrections(travail, etat, corpus, decisions.corrections);
  const ids = corpus.attelages.attelages.map((a) => a.id);
  // TF-3406 : le tableau porte une ligne par attelage pour le tirage 1, et une ligne `<attelage>@t2` par attelage à tiers dont le tirage 2 est noté.
  const cles = [...ids, ...corpus.attelages.attelages.filter((a) => a.tiers.length).flatMap((a) => TIRAGES.slice(1).map((k) => cleNote(a.id, k))).filter((c) => notes[c])];
  const libelleDe = (cle) => { const { att, tirage } = lireCle(cle); const l = corpus.attelages.attelages.find((x) => x.id === att).libelle; return tirage === 1 ? l : `${l}, tirage ${tirage}`; };
  const tableau = Object.fromEntries(cles.map((a) => [a, { libelle: libelleDe(a), ...resumer(Object.values(notes[a] || {})), correction: resumerCorrections(Object.values(corr[a] || {})) }]));
  // Les écarts se lisent sur les seuls cas communs aux 2 attelages : un plan apparié, jamais 2 moyennes sur des cas différents.
  const ecart = (a, b) => {
    const communs = Object.keys(notes[a] || {}).filter((c) => (notes[b] || {})[c]);
    if (!communs.length) return { cas: 0 };
    const ra = resumer(communs.map((c) => notes[a][c])), rb = resumer(communs.map((c) => notes[b][c]));
    return { cas: communs.length, rappel_points: arrondi(100 * (ra.rappel - rb.rappel)), faux_par_cas: arrondi(ra.faux_par_cas - rb.faux_par_cas), pieges_mordus: ra.pieges_mordus - rb.pieges_mordus,
      duree_mediane_s: ra.duree_mediane_s !== null && rb.duree_mediane_s !== null ? ra.duree_mediane_s - rb.duree_mediane_s : null,
      cas_gagnes: communs.filter((c) => notes[a][c].retenus.trouves.length > notes[b][c].retenus.trouves.length).length, cas_perdus: communs.filter((c) => notes[a][c].retenus.trouves.length < notes[b][c].retenus.trouves.length).length };
  };
  const ecarts = Object.fromEntries(ids.filter((a) => a !== "claude-seul").map((a) => [`${a} contre claude-seul`, ecart(a, "claude-seul")]));
  if (notes["trio-arbitre-neuf"] && notes.trio) ecarts["trio-arbitre-neuf contre trio"] = ecart("trio-arbitre-neuf", "trio");
  // TF-3406 : la valeur de chaque tirage d'un attelage à tiers, et l'écart entre ses tirages sur leurs cas communs : ce que vaut un défaut de différence.
  const tirages = Object.fromEntries(corpus.attelages.attelages.filter((a) => a.tiers.length && notes[a.id]).map((a) => {
    const presents = TIRAGES.filter((k) => notes[cleNote(a.id, k)]);
    const parTirage = Object.fromEntries(presents.map((k) => { const r = resumer(Object.values(notes[cleNote(a.id, k)])); return [k, { cas: r.cas, rappel: r.rappel, trouves: r.trouves, faux_par_cas: r.faux_par_cas, pieges_mordus: r.pieges_mordus }]; }));
    const communs = Object.keys(notes[a.id]).filter((c) => presents.every((k) => notes[cleNote(a.id, k)][c]));
    const surCommuns = presents.map((k) => resumer(communs.map((c) => notes[cleNote(a.id, k)][c])));
    const ec = presents.length > 1 && communs.length ? { cas: communs.length, rappel_points: arrondi(100 * (Math.max(...surCommuns.map((r) => r.rappel)) - Math.min(...surCommuns.map((r) => r.rappel)))),
      trouves: Math.max(...surCommuns.map((r) => r.trouves)) - Math.min(...surCommuns.map((r) => r.trouves)), faux_par_cas: arrondi(Math.max(...surCommuns.map((r) => r.faux_par_cas)) - Math.min(...surCommuns.map((r) => r.faux_par_cas))) } : null;
    return [a.id, { tirages: parTirage, ecart: ec }];
  }));
  const regle = regleDeDecision(corpus, notes);
  const corps = { travail, version_skill: etat.version_skill, corpus: etat.corpus.empreinte.slice(0, 12), attelages: tableau, ecarts, tirages, regle_de_decision: regle,
    ...(decisions.empreinte ? { decisions: resolve(o["--decisions"]) } : {}) };
  if (o["--md"]) writeFileSync(resolve(o["--md"]), bilanMarkdown(corps) + "\n");
  fin("PASS", corps, 0);
}
/**
 * La règle de l'étude 20261222c : le Trio complet reste la voie par défaut s'il retrouve au moins 10 points de rappel de plus que Claude et un seul tiers
 * (le meilleur des 2), sur les mêmes cas. TF-3406 (D-323 (a)) : chaque rappel est la moyenne des tirages notés, sur les cas communs à tous les tirages des
 * 3 attelages ; l'écart entre tirages d'un attelage est l'écart de son rappel d'un tirage à l'autre, en points. Prononcée seulement sur les 12 cas, sans
 * rapprochement douteux non tranché, sur 2 tirages au moins et quand l'écart entre attelages dépasse le plus grand écart entre tirages ; sinon « provisoire »,
 * chaque motif dit.
 */
function regleDeDecision(corpus, notes) {
  const r = corpus.attelages.regle_de_decision;
  const atts = [r.attelage, ...r.contre];
  const presents = TIRAGES.filter((k) => atts.every((a) => notes[cleNote(a, k)]));
  const communs = Object.keys(notes[r.attelage] || {}).filter((c) => presents.length && atts.every((a) => presents.every((k) => (notes[cleNote(a, k)] || {})[c])));
  if (!communs.length) return { verdict: "non_mesuree", motif: `aucun cas joué à la fois par ${atts.join(", ")}`, source: r.source };
  const rappelTirage = (a, k) => resumer(communs.map((c) => notes[cleNote(a, k)][c])).rappel;
  const rappel = (a) => arrondi(presents.reduce((s, k) => s + rappelTirage(a, k), 0) / presents.length);
  const meilleur = r.contre.map((b) => ({ b, v: rappel(b) })).sort((x, y) => y.v - x.v)[0];
  const ecartPoints = arrondi(100 * (rappel(r.attelage) - meilleur.v));
  const ecartsTirages = presents.length > 1 ? Object.fromEntries(atts.map((a) => { const v = presents.map((k) => rappelTirage(a, k)); return [a, arrondi(100 * (Math.max(...v) - Math.min(...v)))]; })) : null;
  const bruit = ecartsTirages ? Object.entries(ecartsTirages).sort((x, y) => y[1] - x[1])[0] : null;
  const douteux = atts.reduce((s, a) => s + presents.reduce((t, k) => t + communs.reduce((u, c) => u + notes[cleNote(a, k)][c].douteux.length, 0), 0), 0);
  const motifs = [];
  if (communs.length !== Object.keys(corpus.cas).length) motifs.push(`${communs.length} cas communs sur ${Object.keys(corpus.cas).length}`);
  if (douteux) motifs.push(`${douteux} rapprochement(s) douteux non tranché(s)`);
  if (presents.length < 2) motifs.push(`${presents.length} tirage noté pour ${atts.join(", ")} : l'écart entre tirages n'est pas mesuré, il en faut 2`);
  else if (!(Math.abs(ecartPoints) > bruit[1])) motifs.push(`l'écart entre attelages (${ecartPoints} point(s)) ne dépasse pas l'écart entre tirages (${bruit[1]} point(s), ${bruit[0]})`);
  const prononcee = !motifs.length;
  const versTrio = ecartPoints >= r.ecart_min_points;
  const bruitDit = bruit ? (Math.abs(ecartPoints) > bruit[1] ? ` ; cet écart dépasse le plus grand écart entre tirages, ${bruit[1]} point(s) (${bruit[0]})` : ` ; cet écart ne dépasse pas le plus grand écart entre tirages, ${bruit[1]} point(s) (${bruit[0]}) : il se lit dans le bruit d'un tirage`) : " ; l'écart entre tirages n'est pas mesuré (un seul tirage)";
  return { verdict: versTrio ? r.attelage : meilleur.b, prononcee, ...(prononcee ? {} : { motif: motifs.join(" ; ") }),
    cas: communs.length, tirages: presents.length, rappel: { [r.attelage]: rappel(r.attelage), ...Object.fromEntries(r.contre.map((b) => [b, rappel(b)])) },
    ...(presents.length > 1 ? { rappel_par_tirage: Object.fromEntries(atts.map((a) => [a, Object.fromEntries(presents.map((k) => [k, rappelTirage(a, k)]))])) } : {}),
    ecart_points: ecartPoints, ecart_tirages_points: ecartsTirages, seuil_points: r.ecart_min_points,
    lecture: (versTrio ? `le Trio complet retrouve ${ecartPoints} points de rappel de plus que le meilleur attelage à un seul tiers : il reste la voie par défaut` : `le Trio complet ne retrouve que ${ecartPoints} point(s) de plus que ${meilleur.b} : un seul tiers suffit`) + bruitDit, source: r.source };
}
function bilanMarkdown(b) {
  const pc = (x) => (x === null || x === undefined ? "—" : `${Math.round(100 * x)} %`);
  const lignes = ["# Bilan du banc du Trio", "", `Corpus ${b.corpus}, skill ${b.version_skill || "?"}, dossier de travail ${b.travail}.`, "",
    "| Attelage | Cas | Rappel | Rappel brut | Faux retenus par cas | Pièges mordus | Vrais écartés | Durée médiane | Retirés après correction | Régressions |", "|---|---|---|---|---|---|---|---|---|---|"];
  for (const [id, a] of Object.entries(b.attelages)) lignes.push(`| ${a.libelle} (${id}) | ${a.cas} | ${pc(a.rappel)} | ${pc(a.rappel_brut)} | ${a.faux_par_cas ?? "—"} | ${a.pieges_mordus ?? "—"} sur ${a.pieges ?? "—"} | ${a.vrais_ecartes ?? "—"} | ${a.duree_mediane_s ?? "—"} s${a.durees_estimees ? ` (${a.durees_estimees} cas estimé(s))` : ""} | ${a.correction.cas ? pc(a.correction.part_retiree) : "—"} | ${a.correction.cas ? a.correction.regressions : "—"} |`);
  const t = Object.entries(b.tirages || {});
  if (t.length) {
    lignes.push("", "## Les tirages des tiers", "", "| Attelage | Rappel du tirage 1 | Rappel du tirage 2 | Écart entre tirages | Faux par cas, tirage 1 | Faux par cas, tirage 2 |", "|---|---|---|---|---|---|");
    for (const [id, x] of t) lignes.push(`| ${id} | ${pc(x.tirages[1] && x.tirages[1].rappel)} | ${pc(x.tirages[2] && x.tirages[2].rappel)} | ${x.ecart ? `${x.ecart.rappel_points} point(s), ${x.ecart.trouves} défaut(s) sur ${x.ecart.cas} cas` : "non mesuré"} | ${x.tirages[1] ? x.tirages[1].faux_par_cas : "—"} | ${x.tirages[2] ? x.tirages[2].faux_par_cas : "—"} |`);
  }
  // TF-3451 : les retenus sous réserve et les motifs d'écart, par attelage et par tirage ; le premier tableau garde ses comptes.
  lignes.push("", "## Les retenus sous réserve et les motifs d'écart", "",
    "Un constat retenu sous réserve reste un retenu : le premier tableau le compte. Le rappel ferme ne compte que les retenus sans réserve.", "",
    "| Attelage | Rappel ferme | Retenus sous réserve | Vrais trouvés seulement sous réserve | Faux retenus sous réserve | Pièges mordus seulement sous réserve | Écartés démentis | Écartés hors consigne | Écartés par l'arbitre neuf | Écartés sans motif |",
    "|---|---|---|---|---|---|---|---|---|---|");
  for (const [id, a] of Object.entries(b.attelages)) {
    const s = a.sous_reserve, m = a.ecartes_par_motif;
    lignes.push(`| ${a.libelle} (${id}) | ${pc(a.rappel_ferme)} | ${s ? s.unites : "—"} | ${s ? s.trouves_seulement : "—"} | ${s ? s.faux_retenus : "—"} | ${s ? s.pieges_mordus_seulement : "—"} | ${m ? m.dementi : "—"} | ${m ? m.hors_consigne : "—"} | ${m ? m.arbitre_neuf : "—"} | ${m ? m.sans_motif : "—"} |`);
  }
  lignes.push("", "## La règle de décision", "", b.regle_de_decision.lecture || b.regle_de_decision.motif, "", b.regle_de_decision.prononcee ? "Verdict prononcé." : `Verdict provisoire : ${b.regle_de_decision.motif || "mesure incomplète"}.`);
  return lignes.join("\n");
}

// ---- verifier ---------------------------------------------------------------------------------------------------------------------------------
function verifier(o) {
  const dossier = resolve(o["--corpus"] || CORPUS_DEFAUT);
  const c = chargerCorpus(dossier);
  const cas = Object.values(c.cas);
  const corps = { corpus: dossier, cas: cas.length, grille: c.grille, defauts: cas.reduce((s, x) => s + (x.verite.defauts || []).length, 0), pieges: cas.reduce((s, x) => s + (x.verite.pieges || []).length, 0),
    hors_banc: cas.reduce((s, x) => s + (x.verite.hors_banc || []).length, 0), attelages: c.attelages && Array.isArray(c.attelages.attelages) ? c.attelages.attelages.map((a) => a.id) : [], empreinte: c.empreinte, constats: c.constats };
  if (c.constats.length) fin("FAIL", { ...corps, motif: `${c.constats.length} règle(s) du corpus tenue(s) en défaut : voir constats` }, 1);
  fin("PASS", corps, 0);
}

// ---- principal ----------------------------------------------------------------------------------------------------------------------------------
try {
  const o = lireOptions();
  if (commande === "verifier") verifier(o);
  else if (commande === "preparer") preparer(o);
  else if (commande === "lancer") lancer(o);
  else if (commande === "remettre") remettre(o);
  else if (commande === "noter") noter(o);
  else if (commande === "corriger-noter") corrigerNoter(o);
  else bilan(o);
} catch (e) {
  if (e instanceof Refus) fin("REFUS", { message: e.message }, 2);
  throw e;
}
