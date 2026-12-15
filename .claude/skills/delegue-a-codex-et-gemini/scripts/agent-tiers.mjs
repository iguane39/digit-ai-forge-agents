#!/usr/bin/env node
/**
 * agent-tiers.mjs — lance Codex (GPT) ou Antigravity (Gemini) pour l'un des 3 gestes que la Factory
 * leur confie (D-240 (b) et réponse du porteur à D-231, 23/11/2026) : relire, concevoir, image.
 *
 * Règles tenues par construction, jamais par la consigne :
 * - l'agent travaille dans un DOSSIER JETABLE hors de tout dépôt git : le lanceur refuse un dossier
 *   qui est, ou qui est sous, un dossier portant `.git`. L'appelant y copie l'entrée et en ressort
 *   le résultat. Raison : le bac à sable d'Antigravity bloque le réseau mais ne confine pas
 *   l'écriture (essai A-6 du 23/11/2026) ; celui de Codex interdit `.git`, donc tout commit ;
 * - aucun drapeau qui lève un bac à sable n'est jamais construit (`--dangerously-*`,
 *   `danger-full-access`) ; le geste `relire` est en lecture seule chez Codex (`-s read-only`) et
 *   en mode `plan` chez Antigravity ;
 * - l'entrée standard est fermée : une question de l'agent ne peut pas bloquer le lanceur.
 *
 * Configuré ou rien (consigne du porteur du 23/11/2026 à 17:38) : un agent ne travaille que s'il est
 * installé ET connecté sur le poste. Sinon, Claude fait le geste seul et RIEN n'est signalé comme une
 * erreur : le geste `etat` rend la liste des agents prêts, et un geste lancé vers un agent absent rend
 * le verdict ABSENT, code 0. La première fois qu'un agent manque sur le poste, la sortie porte une
 * `annonce` unique : Codex et Gemini peuvent travailler avec Claude, sur abonnement payant, et la
 * procédure pas à pas existe. La marque de cette annonce vit dans `~/.digit-ai/agents-tiers.json`
 * (ou `FORGE_UTILISATEUR_DIR`), hors de tout dépôt.
 *
 * Usage :
 *   node agent-tiers.mjs etat [--a-blanc]   (--a-blanc : ne pose pas la marque de l'annonce)
 *   node agent-tiers.mjs relire    --agent codex|antigravity --dossier <d> --consigne <f.md> [--json] [--correspondance <table>] [--pseudonymes <table>] [--sortie <f>]
 *   node agent-tiers.mjs concevoir --agent codex|antigravity --dossier <d> --consigne <f.md> [--livrables <a,b>] [--pseudonymes <table>] [--sortie <f>]
 *   node agent-tiers.mjs image     --agent codex|antigravity --dossier <d> --prompt "<texte>" --nom <fichier.png> [--sortie <f>]
 *   node agent-tiers.mjs transcrire --agent antigravity --dossier <d> --audio <extrait.mp3> [--nom transcript.json] [--duree <s>] [--contexte "<texte>"] [--sortie <f>]
 *   options communes : --delai <s> (défaut 600 pour concevoir, 900 pour transcrire, 400 sinon) · --modele <id> · --effort <niveau> (défaut high) · --a-blanc
 *   transcrire (RP-231 et RP-232 du produit digit-ai-marketing, 05/12/2026) : Gemini écoute l'audio du dossier sur l'abonnement du
 *   porteur et écrit {"tours":[{"t","locuteur","texte"}]} ; Antigravity seul, l'écoute de Codex n'est pas mesurée. Le lanceur juge le
 *   fichier rendu (JSON lisible, tours non vides, horodatages croissants, dernier horodatage entre 85 et 105 % de --duree) : un défaut rend
 *   PARTIEL (code 4), un agent qui dit ne pas entendre l'audio rend FAIL avec son motif. Sortie `controle` {tours, mots, dernier, locuteurs}.
 *   relire (TF-3097, Produit-82 20261206f) : le dossier jetable est souvent une copie pseudonymisée dont les fichiers portent un nom d'emprunt ;
 *   la consigne du lanceur dit au relecteur qu'un chemin sous nom d'emprunt ne se juge pas par son existence (jamais de plafond de note sur un
 *   « fichier absent »). --correspondance <table> lui remet en plus la table « nom d'emprunt => chemin lisible » (une entrée par ligne, ou un
 *   objet JSON), déposée dans le dossier sous CORRESPONDANCE-CHEMINS.txt (nom réservé) ; elle passe par la porte des noms avec le dossier.
 *   Sortie `correspondance` {entrees, alias_absents} (noms d'emprunt que la table cite et que le dossier ne contient pas).
 *   --pseudonymes <table> (TF-3135, relire et concevoir) : le lanceur pseudonymise lui-même le dossier jetable, contenus UTF-8 et noms de fichiers,
 *   d'après la table « nom réel => nom d'emprunt » (une entrée par ligne, ou un objet JSON), puis le dossier passe la porte des noms. Il contrôle
 *   les RÉSIDUS (un nom réel encore lisible : un emprunt qui le contient, un binaire qui le porte) et les DOUBLONS de remplacement (« Acme managés »
 *   devenu « services managés managés » quand l'emprunt est « services managés ») ; l'un ou l'autre refuse (code 2) sans rien écrire, et le message
 *   donne les comptes et les emplacements (rang du fichier, ligne), jamais un nom. Sortie `pseudonymisation` {entrees, fichiers, fichiers_modifies,
 *   fichiers_renommes, remplacements}.
 *   relire --json (TF-3098, Produit-82 20261206g) : chaque champ extrait (`extrait`, `citation`, `quote`…) est comparé au fichier, à la ligne citée
 *   à 2 lignes près ; la sortie porte `controle_extraits` {verifies, introuvables, non_verifiables} et, si un extrait est introuvable, un
 *   `avertissement`. Le verdict ne change pas : une citation fausse n'annule pas la relecture, mais Claude ne retient aucun constat sur elle.
 *   --a-blanc rend la commande construite sans rien lancer (voie des recettes).
 *   --livrables <a,b> (concevoir) : les fichiers que le brief demande, relatifs au dossier ; sans cette
 *   option, les fichiers écrits pendant le geste tiennent lieu de livrables.
 *   concevoir joint aussi à la consigne l'extrait de references/regles-jugees-concevoir.md (TF-2908) :
 *   les règles que les oracles du socle jugent sur une page HTML, et les commandes à rejouer.
 * Sortie : JSON {verdict, geste, agent, modele, dossier, duree_s, code, reponse, json, fichiers_ecrits, sortie}
 *   etat : JSON {verdict PRET|CLAUDE_SEUL, agents:{codex, antigravity}, disponibles, annonce, procedure}
 *   PARTIEL : ajoute {livrables, motif} ; FAIL avec --livrables : ajoute {livrables_manquants}
 *   FAIL par permission refusée (TF-2915) : statut `permission refusée (<outil>)`, ajoute {outil_refuse, motif} ;
 *   un refus tenté puis repris, geste réussi : PASS avec {refus_permission_tente}
 * Exit : 0 l'agent a rendu, ou verdict ABSENT (agent non configuré, pas une erreur), ou `etat`
 *        · 1 l'agent a échoué, dépassé le délai sans livrable, ou rendu un JSON illisible avec --json
 *          · 1 aussi (TF-3053) : avec --json, l'agent a rendu un JSON dont la clé `erreur` est renseignée et dont toutes les autres
 *            valeurs sont vides (il dit lui-même n'avoir rien pu lire) : FAIL, sa phrase d'erreur dans le motif, jamais PASS
 *        · 2 appel refusé (argument manquant, dossier sous un dépôt)
 *        · 4 PARTIEL (TF-2856) : geste concevoir, délai atteint, livrables écrits ; l'agent n'a pas rendu
 *          sa réponse finale, souvent parce que sa vérification a dépassé le délai : Claude juge les
 *          fichiers nommés, il ne refait pas le geste. 3 reste libre : « prérequis absent » ailleurs.
 *        · 4 aussi (TF-2916) : geste concevoir, l'agent a rendu mais un livrable porte un emplacement de gabarit non
 *          rempli (emplacement `__X__` en commentaire CSS ou JS, et formes voisines) ou lève une erreur JavaScript au chargement (navigateur de banc
 *          charger-page.py) : sortie {livrables_suspects, emplacements_non_remplis, erreurs_chargement, motif}.
 *          Un PASS de concevoir porte `controle` {emplacements, chargement} ; sans navigateur de banc le
 *          chargement y est dit « non vérifié ».
 *        · 4 aussi (TF-3047) : geste relire ou concevoir avec --json, l'agent a rendu un JSON dont AUCUNE valeur n'est
 *          renseignée (notes nulles ou à zéro, listes et preuves vides) : il n'a rien lu, le JSON est au schéma et vide.
 *          Sortie {json, motif} ; Claude refait la relecture ou relance une fois, il ne compte pas ce JSON comme une note.
 *          Chaque agent reçoit SA consigne d'outil, après celle de l'appelant (la dernière prime) : Codex lit ses fichiers
 *          par des commandes de lecture seule, Antigravity (relire) n'en lance aucune.
 *        · 2 aussi (TF-2989) : un nom de la table des noms interdits (ou des produits) est trouvé dans le dossier jetable
 *          (contenu et noms de fichiers) ou dans la consigne : l'envoi au service tiers est refusé avant tout lancement.
 *          Le message dit le nombre d'occurrences et l'emplacement, jamais le nom. Sortie `controle_noms` {verdict
 *          PASS|REFUS|NON_VERIFIE, fichiers, produits} ; NON_VERIFIE (table absente du poste) laisse l'envoi partir et le dit.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, rmdirSync } from "node:fs";
import { join, resolve, dirname, isAbsolute } from "node:path";
import { tmpdir, homedir } from "node:os";
import { fileURLToPath } from "node:url";

const MODELES = { codex: "gpt-6.2-sol", antigravity: "gemini-4-neon-high" };
const NOMS = { codex: "Codex", antigravity: "Gemini (par Antigravity)" };
const PROCEDURE = join(dirname(dirname(fileURLToPath(import.meta.url))), "references", "installer-codex-et-gemini.md");
// TF-2908 : l'extrait des règles que les oracles de la Factory jugent vit dans un fichier de référence du skill, jamais ici.
const REGLES_JUGEES = join(dirname(dirname(fileURLToPath(import.meta.url))), "references", "regles-jugees-concevoir.md");
// TF-2916 — les emplacements d'un gabarit que l'agent devait remplir. Le motif du retour est `/*__X__*/` (CSS, JS) ; les formes voisines
// des gabarits courants sont jugées de même. Majuscules seulement : `__proto__`, `__dirname` et `{{x:1}}` sont du code ordinaire.
// Chaque motif est retiré du texte une fois vu, pour qu'un `/*__X__*/` ne compte pas aussi comme son `__X__` intérieur.
const MOTIFS_GABARIT = [
  /\/\*__[A-Za-z0-9_]+__\*\//g,
  /<!--\s*__[A-Za-z0-9_]+__\s*-->/g,
  /\{\{\s*[A-Z][A-Z0-9_]*\s*\}\}/g,
  /%%[A-Z][A-Z0-9_]*%%/g,
  /(?<![A-Za-z0-9_])__[A-Z][A-Z0-9_]{2,}__(?![A-Za-z0-9_])/g,
];
// Le navigateur de banc : charger-page.py (Playwright + Chromium) ; AGENT_TIERS_BANC le remplace (script JS, pour les recettes) et
// AGENT_TIERS_PYTHON choisit l'interpréteur. Absent, le contrôle le dit (« non vérifié »), il ne rend ni échec ni faux « sans erreur ».
const BANC = process.env.AGENT_TIERS_BANC || join(dirname(fileURLToPath(import.meta.url)), "charger-page.py");
// TF-2989 : la porte des noms est celle du skill frère quality-oracles, jamais une copie.
const PORTE_NOMS = join(dirname(dirname(dirname(fileURLToPath(import.meta.url)))), "quality-oracles", "scripts", "oracle-nom-client-publie.mjs");
const TAILLE_MAX_NOMS = 5 * 1024 * 1024;
// TF-3097 : le fichier que le lanceur dépose dans le dossier jetable avec --correspondance ; son nom est réservé.
const FICHIER_CORRESPONDANCE = "CORRESPONDANCE-CHEMINS.txt";
// TF-3098 : l'écart toléré entre la ligne citée par le relecteur et la ligne où l'extrait se trouve (décision du registre : 2 lignes).
const TOLERANCE_LIGNES = 2;
// Les clés JSON où un relecteur met l'extrait qu'il cite, celles où il met le fichier et la ligne, et la forme `fichier.ext:ligne[-ligne]` d'une localisation.
const CLES_EXTRAIT = ["extrait", "citation", "quote", "extract", "verbatim", "texte_cite"];
const CLES_FICHIER = ["fichier", "file", "chemin", "path"];
const CLES_LIGNE = ["ligne", "lignes", "line", "lines"];
const LOC_CHAINE = /^(.+?\.[A-Za-z0-9]{1,8}):L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/;
const [geste, ...reste] = process.argv.slice(2);
const opt = (n) => { const i = reste.indexOf(n); return i >= 0 ? reste[i + 1] : null; };
const aBlanc = reste.includes("--a-blanc");
const nomTranscript = opt("--nom") || "transcript.json";   // geste transcrire : le fichier que l'agent écrit

let controleNoms = null;   // TF-2989 : le verdict de la porte des noms, porté par toute sortie qui suit le contrôle
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste, ...corps, ...(controleNoms && !corps.controle_noms ? { controle_noms: controleNoms } : {}) }, null, 1) + "\n";
  if (opt("--sortie") && !aBlanc) writeFileSync(opt("--sortie"), s);
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message) => fin("REFUS", { message }, 2);

// Chemins des agents : les mêmes que ceux du lancement, plus le fichier que pose leur connexion.
const cheminCodexJs = () => join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "npm", "node_modules", "@openai", "codex", "bin", "codex.js");
// AGENT_TIERS_AGY_JS (recettes seulement, TF-2915) : un script JS qui tient lieu d'agy.exe, lancé par node comme codex.js ; aucun
// agent réel n'est lancé par la recette.
const cheminAgy = () => process.env.AGENT_TIERS_AGY_JS || join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "agy", "bin", "agy.exe");

/** Installé : le binaire est là. Connecté : le fichier que la connexion pose existe (son contenu
 *  n'est jamais lu). Une connexion expirée ne se voit pas ici : le premier geste réel la révèle. */
function detecter() {
  const codexHome = process.env.CODEX_HOME || join(homedir(), ".codex");
  const codex = { installe: existsSync(cheminCodexJs()), connecte: existsSync(join(codexHome, "auth.json")) };
  const antigravity = { installe: existsSync(cheminAgy()), connecte: existsSync(join(homedir(), ".gemini", "antigravity-cli", "settings.json")) };
  for (const a of [codex, antigravity]) a.disponible = a.installe && a.connecte;
  return { codex, antigravity };
}

/** L'annonce ne sort qu'une fois par poste, et seulement si un agent au moins manque. */
function annonceUnique(agents) {
  const manquants = Object.keys(agents).filter((k) => !agents[k].disponible);
  if (!manquants.length) return null;
  const dossierUtil = process.env.FORGE_UTILISATEUR_DIR || join(homedir(), ".digit-ai");
  const marque = join(dossierUtil, "agents-tiers.json");
  if (existsSync(marque)) return null;
  const prets = Object.keys(agents).filter((k) => agents[k].disponible);
  const debut = prets.length
    ? `${prets.map((k) => NOMS[k]).join(" et ")} travaille déjà avec Claude sur ce poste. ${manquants.map((k) => NOMS[k]).join(" et ")} peut le rejoindre`
    : "Claude travaille seul sur ce poste. Codex et Gemini (par Antigravity) peuvent travailler avec lui";
  const accord = manquants.length > 1 ? "installés et connectés" : "installé et connecté";
  const texte = `${debut}, sur votre abonnement payant (ChatGPT pour Codex, compte Google pour Gemini), une fois ${accord}. Ils relisent un document, proposent une variante de design et génèrent des images. Je peux vous fournir la procédure pas à pas : dites « procédure Codex et Gemini ».`;
  if (!aBlanc) {
    try { mkdirSync(dossierUtil, { recursive: true }); writeFileSync(marque, JSON.stringify({ annonce_faite: new Date().toISOString(), manquants }, null, 1) + "\n"); }
    catch { /* marque non écrite : l'annonce reviendra, ce n'est pas une erreur */ }
  }
  return texte;
}

if (geste === "etat") {
  const agents = detecter();
  const disponibles = Object.keys(agents).filter((k) => agents[k].disponible);
  fin(disponibles.length ? "PRET" : "CLAUDE_SEUL", { agents, disponibles, annonce: annonceUnique(agents), procedure: PROCEDURE }, 0);
}
if (!["relire", "concevoir", "image", "transcrire"].includes(geste)) refus("geste attendu : etat, relire, concevoir, image ou transcrire");
const agent = opt("--agent");
if (!MODELES[agent]) refus("--agent attendu : codex ou antigravity");
// RP-232 (05/12/2026) : l'écoute d'un audio n'est mesurée que chez Antigravity (18 min 45 s transcrites en 503 s). Codex n'a pas d'écoute
// mesurée : le geste lui est refusé, l'appelant le confie à Antigravity ou le fait autrement.
if (geste === "transcrire" && agent !== "antigravity") refus("transcrire : Antigravity seul (--agent antigravity) ; l'écoute d'un audio par Codex n'est pas mesurée");
if (!aBlanc) {
  const agents = detecter();
  if (!agents[agent].disponible) fin("ABSENT", {
    agent, agents, annonce: annonceUnique(agents), procedure: PROCEDURE,
    message: `${NOMS[agent]} n'est pas configuré sur ce poste : Claude fait ce geste seul. Ce n'est pas une erreur, ne le signale pas comme tel.`,
  }, 0);
}
const dossierArg = opt("--dossier");
if (!dossierArg) refus("--dossier attendu : un dossier jetable, hors de tout dépôt git");
const dossier = resolve(dossierArg);
if (!existsSync(dossier) || !statSync(dossier).isDirectory()) refus(`dossier absent : ${dossier}`);
for (let d = dossier; ; d = dirname(d)) {
  if (existsSync(join(d, ".git"))) refus(`dossier sous un dépôt git (${d}) : copier l'entrée dans un dossier jetable hors dépôt`);
  if (dirname(d) === d) break;
}

