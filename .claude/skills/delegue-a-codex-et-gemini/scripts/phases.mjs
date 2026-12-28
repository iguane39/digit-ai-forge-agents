#!/usr/bin/env node
/**
 * phases.mjs — l'enchaînement par phases d'une demande au Trio : `trio.mjs phases ouvrir|produire|consolider|isto|clore` (lot trio-phases, décision 330 (c) du porteur).
 *
 * LE FAIT. Le 24/12/2026, le porteur a décrit le fonctionnement qu'il attend du Trio : « Chaque LLM repart du postulat de départ fourni par l'utilisateur ; A chaque
 * étape, le Trio se challenge et avance avec la consolidation du meilleur produit par le Trio ; Et ceci à chaque phase : Postulat de départ ⇒ Consolidation du Trio ⇒
 * Cadrage ⇒ Consolidation du Trio ⇒ Conception... ; Puis utilisation de ISTO par le Trio et consolidation pour s'assurer que la boucle est bouclée, complète, juste,
 * exhaustive, de qualité, sans oubli ou incohérence, sans manquement ou incompréhension. » L'étude 20261224j du pilot a mesuré que le skill ne le portait pas : aucune
 * commande n'enchaînait 2 demandes, aucun juge neuf ne classait les productions, la demande d'origine ne rejoignait pas chaque phase. Le 28/12/2026 à 09:16, le porteur
 * a retenu ce fonctionnement tel quel (« 330c »).
 *
 * CE QUE FAIT LE MODULE. Une chaîne de phases (postulat, cadrage, conception par défaut, `--phases` pour une autre liste), close par la phase isto, qui ne se retire pas.
 * Chaque phase de production réemploie le parcours d'une demande au Trio : `trio.mjs concevoir`, lancé en sous-processus dans <chaine>/phases/<rang>-<nom>/trio (sonde,
 * copie, porte des noms, relance unique, reprise, journal des gestes), puis `confronter.mjs --variantes` pour la présentation sous A, B, C tirées au hasard. La phase isto
 * réemploie `trio.mjs relire --reponse-claude` : relecture par les tiers, réponse scellée de Claude, confrontation, arbitrage à l'aveugle, puis `trio.mjs clore`.
 * Ce module prépare chaque consigne, scelle ce qui doit l'être et contrôle chaque règle avant tout lancement ; il ne lance aucun agent Claude : le juge neuf est un agent
 * `relecteur` que la session lance sur la consigne préparée, puis le module contrôle le jugement rendu.
 *
 * LES RÈGLES, chacune contrôlée ici (une recette à double sens la juge : recette-phases.mjs).
 *  1. Demande d'origine : la consigne de chaque phase la porte mot pour mot entre 2 marqueurs, empreinte vérifiée avant tout lancement (gardeDemande).
 *  2. Scellé de Claude : `produire` exige la production de Claude et la scelle (chemin, empreinte, heure) avant de lancer les tiers ; `consolider` refuse une production
 *     modifiée depuis. La copie que la présentation montre se fait après le retour des tiers, jamais avant : rien de Claude ne vit sous phases/ pendant leur travail.
 *  3. Cloisonnement : le dossier que les tiers reçoivent (<phase>/entree, copié par trio.mjs pour chacun) ne porte que la demande et la version précédente scellées ;
 *     la production de Claude n'y est jamais (gardeCloisonnement), et chaque tiers travaille dans sa propre copie.
 *  4. Aveugle : la consigne du juge ne nomme aucun auteur hors des 2 textes communs à toutes les productions (la demande, la version précédente) ; la rubrique et un brief
 *     propre se jugent dès `ouvrir`, les productions se présentent masquées (copierAnonyme de confronter.mjs), la clé vit hors du dossier de présentation et ne sort qu'à
 *     `consolider` (gardeAveugle).
 *  5. Rubrique : copiée et scellée par `ouvrir`, avant la première production ; chaque commande la recontrôle (verifierRubrique).
 *  6. Consolidation tracée : le jugement déclare la base par sa lettre (la mieux notée), chaque reprise avec sa lettre et un extrait retrouvé dans la production présentée,
 *     et la liste des écartés avec leur motif, où chaque production autre que la base figure (jugerJugement).
 *  7. Enchaînement : une phase ne se lance qu'après la consolidation de la précédente, et sa consigne porte la version consolidée, même empreinte (gardePrecedente).
 *  8. ISTO obligatoire : `clore` refuse une chaîne sans phase isto jouée ; la consigne d'isto porte les 9 qualités du porteur, mot pour mot, en questions (gardeQualites).
 *  9. Dégradés : sans tiers, la phase se joue par Claude seul, sans juge ni erreur ; un tiers en échec après la relance unique laisse 2 productions ; le journal le dit.
 * 10. Reprise : `produire --reprendre` et `isto --reprendre` repartent de la phase en cours (trio.mjs --reprendre), jamais des phases consolidées.
 * 11. Journal : une ligne `type: "phase"` par phase au journal d'arbitrage (bilanPhases la compte pour `trio.mjs bilan`).
 *
 * LOT TRIO-CRITIQUE (décision 348 (b) du porteur, 28/12/2026 à 14:38 : « Avant la consolidation, chacun des 3 relit à charge les productions des 2 autres, sous lettres.
 * Le juge et Claude lisent ces critiques avant de consolider »). Un temps neuf, `phases critiquer`, se joue entre `produire` et `consolider` de chaque phase de production ;
 * `ouvrir --sans-critique` le retire pour toute la chaîne, qui suit alors le parcours et rend les sorties de la version 1.28.0. Isto ne change pas : c'est déjà une relecture.
 * 12. Critique de Claude scellée : `critiquer` exige la critique de Claude des productions qui ne sont pas la sienne et la scelle avant de lancer les tiers ; `consolider`
 *     refuse une critique modifiée depuis.
 * 13. Cloisonnement : le dossier d'un tiers porte exactement les productions qui ne sont pas la sienne, sous leurs lettres, avec la demande, le brief et la version précédente ;
 *     ni sa propre production, ni la critique d'un autre (gardeCloisonnementCritique, gardeEntree). Chaque tiers relit par `trio.mjs relire --agent`, en lecture seule.
 * 14. Sous lettres : aucune consigne de ce temps ni aucun dossier de critique ne nomme un auteur (gardeAveugle, gardeAveugleDossier). Un nom de modèle qu'un critique écrit
 *     de lui-même se masque avant le juge (« [nom masqué] »), et le compte le dit ; la phase ne tombe pas. La clé ne sort qu'à `consolider`.
 * 15. Pièces : chaque consigne de ce temps, celles des critiques et celle du juge, porte la demande d'origine mot pour mot, le brief de la phase et la version précédente
 *     quand elle existe (gardeDemande, gardeBrief, gardePrecedente), contrôlées sur le texte avant tout lancement.
 * 16. Extrait vérifié : une critique dont l'extrait ne se retrouve pas dans la production visée n'entre pas dans la consigne du juge, et le compte le dit (controlerCritique).
 * 17. Ordre : dans une chaîne avec critique, `consolider` refuse une phase dont le temps de critique n'est pas joué ; sans critique, `critiquer` est refusé.
 * 18. Jugement des critiques : le juge dit pour chaque critique grave ou majeure si elle est fondée, preuve relue dans la production visée (jugerCritiques).
 * 19. Sort des critiques fondées : chacune, quand elle vise la base ou un paragraphe qu'une reprise touche, est déclarée traitée ou écartée avec son motif (jugerSorts).
 * 20. Dégradés et reprise : Claude seul, le temps est sans objet ; 2 productions, chacun critique celle de l'autre ; un tiers en échec après la relance unique laisse les
 *     critiques présentes ; `critiquer --reprendre` ne relance pas un tiers dont la critique est rendue. L'option se scelle à l'ouverture ; l'annonce de coût la suit.
 * 21. Bilan STR-3 : une critique se lance avec AGENT_TIERS_TEMPS=critique, que le lanceur recopie au journal des gestes (`temps`) ; le bilan la sort des relectures à clore,
 *     sinon une critique du porteur, jamais close par `trio.mjs clore`, ferait refuser la phase suivante comme une relecture ouverte.
 *
 * NON JUGÉ : que la version consolidée parte vraiment de la base et reprenne les éléments désignés (le texte consolidé n'est comparé à rien : un extrait masqué ne s'y
 * retrouve pas mot pour mot) ; la justesse des notes du juge ; qu'un tiers ne lise pas, hors de son dossier, une phase précédente (permis : ce n'est pas la même phase) ;
 * qu'un nom de modèle cité par la demande d'origine désigne un auteur (la demande est commune aux productions).
 * Lot trio-critique : qu'une critique déclarée traitée le soit dans la version consolidée ; qu'une critique fondée vise un élément repris quand son extrait tombe hors des
 * paragraphes de la reprise ; la justesse des jugements du juge sur les critiques ; un nom de modèle qu'une critique cite parce que la demande en parle (il se masque aussi) ;
 * les captures d'une production HTML, que le dossier d'un critique ne porte pas (il relit le fichier présenté).
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, statSync, copyFileSync, renameSync, rmSync } from "node:fs";
import { join, resolve, dirname, sep, extname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { OBJETS, OBJETS_JOURNAL, PREUVE_MIN, lireRubrique, noterVariantes, masquer, ajouterAuJournalArbitrage, fichierArbitrage, fichierGestes, lanceur, versionSkill } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const TRIO_JS = join(ICI, "trio.mjs"), CONFRONTER = join(ICI, "confronter.mjs");
const AGENTS = ["codex", "antigravity"];
const SANS_RETOUR = ["ABSENT", "NON_VERIFIE", "NON_DEMANDE"];
const FICHIER_ETAT = "phases-etat.json";
export const PHASE_ISTO = "isto";
export const PHASES_DEFAUT = ["postulat", "cadrage", "conception"];
const NOM_PHASE = /^[a-z][a-z0-9-]{0,31}$/;
const MARQUE = "trio-phases";
const EXTRAIT_MIN = 15;
const TEXTE_MAX_JUGE = 200 * 1024;   // une production plus longue ne s'écrit pas dans la consigne du juge : il la lit dans le dossier de présentation
// Lot trio-critique : l'option qui retire le temps de critique, l'échelle des gravités d'une critique, et celles que le juge doit juger.
export const OPTION_SANS_CRITIQUE = "--sans-critique";
export const GRAVITES_CRITIQUE = ["grave", "majeur", "mineur"];
const GRAVITES_A_JUGER = ["grave", "majeur"];
const MASQUE_CRITIQUE = "[nom masqué]";

/** Les briefs des 3 phases par défaut ; une autre phase, ou un brief remplacé, vient de `ouvrir --briefs <dossier>` (<phase>.md). */
export const BRIEFS_DEFAUT = {
  postulat: "Dis ta lecture de la demande d'origine, sans produire encore le livrable : l'usage visé (qui lira ou emploiera le livrable, pour en faire quoi) ; le critère de succès (à quoi le demandeur verra que c'est réussi) ; la forme attendue (type de livrable, longueur, ton, format) ; les questions que le demandeur poserait en le lisant. Chaque point s'appuie sur les mots de la demande ; ce qu'elle ne dit pas se marque comme une hypothèse.",
  // Suite 2 du lot : un brief par défaut ne nomme aucune autre phase, la chaîne ne les jouant pas toujours toutes (le 28/12/2026, une chaîne `--phases conception` citait un cadrage absent).
  cadrage: "Propose le cadre du livrable : son périmètre (ce qu'il couvre et ce qu'il ne couvre pas), son plan (ses parties, dans l'ordre), les choix de méthode (sources, mesures, façon d'établir chaque partie) et ce qui est écarté, chaque fois avec sa raison. Le cadre sert la demande d'origine et, quand cette consigne en porte une, la version consolidée de la phase précédente : rien n'y entre que la demande n'appelle.",
  conception: "Produis le livrable complet, selon la demande d'origine et, quand cette consigne en porte une, la version consolidée de la phase précédente. Il est autoportant : un lecteur qui n'a vu ni la demande ni les phases précédentes s'en sert tel quel.",
};
/** Les 9 qualités que le porteur nomme pour la phase isto, mot pour mot (24/12/2026), chacune en question à rejouer. */
export const QUALITES_ISTO = ["bouclée", "complète", "juste", "exhaustive", "de qualité", "sans oubli", "sans incohérence", "sans manquement", "sans incompréhension"];
const QUESTIONS_ISTO = {
  "bouclée": "la boucle est-elle bouclée : le livrable répond-il jusqu'au bout à la demande d'origine, sans laisser ouverte une question qu'il devait fermer ?",
  "complète": "chaque partie que la demande appelle est-elle présente et menée à son terme ?",
  "juste": "chaque fait, chiffre, citation et conclusion tient-il à la source qu'il invoque ?",
  "exhaustive": "les cas, options ou objets que la demande vise sont-ils tous couverts, sans en laisser un de côté ?",
  "de qualité": "le livrable sert-il l'usage visé, clair pour le lecteur nommé, à la hauteur de l'enjeu ?",
  "sans oubli": "manque-t-il une chose que le lecteur attend sans l'avoir dite (un état, une limite, une suite, une surface implicite) ?",
  "sans incohérence": "deux passages se contredisent-ils, ou un passage contredit-il la demande ?",
  "sans manquement": "une règle, une contrainte ou un engagement que la demande pose est-il enfreint ou laissé de côté ?",
  "sans incompréhension": "le livrable a-t-il compris la demande comme le demandeur l'entend, sans glisser vers une autre demande ?",
};

// ---- outils -------------------------------------------------------------------------------------------------------------------------------------------------------------
const sha = (x) => createHash("sha256").update(x).digest("hex");
const shaFichier = (f) => sha(readFileSync(f));
const court = (h) => String(h || "").slice(0, 16);
const lireTexte = (f) => readFileSync(f, "utf8").replace(/^\uFEFF/, "");
const estFichier = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
const estDossier = (f) => { try { return statSync(f).isDirectory(); } catch { return false; } };
const dedans = (enfant, parent) => (resolve(enfant) + sep).toLowerCase().startsWith((resolve(parent) + sep).toLowerCase());
const sousDepot = (d) => { for (let x = resolve(d); ; x = dirname(x)) { if (existsSync(join(x, ".git"))) return x; if (dirname(x) === x) return null; } };
const maintenant = () => new Date().toISOString();
/** Un texte UTF-8 valide se relit à l'identique : un octet qui ne se décode pas ne rend pas le même contenu une fois réencodé. */
const texteUtf8 = (f) => { const b = readFileSync(f); const t = b.toString("utf8"); return Buffer.from(t, "utf8").equals(b) ? t : null; };
const lignesJsonl = (f) => { let t = ""; try { t = readFileSync(f, "utf8"); } catch { return []; } return t.split("\n").filter((x) => x.trim()).flatMap((l) => { try { const x = JSON.parse(l); return x && typeof x === "object" ? [x] : []; } catch { return []; } }); };
/** Les fichiers d'un dossier, chemins relatifs à barres obliques, triés. */
function listerFichiers(d, rel = "") {
  if (!estDossier(d)) return [];
  return readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => {
    const p = join(d, e.name), r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listerFichiers(p, r) : e.isFile() ? [{ rel: r, chemin: p }] : [];
  });
}
/** Écrit à côté puis renomme : une interruption ne laisse jamais un état à moitié écrit (même règle que trio-etat.json). */
function ecrireAtomique(f, texte) {
  const t = `${f}.tmp`;
  writeFileSync(t, texte);
  for (let essai = 0; essai < 3; essai++) { try { renameSync(t, f); return; } catch { /* rejoué */ } }
  writeFileSync(f, texte); rmSync(t, { force: true });
}

// ---- blocs marqués : la demande d'origine et la version précédente, portées mot pour mot -------------------------------------------------------------------------------
const debutBloc = (type, attributs = "") => `<!-- ${MARQUE}:${type}:debut${attributs ? ` ${attributs}` : ""} -->`;
const finBloc = (type) => `<!-- ${MARQUE}:${type}:fin -->`;
/** Un texte porté mot pour mot entre 2 marqueurs : la ligne de début, le texte tel quel, la ligne de fin. */
export const bloc = (type, texte, attributs = "") => `${debutBloc(type, attributs)}\n${texte}\n${finBloc(type)}`;
/** Le texte d'un bloc, tel quel ; null quand le bloc manque ou n'est pas fermé. */
export function extraireBloc(texte, type) {
  const t = String(texte ?? ""), i = t.indexOf(`<!-- ${MARQUE}:${type}:debut`);
  if (i < 0) return null;
  const finLigne = t.indexOf("-->\n", i);
  if (finLigne < 0) return null;
  const debut = finLigne + 4, j = t.indexOf(`\n${finBloc(type)}`, debut - 1);
  return j < 0 ? null : t.slice(debut, Math.max(debut, j));
}
/** Le texte d'une consigne sans les blocs de la demande et de la version précédente : ce que le contrôle de l'aveugle lit. */
const horsBlocsCommuns = (texte) => ["demande", "precedente"].reduce((t, type) => {
  const i = t.indexOf(`<!-- ${MARQUE}:${type}:debut`), j = t.indexOf(finBloc(type), i);
  return i < 0 || j < 0 ? t : `${t.slice(0, i)}${t.slice(j + finBloc(type).length)}`;
}, String(texte ?? ""));

// ---- les gardes : chacune rend null, ou le message du refus -------------------------------------------------------------------------------------------------------------
/** Règle 1 : la consigne porte la demande d'origine mot pour mot, à l'empreinte scellée par `ouvrir`. */
export function gardeDemande(consigne, demande) {
  const t = extraireBloc(consigne, "demande");
  if (t === null) return "demande d'origine absente de la consigne : toute consigne envoyée à un tiers la porte mot pour mot entre ses 2 marqueurs ; rien n'est lancé";
  const releve = sha(t);
  if (releve !== demande.empreinte) return `demande d'origine altérée dans la consigne : empreinte relevée ${court(releve)}, scellée ${court(demande.empreinte)} par ouvrir ; elle se porte mot pour mot, rien n'est lancé`;
  return null;
}
/** Règle 7 : la consigne d'une phase porte la version consolidée de la précédente, à l'empreinte scellée par `consolider`. */
export function gardePrecedente(consigne, precedente) {
  if (!precedente) return null;
  const t = extraireBloc(consigne, "precedente");
  if (t === null) return `version consolidée de la phase ${precedente.phase} absente de la consigne : chaque phase part de la version consolidée de la précédente ; rien n'est lancé`;
  const releve = sha(t);
  if (releve !== precedente.empreinte) return `version consolidée de la phase ${precedente.phase} altérée dans la consigne : empreinte relevée ${court(releve)}, scellée ${court(precedente.empreinte)} par consolider ; rien n'est lancé`;
  return null;
}
/** Règle 8 : la consigne d'isto porte les 9 qualités du porteur, chacune entre guillemets, en question à rejouer. */
export function gardeQualites(consigne) {
  const manquantes = QUALITES_ISTO.filter((q) => !String(consigne ?? "").includes(`« ${q} »`));
  return manquantes.length ? `consigne d'isto incomplète : ${manquantes.length} qualité(s) du porteur manquante(s) (${manquantes.map((q) => `« ${q} »`).join(", ")}) ; les 9 se portent mot pour mot en questions à rejouer, rien n'est lancé` : null;
}
/** Règle 4 : un texte que le juge lit ne nomme aucun modèle ni agent (Claude compris), en mode strict, hors des 2 textes communs à toutes les productions. `chemins` : les
 *  chemins que le texte cite et qui sont communs à toutes les productions (le dossier de présentation) ; un nom d'agent dans le dossier de la chaîne (un dossier temporaire
 *  de session « …\claude\… ») ne désigne aucun auteur. */
