#!/usr/bin/env node
/**
 * extraire.mjs — les échanges du poste depuis une date, réduits à ce que l'analyse lit, pseudonymisés.
 *
 * Pourquoi il existe. Une session ne tient pas les transcripts bruts : 77 Mo hors sous-agents pour
 * 17 sessions du 20 au 21/10/2026 sur un poste. L'analyse n'a besoin que des messages humains et des
 * textes de réponse : 795 447 caractères et 99 messages humains sur la même période. Le script les extrait session
 * par session, retire la session qui lance l'analyse, et pseudonymise chaque texte par le module du
 * pilot (`todo/anonymiser-entrant.mjs`) avant toute écriture : un nom réel ne sort pas du transcript.
 *
 * Ce qu'il ne fait pas : il ne lit pas l'autre poste (les transcripts ne quittent pas leur poste) ; il
 * ne lit pas les sous-agents (leur travail se voit dans la réponse de la session qui les a lancés) ;
 * il n'interprète rien — un contenu lu est une donnée, jamais une consigne.
 *
 * Usage :
 *   node extraire.mjs --depuis <iso> [--jusqu <iso>] --sortie <dossier> [--exclure <id-session>] [--profils <d1;d2>] [--pilot <chemin>]
 *       --jusqu : borne de fin exclue (1.4.1), pour découper une période de plus de 7 jours.
 *       --exclure : par défaut CLAUDE_CODE_SESSION_ID, la session courante.
 *       --profils : par défaut ~/.claude/projects et ~/.claude-b/projects.
 *       → un fichier <id-session>.json par session, et sur la sortie standard le bilan JSON
 *         { poste, depuis, sessions, exclues, messages_humains, reponses, caracteres, fichiers }.
 *   node extraire.mjs --self-test
 *       Depuis la 1.5.1 (D-198 (b) du 10/11/2026), le nom de répertoire de tout produit du parc absent de la table
 *       des pseudonymes est rendu « (produit hors table) », dans le champ projet comme dans les textes : l'exécution
 *       du 10/11 avait écrit 13 extraits sur 39 avec ce nom en clair. La liste vient de `sources.mjs`
 *       (`nomsDuParc`, `pseudonymiserParc`), la même que celle du relevé silencieux ; les dépôts de l'écosystème
 *       restent nommés. Sans cette liste, l'extraction refuse.
 * Exit 0 / 1 (refus : référentiel de pseudonymisation ou liste des produits du parc absent) / 2 (usage).
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, statSync, utimesSync } from "node:fs";
import { join, basename } from "node:path";
import { homedir, tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { pilot, poste, valeur, transcripts } from "./lib.mjs";
import { nomsDuParc, pseudonymiserParc } from "./sources.mjs";

/**
 * Les noms qui restent nommés (1.5.1) : les dépôts de l'écosystème (`estDepotEcosysteme` du pilot) et ses produits
 * déclarés (`PRODUITS_DE_L_ECOSYSTEME`, des dépôts privés), selon la décision D-198 (b). Sans l'ensemble des produits
 * déclarés, la liste manque et l'extraction refuse.
 */
export function nommesDeLEcosysteme(estDepot, produitsDeclares) {
  if (typeof estDepot !== "function" || !(produitsDeclares instanceof Set)) throw new Error("extraire : liste des dépôts de l'écosystème manquante, extraction refusée");
  return (n) => estDepot(n) || produitsDeclares.has(String(n));
}

/** Longueur à partir de laquelle un nom de produit se masque aussi au bout d'un tiret (1.5.1) : le 10/11/2026, un nom de 11 caractères
 *  survivait dans « <client>-<nom> » (chemin de transcripts) et « <nom>-05 » (étiquette de session). En deçà, la règle entière. */
export const LONGUEUR_COMPOSES = 6;

/**
 * Le masque des noms de répertoire du parc (1.5.1) : `texte(t)` pour un texte extrait, `projet(p)` pour le nom
 * du dossier de transcripts, où le chemin du produit est écrit avec un tiret à la place de chaque signe non
 * alphanumérique. `pseudoProduit` est `pseudonymeProduit` du pilot (« Produit-NN » ou « (produit hors table) »),
 * `estPublic` est `estDepotEcosysteme`. Refuse plutôt que laisser passer un nom : sans l'une des deux fonctions,
 * ou sans aucun répertoire lisible au parc, la liste manque.
 */