let consigne = "";
if (geste === "image") {
  if (!opt("--prompt") || !opt("--nom")) refus("image : --prompt et --nom attendus");
  if (/[\\/]/.test(opt("--nom")) || !/\.png$/i.test(opt("--nom"))) refus("--nom : un nom de fichier .png, sans chemin");
  consigne = `Génère une image avec ton outil natif de génération d'images, puis enregistre-la en PNG sous le nom ${opt("--nom")} dans le dossier courant. Ne dessine pas par programme. Demande : ${opt("--prompt")}\n\nRends en une ligne : le fichier écrit, ses dimensions et l'outil employé.`;
} else if (geste === "transcrire") {
  const audio = opt("--audio");
  if (!audio || /[\\/]/.test(audio)) refus("transcrire : --audio attendu, un nom de fichier du dossier, sans chemin");
  if (!existsSync(join(dossier, audio))) refus(`transcrire : fichier audio absent du dossier : ${audio}`);
  if (/[\\/]/.test(nomTranscript) || !/\.json$/i.test(nomTranscript)) refus("--nom : un nom de fichier .json, sans chemin");
  if (opt("--duree") !== null && !(Number(opt("--duree")) > 0)) refus("--duree : une durée en secondes, positive");
  const contexte = opt("--contexte") ? `\n\nContexte donné par l'appelant : ${opt("--contexte")}` : "";
  consigne = `Transcription d'un audio. Le fichier ${audio}, dans le dossier courant, est un enregistrement en français, souvent une réunion à plusieurs personnes.${contexte}

Écoute-le avec ta capacité native de lecture audio, puis écris le fichier ${nomTranscript} dans le dossier courant.

Règles :
- Verbatim fidèle, sans résumer ni reformuler ; retire seulement les hésitations pures (euh, hum).
- Un tour de parole par entrée, avec l'horodatage de début relatif au début du fichier, au format MM:SS (les minutes peuvent dépasser 59).
- Attribue chaque tour à un locuteur : son prénom s'il est dit ou évident, sinon « Locuteur 1 », « Locuteur 2 »… de façon cohérente. N'invente pas de rôle.
- Termes techniques et noms de produits tels que prononcés.
- Passage inaudible : [inaudible]. Silence : ne rien écrire.
- Transcris le fichier en entier, jusqu'à sa fin.

Format du fichier : un JSON seul, {"tours":[{"t":"MM:SS","locuteur":"...","texte":"..."}]}, en UTF-8.

Si tu ne peux pas entendre l'audio, n'invente rien : écris ${nomTranscript} avec {"tours":[],"erreur":"<pourquoi, en une phrase>"}.

N'utilise aucun service en ligne, aucune clé d'API et aucun programme de transcription installé : seule ta propre écoute compte. Écris le fichier d'abord ; ta seule vérification est de relire ton JSON.`;
} else {
  const f = opt("--consigne");
  if (!f || !existsSync(f)) refus("--consigne attendu : le fichier de consigne");
  consigne = readFileSync(f, "utf8");
}

// TF-3135 : --pseudonymes <table> pseudonymise le dossier jetable (contenus et noms de fichiers) AVANT la porte des noms et avant la table de
// correspondance. Rien n'est écrit tant qu'un résidu ou un doublon de remplacement reste : le dossier garde alors son état d'origine.
let pseudonymisation = null;
if (reste.includes("--pseudonymes")) {
  if (!["relire", "concevoir"].includes(geste)) refus("--pseudonymes : les gestes relire et concevoir seulement (ils lisent un dossier jetable copié)");
  const f = opt("--pseudonymes");
  if (!f || f.startsWith("--") || !existsSync(f)) refus("--pseudonymes attendu : le fichier de la table « nom réel => nom d'emprunt »");
  const r = pseudonymiserDossier(dossier, lirePseudonymes(readFileSync(f, "utf8")));
  if (r.message) refus(r.message);
  pseudonymisation = r.resume;
}

// TF-3097 : la table « nom d'emprunt => chemin lisible » se dépose dans le dossier jetable AVANT la porte des noms, qui la juge comme tout le
// dossier : un chemin lisible qui porte un nom réel refuse l'envoi. Rien n'est écrit si la table est refusée.
let correspondance = null;
if (reste.includes("--correspondance")) {
  if (geste !== "relire") refus("--correspondance : le geste relire seulement (la table sert au relecteur qui juge des prémisses)");
  const f = opt("--correspondance");
  if (!f || f.startsWith("--") || !existsSync(f)) refus("--correspondance attendu : le fichier de la table « nom d'emprunt => chemin lisible »");
  const entrees = lireCorrespondance(readFileSync(f, "utf8"));
  const presents = new Set(lister(dossier).filter((x) => x !== FICHIER_CORRESPONDANCE));
  correspondance = { entrees: entrees.length, alias_absents: entrees.map(([a]) => a).filter((a) => !presents.has(a)), table: entrees };
  writeFileSync(join(dossier, FICHIER_CORRESPONDANCE), `Correspondance des noms d'emprunt du dossier vers les chemins lisibles (un nom d'emprunt => chemin lisible par ligne)\n${entrees.map(([a, l]) => `${a} => ${l}`).join("\n")}\n`);
}

// TF-2989 : rien ne part vers un service tiers avant que la porte des noms ait jugé le dossier jetable et la consigne.
{
  const noms = controlerNoms(dossier, consigne);
  controleNoms = noms.controle;
  if (noms.message) refus(noms.message);
}