export function gardeAveugle(texte, quoi = "la consigne du juge", chemins = []) {
  const t = chemins.filter(Boolean).reduce((x, c) => x.split(c).join("[chemin]"), horsBlocsCommuns(texte)), masque = masquer(t, "\u0000", { strict: true });
  if (masque === t) return null;
  const n = masque.split("\u0000").length - 1, ligne = t.slice(0, masque.indexOf("\u0000")).split("\n").length;
  return `aveugle : ${quoi} nomme un auteur (${n} occurrence(s) d'un nom de modèle ou d'agent, la première à la ligne ${ligne}, hors de la demande d'origine et de la version précédente) : le juge ne lit aucun nom d'auteur`;
}
/** Règle 3 : le dossier que les tiers reçoivent ne porte jamais la production de Claude de la même phase (ni son chemin, ni un fichier de même contenu hors des fichiers scellés). */
export function gardeCloisonnement(dossierEntree, scelles, production) {
  if (dedans(production.chemin, dossierEntree)) return `cloisonnement : la production de Claude (${production.chemin}) est rangée dans le dossier que les tiers reçoivent (${dossierEntree}) ; un tiers ne reçoit jamais la production d'un autre, rien n'est lancé`;
  for (const { rel, chemin } of listerFichiers(dossierEntree)) {
    const e = shaFichier(chemin);
    if (scelles[rel] === e) continue;
    if (e === production.empreinte) return `cloisonnement : le dossier que les tiers reçoivent porte la production de Claude de cette phase (${rel}) ; un tiers ne reçoit jamais la production d'un autre, rien n'est lancé`;
  }
  return null;
}
/** Le dossier que les tiers reçoivent est celui que la préparation a scellé : ni fichier de plus, ni fichier manquant, ni fichier modifié. Lot trio-critique : `quoi` et `porte`
 *  nomment le dossier d'un critique sans son chemin (qui nommerait le tiers) ; leur défaut garde le message de la version 1.28.0. */
export function gardeEntree(dossierEntree, scelles, { quoi = `dossier des tiers modifié depuis sa préparation (${dossierEntree})`, porte = "la demande et la version précédente scellées" } = {}) {
  const vus = listerFichiers(dossierEntree), noms = new Set(vus.map((x) => x.rel));
  const plus = vus.filter((x) => !(x.rel in scelles)).map((x) => x.rel), manquants = Object.keys(scelles).filter((r) => !noms.has(r));
  const changes = vus.filter((x) => x.rel in scelles && shaFichier(x.chemin) !== scelles[x.rel]).map((x) => x.rel);
  if (plus.length || manquants.length || changes.length) return `${quoi} : ${[plus.length ? `en plus : ${plus.join(", ")}` : "", manquants.length ? `manquant : ${manquants.join(", ")}` : "", changes.length ? `modifié : ${changes.join(", ")}` : ""].filter(Boolean).join(" ; ")} ; il ne porte que ${porte}, rien n'est lancé`;
  return null;
}
/** Règle 5 : la rubrique scellée par `ouvrir` est présente, inchangée et valide. Rend { rubrique } ou { message }. */
export function verifierRubrique(sceau) {
  if (!sceau || !estFichier(sceau.chemin)) return { message: `rubrique scellée absente (${sceau && sceau.chemin}) : elle se scelle à l'ouverture de la chaîne, avant toute production, et ne change plus` };
  const releve = shaFichier(sceau.chemin);
  if (releve !== sceau.empreinte) return { message: `rubrique changée en cours de chaîne : empreinte relevée ${court(releve)}, scellée ${court(sceau.empreinte)} le ${sceau.scelle_le} avant la première production ; une rubrique ne change pas en cours de chaîne, une chaîne neuve s'ouvre avec une rubrique neuve` };
  const l = lireRubrique(sceau.chemin);
  return l.message ? { message: l.message } : { rubrique: l.rubrique };
}

/** Un extrait se retrouve dans un texte, espaces normalisés, entier ou par fragments séparés par « … » ou « ... », dans l'ordre ; 15 caractères comparés au moins. */
export function extraitRetrouve(extrait, texte) {
  const norme = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const fragments = norme(extrait).split(/\s*(?:…|\.\.\.)\s*/).map((x) => x.trim()).filter(Boolean);
  if (fragments.join("").length < EXTRAIT_MIN) return { ok: false, motif: `extrait de moins de ${EXTRAIT_MIN} caractères : non vérifiable` };
  const t = norme(texte);
  let depuis = 0;
  for (const f of fragments) { const i = t.indexOf(f, depuis); if (i < 0) return { ok: false, motif: "extrait introuvable dans la production d'où il est dit venir" }; depuis = i + f.length; }
  return { ok: true };
}

/** Un message qui porte un seul objet JSON, entier ou dans un seul bloc ```json (la réponse du juge, enregistrée telle quelle). Rend { objet } ou { motif }. */
export function lireBlocJson(texte) {
  const t = String(texte ?? "").replace(/^\uFEFF/, "").trim();
  const objet = (s) => { try { const j = JSON.parse(s); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; } };
  if (objet(t)) return { objet: objet(t) };
  const blocs = [...t.matchAll(/```json[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```/gi)].map((m) => m[1]);
  if (blocs.length !== 1) return { motif: blocs.length ? `le jugement porte ${blocs.length} blocs json : un seul est attendu` : "le jugement n'est ni un objet JSON ni un message qui porte un bloc ```json" };
  const j = objet(blocs[0].trim());
  return j ? { objet: j } : { motif: "le bloc json du jugement n'est pas un objet JSON lisible" };
}

/**
 * Règle 6 : le jugement du juge neuf, contrôlé contre la présentation. { presentation, notes, base, reprises: [{lettre, extrait, raison?}], ecartes: [{lettre, motif, extrait | element}] }.
 * Rend { message } ou { scores, rangs, base, reprises, ecartes }. `productions` : { lettre: texte présenté }.
 */
export function jugerJugement(j, { lettres, rubrique, empreintePresentation, productions }) {
  if (!j || typeof j !== "object") return { message: "jugement illisible : un objet JSON est attendu" };
  if (j.presentation !== empreintePresentation) return { message: `jugement d'une autre présentation : empreinte ${court(j.presentation) || "absente"}, attendue ${empreintePresentation} (recopiée de la consigne du juge)` };
  const n = noterVariantes(rubrique, j.notes, lettres);
  if (n.message) return { message: `jugement : ${n.message.replace(/^notes : /, "notes : ")}` };
  if (!lettres.includes(j.base)) return { message: `jugement : base attendue, la lettre de la production la mieux notée (${lettres.join(", ")}) ; reçu ${JSON.stringify(j.base ?? null)}` };
  if (n.rangs[j.base] !== 1) return { message: `jugement : la base ${j.base} n'est pas la production la mieux notée (rang ${n.rangs[j.base]}, ${n.scores[j.base]} contre ${n.scores[n.classement[0]]} pour ${n.classement[0]}) : la consolidation part de la mieux notée` };
  if (!Array.isArray(j.reprises)) return { message: "jugement sans liste de reprises : `reprises` est une liste, vide quand la base se garde entière" };
  if (!Array.isArray(j.ecartes)) return { message: "jugement sans liste d'écartés : `ecartes` liste ce que les autres productions portent et que la consolidation ne reprend pas, chacun avec son motif ; rien ne s'efface sans motif" };
  const autres = lettres.filter((l) => l !== j.base);
  const lettreValide = (x, quoi, k) => (autres.includes(x) ? null : `jugement : ${quoi} n° ${k + 1} dit la lettre ${JSON.stringify(x ?? null)} ; attendue l'une de ${autres.join(", ")} (jamais la base ${j.base})`);
  const reprises = [], ecartes = [];
  for (const [k, r] of j.reprises.entries()) {
    if (!r || typeof r !== "object") return { message: `jugement : la reprise n° ${k + 1} n'est pas un objet { lettre, extrait }` };
    const l = lettreValide(r.lettre, "la reprise", k); if (l) return { message: l };
    const e = extraitRetrouve(r.extrait, productions[r.lettre]);
    if (!e.ok) return { message: `jugement : la reprise n° ${k + 1} (production ${r.lettre}) : ${e.motif} ; rien ne se reprend sur un extrait introuvable` };
    reprises.push({ lettre: r.lettre });
  }
  for (const [k, x] of j.ecartes.entries()) {
    if (!x || typeof x !== "object") return { message: `jugement : l'écarté n° ${k + 1} n'est pas un objet { lettre, motif, extrait | element }` };
    const l = lettreValide(x.lettre, "l'écarté", k); if (l) return { message: l };
    if (typeof x.motif !== "string" || [...x.motif.trim()].length < PREUVE_MIN || /<[^<>\r\n]+>/.test(x.motif)) return { message: `jugement : l'écarté n° ${k + 1} (production ${x.lettre}) porte un motif de moins de ${PREUVE_MIN} caractères, ou resté entre chevrons ; un écarté dit pourquoi il n'est pas repris` };
    if (typeof x.extrait === "string" && x.extrait.trim()) {
      const e = extraitRetrouve(x.extrait, productions[x.lettre]);
      if (!e.ok) return { message: `jugement : l'écarté n° ${k + 1} (production ${x.lettre}) : ${e.motif}` };
    } else if (typeof x.element !== "string" || [...x.element.trim()].length < PREUVE_MIN) return { message: `jugement : l'écarté n° ${k + 1} (production ${x.lettre}) ne dit pas ce qu'il écarte : un extrait copié de la production, ou un élément décrit en ${PREUVE_MIN} caractères au moins` };
    ecartes.push({ lettre: x.lettre });
  }
  const muettes = autres.filter((l) => !ecartes.some((x) => x.lettre === l));
  if (muettes.length) return { message: `jugement : la production ${muettes.join(", ")} n'apparaît pas dans les écartés ; ce qu'une production autre que la base porte et que la consolidation ne reprend pas se liste avec son motif, rien ne s'efface sans motif` };
  return { scores: n.scores, rangs: n.rangs, base: j.base, reprises, ecartes };
}

// ---- lot trio-critique : les gardes et les contrôles du temps de critique ----------------------------------------------------------------------------------------------
/** Le temps de critique est actif dans cette chaîne. Une chaîne ouverte avant le lot (sans le champ) suit le parcours de la version 1.28.0. */
export const critiqueActive = (etat) => !!(etat && etat.critique && etat.critique.active === true);
const sceauCritique = (etat, active) => sha(`${etat.chaine}|critique=${active ? "active" : "retiree"}|${etat.debut}`);
/** Règle 20 : l'option de critique scellée par `ouvrir` n'a pas changé ; rend null, ou le message du refus. */
export function verifierOptionCritique(etat) {
  if (!etat || etat.critique === undefined) return null;
  const c = etat.critique;
  if (c && typeof c.active === "boolean" && c.empreinte === sceauCritique(etat, c.active)) return null;
  return `option de critique changée en cours de chaîne : phases-etat.json ne porte plus l'option scellée à l'ouverture (empreinte ${court(c && c.empreinte) || "absente"}) ; le temps de critique se garde ou se retire à phases ouvrir (${OPTION_SANS_CRITIQUE}), pour toute la chaîne, et ne change plus : une chaîne neuve s'ouvre avec l'autre choix`;
}
/** Règle 15 : la consigne porte le brief scellé de la phase, tel quel. */
export function gardeBrief(consigne, brief) {
  const t = String(brief ?? "").trim();
  return t && String(consigne ?? "").includes(t) ? null : "brief de la phase absent ou altéré dans la consigne : toute consigne du temps de critique porte le brief scellé de la phase, tel quel ; rien n'est lancé";
}
/** Règle 13 : le dossier d'un critique ne porte ni sa propre production (`propre` : l'empreinte du fichier présenté sous sa lettre), ni la critique d'un autre (`critiques`). */
export function gardeCloisonnementCritique(dossierEntree, { propre, critiques = [] }) {
  for (const { rel, chemin } of listerFichiers(dossierEntree)) {
    const e = shaFichier(chemin), nom = masquer(rel, MASQUE_CRITIQUE, { strict: true });
    if (e === propre) return `cloisonnement : le dossier du critique porte sa propre production (${nom}) ; un critique ne relit que les productions des autres, rien n'est lancé`;
    if (critiques.includes(e)) return `cloisonnement : le dossier du critique porte la critique d'un autre participant (${nom}) ; chaque critique se fait seule, rien n'est lancé`;
  }
  return null;
}
/** Règle 14 : aucun fichier du dossier d'un critique ne nomme un auteur, ni par son nom de fichier, ni par son texte ; `communs` (la demande, la version précédente) sont communs
 *  à toutes les productions et ne désignent aucun auteur. */
export function gardeAveugleDossier(dossierEntree, communs = []) {
  for (const { rel, chemin } of listerFichiers(dossierEntree)) {
    const nom = masquer(rel, MASQUE_CRITIQUE, { strict: true });
    if (nom !== rel) return `aveugle : un fichier du dossier du critique nomme un auteur par son nom (${nom}) ; le critique ne lit aucun nom d'auteur, rien n'est lancé`;
    if (communs.includes(rel)) continue;
    const t = texteUtf8(chemin);
    if (t !== null && masquer(t, "\u0000", { strict: true }) !== t) return `aveugle : le fichier ${nom} du dossier du critique nomme un auteur (un nom de modèle ou d'agent hors de la demande et de la version précédente) ; le critique ne lit aucun nom d'auteur, rien n'est lancé`;
  }
  return null;
}
/**
 * Règle 16 : une critique { lettre, gravite, extrait, constat } visant l'une des `lettres`, d'une gravité de l'échelle, dont l'extrait se retrouve dans la production visée
 * (`productions` : { lettre: texte présenté }). Rend { critique } (normalisée) ou { code, motif }.
 */
export function controlerCritique(c, { lettres, productions }) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return { code: "illisible", motif: "une critique est un objet { lettre, gravite, extrait, constat }" };
  const lettre = typeof c.lettre === "string" ? c.lettre.trim().toUpperCase() : null;
  if (!lettres.includes(lettre)) return { code: "lettre", motif: `lettre ${JSON.stringify(c.lettre ?? null)} : attendue l'une de ${lettres.join(", ")}, les productions que ce critique relit` };
  const gravite = typeof c.gravite === "string" ? c.gravite.trim().toLowerCase() : null;
  if (!GRAVITES_CRITIQUE.includes(gravite)) return { code: "gravite", motif: `gravité ${JSON.stringify(c.gravite ?? null)} (production ${lettre}) : attendue grave, majeur ou mineur` };
  const constat = typeof c.constat === "string" ? c.constat.trim() : "";
  if ([...constat].length < PREUVE_MIN || /<[^<>\r\n]+>/.test(constat)) return { code: "constat", motif: `constat de moins de ${PREUVE_MIN} caractères, ou resté entre chevrons (production ${lettre})` };
  if (typeof c.extrait !== "string") return { code: "extrait", motif: `extrait absent (production ${lettre})` };
  if ([c.extrait, constat].some((x) => x.includes(`<!-- ${MARQUE}:`))) return { code: "marqueur", motif: `la critique porte un marqueur réservé (« <!-- ${MARQUE}: »)` };
  const e = extraitRetrouve(c.extrait, productions[lettre]);
  if (!e.ok) return { code: "extrait", motif: `${e.motif} (production ${lettre})` };
  return { critique: { lettre, gravite, extrait: c.extrait.replace(/\s+/g, " ").trim(), constat } };
}
/** Les paragraphes (blocs séparés par une ligne vide) qu'un extrait touche dans un texte, espaces normalisés, fragments dans l'ordre ; null quand il ne s'y retrouve pas. */
export function paragraphesTouches(extrait, texte) {
  const norme = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const paras = String(texte ?? "").split(/\r?\n[ \t]*\r?\n/).map(norme).filter(Boolean);
  const fragments = norme(extrait).split(/\s*(?:…|\.\.\.)\s*/).map((x) => x.trim()).filter(Boolean);
  if (!fragments.length) return null;
  const plein = paras.join(" "), bornes = [];
  for (let o = 0, k = 0; k < paras.length; o += paras[k].length + 1, k++) bornes.push([o, o + paras[k].length]);
  let depuis = 0, debut = null;
  for (const f of fragments) { const i = plein.indexOf(f, depuis); if (i < 0) return null; if (debut === null) debut = i; depuis = i + f.length; }
  return new Set(bornes.flatMap(([a, b], k) => (debut < b && depuis > a ? [k] : [])));
}
/**
 * Règle 18 : les jugements des critiques que le juge rend, [{ n, fondee: true|false, preuve, raison? }] : chaque critique grave ou majeure du lot en a un, aucune n'en a deux,
 * et la preuve est un passage relu dans la production visée. Rend { message } ou { jugees: [{ n, fondee }], fondees: [n] }.
 */