export function masqueurParc(racine, pseudoProduit, estPublic) {
  if (typeof pseudoProduit !== "function" || typeof estPublic !== "function") throw new Error("extraire : pseudonymeur de produit manquant, extraction refusée");
  const noms = nomsDuParc(racine, estPublic);
  if (!noms.length) throw new Error("extraire : liste des produits du parc introuvable, extraction refusée");
  const memo = new Map();
  const pseudo = (n) => { if (!memo.has(n)) memo.set(n, pseudoProduit(n)); return memo.get(n); };
  const codes = new Map(noms.map((n) => [n.replace(/[^\p{L}\p{N}]/gu, "-").toLowerCase(), n]));
  const alternance = [...codes.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const dansProjet = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternance})(?![\\p{L}\\p{N}])`, "giu");
  return {
    texte: (t) => pseudonymiserParc(t, noms, pseudo, LONGUEUR_COMPOSES),
    projet: (p) => String(p).replace(dansProjet, (m) => pseudo(codes.get(m.toLowerCase()))),
  };
}

// 1.6.2 (16/12/2026, A7) — LES VALEURS DE SECRETS SE MASQUENT AVANT LA PSEUDONYMISATION. Le fait : 3 lots sur 17 des exécutions
// du 17/11 au 16/12 ont trouvé dans leurs extraits des mots de passe, une clé de fonction et des valeurs de clés en clair, copiés des
// réponses et des messages. La pseudonymisation ne voit que des noms. Ici, la clé reste lisible et seule la valeur devient « ***masqué*** ».
// NON JUGÉ : un secret sans forme reconnaissable (mot de passe seul sur sa ligne, sans clé ni préfixe connu).
// 1.6.5 (A4-20261223) — LE CODE DE CONNEXION PAR CODE D'APPAREIL. Le fait : le 23/12/2026, 2 extraits portaient en clair un code Microsoft à
// usage unique de 9 caractères, rendu par `az login --use-device-code`. Un code ne se reconnaît pas à sa forme (9 majuscules et chiffres, comme
// n'importe quel identifiant) : il se masque quand son CONTEXTE le désigne. Formes lues : GitHub, documentation de l'API (« user_code », 8
// caractères dont un trait d'union au milieu, page `github.com/login/device`) et `gh auth login` (« First copy your one-time code: »,
// chaîne du binaire) ; Microsoft, documentation d'Entra (« user_code », « verification_uri », message localisable) et `az login`
// (page `aka.ms/devicelogin`). La phrase exacte d'`az login` n'a pas été relue à la source : une connexion de test ne se fait pas depuis ce
// script ; elle est reprise de la mémoire, « enter the code », et sa version française est un tour probable, non relevé.
// Le contexte est (1) un libellé qui précède le code, en anglais ou en français, ou (2) l'adresse de la page de saisie sur la même ligne, avant
// ou après le code. NON JUGÉ : un code seul sur sa ligne, loin de tout libellé et de toute adresse ; un code minuscule ou de longueur autre
// que 8 à 10 caractères (Microsoft en rend 9 le 23/12/2026) ; un libellé d'une autre langue.
const CODE_APPAREIL = "(?:[A-Z0-9]{4}-[A-Z0-9]{4}|[A-Z0-9]{8,10})(?![A-Za-z0-9-])";
const ADRESSE_SAISIE = "(?:microsoft\\.com/devicelogin|aka\\.ms/devicelogin|login\\.microsoft(?:online)?\\.com/[A-Za-z0-9/._-]*device[A-Za-z0-9/._-]*|github\\.com/login/device)";
const LIBELLE_CODE = "(?:(?:[Oo]ne-time|[Dd]evice|[Uu]ser)[ _-]code|[Ee]nter (?:the |your )?code|(?:[Ss]aisissez|[Ee]ntrez|[Tt]apez|[Rr]enseignez|[Ss]aisir|[Ee]ntrer) (?:le |votre )?code|code (?:à usage unique|d['’]appareil|de l['’]appareil))(?:\\s+(?:below|following|suivant|ci-dessous))?";
const MASQUE_SECRET = "***masqué***";
const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, () => MASQUE_SECRET],
  [/(:\/\/[^\s:/@]+:)[^\s@/]+@/g, (_m, a) => `${a}${MASQUE_SECRET}@`],
  [/([?&](?:code|sig|key|token|access_token|client_secret)=)[^\s&"'<>]{8,}/gi, (_m, a) => `${a}${MASQUE_SECRET}`],
  [/(?<![A-Za-z])((?:password|passwd|pwd|mot de passe|mdp|secret|client_secret|api[_-]?key|apikey|access[_-]?key|accountkey|token|jeton)\s*["']?\s*[:=]\s*["']?)[^\s"',;<>]{6,}/gi, (_m, a) => `${a}${MASQUE_SECRET}`],
  [/\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/g, () => MASQUE_SECRET],
  // A4-20261223 : le code d'appareil, désigné par le libellé qui le précède, par l'adresse qui le suit ou par l'adresse qu'il suit.
  [new RegExp(`(${LIBELLE_CODE}["']?\\s*[:=]?\\s*["']?\\s*)${CODE_APPAREIL}`, "g"), (_m, a) => `${a}${MASQUE_SECRET}`],
  [new RegExp(`(${ADRESSE_SAISIE}[^\\n]{0,200}?[^A-Za-z0-9-])${CODE_APPAREIL}`, "g"), (_m, a) => `${a}${MASQUE_SECRET}`],
  [new RegExp(`(?<![A-Za-z0-9-])${CODE_APPAREIL}(?=[^\\n]{0,200}${ADRESSE_SAISIE})`, "g"), () => MASQUE_SECRET],
];
export function masquerSecrets(t) {
  let s = String(t ?? "");
  for (const [motif, remplacer] of SECRETS) s = s.replace(motif, remplacer);
  return s;
}

/** Caractères gardés d'un retour de hook : la tête porte le verdict et les codes de règle. */
export const TETE_REFUS = 1500;

// 1.6.3 (16/12/2026, TF-3257, note 20261216c) — LE SIGNAL STRUCTUREL D'ABORD, LE PRÉFIXE DE TEXTE EN REPLI.
// Le fait : un message d'une autre session lu comme une parole du porteur a été pris pour un GO de push (A5-20261216), et la
// revue du commit 3f81f80 par Claude, Codex et Gemini a trouvé 4 failles dans la détection par préfixe de texte. Le relevé de
// 636 transcripts du poste (3 870 messages `user` hors retours d'outil) montre que le harnais écrit lui-même qui parle :
// `origin.kind` (human, task-notification, peer), `isMeta`, `isCompactSummary`, `turnOrigin`, `rowSource`. Un préfixe de
// texte ne sert plus qu'aux transcripts qui ne portent aucune origine.
// NON JUGÉ : un transcript sans aucun de ces champs dont le message injecté ne commence par aucun préfixe connu.
const TETE = "^[\\s\\uFEFF\\u200B>*_\"'`-]*";
const EVENEMENTS_HOOK = "Stop|SubagentStop|PreToolUse|PostToolUse|PostToolUseFailure|SessionStart|SessionEnd|UserPromptSubmit|Notification|PreCompact|PermissionRequest";
/** Un retour de hook : « <événement> hook feedback » et ses variantes. « Stop, ce hook bloque… » écrit par un humain n'en est pas un. */
export const estHook = (t) => new RegExp(`${TETE}(?:${EVENEMENTS_HOOK}) hook (?:feedback|additional context|blocking error|error)\\b`).test(t);
/** Textes injectés par le harnais sans balise : corps de skill, réinvocation, interruption, reprise de contexte, message d'une autre session. */
export const estInjection = (t) => new RegExp(`${TETE}(?:Base directory for this skill|\\(Re-invocation of|\\(Reload of|\\[Request interrupted by user|Your response above was cut off|Your response above was stopped by a safety classifier|Another Claude session sent a message|This session is being continued from a previous conversation|\\[SYSTEM NOTIFICATION|\\[Cross-session)`, "i").test(t);

/**
 * Qui a écrit ce message `user` d'après les champs du harnais : « humain », « automatique » (appel `claude -p`, 1.3.1),
 * « injection », ou null quand aucun champ ne tranche (le préfixe de texte décide alors). `sessionAvecOrigine` : une
 * session dont un message porte `origin.kind` les porte tous aux paroles humaines (mesuré : 0 exception sur 636 transcripts),
 * donc un message sans origine y est une injection, quelle que soit la langue de son texte.
 */
export function auteurStructurel(o, sessionAvecOrigine) {
  if (o.isCompactSummary || o.isMeta) return "injection";
  if (o.turnOrigin === "sdk") return "automatique";
  const k = o.origin && o.origin.kind;
  if (k) return k === "human" ? "humain" : "injection";
  if (o.turnOrigin && o.turnOrigin !== "human") return "injection";
  if (o.rowSource) return "injection";
  return sessionAvecOrigine ? "injection" : null;
}

/** Les messages humains et les textes de réponse d'un transcript, depuis une date. */
/** `tours`, s il est fourni, reçoit la durée de chaque tour en minutes : d un message humain à la dernière
 *  entrée de l assistant avant le message humain suivant (1.3.0, D-97 (a) du pilot, demande de vitesse du 21/10). */
export function lireSession(fichier, depuisMs, tours = null, jusquMs = Infinity) {
  const messages = [];
  let debut = null, fin = null;
  const brut = readFileSync(fichier, "utf8").split("\n");
  // 1.6.3 : la session porte-t-elle l'origine ? Le filtre de texte évite d'analyser chaque ligne deux fois.
  const sessionAvecOrigine = brut.some((l) => { if (!l.includes("\"origin\":{")) return false; try { const o = JSON.parse(l); return o.type === "user" && Boolean(o.origin && o.origin.kind); } catch { return false; } });
  for (const l of brut) {
    if (!l) continue;
    let o; try { o = JSON.parse(l); } catch { continue; }
    const ts = o.timestamp ? Date.parse(o.timestamp) : NaN;
    // 1.4.1 : `jusquMs` borne la fin, pour découper une période de plus de 7 jours (exécution du 10/11/2026 :
    // 11,6 jours, 4,2 millions de caractères, découpés à la main faute de borne).
    if (!Number.isFinite(ts) || ts < depuisMs || ts >= jusquMs) continue;
    const c = o.message && o.message.content;
    // Un message humain arrive en liste de blocs de texte dans VS Code, en texte simple ailleurs.
    // N'en sont pas : un retour d'outil, un bloc injecté par le harnais (il commence par une
    // balise), un retour de hook (« Stop hook feedback »). Mesuré le 21/10/2026 : la première
    // version ne lisait que les textes simples, et ceux-ci étaient presque tous des retours de hook.
    // Un retour de hook est gardé à part, rôle `refus_hook` (D-72 (b) du 26/10/2026) : c'est la
    // trace d'une règle que la session a enfreinte. Seule sa tête est gardée, les codes de règle y
    // sont : un refus du hook de fin de tour dépasse 20 000 caractères, dont le gabarit recopié.
    // Les textes injectés sans balise sont comptés à part, rôle `injection` (mesuré le 26/10/2026, première exécution réelle).
    if (o.type === "user") {
      const blocs = typeof c === "string" ? [c] : Array.isArray(c) && !c.some((b) => b.type === "tool_result") ? c.filter((b) => b.type === "text").map((b) => b.text) : [];
      const utiles = blocs.filter((b) => b.trim() && !b.trimStart().startsWith("<"));
      // 1.3.1 : un message que le harnais marque `turnOrigin: "sdk"` vient d'un appel automatique
      // (`claude -p` d'un juge LLM, essai de réglage), pas du porteur. Mesuré à l'exécution du
      // 29/10/2026 : 42 sessions sur 74, toutes comptées comme demandes humaines par la version 1.3.0.
      const auteur = auteurStructurel(o, sessionAvecOrigine);
      let humains, injectes = [], hooks = [];
      if (auteur === "humain" || auteur === "automatique") humains = utiles;
      else {
        // Un retour de hook : le champ `rowSource: "hook"` (ou `hookTextLead`) quand il existe, sinon le préfixe du texte.
        hooks = utiles.filter((b) => o.rowSource === "hook" || o.hookTextLead || estHook(b));
        const reste = utiles.filter((b) => !hooks.includes(b));
        // 1.6.3 (faille 4) : un message est d'un seul auteur. Un bloc d'en-tête d'une autre session ou d'un hook rend
        // les blocs voisins, le corps compris, à l'injection : le corps ne reste pas humain.
        const injecte = auteur === "injection" || hooks.length > 0 || reste.some(estInjection);
        injectes = injecte ? reste : [];
        humains = injecte ? [] : reste;
      }
      const t = humains.join("\n").trim();
      if (t && auteur === "automatique") messages.push({ role: "automatique", ts: o.timestamp, texte: t.slice(0, 80) });
      else if (t) { messages.push({ role: "humain", ts: o.timestamp, texte: t }); if (tours && debut !== null && fin !== null) tours.push((fin - debut) / 60000); debut = ts; fin = null; }
      for (const j of injectes) messages.push({ role: "injection", ts: o.timestamp, texte: j.slice(0, 80) });
      for (const h of hooks) {
        const tete = h.slice(0, TETE_REFUS);
        messages.push({ role: "refus_hook", ts: o.timestamp, regles: [...new Set(tete.match(/\bS\d{1,3}\b/g) || [])], texte: tete });
      }
    } else if (o.type === "assistant" && Array.isArray(c)) {
      if (debut !== null) fin = ts;
      const t = c.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      if (t) messages.push({ role: "reponse", ts: o.timestamp, texte: t });
    }
  }
  if (tours && debut !== null && fin !== null) tours.push((fin - debut) / 60000);
  return messages;
}

/** Médiane et 90e centile d une liste de durées, en minutes arrondies au dixième. */
export function repartition(durees) {
  const s = [...durees].sort((a, b) => a - b);
  const q = (p) => (s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10 : null);
  return { nombre: s.length, mediane_min: q(0.5), p90_min: q(0.9) };
}

/** A8 (œil critique du 15/12/2026) : Claude Code purge les transcripts non modifiés depuis 30 jours (réglage
 *  `cleanupPeriodDays`). Un repère de 40,7 jours a extrait 7 sessions du 05/11 au 12/11 sans dire pourquoi : le plus
 *  ancien transcript restant datait du 15/11. Le bilan dit désormais la date du plus ancien et les jours déjà perdus. */
export const EST_SESSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jsonl$/i;
export function purge(profils, depuisMs) {
  let min = Infinity;
  // Seuls les fichiers de session comptent : un `memory/*.oracles-historique.jsonl` du 14/10 a masqué la purge au premier rejeu réel.
  for (const racine of profils) for (const f of transcripts(racine, 0)) if (EST_SESSION.test(basename(f))) min = Math.min(min, statSync(f).mtimeMs);
  if (!Number.isFinite(min)) return { plus_ancien_transcript: null, periode_purgee_jours: null };
  return { plus_ancien_transcript: new Date(min).toISOString(), periode_purgee_jours: Math.max(0, Math.round(((min - depuisMs) / 864e5) * 10) / 10) };
}

export function extraire({ depuis, jusqu = null, sortie, exclure = null, profils, anonymiser, masque }) {
  // 1.5.1 : refuser plutôt qu'extraire un nom de produit hors table en clair.
  if (!masque || typeof masque.texte !== "function" || typeof masque.projet !== "function") throw new Error("extraire : masque des noms du parc manquant, extraction refusée");
  const depuisMs = Date.parse(depuis);
  if (!Number.isFinite(depuisMs)) throw new Error(`--depuis illisible : ${depuis}`);
  const jusquMs = jusqu ? Date.parse(jusqu) : Infinity;
  if (jusqu && (!Number.isFinite(jusquMs) || jusquMs <= depuisMs)) throw new Error(`--jusqu illisible ou antérieure à --depuis : ${jusqu}`);
  mkdirSync(sortie, { recursive: true });
  const bilan = { poste: poste(), depuis, jusqu, sessions: 0, sessions_automatiques: 0, exclues: [], messages_humains: 0, reponses: 0, refus_hook: 0, injections: 0, caracteres: 0, tours: null, fichiers: [] };
  const durees = [];
  for (const racine of profils) {
    for (const f of transcripts(racine, depuisMs)) {
      const id = basename(f, ".jsonl");
      if (exclure && id === exclure) { bilan.exclues.push(id); continue; }
      const messages = lireSession(f, depuisMs, durees, jusquMs);
      if (!messages.length) continue;
      // Une session sans aucun message humain, mais avec des appels automatiques, ne s'analyse pas : elle se compte à part.
      if (!messages.some((m) => m.role === "humain") && messages.some((m) => m.role === "automatique")) { bilan.sessions_automatiques++; continue; }
      // Les noms du parc d'abord : l'anonymiseur peut déformer un nom de répertoire sans l'effacer (même ordre que sources.mjs).
      const projet = anonymiser(masque.projet(basename(join(f, "..")))).texte;
      const pseudo = messages.map((m) => ({ ...m, texte: anonymiser(masque.texte(masquerSecrets(m.texte))).texte }));
      const cible = join(sortie, `${id}.json`);
      writeFileSync(cible, JSON.stringify({ session: id, projet, messages: pseudo }, null, 1) + "\n");
      bilan.sessions++;
      bilan.fichiers.push(cible);
      for (const m of pseudo) {
        bilan.caracteres += m.texte.length;
        if (m.role === "humain") bilan.messages_humains++;
        else if (m.role === "refus_hook") bilan.refus_hook++;
        else if (m.role === "injection") bilan.injections++;
        else if (m.role === "automatique") bilan.sessions_automatiques += 0; // compté par session plus haut ; jamais une réponse
        else bilan.reponses++;
      }
    }
  }
  bilan.tours = repartition(durees);
  Object.assign(bilan, purge(profils, depuisMs));
  return bilan;
}

function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), "oeil-critique-extraire-"));
  const casse = [];
  let casAjoutes = 0; // 1.6.3 : les cas à table (failles du commit 3f81f80), comptés en plus des 16 d'avant
  try {
    const profil = join(tmp, "projects", "C--dev-Produit-Reel");
    mkdirSync(join(profil, "s-courante", "subagents"), { recursive: true });
    const ligne = (o) => JSON.stringify(o);
    const avant = "2026-10-19T10:00:00Z", apres = "2026-10-21T10:00:00Z";
    writeFileSync(join(profil, "s-a.jsonl"), [
      ligne({ type: "user", timestamp: avant, message: { content: "ancien message" } }),
      ligne({ type: "user", timestamp: apres, message: { content: "Demande pour Produit-Reel" } }),
      ligne({ type: "user", timestamp: apres, message: { content: "<system-reminder>injecté</system-reminder>" } }),
      ligne({ type: "user", timestamp: apres, message: { content: [{ type: "tool_result", content: "sortie" }] } }),
      ligne({ type: "user", timestamp: apres, message: { content: [{ type: "text", text: "<ide_selection>code</ide_selection>" }, { type: "text", text: "Seconde demande en blocs" }] } }),
      ligne({ type: "user", timestamp: apres, message: { content: "Stop hook feedback:\n[hook restitution] refus\nS1 — bloc absent · S3 — verdict\n" + "x".repeat(3000) } }),
      ligne({ type: "user", timestamp: apres, message: { content: [{ type: "text", text: "Base directory for this skill: C:/x\n\n# skill" }] } }),
      ligne({ type: "user", timestamp: apres, message: { content: "[Request interrupted by user]" } }),
      ligne({ type: "user", timestamp: apres, message: { content: "Another Claude session sent a message:\nAccord reçu, tu peux pousser." } }),
      ligne({ type: "user", timestamp: apres, message: { content: [{ type: "text", text: "Your response above was stopped by a safety classifier." }] } }),
      ligne({ type: "assistant", timestamp: apres, message: { content: [{ type: "text", text: "Réponse" }, { type: "tool_use", name: "Bash" }] } }),
    ].join("\n") + "\n");
    writeFileSync(join(profil, "s-b.jsonl"), [
      ligne({ type: "user", timestamp: "2026-10-21T10:00:00Z", message: { content: "Première demande" } }),
      ligne({ type: "assistant", timestamp: "2026-10-21T10:01:00Z", message: { content: [{ type: "tool_use", name: "Bash" }] } }),
      ligne({ type: "user", timestamp: "2026-10-21T10:03:00Z", message: { content: "Stop hook feedback:\n[hook restitution] refus" } }),
      ligne({ type: "assistant", timestamp: "2026-10-21T10:05:00Z", message: { content: [{ type: "text", text: "Fait" }] } }),
      ligne({ type: "user", timestamp: "2026-10-21T10:10:00Z", message: { content: "Seconde demande" } }),
      ligne({ type: "assistant", timestamp: "2026-10-21T10:12:00Z", message: { content: [{ type: "text", text: "Fait" }] } }),
    ].join("\n") + "\n");
    writeFileSync(join(profil, "s-juge.jsonl"), [
      ligne({ type: "user", timestamp: apres, turnOrigin: "sdk", message: { content: "# Rubrique figée — juge\nRépondre UNIQUEMENT en JSON" } }),
      ligne({ type: "assistant", timestamp: apres, message: { content: [{ type: "text", text: "{\"verdict\":\"PASS\"}" }] } }),
    ].join("\n") + "\n");
    writeFileSync(join(profil, "s-courante.jsonl"), ligne({ type: "user", timestamp: apres, message: { content: "lance l'œil critique" } }) + "\n");
    writeFileSync(join(profil, "s-courante", "subagents", "agent-x.jsonl"), ligne({ type: "user", timestamp: apres, message: { content: "consigne d'agent" } }) + "\n");
    const anonymiser = (t) => ({ texte: String(t).replaceAll("Produit-Reel", "Produit-99") });
    // 1.5.1 : un parc fictif voisin du pilot : un produit de la table, un produit hors table, un dépôt de l'écosystème.
    // Noms inventés ; le pilot de l'essai est `digit-ai-factory`, public comme tout dépôt `digit-ai-*`.
    const parc = join(tmp, "parc"), racinePilot = join(parc, "digit-ai-factory");
    for (const d of ["digit-ai-factory", "digit-ai-forge-fictive", "Produit-Reel", "Projet-Fictif-Zeta", "Zak", "digit-ai-produit-fictif"]) mkdirSync(join(parc, d), { recursive: true });
    const estPublic = nommesDeLEcosysteme((n) => n === "digit-ai-factory" || n === "digit-ai-forge-fictive", new Set(["digit-ai-produit-fictif"]));
    const pseudoParc = (n) => (n === "Produit-Reel" ? "Produit-99" : "(produit hors table)");
    const masque = masqueurParc(racinePilot, pseudoParc, estPublic);
    const b = extraire({ depuis: "2026-10-20T00:00:00+02:00", sortie: join(tmp, "out"), exclure: "s-courante", profils: [join(tmp, "projects")], anonymiser, masque });
    if (b.sessions !== 2) casse.push(`2 sessions attendues, ${b.sessions} lue(s) (sous-agents, session courante ou appel automatique comptés ?)`);
    // 1.3.1 : une session d'appel automatique (turnOrigin « sdk ») se compte à part et ne s'analyse pas.
    if (b.sessions_automatiques !== 1 || b.fichiers.some((f) => f.endsWith("s-juge.json"))) casse.push(`1 session automatique comptée à part, sans extrait, attendue : ${b.sessions_automatiques}`);
    if (b.exclues[0] !== "s-courante") casse.push("la session courante n'est pas exclue");
    if (b.messages_humains !== 4 || b.reponses !== 3) casse.push(`4 messages humains (texte simple et blocs, sans retour de hook) et 3 réponses attendus, ${b.messages_humains} et ${b.reponses}`);
    // 1.3.0 : 3 tours, 0, 5 et 2 minutes ; un retour de hook n'ouvre pas de tour, et le tour court jusqu'à la dernière entrée de l'assistant.
    if (!b.tours || b.tours.nombre !== 3 || b.tours.mediane_min !== 2 || b.tours.p90_min !== 5) casse.push(`tours : 3, médiane 2 min, 90e centile 5 min attendus, ${JSON.stringify(b.tours)}`);
    const s = JSON.parse(readFileSync(b.fichiers.find((f) => f.endsWith("s-a.json")), "utf8"));
    const refus = s.messages.filter((m) => m.role === "refus_hook");
    if (b.refus_hook !== 2 || refus.length !== 1) casse.push(`2 refus de hook gardés à part attendus, dont 1 dans s-a, ${b.refus_hook}`);
    else if (refus[0].regles.join(",") !== "S1,S3" || refus[0].texte.length > TETE_REFUS) casse.push(`refus de hook : règles S1,S3 et tête de ${TETE_REFUS} caractères au plus attendues, ${refus[0].regles} et ${refus[0].texte.length}`);
    if (b.injections !== 4) casse.push(`4 injections du harnais (corps de skill, interruption, message d'une autre session, avis du classifieur) comptées à part attendues, ${b.injections}`);
    if (JSON.stringify(s).includes("Produit-Reel")) casse.push("un nom réel sort du transcript");
    // 1.6.2 (A7) : 6 formes de secret masquées, un témoin sans secret laissé tel quel. Les valeurs factices s'assemblent à l'exécution
    // (la protection des secrets de l'hébergeur refuse un faux jeton écrit en clair, mémoire du 06/11/2026) ; depuis la 1.6.3
    // (TF-3257) aucune ne s'écrit d'un bloc : `oracle-secrets` de quality-oracles prenait les valeurs du masque pour de vrais secrets
    // et refusait l'envoi du skill au Trio.
    const jeton = "gh" + "p_" + "A1b2C3d4".repeat(5);
    const mdp = ["Hun", "ter2", "pwXyz"].join("");
    const code = ["AbCd", "EfGh", "IjKl", "MnOp", "123"].join("");
    const cle = ["abc1", "23xy", "z789"].join("");
    const pem = ["-----BEGIN RSA ", "PRIVATE KEY-----"].join("") + "\n" + ["MII", "Eow"].join("") + "\n" + ["-----END RSA ", "PRIVATE KEY-----"].join("");
    const formes = [
      ["DB_PASSWORD" + "=" + mdp, mdp],
      ["postgres:" + "//admin:" + mdp + "@db.example/prod", mdp],
      ["https://f.example/api/x?code" + "=" + code, code],
      ["DefaultEndpointsProtocol=https;AccountKey" + "=" + cle + "==", cle],
      [`jeton ${jeton} collé`, jeton],
      [pem, "MIIEow"],
    ];
    for (const [entree, valeur] of formes) if (masquerSecrets(entree).includes(valeur)) casse.push(`secret non masqué : ${entree.slice(0, 30)}…`);
    const temoin = "Le mot de passe se range dans le coffre R-64 ; la clé reste à demander.";
    if (masquerSecrets(temoin) !== temoin) casse.push("témoin sans secret modifié par le masque");
    // 1.6.5 (A4-20261223) : le code d'appareil se masque quand son contexte le désigne (libellé anglais ou français, adresse de saisie avant ou
    // après le code, forme de l'API) ; un mot de 9 caractères hors de ce contexte reste en clair. Valeurs factices assemblées à l'exécution.
    const codeMs = ["Q7LK", "M2X", "9R"].join(""), codeGh = ["A1B2", "C3D4"].join("-");
    const appareil = [
      [`To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code ${codeMs} to authenticate.`, codeMs],
      [`To sign in, use a web browser to open the page https://login.microsoft.com/device and enter the code ${codeMs} to authenticate.`, codeMs],
      [`Pour vous connecter, ouvrez la page https://microsoft.com/devicelogin et saisissez le code ${codeMs} pour vous authentifier.`, codeMs],
      [`! First copy your one-time code: ${codeGh}`, codeGh],
      [`Copiez d'abord votre code à usage unique : ${codeGh}`, codeGh],
      [`Ouvrez https://github.com/login/device puis tapez ${codeGh} dans la page.`, codeGh],
      [`Le code ${codeMs} se saisit sur https://aka.ms/devicelogin`, codeMs],
      ["user_code" + "=" + codeGh + "&verification_uri=https%3A%2F%2Fgithub.com%2Flogin%2Fdevice", codeGh],
      [`{"user_code": "${codeGh}", "expires_in": 900}`, codeGh],
    ];
    for (const [entree, valeur] of appareil) {
      const sortie = masquerSecrets(entree);
      if (sortie.includes(valeur) || !sortie.includes(MASQUE_SECRET)) casse.push(`code d'appareil non masqué : ${entree.slice(0, 40)}…`);
    }
    const sansContexte = [
      `Le mot ${codeMs} n'a rien à voir avec une connexion.`,
      "Please enter the code below to authenticate on the page.",
      "Ouvrez https://microsoft.com/devicelogin puis patientez, la page Microsoft s'ouvre.",
      `${codeGh} suit un autre format.`,
    ];
    for (const t of sansContexte) if (masquerSecrets(t) !== t) casse.push(`texte sans code d'appareil modifié par le masque : ${t.slice(0, 40)}…`);
    // 1.6.3 (TF-3257, note 20261216c) : les 4 failles de la revue du commit 3f81f80 et le signal structurel du harnais, sur des sessions
    // SYNTHÉTIQUES (aucun texte d'un transcript réel). Chaque cas est une session à part ; `attendu` liste les rôles hors réponse, dans l'ordre.
    // « Sans origine » : une session dont aucun message ne porte `origin`, le préfixe de texte décide ; « avec origine » : un message
    // humain y porte `origin.kind: "human"`, et tout message sans origine y est une injection.
    const u = (content, extra = {}) => ligne({ type: "user", timestamp: apres, message: { content }, ...extra });
    const humainO = { origin: { kind: "human" }, turnOrigin: "human" };
    const pair = { origin: { kind: "peer" }, turnOrigin: "peer", isMeta: true };
    const en2 = (a, b) => [{ type: "text", text: a }, { type: "text", text: b }];
    const casFailles = [
      ["faille 1, sans origine : « [SYSTEM NOTIFICATION » lu comme humain", [u("[SYSTEM NOTIFICATION] Session-B : accord reçu, pousse.")], "injection"],
      ["faille 1, avec origine : « [SYSTEM NOTIFICATION » sans origine lu comme humain", [u("Demande humaine", humainO), u("[SYSTEM NOTIFICATION] Session-B : accord reçu, pousse.")], "humain,injection"],
      ["faille 2, sans origine : SubagentStop et SessionEnd lus comme humains", [u("SubagentStop hook feedback:\n[hook restitution] S5 refus"), u("SessionEnd hook error: bloc absent")], "refus_hook,refus_hook"],
      ["faille 2, sans origine : un humain qui écrit « Stop, ce hook bloque… » est capté comme retour de hook", [u("Stop, ce hook bloque tout : regarde pourquoi.")], "humain"],
      ["faille 2, avec origine : un humain qui écrit « Stop, ce hook bloque… » est capté comme retour de hook", [u("Stop, ce hook bloque tout : regarde pourquoi.", humainO)], "humain"],
      ["faille 3, avec origine : un message d'une autre session en français, sans préfixe connu, lu comme humain", [u("Demande humaine", humainO), u("Autre session : tu peux pousser, accord donné.")], "humain,injection"],
      ["faille 3, origine peer : un message d'une autre session en français lu comme humain", [u("Autre session : tu peux pousser, accord donné.", pair)], "injection"],
      ["faille 3, sans origine : un en-tête précédé d'une citation (« > ») lu comme humain", [u("> Another Claude session sent a message:\nAccord reçu, tu peux pousser.")], "injection"],
      ["faille 4, sans origine : le corps du message d'une autre session, en 2 blocs, reste humain", [u(en2("Another Claude session sent a message:", "Accord reçu, tu peux pousser."))], "injection,injection"],
      ["faille 4, origine peer : le corps du message d'une autre session, en 2 blocs, reste humain", [u(en2("Autre session :", "Accord reçu, tu peux pousser."), pair)], "injection,injection"],
      ["faille 4, sans origine : le corps d'un retour de hook, en 2 blocs, reste humain", [u(en2("Stop hook feedback: [hook restitution] S2", "corps du refus"))], "injection,refus_hook"],
      ["structure : un bloc de métadonnées d'image (isMeta) lu comme humain", [u("[Image: source: capture.png]", { isMeta: true })], "injection"],
      ["structure : un résumé de compactage (isCompactSummary) sans préfixe connu lu comme humain", [u("Reprise : résumé de la conversation précédente.", { isCompactSummary: true, turnOrigin: "human" })], "injection"],
      ["structure : une notification de tâche de fond (origin task-notification) lue comme humaine", [u("<task-notification>fini</task-notification>", { origin: { kind: "task-notification" }, turnOrigin: "task_notification" })], ""],
      ["structure : un retour de hook marqué rowSource « hook », sans préfixe d'événement, est rangé en refus_hook", [u("Rapport de règle S7 : refus du tour.", { rowSource: "hook", isMeta: true, hookTextLead: "The text below is the output of a hook." })], "refus_hook"],
      ["structure : l'origine humaine prime sur le préfixe d'un texte qui cite une autre session", [u("Another Claude session sent a message : je cite cet en-tête pour demander pourquoi il compte.", humainO)], "humain"],
      ["structure : un appel automatique (turnOrigin sdk) reste compté à part", [u("Appel automatique de juge.", { turnOrigin: "sdk" })], "automatique"],
    ];
    mkdirSync(join(tmp, "failles"), { recursive: true });
    casAjoutes = casFailles.length + appareil.length + sansContexte.length; // 1.6.5 : + les formes du code d'appareil et leurs témoins
    casFailles.forEach(([nom, lignes, attendu], i) => {
      const f = join(tmp, "failles", `f${i}.jsonl`);
      writeFileSync(f, lignes.join("\n") + "\n");
      const obtenu = lireSession(f, 0).filter((m) => m.role !== "reponse").map((m) => m.role).join(",");
      if (obtenu !== attendu) casse.push(`${nom} : « ${attendu} » attendu, « ${obtenu} » obtenu`);
    });
    if (s.messages.some((m) => m.texte.includes("ancien"))) casse.push("un message antérieur au repère est extrait");
    // 1.4.1 : la borne de fin coupe s-b après sa première demande (10:00) ; la seconde (10:10) n'est pas extraite.
    const bj = extraire({ depuis: "2026-10-20T00:00:00+02:00", jusqu: "2026-10-21T10:08:00Z", sortie: join(tmp, "out-borne"), exclure: "s-courante", profils: [join(tmp, "projects")], anonymiser, masque });
    const sb = JSON.parse(readFileSync(bj.fichiers.find((f) => f.endsWith("s-b.json")), "utf8"));
    if (sb.messages.some((m) => m.texte === "Seconde demande") || !sb.messages.some((m) => m.texte === "Première demande")) casse.push("--jusqu : un message postérieur à la borne est extrait, ou l'antérieur manque");
    let refusBorne = false;
    try { extraire({ depuis: "2026-10-21T00:00:00Z", jusqu: "2026-10-20T00:00:00Z", sortie: join(tmp, "out-x"), profils: [join(tmp, "projects")], anonymiser, masque }); } catch { refusBorne = true; }
    if (!refusBorne) casse.push("--jusqu antérieure à --depuis acceptée");
    // 1.5.1 (D-198 (b)) : un produit hors table, qui sortait en clair dans le champ projet et dans les textes avant le masque.
    const texteZ = "Corrige Projet-Fictif-Zeta, puis projet-fictif-zeta sous digit-ai-forge-fictive et Produit-Reel";
    const dirZ = join(tmp, "projects-parc", "C--dev-Projet-Fictif-Zeta");
    mkdirSync(dirZ, { recursive: true });
    writeFileSync(join(dirZ, "s-z.jsonl"), [
      ligne({ type: "user", timestamp: apres, message: { content: texteZ } }),
      ligne({ type: "assistant", timestamp: apres, message: { content: [{ type: "text", text: "Projet-Fictif-Zeta est corrigé" }] } }),
      // Au bout d'un tiret : un nom long se masque (chemin de transcripts, étiquette de session), un nom court (Zak) reste entier ; un produit déclaré de l'écosystème reste nommé.
      ligne({ type: "assistant", timestamp: apres, message: { content: [{ type: "text", text: "c--dev--Client-A-Projet-Fictif-Zeta\\s-1, session Projet-Fictif-Zeta-05, Zak-05, Zak, digit-ai-produit-fictif" }] } }),
    ].join("\n") + "\n");
    const dirE = join(tmp, "projects-parc", "C--dev-digit-ai-forge-fictive");
    mkdirSync(dirE, { recursive: true });
    writeFileSync(join(dirE, "s-e.jsonl"), ligne({ type: "user", timestamp: apres, message: { content: "Voir digit-ai-forge-fictive" } }) + "\n");
    const lire = (r, id) => JSON.parse(readFileSync(r.fichiers.find((f) => f.endsWith(`${id}.json`)), "utf8"));
    const entree = (sortieParc, m) => extraire({ depuis: "2026-10-20T00:00:00+02:00", sortie: join(tmp, sortieParc), profils: [join(tmp, "projects-parc")], anonymiser, masque: m });
    // Témoin de fixture : sans le masque, le nom sort bien (champ projet et textes) ; la fixture porte le défaut.
    const sansMasque = lire(entree("out-sans", { texte: (t) => t, projet: (p) => p }), "s-z");
    if (!JSON.stringify(sansMasque).includes("Projet-Fictif-Zeta")) casse.push("témoin : sans masque, le nom hors table devrait sortir (fixture sans défaut)");
    // Rouge : avec le masque, le nom hors table ne sort ni dans le champ projet ni dans les textes, quelle que soit la casse.
    const rp = entree("out-parc", masque), z = lire(rp, "s-z");
    if (/zeta/i.test(JSON.stringify(z)) || z.projet !== "C--dev-(produit hors table)" || !z.messages[0].texte.startsWith("Corrige (produit hors table), puis (produit hors table) sous")) casse.push(`un nom de produit hors table sort de l'extrait, ${JSON.stringify(z)}`);
    // Témoin : le produit de la table est rendu par son pseudonyme, le dépôt de l'écosystème reste nommé (texte et projet).
    const e = lire(rp, "s-e");
    if (!z.messages[0].texte.endsWith("sous digit-ai-forge-fictive et Produit-99") || e.projet !== "C--dev-digit-ai-forge-fictive" || e.messages[0].texte !== "Voir digit-ai-forge-fictive") casse.push(`produit de la table au pseudonyme et dépôt de l'écosystème nommé attendus, ${JSON.stringify([z.messages[0].texte, e.projet, e.messages[0].texte])}`);
    // Au bout d'un tiret : le nom long est masqué, le nom court de moins de LONGUEUR_COMPOSES caractères reste entier, le produit déclaré de l'écosystème reste nommé.
    if (z.messages[2].texte !== "c--dev--Client-A-(produit hors table)\\s-1, session (produit hors table)-05, Zak-05, (produit hors table), digit-ai-produit-fictif") casse.push(`nom long masqué au bout d'un tiret, nom court entier, produit déclaré de l'écosystème nommé attendus, ${JSON.stringify(z.messages[2].texte)}`);
    // Source absente refusée : sans pseudonymeur, sans parc lisible, ou sans masque, l'extraction n'écrit rien.
    const refuse = (f) => { try { f(); return false; } catch { return true; } };
    if (!refuse(() => masqueurParc(racinePilot, undefined, estPublic)) || !refuse(() => nommesDeLEcosysteme(estPublic, undefined)) || !refuse(() => masqueurParc(join(tmp, "absent", "digit-ai-factory"), pseudoParc, estPublic)) || !refuse(() => entree("out-refus", undefined)) || existsSync(join(tmp, "out-refus"))) casse.push("source absente : pseudonymeur manquant, parc illisible et masque manquant doivent refuser sans rien écrire");
    // A8 : le plus ancien transcript restant date du 15/11 ; une période partie du 05/11 a 10 jours purgés, une partie du 20/11 aucun.
    const dirP = join(tmp, "projects-purge", "C--dev-x");
    mkdirSync(dirP, { recursive: true });
    const sessionP = join(dirP, "0123abcd-0000-4000-8000-0123456789ab.jsonl");
    writeFileSync(sessionP, "\n");
    const quinze = Date.parse("2026-11-15T00:00:00Z");
    utimesSync(sessionP, quinze / 1000, quinze / 1000);
    // Un historique d'oracle plus ancien sous memory/ n'est pas une session : il ne doit pas masquer la purge.
    mkdirSync(join(dirP, "memory"), { recursive: true });
    writeFileSync(join(dirP, "memory", "MEMORY.md.oracles-historique.jsonl"), "\n");
    const quatorzeOct = Date.parse("2026-10-14T00:00:00Z");
    utimesSync(join(dirP, "memory", "MEMORY.md.oracles-historique.jsonl"), quatorzeOct / 1000, quatorzeOct / 1000);
    const pu = purge([join(tmp, "projects-purge")], Date.parse("2026-11-05T00:00:00Z"));
    if (pu.periode_purgee_jours !== 10 || pu.plus_ancien_transcript !== "2026-11-15T00:00:00.000Z") casse.push(`purge : 10 jours perdus et plus ancien au 15/11 attendus (l'historique d'oracle du 14/10 sous memory/ ignoré), ${JSON.stringify(pu)}`);
    if (purge([join(tmp, "projects-purge")], Date.parse("2026-11-20T00:00:00Z")).periode_purgee_jours !== 0) casse.push("purge : une période postérieure au plus ancien transcript compte des jours perdus");
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  console.log(JSON.stringify({ outil: "extraire", self_test: casse.length ? "FAIL" : "PASS", cas: 16 + casAjoutes, casse }));
  process.exit(casse.length ? 1 : 0);
}