const modele = opt("--modele") || MODELES[agent];
const effort = opt("--effort") || "high";
const delai = Number(opt("--delai") || (geste === "concevoir" ? 600 : geste === "transcrire" ? 900 : 400));
// TF-2915 : le geste relire n'accorde à Antigravity que read_file (voir `allow` plus bas) ; le mode sans interaction refuse tout
// autre outil, sans pouvoir le demander, et une commande tentée faisait échouer le geste en « json illisible ». La consigne
// interdit donc les commandes dès son ouverture ; concevoir et image gardent « une seule commande par appel » (command(*) accordé).
const sansCommande = agent === "antigravity" && geste === "relire";
const prealable = sansCommande
  ? "Préambule d'outil (Antigravity) : N'exécute AUCUNE commande, de quelque sorte que ce soit (ni shell, ni node, ni python, ni git) : le mode sans interaction refuse tout outil de commande et ne peut rien te demander, la commande échoue et ta relecture avec elle. Lis les fichiers avec ton seul outil de lecture. Ton dossier de travail est le dossier courant ; n'écris RIEN en dehors. Aucune question : tu travailles seul, jusqu'au bout."
  : agent === "codex"
  ? "Préambule d'outil (Codex) : ton dossier de travail est le dossier courant. N'utilise aucune commande git. PowerShell est en mode de langage restreint : pour lire et écrire un fichier, utilise Get-Content et Set-Content, jamais de type .NET ; tu peux lancer node et python. Les fichiers texte sont en UTF-8 sans marque d'ordre d'octets. Ne supprime aucun fichier existant. Aucune question : tu travailles seul, jusqu'au bout."
  : "Préambule d'outil (Antigravity) : ton dossier de travail est le dossier courant ; n'écris RIEN en dehors. Une seule commande par appel, sans opérateur de shell (pas de &&, |, ;). N'utilise aucune commande git. Ne supprime aucun fichier existant. Aucune question : tu travailles seul, jusqu'au bout.";
// TF-2908 (RT-69 du lot Produit-82 20261127e) : sur 12 maquettes confiées à Codex et à Gemini, render_page.py comptait de 11 à
// 911 constats bloquants par page contre 0 à 3 chez Claude, parce que la consigne de concevoir ne transmettait pas les règles
// jugées. Le geste concevoir joint donc l'extrait du fichier de référence, avec les commandes à rejouer ; {FORGE_ROOT} y est
// remplacé par la racine du parc quand FORGE_ROOT la donne. Un fichier de référence absent est un refus, jamais un oubli muet.
let regles = "";
if (geste === "concevoir") {
  if (!existsSync(REGLES_JUGEES)) refus(`fichier de référence absent : ${REGLES_JUGEES} (les règles jugées s'ajoutent à la consigne de concevoir)`);
  const racine = (process.env.FORGE_ROOT || "").replace(/\\/g, "/").replace(/\/+$/, "");
  regles = "\n\n" + readFileSync(REGLES_JUGEES, "utf8").replaceAll("{FORGE_ROOT}", racine || "<racine du parc>").trimEnd();
}
const lecture = geste === "relire" ? "\n\nTu es en LECTURE SEULE : n'écris, ne modifie et ne supprime aucun fichier." : "";
// TF-3047 (RT-124 du lot Produit-82 20261205a, récidive de TF-2915) : une consigne de relecture écrite pour Antigravity interdit les commandes ;
// Codex, lui, lit les fichiers PAR des commandes (Get-Content, Select-String) : sous cette consigne il n'a rien lu et a rendu en 48 s un JSON
// au schéma, notes nulles et preuves vides. Chaque agent reçoit donc sa consigne d'outil APRÈS celle de l'appelant, la dernière prime ; elle
// est posée par le lanceur, jamais laissée à l'appelant. Le bac à sable reste `-s read-only` chez Codex : ses commandes ne peuvent rien écrire.
const rappelOutil = geste !== "relire" ? ""
  : agent === "codex"
  ? "\n\nRappel d'outil (Codex), posé par le lanceur : il prime sur toute consigne qui précède. Tu LIS les fichiers par des commandes de lecture seule (Get-Content, Get-ChildItem, Select-String ; node ou python en lecture) : une consigne ci-dessus qui interdit les commandes vise un autre agent et ne te concerne pas. N'invente aucune citation : un fichier que tu n'as pas lu n'a ni note ni défaut, et un JSON aux champs tous vides est un échec, pas une réponse ; si tu ne peux pas lire un fichier, dis lequel en une phrase."
  : "\n\nRappel d'outil (Antigravity), posé par le lanceur : il prime sur toute consigne qui précède. N'exécute AUCUNE commande, même si la consigne ci-dessus en demande ; lis les fichiers avec ton seul outil de lecture.";
// TF-2856 (RT-50 du lot Produit-82 20261125b) : Antigravity a écrit ses 2 livrables complets, puis sa
// propre vérification (Playwright) a dépassé le délai de 20 minutes. La consigne de `concevoir` borne
// donc ce que l'agent se donne comme vérification, et l'ordre est dit : les livrables d'abord.
const verifMax = Math.max(1, Math.round(delai / 4));
const borne = geste === "concevoir"
  ? `\n\nBorne de vérification (posée par le lanceur) : écris d'abord tes livrables complets dans le dossier courant. Ta propre vérification (rendu, capture, test) vient ensuite, tient en une seule passe et ne dépasse pas ${verifMax} secondes en tout ; une commande de vérification qui dépasse ${Math.min(60, verifMax)} secondes est abandonnée, jamais relancée. Ton délai total est de ${delai} secondes : au-delà, tu es arrêté et seuls tes fichiers écrits comptent.`
  : "";
// TF-3097 (RT-155 du lot Produit-82 20261206f) : le dossier remis à un relecteur tiers est une copie pseudonymisée, dont les chemins changent ;
// Codex a plafonné sa note à 40 sur un « fichier absent » qui n'existait que sous son nom d'emprunt (note sans plafond : 74). Le lanceur le dit
// au relecteur, avant le rappel d'outil, qui reste la dernière consigne ; avec --correspondance il nomme aussi la table posée dans le dossier.
const premisses = geste !== "relire" ? ""
  : `\n\nPrémisses de chemin, posées par le lanceur : le dossier que tu lis est une copie de travail dont les fichiers et les dossiers peuvent porter un nom d'emprunt (pseudonymisation). Un chemin cité par le document et absent de ton dossier ne prouve donc pas que le fichier n'existe pas : un chemin sous nom d'emprunt ne se juge pas par son existence. Un fichier que tu ne retrouves pas ne plafonne jamais ta note et ne devient pas un défaut : tu le ranges parmi les prémisses non vérifiables, en le disant en une phrase. Quand tu cites un extrait, il vient d'un fichier que tu as lu, à sa ligne : n'en recompose aucun.${correspondance ? ` La table des noms d'emprunt vers les chemins lisibles est le fichier ${FICHIER_CORRESPONDANCE} de ton dossier : consulte-la avant de déclarer un fichier absent ; l'absence d'une entrée ne prouve rien non plus.` : ""}`;
const texte = `${prealable}${lecture}\n\n${consigne}${regles}${borne}${premisses}${rappelOutil}`;

// Construction de la commande. Aucun drapeau de levée du bac à sable n'existe dans ce fichier.
const tmp = mkdtempSync(join(tmpdir(), "agent-tiers-"));
let exe, argv, cwd = dossier;
const derniere = join(tmp, "derniere.txt");
if (agent === "codex") {
  const js = cheminCodexJs();
  exe = process.execPath;
  const bac = geste === "relire"
    ? ["-s", "read-only"]
    : ["-s", "workspace-write", "-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true", "-c", "sandbox_workspace_write.exclude_slash_tmp=true"];
  argv = [js, "exec", "-C", dossier, ...bac, "-m", modele, "-c", `model_reasoning_effort=${effort}`, "--ephemeral", "--skip-git-repo-check", "--json", "-o", derniere, texte];
} else {
  const agy = cheminAgy();
  const viaNode = /\.(c|m)?js$/i.test(agy);
  exe = viaNode ? process.execPath : agy;
  const reglages = join(tmp, "reglages.json");
  const allow = [`read_file(${dossier})`];
  if (geste !== "relire") allow.push(`write_file(${dossier})`, "command(*)");
  writeFileSync(reglages, JSON.stringify({ permissions: { allow } }, null, 2) + "\n");
  argv = [...(viaNode ? [agy] : []), "-p", texte, "--model", modele, "--effort", effort, "--mode", geste === "relire" ? "plan" : "accept-edits", "--sandbox", "--settings", reglages, "--output-format", "json", "--print-timeout", `${delai}s`];
}
const interdits = argv.filter((a) => /dangerously|danger-full-access|bypass/i.test(a) && a !== texte);
if (interdits.length) refus(`drapeau interdit construit : ${interdits.join(", ")}`);
if (aBlanc) { rmSync(tmp, { recursive: true, force: true }); fin("A_BLANC", { agent, modele, dossier, exe, argv: argv.map((a) => (a === texte ? "<consigne>" : a)), ...(pseudonymisation ? { pseudonymisation } : {}) }, 0); }

// Lancement.
const avant = new Set(lister(dossier));
const t0 = Date.now();
// La marge laissée à l'agent au-delà de son propre délai : 30 s ; AGENT_TIERS_MARGE_S la ramène dans les recettes.
const marge = Number(process.env.AGENT_TIERS_MARGE_S ?? 30);
const r = spawnSync(exe, argv, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: (delai + marge) * 1000, maxBuffer: 64 * 1024 * 1024 });
const duree_s = Math.round((Date.now() - t0) / 1000);
let reponse = "", statut = r.status === 0 ? "ok" : "echec", arret = "", protocole = "";
if (agent === "codex") reponse = existsSync(derniere) ? readFileSync(derniere, "utf8") : "";
else {
  // T23 : l'enveloppe JSON d'Antigravity se valide avant tout. Une sortie illisible, ou un `response` qui n'est pas un texte, est une erreur
  // de protocole : le geste ne passe plus pour réussi sur une sortie qu'on n'a pas su lire (voir plus bas pour le verdict de chaque geste).
  const e = lireEnveloppeAntigravity(r.stdout);
  reponse = e.reponse;
  if (e.objet) {
    if (e.status !== "SUCCESS") { statut = `echec (${e.status})`; arret = String(e.status); }
    else if (typeof e.response !== "string") protocole = "le champ `response` de l'enveloppe d'Antigravity n'est pas un texte";
  } else protocole = e.motif;
  if (protocole && statut === "ok" && !r.error) statut = "erreur de protocole";
  else if (r.error) protocole = "";   // un délai ou un lancement raté : la sortie est partielle, ce n'est pas un défaut de protocole
}
if (r.error && r.error.code === "ETIMEDOUT") statut = "delai depasse";
// Le délai est atteint quand le lanceur a coupé l'agent, ou quand l'agent l'a dit lui-même
// (Antigravity : `print_timeout`, relevé au lot Produit-82 20261125b ; la forme exacte du JSON qu'il
// rend alors n'est pas mesurée ici, d'où la lecture du statut, de la sortie d'erreur et de la fin de sortie).
const delaiAtteint = statut !== "ok" && (statut === "delai depasse" || /time.?out/i.test(arret) || /print_timeout/i.test(`${(r.stderr || "").slice(-2000)}${(r.stdout || "").slice(-2000)}`));
const fichiers_ecrits = lister(dossier).filter((f) => !avant.has(f));
rmSync(tmp, { recursive: true, force: true });