export function jugerCritiques(liste, lot, productions) {
  const aJuger = lot.filter((c) => GRAVITES_A_JUGER.includes(c.gravite)).map((c) => c.n);
  if ((liste === undefined || liste === null) && !aJuger.length) return { jugees: [], fondees: [] };
  if (!Array.isArray(liste)) return { message: `jugement sans liste de critiques : \`critiques\` dit, pour chacune des ${aJuger.length} critique(s) grave(s) ou majeure(s) (n° ${aJuger.join(", ")}), si elle est fondée, preuve relue dans la production visée` };
  const vus = new Map();
  for (const [k, x] of liste.entries()) {
    if (!x || typeof x !== "object") return { message: `jugement : l'entrée n° ${k + 1} de critiques n'est pas un objet { n, fondee, preuve }` };
    const c = lot.find((y) => y.n === x.n);
    if (!c) return { message: `jugement : l'entrée n° ${k + 1} de critiques désigne la critique ${JSON.stringify(x.n ?? null)}, absente de la consigne du juge (n° 1 à ${lot.length})` };
    if (vus.has(c.n)) return { message: `jugement : la critique n° ${c.n} est jugée deux fois` };
    if (typeof x.fondee !== "boolean") return { message: `jugement : la critique n° ${c.n} ne dit pas si elle est fondée (\`fondee\` : true ou false)` };
    const e = extraitRetrouve(typeof x.preuve === "string" ? x.preuve : "", productions[c.lettre]);
    if (!e.ok) return { message: `jugement : la preuve de la critique n° ${c.n} (production ${c.lettre}) : ${e.motif} ; la preuve est un passage relu dans la production visée, copié tel quel` };
    vus.set(c.n, x.fondee);
  }
  const oubliees = aJuger.filter((n) => !vus.has(n));
  if (oubliees.length) return { message: `jugement : ${oubliees.length} critique(s) grave(s) ou majeure(s) sans jugement (n° ${oubliees.join(", ")}) ; le juge dit pour chacune si elle est fondée, preuve relue dans la production visée` };
  return { jugees: [...vus.entries()].map(([n, fondee]) => ({ n, fondee })), fondees: [...vus.entries()].filter(([, f]) => f).map(([n]) => n) };
}
/** Règle 19 : les critiques fondées dont un sort est dû, celles qui visent la base ou un paragraphe qu'une reprise touche dans la même production. `reprises` : [{ lettre, extrait }]. */
export function sortsDus({ fondees, lot, base, reprises, productions }) {
  return fondees.filter((n) => {
    const c = lot.find((x) => x.n === n);
    if (!c) return false;
    if (c.lettre === base) return true;
    const pc = paragraphesTouches(c.extrait, productions[c.lettre]);
    return !!pc && reprises.some((r) => { if (r.lettre !== c.lettre) return false; const pr = paragraphesTouches(r.extrait, productions[r.lettre]); return !!pr && [...pr].some((k) => pc.has(k)); });
  });
}
const sansAccent = (s) => String(s ?? "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Règle 19 : les sorts que Claude déclare, { sorts: [{ n, sort: "traitée" | "écartée", motif? }] } ; chaque critique due en a un, un écart dit son motif. Rend { message } ou { traitees, ecartees }. */
export function jugerSorts(objet, dus, lot) {
  const liste = objet && typeof objet === "object" && Array.isArray(objet.sorts) ? objet.sorts : null;
  if (!liste) return { message: "sorts illisibles : un objet { \"sorts\": [ { \"n\": 3, \"sort\": \"traitée\" }, { \"n\": 5, \"sort\": \"écartée\", \"motif\": \"…\" } ] } est attendu" };
  const sorts = new Map();
  for (const [k, x] of liste.entries()) {
    if (!x || typeof x !== "object") return { message: `sorts : l'entrée n° ${k + 1} n'est pas un objet { n, sort, motif }` };
    if (!lot.some((c) => c.n === x.n)) return { message: `sorts : l'entrée n° ${k + 1} désigne la critique ${JSON.stringify(x.n ?? null)}, absente du lot (n° 1 à ${lot.length})` };
    if (sorts.has(x.n)) return { message: `sorts : la critique n° ${x.n} a deux sorts` };
    const s = sansAccent(x.sort);
    if (!["traitee", "ecartee"].includes(s)) return { message: `sorts : la critique n° ${x.n} a le sort ${JSON.stringify(x.sort ?? null)} ; attendu « traitée » (la version consolidée y répond) ou « écartée » (avec son motif)` };
    if (s === "ecartee" && (typeof x.motif !== "string" || [...x.motif.trim()].length < PREUVE_MIN || /<[^<>\r\n]+>/.test(x.motif))) return { message: `sorts : la critique n° ${x.n} est écartée sans motif de ${PREUVE_MIN} caractères au moins, ou resté entre chevrons ; une critique fondée ne s'écarte pas sans dire pourquoi` };
    sorts.set(x.n, s);
  }
  const sansSort = dus.filter((n) => !sorts.has(n));
  if (sansSort.length) return { message: `sorts : ${sansSort.length} critique(s) fondée(s) sans sort (n° ${sansSort.join(", ")}) ; chacune vise la base ou un élément repris : elle se déclare traitée dans la version consolidée, ou écartée avec son motif` };
  return { traitees: dus.filter((n) => sorts.get(n) === "traitee"), ecartees: dus.filter((n) => sorts.get(n) === "ecartee") };
}

// ---- les consignes ------------------------------------------------------------------------------------------------------------------------------------------------------
/** La consigne d'une phase de production : la même pour Claude et pour les 2 tiers. */
export function consigneProduction({ nom, rang, total, livrable, demande, empreinteDemande, precedente, brief }) {
  return [
    `# Phase ${nom} (${rang} sur ${total}) d'une demande au Trio`, "",
    "Tu produis ta propre version de cette phase, seul, depuis la demande d'origine. Tu ne vois la production d'aucun autre participant de cette phase, et aucun ne voit la tienne : les productions sont ensuite présentées sous des lettres tirées au hasard à un juge neuf, puis consolidées, et la version consolidée ouvre la phase suivante.", "",
    "## La demande d'origine, mot pour mot", "",
    "Le texte entre les 2 marqueurs est celui du demandeur, tel qu'il l'a écrit ; le même texte est dans DEMANDE.md de ton dossier. Il prime sur tout le reste de cette consigne.", "",
    bloc("demande", demande, `empreinte=${court(empreinteDemande)}`), "",
    ...(precedente ? [`## La version consolidée de la phase précédente (${precedente.phase})`, "",
      `Elle a été consolidée à l'aveugle depuis les productions de la phase ${precedente.phase} ; le même texte est dans ${precedente.fichier} de ton dossier. Tu pars d'elle et de la demande d'origine.`, "",
      bloc("precedente", precedente.texte, `phase=${precedente.phase} empreinte=${court(precedente.empreinte)}`), ""] : []),
    "## Ce que cette phase demande", "", String(brief).trim(), "",
    "## Ce que tu rends", "",
    `Écris ta production complète dans le fichier ${livrable}, à la racine de ton dossier, et dans aucun autre fichier. Elle est autoportante : le juge la lit seule, à côté des autres, sans ton compte rendu. Ne recopie ni cette consigne ni la demande en tête de ta production.`, "",
  ].join("\n");
}
/** La consigne de la phase isto : le test du lecteur sur le livrable consolidé, la demande d'origine mot pour mot, les 9 qualités en questions à rejouer. */
export function consigneIsto({ rang, total, livrable, demande, empreinteDemande }) {
  return [
    `# Phase isto (${rang} sur ${total}) d'une demande au Trio : le test du lecteur`, "",
    `Tu relis à charge le livrable consolidé de cette demande, le fichier ${livrable} de ton dossier, comme le lecteur qui l'a demandé. Tu n'as écrit aucune de ses versions ; le livrable a été consolidé phase après phase depuis plusieurs productions.`, "",
    "## La demande d'origine, mot pour mot", "",
    "Le texte entre les 2 marqueurs est celui du demandeur, tel qu'il l'a écrit ; le même texte est dans DEMANDE.md de ton dossier. Le livrable se juge contre lui.", "",
    bloc("demande", demande, `empreinte=${court(empreinteDemande)}`), "",
    "## Comment tu lis", "",
    `1. Lis d'abord la demande d'origine, puis ${livrable} en entier, et essaie l'usage que la demande vise : fais ce que le demandeur fera du livrable, avec lui seul.`,
    "2. Ensuite seulement, si ton dossier porte CAPTURE-ISTO.md ou FIL-ISTO.md (la capture de l'intention et le fil de la demande), lis-les et vérifie que le livrable sert l'usage, le critère de succès et les questions qu'ils nomment.",
    "3. Rejoue chacune des 9 questions ci-dessous sur le livrable. Un défaut se relève sous la question qu'il enfreint ; une question tenue ne se relève pas.", "",
    "## Les 9 questions à rejouer, les qualités du porteur mot pour mot", "",
    ...QUALITES_ISTO.map((q, i) => `- Q${i + 1} « ${q} » : ${QUESTIONS_ISTO[q]}`), "",
    "## Ce que tu rends", "",
    `Un objet JSON : { "propositions": [ { "titre": "le défaut en une phrase", "gravite": "grave | majeur | mineur", "qualite": "l'une des 9 qualités ci-dessus, mot pour mot", "fichier": "${livrable}", "ligne": 12, "extrait": "le passage copié tel quel du fichier à cette ligne", "preuve": "ce qui montre le défaut", "correction": "ce qui le corrige" } ] }. Une liste vide dit qu'aucune des 9 questions ne trouve de défaut.`, "",
  ].join("\n");
}
/**
 * Lot trio-critique : la consigne d'un critique, Claude ou un tiers. Il relit à charge les productions des autres (`lettres`, `fichiers` : lettre → chemin relatif), sous leurs
 * lettres ; elle porte la demande d'origine mot pour mot, la version précédente quand elle existe et le brief de la phase. `dossier` : le dossier où Claude lit les
 * productions (la présentation) ; absent, le critique les lit dans son propre dossier. Aucun nom d'auteur, aucune phase hors de la chaîne. Rend le texte.
 */
export function consigneCritique({ nom, rang, total, demande, empreinteDemande, precedente, brief, lettres, fichiers, dossier = null }) {
  const une = lettres.length === 1, ou = dossier ? `du dossier ${dossier}` : "de ton dossier";
  const pieces = dossier ? "" : ` Ton dossier porte aussi DEMANDE.md et BRIEF.md${precedente ? `, et ${precedente.fichier}` : ""} : les mêmes textes que ci-dessous.`;
  return [
    `# Critique croisée de la phase ${nom} (${rang} sur ${total}) d'une demande au Trio`, "",
    `Tu relis à charge ${une ? "une production" : `${lettres.length} productions`} de cette phase, ${une ? "écrite par un autre participant et présentée sous une lettre tirée" : "écrites chacune par un autre participant et présentées sous des lettres tirées"} au hasard : ${lettres.map((l) => `la production ${l}`).join(" et ")}. Tu n'en as écrit aucune, et tu ne sais pas qui les a écrites. Ta critique rejoint sans nom d'auteur celles des autres participants : un juge neuf les vérifie dans la production visée avant de classer les productions, et la version consolidée de la phase répond à celles qu'il juge fondées.${pieces}`, "",
    "## La demande d'origine, mot pour mot", "",
    "Le texte entre les 2 marqueurs est celui du demandeur, tel qu'il l'a écrit. Chaque production se juge contre lui.", "",
    bloc("demande", demande, `empreinte=${court(empreinteDemande)}`), "",
    ...(precedente ? [`## La version consolidée de la phase précédente (${precedente.phase}), commune à toutes les productions`, "", bloc("precedente", precedente.texte, `phase=${precedente.phase} empreinte=${court(precedente.empreinte)}`), ""] : []),
    "## Ce que la phase demandait à chaque production", "", String(brief).trim(), "",
    `## ${une ? "La production" : "Les productions"} à critiquer`, "",
    ...lettres.map((l) => `- Production ${l} : \`${fichiers[l]}\` ${ou}.`), "",
    "## Comment tu critiques", "",
    `1. Lis la demande d'origine, puis ${une ? "la production" : "chaque production"} en entier.`,
    "2. Relève ce qui dessert la demande d'origine ou ce que la phase demandait : un manque, une erreur, une contradiction, un contresens, un écart à la demande. Chaque critique vise une seule production, sur un passage précis.",
    "3. Ne note pas les productions, ne les classe pas et n'écris pas ta propre version : le juge classe, la consolidation réécrit.",
    "4. La gravité : « grave » quand le défaut ferait refuser le livrable au demandeur ; « majeur » pour un défaut qu'il verrait et ferait corriger ; « mineur » pour un défaut de forme.", "",
    "## Ce que tu rends", "",
    `Un objet JSON : { "critiques": [ { "lettre": "${lettres[0]}", "gravite": "grave | majeur | mineur", "fichier": "${fichiers[lettres[0]]}", "ligne": 12, "extrait": "le passage visé, au moins 15 caractères copiés tels quels de la production à cette ligne", "constat": "ce qui ne va pas, et pourquoi au regard de la demande d'origine" } ] }. L'extrait se copie tel quel ; des morceaux d'un même passage se séparent par « … », dans l'ordre. Une critique dont l'extrait ne se retrouve pas dans la production visée est écartée avant le juge. Une liste vide dit qu'aucune production ne prête à critique.`, "",
  ].join("\n");
}
/**
 * La consigne du juge neuf, autoportante : il ne lit qu'elle (et le dossier de présentation quand une production ne s'y écrit pas). Rend le texte.
 * Lot trio-critique : `critiques` (le lot vérifié, [{ n, lettre, gravite, extrait, constat }], sans auteur) se range sous la production que chacune vise, et le jugement dit
 * pour chaque critique grave ou majeure si elle est fondée. Sans `critiques`, le texte est celui de la version 1.28.0.
 */
export function consigneJuge({ nom, rang, total, demande, empreinteDemande, precedente, brief, rubrique, empreintePresentation, productions, dossierPresentation, critiques = null }) {
  const lettres = Object.keys(productions).sort(), horsTexte = lettres.filter((l) => productions[l].texte === null || productions[l].captures);
  const avecCritiques = Array.isArray(critiques), aJuger = avecCritiques ? critiques.filter((c) => GRAVITES_A_JUGER.includes(c.gravite)) : [];
  const sousProduction = (l) => {
    if (!avecCritiques) return [];
    const visent = critiques.filter((c) => c.lettre === l);
    return [`#### Les critiques qui visent la production ${l}`, "", ...(visent.length ? visent.map((c) => `- Critique n° ${c.n} (${c.gravite}) : « ${c.extrait} » : ${c.constat}`) : ["Aucune critique vérifiée ne vise cette production."]), ""];
  };
  return [
    `# Jugement à l'aveugle d'une phase du Trio : ${nom} (${rang} sur ${total})`, "",
    `Tu es un juge neuf : tu n'as écrit aucune des ${lettres.length} productions que tu lis, et tu ne sais pas qui les a écrites ; leurs lettres sont tirées au hasard. Lis ce fichier en entier, puis rends ton jugement. ${horsTexte.length ? `N'ouvre aucun autre fichier que celui-ci et, pour les productions ${horsTexte.join(", ")}, leur dossier sous ${dossierPresentation}.` : "N'ouvre aucun autre fichier : tout ce qu'il faut juger est ici."}`, "",
    ...(avecCritiques ? [`Sous chaque production, les critiques que les autres participants en ont faites, sans nom d'auteur : ${critiques.length} critique(s) dont l'extrait a été retrouvé dans la production visée, numérotées de 1 à ${critiques.length}. Elles éclairent ton jugement, elles ne le font pas : tu les relis dans la production avant de dire si elles sont fondées.`, ""] : []),
    `Empreinte de la présentation, à recopier dans ton jugement : ${empreintePresentation}`, "",
    "## La demande d'origine, mot pour mot", "",
    bloc("demande", demande, `empreinte=${court(empreinteDemande)}`), "",
    ...(precedente ? [`## La version consolidée de la phase précédente (${precedente.phase}), commune à toutes les productions`, "", bloc("precedente", precedente.texte, `phase=${precedente.phase} empreinte=${court(precedente.empreinte)}`), ""] : []),
    "## Ce que la phase demandait", "", String(brief).trim(), "",
    "## La rubrique, scellée avant toute production", "",
    `Échelle : de ${rubrique.echelle.min} à ${rubrique.echelle.max}. Chaque production se note sur chaque critère, et sur eux seuls.`, "",
    "| Critère | Libellé | Poids |", "|---|---|---|",
    ...rubrique.criteres.map((c) => `| ${c.id} | ${c.libelle} | ${c.poids} |`), "",
    "## Les productions", "",
    ...lettres.flatMap((l) => [...(productions[l].texte === null
      ? [`### Production ${l}`, "", `Trop longue ou non textuelle pour s'écrire ici : lis-la dans ${productions[l].chemin}${productions[l].captures ? `, captures sous ${productions[l].captures}` : ""}.`, ""]
      : [`### Production ${l}`, "", ...(productions[l].captures ? [`Captures à 375 et 1 280 px : ${productions[l].captures}.`, ""] : []), `<!-- ${MARQUE}:production:${l}:debut -->`, productions[l].texte, `<!-- ${MARQUE}:production:${l}:fin -->`, ""]), ...sousProduction(l)]),
    "## Ce que tu rends", "",
    "Un seul bloc ```json, à la fin de ta réponse, de cette forme :", "",
    "```json",
    JSON.stringify({ presentation: empreintePresentation, notes: Object.fromEntries(lettres.map((l) => [l, Object.fromEntries(rubrique.criteres.map((c) => [c.id, rubrique.echelle.max]))])), base: lettres[0],
      reprises: lettres.length > 1 ? [{ lettre: lettres[1], extrait: "un passage d'au moins 15 caractères, copié tel quel de cette production", raison: "pourquoi il est meilleur que la base sur ce point" }] : [],
      // 2 formes montrées l'une après l'autre, jamais dans la même valeur : le 28/12/2026, un juge réel a recopié « element: … » DANS le champ extrait, et la consolidation a refusé son jugement.
      ecartes: lettres.slice(1).map((l, i) => (i % 2 === 0
        ? { lettre: l, extrait: "un passage copié tel quel de cette production", motif: "pourquoi la consolidation ne le reprend pas" }
        : { lettre: l, element: "ce qui est écarté, décrit en quelques mots, à la place d'un extrait", motif: "pourquoi la consolidation ne le reprend pas" })),
      ...(avecCritiques ? { critiques: (aJuger.length ? aJuger : critiques.slice(0, 1)).map((c) => ({ n: c.n, fondee: true, preuve: "le passage relu dans la production visée, au moins 15 caractères copiés tels quels", raison: "pourquoi la critique tient, ou ne tient pas" })) } : {}) }, null, 1),
    "```", "",
    "Règles du jugement :",
    "- `notes` : chaque production, sur chaque critère de la rubrique et sur eux seuls, un nombre dans l'échelle ; la note d'une production est la moyenne pondérée de ses critères.",
    "- `base` : la lettre de la production la mieux notée (ex æquo : l'une d'elles). La version consolidée part d'elle.",
    "- `reprises` : les éléments des autres productions meilleurs que la base sur un point, que la version consolidée reprend ; chacun dit sa lettre et cite un passage d'au moins 15 caractères copié tel quel de cette production (des morceaux d'un même passage se séparent par « … », dans l'ordre). Une liste vide garde la base entière.",
    "- `ecartes` : ce que les autres productions portent et que la consolidation ne reprend pas, chacun avec sa lettre, un extrait copié tel quel ou `element` (ce qui est écarté, décrit), et son `motif` (15 caractères au moins) ; chaque production autre que la base y figure au moins une fois. Rien ne s'efface : les productions restent au dossier de la phase.",
    ...(avecCritiques ? [`- \`critiques\` : pour chaque critique grave ou majeure ci-dessus${aJuger.length ? ` (n° ${aJuger.map((c) => c.n).join(", ")})` : " (aucune ici)"}, une entrée { n, fondee, preuve, raison } : \`fondee\` vaut true si la critique tient, false sinon ; \`preuve\` est le passage que tu as relu dans la production visée pour en juger, au moins 15 caractères copiés tels quels (pour un manque, le passage où l'élément manque). Une critique mineure peut avoir son entrée ; aucune n'en a deux.`] : []),
    "- Juge sur pièces, contre la demande d'origine et la rubrique : ni la longueur ni le style seuls ne font une meilleure note. Un passage que tu ne retrouves pas mot pour mot ne se cite pas.",
    // Essai réel du 28/12/2026 : un juge s'est corrigé en rendant un second bloc à la suite du premier ; le contrôle refuse 2 blocs.
    "- Un seul bloc json dans toute ta réponse : si tu corriges une entrée, corrige-la dans ce bloc, n'en ajoute pas un second.", "",
  ].join("\n");
}

// ---- l'état de la chaîne ------------------------------------------------------------------------------------------------------------------------------------------------
let sortieDemandee = null, commande = null;
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste: "phases", commande, ...corps }, null, 1) + "\n";
  if (sortieDemandee) { try { writeFileSync(sortieDemandee, s); } catch { /* la sortie standard reste */ } }
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message, corps = {}) => fin("REFUS", { message, ...corps }, 2);
function lireOptions(args, valeurs, drapeaux = []) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const k = args[i];
    if (drapeaux.includes(k)) { o[k] = true; continue; }
    if (!valeurs.includes(k)) refus(`option inconnue avec phases ${commande} : ${k} (attendues : ${[...valeurs, ...drapeaux].join(", ")})`);
    if (args[i + 1] === undefined || args[i + 1].startsWith("--")) refus(`${k} attend une valeur`);
    if (k in o) refus(`${k} donnée deux fois`);
    o[k] = args[++i];
  }
  sortieDemandee = o["--sortie"] ? resolve(o["--sortie"]) : null;
  return o;
}
function chargerChaine(o) {
  if (!o["--travail"]) refus(`phases ${commande} : --travail <dossier> attendu, le dossier de la chaîne qu'a créé phases ouvrir`);
  const travail = resolve(o["--travail"]), f = join(travail, FICHIER_ETAT);
  let etat = null; try { etat = JSON.parse(readFileSync(f, "utf8")); } catch { /* jugé ci-dessous */ }
  if (!etat || etat.version !== 1 || !Array.isArray(etat.phases)) refus(`phases ${commande} : ${FICHIER_ETAT} absent ou illisible dans ${travail} : une chaîne s'ouvre par phases ouvrir`);
  // Lot trio-critique (règle 20) : l'option de critique scellée par ouvrir se recontrôle à chaque commande.
  const mo = verifierOptionCritique(etat);
  if (mo) refus(mo);
  return { travail, etat, sauver: () => ecrireAtomique(f, JSON.stringify(etat, null, 1) + "\n") };
}
const dossierPhase = (travail, p) => join(travail, "phases", `${p.rang}-${p.nom}`);
const enLigne = (txt) => txt.replace(/\s+/g, " ").trim();
/** Les sceaux communs à chaque commande : la demande d'origine (règle 1) et la rubrique (règle 5). */
function verifierSceauxCommuns(travail, etat) {
  const f = join(travail, "demande.md");
  if (!estFichier(f) || shaFichier(f) !== etat.demande.empreinte) refus(`demande d'origine altérée : ${f} ne porte plus le texte scellé le ${etat.demande.scelle_le} (empreinte ${court(etat.demande.empreinte)}) ; elle ne change pas en cours de chaîne, rien n'est lancé`);
  const r = verifierRubrique(etat.rubrique);
  if (r.message) refus(r.message);
  return { demande: lireTexte(f), rubrique: r.rubrique };
}
/** Le livrable d'une phase : `<nom>.md` avant la conception, le livrable de la chaîne à partir d'elle (ou à la dernière phase de production, sans conception). */
const livrableDe = (noms, i, livrable) => { const k = noms.includes("conception") ? noms.indexOf("conception") : noms.length - 1; return i >= k ? livrable : `${noms[i]}.md`; };

