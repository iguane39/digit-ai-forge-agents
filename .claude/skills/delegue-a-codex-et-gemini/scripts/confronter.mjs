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
 * constats dont les extraits sont vérifiés et dont les titres se ressemblent (T11 : le lieu seul propose, il ne compte pas), étiquette les sources
 * A, B et C au hasard, rend la matrice « vu par 1, 2 ou 3 », passe la réponse de Claude au contrôle des extraits du lanceur
 * (`agent-tiers.mjs verifier-extraits`, appelé et jamais recopié) et écrit un tableau d'arbitrage à remplir : constat, sources,
 * retenu ou écarté, preuve. La correspondance des étiquettes ne sort jamais sur la sortie standard : elle vit dans le fichier
 * --sortie, champ `revelation`, à lire après l'arbitrage.
 *
 * Usage :
 *   node confronter.mjs --claude <c.json> [--codex <x.json>] [--antigravity <g.json>] --dossier <d> [--correspondance <table>] [--sortie <f>] [--md <f>] [--details <f.md>]
 *        [--etat <trio-etat.json>] [--annexe <dépôt git> --commit <sha> [--exclure <motif>]…]
 *   --exclure (R2, reste du lot 1) : les motifs --exclure du lancement, répétables, que la commande de trio.mjs relaie (avec --annexe seulement) : un extrait cité sur `projet/<chemin>`
 *     d'un fichier qu'un motif exclut, que les tiers n'ont donc pas reçu, est « hors de la vue des tiers », jamais « vérifié » : il ne fait aucun accord et sort des vérifiés du contrôle de Claude.
 *   TF-3286 : les exclusions par dépôt du lanceur (references/reglages-annexe.json) se lisent dans `annexe.exclusions_depot` des sorties --codex et --antigravity
 *     (sorties/<agent>.json) : aucune option à relayer, la liste n'est pas recopiée dans la commande ; même règle que --exclure ; la sortie porte `exclusions_depot_lues`.
 *   --annexe et --commit (T3, revue 20261217a) : le dépôt de l'annexe projet/ et son commit figé, ensemble : un extrait de Claude cité sur `projet/<chemin>` se
 *     vérifie comme chez les tiers, dans l'annexe lue au commit par git show (jamais l'arbre de travail) ; sans eux, un tel extrait est non vérifiable.
 *   --etat : le trio-etat.json de la demande (T2, revue 20261217a) : la réponse de Claude doit porter l'empreinte SHA-256 que trio.mjs a gardée avant le
 *     lancement des agents (`reponse_claude`) ; sinon REFUS (code 2) et rien n'est écrit. La sortie porte alors `sceau_claude` {verifie, scelle_le, empreinte}.
 *   --dossier : le dossier où se lisent les fichiers que cite la réponse de Claude (l'entrée du Trio).
 *   --correspondance : la table « nom d'emprunt => chemin lisible » du lanceur, relayée à verifier-extraits (V14).
 *   --details : le détail anonyme de chaque groupe, sous chaque étiquette : titre, lieu, extrait, preuve, proposition (V9).
 *   --sortie absent : le JSON complet s'écrit dans le dossier temporaire du poste, et la sortie standard en donne le chemin.
 *   node confronter.mjs --variantes --claude <dossier> --codex <dossier> --antigravity <dossier> --sortie <dossier> --etat <trio-etat.json> [--revelation <f.json>]   (V10)
 *     Trio25 (C17) : --etat porte la rubrique scellée au lancement de la conception ; absente, modifiée ou invalide, elle est refusée (code 2) avant toute copie, et la sortie
 *     donne `rubrique` {verifiee, scelle_le, empreinte, echelle, criteres} : les notes se donnent sur ces critères. Une demande d'image n'en porte pas.
 *     tire les lettres A, B, C, copie chaque dossier de livrables de conception sous <sortie>/A, B, C sans fichier ni texte qui nomme un modèle,
 *     y joint les captures à 375 et 1280 px (render_page.py du skill frère, quand il est présent), écrit la révélation dans un fichier à part.
 *   node confronter.mjs --clore <arbitrage.json> --confrontation <f.json> [--demande <id>] [--objet <objet>]   (T6) une ligne par demande au journal d'arbitrage, après l'arbitrage ;
 *     R5 : --demande <identifiant de trio-etat.json>, donné par le champ `cloture` de trio.mjs, inscrit la demande dans la ligne ; un arbitrage qui en porte une autre est refusé (code 2) ;
 *     lot 1 du challenge ISTO (1.20.0) : --objet (porteur, challenge, banc, recette), que `trio.mjs clore` lit dans trio-etat.json, l'inscrit de même ;
 *     trio25 (C8, STR-3) : [--lance-le <ISO>] [--retour-le <ISO>], le lancement et le retour des tiers de trio-etat.json : la ligne porte delai_cloture_s et duree_arbitrage_s ;
 *   node confronter.mjs --bilan   (T6) ce journal agrégé par geste puis par membre ; lot 2a : une ligne de livraison (`type: "livraison"`, écrite par trio.mjs livrer) se compte
 *     à part (`livraisons`), jamais parmi les lignes ignorées ; trio25 : une ligne d'abandon (`type: "abandon"`, trio.mjs abandonner) de même (`abandons`).
 *     Format du fichier d'arbitrage : voir plus bas, `ligneArbitrage`.
 *   TF-3314 (levier L3 de l'étude 20261222c du pilot, C12 à C16, STR-4) : --consigne-arbitre <f.md> écrit, après la confrontation, la consigne de l'arbitre neuf
 *     (consigneArbitreMarkdown) ; --clore lit son avis, --avis <f> --dossier <entrée> [--correspondance <table>] [--annexe <dépôt> --commit <sha>], ou la dérogation
 *     --sans-arbitre <motif> (jugerAvis, principalArbitrage, arbitrer).
 *   TRIO_LANCEUR_JS (recettes seulement) : un faux lanceur à la place d'agent-tiers.mjs ; AGENT_TIERS_RENDER_PAGE : un faux rendu.
 * T4 (revue 20261217a) : rien de ce que Claude lit avant l'arbitrage ne nomme un modèle : le titre et le lieu de chaque constat passent par `masquer` dans le tableau et
 *   la sortie standard comme dans le détail anonyme (Codex, GPT, Gemini, Antigravity, Claude et les identifiants de references/modeles-tiers.json, en entier) ; `masquerTiers`
 *   (sans Claude) sert à trio.mjs pour les textes que le lanceur adresse à Claude.
 * Sortie standard : {verdict, sources, sources_ecartees, constats, matrice (vu par 1, 2, 3 : aucun compte par étiquette, V9), controle_extraits_claude,
 *   tableau, details, revelation: {fichier, consigne}} ; les comptes par étiquette ne sont que dans le fichier --sortie (champ `comptes_par_etiquette`).
 * Exit : 0 PASS · 4 PARTIEL (un extrait de Claude introuvable ou non vérifiable dès le premier, une source écartée pour son verdict FAIL ou REFUS,
 *   ou contrôle non joué : motif dit) · 2 usage refusé · 1 FAIL (lot 2a, --clore : journal d'arbitrage inaccessible, rien d'écrit, la commande se rejoue).
 * T11 (revue 20261217a) : un accord ne se compte qu'entre extraits VÉRIFIÉS et défauts concordants (titres proches). Un constat à l'extrait introuvable, non vérifiable, absent ou non
 *   contrôlé, ou un rapprochement par le lieu seul (même fichier, lignes à 3 près, titres sans rapport), ne fait pas « vu par 2 » : chaque constat reste dans son groupe, marqué
 *   `a_confirmer` avec le numéro du voisin, et le tableau le dit. La matrice et le croisement de trio.mjs comptent la même règle.
 * Non jugé : le sens d'un constat. Le regroupement est une proposition : deux paraphrases sans lieu commun peuvent rester séparées, et deux défauts distincts aux titres
 * proches, extraits vérifiés, se regroupent ; l'arbitrage corrige le tableau, il ne le recopie pas.
 * --variantes ne juge ni ce que montre une image (un logo, une capture qui écrit un nom de modèle), ni les octets d'un fichier non texte codé
 * autrement qu'en ASCII ou en latin1 : seuls les noms de fichier, le texte des fichiers texte et les octets ASCII des autres fichiers sont lus.
 * L'aveugle de V9 tient entre les sources : Claude reconnaît ses propres titres, et un compte par étiquette se refait en comptant les lignes du tableau.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, mkdirSync, readdirSync, statSync, copyFileSync } from "node:fs";
import { join, resolve, dirname, extname, sep } from "node:path";
import { tmpdir, homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHash, randomInt } from "node:crypto";
import { compilerMotifs, DOSSIER_ANNEXE } from "./annexe.mjs";

const ICI = fileURLToPath(import.meta.url);
const SUFFIXE_DONNEE = ".donnee.txt";   // le suffixe qu'annexe.mjs pose aux fichiers d'instructions d'agent (AGENTS.md, CLAUDE.md…)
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
// V9 : ce que le détail anonyme rend d'un constat en plus de son titre, de son lieu et de son extrait.
const CLES_PREUVE = ["preuve", "evidence", "justification", "raison"];
const CLES_CORRECTION = ["correction", "remede", "remède", "fix", "suggestion", "recommandation", "proposition"];
export const ECART_LIGNES = 3;
export const SEUIL_TITRE = 0.5;
export const SOURCES = ["claude", "codex", "antigravity"];
const ORDRE_GRAVITE = { grave: 0, majeur: 1, "non classé": 2, mineur: 3 };
// V14 : les listes d'un JSON de relecture qui ne sont pas des constats (preuve de lecture, ce que le relecteur écarte, ses sources) : un objet
// `{nom}` de `fichiers_lus` n'est pas un constat, même quand sa clé `nom` ou `texte` ressemble à un titre.
// T23 (revue 20261217a) : premisses_non_verifiables et fichiers_consultes sont des listes de service du même ordre (ce que le relecteur n'a pas pu établir, ce qu'il a ouvert).
const LISTES_HORS_CONSTATS = new Set(["fichiers_lus", "preuves_lecture", "non_verifie", "ce_qui_tient", "constats_ecartes", "sources", "premisses_non_verifiables", "fichiers_consultes"]);

const premiereChaine = (n, cles) => { for (const k of cles) if (typeof n[k] === "string" && n[k].trim()) return n[k].trim(); return ""; };

// A1-20261223 : chaque mot de gravité se borne des 2 côtés (une lettre ou un chiffre accolé le disqualifie) et se cherche du plus haut au plus bas.
const BORNE_G = "(?<![\\p{L}\\p{N}])", BORNE_D = "(?![\\p{L}\\p{N}])";
const MOTS_GRAVITE = [
  ["grave", "graves?|gravement|critiques?|critical|bloquants?|blocker|s[ée]v[èe]res?"],
  ["majeur", "majeure?s?|major|high|[ée]lev\\p{L}*|important\\p{L}*"],
  ["mineur", "mineure?s?|minor|faibles?|low|cosm\\p{L}*"],
].map(([gravite, mots]) => [gravite, new RegExp(`${BORNE_G}(?:${mots})${BORNE_D}`, "u")]);

/**
 * La gravité d'un constat ramenée à grave, majeur, mineur ou « non classé ». V31 : « medium », « moyen », « moyenne » et « modéré » ne sont
 * plus rangés en majeur : un relecteur qui dit « moyen » n'a pas dit « majeur », et l'arbitrage lit le constat à la source.
 * A1-20261223 : « low » n'est plus lu dans « allows » ni dans « follows », qui rangeaient « critical (allows data loss) » en mineur, et la
 * gravité la plus haute citée l'emporte. Limite : « faible, voire critique » sort grave, et une gravité niée (« not critical ») aussi.
 */
export function normaliserGravite(g) {
  const s = String(g || "").toLowerCase();
  for (const [gravite, motif] of MOTS_GRAVITE) if (motif.test(s)) return gravite;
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
    const cleTitre = dansListe ? CLES_TITRE.find((k) => typeof v[k] === "string" && v[k].trim()) : undefined;
    const titre = cleTitre ? v[cleTitre].trim() : "";
    if (titre) {
      const loc = localiser(v);
      // V9 : la preuve et la proposition de correction vont au détail anonyme ; la clé qui a servi de titre ne sert pas de proposition.
      out.push({ chemin: chemin || "(racine)", titre: titre.replace(/\s+/g, " ").slice(0, 200), gravite: normaliserGravite(premiereChaine(v, CLES_GRAVITE)),
        fichier: loc ? loc.fichier : null, ligne: loc ? loc.ligne : null, extrait: extraitDe(v) || null,
        preuve: premiereChaine(v, CLES_PREUVE) || null, correction: premiereChaine(v, CLES_CORRECTION.filter((k) => k !== cleTitre)) || null });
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

/**
 * T11 (revue 20261217a) : ce qui rapproche 2 constats, et si cela vaut accord. « lieu seul » : même lieu (fichier, lignes à ECART_LIGNES près) mais titres sans mot
 * commun suffisant ; « lieu et titre » ou « titre » : défauts concordants. Un accord ne se compte qu'entre défauts concordants ET extraits tous deux vérifiés ;
 * le reste est un rapprochement proposé, « à confirmer » à l'arbitrage, jamais un accord compté. Rend { accord, motif } ou null (rien ne les rapproche).
 */
export function rapprochement(c, m) {
  if (!proximite(c, m)) return null;
  const concordants = dice(mots(c.titre), mots(m.titre)) >= SEUIL_TITRE;
  if (!concordants) return { accord: false, motif: "même lieu, titres sans rapport" };
  if (c.etat_extrait !== "vérifié" || m.etat_extrait !== "vérifié") return { accord: false, motif: "titres concordants, extrait non vérifié" };
  return { accord: true, motif: null };
}

/**
 * Regroupe les constats de chaque source ; un groupe porte au plus un constat par source. parSource : [{ source, constats }], chaque constat avec son `etat_extrait`
 * (etatExtrait ; absent, il vaut « non vérifié »). T11 : un constat ne rejoint un groupe que par un accord (`rapprochement`) ; un rapprochement qui n'en est pas un
 * laisse le constat dans son propre groupe et pose, des 2 côtés, `a_confirmer` : [{ n, motif }], les numéros du tableau (rang dans le tri + 1).
 */
export function regrouper(parSource) {
  const groupes = [], propositions = [];
  for (const { source, constats } of parSource) for (const c of constats) {
    let meilleur = null, score = 0, voisin = null, scoreVoisin = 0, motifVoisin = null;
    for (const g of groupes) {
      if (g.membres.some((m) => m.source === source)) continue;
      for (const m of g.membres) {
        const s = proximite(c, m);
        if (!s) continue;
        const r = rapprochement(c, m);
        if (r.accord) { if (s > score) { score = s; meilleur = g; } }
        else if (s > scoreVoisin) { scoreVoisin = s; voisin = g; motifVoisin = r.motif; }
      }
    }
    const membre = { source, ...c };
    if (meilleur) meilleur.membres.push(membre);
    else { const g = { membres: [membre] }; groupes.push(g); if (voisin) propositions.push({ a: g, b: voisin, motif: motifVoisin }); }
  }
  for (const g of groupes) {
    g.sources = [...new Set(g.membres.map((m) => m.source))];
    g.gravite = g.membres.map((m) => m.gravite).sort((x, y) => ORDRE_GRAVITE[x] - ORDRE_GRAVITE[y])[0];
    const lieu = g.membres.find((m) => m.fichier);
    g.lieu = lieu ? `${lieu.fichier}${lieu.ligne !== null ? `:${lieu.ligne}` : ""}` : null;
    g.titre = g.membres.find((m) => m.gravite === g.gravite).titre;
  }
  groupes.sort((x, y) => ORDRE_GRAVITE[x.gravite] - ORDRE_GRAVITE[y.gravite] || y.sources.length - x.sources.length);
  // T11 : les rapprochements proposés se disent par numéro de groupe, après le tri (le numéro du tableau est le rang + 1), des 2 côtés, un seul renvoi par groupe voisin.
  for (const g of groupes) g.a_confirmer = [];
  for (const { a, b, motif } of propositions) {
    if (!a.a_confirmer.some((x) => x.groupe === b)) a.a_confirmer.push({ groupe: b, motif });
    if (!b.a_confirmer.some((x) => x.groupe === a)) b.a_confirmer.push({ groupe: a, motif });
  }
  for (const g of groupes) g.a_confirmer = g.a_confirmer.map((x) => ({ n: groupes.indexOf(x.groupe) + 1, motif: x.motif })).sort((x, y) => x.n - y.n);
  return groupes;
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
    return { json: o.json, controle: o.controle_extraits || null, verdict: o.verdict || null, sortie_lanceur: true, annexe: o.annexe && typeof o.annexe === "object" ? o.annexe : null };
  return { json: o, controle: null, verdict: null, sortie_lanceur: false, annexe: null };
}

/**
 * TF-3286 : les exclusions par dépôt (references/reglages-annexe.json) que le lanceur a APPLIQUÉES, lues dans `annexe.exclusions_depot` des sorties des tiers
 * (sorties/<agent>.json, que la commande de confrontation du Trio passe déjà), jamais recopiées. Un fichier n'est « hors de la vue des tiers » que si aucun
 * tiers retenu ne l'a reçu : seuls les motifs que TOUS les tiers retenus porteurs d'une annexe ont appliqués comptent (en pratique, la même liste).
 * Une entrée sans annexe (JSON nu, lancement sans --annexe) ne contraint pas. Rend { depot, motifs } ou null quand aucun tiers ne porte d'exclusion.
 */
export function exclusionsDepotAppliquees(entreesTiers) {
  const avecAnnexe = entreesTiers.filter((e) => e && e.annexe);
  if (!avecAnnexe.length) return null;
  const listes = avecAnnexe.map((e) => (e.annexe.exclusions_depot && Array.isArray(e.annexe.exclusions_depot.motifs) ? e.annexe.exclusions_depot.motifs.filter((m) => typeof m === "string") : []));
  const communs = listes[0].filter((m) => listes.every((l) => l.includes(m)));
  if (!communs.length) return null;
  const depot = avecAnnexe.map((e) => e.annexe.exclusions_depot && e.annexe.exclusions_depot.depot).find((d) => typeof d === "string") || null;
  return { depot, motifs: [...new Set(communs)] };
}

/**
 * L'état de l'extrait d'un constat d'après le contrôle de sa source (le chemin JSON relie l'un à l'autre).
 * R2 : `horsVue(fichier)` (creerHorsVue) dit qu'un fichier cité sur l'annexe projet/ est exclu par un motif --exclure du lancement ; un extrait que le contrôle a
 * trouvé exact, mais sur un tel fichier, que les tiers n'ont pas reçu, n'est pas « vérifié » : il est « hors de la vue des tiers ».
 */
export function etatExtrait(constat, controle, horsVue = null) {
  if (!constat.extrait) return "sans extrait";
  if (!controle) return "non contrôlé";
  const vise = (x) => x.chemin === constat.chemin || String(x.chemin).startsWith(constat.chemin + ".") || String(x.chemin).startsWith(constat.chemin + "[");
  if ((controle.introuvables || []).some(vise)) return "introuvable";
  if ((controle.non_verifiables || []).some(vise)) return "non vérifiable";
  if (horsVue && constat.fichier && horsVue(constat.fichier)) return "hors de la vue des tiers";
  return "vérifié";
}

/**
 * R2 (reste du lot 1, T3) : le jugement « ce fichier de l'annexe est hors de la vue des tiers », d'après les motifs --exclure du lancement (compilés par `compilerMotifs` de
 * annexe.mjs, jamais recopiés). Un chemin cité se lit comme le lanceur le lit : antislash en barre oblique, préfixe du dossier retiré ; il ne vise l'annexe que sous `projet/`
 * et si l'entrée n'a pas ce chemin ; un fichier d'instructions renommé `<nom>.donnee.txt` se juge aussi sous son nom d'origine. TF-3286 : les exclusions que le lanceur applique
 * de lui-même (references/reglages-annexe.json, par dépôt) se jugent de même : `exclusionsDepotAppliquees` les lit dans les sorties des tiers. Non jugé : celles de l'annexe
 * elle-même (output/, dist/, .env…), qui rendent déjà un extrait non vérifiable.
 */
export function creerHorsVue(motifsCompiles, dossier) {
  const prefixe = resolve(dossier).replace(/\\/g, "/").replace(/\/+$/, "") + "/";
  return (cite) => {
    let c = String(cite).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "");
    if (c.toLowerCase().startsWith(prefixe.toLowerCase())) c = c.slice(prefixe.length);
    if (!c.startsWith(`${DOSSIER_ANNEXE}/`) || existsSync(join(dossier, c))) return false;
    const rel = c.slice(DOSSIER_ANNEXE.length + 1), origine = rel.endsWith(SUFFIXE_DONNEE) ? rel.slice(0, -SUFFIXE_DONNEE.length) : rel;
    return motifsCompiles.some((x) => x.re.test(rel) || x.re.test(origine));
  };
}

/**
 * La réponse de Claude passe par le geste `verifier-extraits` du lanceur (interface 5) : mêmes règles que `relire --json`. V14 : une entrée tierce
 * en JSON nu (sans le contrôle d'une sortie du lanceur) y passe aussi, et `--correspondance <table>` lui est relayée.
 */
export function verifierExtraitsClaude(fichierJson, dossier, correspondance = null, annexe = null) {
  const l = lanceur();
  if (!existsSync(l)) return { joue: false, motif: `lanceur absent : ${l}` };
  // T3 (revue 20261217a) : l'annexe projet/ au commit figé ({ depot, commit }), pour qu'un extrait cité sur `projet/<chemin>` se vérifie comme chez les tiers.
  const r = spawnSync(process.execPath, [l, "verifier-extraits", "--json", fichierJson, "--dossier", dossier, ...(correspondance ? ["--correspondance", correspondance] : []),
    ...(annexe ? ["--annexe-depot", annexe.depot, "--annexe-commit", annexe.commit] : [])], { encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé plus bas */ }
  if (!j || !j.controle_extraits || !["PASS", "PARTIEL"].includes(j.verdict))
    return { joue: false, motif: `le lanceur n'a pas rendu de contrôle des extraits (code ${r.status}${j && j.message ? ` : ${j.message}` : ""})` };
  return { joue: true, verdict: j.verdict, controle_extraits: j.controle_extraits };
}

const cellule = (s) => String(s ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();

// V9 : les mots qui nomment une source ou son éditeur se masquent dans le détail anonyme : un titre, un chemin ou une preuve qui dit « Codex »
// trahit sa source aussi sûrement qu'une clé `relecteur`.
const MOTS_TIERS = "Gemini \\(par Antigravity\\)|codex|gemini|antigravity|openai|\\bgpt[\\w.-]*|\\bagy\\b";
const MOTS_MODELE = new RegExp(`claude|anthropic|${MOTS_TIERS}`, "gi");
// T4 (revue 20261217a) : les identifiants de modèle de references/modeles-tiers.json se masquent EN ENTIER, avant les mots ci-dessus : « gemini-4-neon-high »
// donnerait sinon « [masqué]-4-neon-high ». Un référentiel absent ou illisible laisse les seuls mots (le masquage ne dépend pas d'un fichier de plus).
const REFERENTIEL_MODELES = join(dirname(dirname(ICI)), "references", "modeles-tiers.json");
export function identifiantsModeles() {
  try {
    const brut = readFileSync(REFERENTIEL_MODELES, "utf8"), j = JSON.parse(brut.charCodeAt(0) === 0xfeff ? brut.slice(1) : brut);
    return Object.values(j.modeles || {}).map((m) => m && m.modele).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
  } catch { return []; }
}
const motifsMasquage = {};
/** Le motif de masquage : avec Claude (tableau et détail anonymes, où un titre « Claude a vu » trahit sa source) ou les seuls tiers (les textes que le lanceur adresse à Claude). */
const motifModeles = (avecClaude = true) => {
  const cle = avecClaude ? "tous" : "tiers";
  if (!motifsMasquage[cle]) motifsMasquage[cle] = new RegExp([...identifiantsModeles().sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), avecClaude ? MOTS_MODELE.source : MOTS_TIERS].join("|"), "gi");
  return motifsMasquage[cle];
};
// R1 (reste du lot 1, T4) : un nom pris entre 2 caractères de chemin ou d'identifiant (lettre, chiffre, tiret, tiret bas, barre oblique, antislash, point) fait partie d'un chemin
// ou d'un identifiant composé (« delegue-a-codex-et-gemini/scripts/trio.mjs:200 ») : il ne se masque pas ; un nom isolé, ou collé d'un seul côté, se masque toujours.
// `strict` (le mode --variantes, où un fichier « notes-codex.md » trahit son auteur) masque tout nom, composé ou non.
// Non jugé : un nom composé qui trahit sa source (« dir-codex/doc.md ») passe, comme tout chemin ou identifiant de ce genre.
const CARACTERE_DE_CHEMIN = /[\p{L}\p{N}_\-./\\]/u;
function masquerPar(texte, motif, par, strict) {
  const t = String(texte ?? "");
  if (strict) return t.replace(motif, par);
  return t.replace(motif, (nom, debut) => {
    const avant = t[debut - 1], apres = t[debut + nom.length];
    return avant !== undefined && apres !== undefined && CARACTERE_DE_CHEMIN.test(avant) && CARACTERE_DE_CHEMIN.test(apres) ? nom : par;
  });
}
export const masquer = (s, par = "[masqué]", { strict = false } = {}) => masquerPar(s, motifModeles(true), par, strict);
/** T4 : masque Codex, Gemini, Antigravity, GPT et les identifiants du référentiel, jamais Claude : le lanceur parle à Claude, qui n'est pas un tiers. */
export const masquerTiers = (s, par = "[masqué]", { strict = false } = {}) => masquerPar(s, motifModeles(false), par, strict);

/**
 * V9 : le détail anonyme. Pour chaque groupe du tableau (même numéro), sous chaque étiquette : titre, lieu, extrait, preuve et proposition de la
 * source, sans clé ni nom de source (l'arbitre ouvre ce fichier, jamais les sorties nommées). Aucun compte par étiquette n'y est écrit.
 */
export function detailMarkdown({ groupes, etiquette }) {
  const v = (s) => (s === null || s === undefined || String(s).trim() === "" ? "—" : masquer(String(s).replace(/\s+/g, " ").trim()));
  const lieu = (m) => (m.fichier ? `${m.fichier}${m.ligne !== null ? `:${m.ligne}` : ""}` : null);
  const out = ["# Détail anonyme des constats", "",
    "Un groupe par constat du tableau d'arbitrage, sous le même numéro ; sous chaque étiquette, ce que la source a écrit. Les mots qui nomment une source sont masqués. La correspondance des étiquettes se lit après l'arbitrage.", ""];
  groupes.forEach((g, i) => {
    out.push(`## Constat ${i + 1} (${g.gravite}) : ${v(g.titre)}`, "");
    if (g.a_confirmer && g.a_confirmer.length) out.push(`Rapprochement à confirmer, sans accord compté : ${g.a_confirmer.map((x) => `constat n° ${x.n} (${x.motif})`).join(" ; ")}.`, "");
    for (const m of [...g.membres].sort((a, b) => etiquette[a.source].localeCompare(etiquette[b.source])))
      out.push(`### ${etiquette[m.source]}`, "", `- Titre : ${v(m.titre)}`, `- Lieu : ${v(lieu(m))}`, `- Extrait : ${v(m.extrait)}`, `- Preuve : ${v(m.preuve)}`, `- Proposition : ${v(m.correction)}`, "");
  });
  return out.join("\n");
}

/** Le tableau d'arbitrage, en Markdown : seules les étiquettes y paraissent. */
export function tableauMarkdown({ groupes, etiquette, mat, ctlClaude, revelation, sourcesEcartees = [], details = null, annexe = null }) {
  const lignes = [];
  const lettres = (g) => g.sources.map((s) => etiquette[s]).sort().join(", ");
  const extraits = (g) => g.membres.map((m) => `${etiquette[m.source]} ${m.etat_extrait}`).sort().join(" ; ");
  // T4 : le titre et le lieu sont des textes de la source ; les noms de modèle et d'agent s'y masquent comme dans le détail anonyme.
  // T11 : un rapprochement proposé qui n'est pas un accord se dit dans la cellule « Vu par » : le groupe est vu par ses seules sources d'accord, le voisin est à confirmer.
  const vuPar = (g) => `${g.sources.length}${g.a_confirmer && g.a_confirmer.length ? ` (rapprochement à confirmer avec le n° ${g.a_confirmer.map((x) => x.n).join(", ")})` : ""}`;
  const ligne = (g, i) => `| ${i + 1} | ${g.gravite} | ${cellule(masquer(g.titre))} | ${cellule(masquer(g.lieu || "—"))} | ${lettres(g)} | ${vuPar(g)} | ${cellule(extraits(g))} |  |  |`;
  const entete = "| N° | Gravité | Constat | Lieu | Sources | Vu par | Extraits | Retenu ou écarté | Preuve |\n|---|---|---|---|---|---|---|---|---|";
  const principaux = groupes.filter((g) => g.gravite !== "mineur"), mineurs = groupes.filter((g) => g.gravite === "mineur");
  lignes.push("# Arbitrage à l'aveugle du Trio", "",
    `Sources : ${Object.values(etiquette).sort().join(", ")}, tirées au hasard. La correspondance se lit après l'arbitrage, champ \`revelation\` de ${revelation}.`, "",
    `Matrice : vu par 3 : ${mat.vu_par_3} ; vu par 2 : ${mat.vu_par_2} ; vu par 1 : ${mat.vu_par_1}.`, "",
    ...(details ? [`Détail anonyme de chaque constat, par étiquette (titre, lieu, extrait, preuve, proposition) : ${details}.`, ""] : []),
    ...(annexe ? [`Les extraits cités sur projet/ se vérifient dans l'annexe au commit ${annexe.commit.slice(0, 12)}, lue par git show.${annexe.exclure && annexe.exclure.length ? ` ${annexe.exclure.length} motif(s) --exclure relayé(s) du lancement : un extrait sur un fichier qu'ils excluent est « hors de la vue des tiers » (les tiers ne l'ont pas reçu) et ne compte pas comme vérifié.` : ""}${annexe.exclusions_depot ? ` ${annexe.exclusions_depot.motifs.length} motif(s) d'exclusion du dépôt, lus dans les sorties des tiers (annexe.exclusions_depot) : même règle.` : ""}`, ""] : []),
    ...(sourcesEcartees.length ? [`Source(s) écartée(s), hors des groupes et de la matrice : ${sourcesEcartees.map((x) => `${x.etiquette} (verdict ${x.verdict} du lanceur)`).join(", ")}.`, ""] : []),
    `Contrôle des extraits de la réponse de Claude : ${ctlClaude.joue ? `${ctlClaude.verdict} (${ctlClaude.controle_extraits.verifies ?? 0} vérifié(s), ${(ctlClaude.controle_extraits.introuvables || []).length} introuvable(s), ${(ctlClaude.controle_extraits.non_verifiables || []).length} non vérifiable(s)${ctlClaude.controle_extraits.hors_vue_des_tiers ? `, ${ctlClaude.controle_extraits.hors_vue_des_tiers} hors de la vue des tiers` : ""})` : `non joué : ${ctlClaude.motif}`}.`, "",
    // TF-3451 : « se recompte à la source avant d'être retenu » faisait du recompte une condition pour retenir, et l'écart la voie par défaut. Tout constat se recompte, et
    // seule une source qui le dément l'écarte (REGLE_DEMENTI, les mots de la consigne du parcours et de celle du banc).
    `Règles : un constat vu par une seule source se recompte à la source, comme tout constat. ${REGLE_DEMENTI} Aucun constat posé sur un extrait introuvable n'est retenu. Un défaut grave écarté remonte au porteur, avec sa preuve. La colonne Preuve cite le fichier et la ligne relus, ou la mesure rejouée.`, "",
    ...(groupes.some((g) => g.a_confirmer && g.a_confirmer.length) ? ["Un accord ne se compte qu'entre extraits vérifiés et défauts concordants. Un rapprochement « à confirmer » (même lieu sans titre commun, ou extrait non vérifié) est une proposition : il ne fait pas « vu par 2 » ; l'arbitrage relit les 2 constats à la source, puis les rapproche ou les laisse séparés.", ""] : []),
    "## Défauts graves, majeurs et non classés", "", entete, ...principaux.map(ligne), "");
  if (mineurs.length) lignes.push("## Défauts mineurs", "", entete, ...mineurs.map((g, i) => ligne(g, principaux.length + i)), "");
  return lignes.join("\n");
}

// L'étiquette de chaque source, tirée au hasard (Fisher-Yates) : A, B, C dans l'ordre du tirage.
function tirerEtiquettes(sources) {
  const tirage = [...sources];
  for (let i = tirage.length - 1; i > 0; i--) { const j = randomInt(i + 1); [tirage[i], tirage[j]] = [tirage[j], tirage[i]]; }
  return Object.fromEntries(tirage.map((s, i) => [s, "ABC"[i]]));
}

// V10 : les fichiers dont le contenu se lit comme du texte (nom de modèle masqué dans le contenu) ; les autres se copient tels quels.
const EXT_TEXTE = new Set([".html", ".htm", ".css", ".js", ".mjs", ".cjs", ".json", ".svg", ".md", ".txt", ".xml", ".csv", ".ts", ".jsx", ".tsx", ".yml", ".yaml", ".webmanifest"]);
const IGNORES_COPIE = (nom) => nom === ".git" || nom === "node_modules" || nom === ".oracles" || /^\.env(\..*)?$/i.test(nom);
const MODELE_DANS_OCTETS = new RegExp(motifModeles(true).source, "i");

/**
 * V10 : copie un dossier de livrables de conception vers `dest`, sans fichier ni texte qui nomme un modèle : un nom de fichier ou de dossier, et
 * le contenu des fichiers texte, passent par `masquer(…, "anon", { strict: true })` (R1 : le mode strict masque aussi un nom collé de part et d'autre à des caractères de chemin), le même mot partout, de sorte que les liens d'une page (feuille de style,
 * image) se résolvent encore. Ni `.git`, ni `node_modules`, ni `.env` ni `.env.*` (à toute profondeur). Rend { fichiers, binaires } : `binaires`
 * liste les fichiers non texte dont les octets portent encore un nom de modèle (métadonnées d'image, police) : ils se copient intacts et se signalent.
 */
export function copierAnonyme(source, dest) {
  const binaires = []; let fichiers = 0;
  const marche = (src, dst, rel) => {
    mkdirSync(dst, { recursive: true });
    const pris = new Set();
    for (const e of readdirSync(src, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (IGNORES_COPIE(e.name)) continue;
      const nom = masquer(e.name, "anon", { strict: true });
      if (pris.has(nom.toLowerCase())) throw new Error(`deux fichiers deviennent « ${nom} » une fois anonymisés, sous « ${rel || "." } »`);
      pris.add(nom.toLowerCase());
      const s = join(src, e.name), d = join(dst, nom), r = rel ? `${rel}/${nom}` : nom;
      if (e.isDirectory()) { marche(s, d, r); continue; }
      if (!e.isFile()) continue;
      fichiers++;
      if (EXT_TEXTE.has(extname(e.name).toLowerCase())) writeFileSync(d, masquer(readFileSync(s, "utf8"), "anon", { strict: true }));
      else { copyFileSync(s, d); if (MODELE_DANS_OCTETS.test(readFileSync(s).toString("latin1"))) binaires.push(r); }
    }
  };
  marche(source, dest, "");
  return { fichiers, binaires };
}

/** V10 : les captures à 375 et 1 280 px des pages HTML de la racine d'une copie, par render_page.py du skill frère quand il est présent. */
export function capturerVariante(dossier) {
  const rendu = process.env.AGENT_TIERS_RENDER_PAGE || join(dirname(dirname(dirname(ICI))), "digit-ai-page-html", "scripts", "render_page.py");
  if (!existsSync(rendu)) return { joue: false, motif: "render_page.py absent du poste : aucune capture à 375 ni à 1280 px, la page se rend à la main" };
  const pages = readdirSync(dossier, { withFileTypes: true }).filter((e) => e.isFile() && /\.html?$/i.test(e.name)).map((e) => e.name).sort().slice(0, 8);
  if (!pages.length) return { joue: false, motif: "aucune page HTML à la racine de la variante : rien à capturer" };
  const out = join(dossier, "captures"); mkdirSync(out, { recursive: true });
  for (const p of pages) {
    const r = spawnSync(process.env.AGENT_TIERS_PYTHON || "python", [rendu, join(dossier, p), "--widths", "375,1280", "--output", "json", "--out", out], { encoding: "utf8", timeout: 180000, env: { ...process.env, PYTHONUTF8: "1" } });
    // Code 1 : des mesures bloquantes, mais les captures existent ; code 2 : SKIP, le rendu n'a pas démarré (render_page.py, en tête).
    if (r.status !== 0 && r.status !== 1) return { joue: false, motif: `render_page.py n'a pas rendu (code ${r.status}) : navigateur ou pilote de rendu non démarré, ou délai dépassé` };
  }
  const fichiers = readdirSync(out).filter((f) => /\.png$/i.test(f)).sort();
  return fichiers.length ? { joue: true, widths: [375, 1280], pages: pages.length, fichiers: fichiers.map((f) => `captures/${f}`) } : { joue: false, motif: "render_page.py n'a écrit aucune capture PNG" };
}

/** V10 : `--variantes --claude <dossier> --codex <dossier> --antigravity <dossier> --sortie <dossier> [--revelation <f.json>]`. */
function principalVariantes(opt, refus) {
  const dossiers = {};
  for (const s of SOURCES) {
    const d = opt(`--${s}`);
    if (!d) continue;
    if (!existsSync(d) || !statSync(d).isDirectory()) refus(`--${s} : dossier absent (${d})`);
    dossiers[s] = resolve(d);
  }
  const sources = Object.keys(dossiers);
  if (sources.length < 2) refus("--variantes attend au moins 2 dossiers de livrables (--claude, --codex, --antigravity) : une variante seule ne se compare à rien");
  if (!opt("--sortie")) refus("--sortie attendu : le dossier où se posent A, B et C");
  const sortie = resolve(opt("--sortie"));
  if (existsSync(sortie) && readdirSync(sortie).length) refus(`--sortie : le dossier existe et n'est pas vide (${sortie}) : une variante d'un tirage précédent s'y mêlerait`);
  // Trio25 (STR-2, TF-3315, C17) : la rubrique de notation, scellée au lancement de la conception, se vérifie avant de montrer la moindre variante ; l'état du Trio d'une
  // demande d'image n'en porte pas (la rubrique ne concerne que concevoir).
  if (!opt("--etat")) refus("--etat attendu avec --variantes : le trio-etat.json de la demande, qui garde la rubrique scellée au lancement (la commande de `consigne` de trio.mjs le porte) ; sans lui, rien ne prouve que la rubrique a été figée avant de voir les variantes");
  let etatVariantes = null; try { etatVariantes = JSON.parse(readFileSync(resolve(opt("--etat")), "utf8")); } catch { refus(`--etat : fichier absent ou JSON illisible (${resolve(opt("--etat"))})`); }
  let rubriqueVue = null;
  if (!(etatVariantes && etatVariantes.signature && etatVariantes.signature.geste === "image")) {
    const v = verifierSceauRubrique(etatVariantes && etatVariantes.rubrique);
    if (v.message) refus(v.message);
    rubriqueVue = { verifiee: true, ...v.sceau, echelle: v.rubrique.echelle, criteres: v.rubrique.criteres };
  }
  const revelation = resolve(opt("--revelation") || `${sortie}.revelation.json`);
  if (revelation === sortie || revelation.toLowerCase().startsWith(sortie.toLowerCase() + sep)) refus("--revelation : le fichier de révélation se pose hors du dossier des variantes");
  const etiquette = tirerEtiquettes(sources);
  const binaires = [], captures = { joue: true, largeurs_px: [375, 1280] };
  const copies = {};
  for (const s of sources) {
    const L = etiquette[s];
    try { copies[L] = copierAnonyme(dossiers[s], join(sortie, L)); } catch (e) { refus(`variante ${L} : ${e.message}`); }
    binaires.push(...copies[L].binaires.map((f) => `${L}/${f}`));
    const c = capturerVariante(join(sortie, L));
    if (!c.joue && captures.joue) { captures.joue = false; captures.motif = c.motif; delete captures.largeurs_px; }
  }
  const lettres = Object.values(etiquette).sort();
  const avertissements = binaires.length ? [`${binaires.length} fichier(s) non texte portent encore un nom de modèle dans leurs octets (métadonnées d'image ou de police) : copiés tels quels, à vérifier avant de montrer les variantes`] : [];
  writeFileSync(revelation, JSON.stringify({ revelation: Object.fromEntries(Object.entries(etiquette).map(([s, l]) => [l, s]).sort()), dossiers_source: Object.fromEntries(Object.entries(etiquette).map(([s, l]) => [l, dossiers[s]]).sort()) }, null, 1) + "\n");
  process.stdout.write(JSON.stringify({ verdict: "PASS", mode: "variantes", dossier: sortie, variantes: lettres, ...(rubriqueVue ? { rubrique: rubriqueVue } : {}), captures, binaires_a_verifier: binaires.sort(), avertissements,
    revelation: { fichier: revelation, consigne: "la correspondance des lettres se lit après l'arbitrage, jamais avant" } }, null, 1) + "\n");
  process.exit(0);
}

/**
 * T6 (revue 20261217a) : le journal d'arbitrage. `--clore <arbitrage.json> --confrontation <f.json>` écrit UNE ligne par demande dans
 * `agents-tiers-arbitrage.jsonl`, à côté du journal des gestes (FORGE_UTILISATEUR_DIR ou ~/.digit-ai, hors de tout dépôt, coupé par la même
 * variable AGENT_TIERS_JOURNAL=0) ; `--bilan` agrège ce journal par geste, puis par membre. Aucun chemin, aucun contenu, aucun nom de personne :
 * des comptes, des gravités et des noms de membres du Trio (claude, codex, antigravity). `--clore` se joue APRÈS l'arbitrage : il lit la
 * correspondance des étiquettes (`revelation`) du fichier --sortie de la confrontation.
 *
 * Le fichier d'arbitrage que Claude remplit : { geste?: "relire" (défaut), demande?: <identifiant de trio-etat.json>, groupes: [{ n, decision,
 * gravite?, annexe? }] } : `n` le numéro du groupe du tableau, `decision` « retenu » ou « écarté », `gravite` la gravité recomptée à la source
 * (grave, majeur, mineur ; absente, celle du tableau), `annexe` vrai quand le constat porte sur un fichier de l'annexe. Chaque groupe du
 * tableau y figure une fois : un arbitrage partiel fausserait le bilan par membre, il est refusé.
 * Lot 1 du challenge ISTO (1.20.0) : `objet?` (OBJETS), posé par `--clore --objet`, dit pour qui la demande a été faite ; la ligne le recopie (null quand absent), et
 * compte à part les groupes qu'un tiers au moins a vus (`tiers`, STR-4) et ceux que les seuls tiers ont vus (`tiers_seuls`, STR-1). trio25 (C7) retire le champ
 * `livraison?` du lot 1 : la livraison ne se déclare que par `trio.mjs livrer` ; un fichier ancien qui le porte reste lisible, le champ n'est ni jugé ni recopié, et la
 * sortie de --clore le signale (`avertissement`).
 * Lot 2a du challenge ISTO (STR-4, STR-3) :
 * - `rejoint: <n>` (changement 1) : le même défaut sous 2 titres ; le groupe fondu (celui que l'autre rejoint) garde sa décision, sa gravité et sa preuve, et hérite des
 *   sources et de l'annexe de l'autre ; un membre ne compte qu'une fois par groupe fondu. Le groupe qui rejoint ne porte ni gravite, ni preuve, ni remonte, et une
 *   decision contraire à celle du groupe rejoint est refusée. Un rejoint vers un groupe absent, vers lui-même ou en chaîne est refusé.
 * - `preuve` (changement 2) : un groupe écarté exige une preuve d'au moins PREUVE_MIN caractères, sans emplacement entre chevrons (le fichier et la ligne relus, la
 *   mesure rejouée) ; elle reste dans le fichier d'arbitrage, la ligne n'en garde que le compte (`tiers_ecartes_prouves`).
 * - `remonte: true|false` : exigé quand un tiers a déclaré le groupe grave et que Claude l'écarte ou le déclasse (gravité recomptée sous grave). La ligne garde, par
 *   groupe fondu, la gravité déclarée par les tiers à côté de la recomptée (`gravites`), et compte `graves_tiers_ecartes`, `graves_tiers_declasses` et `graves_remontes`.
 * - `--clore` (changement 3) ne double pas la ligne d'une même clôture (même demande, même empreinte de la confrontation, `empreinte_confrontation`) : il rend la ligne
 *   déjà écrite (`deja_close`) ; un journal inaccessible rend FAIL (code 1), rien d'écrit, la clôture se rejoue telle quelle. La sortie standard porte les groupes
 *   retenus après fusion, avec leurs sources (`groupes_retenus`), que `trio.mjs clore` garde dans trio-etat.json ; le journal n'en porte que les comptes.
 * TF-3314 (C14 à C16, STR-4) : l'arbitre neuf est dû dès qu'un groupe est grave ou majeur au tableau ; sans avis, la dérogation dite (--sans-arbitre). Un groupe grave ou
 *   majeur, au tableau ou recompté, retenu exige sa `preuve` comme un écarté. Sur le groupe qui décide : `desaccord` (motif écrit au journal) quand la décision contredit
 *   l'avis, `remede` ou `applique: false` sous « fondé, remède non établi », `avant_avis` (retenu ou écarté, la décision écrite avant de lire l'avis). La ligne porte
 *   `arbitre` {du, groupes_dus, avis, sans_arbitre, jugements, juges, desaccords, motifs_desaccord, avant_avis, issue_changee, remedes, graves_contre_avis}.
 * TF-3451 (STR-4, règle du démenti) : un groupe écarté porte `motif`, `dementi` ou `hors_consigne` (casse et accents libres) ; sans lui, ou hors de ce jeu, le fichier est
 *   refusé, et le message dit la règle et la voie (REGLE_DEMENTI). Un groupe retenu peut porter `reserve`, ce qui est contesté de sa portée, de sa gravité ou de son utilité,
 *   jugé comme une preuve ; `reserve` sur un écarté, `motif` sur un retenu, l'un ou l'autre sur un groupe qui en rejoint un autre : refusés. Une réserve n'est pas un
 *   désaccord avec l'avis de l'arbitre neuf : le groupe reste retenu. La ligne porte `ecartes_par_motif` {dementi, hors_consigne}, `reserves` et `tiers_reserves` ; les
 *   groupes retenus rendus portent leur `reserve`, que trio.mjs clore liste à part.
 */
const GESTES_JOURNAL = ["relire", "concevoir", "image", "transcrire"];
const dossierUtilisateur = () => process.env.FORGE_UTILISATEUR_DIR || join(homedir(), ".digit-ai");
export const fichierArbitrage = () => join(dossierUtilisateur(), "agents-tiers-arbitrage.jsonl");
// Lot 1 du challenge ISTO (1.20.0, STR-1 et STR-3) : le journal des gestes que le lanceur écrit, lu par le bilan ; l'objet d'une demande, que trio.mjs garde dans
// trio-etat.json et que les 2 journaux recopient (le lanceur tient la même liste : il s'exécute dès son chargement, rien ne s'importe de lui ni vers lui) ;
// le verdict de la livraison qu'un fichier d'arbitrage peut déclarer.
export const fichierGestes = () => join(dossierUtilisateur(), "agents-tiers-journal.jsonl");
export const OBJETS = ["porteur", "challenge", "banc", "recette"];
// Lot 2a du challenge ISTO (STR-1, STR-3, changement 6) : l'objet d'une demande se dit. Sans --objet, il vaut non_dit, que les 2 journaux recopient et que le bilan compte à
// part (`lignes_non_dit`, avec un avertissement) ; une ligne sans objet, ou d'un objet inconnu, se lit non_dit. --objet n'admet que OBJETS : non_dit ne se choisit pas.
export const OBJET_NON_DIT = "non_dit";
export const OBJETS_JOURNAL = [...OBJETS, OBJET_NON_DIT];
export const VERDICTS_LIVRAISON = ["PASS", "PARTIEL", "FAIL", "NON_JOUE"];
// trio25 (levier L2 de l'étude 20261222c du pilot, TF-3311, STR-3) : une relecture finit close ou abandonnée avec un motif. Les motifs fermés d'un abandon (`trio.mjs abandonner`),
// `autre` exigeant une note ; une relecture du porteur ouverte bloque une demande neuve du porteur pendant JOURS_OUVERTE jours après son lancement, puis le bilan la compte « ni
// close ni abandonnée ». Le fichier des demandes du porteur (demande → dossier de travail), que trio.mjs écrit, est le seul fichier du poste qui garde un chemin : seul le refus
// des relectures ouvertes le lit, pour nommer leur dossier ; ni le bilan ni les 2 journaux ne le portent.
export const MOTIFS_ABANDON = ["livrable_abandonne", "demande_doublon", "retours_inexploitables", "delai_depasse", "autre"];
export const JOURS_OUVERTE = 7;
export const fichierDemandes = () => join(dossierUtilisateur(), "agents-tiers-demandes.jsonl");
// Lot trio-phases : exportée pour la ligne `type: "phase"` que phases.mjs écrit au même journal.
export const versionSkill = () => {
  try {
    const t = readFileSync(join(dirname(dirname(ICI)), "SKILL.md"), "utf8");
    const entete = /^---\r?\n([\s\S]*?)\r?\n---/.exec(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
    const m = entete && /^\s*version:\s*["']?([^"'\s]+)/m.exec(entete[1]);
    return m ? m[1] : null;
  } catch { return null; }
};
const compteMembre = () => ({ vus: 0, retenus: 0, ecartes: 0, seuls: 0, seuls_retenus: 0, annexe: 0, annexe_retenus: 0 });
const compteGraviteVide = () => ({ grave: 0, majeur: 0, mineur: 0, non_classe: 0 });
const cleGravite = (g) => (g === "non classé" ? "non_classe" : g);

// Lot 2a du challenge ISTO (STR-4) : la preuve d'un écart, et l'emplacement d'un gabarit resté entre chevrons, qu'une preuve ne porte pas.
export const PREUVE_MIN = 15;
// TF-3408 : la règle des groupes fondus en une phrase, que la consigne d'arbitrage du parcours (trio.mjs relire) et celle du banc (banc.mjs) écrivent là où l'arbitre
// la lit. Au premier passage du banc (23/12/2026, note 20261223c du pilot), 34 fichiers d'arbitrage sur 36 ont été refusés : ils portaient une preuve, une gravité ou une
// décision sur un groupe fondu dans un autre. La phrase dit la règle ; le contrôle d'arbitrer() reste celui d'avant.
// TF-3451 complète la phrase : le motif d'un écart et la réserve d'un retenu se disent aussi sur le groupe rejoint.
export const REGLE_REJOINT = "Un groupe qui en rejoint un autre ne porte que `n` et `rejoint` : sa décision, sa gravité, sa preuve, son motif, sa réserve et son `remonte` se disent sur le groupe rejoint ; une gravité, une preuve, un motif, une réserve ou une décision contraire posée sur lui fait refuser le fichier.";
// TF-3451 (STR-4, décision du porteur du 24/12/2026 : « une règle de tri qui garde un constat tant qu'aucune preuve relue à la source ne le dément »). Le fait : au second
// passage du banc (24/12/2026, note 20261224g du pilot), 12 arbitrages de Claude sur les mêmes relectures ont écarté 23 vrais défauts plantés. Dans presque chaque cas, la
// preuve de l'écart confirmait les faits du constat, puis contestait sa portée : la règle exigeait une preuve pour écarter, jamais que cette preuve démente le constat.
// Un écart porte maintenant son motif, d'un jeu fermé de 2 ; un constat dont les faits tiennent se retient, et sa réserve dit ce qui est contesté. La phrase vit ici, et
// le tableau d'arbitrage, la consigne du parcours (trio.mjs relire) et celle du banc (banc.mjs) l'importent : l'arbitre lit partout les mêmes mots.
export const MOTIFS_ECART = ["dementi", "hors_consigne"];
export const REGLE_DEMENTI = "Un constat ne s'écarte que si la source relue le dément, ou s'il sort de la consigne de relecture. Un groupe écarté porte `motif`. `dementi` : la source contredit le fait que le constat affirme, et la `preuve` cite le passage relu ou le calcul rejoué qui le contredit. `hors_consigne` : le constat sort de ce que la consigne de relecture demande de relever, et la `preuve` cite la consigne. Contester la portée d'un constat, sa gravité ou son utilité ne le dément pas : si ses faits tiennent à la source, il se retient à gravité recomptée, et `reserve` dit ce qui est contesté.";
const EMPLACEMENT_CHEVRONS = /<[^<>\r\n]+>/;
const decisionNormale = (d) => String(d ?? "").toLowerCase().normalize("NFD").replace(DIACRITIQUES, "");
// TF-3451 : le motif se lit comme la décision, casse et accents libres (« Démenti », « HORS_CONSIGNE »).
const motifEcartNormal = (m) => decisionNormale(m).trim();
const plusGrave = (liste) => liste.filter((g) => g in ORDRE_GRAVITE).sort((x, y) => ORDRE_GRAVITE[x] - ORDRE_GRAVITE[y])[0] || null;

// TF-3314 (levier L3 de l'étude 20261222c du pilot, C12 à C16, STR-4). Le fait : à la relecture close du 20/12/2026, l'auteur a retenu 32 groupes sur 33, et 8 sur 8 de ses
// propres constats ; un arbitre Claude neuf, sans le fil de la session, a changé 3 de ses décisions sur 10 constats disputés (essai du 22/12/2026). L'arbitre neuf juge à
// l'aveugle les groupes graves et majeurs, dans un jeu fermé de 4 jugements ; la ligne compte chacun sous sa clé.
export const JUGEMENTS = ["fondé", "fondé, remède non établi", "infondé", "indécidable sur pièces"];
const CLES_JUGEMENT = ["fonde", "fonde_remede_non_etabli", "infonde", "indecidable"];
const jugementNormal = (j) => decisionNormale(j).replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim();
const CLE_JUGEMENT = new Map(JUGEMENTS.map((j, i) => [jugementNormal(j), CLES_JUGEMENT[i]]));
const LIBELLE_JUGEMENT = Object.fromEntries(CLES_JUGEMENT.map((k, i) => [k, JUGEMENTS[i]]));
export const GRAVITES_ARBITRE = ["grave", "majeur"];
export const MOTIF_MAX = 300;
/** Les groupes que l'arbitre neuf juge : ceux de la confrontation dont la gravité au tableau est grave ou majeur, sous leur numéro du tableau. */
export const groupesDus = (confrontation) => (confrontation && Array.isArray(confrontation.constats) ? confrontation.constats.filter((c) => c && GRAVITES_ARBITRE.includes(c.gravite)).map((c) => c.n) : []);
/** L'empreinte d'une confrontation, SHA-256 de son fichier sur 16 caractères : la clôture la garde, la consigne de l'arbitre la porte, son avis la recopie. */
export const empreinteConfrontation = (fichier) => createHash("sha256").update(readFileSync(fichier)).digest("hex").slice(0, 16);
const preuveValide = (p) => typeof p === "string" && [...p.trim()].length >= PREUVE_MIN && !EMPLACEMENT_CHEVRONS.test(p);
const CHEMIN_ABSOLU = /(^|[\s(«"'])([A-Za-z]:[\\/]|\\\\|\/[^\s/]+\/)/;
const motifNormal = (m) => String(m).replace(/\s+/g, " ").trim();
/** Le défaut d'un motif que le journal garde (dérogation, désaccord), ou null : de PREUVE_MIN à MOTIF_MAX caractères, sans emplacement entre chevrons ni chemin absolu. */
const defautMotif = (m) => {
  const t = typeof m === "string" ? motifNormal(m) : "";
  if ([...t].length < PREUVE_MIN) return `un motif de ${PREUVE_MIN} caractères au moins est attendu`;
  if ([...t].length > MOTIF_MAX) return `le motif dépasse ${MOTIF_MAX} caractères`;
  if (EMPLACEMENT_CHEVRONS.test(t)) return "le motif garde un emplacement entre chevrons (<…>)";
  return CHEMIN_ABSOLU.test(t) ? "le motif porte un chemin absolu, que le journal ne garde jamais" : null;
};

/**
 * C13 : l'avis tel que la session l'enregistre, un objet JSON ou le message de l'arbitre tel quel (en-tête de provenance compris) qui porte UN bloc ```json. Rend { avis }
 * ou { motif }. Exportée pour le banc du Trio, qui lit l'avis par elle.
 */
export function lireAvisArbitre(texte) {
  const t = String(texte ?? ""), brut = (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t).trim();
  const objet = (s) => { try { const j = JSON.parse(s); return j !== null && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; } };
  const entier = objet(brut);
  if (entier) return { avis: entier };
  const blocs = [...brut.matchAll(/```json[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```/gi)].map((m) => m[1]);
  if (blocs.length > 1) return { motif: `l'avis porte ${blocs.length} blocs json : un seul est attendu, celui que l'arbitre rend` };
  if (!blocs.length) return { motif: "l'avis n'est ni un objet JSON ni un message qui porte un bloc ```json" };
  const j = objet(blocs[0].trim());
  return j ? { avis: j } : { motif: "le bloc json de l'avis n'est pas un objet JSON lisible" };
}

/**
 * C13 : l'avis jugé contre la confrontation : son empreinte (`confrontation`), puis pour chaque groupe soumis un jugement du jeu fermé et une preuve { fichier, ligne,
 * extrait } ; aucun groupe hors des soumis, aucun deux fois. Rend une Map n → { n, jugement (clé), preuve } dans l'ordre de l'avis, ou lève une Error qui dit le défaut.
 * La citation se vérifie à part, par le contrôle des extraits du lanceur (principalArbitrage). `raison` se lit sans être exigée.
 */
export function jugerAvis(avis, confrontation, empreinte) {
  if (!avis || typeof avis !== "object" || Array.isArray(avis) || !Array.isArray(avis.groupes)) throw new Error("avis : un objet { confrontation, groupes: [{ n, jugement, preuve: { fichier, ligne, extrait } }] } est attendu");
  if (avis.confrontation !== empreinte) throw new Error(`avis : il porte une autre confrontation (${typeof avis.confrontation === "string" ? avis.confrontation.slice(0, 16) : "aucune"} ; celle-ci a l'empreinte ${empreinte}) : un avis se lit sur la confrontation de sa consigne, la session relance l'arbitre sur la consigne de celle-ci`);
  const dus = groupesDus(confrontation), juges = new Map();
  for (const g of avis.groupes) {
    const n = g && typeof g === "object" ? g.n : undefined;
    if (!Number.isInteger(n)) throw new Error("avis : chaque groupe porte son numéro n, celui du tableau");
    if (!dus.includes(n)) throw new Error(`avis : le groupe n° ${n} n'était pas soumis à l'arbitre (soumis : n° ${dus.join(", ") || "aucun"})`);
    if (juges.has(n)) throw new Error(`avis : le groupe n° ${n} y est jugé deux fois`);
    const cle = CLE_JUGEMENT.get(jugementNormal(g.jugement));
    if (!cle) throw new Error(`avis, groupe n° ${n} : jugement « ${String(g.jugement ?? "").slice(0, 60)} » hors du jeu fermé (${JUGEMENTS.map((x) => `« ${x} »`).join(", ")})`);
    const p = g.preuve;
    const ligneLue = !!p && (Number.isInteger(p.ligne) ? p.ligne >= 1 : typeof p.ligne === "string" && /^L?\d+(\s*[-–]\s*L?\d+)?$/.test(p.ligne.trim()));
    if (!p || typeof p !== "object" || typeof p.fichier !== "string" || !p.fichier.trim() || !ligneLue || typeof p.extrait !== "string" || !p.extrait.trim())
      throw new Error(`avis, groupe n° ${n} : la preuve attend { fichier, ligne, extrait }, la citation exacte relue à la source`);
    juges.set(n, { n, jugement: cle, preuve: { fichier: p.fichier.trim(), ligne: p.ligne, extrait: p.extrait } });
  }
  const manquants = dus.filter((k) => !juges.has(k));
  if (manquants.length) throw new Error(`avis : le(s) groupe(s) n° ${manquants.join(", ")}, soumis à l'arbitre, n'y ont pas de jugement`);
  return juges;
}

/** La table « nom d'emprunt => chemin lisible » du lanceur, lue comme il la lit (un objet JSON, ou une entrée par ligne) ; illisible, elle ne résout rien. */
function tableCorrespondance(fichier) {
  try {
    const t0 = readFileSync(fichier, "utf8"), t = t0.charCodeAt(0) === 0xfeff ? t0.slice(1) : t0, norme = (s) => String(s).trim().replace(/\\/g, "/");
    if (/^\s*\{/.test(t)) return Object.entries(JSON.parse(t)).filter(([, l]) => typeof l === "string").map(([a, l]) => [norme(a), norme(l)]);
    return t.split(/\r?\n/).filter((x) => x.trim() && !x.trim().startsWith("#")).map((x) => /^(.*?)\s*(?:=>|\t)\s*(.+)$/.exec(x)).filter((m) => m && m[1].trim()).map((m) => [norme(m[1]), norme(m[2])]);
  } catch { return []; }
}

/**
 * C12 : la consigne de l'arbitre neuf, prête à donner telle quelle à un agent de lecture seule, sans le fil de la session. Les groupes graves et majeurs sous leurs
 * lettres, et sous chaque lettre le titre, le lieu, l'extrait, la preuve et la proposition de la source, masqués comme le détail anonyme ; les sources à relire ; le
 * format exact de l'avis ; l'empreinte de la confrontation, que l'avis recopie. Jamais l'auteur d'un constat (aucune correspondance des lettres) ni une décision : la
 * fonction ne lit que la confrontation en mémoire, jamais un fichier d'arbitrage. Non jugé : une annexe dont l'arbre de travail a changé depuis le commit figé.
 */
export function consigneArbitreMarkdown({ groupes, etiquette, empreinte, dossier, annexe = null, correspondance = null, demandeOrigine = null, sourcesJointes = [] }) {
  const dus = groupes.map((g, i) => ({ g, n: i + 1 })).filter((x) => GRAVITES_ARBITRE.includes(x.g.gravite));
  const titre = ["# Consigne de l'arbitre neuf", ""];
  if (!dus.length) return [...titre, `Confrontation \`${empreinte}\` : aucun constat grave ni majeur. L'arbitre neuf n'est pas dû ; cette consigne ne se donne à aucun agent.`].join("\n");
  const v = (s) => (s === null || s === undefined || String(s).trim() === "" ? "—" : masquer(String(s).replace(/\s+/g, " ").trim()));
  const lieu = (m) => (m.fichier ? `${m.fichier}${m.ligne !== null ? `:${m.ligne}` : ""}` : null);
  const table = correspondance ? tableCorrespondance(correspondance) : [];
  // Où l'arbitre relit chaque fichier cité : dans l'entrée, sous le nom d'emprunt de la table de correspondance, ou dans l'annexe projet/ du dépôt au commit figé.
  const ou = (cite) => {
    const c = String(cite).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "");
    if (existsSync(join(dossier, c))) return join(dossier, c);
    const emprunt = table.find(([, l]) => l === c);
    if (emprunt && existsSync(join(dossier, emprunt[0]))) return join(dossier, emprunt[0]);
    if (annexe && c.startsWith(`${DOSSIER_ANNEXE}/`)) return `${join(annexe.depot, c.slice(DOSSIER_ANNEXE.length + 1))}, tel qu'au commit ${annexe.commit.slice(0, 12)} : la ligne citée est celle de ce commit`;
    return "absent du dossier sous ce chemin : la preuve cite ce que tu trouves à la place, ou le jugement le dit";
  };
  const cites = [...new Set(dus.flatMap(({ g }) => g.membres.map((m) => m.fichier).filter(Boolean)))].sort();
  // Lot trio-phases (suite 2) : les sources que la demande joint (--demande-arbitre, --source-arbitre : la demande d'origine, la capture et le fil d'une phase isto), relues même
  // quand aucun constat ne les cite. Le fait : le 28/12/2026, l'arbitre d'une phase isto a rendu « indécidable sur pièces » 2 constats sur 5, faute d'avoir reçu DEMANDE.md.
  const jointes = [...new Set([demandeOrigine, ...sourcesJointes].filter(Boolean))].filter((f) => !cites.includes(f));
  const squelette = dus.map(({ n }, i) => `  { "n": ${n}, "jugement": "<l'un des 4>", "preuve": { "fichier": "<chemin cité>", "ligne": <numéro>, "extrait": "<citation exacte>" }, "raison": "<une ou deux phrases>" }${i < dus.length - 1 ? "," : ""}`);
  const out = [...titre,
    `Tu juges, à l'aveugle et sur pièces, ${dus.length} constat(s) grave(s) ou majeur(s) qu'une relecture a rendus. Des relecteurs les ont écrits chacun de son côté ; leurs lettres A, B, C ne disent pas qui ils sont, et tu ne cherches pas à le savoir. Ton avis précède toute décision sur ces constats.`, "",
    "Pour chaque constat, relis la source à la ligne citée, puis juge le défaut et sa correction, jamais l'accord des relecteurs : un constat vu par 3 peut être infondé, un constat vu par un seul peut être fondé. Tu n'écris aucun fichier et tu ne lances aucune commande : tu rends ton avis dans ta réponse.", "",
    `Confrontation : \`${empreinte}\`.`, "",
    "## Les 4 jugements", "",
    `- "${JUGEMENTS[0]}" : le défaut est à la source, et la correction proposée le corrige.`,
    `- "${JUGEMENTS[1]}" : le défaut est à la source, mais rien n'établit que la correction proposée le corrige, ou aucune n'est proposée.`,
    `- "${JUGEMENTS[2]}" : la source ne porte pas ce défaut (citation fausse, lecture erronée, règle mal appliquée).`,
    `- "${JUGEMENTS[3]}" : les sources données ne suffisent pas à trancher.`, "",
    "## La preuve", "",
    "Chaque jugement porte une citation relue à la source : `fichier` (le chemin tel que la liste des sources le cite), `ligne` (la ligne relue) et `extrait` (copié tel quel de cette ligne, 15 caractères au moins ; « … » sépare 2 fragments qui se suivent). Chaque citation se vérifie à la clôture, à 2 lignes près : une seule citation introuvable fait refuser tout l'avis.", "",
    "## Ce que tu rends", "",
    "Un seul bloc json, à la fin de ta réponse, de cette forme exacte ; chaque constat ci-dessous y figure une fois, et `confrontation` se recopie telle quelle :", "",
    "```json", "{", ` "confrontation": "${empreinte}",`, ' "groupes": [', ...squelette, " ]", "}", "```", "",
    "## Les sources à relire", "",
    ...(demandeOrigine ? [`Le livrable se juge contre la demande d'origine, \`${v(demandeOrigine)}\` : un constat qui dit un écart à la demande se vérifie dans ce fichier, et ta preuve peut le citer comme toute autre source.`, ""] : []),
    ...[...cites, ...jointes].map((f) => `- \`${v(f)}\` : ${ou(f)}`), "",
    "## Les constats à juger", ""];
  for (const { g, n } of dus) {
    out.push(`### Constat n° ${n} (${g.gravite}) : ${v(g.titre)}`, "", `Lieu : ${v(g.lieu)}.`, "");
    for (const m of [...g.membres].sort((a, b) => etiquette[a.source].localeCompare(etiquette[b.source])))
      out.push(`#### ${etiquette[m.source]}`, "", `- Titre : ${v(m.titre)}`, `- Lieu : ${v(lieu(m))}`, `- Extrait : ${v(m.extrait)}`, `- Preuve : ${v(m.preuve)}`, `- Proposition : ${v(m.correction)}`, "");
  }
  return out.join("\n");
}

/** La ligne du journal d'arbitrage d'après le fichier d'arbitrage et la confrontation ; lève une Error dont le message dit le défaut. TF-3314 : `opts` porte l'avis jugé. */
export function ligneArbitrage(arbitrage, confrontation, opts) { return arbitrer(arbitrage, confrontation, opts).ligne; }

/**
 * Lot 2a du challenge ISTO : l'arbitrage jugé et compté. Rend { ligne, fondus } : `fondus`, les groupes après fusion ({ n, retenu, gravite (recomptée), declaree_tiers,
 * annexe, sources (membres du Trio), fusionnes (numéros des groupes qui l'ont rejoint) }), que la sortie de --clore rend pour ses seuls groupes retenus.
 */
function arbitrer(arbitrage, confrontation, { avis = null, sansArbitre = null, fichierAvis = null } = {}) {
  if (!arbitrage || typeof arbitrage !== "object" || !Array.isArray(arbitrage.groupes)) throw new Error("l'arbitrage attend { groupes: [{ n, decision, gravite?, annexe?, preuve?, motif?, reserve?, remonte?, rejoint? }] }");
  const geste = arbitrage.geste === undefined ? "relire" : arbitrage.geste;
  if (!GESTES_JOURNAL.includes(geste)) throw new Error(`geste « ${geste} » inconnu (attendus : ${GESTES_JOURNAL.join(", ")})`);
  const demande = typeof arbitrage.demande === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(arbitrage.demande) ? arbitrage.demande : null;
  if (arbitrage.demande !== undefined && arbitrage.demande !== null && demande === null) throw new Error("demande : un identifiant de 1 à 64 caractères (lettres, chiffres, _ et -) est attendu, jamais un chemin ni un nom");
  const objet = arbitrage.objet === undefined || arbitrage.objet === null ? null : arbitrage.objet;
  if (objet !== null && !OBJETS_JOURNAL.includes(objet)) throw new Error(`objet : ${OBJETS_JOURNAL.join(", ")} est attendu`);
  // trio25 (C7, STR-1) : le champ `livraison` du fichier d'arbitrage est retiré, la livraison ne se déclare que par `trio.mjs livrer`. Un fichier ancien qui le porte, bien ou mal
  // formé, reste lisible : le champ n'est ni jugé ni recopié, et --clore le signale.
  const livraisonIgnoree = arbitrage.livraison !== undefined && arbitrage.livraison !== null;
  if (!confrontation || !Array.isArray(confrontation.constats) || !confrontation.revelation || typeof confrontation.revelation !== "object")
    throw new Error("--confrontation : le fichier --sortie d'une confrontation (champs constats et revelation) est attendu");
  const parN = new Map(confrontation.constats.map((c) => [c.n, c]));
  const vus = new Set(), entrees = new Map(), rejoints = new Map();
  for (const e of arbitrage.groupes) {
    if (!e || typeof e !== "object" || !parN.has(e.n)) throw new Error(`le groupe n° ${e && e.n} de l'arbitrage n'existe pas dans la confrontation (${parN.size} groupe(s))`);
    if (vus.has(e.n)) throw new Error(`le groupe n° ${e.n} figure deux fois dans l'arbitrage`);
    vus.add(e.n);
    if (e.remonte !== undefined && e.remonte !== null && typeof e.remonte !== "boolean") throw new Error(`groupe n° ${e.n} : remonte attend true ou false`);
    // Lot 2a (changement 1) : le groupe qui en rejoint un autre (même défaut sous 2 titres) ne décide rien seul ; ce qui se juge se dit sur le groupe rejoint.
    if (e.rejoint !== undefined && e.rejoint !== null) {
      if (!Number.isInteger(e.rejoint) || !parN.has(e.rejoint)) throw new Error(`groupe n° ${e.n} : rejoint ${JSON.stringify(e.rejoint)} ne désigne aucun groupe de la confrontation (${parN.size} groupe(s))`);
      if (e.rejoint === e.n) throw new Error(`groupe n° ${e.n} : rejoint ne désigne pas le groupe lui-même ; un groupe sans fusion se décide (retenu ou écarté)`);
      for (const k of ["gravite", "preuve", "remonte", "desaccord", "remede", "applique", "avant_avis", "motif", "reserve"]) if (e[k] !== undefined && e[k] !== null && e[k] !== "") throw new Error(`groupe n° ${e.n} : ${k} se dit sur le groupe rejoint (n° ${e.rejoint}), pas sur celui qui le rejoint`);
      rejoints.set(e.n, { vers: e.rejoint, decision: e.decision === undefined || e.decision === null || e.decision === "" ? null : decisionNormale(e.decision), annexe: e.annexe === true });
      continue;
    }
    const decision = decisionNormale(e.decision);
    if (!["retenu", "ecarte"].includes(decision)) throw new Error(`groupe n° ${e.n} : decision « ${e.decision} » inconnue (attendues : retenu, écarté ; ou rejoint <n> pour le même défaut sous un autre titre)`);
    // Lot 2a (changement 2) : un écart se prouve. La preuve reste dans le fichier d'arbitrage ; la ligne n'en garde que le compte.
    if (decision === "ecarte") {
      const p = typeof e.preuve === "string" ? e.preuve.trim() : "";
      if ([...p].length < PREUVE_MIN || EMPLACEMENT_CHEVRONS.test(p)) throw new Error(`groupe n° ${e.n} : un groupe écarté exige une preuve d'au moins ${PREUVE_MIN} caractères, sans emplacement entre chevrons (<…>) : le fichier et la ligne relus, ou la mesure rejouée ; une balise HTML se cite sans ses chevrons`);
    }
    // TF-3451 (STR-4) : un écart dit son motif, dementi ou hors_consigne ; un retenu peut dire sa réserve, texte jugé comme une preuve. Le motif ne va qu'avec un écart, la
    // réserve qu'avec un retenu : la contestation de la portée d'un constat se dit sur un constat gardé, jamais comme raison de l'écarter.
    const absent = (x) => x === undefined || x === null || x === "";
    const motif = absent(e.motif) ? null : motifEcartNormal(e.motif);
    if (decision === "ecarte") {
      if (!MOTIFS_ECART.includes(motif)) throw new Error(`groupe n° ${e.n} : un groupe écarté porte motif: "dementi" ou "hors_consigne" (${motif === null ? "motif absent" : `reçu : « ${String(e.motif).slice(0, 40)} »`}). ${REGLE_DEMENTI}`);
      if (!absent(e.reserve)) throw new Error(`groupe n° ${e.n} : reserve se dit sur un groupe retenu, dont les faits tiennent et dont la portée est contestée ; un groupe écarté dit son motif et sa preuve`);
    } else {
      if (motif !== null) throw new Error(`groupe n° ${e.n} : motif dit pourquoi un groupe s'écarte (dementi ou hors_consigne) ; un groupe retenu n'en porte pas, et ce qui est contesté de lui se dit par reserve`);
      if (!absent(e.reserve) && !preuveValide(e.reserve)) throw new Error(`groupe n° ${e.n} : reserve attend un texte d'au moins ${PREUVE_MIN} caractères, sans emplacement entre chevrons (<…>) : ce qui est contesté du constat retenu, sa portée, sa gravité ou son utilité`);
    }
    // TF-3314 (C15, C16) : ce que le groupe qui décide dit de l'avis de l'arbitre ; preuve, desaccord et remede se jugent plus bas, quand la gravité ou l'avis les exige.
    if (e.applique !== undefined && e.applique !== null && typeof e.applique !== "boolean") throw new Error(`groupe n° ${e.n} : applique attend true ou false`);
    const avantAvis = e.avant_avis === undefined || e.avant_avis === null || e.avant_avis === "" ? null : decisionNormale(e.avant_avis);
    if (avantAvis !== null && !["retenu", "ecarte"].includes(avantAvis)) throw new Error(`groupe n° ${e.n} : avant_avis « ${e.avant_avis} » inconnu (retenu ou écarté : la décision écrite avant de lire l'avis de l'arbitre)`);
    entrees.set(e.n, { retenu: decision === "retenu", gravite: e.gravite === undefined || e.gravite === null || e.gravite === "" ? null : normaliserGravite(e.gravite), annexe: e.annexe === true, remonte: typeof e.remonte === "boolean" ? e.remonte : null,
      preuve: typeof e.preuve === "string" ? e.preuve : null, desaccord: e.desaccord ?? null, remede: e.remede === undefined || e.remede === null || e.remede === "" ? null : e.remede, applique: typeof e.applique === "boolean" ? e.applique : null, avant_avis: avantAvis,
      motif, reserve: absent(e.reserve) ? null : motifNormal(e.reserve) });
  }
  const manquants = [...parN.keys()].filter((n) => !vus.has(n));
  if (manquants.length) throw new Error(`l'arbitrage ne couvre pas le(s) groupe(s) n° ${manquants.join(", ")} de la confrontation : chaque groupe est retenu ou écarté`);
  for (const [n, r] of rejoints) {
    if (rejoints.has(r.vers)) throw new Error(`groupe n° ${n} : il rejoint le n° ${r.vers}, qui en rejoint lui-même un autre ; une fusion ne se fait pas en chaîne, chaque groupe rejoint directement celui qui reste`);
    if (r.decision !== null && r.decision !== (entrees.get(r.vers).retenu ? "retenu" : "ecarte")) throw new Error(`groupe n° ${n} : sa decision contredit celle du groupe n° ${r.vers} qu'il rejoint ; un même défaut n'a qu'une décision`);
  }
  // TF-3314 (C14) : l'arbitre neuf est dû dès qu'un groupe de la confrontation est grave ou majeur au tableau ; sans son avis, la clôture attend la dérogation dite.
  const dus = groupesDus(confrontation), du = dus.length > 0;
  if (du && !avis && sansArbitre === null) throw new Error(`l'arbitre neuf est dû : ${dus.length} groupe(s) grave(s) ou majeur(s) au tableau (n° ${dus.join(", ")})${fichierAvis ? `, et l'avis attendu est absent (${fichierAvis})` : ""} ; la session lance l'arbitre sur la consigne de la confrontation (consigne-arbitre.md du dossier de travail), enregistre sa réponse telle quelle (avis-arbitre.md), puis clôt ; sinon --sans-arbitre "<motif>" dit pourquoi elle s'en passe, et le journal le garde${confrontation.arbitre === undefined ? ". Cette confrontation n'a pas de consigne de l'arbitre (demande ouverte avant lui) : la dérogation dite est la règle de transition" : ""}`);
  const arb = { juges: 0, motifs: [], avant_avis: 0, issue_changee: 0, remedes: { dits: 0, sans_application: 0 }, graves_contre_avis: 0 };
  const jugements = Object.fromEntries(CLES_JUGEMENT.map((k) => [k, 0]));
  if (du && avis) for (const x of avis.values()) jugements[x.jugement]++;
  // Les sources d'un groupe de la confrontation, en membres du Trio, et la gravité que ses tiers ont déclarée (`gravites` par étiquette ; absente d'une confrontation d'avant
  // le lot 2a : inconnue).
  const sourcesDe = (g) => (Array.isArray(g.sources) ? g.sources : []).map((l) => confrontation.revelation[l]).filter(Boolean);
  const declareesDe = (g) => (g.gravites && typeof g.gravites === "object" ? Object.entries(g.gravites).filter(([l]) => confrontation.revelation[l] && confrontation.revelation[l] !== "claude").map(([, x]) => x) : []);
  const fondus = new Map();
  for (const [n, a] of entrees) { const g = parN.get(n); fondus.set(n, { n, ...a, gravites_tableau: [g.gravite], membres: new Set(sourcesDe(g)), declarees: declareesDe(g), fusionnes: [] }); }
  for (const [n, r] of [...rejoints].sort((x, y) => x[0] - y[0])) {
    const f = fondus.get(r.vers), g = parN.get(n);
    for (const s of sourcesDe(g)) f.membres.add(s);
    f.declarees.push(...declareesDe(g)); f.gravites_tableau.push(g.gravite);
    if (r.annexe) f.annexe = true;
    f.fusionnes.push(n);
  }
  const membres = Object.fromEntries(Object.values(confrontation.revelation).sort().map((s) => [s, compteMembre()]));
  const vuPar = { 1: 0, 2: 0, 3: 0 }, retenusParGravite = compteGraviteVide(), annexe = { groupes: 0, retenus: 0 };
  const tiers = { groupes: 0, retenus: 0, ecartes: 0, graves: 0, graves_ecartes: 0 }, tiersSeuls = { groupes: 0, retenus: 0 };
  let retenus = 0, gravesEcartes = 0, gravesTiersEcartes = 0, gravesTiersDeclasses = 0, gravesRemontes = 0, tiersEcartesProuves = 0;
  // TF-3451 : les écarts par motif, et les groupes retenus sous réserve, dont ceux qu'un tiers au moins a vus.
  const ecartesParMotif = Object.fromEntries(MOTIFS_ECART.map((k) => [k, 0]));
  let reserves = 0, tiersReserves = 0;
  const gravites = [], rendus = [];
  for (const f of [...fondus.values()].sort((x, y) => x.n - y.n)) {
    // La gravité recomptée ; absente, la plus grave du tableau parmi les groupes fondus. La gravité déclarée par les tiers : la plus grave de leurs constats.
    const a = { ...f, gravite: f.gravite || plusGrave(f.gravites_tableau) || "non classé" }, sources = [...a.membres].sort();
    const declaree = plusGrave(a.declarees);
    vuPar[sources.length] = (vuPar[sources.length] || 0) + 1;
    if (a.retenu) { retenus++; retenusParGravite[cleGravite(a.gravite)]++; } else if (a.gravite === "grave") gravesEcartes++;
    if (!a.retenu) ecartesParMotif[a.motif]++;
    else if (a.reserve !== null) { reserves++; if (sources.some((s) => s !== "claude")) tiersReserves++; }
    if (a.annexe) { annexe.groupes++; if (a.retenu) annexe.retenus++; }
    // Lot 1 du challenge ISTO : un groupe qu'un tiers au moins a vu (STR-4 : Claude n'écarte pas sans preuve), et celui que les seuls tiers ont vu (STR-1 : l'apport propre).
    if (sources.some((s) => s !== "claude")) {
      tiers.groupes++; if (a.retenu) tiers.retenus++; else { tiers.ecartes++; tiersEcartesProuves++; }
      if (a.gravite === "grave") { tiers.graves++; if (!a.retenu) tiers.graves_ecartes++; }
      if (!sources.includes("claude")) { tiersSeuls.groupes++; if (a.retenu) tiersSeuls.retenus++; }
    }
    // Lot 2a (changement 2) : un grave déclaré par un tiers, écarté ou déclassé, dit s'il remonte au porteur.
    if (declaree === "grave" && (!a.retenu || a.gravite !== "grave")) {
      if (a.remonte === null) throw new Error(`groupe n° ${a.n} : un tiers l'a déclaré grave et Claude ${a.retenu ? `le déclasse en ${a.gravite}` : "l'écarte"} ; remonte: true ou false est attendu (remonte-t-il au porteur, avec sa preuve ?)`);
      if (a.retenu) gravesTiersDeclasses++; else gravesTiersEcartes++;
      if (a.remonte) gravesRemontes++;
    }
    // TF-3314 (C15) : un groupe grave ou majeur, au tableau ou recompté, se retient sur preuve comme il s'écarte sur preuve ; la preuve reste dans le fichier d'arbitrage.
    const gravitesVues = [...a.gravites_tableau, a.gravite];
    if (a.retenu && gravitesVues.some((g) => GRAVITES_ARBITRE.includes(g)) && !preuveValide(a.preuve)) throw new Error(`groupe n° ${a.n} : un groupe grave ou majeur retenu exige une preuve d'au moins ${PREUVE_MIN} caractères, sans emplacement entre chevrons (<…>), comme un groupe écarté : le fichier et la ligne relus, ou la mesure rejouée`);
    // TF-3314 (C15, C16) : l'avis de l'arbitre sur les groupes de la confrontation que ce groupe réunit. Retenir un « infondé » (sans « fondé » à côté) ou écarter un
    // « fondé » contredit l'avis : le désaccord se motive, et un grave écarté contre l'avis remonte au porteur. « Fondé, remède non établi » retenu dit son remède.
    const avisDe = avis ? [a.n, ...a.fusionnes].map((k) => avis.get(k)).filter(Boolean) : [];
    if (avisDe.length) {
      arb.juges++;
      const fonde = avisDe.find((x) => x.jugement === "fonde" || x.jugement === "fonde_remede_non_etabli"), infonde = avisDe.find((x) => x.jugement === "infonde");
      const contredit = a.retenu ? (fonde ? null : infonde || null) : fonde || null;
      if (contredit) {
        const libelle = LIBELLE_JUGEMENT[contredit.jugement], defaut = defautMotif(a.desaccord);
        if (defaut) throw new Error(`groupe n° ${a.n} : la décision (${a.retenu ? "retenu" : "écarté"}) contredit l'avis de l'arbitre (« ${libelle} ») ; desaccord: "<motif>" est attendu, que le journal garde : ${defaut}`);
        arb.motifs.push({ n: a.n, jugement: contredit.jugement, decision: a.retenu ? "retenu" : "ecarte", motif: motifNormal(a.desaccord) });
        if (!a.retenu && gravitesVues.includes("grave")) {
          if (a.remonte !== true) throw new Error(`groupe n° ${a.n} : grave et écarté contre l'avis de l'arbitre (« ${libelle} ») : il remonte au porteur, remonte: true est attendu`);
          arb.graves_contre_avis++;
        }
      }
      if (a.retenu && avisDe.some((x) => x.jugement === "fonde_remede_non_etabli")) {
        if (a.applique === false && a.remede !== null) throw new Error(`groupe n° ${a.n} : remede et applique: false se contredisent : le remède appliqué, ou le constat retenu sans l'appliquer`);
        if (a.applique === false) arb.remedes.sans_application++;
        else if (!preuveValide(a.remede)) throw new Error(`groupe n° ${a.n} : l'arbitre le juge « ${LIBELLE_JUGEMENT.fonde_remede_non_etabli} » ; remede: "<le remède appliqué>" (${PREUVE_MIN} caractères au moins, sans chevrons) ou applique: false (retenu sans l'appliquer) est attendu`);
        else arb.remedes.dits++;
      }
      if (a.avant_avis !== null) { arb.avant_avis++; if (a.avant_avis !== (a.retenu ? "retenu" : "ecarte")) arb.issue_changee++; }
    }
    for (const s of sources) {
      const m = membres[s];
      m.vus++; if (a.retenu) m.retenus++; else m.ecartes++;
      if (sources.length === 1) { m.seuls++; if (a.retenu) m.seuls_retenus++; }
      if (a.annexe) { m.annexe++; if (a.retenu) m.annexe_retenus++; }
    }
    gravites.push({ n: a.n, declaree_tiers: declaree, recomptee: a.gravite, decision: a.retenu ? "retenu" : "ecarte" });
    // TF-3451 : la réserve d'un groupe retenu sort avec lui (trio.mjs clore la garde et la liste à part, pour la restitution) ; le journal n'en garde que le compte.
    rendus.push({ n: a.n, retenu: a.retenu, gravite: a.gravite, declaree_tiers: declaree, annexe: a.annexe, sources, fusionnes: a.fusionnes, ...(a.retenu && a.applique === false ? { applique: false } : {}), ...(a.retenu && a.reserve !== null ? { reserve: a.reserve } : {}) });
  }
  const ligne = { ts: new Date().toISOString(), geste, version_skill: versionSkill(), demande, objet, groupes: fondus.size, retenus, ecartes: fondus.size - retenus, graves_ecartes: gravesEcartes,
    vu_par: vuPar, retenus_par_gravite: retenusParGravite, annexe, par_membre: membres, tiers, tiers_seuls: tiersSeuls,
    fusionnes: rejoints.size, gravites, graves_tiers_ecartes: gravesTiersEcartes, graves_tiers_declasses: gravesTiersDeclasses, graves_remontes: gravesRemontes, tiers_ecartes_prouves: tiersEcartesProuves,
    // TF-3451 (STR-4) : les écarts par motif, les groupes retenus sous réserve et ceux d'entre eux qu'un tiers au moins a vus ; une ligne d'avant ne les porte pas.
    ecartes_par_motif: ecartesParMotif, reserves, tiers_reserves: tiersReserves,
    // TF-3314 (C14, C16) : l'arbitre neuf, dû ou non, son avis ou la dérogation dite (seul motif libre du journal avec ceux des désaccords), et ce que son avis a changé.
    arbitre: { du, groupes_dus: dus.length, avis: !!(du && avis), sans_arbitre: du && !avis ? sansArbitre : null, jugements, juges: arb.juges, desaccords: arb.motifs.length, motifs_desaccord: arb.motifs,
      avant_avis: arb.avant_avis, issue_changee: arb.issue_changee, remedes: arb.remedes, graves_contre_avis: arb.graves_contre_avis } };
  return { ligne, fondus: rendus, livraisonIgnoree };
}

/**
 * Lot 2a du challenge ISTO (STR-1, changement 4) : la ligne de livraison du journal d'arbitrage, que `trio.mjs livrer` écrit après la correction du livrable et le jugement
 * de l'oracle du domaine. Des comptes et des noms courts, jamais un chemin ni un contenu : en relecture, les groupes appliqués (`appliques`), ceux qu'un tiers au moins a vus
 * (`appliques_tiers`) et ceux que la réponse scellée de Claude n'a pas (`appliques_seuls_tiers`) ; en conception et en image, la source de la variante retenue.
 */
export function ligneLivraison({ geste, demande, objet = null, oracle, verdict, appliques, appliques_tiers: tiers, appliques_seuls_tiers: seulsTiers, variante_retenue: variante, classement = null }) {
  return { ts: new Date().toISOString(), type: "livraison", geste, version_skill: versionSkill(), demande, objet, oracle, verdict,
    ...(variante !== undefined ? { variante_retenue: variante } : { appliques, appliques_tiers: tiers, appliques_seuls_tiers: seulsTiers }),
    // Trio25 (STR-2, TF-3315, C17) : en conception, le classement mesuré sur la rubrique scellée (empreinte courte, rang et note de la variante retenue, nombre de variantes notées).
    ...(classement ? { rubrique_empreinte: classement.rubrique_empreinte, variantes_notees: classement.variantes_notees, rang_variante_retenue: classement.rang_variante_retenue, note_variante_retenue: classement.note_variante_retenue } : {}) };
}

/**
 * Trio25 (STR-2, TF-3315, C17) : la rubrique de notation d'une conception, scellée avant le lancement du premier agent. Fichier JSON
 * { echelle: { min, max }, criteres: [{ id, libelle, poids }] } (gabarit : references/rubrique-conception.json). `lireRubrique(chemin)` rend { rubrique } ou { message }.
 * Non jugé : que les critères soient pertinents pour le brief, et que les notes aient été données après le scellement (la date du sceau et celle des notes ne se comparent pas).
 */
export function lireRubrique(chemin) {
  let texte;
  try { texte = readFileSync(chemin, "utf8"); } catch { return { message: `rubrique absente ou illisible (${chemin}) : un fichier JSON de critères, d'échelle et de poids est attendu (gabarit : references/rubrique-conception.json)` }; }
  let r; try { r = JSON.parse(texte.replace(/^\uFEFF/, "")); } catch { return { message: `rubrique illisible (${chemin}) : le fichier n'est pas du JSON (gabarit : references/rubrique-conception.json)` }; }
  if (!r || typeof r !== "object" || Array.isArray(r)) return { message: `rubrique invalide (${chemin}) : un objet { echelle, criteres } est attendu` };
  const e = r.echelle;
  if (!e || !Number.isInteger(e.min) || !Number.isInteger(e.max) || e.min >= e.max || e.max - e.min > 100) return { message: `rubrique invalide (${chemin}) : echelle { min, max } attendue, deux entiers, min < max (par exemple 1 et 5)` };
  const c = r.criteres;
  if (!Array.isArray(c) || c.length < 2 || c.length > 12) return { message: `rubrique invalide (${chemin}) : criteres attend de 2 à 12 critères { id, libelle, poids }` };
  const ids = new Set();
  for (const x of c) {
    if (!x || typeof x !== "object") return { message: `rubrique invalide (${chemin}) : un critère n'est pas un objet { id, libelle, poids }` };
    if (typeof x.id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(x.id)) return { message: `rubrique invalide (${chemin}) : l'id d'un critère s'écrit en minuscules, chiffres, _ et - (32 caractères au plus)` };
    if (ids.has(x.id)) return { message: `rubrique invalide (${chemin}) : le critère « ${x.id} » est donné deux fois` };
    ids.add(x.id);
    if (typeof x.libelle !== "string" || x.libelle.trim().length < 3 || x.libelle.length > 200 || /<[^>]*>/.test(x.libelle)) return { message: `rubrique invalide (${chemin}) : le critère « ${x.id} » porte un libellé absent, trop long ou resté entre chevrons` };
    if (typeof x.poids !== "number" || !Number.isFinite(x.poids) || x.poids <= 0 || x.poids > 100) return { message: `rubrique invalide (${chemin}) : le critère « ${x.id} » porte un poids qui n'est pas un nombre de 0 (exclu) à 100` };
  }
  return { rubrique: { echelle: { min: e.min, max: e.max }, criteres: c.map((x) => ({ id: x.id, libelle: x.libelle, poids: x.poids })) } };
}
/**
 * Trio25 (C17) : le sceau d'une rubrique, du même modèle que celui de la réponse de Claude (`reponse_claude` : { chemin, empreinte SHA-256 du contenu, scelle_le } dans
 * trio-etat.json). Rend { rubrique, sceau } quand le fichier scellé est présent, inchangé et valide, sinon { message } qui dit pourquoi (absent, modifié, invalide).
 */
export function verifierSceauRubrique(sceau) {
  if (!sceau || typeof sceau.chemin !== "string" || typeof sceau.empreinte !== "string") return { message: "l'état du Trio ne garde aucune rubrique scellée : la conception a été lancée sans --rubrique (trio.mjs concevoir l'exige depuis le lot trio25), son classement ne vaut pas mesure ; relancer la conception avec --rubrique <fichier>" };
  if (!existsSync(sceau.chemin)) return { message: `la rubrique scellée est absente (${sceau.chemin}) : scellée le ${sceau.scelle_le} avant le lancement des agents, elle se retrouve telle quelle ou la conception se relance avec une rubrique neuve` };
  const relevee = createHash("sha256").update(readFileSync(sceau.chemin)).digest("hex");
  if (relevee !== sceau.empreinte) return { message: `la rubrique (${sceau.chemin}) a changé depuis son scellement du ${sceau.scelle_le} : empreinte gardée ${sceau.empreinte.slice(0, 12)}…, relevée ${relevee.slice(0, 12)}…. Une rubrique écrite ou corrigée après le lancement des agents n'est pas figée avant de voir les variantes : Claude reprend la rubrique scellée, ou relance la conception avec une rubrique neuve` };
  const l = lireRubrique(sceau.chemin);
  if (l.message) return { message: l.message };
  return { rubrique: l.rubrique, sceau: { scelle_le: sceau.scelle_le, empreinte: sceau.empreinte.slice(0, 12) } };
}
/**
 * Trio25 (C17) : les notes d'une conception, { lettre: { critère: note } }, sur les critères de la rubrique scellée et eux seuls. Rend { message } (critère hors rubrique ou
 * manquant, variante sans note ou inconnue, note hors échelle) ou { scores: { lettre: note pondérée }, classement: [lettres du meilleur au moins bon], rangs: { lettre: rang } }
 * (rang d'un ex æquo : le meilleur). La note pondérée est la somme des notes × poids ÷ somme des poids, arrondie au centième.
 */
export function noterVariantes(rubrique, notes, lettres) {
  if (!notes || typeof notes !== "object" || Array.isArray(notes)) return { message: "notes : un objet { lettre: { critère: note } } est attendu, une entrée par variante présentée" };
  const ids = rubrique.criteres.map((c) => c.id), { min, max } = rubrique.echelle;
  const inconnues = Object.keys(notes).filter((k) => !lettres.includes(k));
  if (inconnues.length) return { message: `notes : variante(s) inconnue(s) ${inconnues.join(", ")} ; les variantes présentées sont ${lettres.join(", ")}` };
  const scores = {};
  for (const l of lettres) {
    const n = notes[l];
    if (!n || typeof n !== "object" || Array.isArray(n)) return { message: `notes : la variante ${l} n'a pas de note ; chaque variante présentée est notée sur les critères de la rubrique scellée (${ids.join(", ")})` };
    const hors = Object.keys(n).filter((k) => !ids.includes(k));
    if (hors.length) return { message: `notes : la variante ${l} est notée sur ${hors.map((k) => `« ${k} »`).join(", ")}, hors de la rubrique scellée : les notes se donnent sur ses critères (${ids.join(", ")}), pas sur d'autres` };
    const manquants = ids.filter((k) => !(k in n));
    if (manquants.length) return { message: `notes : la variante ${l} n'est pas notée sur ${manquants.map((k) => `« ${k} »`).join(", ")}, critère(s) de la rubrique scellée : toutes les variantes se notent sur tous les critères` };
    const faux = ids.filter((k) => typeof n[k] !== "number" || !Number.isFinite(n[k]) || n[k] < min || n[k] > max);
    if (faux.length) return { message: `notes : la variante ${l} porte une note hors de l'échelle de la rubrique (${min} à ${max}) ou qui n'est pas un nombre, sur ${faux.map((k) => `« ${k} »`).join(", ")}` };
    const poids = rubrique.criteres.reduce((s, c) => s + c.poids, 0);
    scores[l] = Math.round((100 * rubrique.criteres.reduce((s, c) => s + n[c.id] * c.poids, 0)) / poids) / 100;
  }
  const classement = [...lettres].sort((a, b) => scores[b] - scores[a] || a.localeCompare(b));
  const rangs = Object.fromEntries(lettres.map((l) => [l, 1 + lettres.filter((x) => scores[x] > scores[l]).length]));
  return { scores, classement, rangs };
}
/** trio25 (C5, STR-3) : la ligne d'abandon du journal d'arbitrage, que `trio.mjs abandonner` écrit : un motif de MOTIFS_ABANDON et sa note (null sans elle), jamais un chemin. */
export function ligneAbandon({ geste, demande, objet = null, motif, note = null }) {
  return { ts: new Date().toISOString(), type: "abandon", geste, version_skill: versionSkill(), demande, objet, motif, note };
}
/** Lot 2a : une ligne ajoutée au journal d'arbitrage ; rend { journal } (chemin écrit, ou null quand AGENT_TIERS_JOURNAL=0 le coupe, avec `motif`), ou { echec, motif }. */
export function ajouterAuJournalArbitrage(ligne) {
  if (process.env.AGENT_TIERS_JOURNAL === "0") return { journal: null, motif: "journal coupé par AGENT_TIERS_JOURNAL=0 : rien n'est écrit" };
  const journal = fichierArbitrage();
  try { mkdirSync(dossierUtilisateur(), { recursive: true }); appendFileSync(journal, JSON.stringify(ligne) + "\n"); return { journal }; }
  catch (e) { return { journal: null, echec: true, motif: `journal d'arbitrage inaccessible (${journal}, ${e && (e.code || e.message) || "erreur"}) : rien n'est écrit ; la même commande se rejoue telle quelle une fois le journal accessible` }; }
}

/** Le bilan d'un journal d'arbitrage, par geste puis par membre ; une ligne illisible se compte, elle ne s'agrège pas. */
export function bilanArbitrage(lignes) {
  const parGeste = {};
  let ignorees = 0, livraisons = 0, abandons = 0, phases = 0;
  for (const l of lignes) {
    // Lot 2a (changement 4) : une ligne de livraison n'est pas une clôture ; elle se compte à part, jamais parmi les lignes ignorées. trio25 (C5) : une ligne d'abandon de même.
    if (l && typeof l === "object" && l.type === "livraison") { livraisons++; continue; }
    if (l && typeof l === "object" && l.type === "abandon") { abandons++; continue; }
    // Lot trio-phases : une ligne de phase (`type: "phase"`, écrite par trio.mjs phases) de même ; trio.mjs bilan les détaille (bilanPhases de phases.mjs).
    if (l && typeof l === "object" && l.type === "phase") { phases++; continue; }
    if (!l || typeof l !== "object" || !GESTES_JOURNAL.includes(l.geste) || !l.par_membre || typeof l.par_membre !== "object") { ignorees++; continue; }
    const b = parGeste[l.geste] || (parGeste[l.geste] = { demandes: 0, groupes: 0, retenus: 0, ecartes: 0, graves_ecartes: 0, retenus_par_gravite: compteGraviteVide(), annexe: { groupes: 0, retenus: 0 }, par_membre: {} });
    const nombre = (x) => (Number.isFinite(x) ? x : 0);
    b.demandes++; b.groupes += nombre(l.groupes); b.retenus += nombre(l.retenus); b.ecartes += nombre(l.ecartes); b.graves_ecartes += nombre(l.graves_ecartes);
    for (const k of Object.keys(b.retenus_par_gravite)) b.retenus_par_gravite[k] += nombre(l.retenus_par_gravite && l.retenus_par_gravite[k]);
    b.annexe.groupes += nombre(l.annexe && l.annexe.groupes); b.annexe.retenus += nombre(l.annexe && l.annexe.retenus);
    for (const [s, c] of Object.entries(l.par_membre)) {
      const m = b.par_membre[s] || (b.par_membre[s] = { ...compteMembre(), demandes: 0 });
      m.demandes++;
      for (const k of Object.keys(compteMembre())) m[k] += nombre(c && c[k]);
    }
  }
  for (const b of Object.values(parGeste)) for (const m of Object.values(b.par_membre)) m.part_retenue = m.vus ? Math.round((100 * m.retenus) / m.vus) / 100 : null;
  return { lignes: lignes.length - ignorees - livraisons - abandons - phases, ignorees, livraisons, abandons, phases, par_geste: parGeste };
}

/**
 * Lot 1 du challenge ISTO (1.20.0), aligné sur la cascade au lot 2a (STR-1 à STR-5, changement 5) : les indicateurs des stratégies STR-1 à STR-4 de
 * references/CASCADE.json, sous les noms de la cascade, lus dans le journal des gestes (`gestes`) et le journal d'arbitrage (`arbitrages`) ; STR-5 se lit dans les
 * revues (`non_mesure`). Chaque indicateur rend { numerateur, denominateur, valeur, source } ; sans ligne, `valeur` null et un `motif`, jamais une erreur.
 * Filtres : `objet` (une valeur de OBJETS_JOURNAL ; une ligne sans objet se lit non_dit), `depuis` et `jusqua` (AAAA-MM-JJ, de minuit à minuit à l'heure du poste, bornes
 * comprises), `version` (x.y.z : les seules lignes que cette version du skill a écrites, `version_skill`) ; `jusqua` et `version` rejouent les indicateurs avant et
 * après une évolution (STR-5). `journaux.lignes_non_dit` compte les lignes de la période sans objet dit, quel que soit --objet, et `avertissements` le dit. Trio-25 (C3) :
 * `journaux.gestes_hors_parcours` compte de même les gestes dont la ligne dit `parcours: "hors parcours"` (appel direct du lanceur), et `avertissements` le dit ; une ligne d'avant
 * Trio-25, sans `parcours`, n'y entre pas.
 * - STR-1 : apport_livre = demandes closes dont la dernière livraison (`type: "livraison"`, trio.mjs livrer) porte appliques_seuls_tiers > 0 et le verdict PASS ÷ demandes
 *   closes ; apport_propre = demandes closes dont un groupe vu par les seuls tiers est retenu ÷ demandes closes aux comptes des tiers (lignes de la 1.20.0 et après).
 * - STR-2 : par demande et agent, le dernier essai d'un geste lancé (PASS, PARTIEL ou FAIL ; une ligne sans demande compte seule). conception_utilisable = conceptions au
 *   compte atteint (livrables_livres ≥ livrables_attendus, ou un livrable au moins sans compte attendu) et aux oracles de design en PASS ÷ conceptions lancées ; une
 *   ligne sans oracles_design (avant le lot 2a) ne se juge pas (`journaux.conceptions_non_jugees`). variante_tiers_retenue = livraisons de concevoir et d'image (la
 *   dernière par demande) dont la variante retenue vient d'un tiers ÷ ces livraisons. image_aboutie = images PASS ou PARTIEL avec un fichier écrit ÷ images lancées.
 * - STR-3 : cloture = demandes relire closes ÷ demandes relire où un agent a rendu PASS ou PARTIEL (son dernier essai) ; arbitrables = ces demandes ÷ demandes relire
 *   lancées ; livraison = demandes relire closes livrées ÷ demandes relire closes ; duree_mediane_s par geste, sur les seules demandes abouties (un agent en PASS ou
 *   PARTIEL à son dernier essai, avec un fichier écrit en concevoir et en image) : par demande, la plus longue somme des duree_s d'un agent, puis la médiane.
 *   trio25 (levier L2 de l'étude 20261222c du pilot, TF-3311) : abandon = demandes relire au retour arbitrable abandonnées (trio.mjs abandonner) et jamais closes ÷ ces demandes,
 *   par motif (`par_motif`) ; ni_close_ni_abandonnee = celles sans clôture ni abandon, lancées depuis JOURS_OUVERTE jours ou plus, ÷ ces demandes, avec `ouvertes` (les plus
 *   récentes, qui bloquent une demande neuve du porteur) ; clôtures, abandons, ni closes ni abandonnées et ouvertes font le compte des demandes au retour arbitrable (option
 *   `maintenant`, la date de référence, Date.now() par défaut). duree_arbitrage_mediane_s, delai_cloture_median_s et delai_correction_median_s : les médianes des délais que clore
 *   et livrer écrivent au journal d'arbitrage, sur les seules lignes qui les portent.
 * - STR-4 : ecart_tiers = groupes vus par un tiers et écartés ÷ groupes vus par un tiers ; ecart_claude = groupes vus par Claude seul et écartés ÷ groupes vus par
 *   Claude seul ; ecarts_sans_preuve = groupes vus par un tiers, écartés sans preuve ÷ écartés, sur les lignes du lot 2a (0 par construction : la clôture refuse un
 *   écart sans preuve ; une ligne d'avant ne porte pas tiers_ecartes_prouves, `journaux.arbitrage_sans_preuves`) ; graves_remontes = graves déclarés par un tiers,
 *   écartés ou déclassés, remontés au porteur ÷ (graves_tiers_ecartes + graves_tiers_declasses), sur les lignes du lot 2a. TF-3314, sur les lignes qui portent le bloc
 *   arbitre : desaccords_arbitre = groupes jugés par l'arbitre neuf et décidés contre son avis ÷ groupes jugés ; arbitre_change_issue = groupes jugés dont la décision a
 *   changé après l'avis ÷ groupes jugés qui disent la décision d'avant (avant_avis) ; sans_arbitre = demandes closes par dérogation dite ÷ demandes où l'arbitre était dû.
 *   TF-3451, sur les lignes qui portent ses comptes : retenus_sous_reserve = groupes retenus sous réserve ÷ groupes retenus ; ecartes_par_motif = les écarts par motif
 *   (valeur {dementi, hors_consigne}, dénominateur : les groupes écartés de ces lignes) ; une ligne d'avant se compte dans journaux.arbitrage_avant_reserves.
 * Une demande close une seconde fois ne compte qu'une fois : sa dernière ligne d'arbitrage l'emporte ; de même pour sa livraison. Les demandes du Trio sont celles de
 * relire, concevoir et image ; une transcription (Gemini seul) n'en est pas une. Non jugé : une demande close dont les gestes ne sont pas au journal (journal coupé),
 * une demande lancée par une version et close par une autre (--version les sépare), que le livrable ait pris les groupes que la livraison déclare.
 */
export function bilanStrategies(gestes, arbitrages, { objet = null, depuis = null, jusqua = null, version = null, maintenant = Date.now() } = {}) {
  const borne = depuis ? Date.parse(`${depuis}T00:00:00`) : null;
  // Lot 2a (changement 5) : --jusqua garde le jour donné entier (jusqu'au minuit suivant, à l'heure du poste) ; --version, les lignes de cette version seule.
  const fin = jusqua ? (() => { const d = new Date(`${jusqua}T00:00:00`); d.setDate(d.getDate() + 1); return d.getTime(); })() : null;
  // Lot 2a (changement 6) : une ligne sans objet, ou d'un objet inconnu, se lit non_dit ; --objet non_dit la retient, tout autre objet l'écarte.
  const objetDe = (l) => (OBJETS.includes(l.objet) ? l.objet : OBJET_NON_DIT);
  const dansLaPeriode = (l) => l !== null && typeof l === "object" && !Array.isArray(l) && (borne === null || Date.parse(l.ts) >= borne) && (fin === null || Date.parse(l.ts) < fin)
    && (version === null || l.version_skill === version);
  const garde = (l) => dansLaPeriode(l) && (!objet || objetDe(l) === objet);
  // Lot trio-critique (STR-3) : une relecture lancée par le temps de critique d'une chaîne de phases (`temps: "critique"` et `chaine` sur la ligne) est une critique croisée,
  // close par la consolidation de sa phase, pas une relecture à arbitrer : elle sort de toutes les populations (relectures, clôture, abandon, ouvertes, durées) et se compte à
  // part (journaux.critiques_de_phase). Sans la marque, une critique du porteur resterait ouverte et ferait refuser la demande neuve suivante du porteur.
  const deCritique = (l) => l.geste === "relire" && l.temps === "critique" && typeof l.chaine === "string" && /^[0-9a-f]{12}$/.test(l.chaine);
  const G = gestes.filter((l) => garde(l) && GESTES_JOURNAL.includes(l.geste) && !deCritique(l));
  const critiquesDePhase = gestes.filter((l) => garde(l) && GESTES_JOURNAL.includes(l.geste) && deCritique(l)).length;
  // Les lignes de la période dont l'objet n'est pas dit, quel que soit le filtre --objet : le bilan les compte et avertit (elles peuvent porter le travail du porteur).
  const nonDit = { gestes: gestes.filter((l) => dansLaPeriode(l) && GESTES_JOURNAL.includes(l.geste) && objetDe(l) === OBJET_NON_DIT).length,
    arbitrage: arbitrages.filter((l) => dansLaPeriode(l) && GESTES_JOURNAL.includes(l.geste) && objetDe(l) === OBJET_NON_DIT).length };
  // Trio-25 (C3, STR-3) : les gestes de la période lancés hors parcours (appel direct du lanceur, sans trio.mjs), quel que soit --objet : ils échappent à la confrontation et à la clôture.
  // Une ligne d'avant Trio-25 ne porte pas `parcours` : elle ne compte pas ici.
  const horsParcours = gestes.filter((l) => dansLaPeriode(l) && GESTES_JOURNAL.includes(l.geste) && l.parcours === "hors parcours").length;
  // Les clôtures (lignes d'arbitrage, la dernière par demande) et les livraisons (lot 2a, changement 4 : `type: "livraison"`, la dernière par demande).
  const parDemande = new Map(), sansDemande = [], livraisons = new Map();
  for (const l of arbitrages.filter((x) => garde(x) && GESTES_JOURNAL.includes(x.geste))) {
    if (l.type === "livraison") { if (typeof l.demande === "string" && l.demande) livraisons.set(l.demande, l); continue; }
    if (l.type !== undefined || !l.par_membre || typeof l.par_membre !== "object") continue;
    if (typeof l.demande === "string" && l.demande) parDemande.set(l.demande, l); else sansDemande.push(l);
  }
  const A = [...parDemande.values(), ...sansDemande];
  const nombre = (x) => (Number.isFinite(x) ? x : 0);
  const indicateur = (numerateur, denominateur, source, motif) => (denominateur
    ? { numerateur, denominateur, valeur: Math.round((100 * numerateur) / denominateur) / 100, source }
    : { numerateur, denominateur, valeur: null, source, motif });
  const lance = (l) => ["PASS", "PARTIEL", "FAIL"].includes(l.verdict);
  /** Par demande, le dernier essai de chaque agent d'un geste lancé : Map demande → Map agent → ligne ; une ligne sans demande forme sa propre demande (`sans_demande`). */
  const derniersEssais = (geste) => {
    const m = new Map();
    G.forEach((l, i) => {
      if (l.geste !== geste || !lance(l)) return;
      const avecDemande = typeof l.demande === "string" && !!l.demande, cle = avecDemande ? l.demande : `\u0000ligne-${i}`;
      const d = m.get(cle) || Object.assign(new Map(), { sans_demande: !avecDemande }), agent = typeof l.agent === "string" ? l.agent : "?";
      if (!d.has(agent) || nombre(l.essai) >= nombre(d.get(agent).essai)) d.set(agent, l);
      m.set(cle, d);
    });
    return m;
  };
  const sansClose = "aucune demande close au journal d'arbitrage (trio.mjs clore)";
  // STR-1 : l'apport propre des tiers (un constat que les seuls tiers ont vu, retenu) et ce que le livrable remis en a pris (livraison avec un groupe des seuls tiers, oracle PASS).
  const avecTiers = A.filter((l) => l.tiers && typeof l.tiers === "object" && l.tiers_seuls && typeof l.tiers_seuls === "object");
  const apportLivre = indicateur([...parDemande.keys()].filter((d) => { const v = livraisons.get(d); return v && v.geste === "relire" && nombre(v.appliques_seuls_tiers) > 0 && v.verdict === "PASS"; }).length, A.length,
    "journal d'arbitrage : demandes closes dont la dernière livraison (trio.mjs livrer) porte appliques_seuls_tiers > 0 et le verdict PASS / demandes closes", sansClose);
  const apportPropre = indicateur(avecTiers.filter((l) => nombre(l.tiers_seuls.retenus) > 0).length, avecTiers.length,
    "journal d'arbitrage : demandes closes dont un groupe vu par les seuls tiers est retenu (tiers_seuls.retenus > 0) / demandes closes aux comptes des tiers", sansClose);
  // STR-2 : des variantes utilisables, au compte attendu et jugées par les oracles de design ; la variante d'un tiers retenue ; une image rendue.
  // Lot trio-phases (suite STR-2) : une conception lancée par une chaîne de phases (`chaine` sur la ligne, posée par trio.mjs phases) est une production de phase, un texte
  // le plus souvent, pas une variante de design : elle sort de la population, numérateur et dénominateur, et se compte à part (ecartees_phases). Le seul SANS_OBJET ne
  // l'écarte jamais : une conception de design sans page, hors phases, compte comme avant.
  const deChaine = (l) => typeof l.chaine === "string" && /^[0-9a-f]{12}$/.test(l.chaine);
  const toutesConceptions = [...derniersEssais("concevoir").values()].flatMap((d) => [...d.values()]);
  const conceptions = toutesConceptions.filter((l) => !deChaine(l)), conceptionsDePhase = toutesConceptions.length - conceptions.length;
  const jugees = conceptions.filter((l) => typeof l.oracles_design === "string");
  const compteAtteint = (l) => (l.livrables_attendus === null || l.livrables_attendus === undefined ? nombre(l.livrables_livres) > 0 : nombre(l.livrables_attendus) > 0 && nombre(l.livrables_livres) >= nombre(l.livrables_attendus));
  const conceptionUtilisable = { ...indicateur(jugees.filter((l) => compteAtteint(l) && l.oracles_design === "PASS").length, jugees.length,
    "journal des gestes : par demande et agent, dernier essai de concevoir lancé au compte atteint (livrables_livres ≥ livrables_attendus) et aux oracles de design en PASS / ces derniers essais (avec oracles_design, lot 2a), hors des conceptions lancées par une chaîne de phases (chaine sur la ligne), comptées dans ecartees_phases",
    "aucune conception lancée au journal des gestes avec son compte et le verdict des oracles de design (lot 2a), hors des chaînes de phases"), ecartees_phases: conceptionsDePhase };
  const aVariante = [...livraisons.values()].filter((l) => ["concevoir", "image"].includes(l.geste) && SOURCES.includes(l.variante_retenue));
  const varianteTiersRetenue = indicateur(aVariante.filter((l) => l.variante_retenue !== "claude").length, aVariante.length,
    "journal d'arbitrage : livraisons de concevoir et d'image (trio.mjs livrer --variante, la dernière par demande) dont la variante retenue vient d'un tiers / ces livraisons", "aucune variante retenue au journal d'arbitrage (trio.mjs livrer --variante)");
  const images = [...derniersEssais("image").values()].flatMap((d) => [...d.values()]);
  const imageAboutie = indicateur(images.filter((l) => l.verdict !== "FAIL" && nombre(l.fichiers_ecrits) > 0).length, images.length,
    "journal des gestes : par demande et agent, dernier essai d'image lancé, PASS ou PARTIEL avec au moins un fichier écrit / ces derniers essais", "aucun geste image lancé au journal des gestes");
  // STR-3 : une demande de relecture se clôt-elle, est-elle livrée, et en combien de temps d'agent ? Une demande est lancée quand un agent au moins l'a reçue ; elle est
  // arbitrable quand le dernier essai d'un agent rend PASS ou PARTIEL (la clôture ne se joue que là, changement 7).
  const relectures = [...derniersEssais("relire").entries()].filter(([, d]) => !d.sans_demande);
  const arbitrablesR = relectures.filter(([, d]) => [...d.values()].some((l) => ["PASS", "PARTIEL"].includes(l.verdict))).map(([k]) => k);
  const sansRelire = "aucune demande relire du Trio (identifiant de demande posé par trio.mjs) au journal des gestes";
  const cloture = indicateur(arbitrablesR.filter((d) => parDemande.has(d)).length, arbitrablesR.length,
    "demandes relire du journal des gestes au retour arbitrable qui ont une ligne au journal d'arbitrage / demandes relire où le dernier essai d'un agent rend PASS ou PARTIEL", sansRelire);
  const arbitrables = indicateur(arbitrablesR.length, relectures.length, "journal des gestes : demandes relire où le dernier essai d'un agent rend PASS ou PARTIEL / demandes relire lancées (un agent en PASS, PARTIEL ou FAIL)", sansRelire);
  const closesR = [...parDemande.entries()].filter(([, l]) => l.geste === "relire").map(([d]) => d);
  const livraison = indicateur(closesR.filter((d) => livraisons.has(d)).length, closesR.length, "journal d'arbitrage : demandes relire closes avec une ligne de livraison (trio.mjs livrer) / demandes relire closes", "aucune demande relire close au journal d'arbitrage (trio.mjs clore)");
  const medianes = {}, nombres = {};
  for (const g of ["relire", "concevoir", "image"]) {
    const sommes = new Map();
    for (const l of G) {
      if (l.geste !== g || typeof l.demande !== "string" || !l.demande || !lance(l)) continue;
      const d = sommes.get(l.demande) || new Map(), cle = typeof l.agent === "string" ? l.agent : "?";
      d.set(cle, (d.get(cle) || 0) + nombre(l.duree_s));
      sommes.set(l.demande, d);
    }
    const derniers = derniersEssais(g);
    const aboutie = (demande) => [...(derniers.get(demande) || new Map()).values()].some((l) => ["PASS", "PARTIEL"].includes(l.verdict) && (g === "relire" || nombre(l.fichiers_ecrits) > 0));
    const durees = [...sommes.entries()].filter(([d]) => aboutie(d)).map(([, d]) => Math.max(...d.values())).sort((x, y) => x - y);
    nombres[g] = durees.length;
    medianes[g] = durees.length ? (durees.length % 2 ? durees[(durees.length - 1) / 2] : (durees[durees.length / 2 - 1] + durees[durees.length / 2]) / 2) : null;
  }
  const avecDurees = Object.values(nombres).some((n) => n > 0);
  const dureeMediane = { numerateur: null, denominateur: nombres, valeur: avecDurees ? medianes : null,
    source: "journal des gestes : par geste (relire, concevoir, image), sur les seules demandes abouties (un agent en PASS ou PARTIEL à son dernier essai, un fichier écrit en concevoir et en image), par demande la plus longue somme des duree_s d'un agent, puis la médiane, en secondes",
    ...(avecDurees ? {} : { motif: "aucune demande aboutie du Trio (relire, concevoir, image, identifiant de demande posé par trio.mjs) au journal des gestes" }) };
  // STR-4 : Claude écarte-t-il sans preuve les constats des tiers, et leurs graves ? Écarte-t-il aussi les siens (le biais de l'auteur se lit à côté) ?
  const somme = (k) => avecTiers.reduce((s, l) => s + nombre(l.tiers[k]), 0);
  const ecartTiers = indicateur(somme("ecartes"), somme("groupes"), "journal d'arbitrage : groupes vus par un tiers au moins et écartés / groupes vus par un tiers au moins (tiers)", "aucun constat des tiers arbitré au journal d'arbitrage");
  const deClaude = A.filter((l) => l.par_membre.claude && typeof l.par_membre.claude === "object");
  const propres = deClaude.reduce((s, l) => s + nombre(l.par_membre.claude.seuls), 0);
  const ecartClaude = indicateur(propres - deClaude.reduce((s, l) => s + nombre(l.par_membre.claude.seuls_retenus), 0), propres,
    "journal d'arbitrage : groupes vus par Claude seul et écartés / groupes vus par Claude seul (par_membre.claude : seuls moins seuls_retenus, sur seuls)", "aucun constat propre à Claude arbitré au journal d'arbitrage");
  const avecPreuves = avecTiers.filter((l) => Number.isFinite(l.tiers_ecartes_prouves));
  const ecartesLot2a = avecPreuves.reduce((s, l) => s + nombre(l.tiers.ecartes), 0);
  const ecartsSansPreuve = indicateur(ecartesLot2a - avecPreuves.reduce((s, l) => s + Math.min(nombre(l.tiers_ecartes_prouves), nombre(l.tiers.ecartes)), 0), ecartesLot2a,
    "journal d'arbitrage, lignes du lot 2a : groupes vus par un tiers et écartés sans preuve / groupes vus par un tiers et écartés (tiers.ecartes moins tiers_ecartes_prouves) ; 0 par construction, la clôture refusant un écart sans preuve",
    "aucun constat des tiers écarté au journal d'arbitrage depuis le lot 2a (une ligne d'avant ne dit pas ses preuves)");
  const avecGraves = A.filter((l) => Number.isFinite(l.graves_tiers_ecartes) || Number.isFinite(l.graves_tiers_declasses));
  const gravesRemontes = indicateur(avecGraves.reduce((s, l) => s + nombre(l.graves_remontes), 0), avecGraves.reduce((s, l) => s + nombre(l.graves_tiers_ecartes) + nombre(l.graves_tiers_declasses), 0),
    "journal d'arbitrage, lignes du lot 2a : graves déclarés par un tiers, écartés ou déclassés par Claude, et remontés au porteur (graves_remontes) / graves_tiers_ecartes + graves_tiers_declasses",
    "aucun grave d'un tiers écarté ni déclassé au journal d'arbitrage depuis le lot 2a");
  // trio25 (levier L2 de l'étude 20261222c du pilot, TF-3311, STR-3 ; C4, C6) : le sort de chaque relecture au retour arbitrable. Close (une ligne de clôture), sinon abandonnée
  // avec un motif (une ligne d'abandon), sinon ouverte tant que son lancement date de moins de JOURS_OUVERTE jours (elle bloque une demande neuve du porteur : relecturesOuvertes),
  // puis « ni close ni abandonnée ». Clôture et abandon se reconnaissent à leur demande, quel que soit l'objet de leur ligne ; le lancement d'une demande est le plus tôt de ses
  // gestes (ts moins duree_s) ; la référence est `maintenant`, ou la fin de --jusqua quand elle est passée.
  const reference = fin === null ? maintenant : Math.min(maintenant, fin);
  const parId = (type) => {
    const m = new Map();
    for (const l of arbitrages) if (dansLaPeriode(l) && GESTES_JOURNAL.includes(l.geste) && typeof l.demande === "string" && l.demande
      && (type === null ? l.type === undefined && l.par_membre && typeof l.par_membre === "object" : l.type === type)) m.set(l.demande, l);
    return m;
  };
  const closes = parId(null), abandons = parId("abandon"), lancement = new Map();
  for (const l of G) {
    if (l.geste !== "relire" || typeof l.demande !== "string" || !l.demande) continue;
    const t = Date.parse(l.ts) - 1000 * nombre(l.duree_s);
    if (Number.isFinite(t) && (!lancement.has(l.demande) || t < lancement.get(l.demande))) lancement.set(l.demande, t);
  }
  const sorts = arbitrablesR.map((demande) => {
    const t = lancement.has(demande) ? lancement.get(demande) : null;
    const sort = closes.has(demande) ? "close" : abandons.has(demande) ? "abandonnee" : t !== null && reference - t < JOURS_OUVERTE * 86400000 ? "ouverte" : "ni_close_ni_abandonnee";
    return { demande, sort, lancee_le: t === null ? null : new Date(t).toISOString(), motif: sort === "abandonnee" ? abandons.get(demande).motif : null };
  });
  const nSort = (s) => sorts.filter((x) => x.sort === s).length, parMotif = {};
  for (const x of sorts) if (x.sort === "abandonnee") parMotif[x.motif] = (parMotif[x.motif] || 0) + 1;
  const abandon = { ...indicateur(nSort("abandonnee"), arbitrablesR.length, "journaux des gestes et d'arbitrage : demandes relire au retour arbitrable abandonnées avec un motif (trio.mjs abandonner) et jamais closes / demandes relire au retour arbitrable ; par_motif les compte par motif", sansRelire), par_motif: parMotif };
  const niCloseNiAbandonnee = { ...indicateur(nSort("ni_close_ni_abandonnee"), arbitrablesR.length, `journaux des gestes et d'arbitrage : demandes relire au retour arbitrable sans clôture ni abandon, lancées depuis ${JOURS_OUVERTE} jours ou plus / demandes relire au retour arbitrable ; ouvertes liste celles de moins de ${JOURS_OUVERTE} jours, qui bloquent une demande neuve du porteur`, sansRelire),
    jours: JOURS_OUVERTE, ouvertes: sorts.filter((x) => x.sort === "ouverte").map(({ demande, lancee_le }) => ({ demande, lancee_le })) };
  // trio25 (C8) : les médianes des délais que clore et livrer écrivent au journal d'arbitrage, sur les seules lignes qui les portent (une ligne d'avant trio25 n'en porte pas).
  const mediane = (xs) => { const s = [...xs].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  const delai = (lignes, cle, source) => {
    const xs = lignes.map((l) => l[cle]).filter((x) => Number.isFinite(x));
    return { numerateur: null, denominateur: xs.length, valeur: xs.length ? mediane(xs) : null, source, ...(xs.length ? {} : { motif: `aucune ligne relire du journal d'arbitrage ne porte ${cle} (écrit depuis trio25 ; une ligne d'avant n'en porte pas)` }) };
  };
  const closesRelire = A.filter((l) => l.geste === "relire"), livreesRelire = [...livraisons.values()].filter((l) => l.geste === "relire");
  const dureeArbitrage = delai(closesRelire, "duree_arbitrage_s", "journal d'arbitrage : médiane de duree_arbitrage_s, du retour des tiers à la clôture (trio.mjs clore), sur la dernière clôture de chaque demande relire, en secondes");
  const delaiCloture = delai(closesRelire, "delai_cloture_s", "journal d'arbitrage : médiane de delai_cloture_s, du lancement de la demande à sa clôture (trio.mjs clore), sur la dernière clôture de chaque demande relire, en secondes");
  const delaiCorrection = delai(livreesRelire, "delai_correction_s", "journal d'arbitrage : médiane de delai_correction_s, de la clôture à la livraison (trio.mjs livrer), sur la dernière livraison de chaque demande relire, en secondes");
  // TF-3314 (C14, C16) : l'arbitre neuf, sur les lignes qui portent le bloc arbitre ; une ligne d'avant ne compte dans aucun dénominateur (journaux.arbitrage_avant_arbitre_neuf).
  const avecArbitre = A.filter((l) => l.arbitre && typeof l.arbitre === "object" && typeof l.arbitre.du === "boolean");
  const dues = avecArbitre.filter((l) => l.arbitre.du), avisLus = dues.filter((l) => l.arbitre.avis === true);
  const sommeArbitre = (liste, k) => liste.reduce((s, l) => s + nombre(l.arbitre[k]), 0);
  const desaccordsArbitre = indicateur(sommeArbitre(avisLus, "desaccords"), sommeArbitre(avisLus, "juges"),
    "journal d'arbitrage, lignes de l'arbitre neuf : groupes jugés dont la décision de Claude contredit l'avis, chacun motivé (arbitre.desaccords) / groupes jugés par l'arbitre (arbitre.juges)", "aucun avis de l'arbitre neuf au journal d'arbitrage");
  const arbitreChangeIssue = indicateur(sommeArbitre(avisLus, "issue_changee"), sommeArbitre(avisLus, "avant_avis"),
    "journal d'arbitrage, lignes de l'arbitre neuf : groupes jugés dont la décision finale diffère de celle que Claude a écrite avant de lire l'avis (arbitre.issue_changee) / groupes jugés qui disent cette décision (arbitre.avant_avis)",
    "aucun groupe jugé par l'arbitre neuf ne dit la décision d'avant l'avis (avant_avis)");
  const sansArbitre = indicateur(dues.filter((l) => typeof l.arbitre.sans_arbitre === "string").length, dues.length,
    "journal d'arbitrage, lignes de l'arbitre neuf : demandes closes sans avis, par dérogation dite (--sans-arbitre) / demandes closes où l'arbitre était dû (un groupe grave ou majeur au tableau)", "aucune demande close où l'arbitre neuf était dû");
  // TF-3451 (STR-4) : la règle du démenti, sur les lignes qui portent ses comptes ; une ligne d'avant n'entre dans aucun dénominateur (journaux.arbitrage_avant_reserves).
  // retenus_sous_reserve : les groupes gardés dont Claude conteste la portée, sur les groupes retenus ; ecartes_par_motif : les écarts comptés par motif.
  const avecReserves = A.filter((l) => Number.isFinite(l.reserves));
  const retenusSousReserve = indicateur(avecReserves.reduce((s, l) => s + nombre(l.reserves), 0), avecReserves.reduce((s, l) => s + nombre(l.retenus), 0),
    "journal d'arbitrage, lignes de la règle du démenti : groupes retenus sous réserve, faits tenus et portée contestée (reserves) / groupes retenus (retenus)",
    "aucun groupe retenu au journal d'arbitrage depuis la règle du démenti (une ligne d'avant ne compte pas ses réserves)");
  const avecMotifs = A.filter((l) => l.ecartes_par_motif && typeof l.ecartes_par_motif === "object" && !Array.isArray(l.ecartes_par_motif));
  const ecartesParMotif = { numerateur: null, denominateur: avecMotifs.reduce((s, l) => s + nombre(l.ecartes), 0),
    valeur: avecMotifs.length ? Object.fromEntries(MOTIFS_ECART.map((k) => [k, avecMotifs.reduce((s, l) => s + nombre(l.ecartes_par_motif[k]), 0)])) : null,
    source: "journal d'arbitrage, lignes de la règle du démenti : groupes écartés comptés par motif, dementi ou hors_consigne (ecartes_par_motif) ; le dénominateur compte les groupes écartés de ces lignes",
    ...(avecMotifs.length ? {} : { motif: "aucune ligne du journal d'arbitrage ne compte ses écarts par motif (règle du démenti ; une ligne d'avant n'en porte pas)" }) };
  return {
    filtres: { objet, depuis, jusqua, version },
    journaux: { gestes: G.length, arbitrage: A.length, livraisons: livraisons.size, arbitrage_sans_comptes_des_tiers: A.length - avecTiers.length, arbitrage_sans_preuves: avecTiers.length - avecPreuves.length,
      conceptions_non_jugees: conceptions.length - jugees.length, lignes_non_dit: nonDit, gestes_hors_parcours: horsParcours, arbitrage_avant_arbitre_neuf: A.length - avecArbitre.length,
      arbitrage_avant_reserves: A.length - avecReserves.length, critiques_de_phase: critiquesDePhase },
    ...(nonDit.gestes + nonDit.arbitrage || horsParcours ? { avertissements: [
      ...(nonDit.gestes + nonDit.arbitrage ? [`${nonDit.gestes + nonDit.arbitrage} ligne(s) de la période sans objet dit (non_dit : ${nonDit.gestes} au journal des gestes, ${nonDit.arbitrage} au journal d'arbitrage) : elles ne comptent sous aucun objet dit ; une demande se lance avec --objet porteur, challenge, banc ou recette`] : []),
      ...(horsParcours ? [`${horsParcours} geste(s) de la période hors parcours (appel direct du lanceur, sans trio.mjs) : ils échappent à la confrontation et à la clôture ; la voie d'un tiers seul est trio.mjs relire|concevoir|image --agent`] : []),
    ] } : {}),
    strategies: {
      "STR-1": { apport_livre: apportLivre, apport_propre: apportPropre },
      "STR-2": { conception_utilisable: conceptionUtilisable, variante_tiers_retenue: varianteTiersRetenue, image_aboutie: imageAboutie },
      "STR-3": { cloture, arbitrables, livraison, duree_mediane_s: dureeMediane, abandon, ni_close_ni_abandonnee: niCloseNiAbandonnee, duree_arbitrage_mediane_s: dureeArbitrage,
        delai_cloture_median_s: delaiCloture, delai_correction_median_s: delaiCorrection },
      "STR-4": { ecart_tiers: ecartTiers, ecart_claude: ecartClaude, ecarts_sans_preuve: ecartsSansPreuve, graves_remontes: gravesRemontes, desaccords_arbitre: desaccordsArbitre, arbitre_change_issue: arbitreChangeIssue, sans_arbitre: sansArbitre,
        retenus_sous_reserve: retenusSousReserve, ecartes_par_motif: ecartesParMotif },
    },
    non_mesure: { "STR-5": "évolution prouvée : chaque évolution du Trio a un effet mesuré et chaque challenge dit ses retraits ; elle se lit dans les revues (historique.md, revues du pilot), aucun journal ne la porte ; trio.mjs bilan --jusqua et --version en rejouent les indicateurs avant et après" },
  };
}

/**
 * trio25 (C4, STR-3 ; levier L2 de l'étude 20261222c du pilot, TF-3311) : les relectures de l'objet donné (porteur par défaut) au retour arbitrable, ni closes ni abandonnées,
 * lancées depuis moins de JOURS_OUVERTE jours, chacune { demande, lancee_le } : celles qui bloquent une demande neuve du porteur. Les définitions sont celles du bilan
 * (bilanStrategies, indicateur ni_close_ni_abandonnee) : le refus et l'indicateur cloture de STR-3 ne divergent pas.
 */
export function relecturesOuvertes(gestes, arbitrages, { objet = "porteur", maintenant = Date.now() } = {}) {
  return bilanStrategies(gestes, arbitrages, { objet, maintenant }).strategies["STR-3"].ni_close_ni_abandonnee.ouvertes;
}

/** T6 : `--clore <arbitrage.json> --confrontation <f.json>` ou `--bilan`. */
function principalArbitrage(args, refus) {
  const bilan = args.includes("--bilan");
  // trio25 (C8, STR-3) : --lance-le et --retour-le, les heures de trio-etat.json que `trio.mjs clore` passe ; TF-3314 : l'avis de l'arbitre neuf et ses pièces, ou la dérogation.
  const CONNUES = bilan ? ["--bilan"] : ["--clore", "--confrontation", "--demande", "--objet", "--lance-le", "--retour-le", "--avis", "--sans-arbitre", "--dossier", "--correspondance", "--annexe", "--commit"];
  for (let i = 0; i < args.length; i += bilan ? 1 : 2) {
    if (!CONNUES.includes(args[i])) refus(`option inconnue ${bilan ? "avec --bilan" : "avec --clore"} : ${args[i]} (attendues : ${CONNUES.join(", ")})`);
    if (!bilan && (args[i + 1] === undefined || args[i + 1].startsWith("--"))) refus(`${args[i]} attend une valeur`);
  }
  const journal = fichierArbitrage();
  if (bilan) {
    const lignes = [];
    if (existsSync(journal)) for (const l of readFileSync(journal, "utf8").split("\n").filter(Boolean)) { try { lignes.push(JSON.parse(l)); } catch { lignes.push(null); } }
    process.stdout.write(JSON.stringify({ verdict: "PASS", mode: "bilan", ...bilanArbitrage(lignes), ...(lignes.length ? {} : { motif: "aucune ligne d'arbitrage dans le journal" }) }, null, 1) + "\n");
    process.exit(0);
  }
  const lire = (nom) => {
    const f = args[args.indexOf(nom) + 1];
    if (!args.includes(nom)) refus(`${nom} attendu${nom === "--clore" ? " : le fichier d'arbitrage que Claude remplit" : " : le fichier --sortie de la confrontation"}`);
    if (!existsSync(f)) refus(`${nom} : fichier absent (${f})`);
    try { const brut = readFileSync(f, "utf8"); return JSON.parse(brut.charCodeAt(0) === 0xfeff ? brut.slice(1) : brut); } catch { return refus(`${nom} : JSON illisible (${f})`); }
  };
  const arbitrage = lire("--clore"), confrontation = lire("--confrontation");
  // R5 (lot trio-l2g) : --demande <identifiant de trio-etat.json>, donné par la commande de clôture de trio.mjs, relie la ligne au journal des gestes sans que
  // Claude recopie l'identifiant ; un arbitrage qui porte une autre demande est refusé, la même passe.
  if (args.includes("--demande")) {
    const d = args[args.indexOf("--demande") + 1];
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(d)) refus("--demande : un identifiant de 1 à 64 caractères (lettres, chiffres, _ et -) est attendu, jamais un chemin ni un nom");
    if (arbitrage && typeof arbitrage === "object" && arbitrage.demande !== undefined && arbitrage.demande !== null && arbitrage.demande !== d)
      refus(`--demande ${d} : le fichier d'arbitrage porte une autre demande (${typeof arbitrage.demande === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(arbitrage.demande) ? arbitrage.demande : "valeur invalide"}) : la clôture ne mêle pas deux demandes`);
    if (arbitrage && typeof arbitrage === "object" && !Array.isArray(arbitrage)) arbitrage.demande = d;
  }
  // Lot 1 du challenge ISTO (1.20.0) : --objet <objet de trio-etat.json>, que `trio.mjs clore` passe, inscrit l'objet de la demande dans la ligne ; un arbitrage
  // qui en porte un autre est refusé, comme pour la demande.
  if (args.includes("--objet")) {
    const x = args[args.indexOf("--objet") + 1];
    // Lot 2a (changement 6) : `trio.mjs clore` passe aussi non_dit, l'objet d'une demande lancée sans --objet.
    if (!OBJETS_JOURNAL.includes(x)) refus(`--objet : ${OBJETS_JOURNAL.join(", ")} est attendu`);
    if (arbitrage && typeof arbitrage === "object" && arbitrage.objet !== undefined && arbitrage.objet !== null && arbitrage.objet !== x) refus(`--objet ${x} : le fichier d'arbitrage porte un autre objet : la clôture ne mêle pas deux objets`);
    if (arbitrage && typeof arbitrage === "object" && !Array.isArray(arbitrage)) arbitrage.objet = x;
  }
  // trio25 (C8, STR-3) : le lancement de la demande et le retour des tiers (heures ISO 8601 de trio-etat.json) ; la ligne en tire le délai de clôture (`delai_cloture_s`) et la
  // durée de l'arbitrage (`duree_arbitrage_s`), en secondes jusqu'à son heure ; sans elles, ou avant elles, null. Une heure mal formée refuse (code 2), rien d'écrit.
  const heure = (nom) => {
    if (!args.includes(nom)) return null;
    const x = args[args.indexOf(nom) + 1];
    if (!/^\d{4}-\d{2}-\d{2}T/.test(x) || !Number.isFinite(Date.parse(x))) refus(`${nom} : une heure ISO 8601 est attendue (celle de trio-etat.json, que trio.mjs clore passe), pas « ${String(x).slice(0, 40)} »`);
    return x;
  };
  const lanceLe = heure("--lance-le"), retourLe = heure("--retour-le");
  // Lot 2a (changement 3) : l'empreinte de la confrontation (SHA-256 de son fichier, 16 caractères) relie la ligne à la confrontation arbitrée ; avec la demande, elle rend
  // la clôture idempotente. Les groupes retenus après fusion, avec leurs sources, sortent à côté de la ligne, jamais dans le journal. TF-3314 : relevée avant l'arbitrage,
  // car l'avis de l'arbitre neuf la recopie de sa consigne.
  const empreinte = empreinteConfrontation(args[args.indexOf("--confrontation") + 1]);
  // TF-3314 (C13, C14) : l'avis de l'arbitre neuf, ou la dérogation dite, quand un groupe est grave ou majeur au tableau ; un avis absent vaut « pas d'avis ».
  const val = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  const dus = groupesDus(confrontation), notes = [];
  const sansArbitre = val("--sans-arbitre"), fichierAvis = val("--avis") ? resolve(val("--avis")) : null;
  if (!!val("--annexe") !== !!val("--commit")) refus("--annexe et --commit vont ensemble : le dépôt de l'annexe et le commit figé de la demande, où se vérifient les preuves de l'avis");
  let avis = null;
  if (!dus.length && (fichierAvis || sansArbitre !== null)) notes.push(`aucun groupe grave ni majeur : l'arbitre neuf n'est pas dû${sansArbitre !== null ? ", la dérogation est sans objet, ni écrite ni comptée" : ""}${fichierAvis ? ", l'avis n'est pas lu" : ""}`);
  if (dus.length && sansArbitre !== null) { const d = defautMotif(sansArbitre); if (d) refus(`--sans-arbitre : ${d} ; il dit pourquoi la demande se clôt sans l'arbitre neuf, et le journal le garde`); }
  if (dus.length && fichierAvis && existsSync(fichierAvis)) {
    if (sansArbitre !== null) refus(`--sans-arbitre : l'avis de l'arbitre est présent (${fichierAvis}) : il se lit, une dérogation ne l'écarte pas ; retire l'un ou l'autre`);
    if (!val("--dossier") || !existsSync(val("--dossier"))) refus("--avis exige --dossier <entrée de la demande> : chaque preuve de l'avis se vérifie à la source");
    const lu = lireAvisArbitre(readFileSync(fichierAvis, "utf8"));
    if (!lu.avis) refus(`avis (${fichierAvis}) : ${lu.motif}`);
    try { avis = jugerAvis(lu.avis, confrontation, empreinte); } catch (e) { refus(e.message); }
    // C13 : chaque citation de preuve passe le contrôle des extraits du lanceur (verifier-extraits), celui des constats, sur l'entrée de la demande ; aucun seuil : une seule
    // citation introuvable ou non vérifiable fait refuser l'avis.
    const liste = [...avis.values()], tmpAvis = mkdtempSync(join(tmpdir(), "confronter-avis-")), fichierPreuves = join(tmpAvis, "avis-preuves.json");
    writeFileSync(fichierPreuves, JSON.stringify(liste.map((x) => x.preuve)));
    const ctl = verifierExtraitsClaude(fichierPreuves, resolve(val("--dossier")), val("--correspondance") ? resolve(val("--correspondance")) : null, val("--annexe") ? { depot: resolve(val("--annexe")), commit: val("--commit") } : null);
    rmSync(tmpAvis, { recursive: true, force: true });
    if (!ctl.joue) refus(`avis : le contrôle de ses preuves n'a pas été joué (${ctl.motif}) : un avis aux preuves non vérifiées ne se lit pas`);
    const deGroupe = (chemin) => { const m = /^\[(\d+)\]/.exec(String(chemin || "")); return m ? liste[Number(m[1])] : null; };
    const fautes = [...(ctl.controle_extraits.introuvables || []).map((x) => [x, "introuvable"]), ...(ctl.controle_extraits.non_verifiables || []).map((x) => [x, "non vérifiable"])];
    if (fautes.length) refus(`avis : ${fautes.length} preuve(s) ne se retrouve(nt) pas à la source : ${fautes.map(([x, quoi]) => { const g = deGroupe(x.chemin); return `groupe n° ${g ? g.n : "?"}, citation ${quoi}${g ? ` (${g.preuve.fichier}:${g.preuve.ligne})` : ""}${x.motif ? `, ${x.motif}` : ""}`; }).join(" ; ")}. Un avis ne se lit qu'aux preuves retrouvées : la session relance l'arbitre sur la même consigne`);
  }
  let r; try { r = arbitrer(arbitrage, confrontation, { avis, sansArbitre: dus.length && sansArbitre !== null ? motifNormal(sansArbitre) : null, fichierAvis }); } catch (e) { return refus(e.message); }
  const secondes = (depuis) => { if (depuis === null) return null; const s = Math.round((Date.parse(r.ligne.ts) - Date.parse(depuis)) / 1000); return s >= 0 ? s : null; };
  const ligne = { ...r.ligne, empreinte_confrontation: empreinte, delai_cloture_s: secondes(lanceLe), duree_arbitrage_s: secondes(retourLe) };
  const groupesRetenus = r.fondus.filter((f) => f.retenu).map(({ retenu, ...f }) => f);
  // trio25 (C7) : le champ livraison d'un fichier d'arbitrage ancien, ignoré, se signale sur toute sortie de la clôture.
  const avertissement = r.livraisonIgnoree ? { avertissement: "le champ livraison du fichier d'arbitrage n'est plus lu (trio25) : ni jugé ni recopié dans la ligne ; la livraison se déclare par trio.mjs livrer, après la correction du livrable et le jugement de son oracle" } : {};
  const rendre = (verdict, corps, code) => { process.stdout.write(JSON.stringify({ verdict, mode: "clore", ...corps, ...avertissement }, null, 1) + "\n"); process.exit(code); };
  if (process.env.AGENT_TIERS_JOURNAL === "0") rendre("PASS", { ligne, journal: null, motif: "journal coupé par AGENT_TIERS_JOURNAL=0 : rien n'est écrit", groupes_retenus: groupesRetenus }, 0);
  const echec = (e) => rendre("FAIL", { journal: null, message: `journal d'arbitrage inaccessible (${journal}, ${e && (e.code || e.message) || "erreur"}) : rien n'est écrit et la clôture n'est pas faite ; la même commande se rejoue telle quelle une fois le journal accessible` }, 1);
  // La même clôture rejouée (même demande, même confrontation) rend la ligne déjà écrite et n'en ajoute pas ; un arbitrage relu qui en diffère ne la remplace pas.
  if (ligne.demande && existsSync(journal)) {
    let texte; try { texte = readFileSync(journal, "utf8"); } catch (e) { echec(e); }
    const deja = texte.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .find((l) => l && typeof l === "object" && l.type === undefined && l.demande === ligne.demande && l.empreinte_confrontation === empreinte);
    if (deja) {
      // Un arbitrage relu qui diffère de la ligne écrite ne rend pas ses groupes : ils contrediraient la ligne qui tient.
      // TF-3451 : une réserve posée ou retirée change l'arbitrage ; une ligne d'avant, sans le compte, en porte 0.
      const decisions = (l) => JSON.stringify([l.groupes, l.retenus, l.ecartes, l.gravites, l.par_membre, l.tiers, l.tiers_seuls, l.reserves ?? 0]);
      rendre("PASS", { ligne: deja, journal, deja_close: true, ...(decisions(deja) !== decisions(ligne)
        ? { groupes_retenus: null, motif: `la clôture de cette demande et de cette confrontation est déjà écrite (${deja.ts}) : la ligne écrite tient ; l'arbitrage relu en diffère, il n'est pas écrit et ses groupes ne sont pas rendus` }
        : { groupes_retenus: groupesRetenus }) }, 0);
    }
  }
  try { mkdirSync(dossierUtilisateur(), { recursive: true }); appendFileSync(journal, JSON.stringify(ligne) + "\n"); } catch (e) { echec(e); }
  rendre("PASS", { ligne, journal, groupes_retenus: groupesRetenus, ...(notes.length ? { motif: notes.join(" ; ") } : {}) }, 0);
}

function principal() {
  const args = process.argv.slice(2);
  const refus = (message) => { process.stdout.write(JSON.stringify({ verdict: "REFUS", message }, null, 1) + "\n"); process.exit(2); };
  if (args.includes("--clore") || args.includes("--bilan")) principalArbitrage(args, refus);   // T6 : le journal d'arbitrage
  const variantes = args.includes("--variantes");
  const CONNUES = variantes ? ["--claude", "--codex", "--antigravity", "--sortie", "--revelation", "--etat"] : ["--claude", "--codex", "--antigravity", "--dossier", "--correspondance", "--sortie", "--md", "--details", "--etat", "--annexe", "--commit", "--exclure", "--consigne-arbitre", "--demande-arbitre", "--source-arbitre"];
  for (let i = 0; i < args.length; i += 2) {
    if (args[i] === "--variantes") { i--; continue; }
    if (!CONNUES.includes(args[i])) refus(`option inconnue${variantes ? " avec --variantes" : ""} : ${args[i]} (attendues : ${variantes ? "--variantes, " : ""}${CONNUES.join(", ")})`);
    if (args[i + 1] === undefined || args[i + 1].startsWith("--")) refus(`${args[i]} attend une valeur`);
  }
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  if (variantes) principalVariantes(opt, refus);
  if (!opt("--claude")) refus("--claude attendu : la réponse de Claude, écrite et scellée avant de lire celles de Codex et de Gemini");
  if (!opt("--dossier") || !existsSync(opt("--dossier"))) refus("--dossier attendu : le dossier où se lisent les fichiers cités");
  // Lot trio-phases (suite 2) : les sources que la consigne de l'arbitre neuf joint à celles que les constats citent (--source-arbitre se répète) ; des fichiers du --dossier,
  // par un chemin relatif, sans « .. ». --demande-arbitre nomme la demande d'origine, contre laquelle la consigne dit que le livrable se juge.
  const demandeArbitre = opt("--demande-arbitre"), sourcesArbitre = args.flatMap((a, i) => (a === "--source-arbitre" ? [args[i + 1]] : []));
  if ((demandeArbitre || sourcesArbitre.length) && !opt("--consigne-arbitre")) refus("--demande-arbitre et --source-arbitre vont avec --consigne-arbitre : elles joignent des sources à la consigne de l'arbitre neuf");
  for (const f of [demandeArbitre, ...sourcesArbitre].filter(Boolean))
    if (/^([A-Za-z]:|[\\/])/.test(f) || f.split(/[\\/]/).includes("..") || !existsSync(join(resolve(opt("--dossier")), f))) refus(`${f === demandeArbitre ? "--demande-arbitre" : "--source-arbitre"} : « ${f} » n'est pas un fichier du --dossier, par un chemin relatif sans « .. » : l'arbitre neuf relit ses sources dans l'entrée de la demande`);
  if (opt("--correspondance") && !existsSync(opt("--correspondance"))) refus(`--correspondance : fichier absent (${opt("--correspondance")}), la table « nom d'emprunt => chemin lisible » du lanceur`);
  const correspondance = opt("--correspondance") ? resolve(opt("--correspondance")) : null;
  // T3 : le dépôt de l'annexe et son commit figé vont ensemble (le commit se lit dans `annexe.commit` de la sortie de trio.mjs) ; HEAD ne se devine pas ici,
  // il a pu bouger depuis le lancement.
  if (!!opt("--annexe") !== !!opt("--commit")) refus("--annexe et --commit vont ensemble : le dépôt de l'annexe et le commit figé du lancement (`annexe.commit` de la sortie de trio.mjs)");
  if (opt("--annexe") && !existsSync(opt("--annexe"))) refus(`--annexe : dossier absent (${opt("--annexe")}), le dépôt git de l'annexe`);
  const annexe = opt("--annexe") ? { depot: resolve(opt("--annexe")), commit: opt("--commit") } : null;
  // R2 : les motifs --exclure du lancement (répétables), relayés par la commande de trio.mjs ; ils ne vont qu'avec l'annexe, comme chez le lanceur.
  const exclure = args.flatMap((a, i) => (a === "--exclure" ? [args[i + 1]] : []));
  if (exclure.length && !annexe) refus("--exclure ne va qu'avec --annexe <dépôt git> et --commit : les motifs écartent des fichiers de l'annexe projet/");
  const motifsExclus = compilerMotifs(exclure);
  if (motifsExclus.message) refus(motifsExclus.message);
  const entrees = {};
  for (const s of SOURCES) {
    const f = opt(`--${s}`);
    if (!f) continue;
    if (!existsSync(f)) refus(`--${s} : fichier absent (${f})`);
    try { entrees[s] = lireEntree(f); } catch { refus(`--${s} : JSON illisible (${f})`); }
  }
  // T2 (revue 20261217a) : --etat <trio-etat.json> : la réponse de Claude se compare, avant tout travail, à l'empreinte que trio.mjs a gardée avant le
  // lancement des agents ; une réponse modifiée depuis, donc écrite après avoir lu les tiers, est refusée. Rien n'est écrit tant que le sceau n'est pas tenu.
  let sceauClaude = null;
  if (opt("--etat")) {
    const fichierEtat = resolve(opt("--etat"));
    if (!existsSync(fichierEtat)) refus(`--etat : fichier absent (${fichierEtat}), le trio-etat.json que trio.mjs a écrit dans son dossier de travail`);
    let etat = null; try { etat = JSON.parse(readFileSync(fichierEtat, "utf8")); } catch { refus(`--etat : JSON illisible (${fichierEtat})`); }
    const sceau = etat && etat.reponse_claude;
    if (!sceau || typeof sceau.empreinte !== "string") refus(`--etat : l'état du Trio ne garde aucune empreinte de la réponse de Claude (${fichierEtat}) : le lancement n'a pas reçu --reponse-claude, il n'y a rien à contrôler ; relancer la confrontation sans --etat`);
    const relevee = createHash("sha256").update(readFileSync(resolve(opt("--claude")))).digest("hex");
    if (relevee !== sceau.empreinte) refus(`la réponse de Claude (${resolve(opt("--claude"))}) a changé depuis son scellement du ${sceau.scelle_le} : empreinte gardée ${sceau.empreinte.slice(0, 12)}…, empreinte relevée ${relevee.slice(0, 12)}…. Une réponse écrite ou corrigée après la lecture des tiers n'est pas aveugle : rien n'est écrit, Claude reprend sa réponse scellée ou relance le Trio avec une nouvelle réponse`);
    sceauClaude = { verifie: true, scelle_le: sceau.scelle_le, empreinte: sceau.empreinte.slice(0, 12) };
  }
  const sources = Object.keys(entrees);
  const etiquette = tirerEtiquettes(sources);

  // La réponse de Claude passe le contrôle des extraits du lanceur ; une sortie du lanceur passée pour Claude est ramenée à son JSON.
  let fichierClaude = resolve(opt("--claude")), tmp = null;
  if (entrees.claude.sortie_lanceur) { tmp = mkdtempSync(join(tmpdir(), "confronter-")); fichierClaude = join(tmp, "claude.json"); writeFileSync(fichierClaude, JSON.stringify(entrees.claude.json)); }
  const ctlClaude = verifierExtraitsClaude(fichierClaude, resolve(opt("--dossier")), correspondance, annexe);
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  if (ctlClaude.joue) entrees.claude.controle = ctlClaude.controle_extraits;
  // V14 : une entrée tierce en JSON nu n'a pas de contrôle de lanceur : ses extraits passent par verifier-extraits comme ceux de Claude. Un
  // contrôle non joué laisse l'état « non contrôlé » dans le tableau, sans rien conclure sur la source.
  for (const s of sources) if (s !== "claude" && !entrees[s].sortie_lanceur) {
    const ctl = verifierExtraitsClaude(resolve(opt(`--${s}`)), resolve(opt("--dossier")), correspondance, annexe);
    if (ctl.joue) entrees[s].controle = ctl.controle_extraits;
  }

  // V13 : une source dont le verdict du lanceur est FAIL ou REFUS n'entre ni dans les groupes ni dans la matrice : son JSON (un aveu d'erreur,
  // une réponse refusée) ne ferait que faire passer un constat de « vu par 1 » à « vu par 2 ». La sortie la nomme par son étiquette.
  const ecartees = sources.filter((s) => ["FAIL", "REFUS"].includes(entrees[s].verdict));
  const retenues = sources.filter((s) => !ecartees.includes(s));
  // R2 et TF-3286 : les motifs --exclure du lancement, puis les exclusions par dépôt que les tiers retenus ont appliquées (lues dans leurs sorties, jamais recopiées).
  const depotLu = exclusionsDepotAppliquees(retenues.filter((s) => s !== "claude").map((s) => entrees[s]));
  const motifsDepot = depotLu ? compilerMotifs(depotLu.motifs) : [];
  const motifsHorsVue = [...motifsExclus, ...(Array.isArray(motifsDepot) ? motifsDepot : [])];
  const horsVue = motifsHorsVue.length ? creerHorsVue(motifsHorsVue, resolve(opt("--dossier"))) : null;
  const parSource = retenues.map((s) => ({ source: s, constats: extraireConstats(entrees[s].json).map((c) => ({ ...c, etat_extrait: etatExtrait(c, entrees[s].controle, horsVue) })) }));
  // R2 : les extraits de Claude que le contrôle a trouvés exacts, sur un fichier exclu : retirés des « vérifiés » du contrôle, comptés à part.
  const horsVueClaude = (parSource.find((p) => p.source === "claude") || { constats: [] }).constats.filter((c) => c.etat_extrait === "hors de la vue des tiers").length;
  if (ctlClaude.joue && horsVueClaude) ctlClaude.controle_extraits = { ...ctlClaude.controle_extraits, verifies: Math.max(0, (ctlClaude.controle_extraits.verifies ?? 0) - horsVueClaude), hors_vue_des_tiers: horsVueClaude };
  const groupes = regrouper(parSource);
  const mat = matrice(groupes, retenues);
  const sortie = resolve(opt("--sortie") || join(tmpdir(), `confronter-${new Date().toISOString().replace(/[:.]/g, "-")}.json`));
  // T4 : titre et lieu masqués sur la sortie standard aussi (et dans le fichier --sortie, qui en reprend le corps) ; seuls `revelation` et les comptes y nomment les sources.
  // Lot 2a du challenge ISTO (STR-4) : la gravité que chaque source a déclarée, sous son étiquette (`gravites`), pour que la clôture garde celle des tiers à côté de la gravité recomptée.
  const aveugle = (g, i) => ({ n: i + 1, gravite: g.gravite, titre: masquer(g.titre), lieu: g.lieu === null ? null : masquer(g.lieu), sources: g.sources.map((s) => etiquette[s]).sort(), vu_par: g.sources.length,
    extraits: Object.fromEntries(g.membres.map((m) => [etiquette[m.source], m.etat_extrait])), gravites: Object.fromEntries(g.membres.map((m) => [etiquette[m.source], m.gravite]).sort()),
    ...(g.a_confirmer.length ? { a_confirmer: g.a_confirmer } : {}) });
  // V9 (interface 9) : ni la sortie standard ni le tableau ne portent de compte par étiquette (le compte de Claude le désigne) ; ils vont au seul
  // fichier --sortie, à côté de la révélation.
  const { par_source: parSourceMat, ...matAveugle } = mat;
  const comptesParEtiquette = Object.fromEntries(Object.entries(parSourceMat).map(([s, v]) => [etiquette[s], v]).sort());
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
    controle_extraits_claude: ctlClaude.joue ? { joue: true, verdict: ctlClaude.verdict, verifies: ctlClaude.controle_extraits.verifies ?? 0, introuvables: (ctlClaude.controle_extraits.introuvables || []).length, non_verifiables: (ctlClaude.controle_extraits.non_verifiables || []).length, ...(horsVueClaude ? { hors_vue_des_tiers: horsVueClaude } : {}) } : ctlClaude,
    ...(depotLu ? { exclusions_depot_lues: { depot: depotLu.depot, motifs: depotLu.motifs.length } } : {}),
    tableau: opt("--md") ? resolve(opt("--md")) : null, details: opt("--details") ? resolve(opt("--details")) : null,
    ...(sceauClaude ? { sceau_claude: sceauClaude } : {}),
    // TF-3314 (C12) : les groupes que l'arbitre neuf juge (graves et majeurs au tableau) et le chemin de sa consigne.
    ...(opt("--consigne-arbitre") ? { arbitre: { du: groupes.some((g) => GRAVITES_ARBITRE.includes(g.gravite)), groupes: groupes.map((g, i) => (GRAVITES_ARBITRE.includes(g.gravite) ? i + 1 : null)).filter((x) => x !== null), consigne: resolve(opt("--consigne-arbitre")) } } : {}),
  };
  if (opt("--md")) writeFileSync(opt("--md"), tableauMarkdown({ groupes, etiquette, mat, ctlClaude, revelation: sortie, sourcesEcartees, details: corps.details, annexe: annexe && { ...annexe, exclure, exclusions_depot: depotLu } }) + "\n");
  if (opt("--details")) writeFileSync(opt("--details"), detailMarkdown({ groupes, etiquette }) + "\n");
  writeFileSync(sortie, JSON.stringify({ ...corps, comptes_par_etiquette: comptesParEtiquette, revelation: Object.fromEntries(Object.entries(etiquette).map(([s, l]) => [l, s]).sort()) }, null, 1) + "\n");
  // TF-3314 (C12) : la consigne s'écrit après la confrontation, dont elle porte l'empreinte, et ne lit aucun fichier d'arbitrage.
  if (opt("--consigne-arbitre")) writeFileSync(opt("--consigne-arbitre"), consigneArbitreMarkdown({ groupes, etiquette, empreinte: empreinteConfrontation(sortie), dossier: resolve(opt("--dossier")), annexe, correspondance, demandeOrigine: demandeArbitre, sourcesJointes: sourcesArbitre }) + "\n");
  process.stdout.write(JSON.stringify({ ...corps, revelation: { fichier: sortie, consigne: "la correspondance des étiquettes se lit après l'arbitrage, jamais avant" } }, null, 1) + "\n");
  process.exit(motifs.length ? 4 : 0);
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === resolve(ICI).toLowerCase()) principal();