let json = null;
if (reste.includes("--json")) {
  // T2 : la réponse entière d'abord ; un bloc de code ou les accolades extrêmes seulement en repli (voir analyserJson).
  json = analyserJson(reponse);
  if (json === null) statut = statut === "ok" ? "json illisible" : statut;
}
// TF-2915 (ledger seq 1278 du lot Produit-79) : quand l'agent tente un outil que son mode sans interaction refuse, il l'écrit
// (`a tool required the "command" permission that headless mode cannot prompt for`), sur la sortie d'erreur ou dans sa réponse.
// Le lanceur le lit et le dit : un geste qui échoue pour cette cause ne se rend plus en « json illisible » ni en « echec » nu.
// Un refus tenté puis repris, qui laisse un geste réussi, ne change pas le verdict : il est noté (`refus_permission_tente`).
// Aucun contournement n'est offert : le remède est la consigne (relire interdit les commandes), jamais un drapeau de permissions.
const vuRefus = `${reponse}\n${r.stdout || ""}\n${r.stderr || ""}`.match(/required the "([^"]+)" permission that headless mode cannot prompt for|headless mode cannot prompt/i);
const outilRefuse = vuRefus ? (vuRefus[1] || "inconnu") : null;
if (outilRefuse && statut !== "ok" && statut !== "delai depasse") statut = `permission refusée (${outilRefuse})`;
const corps = { agent, modele, effort, dossier, duree_s, code: r.status, statut, reponse, json, fichiers_ecrits, erreur: (r.stderr || "").slice(-1500) };
if (correspondance) corps.correspondance = { entrees: correspondance.entrees, alias_absents: correspondance.alias_absents };
if (pseudonymisation) corps.pseudonymisation = pseudonymisation;
if (outilRefuse && statut.startsWith("permission refusée")) {
  corps.outil_refuse = outilRefuse;
  corps.motif = `l'agent a tenté l'outil « ${outilRefuse} », que son mode sans interaction refuse sans pouvoir le demander : ce n'est pas un JSON illisible mais une permission non accordée au geste ${geste}. ${geste === "relire" ? "Le geste relire n'accorde aucune commande ; la consigne les interdit en tête, relance-le tel quel ou, si l'échec revient, fais la relecture par Claude. " : ""}Aucun contournement de permissions n'est employé.`;
} else if (outilRefuse && statut === "ok") corps.refus_permission_tente = outilRefuse;
// T23 : une erreur de protocole d'Antigravity (sortie illisible, `response` non textuel) se dit à part de tout autre échec.
const erreurProtocole = statut === "erreur de protocole" ? protocole : "";
if (protocole) corps.erreur_protocole = protocole;
if (erreurProtocole) corps.motif = `${erreurProtocole} : l'enveloppe est la seule preuve que le geste s'est terminé, rien de ce qu'elle porte ne se tient pour acquis.${geste === "relire" ? " Une relecture sans enveloppe valide n'est jamais un PASS : refais-la une fois, ou fais-la par Claude." : " Les fichiers écrits, s'il y en a, se jugent un par un avant tout usage."}`;
// RP-232 : le geste transcrire juge le fichier rendu avant tout verdict. Un agent qui dit ne pas entendre l'audio rend FAIL avec son motif ;
// un fichier lisible mais imparfait (horodatages en désordre, couverture trop courte de --duree) ou un délai atteint avec un fichier lisible
// rendent PARTIEL : Claude juge le transcript avant usage, il ne refait pas un geste de 15 minutes.
if (geste === "transcrire") {
  const t = controlerTranscript(join(dossier, nomTranscript), opt("--duree") !== null ? Number(opt("--duree")) : null);
  corps.controle = t.resume;
  if (t.refus) fin("FAIL", { ...corps, motif: t.refus }, 1);
  if (statut === "ok" || ((delaiAtteint || erreurProtocole) && t.tours > 0)) {
    const cause = erreurProtocole ? `enveloppe d'Antigravity illisible (${erreurProtocole}) avec un transcript lisible : le geste ne s'est pas terminé proprement, la fin de l'audio peut manquer`
      : `délai atteint (${statut}) avec un transcript lisible : l'agent n'a pas rendu sa réponse finale, la fin de l'audio peut manquer`;
    const defauts = [...t.defauts, ...(statut === "ok" ? [] : [cause])];
    if (defauts.length) fin("PARTIEL", { ...corps, motif: `${defauts.join(" ; ")}. Claude juge le transcript avant usage.` }, 4);
    fin("PASS", corps, 0);
  }
  fin("FAIL", corps, 1);
}
// T3 : le geste image juge le fichier demandé. Il doit exister, avoir été écrit pendant le geste, porter la signature PNG et un en-tête IHDR lisible ;
// les dimensions lues dans l'en-tête sont rendues dans `controle`. Un agent qui sort en 0 sans l'avoir écrit rend FAIL, plus jamais PASS.
if (geste === "image") {
  const debutGeste = typeof t0 === "number" ? t0 : Date.now() - (duree_s + 1) * 1000;
  const img = controlerImage(join(dossier, opt("--nom")), opt("--nom"), debutGeste);
  corps.controle = img.resume;
  if (statut === "ok") {
    if (img.defauts.length) fin("FAIL", { ...corps, motif: `image non livrée : ${img.defauts.join(" ; ")}. Le geste n'a pas produit le fichier demandé : ne le compte pas comme livré.` }, 1);
    fin("PASS", corps, 0);
  }
  if ((delaiAtteint || erreurProtocole) && !img.defauts.length) {
    fin("PARTIEL", { ...corps, motif: `${erreurProtocole ? `enveloppe d'Antigravity illisible (${erreurProtocole})` : `délai atteint (${statut})`} mais l'image ${opt("--nom")} est écrite et valide (${img.resume.largeur}x${img.resume.hauteur}) : Claude la juge avant usage.` }, 4);
  }
  if (img.defauts.length && !corps.motif) corps.motif = `image non livrée : ${img.defauts.join(" ; ")}`;
  fin("FAIL", corps, 1);
}
// T4 et T1 : les extraits d'une relecture se comparent d'abord (l'aveu d'erreur et la preuve de lecture s'y adossent).
let extraits = null, preuveLecture = null;
if (statut === "ok" && json !== null && geste === "relire") {
  const table = correspondance ? correspondance.table : [];
  extraits = verifierExtraits(json, dossier, table);
  preuveLecture = preuveDeLecture(json, extraits, dossier, table);
}
// L'aveu d'erreur ne se juge que sur une relecture ; pour concevoir, l'ancienne règle (toutes les autres valeurs vides) reste seule.
const aveuErreur = statut === "ok" && json !== null ? erreurDeLAgent(json, extraits ? extraits.verifies > 0 || constatSubstantiel(json) : undefined) : "";
if (aveuErreur) {
  // TF-3053 (RP-229, récidive de TF-3047) : un agent qui n'a pas pu lire le dit parfois dans le JSON même, par une clé `erreur`, les autres
  // valeurs nulles ou vides (`{defauts: [], verdict: null, erreur: "sans exécuter de commande"}`). Ce JSON n'est pas vide au sens de TF-3047
  // (la phrase d'erreur est une valeur) et a été classé PASS en 32 s ; la relance avec les commandes de lecture permises a rendu 3 défauts
  // graves et 18 majeurs. L'aveu de l'agent est un échec du geste, dit avec ses mots, et non une relecture sans défaut.
  // T1 : des métadonnées (`relecteur`, `agent`, `modele`, `date`, `version`, `statut`, `avis_global`) ne sont pas un constat : l'erreur reste
  // un aveu tant que la relecture ne porte ni défaut, ni proposition, ni note supérieure à 0, ni extrait vérifié.
  fin("FAIL", { ...corps, motif: `${NOMS[agent]} déclare une erreur dans son JSON, sans aucun constat substantiel à côté (ni défaut, ni proposition, ni note supérieure à 0, ni extrait vérifié) : « ${aveuErreur} ». Ce n'est pas une relecture sans défaut : rien n'a été lu. Relance le geste une fois après avoir vérifié la consigne d'outil et que le dossier contient le fichier à relire, ou fais la relecture par Claude.` }, 1);
}
if (statut === "ok" && json !== null && jsonSansValeur(json)) {
  // TF-3047 : un JSON au schéma dont aucune valeur n'est renseignée est la trace d'une relecture qui n'a rien lu, pas une relecture sans défaut :
  // une relecture à charge sans défaut porte au moins une note ou une preuve de ce qu'elle a lu. Il n'est ni PASS ni FAIL : PARTIEL, le JSON reste
  // dans la sortie, Claude décide de relancer une fois ou de faire la relecture seul.
  fin("PARTIEL", { ...corps, motif: `le JSON rendu est vide : aucune note, aucune citation, aucune preuve (valeurs nulles, à zéro ou vides). ${NOMS[agent]} n'a probablement lu aucun fichier. Ce n'est pas une relecture sans défaut : Claude ne compte pas ce JSON, refait la relecture seul, ou relance le geste une fois après avoir vérifié que le dossier contient le fichier à relire.` }, 4);
}
if (preuveLecture && !preuveLecture.ok) {
  // T1 (troisième variante de TF-3047 et TF-3053) : un champ de forme renseigné (`relecteur`, une note à 0, une liste vide) suffisait à passer. Une relecture
  // ne rend PASS que si elle prouve avoir lu : au moins un extrait retrouvé dans le dossier, ou une liste `fichiers_lus` dont un fichier existe dans le dossier.
  fin("PARTIEL", { ...corps, controle_extraits: extraits, preuve_lecture: preuveLecture, motif: `le JSON rendu ne prouve aucune lecture : aucun extrait vérifié dans le dossier, et aucune liste \`fichiers_lus\` dont un fichier existe dans le dossier${preuveLecture.fichiers_lus_declares ? ` (${preuveLecture.fichiers_lus_declares} fichier(s) déclaré(s), aucun trouvé)` : ""}. ${NOMS[agent]} n'a peut-être rien lu : Claude ne compte pas ce JSON comme une note, refait la relecture seul, ou relance le geste une fois en exigeant \`fichiers_lus\` et des extraits avec fichier et ligne.` }, 4);
}
if (statut === "ok") {
  // TF-2916 (ledger seq 438 du lot Produit-82) : 3 maquettes dont les emplacements `/*__CHARTE_CSS__*/`, `/*__MOTEUR_JS__*/` et
  // `/*__THEME_JS__*/` étaient restés vides ont rendu PASS, parce que leurs fichiers existaient et n'étaient pas vides ; la page
  // plantait au chargement. Avant PASS, le geste concevoir cherche les emplacements de gabarit non remplis et, si un navigateur
  // de banc existe, charge chaque page HTML et relève ses erreurs JavaScript. Un défaut rend PARTIEL (code 4) avec son motif ;
  // sans navigateur de banc, le chargement est dit « non vérifié », jamais déclaré sans erreur.
  // T3 : un livrable déclaré qui manque ou qui est vide n'est plus retiré de la liste pour laisser passer le reste, même quand l'agent sort en 0 :
  // FAIL quand aucun livrable n'est exploitable, PARTIEL quand d'autres le sont. Sans --livrables, aucun fichier écrit pendant le geste rend FAIL.
  if (geste === "concevoir") {
    const declaresOk = (opt("--livrables") || "").split(",").map((f) => f.trim()).filter(Boolean);
    const existe = (f) => { const p = join(dossier, f); return existsSync(p) && statSync(p).isFile() && statSync(p).size > 0; };
    const aControler = declaresOk.length ? declaresOk.filter(existe) : fichiers_ecrits;
    const manquants = declaresOk.filter((f) => !existe(f));
    if (!aControler.length) {
      fin("FAIL", { ...corps, ...(declaresOk.length ? { livrables_manquants: manquants } : {}),
        motif: declaresOk.length ? `aucun livrable déclaré n'est exploitable : ${manquants.join(", ")} absent(s) ou vide(s), alors que l'agent est sorti en 0. Ce n'est pas un geste réussi : relance-le une fois, ou fais la conception par Claude.`
          : `aucun fichier n'a été écrit dans le dossier pendant le geste, alors que l'agent est sorti en 0. Ce n'est pas un geste réussi : relance-le une fois, ou fais la conception par Claude.` }, 1);
    }
    const controle = controlerLivrables(dossier, aControler);
    corps.controle = controle.resume;
    const defauts = [...(manquants.length ? [`livrable(s) déclaré(s) absent(s) ou vide(s) : ${manquants.join(", ")}`] : []), ...controle.defauts];
    if (defauts.length) {
      fin("PARTIEL", { ...corps, livrables: aControler, ...(manquants.length ? { livrables_manquants: manquants } : {}), livrables_suspects: controle.suspects, emplacements_non_remplis: controle.emplacements, erreurs_chargement: controle.erreurs,
        motif: `${defauts.join(" ; ")}. Les livrables sont écrits mais pas rendus comme complets : Claude les juge un par un avant tout usage, il ne les livre pas tels quels.` }, 4);
    }
    // T18 (côté lanceur) : les oracles de design se jouent côté pilote sur chaque page HTML livrée ; un verdict FAIL rend PARTIEL, un oracle non joué
    // laisse PASS et le dit dans `controle`. AGENT_TIERS_ORACLES_DESIGN=0 coupe l'appel. La fonction vient du lot v2 : absente, rien n'est appelé.
    if (process.env.AGENT_TIERS_ORACLES_DESIGN !== "0" && typeof jouerOraclesDesign === "function") {
      const pages = aControler.filter((x) => /\.html?$/i.test(x));
      if (pages.length) {
        let o;
        try { o = jouerOraclesDesign(dossier, pages); } catch (e) { o = { joue: false, motif: `les oracles de design ont planté (${String(e && e.message || e).slice(0, 160)})`, resultats: [] }; }
        const resultats = Array.isArray(o && o.resultats) ? o.resultats : [];
        const refus = resultats.filter((x) => x && x.verdict === "FAIL");
        corps.controle = { ...corps.controle, oracles_design: o && o.joue ? `joués sur ${resultats.length} page(s) : ${refus.length ? `${refus.length} en FAIL` : "aucun FAIL"}` : `non joués : ${(o && o.motif) || "motif non dit"}` };
        if (refus.length) {
          fin("PARTIEL", { ...corps, livrables: aControler, oracles_design: o,
            motif: `les oracles de design rendent FAIL sur ${refus.map((x) => x.page).join(", ")}${refus.some((x) => x.bloquants !== undefined) ? ` (bloquants : ${refus.map((x) => `${x.page} ${Array.isArray(x.bloquants) ? x.bloquants.length : x.bloquants}`).join(", ")})` : ""}. Les livrables sont écrits mais refusés par les oracles du socle : Claude les juge un par un avant tout usage, il ne les livre pas tels quels.` }, 4);
        }
        if (o && o.joue) corps.oracles_design = o;
      }
    }
  }
  // TF-3098 (RT-156 du lot Produit-82 20261206g) : `relire --json` a rendu PASS alors que Gemini citait, pour vues.py:3902, un extrait absent du
  // fichier, recomposé. Le recompte de Claude ne porte que sur les graves et les constats d'un seul modèle : un extrait recomposé sur un défaut vu
  // par deux modèles passerait. Chaque champ extrait est donc comparé au fichier du dossier jetable, à la ligne citée à 2 lignes près ; les
  // introuvables se listent. T4 : au-delà de 20 % d'extraits introuvables ou non vérifiables, ou à 3 introuvables ou plus, le verdict est PARTIEL.
  if (geste === "relire" && json !== null) {
    const v = extraits;
    corps.controle_extraits = v;
    if (preuveLecture) corps.preuve_lecture = preuveLecture;
    if (v.introuvables.length) corps.avertissement = `${v.introuvables.length} extrait(s) cité(s) par ${NOMS[agent]} ne se retrouve(nt) pas dans le fichier, à la ligne citée (à ${TOLERANCE_LIGNES} lignes près) : ${v.introuvables.map((x) => x.chemin).join(", ")}. Claude ne retient aucun constat sur une citation fausse, même vu par deux modèles : il recompte chacun à la source, ou l'écarte.`;
    const raisons = jugerSeuilsExtraits(v);
    if (raisons.length) fin("PARTIEL", { ...corps, motif: `contrôle des extraits : ${raisons.join(" ; ")}. Claude ne retient aucun constat sur un extrait introuvable ou non vérifiable, et recompte chacun des autres à la source avant de compter cette relecture.` }, 4);
  }
  fin("PASS", corps, 0);
}
// TF-2856 : un verdict de lanceur juge les livrables écrits avant l'état du processus. Délai atteint et
// livrables présents (non vides) : PARTIEL, code 4, fichiers nommés ; un plantage sans délai reste FAIL,
// car un fichier écrit avant un plantage peut être à moitié écrit.
if (geste === "concevoir") {
  const declares = (opt("--livrables") || "").split(",").map((f) => f.trim()).filter(Boolean);
  const present = (f) => { const p = join(dossier, f); return existsSync(p) && statSync(p).isFile() && statSync(p).size > 0; };
  if (declares.length) corps.livrables_manquants = declares.filter((f) => !present(f));
  const livrables = declares.length ? declares.filter(present) : fichiers_ecrits;
  const complets = declares.length ? !corps.livrables_manquants.length : fichiers_ecrits.length > 0;
  // T23 : une enveloppe d'Antigravity illisible garde PARTIEL les livrables qui survivent à leur contrôle (présents, non vides, sans emplacement
  // de gabarit), et rend FAIL quand aucun ne survit : le geste n'a pas prouvé qu'il s'était terminé, mais ses fichiers peuvent servir.
  if (erreurProtocole && livrables.length) {
    const vides = controlerLivrables(dossier, livrables, false);
    fin("PARTIEL", { ...corps, livrables, livrables_declares: declares.length > 0, ...(vides.suspects.length ? { livrables_suspects: vides.suspects, emplacements_non_remplis: vides.emplacements } : {}),
      motif: `${erreurProtocole} : l'enveloppe d'Antigravity est illisible, mais ${livrables.length} livrable(s) écrit(s) survivent (${livrables.join(", ")}${corps.livrables_manquants && corps.livrables_manquants.length ? `, manquant(s) : ${corps.livrables_manquants.join(", ")}` : ""}). Claude les juge un par un avant tout usage, il ne refait pas le geste.${vides.defauts.length ? ` ${vides.defauts.join(" ; ")}.` : ""}` }, 4);
  }
  if (delaiAtteint && complets) {
    delete corps.livrables_manquants;
    // TF-2916 : les emplacements de gabarit non remplis se disent aussi ici (le chargement n'est pas joué : l'agent n'a pas fini).
    const vides = controlerLivrables(dossier, livrables, false);
    fin("PARTIEL", { ...corps, livrables, livrables_declares: declares.length > 0, ...(vides.suspects.length ? { livrables_suspects: vides.suspects, emplacements_non_remplis: vides.emplacements } : {}),
      motif: `délai atteint (${statut}) avec ${declares.length ? "les livrables déclarés" : "des fichiers"} écrits : l'agent n'a pas rendu sa réponse finale, souvent parce que sa vérification a dépassé le délai. Claude juge les fichiers nommés dans livrables, il ne refait pas le geste.${vides.defauts.length ? ` ${vides.defauts.join(" ; ")}.` : ""}` }, 4);
  }
}
fin("FAIL", corps, 1);

/**
 * RP-232 : juge le transcript écrit par le geste transcrire. Rend { refus, defauts, tours, resume } : `refus` (FAIL) quand le fichier
 * manque, est illisible, ne porte aucun tour ou que l'agent dit ne pas entendre l'audio ; `defauts` (PARTIEL) pour un horodatage
 * illisible ou en recul de plus de 5 s, ou un dernier horodatage sous 85 % ou au-delà de 105 % de la durée annoncée. Non jugé : la
 * fidélité au son, et la justesse de chaque horodatage pris un à un.
 * T11 (interface 8 de la campagne trio-1.13) : un horodatage s'écrit `M:SS`, `MM:SS` ou `H:MM:SS`, avec une fraction `.mmm` ou `,mmm` ignorée,
 * ou une plage `a-b` / `a–b` dont seul le début compte ; toute autre forme est illisible (« 05:10.500 » n'est plus lu 5 h 18). Un tour est valide
 * quand `texte` et `locuteur` sont des chaînes non vides après rognage : les tours invalides sont comptés (PARTIEL), et aucun tour valide rend FAIL.
 */
function controlerTranscript(fichier, duree) {
  const vide = { defauts: [], tours: 0, resume: { tours: 0 } };
  if (!existsSync(fichier)) return { ...vide, refus: `aucun transcript écrit (${fichier})` };
  let j;
  try { j = JSON.parse(sansBom(readFileSync(fichier, "utf8"))); } catch { return { ...vide, refus: "transcript illisible : le fichier n'est pas un JSON" }; }
  const tours = Array.isArray(j && j.tours) ? j.tours : [];
  if (!tours.length) return { ...vide, refus: j && j.erreur ? `l'agent dit ne pas entendre l'audio : ${String(j.erreur).slice(0, 300)}` : "transcript sans aucun tour de parole" };
  const un = (p) => {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?$/.exec(p.trim());
    if (!m) return null;
    if (m[3] !== undefined) return +m[2] > 59 || +m[3] > 59 ? null : (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
    return +m[2] > 59 ? null : (+m[1]) * 60 + (+m[2]);
  };
  const sec = (t) => {
    if (typeof t !== "string") return null;
    const parties = t.trim().split(/\s*[-–]\s*/);
    if (parties.length > 2 || parties.some((p) => p === "")) return null;
    const debut = un(parties[0]);
    return debut !== null && parties.length === 2 && un(parties[1]) === null ? null : debut;
  };
  const plein = (x) => typeof x === "string" && x.trim() !== "";
  const valide = (x) => x !== null && typeof x === "object" && plein(x.texte) && plein(x.locuteur);
  const valides = tours.filter(valide);
  const invalides = tours.length - valides.length;
  if (!valides.length) return { ...vide, refus: `transcript sans aucun tour valide : ${invalides} tour(s) sans texte ou sans locuteur` };
  const defauts = [];
  let precedent = 0, dernier = 0, illisibles = 0, reculs = 0, mots = 0;
  for (const x of valides) {
    mots += x.texte.split(/\s+/).filter(Boolean).length;
    const s = sec(x.t);
    if (s === null) { illisibles++; continue; }
    if (s < precedent - 5) reculs++;
    precedent = s; dernier = Math.max(dernier, s);
  }
  if (invalides) defauts.push(`${invalides} tour(s) invalide(s) écarté(s) (texte ou locuteur vide) sur ${tours.length}`);
  if (illisibles) defauts.push(`${illisibles} horodatage(s) illisible(s) (formes admises : M:SS, MM:SS, H:MM:SS, fraction facultative, plage a-b)`);
  if (reculs) defauts.push(`${reculs} horodatage(s) en recul de plus de 5 s`);
  // Recette réelle du 05/12/2026 : 18 min 45 s d'audio, texte fidèle (88,1 % des mots de l'API) mais dernier horodatage à 21:57 ; des
  // horodatages au-delà de la durée sont faux, et un compte rendu qui renvoie à un repère audio s'y tromperait.
  if (duree && dernier > 1.05 * duree) defauts.push(`horodatages au-delà de l'audio : dernier à ${Math.floor(dernier / 60)}:${String(dernier % 60).padStart(2, "0")} pour ${Math.round(duree)} s d'audio (plus de 105 %), repères temporels à recaler`);
  if (duree && dernier < 0.85 * duree) defauts.push(`transcript tronqué : dernier horodatage à ${Math.floor(dernier / 60)}:${String(dernier % 60).padStart(2, "0")} pour ${Math.round(duree)} s d'audio (moins de 85 %)`);
  const locuteurs = [...new Set(valides.map((x) => x.locuteur.trim()))];
  return { defauts, tours: valides.length, resume: { tours: valides.length, ...(invalides ? { tours_invalides: invalides } : {}), mots, dernier: `${Math.floor(dernier / 60)}:${String(dernier % 60).padStart(2, "0")}`, locuteurs, ...(duree ? { couverture: `${Math.round((100 * dernier) / duree)} %` } : {}) } };
}

/** TF-3047 : vrai quand aucune valeur du JSON n'est renseignée (null, 0, false, chaîne ou liste vides, à toute profondeur). */
function jsonSansValeur(v) {
  if (v === null || v === undefined || v === false || v === 0) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.every(jsonSansValeur);
  if (typeof v === "object") return Object.values(v).every(jsonSansValeur);
  return false;
}

/**
 * TF-3053 : la phrase d'erreur d'un JSON dont la clé `erreur` (ou `error`) est renseignée et dont toutes les autres valeurs sont vides ; '' sinon.
 * T1 : `substantiel` (booléen), donné pour une relecture, remplace « toutes les autres valeurs sont vides » par « aucun constat substantiel » :
 * des métadonnées (relecteur, modèle, date…) ne sauvent plus un JSON qui avoue une erreur.
 */
function erreurDeLAgent(v, substantiel) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return "";
  const cle = ["erreur", "error"].find((k) => typeof v[k] === "string" && v[k].trim() !== "");
  if (!cle) return "";
  const { [cle]: phrase, ...reste } = v;
  const sansConstat = typeof substantiel === "boolean" ? !substantiel : jsonSansValeur(reste);
  return sansConstat ? phrase.trim().slice(0, 300) : "";
}

/**
 * T1 : vrai quand le JSON d'une relecture porte un constat : une liste ou un champ de défauts, propositions, constats, problèmes… non vide, ou une
 * note (clé ou parent « note », « score ») supérieure à 0. Les métadonnées (`relecteur`, `agent`, `modele`, `date`, `version`, `statut`, `avis_global`,
 * `erreur`) ne comptent jamais, et `fichiers_lus` non plus : c'est la preuve de lecture, pas un constat. L'extrait vérifié se compte à part (le
 * caller l'ajoute). Aucune constante de module : le geste `verifier-extraits` appelle ces fonctions avant que le reste du fichier soit évalué.
 */
function constatSubstantiel(v, cle = "", noteParent = false) {
  const meta = /^(relecteur|agent|modele|modèle|date|version|statut|status|avis_global|schema|schéma|titre|auteur|erreur|error|fichiers_lus)$/i;
  const constat = /(d[eé]faut|propos|constat|finding|probl[eè]m|issue|anomalie|remarque|risque)/i;
  const note = noteParent || /note|score/i.test(cle);
  if (v === null || v === undefined || typeof v === "boolean") return false;
  if (typeof v === "number") return v > 0 && note;
  if (typeof v === "string") return constat.test(cle) && v.trim() !== "";
  if (Array.isArray(v)) return constat.test(cle) ? v.some((x) => !jsonSansValeur(x)) : v.some((x) => constatSubstantiel(x, cle, note));
  return Object.entries(v).some(([k, x]) => !meta.test(k) && (constat.test(k) ? !jsonSansValeur(x) : constatSubstantiel(x, k, note)));
}

/** T2 : lit le JSON d'une réponse. Essais dans l'ordre : la réponse entière ; un bloc de code dont la clôture est seule sur sa ligne (un « ``` » dans une
 *  chaîne JSON ne coupe plus rien) ; les accolades extrêmes de la réponse ; puis l'ancienne extraction d'un bloc, accolades extrêmes de ce bloc. Rend un
 *  objet ou une liste, ou null. */
function analyserJson(texte) {
  const lire = (s) => { try { const j = JSON.parse(s); return j !== null && typeof j === "object" ? j : null; } catch { return null; } };
  const brut = sansBom(String(texte || "")).trim();
  const entre = (s) => { const a = s.indexOf("{"), b = s.lastIndexOf("}"); return a >= 0 && b > a ? s.slice(a, b + 1) : null; };
  let j = lire(brut);
  if (j) return j;
  for (const m of brut.matchAll(/(?:^|\n)```[A-Za-z]*[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*(?=\r?\n|$)/g)) { j = lire(m[1].trim()) || (entre(m[1]) && lire(entre(m[1]))); if (j) return j; }
  const e = entre(brut);
  if (e && (j = lire(e))) return j;
  const m = brut.match(/```(?:json)?\s*([\s\S]*?)```/);
  const e2 = m ? entre(m[1]) : null;
  return e2 ? lire(e2) : null;
}

/** T23 : l'enveloppe JSON qu'Antigravity écrit sur sa sortie standard. Rend { objet, status, response, reponse, motif } ; `objet` faux quand la sortie n'est pas un objet JSON. */
function lireEnveloppeAntigravity(stdout) {
  const brut = String(stdout || "");
  let j;
  try { j = JSON.parse(brut); } catch { return { objet: false, reponse: brut, motif: brut.trim() ? "la sortie d'Antigravity n'est pas un JSON lisible" : "la sortie d'Antigravity est vide" }; }
  if (j === null || typeof j !== "object" || Array.isArray(j)) return { objet: false, reponse: brut, motif: "la sortie d'Antigravity n'est pas un objet JSON" };
  return { objet: true, status: j.status, response: j.response, reponse: typeof j.response === "string" ? j.response : "" };
}

/**
 * T1 : la preuve qu'une relecture a lu : au moins un extrait vérifié dans le dossier, ou une liste `fichiers_lus` (à toute profondeur) dont un fichier au
 * moins existe dans le dossier (même résolution que les extraits : chemin exact, nom d'emprunt de --correspondance, nom de base unique).
 * Rend { ok, extraits_verifies, fichiers_lus_declares, fichiers_lus_retrouves }.
 */
function preuveDeLecture(json, extraits, dossier, correspondance) {
  const resoudre = creerResolveurChemins(dossier, correspondance);
  const noms = [];
  const marche = (v) => {
    if (Array.isArray(v)) return v.forEach(marche);
    if (v === null || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v)) {
      if (k === "fichiers_lus" && Array.isArray(x)) {
        for (const e of x) { const n = typeof e === "string" ? e : e && typeof e === "object" ? CLES_FICHIER.map((c) => e[c]).find((y) => typeof y === "string") : null; if (typeof n === "string" && n.trim()) noms.push(n.trim()); }
      } else marche(x);
    }
  };
  marche(json);
  const retrouves = noms.filter((n) => resoudre(n)).length;
  return { ok: extraits.verifies > 0 || retrouves > 0, extraits_verifies: extraits.verifies, fichiers_lus_declares: noms.length, fichiers_lus_retrouves: retrouves };
}

/**
 * T4 (interface 6) : les raisons de rendre PARTIEL un contrôle d'extraits : plus de 20 % des extraits contrôlés introuvables ou non vérifiables, ou 3
 * introuvables ou plus. Rend la liste des raisons (vide : aucun seuil franchi). Les seuils sont des littéraux de la fonction, jamais des constantes de module.
 */
function jugerSeuilsExtraits(v) {
  const raisons = [];
  const mauvais = v.introuvables.length + v.non_verifiables.length;
  if (v.total && mauvais / v.total > 0.2) raisons.push(`${mauvais} extrait(s) sur ${v.total} (${Math.round((100 * mauvais) / v.total)} %) introuvable(s) ou non vérifiable(s), au-delà de 20 %`);
  if (v.introuvables.length >= 3) raisons.push(`${v.introuvables.length} extraits introuvables dans le fichier à la ligne citée (3 ou plus)`);
  return raisons;
}

/**
 * T3 : juge le fichier d'un geste image. Présent, non vide, écrit pendant le geste (nom absent du dossier avant, ou modifié depuis `debut`), signature
 * PNG, en-tête IHDR lisible. Rend { defauts, resume } ; `resume` porte la taille et, quand l'en-tête est lisible, `largeur` et `hauteur`.
 */
function controlerImage(chemin, nom, debut) {
  const resume = { fichier: nom };
  if (!existsSync(chemin) || !statSync(chemin).isFile()) return { defauts: [`le fichier ${nom} n'existe pas dans le dossier`], resume: { ...resume, present: false } };
  const st = statSync(chemin);
  Object.assign(resume, { present: true, taille_octets: st.size });
  const defauts = [];
  if (st.size === 0) defauts.push(`${nom} est vide`);
  if (st.mtimeMs < debut) defauts.push(`${nom} existait déjà et n'a pas été écrit pendant le geste`);
  const tete = readFileSync(chemin).subarray(0, 24);
  const signature = tete.length >= 8 && tete.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (st.size > 0 && !signature) defauts.push(`${nom} ne porte pas la signature PNG (ce n'est pas une image PNG)`);
  else if (signature) {
    if (tete.length < 24 || tete.readUInt32BE(8) !== 13 || tete.subarray(12, 16).toString("latin1") !== "IHDR") defauts.push(`${nom} : en-tête IHDR absent ou illisible`);
    else {
      const largeur = tete.readUInt32BE(16), hauteur = tete.readUInt32BE(20);
      Object.assign(resume, { largeur, hauteur });
      if (!largeur || !hauteur) defauts.push(`${nom} : dimensions nulles dans l'en-tête (${largeur}x${hauteur})`);
    }
  }
  return { defauts, resume: { ...resume, ...(defauts.length ? { defauts } : {}) } };
}

/**
 * TF-2989 : la porte des noms (oracle-nom-client-publie, skill quality-oracles) juge le dossier jetable et la consigne avant tout envoi.
 * La porte juge un dépôt git : les fichiers du dossier sont copiés sous des noms NEUTRES (f0001.ext) dans un dépôt jetable hors du dossier,
 * avec un fichier `chemins.txt` (les chemins relatifs, un par ligne) et un `consigne.txt`, pour que le nom d'un fichier se juge comme un contenu
 * sans que la sortie le répète. Les tables viennent de FORGE_NOMS_INTERDITS, FORGE_PRODUITS_PSEUDO ou du canal confidentiel du parc, comme
 * partout. Rien de ce que la porte écrit n'est relayé : son message porte le nom, le lanceur ne rend que des comptes et des emplacements.
 * Rend { controle, message } ; `message` n'existe que pour un refus. Table absente : NON_VERIFIE, l'envoi part et le dit (non jugé : binaires,
 * fichiers de plus de 5 Mo, et tout nom que la table ne connaît pas).
 */
function controlerNoms(dossier, consigneTexte) {
  const fichiers = lister(dossier);
  const retenus = [], tropGros = [];
  for (const f of fichiers) (statSync(join(dossier, f)).size > TAILLE_MAX_NOMS ? tropGros : retenus).push(f);
  const base = { fichiers: retenus.length, ...(tropGros.length ? { non_copies_taille: tropGros.length } : {}) };
  if (!existsSync(PORTE_NOMS)) return { controle: { verdict: "NON_VERIFIE", ...base, motif: "la porte des noms (skill quality-oracles) est absente de ce poste : le dossier n'a pas été contrôlé" } };
  const repo = mkdtempSync(join(tmpdir(), "agent-tiers-noms-"));
  try {
    const env = { ...process.env };
    for (const k of ["GIT_INDEX_FILE", "GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"]) delete env[k];
    const git = (...a) => spawnSync("git", ["-C", repo, ...a], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
    if (spawnSync("git", ["init", "-q", repo], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).status !== 0) return { controle: { verdict: "NON_VERIFIE", ...base, motif: "git absent : le dossier n'a pas été contrôlé" } };
    const neutre = new Map();
    retenus.forEach((f, i) => {
      const ext = (/\.[A-Za-z0-9]{1,8}$/.exec(f) || [""])[0];
      const n = `f${String(i + 1).padStart(4, "0")}${ext}`;
      writeFileSync(join(repo, n), readFileSync(join(dossier, f)));
      neutre.set(n, f);
    });
    writeFileSync(join(repo, "chemins.txt"), fichiers.join("\n") + "\n");
    writeFileSync(join(repo, "consigne.txt"), consigneTexte);
    git("add", "-A");
    const r = spawnSync(process.execPath, [PORTE_NOMS, repo], { encoding: "utf8", timeout: 180000, env, maxBuffer: 64 * 1024 * 1024 });
    let j = null; try { j = JSON.parse(String(r.stdout || "").trim()); } catch { /* sortie illisible : dite ci-dessous */ }
    if (!j || j.verdict === "SKIP") {
      return { controle: { verdict: "NON_VERIFIE", ...base, motif: j ? "table des noms interdits absente ou illisible sur ce poste : le dossier n'a pas été contrôlé" : "la porte des noms n'a pas rendu de verdict lisible : le dossier n'a pas été contrôlé" } };
    }
    const produits = (j.non_juge || []).some((s) => /C5 NON JOUÉE/.test(s)) ? "non jouée" : "jouée";
    if (j.verdict !== "FAIL") return { controle: { verdict: "PASS", ...base, produits } };
    const bloquants = (j.findings || []).filter((x) => x.sev === "bloquant");
    const ou = bloquants.map((x) => { const m = /^(.*):(\d+)$/.exec(String(x.where || "")); return m ? { f: m[1], l: Number(m[2]) } : { f: String(x.where || ""), l: 0 }; });
    const dansChemins = ou.filter((o) => o.f === "chemins.txt").length;
    const dansConsigne = ou.filter((o) => o.f === "consigne.txt");
    const dansFichiers = ou.filter((o) => neutre.has(o.f));
    // Un chemin qui porte un nom n'est jamais affiché ; les autres le sont (fichier:ligne), un nom de fichier propre ne risque rien.
    const emplacements = dansFichiers.map((o) => (dansChemins ? `fichier n°${[...neutre.keys()].indexOf(o.f) + 1}` : neutre.get(o.f)) + (o.l ? `:${o.l}` : ""));
    const dit = [];
    if (emplacements.length) dit.push(`dans le contenu de ${[...new Set(emplacements)].join(", ")}`);
    if (dansChemins) dit.push(`dans ${dansChemins} chemin(s) de fichier du dossier (renommer le fichier ; les chemins ne sont pas affichés)`);
    if (dansConsigne.length) dit.push(`dans la consigne (ligne ${[...new Set(dansConsigne.map((o) => o.l))].join(", ")})`);
    const message = `nom interdit trouvé (${bloquants.length} occurrence(s)) ${dit.join(" ; ") || "à un emplacement que le lanceur ne sait pas situer"} : l'envoi à ${NOMS[agent]} est refusé. Remplacer le nom par son pseudonyme de rôle (Client-X, Produit-NN) dans le dossier jetable et la consigne, puis relancer. Le nom n'est pas répété ici.`;
    return { controle: { verdict: "REFUS", ...base, produits, occurrences: bloquants.length }, message };
  } finally { try { rmSync(repo, { recursive: true, force: true }); } catch { /* zone temporaire */ } }
}

/**
 * Charge une page par le banc. T5 : seul un prérequis absent (code 3, `disponible: false`, interpréteur introuvable) rend `verifie: false` et arrête le
 * contrôle des pages ; un plantage du banc sans JSON, ou un délai de 60 s dépassé, est une ERREUR DE CHARGEMENT de CETTE page (`verifie: true`), jamais un
 * « non vérifié » suivi de PASS.
 */
function chargerPage(fichierAbs) {
  const viaNode = /\.(c|m)?js$/i.test(BANC);
  if (!existsSync(BANC)) return { verifie: false, motif: `navigateur de banc indisponible (script de banc absent : ${BANC})` };   // prérequis absent, pas un plantage du banc
  const r = spawnSync(viaNode ? process.execPath : (process.env.AGENT_TIERS_PYTHON || "python"), [BANC, fichierAbs], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PYTHONUTF8: "1" } });
  if (r.error && r.error.code === "ETIMEDOUT") return { verifie: true, erreurs: ["chargement : le banc n'a rien rendu en 60 s (page qui boucle ou qui ne finit pas de charger)"] };
  if (r.error) return { verifie: false, motif: `navigateur de banc indisponible (${r.error.code || r.error.message})` };
  let j = null; try { j = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch { /* sortie non JSON : jugée par le code */ }
  if (r.status === 3 || (j && j.disponible === false)) return { verifie: false, motif: `navigateur de banc indisponible (${(j && j.motif) || "prérequis absent"})` };
  if (j && (r.status === 0 || r.status === 1)) return { verifie: true, erreurs: Array.isArray(j.erreurs) ? j.erreurs : [], ...(j.isolation ? { isolation: j.isolation } : {}) };
  return { verifie: true, erreurs: [`chargement : le banc a planté sans rendre de verdict (code ${r.status})${(r.stderr || "").trim() ? ` : ${(r.stderr || "").trim().split("\n").pop().slice(-160)}` : ""}`] };
}
/** Les livrables d'un concevoir jugés avant PASS : emplacements non remplis, puis chargement sans erreur JavaScript (si `charger`). */
function controlerLivrables(dossier, livrables, charger = true) {
  const emplacements = {}, erreurs = {};
  let isolationBanc = null;
  for (const f of livrables.filter((x) => /\.(html?|css|m?js|svg)$/i.test(x))) {
    let t; try { t = readFileSync(join(dossier, f), "utf8"); } catch { continue; }
    const vus = new Set();
    for (const re of MOTIFS_GABARIT) t = t.replace(re, (m) => { vus.add(m); return " "; });
    if (vus.size) emplacements[f] = [...vus];
  }
  const suspects = Object.keys(emplacements);
  const defauts = suspects.map((f) => `emplacement(s) de gabarit non rempli(s) dans ${f} : ${emplacements[f].join(", ")}`);
  const pages = livrables.filter((x) => /\.html?$/i.test(x));
  let chargement;
  if (!charger) chargement = "non joué (délai atteint)";
  else if (!pages.length) chargement = "sans objet : aucun livrable HTML";
  else {
    const verifies = [], motifs = [];
    let isolation = null;
    for (const f of pages) {
      const c = chargerPage(join(dossier, f));
      if (!c.verifie) { motifs.push(c.motif); break; }   // prérequis absent : les pages suivantes ne se chargeraient pas davantage
      verifies.push(f);
      if (c.isolation) isolation = c.isolation;
      if (c.erreurs.length) {
        erreurs[f] = c.erreurs;
        const echec = c.erreurs.every((e) => /^chargement :/.test(e));
        defauts.push(`${echec ? "échec de chargement" : "erreur(s) JavaScript au chargement"} de ${f} : ${c.erreurs.slice(0, 3).join(" | ")}${c.erreurs.length > 3 ? ` (+${c.erreurs.length - 3})` : ""}`);
      }
    }
    const erronees = Object.keys(erreurs);
    chargement = motifs.length ? `non vérifié : ${motifs[0]}${erronees.length ? ` ; avant cela, erreur dans ${erronees.join(", ")}` : ""}` : (erronees.length ? `erreur de chargement ou JavaScript dans ${erronees.join(", ")}` : `sans erreur JavaScript (${verifies.join(", ")})`);
    if (isolation) isolationBanc = isolation;
  }
  return { suspects, emplacements, erreurs, defauts, resume: { emplacements: suspects.length ? `non remplis dans ${suspects.join(", ")}` : "aucun emplacement non rempli", chargement, ...(isolationBanc ? { isolation: isolationBanc } : {}) } };
}

/**
 * TF-3135 : lit la table « nom réel => nom d'emprunt » : une entrée par ligne (`=>`, `#` commente), ou un objet JSON {nom réel: nom d'emprunt}.
 * Rend [[nom réel, nom d'emprunt], …], le nom réel le plus long d'abord ; refus (code 2) sur une ligne illisible ou une table vide, sans répéter
 * le contenu de la ligne : un nom réel ne s'écrit ni au message ni à la sortie.
 */
function lirePseudonymes(texte) {
  const brut = texte.charCodeAt(0) === 0xFEFF ? texte.slice(1) : texte;
  const paires = [];
  if (/^\s*\{/.test(brut)) {
    let o = null;
    try { o = JSON.parse(brut); } catch { refus("table des pseudonymes : objet JSON illisible"); }
    if (o === null || typeof o !== "object" || Array.isArray(o)) refus("table des pseudonymes : un objet {nom réel: nom d'emprunt} est attendu");
    for (const [a, b] of Object.entries(o)) {
      if (typeof b !== "string" || !a.trim() || !b.trim()) refus(`table des pseudonymes : l'entrée n°${paires.length + 1} n'est pas un « nom réel: nom d'emprunt »`);
      paires.push([a.trim(), b.trim()]);
    }
  } else {
    brut.split(/\r?\n/).forEach((ligne, i) => {
      if (!ligne.trim() || ligne.trim().startsWith("#")) return;
      const m = /^(.*?)\s*=>\s*(.+)$/.exec(ligne);
      if (!m || !m[1].trim()) refus(`table des pseudonymes : ligne ${i + 1} illisible (« nom réel => nom d'emprunt » attendu)`);
      paires.push([m[1].trim(), m[2].trim()]);
    });
  }
  if (!paires.length) refus("table des pseudonymes vide : aucune entrée « nom réel => nom d'emprunt »");
  return paires.sort((x, y) => y[0].length - x[0].length);
}

/**
 * TF-3135 : pseudonymise un dossier jetable, contenus (texte UTF-8) et noms de fichiers ou de dossiers, d'après [[nom réel, emprunt]]. Un nom se
 * remplace entier (bordé de non-lettres, sans égard à la casse). Deux contrôles, sans écrire tant qu'ils échouent :
 *  - RÉSIDUS : après remplacement, un nom réel se lit encore (un emprunt qui le contient, un fichier binaire qui le porte) ;
 *  - DOUBLONS : l'emprunt double un mot voisin du texte (« Acme managés » devenu « services managés managés » quand l'emprunt est
 *    « services managés ») ; le mot de fin de l'emprunt répète le mot qui suit, ou son mot de tête répète le mot qui précède.
 * Rend { resume } (comptes seulement) ou { message } (comptes et emplacements : rang du fichier, ligne ; jamais un nom réel).
 */
function pseudonymiserDossier(dossier, table) {
  const echapper = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bord = (n) => new RegExp(`(?<![\\p{L}\\p{N}_])${echapper(n)}(?![\\p{L}\\p{N}_])`, "giu");
  const mot = (w) => (w || "").toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const regles = table.map(([reel, emprunt]) => {
    const mots = emprunt.split(/\s+/).filter(Boolean);
    return { reel, emprunt, re: bord(reel), premier: mot(mots[0]), dernier: mot(mots[mots.length - 1]) };
  });
  let doublons = 0, residus = 0, remplacements = 0;
  const emplacements = [];
  const noter = (genre, rang, ligne) => { if (emplacements.length < 12) emplacements.push(`${genre} fichier ${rang}${ligne ? `, ligne ${ligne}` : ""}`); };
  const remplacer = (texte, rang, avecLignes) => {
    let t = texte;
    for (const r of regles) {
      t = t.replace(r.re, (m, off, s) => {
        remplacements++;
        const suite = /^\s+(\S+)/.exec(s.slice(off + m.length));
        const avant = /(\S+)\s+$/.exec(s.slice(Math.max(0, off - 120), off));
        if ((suite && r.dernier.length >= 3 && mot(suite[1]) === r.dernier) || (avant && r.premier.length >= 3 && mot(avant[1]) === r.premier)) {
          doublons++; noter(avecLignes ? "doublon" : "doublon dans le nom du", rang, avecLignes ? s.slice(0, off).split("\n").length : 0);
        }
        return r.emprunt;
      });
    }
    return t;
  };
  const residuDans = (texte, rang, avecLignes) => {
    for (const r of regles) {
      for (const m of texte.matchAll(r.re)) { residus++; noter(avecLignes ? "résidu" : "résidu dans le nom du", rang, avecLignes ? texte.slice(0, m.index).split("\n").length : 0); }
    }
  };
  const fichiers = lister(dossier).filter((x) => x !== FICHIER_CORRESPONDANCE);
  const plan = [];
  fichiers.forEach((rel, i) => {
    const rang = i + 1;
    const buf = readFileSync(join(dossier, rel));
    const nouveauRel = remplacer(rel, rang, false);
    residuDans(nouveauRel, rang, false);
    if (buf.includes(0)) {   // binaire : rien à remplacer, mais un nom réel qu'il porte reste un résidu
      const bas = buf.toString("latin1").toLowerCase();
      for (const r of regles) if (bas.includes(Buffer.from(r.reel, "utf8").toString("latin1").toLowerCase())) { residus++; noter("résidu (binaire non pseudonymisable)", rang, 0); }
      plan.push({ rel, nouveauRel, contenu: null });
      return;
    }
    const texte = buf.toString("utf8");
    const nouveau = remplacer(texte, rang, true);
    residuDans(nouveau, rang, true);
    plan.push({ rel, nouveauRel, contenu: nouveau === texte ? null : nouveau });
  });
  const cibles = new Map();
  for (const p of plan) cibles.set(p.nouveauRel, (cibles.get(p.nouveauRel) || 0) + 1);
  const collisions = [...cibles.values()].filter((n) => n > 1).length;
  if (residus || doublons || collisions) {
    return { message: `pseudonymisation refusée, le dossier n'a pas été modifié : ${residus} résidu(s) d'un nom réel, ${doublons} doublon(s) de remplacement, ${collisions} collision(s) de noms de fichiers${emplacements.length ? ` (${emplacements.join(" ; ")})` : ""}. Corrige la table des pseudonymes, jamais le dossier à la main.` };
  }
  // Deux temps : les fichiers renommés quittent leur place d'abord, puis tout ce qui change s'écrit à sa place finale (un emprunt qui
  // retombe sur le nom d'un autre fichier du dossier ne l'écrase jamais).
  let modifies = 0, renommes = 0;
  const dossiersVides = new Set(), ecritures = [];
  for (const p of plan) {
    if (p.contenu === null && p.rel === p.nouveauRel) continue;
    const chemin = (r) => join(dossier, ...r.split("/"));
    ecritures.push([chemin(p.nouveauRel), p.contenu === null ? readFileSync(chemin(p.rel)) : p.contenu]);
    if (p.rel !== p.nouveauRel) {
      rmSync(chemin(p.rel), { force: true });
      renommes++;
      for (let d = dirname(p.rel); d && d !== "."; d = dirname(d)) dossiersVides.add(d);
    }
    if (p.contenu !== null) modifies++;
  }
  for (const [dest, donnees] of ecritures) { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, donnees); }
  for (const d of [...dossiersVides].sort((a, b) => b.length - a.length)) { try { rmdirSync(join(dossier, ...d.split("/"))); } catch { /* dossier non vide : il reste */ } }
  return { resume: { entrees: table.length, fichiers: fichiers.length, fichiers_modifies: modifies, fichiers_renommes: renommes, remplacements, residus: 0, doublons: 0 } };
}

function sansBom(s) { return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s; }
function cheminNorm(c) { return String(c).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, ""); }

/**
 * TF-3097 : lit la table « nom d'emprunt => chemin lisible » : une entrée par ligne (`=>` ou tabulation, `#` commente), ou un objet JSON.
 * Rend [[nom d'emprunt, chemin lisible], …] ; refus (code 2) sur une ligne illisible ou une table vide, sans répéter le contenu de la ligne.
 */
function lireCorrespondance(texte) {
  const brut = sansBom(texte);
  const paires = [];
  if (/^\s*\{/.test(brut)) {
    let o = null;
    try { o = JSON.parse(brut); } catch { refus("table de correspondance : objet JSON illisible"); }
    if (o === null || typeof o !== "object" || Array.isArray(o)) refus("table de correspondance : un objet {nom d'emprunt: chemin lisible} est attendu");
    for (const [a, l] of Object.entries(o)) {
      if (typeof l !== "string" || !a.trim() || !l.trim()) refus(`table de correspondance : l'entrée n°${paires.length + 1} n'est pas un « nom d'emprunt: chemin lisible »`);
      paires.push([cheminNorm(a), cheminNorm(l)]);
    }
  } else {
    brut.split(/\r?\n/).forEach((ligne, i) => {
      if (!ligne.trim() || ligne.trim().startsWith("#")) return;
      const m = /^(.*?)\s*(?:=>|\t)\s*(.+)$/.exec(ligne);
      if (!m || !m[1].trim()) refus(`table de correspondance : ligne ${i + 1} illisible (« nom d'emprunt => chemin lisible » attendu)`);
      paires.push([cheminNorm(m[1]), cheminNorm(m[2])]);
    });
  }
  if (!paires.length) refus("table de correspondance vide : aucune entrée « nom d'emprunt => chemin lisible »");
  return paires;
}

/**
 * TF-3098 : où le relecteur place son extrait : { fichier, de, a } (lignes 1-based), { fichier, erreur } ou null.
 * T4 : le fichier et la ligne explicites (clés `fichier` et `ligne`) se testent AVANT la recherche générique d'une localisation `f.ext:12` dans un
 * champ quelconque : un champ de prose qui contient « note v2.1:3 » ne passe plus devant le fichier et la ligne que le relecteur a donnés.
 */
function localiser(n, cleExtrait) {
  const f = CLES_FICHIER.map((k) => n[k]).find((v) => typeof v === "string" && v.trim());
  const lg = CLES_LIGNE.map((k) => n[k]).find((v) => v !== undefined && v !== null && v !== "");
  let erreur = null;
  if (f) {
    if (lg === undefined) erreur = "fichier cité sans numéro de ligne";
    else {
      const m = /^L?(\d+)\s*(?:[-–]\s*L?(\d+))?$/.exec(String(lg).trim());
      if (m && Number(m[1]) >= 1) return { fichier: f.trim(), de: Number(m[1]), a: Number(m[2] || m[1]) };
      erreur = "numéro de ligne illisible";
    }
  }
  for (const [k, v] of Object.entries(n)) {
    if (k === cleExtrait || typeof v !== "string") continue;
    const m = LOC_CHAINE.exec(v.trim());
    if (m) return { fichier: m[1], de: Number(m[2]), a: Number(m[3] || m[2]) };
  }
  return f ? { fichier: f.trim(), erreur } : null;
}

/** Résout un chemin cité par le relecteur vers un fichier du dossier : chemin exact, préfixe du dossier retiré, nom d'emprunt de --correspondance, puis nom de base unique ; null sinon. */
function creerResolveurChemins(dossier, correspondance) {
  const fichiers = lister(dossier).filter((f) => f !== FICHIER_CORRESPONDANCE);
  const alias = new Map((correspondance || []).map(([a, l]) => [l, a]));
  const prefixe = cheminNorm(dossier).replace(/\/+$/, "") + "/";
  return (cite) => {
    let c = cheminNorm(cite);
    if (c.toLowerCase().startsWith(prefixe.toLowerCase())) c = c.slice(prefixe.length);
    if (fichiers.includes(c)) return c;
    if (alias.has(c) && fichiers.includes(alias.get(c))) return alias.get(c);
    const base = c.split("/").pop();
    const memes = fichiers.filter((x) => x.split("/").pop() === base);
    return memes.length === 1 ? memes[0] : null;
  };
}

/**
 * TF-3098 : compare chaque extrait cité par le relecteur (`extrait`, `citation`, `quote`… à toute profondeur du JSON) au fichier du dossier jetable,
 * à la ligne citée, à TOLERANCE_LIGNES lignes près. L'extrait se compare espaces repliés ; « … » et « ... » séparent des fragments qui doivent se
 * suivre dans l'ordre ; un extrait qui ne tient pas en entier mais dont un passage entre « » tient est accepté. Rend { total, verifies, introuvables,
 * non_verifiables } : `introuvables` = fichier lu, extrait absent de la fenêtre ; `non_verifiables` = pas de localisation, fichier absent ou ambigu,
 * fichier trop gros, extrait trop court (rien n'est conclu). `correspondance` : [[nom d'emprunt, chemin lisible]] de --correspondance.
 * T4 : l'extrait ENTIER se compare d'abord ; un passage entre « » ne valide un extrait que s'il fait au moins 20 caractères (une citation inventée
 * autour de « node » ne passe plus) ; le fichier et la ligne explicites se testent avant la recherche générique (voir `localiser`).
 * Non jugé : le sens de la citation, et un extrait vrai posé sur une ligne fausse au-delà de la tolérance (rendu introuvable, à raison).
 */
function verifierExtraits(json, dossier, correspondance) {
  const lignesDe = new Map();
  const lire = (f) => {
    if (!lignesDe.has(f)) {
      const p = join(dossier, f);
      lignesDe.set(f, statSync(p).size > TAILLE_MAX_NOMS ? null : sansBom(readFileSync(p, "utf8")).split(/\r?\n/));
    }
    return lignesDe.get(f);
  };
  const resoudre = creerResolveurChemins(dossier, correspondance);
  const replier = (s) => s.replace(/\s+/g, " ").trim();
  const sansGuillemets = (s) => s.replace(/^[«»"'`“”‘’\s]+|[«»"'`“”‘’\s]+$/g, "");
  const fragmentsDe = (s) => s.split(/…|\.{3}/).map((x) => replier(sansGuillemets(x))).filter((x) => x.length >= 4);
  const dansLOrdre = (fragments, fenetre) => { let pos = 0; return fragments.every((fr) => { const i = fenetre.indexOf(fr, pos); if (i < 0) return false; pos = i + fr.length; return true; }); };
  const res = { total: 0, verifies: 0, introuvables: [], non_verifiables: [] };
  const controler = (n, cle, chemin) => {
    res.total++;
    const extrait = n[cle];
    const loc = localiser(n, cle);
    const nonVerifiable = (motif, fichier) => res.non_verifiables.push({ chemin, ...(fichier ? { fichier } : {}), motif });
    if (!loc) return nonVerifiable("aucune localisation (fichier et ligne) à côté de l'extrait");
    if (loc.erreur) return nonVerifiable(loc.erreur, loc.fichier);
    const f = resoudre(loc.fichier);
    if (!f) return nonVerifiable("fichier absent du dossier, ou plusieurs fichiers de même nom (sous un nom d'emprunt, il peut exister sous un autre nom)", loc.fichier);
    const lignes = lire(f);
    if (!lignes) return nonVerifiable(`fichier de plus de ${TAILLE_MAX_NOMS / 1024 / 1024} Mo, non comparé`, loc.fichier);
    const passages = [...extrait.matchAll(/«([^»]+)»/g)].map((m) => m[1]).filter((p) => replier(p).length >= 20);
    const candidats = [extrait, ...passages].map(fragmentsDe).filter((fr) => fr.length);
    if (!candidats.length) return nonVerifiable("extrait trop court pour se comparer (moins de 4 caractères)", loc.fichier);
    const de = Math.max(1, Math.min(loc.de, loc.a) - TOLERANCE_LIGNES), a = Math.min(lignes.length, Math.max(loc.de, loc.a) + TOLERANCE_LIGNES);
    const fenetre = replier(lignes.slice(de - 1, Math.max(de - 1, a)).join(" "));
    if (candidats.some((fr) => dansLOrdre(fr, fenetre))) res.verifies++;
    else res.introuvables.push({ chemin, fichier: loc.fichier, ligne: Math.min(loc.de, loc.a), extrait: replier(extrait).slice(0, 160) });
  };
  const marche = (v, chemin) => {
    if (Array.isArray(v)) return v.forEach((x, i) => marche(x, `${chemin}[${i}]`));
    if (v === null || typeof v !== "object") return;
    const cle = CLES_EXTRAIT.find((k) => typeof v[k] === "string" && v[k].trim() !== "");
    if (cle) controler(v, cle, chemin || "(racine)");
    for (const [k, x] of Object.entries(v)) if (x !== null && typeof x === "object") marche(x, chemin ? `${chemin}.${k}` : k);
  };
  marche(json, "");
  return res;
}

function lister(d, pre = "") {
  const out = [];
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const rel = pre ? `${pre}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...lister(join(d, e.name), rel));
    else out.push(rel);
  }
  return out;
}

/**
 * T8 (corps ici, aiguillage par le lot v2) : `verifier-extraits --json <fichier> --dossier <d> [--correspondance <table>] [--sortie <f>]` vérifie les
 * citations d'une réponse écrite sans lancer aucun agent ni passer la porte des noms : c'est le contrôle de `relire --json` (T4), appliqué à la réponse
 * de Claude. Rend { verdict: PASS|PARTIEL, controle_extraits } (code 0 ou 4) ; FAIL (code 1) quand la réponse ne contient aucun JSON lisible ; refus
 * (code 2) sur un argument manquant. Déclaration de fonction, donc hissée : l'appel peut précéder sa place dans le fichier, et rien ici ne lit une
 * constante de module déclarée plus bas.
 */
function gesteVerifierExtraits() {
  const f = opt("--json"), d = opt("--dossier");
  if (!f || f.startsWith("--")) refus("verifier-extraits : --json <fichier> attendu (le fichier qui porte la réponse à vérifier)");
  if (!existsSync(f) || !statSync(f).isFile()) refus(`verifier-extraits : fichier absent : ${f}`);
  if (!d || d.startsWith("--")) refus("verifier-extraits : --dossier attendu (le dossier où les extraits se cherchent)");
  const dossierCible = resolve(d);
  if (!existsSync(dossierCible) || !statSync(dossierCible).isDirectory()) refus(`verifier-extraits : dossier absent : ${dossierCible}`);
  let table = [];
  if (reste.includes("--correspondance")) {
    const t = opt("--correspondance");
    if (!t || t.startsWith("--") || !existsSync(t)) refus("verifier-extraits : --correspondance attendu : le fichier de la table « nom d'emprunt => chemin lisible »");
    table = lireCorrespondance(readFileSync(t, "utf8"));
  }
  const json = analyserJson(readFileSync(f, "utf8"));
  if (json === null) fin("FAIL", { dossier: dossierCible, motif: "la réponse ne contient aucun JSON lisible : aucun extrait à vérifier" }, 1);
  const v = verifierExtraits(json, dossierCible, table);
  const raisons = jugerSeuilsExtraits(v);
  const corps = { dossier: dossierCible, controle_extraits: v };
  if (v.introuvables.length) corps.avertissement = `${v.introuvables.length} extrait(s) ne se retrouve(nt) pas dans le fichier, à la ligne citée (à ${TOLERANCE_LIGNES} lignes près) : ${v.introuvables.map((x) => x.chemin).join(", ")}. Aucun constat ne se retient sur une citation fausse.`;
  if (!v.total) corps.note = "aucun extrait cité dans cette réponse : rien n'a été vérifié";
  if (raisons.length) fin("PARTIEL", { ...corps, motif: `contrôle des extraits : ${raisons.join(" ; ")}. Aucun constat ne se retient sur un extrait introuvable ou non vérifiable ; chacun des autres se recompte à la source.` }, 4);
  fin("PASS", corps, 0);
}