/** Prépare la phase d'indice i : son dossier, le dossier des tiers (entree), sa consigne, et leurs sceaux. La phase précédente est consolidée. */
function preparerPhase(travail, etat, i) {
  const p = etat.phases[i], dossier = dossierPhase(travail, p), entree = join(dossier, "entree");
  rmSync(entree, { recursive: true, force: true }); mkdirSync(entree, { recursive: true });
  const demande = lireTexte(join(travail, "demande.md"));
  writeFileSync(join(entree, "DEMANDE.md"), demande);
  const scelles = { "DEMANDE.md": etat.demande.empreinte };
  let precedente = null;
  if (p.nom !== PHASE_ISTO && i > 0) {
    const q = etat.phases[i - 1], nomP = `PRECEDENTE-${q.nom}${extname(q.livrable) || ".md"}`;
    copyFileSync(q.consolidation.copie, join(entree, nomP));
    scelles[nomP] = q.consolidation.empreinte;
    precedente = { phase: q.nom, fichier: nomP, empreinte: q.consolidation.empreinte, texte: readFileSync(q.consolidation.copie, "utf8") };
  }
  let texte;
  if (p.nom === PHASE_ISTO) {
    const q = etat.phases[i - 1];
    copyFileSync(q.consolidation.copie, join(entree, p.livrable));
    scelles[p.livrable] = q.consolidation.empreinte;
    texte = consigneIsto({ rang: p.rang, total: etat.phases.length, livrable: p.livrable, demande, empreinteDemande: etat.demande.empreinte });
  } else texte = consigneProduction({ nom: p.nom, rang: p.rang, total: etat.phases.length, livrable: p.livrable, demande, empreinteDemande: etat.demande.empreinte, precedente, brief: lireTexte(etat.briefs[p.nom].chemin) });
  const consigne = join(dossier, "consigne.md");
  writeFileSync(consigne, texte);
  p.dossier = dossier;
  p.entree = { chemin: entree, scelles };
  p.consigne = { chemin: consigne, empreinte: shaFichier(consigne) };
  p.precedente = precedente ? { phase: precedente.phase, fichier: precedente.fichier, empreinte: precedente.empreinte } : null;
  p.prete_le = maintenant();
}
/** Ce que la session reçoit pour la phase courante : les chemins, ce que Claude écrit, et la commande suivante. */
function briefDe(travail, etat) {
  const p = etat.phases[etat.courante];
  if (!p) return null;
  const base = { phase: p.nom, rang: p.rang, total: etat.phases.length, consigne: p.consigne.chemin, entree: p.entree.chemin };
  if (p.nom === PHASE_ISTO) return { ...base, livrable: p.livrable,
    claude: "Claude tient le test du lecteur sur le livrable consolidé (le fichier de l'entrée) avec cette consigne, écrit ses constats en JSON hors du dossier de la chaîne, puis lance la commande : sa réponse est scellée avant les tiers.",
    commande: `node "${TRIO_JS}" phases isto --travail "${travail}" --reponse-claude <constats-de-claude.json> [--capture <capture ISTO>] [--fil <fil ISTO>]` };
  return { ...base, livrable: p.livrable,
    claude: `Claude lit la consigne, écrit sa production complète dans un fichier ${p.livrable} hors du dossier phases/ de la chaîne, puis lance la commande : sa production est scellée avant le lancement des tiers, qui ne la voient jamais.`,
    commande: `node "${TRIO_JS}" phases produire --travail "${travail}" --production-claude <fichier>` };
}
/** Les médianes de duree_s du journal des gestes pour un geste, par agent (PASS ou PARTIEL), et la plus lente ; null sans ligne. */
function medianeGeste(geste, agents) {
  const lignes = lignesJsonl(fichierGestes()).filter((l) => l.geste === geste && ["PASS", "PARTIEL"].includes(l.verdict) && Number.isFinite(l.duree_s) && agents.includes(l.agent));
  if (!lignes.length) return null;
  const par = {};
  for (const l of lignes) (par[l.agent] = par[l.agent] || []).push(l.duree_s);
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  const parAgent = Object.fromEntries(Object.entries(par).map(([a, xs]) => [a, med(xs)]));
  return { plus_lent_s: Math.max(...Object.values(parAgent)), par_agent: parAgent, lignes: lignes.length };
}
/** Le coût annoncé à l'ouverture : phases, demandes aux tiers prévues, attente estimée depuis les médianes du journal des gestes, ou « non mesuré ». */
function coutDe(etat) {
  const nProduction = etat.phases.length - 1, cibles = etat.agent ? [etat.agent] : AGENTS, critique = critiqueActive(etat);
  const concevoir = medianeGeste("concevoir", cibles), relire = medianeGeste("relire", cibles);
  // Lot trio-critique : avec le temps de critique, chaque phase de production ajoute une relecture par tiers (sa critique), lancées en parallèle : 4 demandes et la médiane
  // de relire de plus par phase ; isto reste à 2. Sans lui, le compte et l'attente sont ceux de la version 1.28.0.
  const attente = concevoir && relire ? Math.round(nProduction * (concevoir.plus_lent_s + (critique ? relire.plus_lent_s : 0)) + relire.plus_lent_s) : null;
  let prets = null;
  const r = spawnSync(process.execPath, [lanceur(), "etat", ...(etat.agent ? ["--agent", etat.agent] : [])], { encoding: "utf8", timeout: 120000, windowsHide: true });
  try { const j = JSON.parse(r.stdout); if (Array.isArray(j.disponibles)) prets = j.disponibles.filter((a) => cibles.includes(a)); } catch { /* non relevé */ }
  return { phases: etat.phases.length, phases_de_production: nProduction, demandes_tiers_prevues: cibles.length * (nProduction * (critique ? 2 : 1) + 1), tiers_par_phase: cibles.length,
    tiers_prets: prets, attente_estimee_s: attente, attente: attente === null ? "non mesuré" : `${Math.round(attente / 60)} min environ`,
    medianes_s: { concevoir: concevoir && concevoir.plus_lent_s, relire: relire && relire.plus_lent_s },
    source: critique
      ? "journal des gestes (agents-tiers-journal.jsonl) : par geste, médiane des duree_s de chaque tiers visé sur ses gestes PASS ou PARTIEL, la plus lente ; attente = phases de production × (médiane de concevoir + médiane de relire, le temps de critique) + médiane de relire (isto) ; demandes = tiers × (phases de production × 2 + 1). Non compté : le temps de Claude, du juge et de l'arbitrage."
      : "journal des gestes (agents-tiers-journal.jsonl) : par geste, médiane des duree_s de chaque tiers visé sur ses gestes PASS ou PARTIEL, la plus lente ; attente = phases de production × médiane de concevoir + médiane de relire. Non compté : le temps de Claude, du juge et de l'arbitrage.",
    ...(prets && !prets.length ? { annonce: `aucun tiers prêt sur ce poste : la chaîne se jouera par Claude seul, sans juge${critique ? " ni critique croisée" : ""}, ce qui n'est pas une erreur` } : {}) };
}
/** Lot trio-critique : ce que la sortie d'ouvrir dit du temps de critique, actif ou retiré par l'option. */
const critiqueRendue = (etat) => (critiqueActive(etat)
  ? { active: true, demandes_par_phase_de_production: (etat.agent ? 1 : 2) * 2, option: `${OPTION_SANS_CRITIQUE} à l'ouverture retire ce temps pour toute la chaîne` }
  : { active: false, retiree_par: OPTION_SANS_CRITIQUE });
/** Une ligne du journal d'arbitrage déjà écrite pour cette phase de cette chaîne (une commande rejouée ne la double pas). */
const ligneDejaEcrite = (etat, p) => lignesJsonl(fichierArbitrage()).filter((l) => l.type === "phase" && l.chaine === etat.chaine && l.phase === p.nom && l.rang === p.rang).pop() || null;
/** Les causes, en codes courts, des tiers sans production d'une phase. */
function tiersAbsents(sortieTrio, productionsTiers) {
  const agents = (sortieTrio && sortieTrio.agents) || {};
  return AGENTS.filter((a) => !productionsTiers[a]).map((a) => {
    const s = agents[a] || {}, v = s.verdict || "ABSENT";
    const cause = v === "ABSENT" ? "absent" : v === "NON_VERIFIE" ? "non_verifie" : v === "NON_DEMANDE" ? "non_demande" : v === "FAIL" ? (Number(s.essais) > 1 ? "echec_apres_relance" : "echec") : v === "REFUS" ? "refus" : "sans_livrable";
    return { agent: a, verdict: v, cause };
  });
}
/** Lance `trio.mjs <args>` en sous-processus ; sa sortie d'erreur passe telle quelle (le dossier de travail s'y nomme). Rend { code, j }.
 *  Suite STR-2 du lot : AGENT_TIERS_CHAINE porte l'identifiant de la chaîne jusqu'au lanceur, que trio.mjs lance avec son propre environnement ; le journal des gestes la
 *  recopie (`chaine`), et le bilan sort ces conceptions de conception_utilisable. */
function lancerTrio(args, chaine) {
  const r = spawnSync(process.execPath, [TRIO_JS, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ["ignore", "pipe", "inherit"], timeout: 4 * 3600 * 1000, env: envTrio(chaine) });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé par l'appelant */ }
  return { code: r.status, j, erreur: r.error ? r.error.code || r.error.message : null };
}
/** Lot trio-critique : l'environnement d'une demande lancée par la chaîne. AGENT_TIERS_TEMPS ne vaut « critique » que pour une critique : hérité de la session, il se retire. */
function envTrio(chaine, temps = null) {
  const env = { ...process.env, AGENT_TIERS_CHAINE: chaine };
  delete env.AGENT_TIERS_TEMPS;
  if (temps) env.AGENT_TIERS_TEMPS = temps;
  return env;
}
/** Lot trio-critique : `trio.mjs <args>` en sous-processus sans attendre, pour lancer les critiques des 2 tiers en parallèle ; même forme de retour que lancerTrio. */
function lancerTrioParallele(args, chaine, temps) {
  return new Promise((resoudre) => {
    let sortie = "", fini = false;
    const p = spawn(process.execPath, [TRIO_JS, ...args], { windowsHide: true, stdio: ["ignore", "pipe", "inherit"], env: envTrio(chaine, temps) });
    const borne = setTimeout(() => { try { p.kill(); } catch { /* déjà fini */ } }, 4 * 3600 * 1000);
    const finir = (code, erreur) => { if (fini) return; fini = true; clearTimeout(borne); let j = null; try { j = JSON.parse(sortie); } catch { /* jugé par l'appelant */ } resoudre({ code, j, erreur }); };
    p.stdout.setEncoding("utf8"); p.stdout.on("data", (x) => { sortie += x; });
    p.on("error", (e) => finir(null, e.code || e.message));
    p.on("close", (code) => finir(code, null));
  });
}
const relais = (o) => [...(o["--delai"] ? ["--delai", o["--delai"]] : []), ...(o["--modele"] ? ["--modele", o["--modele"]] : []), ...(o["--effort"] ? ["--effort", o["--effort"]] : [])];
/** Le remède d'un refus de la porte des noms, à l'échelle de la chaîne : la table de pseudonymes se donne à l'ouverture, une chaîne neuve la porte. */
const remedeChaine = (j) => (j && typeof j.remede === "string" && /--pseudonymes/.test(j.remede) ? " ; la table de pseudonymes se donne à l'ouverture : la demande se rejoue dans une chaîne neuve, phases ouvrir --pseudonymes <table>" : "");