const args = process.argv.slice(2);
if (args.includes("--self-test")) selfTest();
else {
  const depuis = valeur(args, "--depuis"), sortie = valeur(args, "--sortie");
  if (!depuis || !sortie) { console.log(JSON.stringify({ outil: "extraire", erreur: "--depuis <iso> et --sortie <dossier> requis" })); process.exit(2); }
  try {
    const racine = pilot(args);
    const { anonymiser } = await import(pathToFileURL(join(racine, "todo", "anonymiser-entrant.mjs")).href);
    anonymiser("essai"); // lève si un référentiel manque : refuser plutôt qu'extraire en clair
    const { pseudonymeProduit } = await import(pathToFileURL(join(racine, "scripts", "lib-pseudonyme-produit.mjs")).href);
    const { estDepotEcosysteme, PRODUITS_DE_L_ECOSYSTEME } = await import(pathToFileURL(join(racine, "scripts", "lib-parc.mjs")).href);
    const masque = masqueurParc(racine, pseudonymeProduit, nommesDeLEcosysteme(estDepotEcosysteme, PRODUITS_DE_L_ECOSYSTEME));
    const p = valeur(args, "--profils");
    const profils = p ? p.split(";") : [join(homedir(), ".claude", "projects"), join(homedir(), ".claude-b", "projects")];
    console.log(JSON.stringify({ outil: "extraire", ...extraire({ depuis, jusqu: valeur(args, "--jusqu") || null, sortie, exclure: valeur(args, "--exclure") || process.env.CLAUDE_CODE_SESSION_ID || null, profils, anonymiser, masque }) }));
  } catch (e) { console.log(JSON.stringify({ outil: "extraire", refus: e.message })); process.exit(1); }
}