// ---- ouvrir -------------------------------------------------------------------------------------------------------------------------------------------------------------
function ouvrir(args) {
  const o = lireOptions(args, ["--objet", "--demande", "--rubrique", "--phases", "--briefs", "--livrable", "--agent", "--pseudonymes", "--travail", "--sortie"], [OPTION_SANS_CRITIQUE]);
  if (o["--objet"] === undefined) refus(`--objet est obligatoire : ${OBJETS.join(", ")} (porteur pour votre travail, challenge, banc ou recette sinon)`);
  if (!OBJETS.includes(o["--objet"])) refus(`--objet : ${OBJETS.join(", ")} est attendu`);
  if (!o["--demande"]) refus("phases ouvrir : --demande <fichier> attendu, la demande d'origine du demandeur, mot pour mot");
  if (!estFichier(o["--demande"])) refus(`--demande : fichier absent (${resolve(o["--demande"])})`);
  const texteDemande = lireTexte(resolve(o["--demande"]));
  if (!texteDemande.trim()) refus("--demande : la demande d'origine est vide");
  if (texteDemande.includes(`<!-- ${MARQUE}:`)) refus(`--demande : la demande porte un marqueur réservé (« <!-- ${MARQUE}: ») qui la délimite dans les consignes ; il se retire du texte`);
  if (!o["--rubrique"]) refus("phases ouvrir : --rubrique <fichier.json> attendu, les critères, l'échelle et les poids du juge, écrits et scellés avant toute production (gabarit : references/rubrique-conception.json)");
  const lue = lireRubrique(resolve(o["--rubrique"]));
  if (lue.message) refus(lue.message);
  const g = gardeAveugle(lue.rubrique.criteres.map((c) => `${c.id} ${c.libelle}`).join("\n"), "la rubrique");
  if (g) refus(`${g} ; elle part telle quelle dans la consigne du juge`);
  const noms = (o["--phases"] ?? PHASES_DEFAUT.join(",")).split(",").map((x) => x.trim()).filter(Boolean);
  if (noms[noms.length - 1] === PHASE_ISTO) noms.pop();
  if (!noms.length) refus("--phases : une phase de production au moins (postulat, cadrage, conception par défaut) ; isto s'ajoute d'office, en dernier");
  if (noms.length > 12) refus("--phases : 12 phases de production au plus");
  for (const n of noms) {
    if (n === PHASE_ISTO) refus("--phases : isto clôt toujours la chaîne et s'ajoute d'office ; elle ne se place pas ailleurs qu'en dernier");
    if (!NOM_PHASE.test(n)) refus(`--phases : « ${n.slice(0, 40)} » n'est pas un nom de phase (minuscules, chiffres et -, 32 caractères au plus, une lettre d'abord)`);
  }
  if (new Set(noms).size !== noms.length) refus("--phases : une phase est nommée deux fois");
  const briefs = {};
  if (o["--briefs"] !== undefined && !estDossier(o["--briefs"])) refus(`--briefs : dossier absent (${resolve(o["--briefs"])}), celui des briefs <phase>.md`);
  for (const n of noms) {
    const f = o["--briefs"] ? join(resolve(o["--briefs"]), `${n}.md`) : null;
    const t = f && estFichier(f) ? lireTexte(f) : BRIEFS_DEFAUT[n];
    if (!t || !t.trim()) refus(`la phase ${n} n'a pas de brief : ${n}.md attendu dans le dossier de --briefs (seules postulat, cadrage et conception ont un brief par défaut)`);
    const gb = gardeAveugle(t, `le brief de la phase ${n}`);
    if (gb) refus(`${gb} ; il part tel quel dans la consigne du juge`);
    if (t.includes(`<!-- ${MARQUE}:`)) refus(`le brief de la phase ${n} porte un marqueur réservé (« <!-- ${MARQUE}: »)`);
    briefs[n] = t;
  }
  const livrable = o["--livrable"] ?? "livrable.md";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.[A-Za-z0-9]{1,8}$/.test(livrable) || /^(DEMANDE|PRECEDENTE-|CAPTURE-ISTO|FIL-ISTO)/i.test(livrable)) refus("--livrable : un nom de fichier sans chemin, avec son extension (livrable.md, maquette.html), autre que DEMANDE.md, PRECEDENTE-*, CAPTURE-ISTO.md et FIL-ISTO.md");
  if (masquer(livrable, "\u0000", { strict: true }) !== livrable) refus("--livrable : le nom nomme un modèle ou un agent ; la présentation le masquerait");
  if (o["--agent"] !== undefined && !AGENTS.includes(o["--agent"])) refus(`--agent : ${AGENTS.join(" ou ")} est attendu (sans --agent, les 2 tiers prêts produisent à chaque phase)`);
  if (o["--pseudonymes"] !== undefined && !estFichier(o["--pseudonymes"])) refus(`--pseudonymes : fichier absent (${resolve(o["--pseudonymes"])})`);
  let travail = o["--travail"] ? resolve(o["--travail"]) : null;
  if (travail) {
    const depot = sousDepot(travail);
    if (depot) refus(`--travail sous un dépôt git (${depot}) : un dossier jetable hors de tout dépôt est attendu`);
    if (existsSync(travail) && (!estDossier(travail) || readdirSync(travail).length)) refus(`--travail est un dossier existant non vide (${travail}) : une chaîne s'ouvre dans un dossier absent ou vide, rien n'y est effacé`);
  } else {
    const depot = sousDepot(tmpdir());
    if (depot) refus(`le dossier temporaire du poste est sous un dépôt git (${depot}) : --travail <dossier hors dépôt> attendu`);
    travail = mkdtempSync(join(tmpdir(), "trio-phases-"));
  }
  mkdirSync(join(travail, "briefs"), { recursive: true }); mkdirSync(join(travail, "cles"), { recursive: true });
  process.stderr.write(`trio phases : dossier de la chaîne ${travail}\n`);
  const fDemande = join(travail, "demande.md"), fRubrique = join(travail, "rubrique.json");
  writeFileSync(fDemande, texteDemande);
  copyFileSync(resolve(o["--rubrique"]), fRubrique);
  const le = maintenant();
  const etat = { version: 1, chaine: randomBytes(6).toString("hex"), objet: o["--objet"], debut: le, agent: o["--agent"] || null, pseudonymes: o["--pseudonymes"] ? resolve(o["--pseudonymes"]) : null, livrable,
    demande: { chemin: fDemande, source: resolve(o["--demande"]), empreinte: shaFichier(fDemande), scelle_le: le },
    rubrique: { chemin: fRubrique, source: resolve(o["--rubrique"]), empreinte: shaFichier(fRubrique), scelle_le: le },
    briefs: {}, courante: 0, close: null,
    phases: [...noms.map((n, i) => ({ nom: n, rang: i + 1, livrable: livrableDe(noms, i, livrable), etat: "a_produire" })), { nom: PHASE_ISTO, rang: noms.length + 1, livrable, etat: "a_jouer" }] };
  // Lot trio-critique (règle 20) : le temps de critique, actif par défaut, retiré pour toute la chaîne par --sans-critique ; l'état scellé porte le choix, que chaque commande recontrôle.
  const avecCritique = !o[OPTION_SANS_CRITIQUE];
  etat.critique = { active: avecCritique, scelle_le: le, empreinte: sceauCritique(etat, avecCritique), ...(avecCritique ? {} : { retiree_par: OPTION_SANS_CRITIQUE }) };
  for (const n of noms) { const f = join(travail, "briefs", `${n}.md`); writeFileSync(f, briefs[n]); etat.briefs[n] = { chemin: f, empreinte: shaFichier(f) }; }
  preparerPhase(travail, etat, 0);
  ecrireAtomique(join(travail, FICHIER_ETAT), JSON.stringify(etat, null, 1) + "\n");
  fin("PASS", { travail, chaine: etat.chaine, objet: etat.objet, phases: etat.phases.map((p) => p.nom), livrable, demande: { empreinte: court(etat.demande.empreinte), scelle_le: le }, rubrique: { empreinte: court(etat.rubrique.empreinte), scelle_le: le, criteres: lue.rubrique.criteres.map((c) => c.id) },
    cout: coutDe(etat), critique: critiqueRendue(etat), brief: briefDe(travail, etat) }, 0);
}

// ---- produire -----------------------------------------------------------------------------------------------------------------------------------------------------------
function produire(args) {
  const o = lireOptions(args, ["--travail", "--production-claude", "--phase", "--delai", "--modele", "--effort", "--sortie"], ["--reprendre"]);
  const { travail, etat, sauver } = chargerChaine(o);
  if (etat.close) refus(`la chaîne ${etat.chaine} est close (${etat.close.le}) : une chaîne close ne se rejoue pas`);
  const p = etat.phases[etat.courante];
  if (p.nom === PHASE_ISTO) refus(`la phase courante est isto : toutes les phases de production sont consolidées ; la suite est phases isto (${briefDe(travail, etat).commande})`);
  // Règle 7 : une phase ne se lance qu'après la consolidation de la précédente ; la phase nommée par --phase est la phase courante, jamais une suivante.
  if (o["--phase"] !== undefined && o["--phase"] !== p.nom) {
    const k = etat.phases.findIndex((x) => x.nom === o["--phase"]);
    refus(k < 0 ? `--phase ${o["--phase"]} : la chaîne n'a pas de phase de ce nom (${etat.phases.map((x) => x.nom).join(", ")})`
      : k > etat.courante ? `enchaînement : la phase ${o["--phase"]} se lance après la consolidation de la phase ${p.nom}, qui ${p.etat === "a_produire" ? "n'est pas produite" : "n'est pas consolidée"} ; une phase part toujours de la version consolidée de la précédente`
      : `--phase ${o["--phase"]} : cette phase est consolidée, elle ne se rejoue pas ; la phase en cours est ${p.nom}`);
  }
  const reprendre = !!o["--reprendre"];
  if (p.etat === "presentee") {
    if (!reprendre) refus(`la phase ${p.nom} est produite et présentée : la suite est ${critiqueActive(etat) && p.presentation ? "phases critiquer, puis phases consolider" : "phases consolider"} (--reprendre redonne la présentation)`);
    // Lot trio-critique : une présentation dont la préparation du temps de critique a échoué la reprend ici, sans relancer les tiers.
    if (critiqueActive(etat) && p.presentation && !p.critique) {
      const prep = preparerCritique(travail, etat, p, { demande: verifierSceauxCommuns(travail, etat).demande, brief: lireTexte(etat.briefs[p.nom].chemin) });
      if (prep) fin("FAIL", { travail, phase: p.nom, message: `${prep} ; le temps de critique n'est pas préparé` }, 1);
      sauver();
    }
    fin("PASS", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, reprise: "phase déjà présentée : rien n'est relancé", ...presentationRendue(travail, etat, p) }, 0);
  }
  if (p.etat === "lancee" && !reprendre) refus(`la phase ${p.nom} a déjà été lancée (${p.lancee_le}) sans être présentée : --reprendre reprend son lancement sans rejouer ce qui est fini`);
  const { demande, rubrique } = verifierSceauxCommuns(travail, etat);
  const brief = etat.briefs[p.nom];
  if (!estFichier(brief.chemin) || shaFichier(brief.chemin) !== brief.empreinte) refus(`le brief scellé de la phase ${p.nom} a changé (${brief.chemin}) : il ne change pas en cours de chaîne`);
  // Règle 2 : la production de Claude, exigée et scellée avant le lancement des tiers.
  if (!o["--production-claude"]) refus(`scellé de Claude : --production-claude <fichier> attendu ; Claude écrit et scelle sa production de la phase ${p.nom} avant le lancement des tiers, rien n'est lancé`);
  const production = resolve(o["--production-claude"]);
  if (!estFichier(production) || statSync(production).size === 0) refus(`scellé de Claude : production absente ou vide (${production}) ; les tiers ne partent pas sans la production scellée de Claude, rien n'est lancé`);
  if (dedans(production, join(travail, "phases"))) refus(`scellé de Claude : la production (${production}) est rangée sous ${join(travail, "phases")}, où les tiers travaillent ; elle vit hors de ce dossier, rien n'est lancé`);
  if (texteUtf8(production) === null) refus(`la production de Claude (${production}) n'est pas un texte UTF-8 : une production de phase est un texte (Markdown, HTML)`);
  const empreinteClaude = shaFichier(production);
  if (p.claude && p.claude.empreinte !== empreinteClaude) refus(`la production de Claude a changé depuis son scellé du ${p.claude.scelle_le} (empreinte relevée ${court(empreinteClaude)}, scellée ${court(p.claude.empreinte)}) : la reprise ne mêle pas deux productions`);
  // Règles 1, 7 et 3 : la consigne et le dossier des tiers, tels que la préparation les a scellés.
  const consigne = lireTexte(p.consigne.chemin);
  for (const gx of [gardeDemande(consigne, etat.demande), gardePrecedente(consigne, p.precedente)]) if (gx) refus(gx);
  if (shaFichier(p.consigne.chemin) !== p.consigne.empreinte) refus(`la consigne de la phase ${p.nom} a été modifiée depuis sa préparation (${p.consigne.chemin}) : elle part telle que phases l'a écrite, rien n'est lancé`);
  const gc = gardeCloisonnement(p.entree.chemin, p.entree.scelles, { chemin: production, empreinte: empreinteClaude });
  if (gc) refus(gc);
  const ge = gardeEntree(p.entree.chemin, p.entree.scelles);
  if (ge) refus(ge);
  if (!p.claude) p.claude = { chemin: production, empreinte: empreinteClaude, scelle_le: maintenant() };
  p.etat = "lancee"; p.lancee_le = p.lancee_le || maintenant(); sauver();
  // Le parcours d'une demande au Trio, réemployé tel quel : trio.mjs concevoir, dans le dossier de travail de la phase.
  const trio = join(p.dossier, "trio"), repris = reprendre && existsSync(join(trio, "trio-etat.json"));
  const r = lancerTrio(["concevoir", "--objet", etat.objet, "--entree", p.entree.chemin, "--consigne", p.consigne.chemin, "--livrables", p.livrable, "--rubrique", etat.rubrique.chemin, "--travail", trio,
    ...(etat.agent ? ["--agent", etat.agent] : []), ...(etat.pseudonymes ? ["--pseudonymes", etat.pseudonymes] : []), ...relais(o), ...(repris ? ["--reprendre"] : [])], etat.chaine);
  const j = r.j;
  if (!j || typeof j.verdict !== "string") fin("FAIL", { travail, phase: p.nom, message: `trio.mjs concevoir n'a pas rendu de sortie lisible (code ${r.code}${r.erreur ? `, ${r.erreur}` : ""}) : la phase reste lancée, phases produire --reprendre la reprend` }, 1);
  if (j.verdict === "REFUS") refus(`trio.mjs concevoir a refusé la phase ${p.nom} : ${j.message || "refus sans message"} ; la phase reste lancée, phases produire --reprendre la reprend une fois la cause levée${remedeChaine(j)}`, { trio: { verdict: j.verdict, ...(j.ouvertes ? { ouvertes: j.ouvertes } : {}), ...(j.remede ? { remede: j.remede } : {}) } });
  if (j.verdict === "ABSENT_LANCEUR") fin("FAIL", { travail, phase: p.nom, message: j.message }, 3);
  // Règle 2 : la production de Claude n'a pas bougé pendant le travail des tiers ; elle se copie maintenant, pour la présentation.
  if (shaFichier(production) !== p.claude.empreinte) refus(`scellé de Claude : la production (${production}) a été modifiée pendant le travail des tiers, après son scellé du ${p.claude.scelle_le} ; elle se rétablit telle qu'elle a été scellée, puis phases produire --reprendre`);
  const dossierClaude = join(p.dossier, "claude");
  rmSync(dossierClaude, { recursive: true, force: true }); mkdirSync(dossierClaude, { recursive: true });
  copyFileSync(production, join(dossierClaude, p.livrable));
  const productionsTiers = {};
  for (const a of AGENTS) {
    const s = j.agents && j.agents[a], f = join(trio, "livrables", a, ...p.livrable.split("/"));
    if (s && ["PASS", "PARTIEL"].includes(s.verdict) && estFichier(f) && statSync(f).size > 0) productionsTiers[a] = join(trio, "livrables", a);
  }
  p.trio = { travail: trio, verdict: j.verdict, demande: existsSync(join(trio, "trio-etat.json")) ? JSON.parse(readFileSync(join(trio, "trio-etat.json"), "utf8")).demande : null, agents: Object.fromEntries(AGENTS.map((a) => [a, j.agents && j.agents[a] ? j.agents[a].verdict : null])) };
  p.tiers_absents = tiersAbsents(j, productionsTiers);
  const lances = AGENTS.filter((a) => j.agents && j.agents[a] && !SANS_RETOUR.includes(j.agents[a].verdict));
  p.mode = !Object.keys(productionsTiers).length ? "claude_seul" : Object.keys(productionsTiers).length < lances.length || lances.length < (etat.agent ? 1 : 2) ? "partiel" : "trio";
  if (p.mode === "claude_seul") {
    p.presentation = null; p.etat = "presentee"; p.presentee_le = maintenant(); sauver();
    const tousEchoues = lances.length > 0;
    fin(tousEchoues ? "PARTIEL" : "CLAUDE_SEUL", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, tiers_absents: p.tiers_absents, ...(tousEchoues ? { motif: "aucun tiers lancé n'a rendu de production : la phase se joue par Claude seul" } : {}), ...presentationRendue(travail, etat, p) }, tousEchoues ? 4 : 0);
  }
  // La présentation sous A, B, C tirées au hasard : confronter.mjs --variantes, la rubrique scellée vérifiée par l'état de la demande, la clé hors du dossier présenté.
  const dossierPresentation = join(p.dossier, "presentation"), cle = join(travail, "cles", `${p.rang}-${p.nom}.json`);
  rmSync(dossierPresentation, { recursive: true, force: true }); rmSync(cle, { force: true });
  const rv = spawnSync(process.execPath, [CONFRONTER, "--variantes", "--claude", dossierClaude, ...Object.entries(productionsTiers).flatMap(([a, d]) => [`--${a}`, d]), "--sortie", dossierPresentation, "--etat", join(trio, "trio-etat.json"), "--revelation", cle], { encoding: "utf8", timeout: 600000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  let jv = null; try { jv = JSON.parse(rv.stdout); } catch { /* jugé ci-dessous */ }
  if (!jv || jv.verdict !== "PASS" || !Array.isArray(jv.variantes)) fin("FAIL", { travail, phase: p.nom, message: `la présentation sous A, B, C n'a pas abouti (confronter.mjs --variantes, code ${rv.status}${jv && jv.message ? ` : ${jv.message}` : ""}) : phases produire --reprendre la rejoue sans relancer les tiers` }, 1);
  const fichiers = {}, productions = {};
  for (const l of jv.variantes) {
    const f = join(dossierPresentation, l, ...masquer(p.livrable, "anon", { strict: true }).split("/"));
    if (!estFichier(f)) fin("FAIL", { travail, phase: p.nom, message: `la production ${l} manque à la présentation (${f})` }, 1);
    fichiers[l] = { chemin: f, empreinte: shaFichier(f) };
    const t = texteUtf8(f);
    productions[l] = { texte: t !== null && Buffer.byteLength(t) <= TEXTE_MAX_JUGE && !t.includes(`<!-- ${MARQUE}:`) ? t : null, chemin: f, captures: existsSync(join(dossierPresentation, l, "captures")) ? join(dossierPresentation, l, "captures") : null };
  }
  const empreintePresentation = court(sha(jv.variantes.map((l) => `${l}\t${fichiers[l].empreinte}`).join("\n")));
  if (critiqueActive(etat)) {
    // Lot trio-critique : la consigne du juge s'écrit au temps de critique, critiques comprises ; produire prépare la consigne de Claude, et le dossier et la consigne de
    // chaque tiers, que critiquer contrôle avant de les lancer.
    p.presentation = { dossier: dossierPresentation, lettres: jv.variantes, empreinte: empreintePresentation, fichiers, cle, consigne_juge: null, jugement: join(p.dossier, "jugement.md"), captures: jv.captures || null };
    const prep = preparerCritique(travail, etat, p, { demande, brief: lireTexte(brief.chemin) });
    if (prep) fin("FAIL", { travail, phase: p.nom, message: `${prep} ; le temps de critique n'est pas préparé, phases produire --reprendre le rejoue sans relancer les tiers` }, 1);
  } else {
    const texteJuge = consigneJuge({ nom: p.nom, rang: p.rang, total: etat.phases.length, demande, empreinteDemande: etat.demande.empreinte, precedente: p.precedente ? { ...p.precedente, texte: lireTexte(join(p.entree.chemin, p.precedente.fichier)) } : null,
      brief: lireTexte(brief.chemin), rubrique, empreintePresentation, productions, dossierPresentation });
    const ga = gardeAveugle(texteJuge, "la consigne du juge", [dossierPresentation]);
    if (ga) fin("FAIL", { travail, phase: p.nom, message: `${ga} ; la consigne du juge n'est pas écrite` }, 1);
    const consigneJ = join(p.dossier, "consigne-juge.md");
    writeFileSync(consigneJ, texteJuge);
    p.presentation = { dossier: dossierPresentation, lettres: jv.variantes, empreinte: empreintePresentation, fichiers, cle, consigne_juge: { chemin: consigneJ, empreinte: shaFichier(consigneJ) }, jugement: join(p.dossier, "jugement.md"), captures: jv.captures || null };
  }
  p.etat = "presentee"; p.presentee_le = maintenant(); sauver();
  fin(p.mode === "trio" ? "PASS" : "PARTIEL", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, tiers_absents: p.tiers_absents,
    ...(p.mode === "partiel" ? { motif: `${jv.variantes.length} productions à confronter : un tiers n'a pas rendu la sienne (tiers_absents) ; la phase se confronte sans lui` } : {}), ...presentationRendue(travail, etat, p) }, p.mode === "trio" ? 0 : 4);
}
/** Ce que la session lit d'une phase présentée : la présentation, le juge à lancer (ou non), la commande de consolidation. Jamais la clé. */
function presentationRendue(travail, etat, p) {
  const consolider = `node "${TRIO_JS}" phases consolider --travail "${travail}" --consolidee <version consolidée>`;
  if (!p.presentation) return { juge: { du: false, motif: "une seule production, celle de Claude : rien à classer à l'aveugle, aucun juge n'est dû" },
    ...(critiqueActive(etat) ? { critique: { du: false, motif: "une seule production, celle de Claude : rien à critiquer, le temps de critique est sans objet" } } : {}),
    consolider: { commande: consolider, consigne: `Claude écrit la version consolidée de la phase ${p.nom} depuis sa production, hors du dossier phases/ de la chaîne, puis joue la commande ; aucun jugement n'est attendu.` } };
  // Lot trio-critique : dans une chaîne avec critique, la suite d'une phase présentée est le temps de critique ; une fois joué, le juge neuf (critiqueRendue de phases critiquer).
  if (critiqueActive(etat) && p.critique) return p.critique.etat === "jouee" ? critiqueJouee(travail, etat, p) : critiqueAJouer(travail, etat, p);
  return { presentation: { dossier: p.presentation.dossier, lettres: p.presentation.lettres, empreinte: p.presentation.empreinte, captures: p.presentation.captures },
    juge: { du: true, agent: "relecteur", consigne: p.presentation.consigne_juge.chemin, jugement: p.presentation.jugement,
      phrase: `Lis en entier ${p.presentation.consigne_juge.chemin} et suis-la : note chaque production sur la rubrique, désigne la base, les reprises et les écartés, puis rends ton jugement dans un seul bloc json, à la fin de ta réponse.` },
    consolider: { commande: consolider, consigne: `La session lance un agent relecteur neuf, sans le fil de la session, sur juge.phrase, et enregistre sa réponse telle quelle dans ${p.presentation.jugement}. Claude écrit ensuite la version consolidée : elle part de la base et reprend les éléments que le jugement désigne. Puis il joue la commande ; la clé des lettres ne sort qu'à la consolidation.` } };
}

// ---- critiquer (lot trio-critique, décision 348 (b)) ----------------------------------------------------------------------------------------------------------------------
const NOM_BRIEF_CRITIQUE = "BRIEF.md";
const lireJson = (f) => { try { return JSON.parse(lireTexte(f)); } catch { return null; } };
const ecrireJson = (f, x) => writeFileSync(f, JSON.stringify(x, null, 1) + "\n");
/** La clé des lettres d'une phase présentée (lettre → membre) ; null quand elle manque ou ne vaut pas pour ces lettres. */
function lireRevelation(p) {
  const x = lireJson(p.presentation.cle), cle = x && x.revelation;
  return cle && p.presentation.lettres.every((l) => ["claude", ...AGENTS].includes(cle[l])) ? cle : null;
}
/** La cause, en code court, d'un tiers sans critique rendue (même jeu que tiersAbsents, plus sans_critique : un retour sans liste de critiques). */
function causeAbsence(s) {
  const v = (s && s.verdict) || "ABSENT";
  return { verdict: v, cause: v === "ABSENT" ? "absent" : v === "NON_VERIFIE" ? "non_verifie" : v === "NON_DEMANDE" ? "non_demande" : v === "FAIL" ? (Number(s.essais) > 1 ? "echec_apres_relance" : "echec") : v === "REFUS" ? "refus" : "sans_critique" };
}
/**
 * Prépare le temps de critique d'une phase présentée : la consigne de Claude (les productions qui ne sont pas la sienne, lues dans la présentation) ; pour chaque tiers qui a
 * produit, son dossier (DEMANDE.md, BRIEF.md, la version précédente, les productions qui ne sont pas la sienne sous leurs lettres) et sa consigne. Les lettres de chaque tiers,
 * l'empreinte de sa propre production et les sceaux de son dossier vivent dans la clé de la critique (cles/), jamais dans une sortie. Rend null, ou le motif d'un échec.
 */
function preparerCritique(travail, etat, p, { demande, brief }) {
  const rev = lireRevelation(p);
  if (!rev) return `clé des lettres absente ou illisible (${p.presentation.cle})`;
  const lettres = p.presentation.lettres, lettreDe = {};
  for (const l of lettres) lettreDe[rev[l]] = l;
  if (!lettreDe.claude) return "la production de Claude manque à la présentation";
  const dossierC = join(p.dossier, "critique");
  rmSync(dossierC, { recursive: true, force: true }); mkdirSync(dossierC, { recursive: true });
  const masque = masquer(p.livrable, "anon", { strict: true }), rel = (l) => `${l}/${masque}`;
  const precedente = p.precedente ? { ...p.precedente, texte: readFileSync(join(p.entree.chemin, p.precedente.fichier), "utf8") } : null;
  const commun = { nom: p.nom, rang: p.rang, total: etat.phases.length, demande, empreinteDemande: etat.demande.empreinte, precedente, brief };
  const lettresClaude = lettres.filter((l) => l !== lettreDe.claude), fClaude = join(dossierC, "consigne-claude.md");
  writeFileSync(fClaude, consigneCritique({ ...commun, lettres: lettresClaude, fichiers: Object.fromEntries(lettresClaude.map((l) => [l, rel(l)])), dossier: p.presentation.dossier }));
  const cle = { phase: p.nom, rang: p.rang, lettres: { claude: lettresClaude }, propre: {}, scelles: {} }, tiers = {};
  for (const a of AGENTS.filter((x) => lettreDe[x])) {
    const ls = lettres.filter((l) => l !== lettreDe[a]), d = join(dossierC, a), entree = join(d, "entree"), scelles = {};
    mkdirSync(entree, { recursive: true });
    copyFileSync(join(p.entree.chemin, "DEMANDE.md"), join(entree, "DEMANDE.md")); scelles["DEMANDE.md"] = etat.demande.empreinte;
    copyFileSync(etat.briefs[p.nom].chemin, join(entree, NOM_BRIEF_CRITIQUE)); scelles[NOM_BRIEF_CRITIQUE] = etat.briefs[p.nom].empreinte;
    if (p.precedente) { copyFileSync(join(p.entree.chemin, p.precedente.fichier), join(entree, p.precedente.fichier)); scelles[p.precedente.fichier] = p.precedente.empreinte; }
    for (const l of ls) {
      mkdirSync(join(entree, l), { recursive: true });
      copyFileSync(p.presentation.fichiers[l].chemin, join(entree, l, ...masque.split("/"))); scelles[rel(l)] = p.presentation.fichiers[l].empreinte;
    }
    const fc = join(d, "consigne.md");
    writeFileSync(fc, consigneCritique({ ...commun, lettres: ls, fichiers: Object.fromEntries(ls.map((l) => [l, rel(l)])) }));
    tiers[a] = { dossier: d, entree, consigne: { chemin: fc, empreinte: shaFichier(fc) }, trio: join(d, "trio"), rendue: null, absence: null };
    cle.lettres[a] = ls; cle.propre[a] = p.presentation.fichiers[lettreDe[a]].empreinte; cle.scelles[a] = scelles;
  }
  const fCle = join(travail, "cles", `${p.rang}-${p.nom}-critique.json`);
  ecrireJson(fCle, cle);
  p.critique = { etat: "preparee", prepare_le: maintenant(), dossier: dossierC, cle: fCle, claude: { consigne: { chemin: fClaude, empreinte: shaFichier(fClaude) }, lettres: lettresClaude }, tiers };
  return null;
}
const presentee = (p) => ({ dossier: p.presentation.dossier, lettres: p.presentation.lettres, empreinte: p.presentation.empreinte, captures: p.presentation.captures });
const commandeConsolider = (travail) => `node "${TRIO_JS}" phases consolider --travail "${travail}" --consolidee <version consolidée> --sorts <sorts.json>`;
/** Ce que la session lit d'une phase présentée dont le temps de critique reste à jouer : la consigne de Claude, ses lettres, la commande. Jamais la clé. */
function critiqueAJouer(travail, etat, p) {
  const c = p.critique;
  return { presentation: presentee(p),
    critique: { du: true, etat: c.etat, consigne: c.claude.consigne.chemin, lettres: c.claude.lettres,
      claude: `Claude lit en entier ${c.claude.consigne.chemin}, écrit sa critique des productions ${c.claude.lettres.join(" et ")} en JSON, hors du dossier phases/ de la chaîne, puis lance la commande : sa critique est scellée avant le lancement des tiers, qui ne la voient jamais.`,
      commande: `node "${TRIO_JS}" phases critiquer --travail "${travail}" --critique-claude <critique-de-claude.json>${c.etat === "lancee" ? " --reprendre" : ""}` },
    juge: { du: true, consigne: null, motif: "la consigne du juge s'écrit au temps de critique, critiques comprises : phases critiquer la rend" },
    consolider: { commande: commandeConsolider(travail), consigne: "après phases critiquer et le jugement du juge neuf : une phase dont le temps de critique n'est pas joué ne se consolide pas." } };
}
/** Ce que la session lit d'un temps de critique joué : les comptes, le lot anonyme, le juge à lancer, la consolidation. Jamais la clé ni l'auteur d'une critique. */
function critiqueJouee(travail, etat, p) {
  const c = p.critique;
  return { presentation: presentee(p), critiques: { ...c.comptes, lot: c.lot.chemin }, tiers_absents: c.tiers_absents.map(({ agent, cause }) => ({ agent, cause })),
    juge: { du: true, agent: "relecteur", consigne: c.consigne_juge.chemin, jugement: p.presentation.jugement,
      phrase: `Lis en entier ${c.consigne_juge.chemin} et suis-la : note chaque production sur la rubrique, dis pour chaque critique grave ou majeure si elle est fondée, preuve relue dans la production visée, désigne la base, les reprises et les écartés, puis rends ton jugement dans un seul bloc json, à la fin de ta réponse.` },
    consolider: { commande: commandeConsolider(travail),
      consigne: `La session lance un agent relecteur neuf, sans le fil de la session, sur juge.phrase, et enregistre sa réponse telle quelle dans ${p.presentation.jugement}. Claude lit ensuite le jugement et les critiques (${c.lot.chemin}), puis écrit la version consolidée : elle part de la base, reprend les éléments que le jugement désigne et répond à chaque critique jugée fondée qui vise la base ou un élément repris. Il déclare le sort de chacune dans un fichier { "sorts": [ { "n": 3, "sort": "traitée" }, { "n": 5, "sort": "écartée", "motif": "…" } ] }, puis joue la commande ; sans critique fondée à traiter, --sorts peut manquer. La clé des lettres ne sort qu'à la consolidation.` } };
}
async function critiquer(args) {
  const o = lireOptions(args, ["--travail", "--critique-claude", "--delai", "--modele", "--effort", "--sortie"], ["--reprendre"]);
  const { travail, etat, sauver } = chargerChaine(o);
  // Règle 17 : dans une chaîne ouverte sans critique, ce temps n'existe pas.
  if (!critiqueActive(etat)) refus(`le temps de critique est retiré de cette chaîne (${etat.critique ? `ouverte avec ${OPTION_SANS_CRITIQUE} le ${etat.critique.scelle_le}` : "ouverte avant le lot trio-critique"}) : phases critiquer ne s'y joue pas ; après phases produire, la suite est le juge neuf, puis phases consolider`);
  if (etat.close) refus(`la chaîne ${etat.chaine} est close : une chaîne close ne se rejoue pas`);
  const p = etat.phases[etat.courante];
  if (p.nom === PHASE_ISTO) refus("la phase courante est isto : elle est déjà une relecture par les 3 et ne se critique pas ; elle se joue par phases isto");
  if (p.etat !== "presentee") refus(`la phase ${p.nom} n'est pas présentée : phases produire d'abord (${p.etat === "lancee" ? "son lancement est à reprendre, --reprendre" : "elle n'est pas lancée"}) ; le temps de critique suit la présentation`);
  // Règle 20 : Claude seul, rien à critiquer ; le temps est sans objet, ce qui n'est pas une erreur.
  if (!p.presentation) fin("CLAUDE_SEUL", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, ...presentationRendue(travail, etat, p) }, 0);
  const c = p.critique;
  if (!c) fin("FAIL", { travail, phase: p.nom, message: "le temps de critique de cette phase n'est pas préparé : phases produire --reprendre le prépare sans relancer les tiers" }, 1);
  const reprendre = !!o["--reprendre"];
  if (c.etat === "jouee") {
    if (!reprendre) refus(`le temps de critique de la phase ${p.nom} est joué (${c.jouee_le}) : la suite est le juge neuf, puis phases consolider (--reprendre redonne sa consigne)`);
    fin(c.tiers_absents.length ? "PARTIEL" : "PASS", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, reprise: "temps de critique déjà joué : rien n'est relancé", ...critiqueJouee(travail, etat, p) }, c.tiers_absents.length ? 4 : 0);
  }
  if (c.etat === "lancee" && !reprendre) refus(`le temps de critique de la phase ${p.nom} a déjà été lancé (${c.lancee_le}) sans être joué : --reprendre le reprend sans relancer un tiers dont la critique est rendue`);
  const { demande, rubrique } = verifierSceauxCommuns(travail, etat);
  const brief = etat.briefs[p.nom];
  if (!estFichier(brief.chemin) || shaFichier(brief.chemin) !== brief.empreinte) refus(`le brief scellé de la phase ${p.nom} a changé (${brief.chemin}) : il ne change pas en cours de chaîne`);
  const texteBrief = lireTexte(brief.chemin);
  for (const [l, f] of Object.entries(p.presentation.fichiers)) if (!estFichier(f.chemin) || shaFichier(f.chemin) !== f.empreinte) refus(`la production ${l} de la présentation a changé depuis sa présentation (${f.chemin}) : la critique ne vaut que pour la présentation scellée, rien n'est lancé`);
  const cle = lireJson(c.cle);
  if (!cle || !cle.lettres || !cle.scelles || !cle.propre) fin("FAIL", { travail, phase: p.nom, message: `clé de la critique absente ou illisible (${c.cle}) : phases produire --reprendre ne la refait pas, la phase se rejoue dans une chaîne neuve` }, 1);
  // Règles 14 et 15 : la consigne de Claude, telle que la préparation l'a écrite.
  if (!estFichier(c.claude.consigne.chemin)) refus(`la consigne de critique de Claude manque (${c.claude.consigne.chemin}) : rien n'est lancé`);
  const consigneClaude = lireTexte(c.claude.consigne.chemin);
  for (const g of [gardeDemande(consigneClaude, etat.demande), gardePrecedente(consigneClaude, p.precedente), gardeBrief(consigneClaude, texteBrief), gardeAveugle(consigneClaude, "la consigne de critique de Claude", [p.presentation.dossier])]) if (g) refus(g);
  if (shaFichier(c.claude.consigne.chemin) !== c.claude.consigne.empreinte) refus(`la consigne de critique de Claude a été modifiée depuis sa préparation (${c.claude.consigne.chemin}) : elle part telle que phases l'a écrite, rien n'est lancé`);
  // Règle 12 : la critique de Claude, exigée et contrôlée avant le lancement des tiers ; elle ne vise que les productions qui ne sont pas la sienne.
  if (!o["--critique-claude"]) refus(`scellé de Claude : --critique-claude <fichier.json> attendu ; Claude écrit et scelle sa critique des productions ${c.claude.lettres.join(" et ")} avant le lancement des tiers, rien n'est lancé`);
  const fCritique = resolve(o["--critique-claude"]);
  if (!estFichier(fCritique)) refus(`scellé de Claude : critique absente (${fCritique}) ; les tiers ne partent pas sans la critique scellée de Claude, rien n'est lancé`);
  if (dedans(fCritique, join(travail, "phases"))) refus(`scellé de Claude : la critique (${fCritique}) est rangée sous ${join(travail, "phases")}, où les tiers travaillent ; elle vit hors de ce dossier, rien n'est lancé`);
  const empreinteCritique = shaFichier(fCritique);
  if (c.critique_claude && c.critique_claude.empreinte !== empreinteCritique) refus(`la critique de Claude a changé depuis son scellé du ${c.critique_claude.scelle_le} (empreinte relevée ${court(empreinteCritique)}, scellée ${court(c.critique_claude.empreinte)}) : la reprise ne mêle pas deux critiques`);
  const jc = lireJson(fCritique);
  if (!jc || typeof jc !== "object" || !Array.isArray(jc.critiques)) refus(`--critique-claude : un objet JSON { "critiques": [ … ] } est attendu (${fCritique}), rien n'est lancé`);
  const productions = Object.fromEntries(Object.entries(p.presentation.fichiers).map(([l, f]) => [l, readFileSync(f.chemin, "utf8")]));
  const deClaude = [];
  for (const [k, x] of jc.critiques.entries()) {
    const v = controlerCritique(x, { lettres: c.claude.lettres, productions });
    if (!v.critique) refus(`la critique n° ${k + 1} de Claude est refusée : ${v.motif} ; Claude critique les seules productions ${c.claude.lettres.join(" et ")}, sur un extrait copié tel quel, rien n'est lancé`);
    deClaude.push(v.critique);
  }
  // Règles 13, 14 et 15 : la consigne et le dossier de chaque tiers, tels que la préparation les a scellés, avant tout lancement. Le message ne nomme jamais le tiers.
  const rendue = (t) => !!(t.rendue && estFichier(t.rendue.sortie) && shaFichier(t.rendue.sortie) === t.rendue.empreinte);
  const empreintesCritiques = [empreinteCritique, ...Object.values(c.tiers).filter(rendue).map((t) => t.rendue.empreinte)];
  const communs = ["DEMANDE.md", ...(p.precedente ? [p.precedente.fichier] : [])];
  for (const [a, t] of Object.entries(c.tiers)) {
    if (!estFichier(t.consigne.chemin)) refus("la consigne d'un critique manque à son dossier de préparation : rien n'est lancé, phases produire --reprendre ne la refait pas");
    const texte = lireTexte(t.consigne.chemin);
    for (const g of [gardeDemande(texte, etat.demande), gardePrecedente(texte, p.precedente), gardeBrief(texte, texteBrief), gardeAveugle(texte, "la consigne d'un critique")]) if (g) refus(g);
    if (shaFichier(t.consigne.chemin) !== t.consigne.empreinte) refus("la consigne d'un critique a été modifiée depuis sa préparation : elle part telle que phases l'a écrite, rien n'est lancé");
    const propres = rendue(t) ? empreintesCritiques.filter((e) => e !== t.rendue.empreinte) : empreintesCritiques;
    for (const g of [gardeCloisonnementCritique(t.entree, { propre: cle.propre[a], critiques: propres }), gardeAveugleDossier(t.entree, communs),
      gardeEntree(t.entree, cle.scelles[a] || {}, { quoi: "dossier d'un critique modifié depuis sa préparation", porte: "la demande, le brief, la version précédente et les productions des autres, scellés" })]) if (g) refus(g);
  }
  if (!c.critique_claude) c.critique_claude = { chemin: fCritique, empreinte: empreinteCritique, scelle_le: maintenant() };
  c.etat = "lancee"; c.lancee_le = c.lancee_le || maintenant(); sauver();
  // Règles 13 et 20 : chaque tiers relit par trio.mjs relire --agent, en lecture seule, les 2 en parallèle ; un tiers dont la critique est rendue ne se relance pas.
  const aLancer = Object.keys(c.tiers).filter((a) => !rendue(c.tiers[a]));
  const lancements = await Promise.all(aLancer.map((a) => {
    const t = c.tiers[a], repris = reprendre && existsSync(join(t.trio, "trio-etat.json"));
    return lancerTrioParallele(["relire", "--objet", etat.objet, "--agent", a, "--entree", t.entree, "--consigne", t.consigne.chemin, "--json", "--travail", t.trio,
      ...(etat.pseudonymes ? ["--pseudonymes", etat.pseudonymes] : []), ...relais(o), ...(repris ? ["--reprendre"] : [])], etat.chaine, "critique");
  }));
  const refusTrio = [], illisibles = [];
  for (const [k, a] of aLancer.entries()) {
    const r = lancements[k], j = r.j, t = c.tiers[a];
    if (!j || typeof j.verdict !== "string") { illisibles.push(`code ${r.code}${r.erreur ? `, ${r.erreur}` : ""}`); continue; }
    if (j.verdict === "ABSENT_LANCEUR") { sauver(); fin("FAIL", { travail, phase: p.nom, message: j.message }, 3); }
    if (j.verdict === "REFUS") { refusTrio.push(j); continue; }
    const s = j.agents && j.agents[a], f = join(t.trio, "sorties", `${a}.json`), sortie = s && ["PASS", "PARTIEL"].includes(s.verdict) && estFichier(f) ? lireJson(f) : null;
    if (sortie && sortie.json && typeof sortie.json === "object") { t.rendue = { verdict: s.verdict, essais: Number(s.essais) || 1, sortie: f, empreinte: shaFichier(f), rendue_le: maintenant() }; t.absence = null; }
    else { t.rendue = null; t.absence = causeAbsence(s); }
  }
  sauver();
  if (refusTrio.length) refus(`trio.mjs relire a refusé le temps de critique de la phase ${p.nom} : ${refusTrio.map((j) => j.message || "refus sans message").join(" ; ")} ; le temps reste lancé, phases critiquer --reprendre le reprend une fois la cause levée${remedeChaine(refusTrio[0])}`, { trio: refusTrio.map((j) => ({ verdict: j.verdict, ...(j.ouvertes ? { ouvertes: j.ouvertes } : {}), ...(j.remede ? { remede: j.remede } : {}) })) });
  if (illisibles.length) fin("FAIL", { travail, phase: p.nom, message: `trio.mjs relire n'a pas rendu de sortie lisible au temps de critique (${illisibles.join(" ; ")}) : le temps reste lancé, phases critiquer --reprendre le reprend` }, 1);
  // Règle 12 : la critique de Claude n'a pas bougé pendant le travail des tiers.
  if (shaFichier(fCritique) !== c.critique_claude.empreinte) refus(`scellé de Claude : la critique (${fCritique}) a été modifiée pendant le travail des tiers, après son scellé du ${c.critique_claude.scelle_le} ; elle se rétablit telle qu'elle a été scellée, puis phases critiquer --reprendre`);
  // Règles 14 et 16 : le lot vérifié. Une critique dont l'extrait ne se retrouve pas dans la production visée en sort, comptée ; un nom de modèle se masque, compté.
  const comptes = { emises: 0, verifiees: 0, rejetees: 0, par_motif: {}, noms_masques: 0 }, parMembre = {}, bruts = [], absents = [];
  const admettre = (auteur, v) => {
    const constat = masquer(v.constat, MASQUE_CRITIQUE, { strict: true }), extrait = masquer(v.extrait, MASQUE_CRITIQUE, { strict: true });
    if (constat !== v.constat || extrait !== v.extrait) comptes.noms_masques++;
    bruts.push({ ...v, constat, extrait, auteur }); comptes.verifiees++; parMembre[auteur].verifiees++;
  };
  parMembre.claude = { emises: deClaude.length, verifiees: 0 }; comptes.emises += deClaude.length;
  for (const v of deClaude) admettre("claude", v);
  for (const [a, t] of Object.entries(c.tiers)) {
    if (!t.rendue) { absents.push({ agent: a, ...(t.absence || { verdict: "ABSENT", cause: "absent" }) }); continue; }
    const json = (lireJson(t.rendue.sortie) || {}).json, liste = json && Array.isArray(json.critiques) ? json.critiques : null;
    if (!liste) { absents.push({ agent: a, verdict: t.rendue.verdict, cause: "sans_critique" }); continue; }
    parMembre[a] = { emises: liste.length, verifiees: 0 }; comptes.emises += liste.length;
    for (const x of liste) {
      const v = controlerCritique(x, { lettres: cle.lettres[a] || [], productions });
      if (v.critique) admettre(a, v.critique);
      else { comptes.rejetees++; comptes.par_motif[v.code] = (comptes.par_motif[v.code] || 0) + 1; }
    }
  }
  // Sous lettres : sous chaque production, les critiques dans un ordre tiré au hasard, numérotées dans l'ordre des lettres ; l'auteur de chacune vit dans la clé de la critique.
  const lot = [], auteurs = {};
  for (const l of p.presentation.lettres) {
    const visent = bruts.filter((x) => x.lettre === l);
    for (let i = visent.length - 1; i > 0; i--) { const k = randomInt(i + 1); [visent[i], visent[k]] = [visent[k], visent[i]]; }
    for (const x of visent) { lot.push({ n: lot.length + 1, lettre: x.lettre, gravite: x.gravite, extrait: x.extrait, constat: x.constat }); auteurs[lot.length] = x.auteur; }
  }
  const fLot = join(c.dossier, "critiques.json");
  ecrireJson(fLot, { phase: p.nom, rang: p.rang, presentation: p.presentation.empreinte, critiques: lot });
  ecrireJson(c.cle, { ...cle, auteurs, par_membre: parMembre });
  const empreinteLot = shaFichier(fLot), empreinteJ = court(sha(`${p.presentation.empreinte}\n${empreinteLot}`));
  // Règles 14 et 15 : la consigne du juge, critiques comprises, porte ses pièces et ne nomme aucun auteur ; sinon elle n'est pas écrite.
  const prodJuge = Object.fromEntries(p.presentation.lettres.map((l) => {
    const f = p.presentation.fichiers[l].chemin, t = texteUtf8(f);
    return [l, { texte: t !== null && Buffer.byteLength(t) <= TEXTE_MAX_JUGE && !t.includes(`<!-- ${MARQUE}:`) ? t : null, chemin: f, captures: existsSync(join(p.presentation.dossier, l, "captures")) ? join(p.presentation.dossier, l, "captures") : null }];
  }));
  const texteJuge = consigneJuge({ nom: p.nom, rang: p.rang, total: etat.phases.length, demande, empreinteDemande: etat.demande.empreinte, precedente: p.precedente ? { ...p.precedente, texte: lireTexte(join(p.entree.chemin, p.precedente.fichier)) } : null,
    brief: texteBrief, rubrique, empreintePresentation: empreinteJ, productions: prodJuge, dossierPresentation: p.presentation.dossier, critiques: lot });
  for (const g of [gardeDemande(texteJuge, etat.demande), gardePrecedente(texteJuge, p.precedente), gardeBrief(texteJuge, texteBrief), gardeAveugle(texteJuge, "la consigne du juge, critiques comprises", [p.presentation.dossier])])
    if (g) { sauver(); fin("FAIL", { travail, phase: p.nom, message: `${g} ; la consigne du juge n'est pas écrite` }, 1); }
  const fJ = join(p.dossier, "consigne-juge.md");
  writeFileSync(fJ, texteJuge);
  const parGravite = Object.fromEntries(GRAVITES_CRITIQUE.map((g) => [g, lot.filter((x) => x.gravite === g).length]));
  Object.assign(c, { etat: "jouee", jouee_le: maintenant(), lot: { chemin: fLot, empreinte: empreinteLot }, consigne_juge: { chemin: fJ, empreinte: shaFichier(fJ) }, empreinte: empreinteJ,
    comptes: { ...comptes, a_juger: parGravite.grave + parGravite.majeur, par_gravite: parGravite }, tiers_absents: absents });
  sauver();
  fin(absents.length ? "PARTIEL" : "PASS", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode,
    ...(absents.length ? { motif: `${absents.length} tiers sans critique rendue (tiers_absents) : la phase continue avec les critiques présentes` } : {}), ...critiqueJouee(travail, etat, p) }, absents.length ? 4 : 0);
}

// ---- consolider ---------------------------------------------------------------------------------------------------------------------------------------------------------
function consolider(args) {
  const o = lireOptions(args, ["--travail", "--consolidee", "--jugement", "--sorts", "--sortie"]);
  const { travail, etat, sauver } = chargerChaine(o);
  if (etat.close) refus(`la chaîne ${etat.chaine} est close : une chaîne close ne se rejoue pas`);
  const p = etat.phases[etat.courante];
  if (p.nom === PHASE_ISTO) refus("la phase courante est isto : elle se joue par phases isto, puis se clôt par trio.mjs clore et phases clore");
  if (p.etat !== "presentee") refus(`la phase ${p.nom} n'est pas présentée : phases produire d'abord (${p.etat === "lancee" ? "son lancement est à reprendre, --reprendre" : "elle n'est pas lancée"})`);
  const { rubrique } = verifierSceauxCommuns(travail, etat);
  // Règle 2 : la production de Claude, telle que scellée avant le lancement des tiers.
  if (!estFichier(p.claude.chemin) || shaFichier(p.claude.chemin) !== p.claude.empreinte) refus(`scellé de Claude : la production (${p.claude.chemin}) a été modifiée ou retirée après son scellé du ${p.claude.scelle_le} ; une production modifiée après le scellé ne se consolide pas. Elle se rétablit telle qu'elle a été scellée (empreinte ${court(p.claude.empreinte)})`);
  // Lot trio-critique (règles 12 et 17) : dans une chaîne avec critique, une phase à plusieurs productions ne se consolide qu'après son temps de critique, sur la critique de
  // Claude et le lot tels que scellés.
  const avecCritique = critiqueActive(etat) && !!p.presentation, cc = avecCritique ? p.critique : null;
  if (o["--sorts"] !== undefined && !avecCritique) refus(`--sorts ne va qu'avec le temps de critique d'une phase à plusieurs productions : ${critiqueActive(etat) ? `la phase ${p.nom} n'a que la production de Claude` : `cette chaîne est ouverte avec ${OPTION_SANS_CRITIQUE}`}`);
  if (avecCritique) {
    if (!cc || cc.etat !== "jouee") refus(`ordre : le temps de critique de la phase ${p.nom} n'est pas joué (${cc ? cc.etat : "non préparé"}) ; dans une chaîne avec critique, phases critiquer se joue entre phases produire et phases consolider, puis le juge neuf lit les critiques : rien n'est consolidé`);
    if (!estFichier(cc.critique_claude.chemin) || shaFichier(cc.critique_claude.chemin) !== cc.critique_claude.empreinte) refus(`scellé de Claude : la critique de Claude (${cc.critique_claude.chemin}) a été modifiée ou retirée après son scellé du ${cc.critique_claude.scelle_le} ; une critique modifiée après le scellé ne se consolide pas. Elle se rétablit telle qu'elle a été scellée (empreinte ${court(cc.critique_claude.empreinte)})`);
    if (!estFichier(cc.lot.chemin) || shaFichier(cc.lot.chemin) !== cc.lot.empreinte) refus(`le lot des critiques a changé depuis que le juge l'a reçu (${cc.lot.chemin}) : le jugement ne vaut que pour le lot scellé`);
  }
  if (!o["--consolidee"]) refus(`phases consolider : --consolidee <fichier> attendu, la version consolidée de la phase ${p.nom}`);
  const consolidee = resolve(o["--consolidee"]);
  if (!estFichier(consolidee) || statSync(consolidee).size === 0) refus(`--consolidee : fichier absent ou vide (${consolidee})`);
  if (dedans(consolidee, join(travail, "phases"))) refus(`--consolidee : la version consolidée (${consolidee}) vit hors du dossier phases/ de la chaîne, où les tiers travaillent`);
  const texteConsolide = texteUtf8(consolidee);
  if (texteConsolide === null) refus(`--consolidee : la version consolidée n'est pas un texte UTF-8 (${consolidee})`);
  if (texteConsolide.includes(`<!-- ${MARQUE}:`)) refus(`--consolidee : la version consolidée porte un marqueur réservé (« <!-- ${MARQUE}: ») qui la délimite dans la consigne suivante ; il se retire du texte`);
  let jugement = null, revelation = { A: "claude" }, membreBase = "claude", lettreBase = null, critiques = null;
  if (p.presentation) {
    for (const [l, f] of Object.entries(p.presentation.fichiers)) if (!estFichier(f.chemin) || shaFichier(f.chemin) !== f.empreinte) refus(`la production ${l} de la présentation a changé depuis que le juge l'a reçue (${f.chemin}) : le jugement ne vaut que pour la présentation scellée`);
    const fJ = resolve(o["--jugement"] || p.presentation.jugement);
    if (!estFichier(fJ)) refus(`jugement absent (${fJ}) : la session y enregistre telle quelle la réponse du juge neuf (agent relecteur, consigne ${(avecCritique ? cc.consigne_juge : p.presentation.consigne_juge).chemin})`);
    const lu = lireBlocJson(readFileSync(fJ, "utf8"));
    if (lu.motif) refus(`jugement illisible (${fJ}) : ${lu.motif}`);
    const productions = Object.fromEntries(Object.entries(p.presentation.fichiers).map(([l, f]) => [l, readFileSync(f.chemin, "utf8")]));
    // Lot trio-critique : le juge d'une phase critiquée recopie l'empreinte de sa consigne, qui scelle la présentation et le lot des critiques ensemble.
    jugement = jugerJugement(lu.objet, { lettres: p.presentation.lettres, rubrique, empreintePresentation: avecCritique ? cc.empreinte : p.presentation.empreinte, productions });
    if (jugement.message) refus(jugement.message);
    if (avecCritique) {
      // Règles 18 et 19 : chaque critique grave ou majeure est jugée, preuve relue ; chaque critique fondée qui vise la base ou un élément repris a son sort, déclaré par Claude.
      const lot = (lireJson(cc.lot.chemin) || {}).critiques || [];
      const jc = jugerCritiques(lu.objet.critiques, lot, productions);
      if (jc.message) refus(jc.message);
      const dus = sortsDus({ fondees: jc.fondees, lot, base: jugement.base, reprises: lu.objet.reprises.map((r) => ({ lettre: r.lettre, extrait: r.extrait })), productions });
      let sorts = { traitees: [], ecartees: [] }, fSorts = null;
      if (dus.length && o["--sorts"] === undefined) refus(`sorts : ${dus.length} critique(s) jugée(s) fondée(s) visent la base ou un élément repris (n° ${dus.join(", ")}) : --sorts <sorts.json> attendu, où Claude déclare chacune traitée dans la version consolidée, ou écartée avec son motif ; rien n'est consolidé`);
      if (o["--sorts"] !== undefined) {
        fSorts = resolve(o["--sorts"]);
        if (!estFichier(fSorts)) refus(`--sorts : fichier absent (${fSorts})`);
        const js = jugerSorts(lireJson(fSorts), dus, lot);
        if (js.message) refus(js.message);
        sorts = js;
      }
      const cleC = lireJson(cc.cle) || {}, auteurs = cleC.auteurs || {};
      const parMembre = {};
      for (const [m, x] of Object.entries(cleC.par_membre || {})) parMembre[m] = { emises: x.emises, verifiees: x.verifiees, fondees: jc.fondees.filter((n) => auteurs[n] === m).length };
      critiques = { du: true, emises: cc.comptes.emises, verifiees: cc.comptes.verifiees, rejetees: cc.comptes.rejetees, jugees: jc.jugees.length, fondees: jc.fondees.length, sort_du: dus.length,
        traitees: sorts.traitees.length, ecartees: sorts.ecartees.length, noms_masques: cc.comptes.noms_masques, par_membre: parMembre, tiers_absents: cc.tiers_absents.map(({ agent, cause }) => ({ agent, cause })),
        detail: { fondees: jc.fondees, dus, traitees: sorts.traitees, ecartees: sorts.ecartees, auteurs }, fichier_sorts: fSorts };
    }
    let cle = null; try { cle = JSON.parse(readFileSync(p.presentation.cle, "utf8")).revelation; } catch { /* jugé ci-dessous */ }
    if (!cle || p.presentation.lettres.some((l) => !["claude", "codex", "antigravity"].includes(cle[l]))) fin("FAIL", { travail, phase: p.nom, message: `clé des lettres absente ou illisible (${p.presentation.cle}) : la consolidation ne se révèle pas, rien n'est écrit` }, 1);
    revelation = cle; lettreBase = jugement.base; membreBase = cle[jugement.base];
  } else if (o["--jugement"] !== undefined) refus(`la phase ${p.nom} n'a qu'une production, celle de Claude : aucun juge n'est dû, --jugement ne s'y joint pas`);
  // La version consolidée se copie et se scelle : elle ouvre la phase suivante, même empreinte (règle 7).
  const dossierC = join(p.dossier, "consolidee"), copie = join(dossierC, p.livrable);
  mkdirSync(dossierC, { recursive: true }); copyFileSync(consolidee, copie);
  const empreinteC = shaFichier(copie);
  const parMembre = (liste) => { const m = {}; for (const x of liste) { const k = revelation[x.lettre]; m[k] = (m[k] || 0) + 1; } return m; };
  const ligne = { ts: maintenant(), type: "phase", geste: "phases", version_skill: versionSkill(), chaine: etat.chaine, demande: p.trio ? p.trio.demande : null, objet: OBJETS_JOURNAL.includes(etat.objet) ? etat.objet : null,
    phase: p.nom, rang: p.rang, phases_total: etat.phases.length, mode: p.mode, productions: p.presentation ? p.presentation.lettres.length : 1, juge: p.presentation ? "neuf" : "non_du",
    base: membreBase, scores: jugement ? Object.fromEntries(Object.entries(jugement.scores).map(([l, s]) => [revelation[l], s])) : null,
    reprises: { total: jugement ? jugement.reprises.length : 0, par_membre: jugement ? parMembre(jugement.reprises) : {} },
    ecartes: { total: jugement ? jugement.ecartes.length : 0, par_membre: jugement ? parMembre(jugement.ecartes) : {} },
    tiers_absents: (p.tiers_absents || []).map(({ agent, cause }) => ({ agent, cause })),
    // Lot trio-critique : le compte des critiques de la phase (règle 20 : Claude seul, le temps est sans objet et la ligne le dit) ; sans critique, la ligne de la 1.28.0.
    ...(critiques ? { critiques: (({ detail, fichier_sorts, ...x }) => x)(critiques) } : critiqueActive(etat) ? { critiques: { du: false, cause: "sans_objet" } } : {}),
    consolidee_empreinte: court(empreinteC) };
  const deja = ligneDejaEcrite(etat, p);
  if (deja && deja.consolidee_empreinte !== ligne.consolidee_empreinte) refus(`la phase ${p.nom} a déjà sa ligne au journal d'arbitrage (${deja.ts}) pour une autre version consolidée : une consolidation ne se réécrit pas`);
  const ecrit = deja ? { journal: fichierArbitrage() } : ajouterAuJournalArbitrage(ligne);
  if (ecrit.echec) fin("FAIL", { travail, phase: p.nom, message: ecrit.motif }, 1);
  if (critiques && critiques.fichier_sorts) copyFileSync(critiques.fichier_sorts, join(dossierC, "sorts.json"));
  p.consolidation = { le: maintenant(), source: consolidee, copie, empreinte: empreinteC, base: membreBase, base_lettre: lettreBase, reprises: ligne.reprises.total, ecartes: ligne.ecartes.total, ligne_ts: (deja || ligne).ts, journal: ecrit.journal ? "écrit" : "coupé",
    ...(ligne.critiques ? { critiques: ligne.critiques } : {}) };
  p.etat = "consolidee"; etat.courante += 1;
  preparerPhase(travail, etat, etat.courante);
  sauver();
  fin("PASS", { travail, chaine: etat.chaine, phase: p.nom, rang: p.rang, mode: p.mode, revelation: p.presentation ? Object.fromEntries(p.presentation.lettres.map((l) => [l, revelation[l]])) : null,
    base: { lettre: lettreBase, membre: membreBase }, ...(jugement ? { scores: jugement.scores } : {}), reprises: ligne.reprises, ecartes: ligne.ecartes, tiers_absents: ligne.tiers_absents,
    ...(critiques ? { critiques: { ...ligne.critiques, ...critiques.detail } } : {}),
    consolidee: { copie, empreinte: court(empreinteC) }, ligne: deja || ligne, journal: ecrit.journal, ...(deja ? { deja_ecrite: true } : {}), suivante: briefDe(travail, etat) }, 0);
}

// ---- isto ---------------------------------------------------------------------------------------------------------------------------------------------------------------
function isto(args) {
  const o = lireOptions(args, ["--travail", "--reponse-claude", "--capture", "--fil", "--delai", "--modele", "--effort", "--sortie"], ["--reprendre"]);
  const { travail, etat, sauver } = chargerChaine(o);
  if (etat.close) refus(`la chaîne ${etat.chaine} est close : une chaîne close ne se rejoue pas`);
  const p = etat.phases[etat.courante];
  if (p.nom !== PHASE_ISTO) refus(`enchaînement : la phase isto se joue après la consolidation de toutes les phases de production ; la phase en cours est ${p.nom} (${p.etat})`);
  const reprendre = !!o["--reprendre"];
  if (p.etat === "jouee" || (p.etat === "lancee" && !reprendre)) refus(`la phase isto est déjà ${p.etat === "jouee" ? "jouée" : `lancée (${p.lancee_le}) : --reprendre la reprend`} ; la suite est ${p.etat === "jouee" ? "phases clore" : "l'arbitrage, trio.mjs clore puis phases clore"}`);
  verifierSceauxCommuns(travail, etat);
  const consigne = lireTexte(p.consigne.chemin);
  for (const gx of [gardeDemande(consigne, etat.demande), gardeQualites(consigne)]) if (gx) refus(gx);
  if (shaFichier(p.consigne.chemin) !== p.consigne.empreinte) refus(`la consigne d'isto a été modifiée depuis sa préparation (${p.consigne.chemin}) : elle part telle que phases l'a écrite, rien n'est lancé`);
  if (!o["--reponse-claude"]) refus("scellé de Claude : --reponse-claude <constats.json> attendu ; Claude tient le test du lecteur et scelle ses constats avant le lancement des tiers, rien n'est lancé");
  const reponse = resolve(o["--reponse-claude"]);
  if (!estFichier(reponse)) refus(`scellé de Claude : réponse absente (${reponse}), rien n'est lancé`);
  if (dedans(reponse, join(travail, "phases"))) refus(`scellé de Claude : la réponse (${reponse}) est rangée sous ${join(travail, "phases")}, où les tiers travaillent ; elle vit hors de ce dossier`);
  try { const x = JSON.parse(lireTexte(reponse)); if (!x || typeof x !== "object") throw new Error("objet attendu"); } catch { refus(`--reponse-claude : un JSON de constats est attendu (${reponse})`); }
  const empreinteR = shaFichier(reponse);
  if (p.claude && p.claude.empreinte !== empreinteR) refus(`la réponse de Claude a changé depuis son scellé du ${p.claude.scelle_le} : la reprise ne mêle pas deux réponses`);
  // La capture et le fil d'ISTO, quand la session les donne, rejoignent le dossier des tiers ; une reprise garde ceux du premier lancement.
  const scelles = { ...p.entree.scelles };
  const ajouts = [["--capture", "CAPTURE-ISTO.md"], ["--fil", "FIL-ISTO.md"]];
  const gc = gardeCloisonnement(p.entree.chemin, { ...scelles, ...(p.ajouts || {}) }, { chemin: reponse, empreinte: empreinteR });
  if (gc) refus(gc);
  const ge = gardeEntree(p.entree.chemin, { ...scelles, ...(p.ajouts || {}) });
  if (ge) refus(ge);
  p.ajouts = p.ajouts || {};
  for (const [opt, nom] of ajouts) {
    if (o[opt] === undefined) continue;
    if (!estFichier(o[opt])) refus(`${opt} : fichier absent (${resolve(o[opt])})`);
    const e = shaFichier(resolve(o[opt]));
    if (p.ajouts[nom] && p.ajouts[nom] !== e) refus(`${opt} : le fichier a changé depuis le premier lancement d'isto : la reprise ne mêle pas deux versions`);
    copyFileSync(resolve(o[opt]), join(p.entree.chemin, nom)); p.ajouts[nom] = e;
  }
  if (!p.claude) p.claude = { chemin: reponse, empreinte: empreinteR, scelle_le: maintenant() };
  p.etat = "lancee"; p.lancee_le = p.lancee_le || maintenant(); sauver();
  const trio = join(p.dossier, "trio"), repris = reprendre && existsSync(join(trio, "trio-etat.json"));
  // Suite 2 du lot : l'arbitre neuf d'isto relit la demande d'origine, et la capture et le fil quand la session les a donnés, même quand aucun constat ne les cite.
  const sourcesArbitre = ["--demande-arbitre", "DEMANDE.md", ...Object.keys(p.ajouts).sort().flatMap((nom) => ["--source-arbitre", nom])];
  const r = lancerTrio(["relire", "--objet", etat.objet, "--entree", p.entree.chemin, "--consigne", p.consigne.chemin, "--json", "--reponse-claude", reponse, "--travail", trio, ...sourcesArbitre,
    ...(etat.agent ? ["--agent", etat.agent] : []), ...(etat.pseudonymes ? ["--pseudonymes", etat.pseudonymes] : []), ...relais(o), ...(repris ? ["--reprendre"] : [])], etat.chaine);
  const j = r.j;
  if (!j || typeof j.verdict !== "string") fin("FAIL", { travail, phase: p.nom, message: `trio.mjs relire n'a pas rendu de sortie lisible (code ${r.code}${r.erreur ? `, ${r.erreur}` : ""}) : phases isto --reprendre la reprend` }, 1);
  if (j.verdict === "REFUS") refus(`trio.mjs relire a refusé la phase isto : ${j.message || "refus sans message"} ; phases isto --reprendre la reprend une fois la cause levée${remedeChaine(j)}`, { trio: { verdict: j.verdict, ...(j.ouvertes ? { ouvertes: j.ouvertes } : {}), ...(j.remede ? { remede: j.remede } : {}) } });
  if (j.verdict === "ABSENT_LANCEUR") fin("FAIL", { travail, phase: p.nom, message: j.message }, 3);
  const arbitrables = AGENTS.filter((a) => j.agents && j.agents[a] && ["PASS", "PARTIEL"].includes(j.agents[a].verdict));
  p.trio = { travail: trio, verdict: j.verdict, demande: existsSync(join(trio, "trio-etat.json")) ? JSON.parse(readFileSync(join(trio, "trio-etat.json"), "utf8")).demande : null, agents: Object.fromEntries(AGENTS.map((a) => [a, j.agents && j.agents[a] ? j.agents[a].verdict : null])) };
  p.tiers_absents = AGENTS.filter((a) => !arbitrables.includes(a)).map((a) => { const v = (j.agents && j.agents[a] && j.agents[a].verdict) || "ABSENT"; return { agent: a, verdict: v, cause: v === "ABSENT" ? "absent" : v === "NON_VERIFIE" ? "non_verifie" : v === "NON_DEMANDE" ? "non_demande" : v === "FAIL" ? (Number(j.agents[a].essais) > 1 ? "echec_apres_relance" : "echec") : "refus" }; });
  const lances = AGENTS.filter((a) => j.agents && j.agents[a] && !SANS_RETOUR.includes(j.agents[a].verdict));
  p.mode = !arbitrables.length ? "claude_seul" : arbitrables.length < (etat.agent ? 1 : 2) ? "partiel" : "trio";
  if (p.mode === "claude_seul") {
    p.etat = "jouee"; p.jouee_le = maintenant(); sauver();
    fin(lances.length ? "PARTIEL" : "CLAUDE_SEUL", { travail, chaine: etat.chaine, phase: p.nom, mode: p.mode, tiers_absents: p.tiers_absents, ...(lances.length ? { motif: "aucun tiers lancé n'a rendu de retour arbitrable : la phase isto se joue par Claude seul, sur ses constats scellés" } : {}),
      consigne: "Claude corrige le livrable consolidé de ses propres constats, le juge par l'oracle de son domaine, puis clôt la chaîne.", commande_clore: `node "${TRIO_JS}" phases clore --travail "${travail}"` }, lances.length ? 4 : 0);
  }
  sauver();
  fin(j.verdict, { travail, chaine: etat.chaine, phase: p.nom, mode: p.mode, tiers_absents: p.tiers_absents, trio: { travail: trio, demande: p.trio.demande },
    ...(j.arbitrer ? { arbitrer: j.arbitrer } : {}), ...(j.cloture ? { cloture: j.cloture } : {}),
    consigne: `L'arbitrage à l'aveugle des constats d'isto suit le parcours d'une relecture du Trio (champ arbitrer) : arbitre neuf si dû, fichier d'arbitrage, puis trio.mjs clore --travail "${trio}". La chaîne se clôt ensuite par phases clore.`,
    commande_clore: `node "${TRIO_JS}" phases clore --travail "${travail}"` }, j.verdict === "PASS" ? 0 : 4);
}

// ---- clore --------------------------------------------------------------------------------------------------------------------------------------------------------------
function clore(args) {
  const o = lireOptions(args, ["--travail", "--sortie"]);
  const { travail, etat, sauver } = chargerChaine(o);
  if (etat.close) fin("PASS", { travail, chaine: etat.chaine, deja_close: true, close: etat.close }, 0);
  const nonConsolidees = etat.phases.filter((p) => p.nom !== PHASE_ISTO && p.etat !== "consolidee").map((p) => p.nom);
  if (nonConsolidees.length) refus(`la chaîne ne se clôt pas : phase(s) non consolidée(s) : ${nonConsolidees.join(", ")} ; chaque phase se produit, se juge et se consolide, puis vient isto`);
  const p = etat.phases[etat.phases.length - 1];
  if (p.etat === "a_jouer") refus("ISTO obligatoire : la phase isto n'est pas jouée ; une chaîne ne se clôt qu'après le test du lecteur du Trio sur le livrable consolidé (phases isto)");
  let relectureClose = false;
  if (p.etat === "lancee") {
    let e = null; try { e = JSON.parse(readFileSync(join(p.trio.travail, "trio-etat.json"), "utf8")); } catch { /* jugé ci-dessous */ }
    if (!e || !e.cloture) refus(`ISTO obligatoire : la relecture d'isto n'est pas close ; l'arbitrage se clôt d'abord par node "${TRIO_JS}" clore --travail "${p.trio.travail}", puis phases clore`);
    relectureClose = true;
  }
  const ligne = { ts: maintenant(), type: "phase", geste: "phases", version_skill: versionSkill(), chaine: etat.chaine, demande: p.trio ? p.trio.demande : null, objet: OBJETS_JOURNAL.includes(etat.objet) ? etat.objet : null,
    phase: PHASE_ISTO, rang: p.rang, phases_total: etat.phases.length, mode: p.mode, relecture_close: relectureClose, base: null, reprises: null, ecartes: null,
    tiers_absents: (p.tiers_absents || []).map(({ agent, cause }) => ({ agent, cause })), chaine_close: true };
  const deja = ligneDejaEcrite(etat, p);
  const ecrit = deja ? { journal: fichierArbitrage() } : ajouterAuJournalArbitrage(ligne);
  if (ecrit.echec) fin("FAIL", { travail, message: ecrit.motif }, 1);
  if (p.etat !== "jouee") { p.etat = "jouee"; p.jouee_le = maintenant(); }
  etat.close = { le: maintenant(), ligne_ts: (deja || ligne).ts, journal: ecrit.journal ? "écrit" : "coupé" };
  sauver();
  fin("PASS", { travail, chaine: etat.chaine, phases: etat.phases.map((x) => ({ phase: x.nom, mode: x.mode || null, base: x.consolidation ? x.consolidation.base : null })), ligne: deja || ligne, journal: ecrit.journal, close: etat.close,
    livrable: etat.phases[etat.phases.length - 2].consolidation.copie,
    ...(relectureClose ? { livraison: { commande: `node "${TRIO_JS}" livrer --travail "${p.trio.travail}" --appliques <n,n,…> --oracle <nom de l'oracle du domaine> --verdict <PASS|PARTIEL|FAIL|NON_JOUE>`, consigne: "après la correction du livrable consolidé avec les groupes retenus d'isto et le jugement de l'oracle de son domaine" } } : {}) }, 0);
}

// ---- bilan --------------------------------------------------------------------------------------------------------------------------------------------------------------
/**
 * Les lignes `type: "phase"` du journal d'arbitrage, pour `trio.mjs bilan` : chaînes, phases jouées par mode, base retenue par membre, reprises et écartés par membre,
 * tiers absents par cause. Mêmes filtres que bilanStrategies (objet, depuis, jusqua, version). Une ligne d'une autre forme ne compte pas.
 */
export function bilanPhases(lignes, { objet = null, depuis = null, jusqua = null, version = null } = {}) {
  const borne = depuis ? Date.parse(`${depuis}T00:00:00`) : null;
  const finP = jusqua ? (() => { const d = new Date(`${jusqua}T00:00:00`); d.setDate(d.getDate() + 1); return d.getTime(); })() : null;
  const L = lignes.filter((l) => l && l.type === "phase" && l.geste === "phases" && typeof l.chaine === "string" && (borne === null || Date.parse(l.ts) >= borne) && (finP === null || Date.parse(l.ts) < finP)
    && (version === null || l.version_skill === version) && (!objet || (OBJETS.includes(l.objet) ? l.objet : "non_dit") === objet));
  const ajouter = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };
  const modes = {}, base = {}, reprises = {}, ecartes = {}, absents = {}, parPhase = {};
  // Lot trio-critique : les comptes du temps de critique, sur les lignes qui le portent (une ligne de la 1.28.0, ou d'une chaîne sans critique, n'en porte pas).
  const critiques = { phases: 0, sans_objet: 0, emises: 0, verifiees: 0, fondees: 0, traitees: 0, ecartees: 0, noms_masques: 0, par_membre: {}, tiers_absents: {} };
  for (const l of L) {
    ajouter(modes, l.mode || "?");
    const pp = parPhase[l.phase] || (parPhase[l.phase] = { lignes: 0, modes: {}, base_par_membre: {} });
    pp.lignes++; ajouter(pp.modes, l.mode || "?");
    if (l.phase !== PHASE_ISTO && typeof l.base === "string") { ajouter(base, l.base); ajouter(pp.base_par_membre, l.base); }
    for (const [k, n] of Object.entries((l.reprises && l.reprises.par_membre) || {})) ajouter(reprises, k, Number(n) || 0);
    for (const [k, n] of Object.entries((l.ecartes && l.ecartes.par_membre) || {})) ajouter(ecartes, k, Number(n) || 0);
    for (const x of Array.isArray(l.tiers_absents) ? l.tiers_absents : []) ajouter(absents, `${x.agent}:${x.cause}`);
    const c = l.critiques && typeof l.critiques === "object" ? l.critiques : null;
    if (c && c.du === false) critiques.sans_objet++;
    if (c && c.du === true) {
      critiques.phases++;
      for (const k of ["emises", "verifiees", "fondees", "traitees", "ecartees", "noms_masques"]) critiques[k] += Number(c[k]) || 0;
      for (const [m, x] of Object.entries(c.par_membre || {})) { const d = critiques.par_membre[m] || (critiques.par_membre[m] = { emises: 0, verifiees: 0, fondees: 0 }); for (const k of ["emises", "verifiees", "fondees"]) d[k] += Number(x && x[k]) || 0; }
      for (const x of Array.isArray(c.tiers_absents) ? c.tiers_absents : []) ajouter(critiques.tiers_absents, `${x.agent}:${x.cause}`);
    }
  }
  const chaines = new Set(L.map((l) => l.chaine)), closes = new Set(L.filter((l) => l.phase === PHASE_ISTO && l.chaine_close).map((l) => l.chaine));
  return { lignes: L.length, chaines: chaines.size, chaines_closes: closes.size, modes, base_par_membre: base, reprises_par_membre: reprises, ecartes_par_membre: ecartes, tiers_absents: absents, par_phase: parPhase, critiques,
    source: "journal d'arbitrage : lignes type phase (trio.mjs phases consolider, une par phase de production ; phases clore, une pour isto) ; base_par_membre compte les phases de production dont la base retenue vient de ce membre ; critiques somme les comptes du temps de critique des lignes qui le portent (phases : temps joué, sans_objet : phase de Claude seul)" };
}

/** L'aiguillage de `trio.mjs phases <commande>`. */
export async function principal(args) {
  [commande] = args;
  const reste = args.slice(1);
  // Lot trio-critique (règle 20) : l'option de critique se donne à l'ouverture et se scelle ; donnée à une autre commande, elle changerait la chaîne en cours.
  if (["produire", "critiquer", "consolider", "isto", "clore"].includes(commande) && reste.includes(OPTION_SANS_CRITIQUE)) refus(`${OPTION_SANS_CRITIQUE} se donne à phases ouvrir et se scelle avec la chaîne : le temps de critique se garde ou se retire pour toute la chaîne, il ne change pas en cours de chaîne (une chaîne neuve s'ouvre avec l'autre choix)`);
  if (commande === "ouvrir") ouvrir(reste);
  else if (commande === "produire") produire(reste);
  else if (commande === "critiquer") await critiquer(reste);
  else if (commande === "consolider") consolider(reste);
  else if (commande === "isto") isto(reste);
  else if (commande === "clore") clore(reste);
  else { commande = commande || null; refus("phases : commande attendue, ouvrir, produire, critiquer, consolider, isto ou clore (references/lanceur.md, section trio.mjs phases)"); }
}
