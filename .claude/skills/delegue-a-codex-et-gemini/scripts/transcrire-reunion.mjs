#!/usr/bin/env node
/**
 * transcrire-reunion.mjs — la chaîne enregistrement → transcript horodaté d'une réunion (TF-3184) : découpe du MP3 en tranches
 * coupées sur un en-tête de trame (decouper.py), transcription de chaque tranche par le geste `transcrire` d'agent-tiers.mjs
 * (appelé, jamais recopié), puis assemblage en Markdown (assembler.py), la réunion identifiée en tête : date, titre,
 * participants déclarés, contexte.
 *
 * Le fait (TF-3184) : chez un produit, 3 dossiers datés portaient chacun une copie des scripts de découpe et d'assemblage et un
 * lanceur shell recopié ; le 10/12/2026, 9 tranches sur 23 sont parties avec le contexte d'un AUTRE client, resté écrit en dur
 * dans le lanceur. D'où, par construction :
 * - le contexte de la réunion est un argument obligatoire (--contexte ou --fichier-contexte) : sans lui, refus d'usage, code 2,
 *   et rien n'est découpé ;
 * - il est écrit avec chaque tranche, dans son dossier (contexte.txt), au moment où le transcript de la tranche est retenu ;
 * - l'assemblage vérifie que toutes les tranches transcrites portent ce même contexte ; sinon il refuse (code 1), nomme les
 *   tranches divergentes et n'écrit rien. La même garde joue avant toute transcription quand un dossier de travail est repris.
 *
 * Usage :
 *   node transcrire-reunion.mjs --audio <enregistrement.mp3> --travail <dossier hors dépôt> --transcript <sortie.md>
 *        (--contexte "<texte>" | --fichier-contexte <f.txt>) --titre "<titre>" --date AAAA-MM-JJ
 *        [--debut HH:MM[:SS]] [--participants "A ; B"] [--source "<texte>"] [--tranche-s 1125]
 *        [--parallele <1 à 3>] [--chevauchement-s <0 à 15>]
 *        [--refaire | --refaire-tranches 2,5] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <res.json>] [--aide]
 *   Options (T20, campagne trio-1.13) : une option inconnue, un argument isolé ou une option à valeur sans valeur est refusé en code 2,
 *     avant toute lecture ; une faute de frappe ne lance donc plus la chaîne sans l'option voulue. `--aide` rend cet usage.
 *   --participants : séparés par des points-virgules, ou par des virgules s'il n'y a aucun point-virgule.
 *   --travail : hors de tout dépôt git (le lanceur refuse un dossier jetable sous un dépôt) ; une tranche par sous-dossier tNN,
 *     plus index.json (découpe), reunion.json (identification) et resultats/tNN.json (sortie du lanceur, tranche par tranche).
 *     Chaque essai de transcription d'une tranche écrit SES fichiers (essai-K.transcript.json, essai-K.contexte.txt, resultats/
 *     tNN.essai-K.json) et une ligne d'essais.jsonl ; il n'est PROMU à la place du transcript actif (transcript.json, contexte.txt,
 *     provenance.json, resultats/tNN.json) qu'après un verdict PASS ou PARTIEL du lanceur (T7). Un essai en FAIL laisse le transcript
 *     acquis intact (le FAIL se dit, le transcript acquis reste assemblé) et garde son fichier sous transcript-fail.json.
 *     reunion.json s'écrit après la garde des contextes, jamais avant : une reprise sous le contexte d'un autre client n'altère rien.
 * Reprise : un dossier de travail déjà découpé du même audio est repris ; une tranche déjà transcrite (PASS ou PARTIEL) n'est pas
 *   refaite, sauf --refaire (toutes) ou --refaire-tranches (celles nommées), retranscrites sous le contexte de cet appel.
 *   Provenance (T24) : chaque transcript retenu porte sa provenance (empreintes de la tranche et du contexte normalisé, modèle
 *   demandé, version du contrat de la chaîne). Elle est vérifiée avant toute reprise. Un contexte différent de celui de l'appel (dans
 *   provenance.json ou contexte.txt) n'est jamais refait en silence : la garde TF-3184 arrête TOUT (code 1, tranches nommées, rien d'écrit,
 *   remède --refaire-tranches). Les autres écarts (autre --modele, autre version du contrat, autre tranche) font refaire la tranche
 *   concernée, dite dans tranches[].refaite_pour. Une tranche sans provenance.json mais au contexte.txt égal au contexte de l'appel
 *   (dossier antérieur au lot) est reprise sans relance ; sans les deux, elle est refaite.
 *   decouper.py réutilise aussi les tranches dont le fichier est intact (empreinte par tranche dans index.json) au lieu de tout réécrire.
 * Parallèle (T24) : --parallele <N> (défaut 1, au plus 3) lance au plus N transcriptions à la fois, chacune par un lancement
 *   asynchrone ; l'ordre des tranches est conservé dans la sortie et à l'assemblage. LE GAIN DE TEMPS N'EST PAS MESURÉ sur le quota
 *   réel de l'abonnement : aucune durée n'est promise, et le défaut reste 1. Mesurer d'abord sur 2 tranches avant d'en lancer 31.
 * Chevauchement (T24) : --chevauchement-s <s> (défaut 0, au plus 15, et au plus la moitié de --tranche-s) fait commencer chaque
 *   tranche après la première <s> secondes avant la fin de la précédente ; l'assemblage ne garde chaque tour de la zone recouverte
 *   que d'une des deux tranches (assembler.py). Il suit la découpe : changer cette valeur sur un dossier repris est un refus.
 * Sorties (T27) : stdout, --sortie et les messages d'erreur ne recopient ni le titre, ni les participants, ni le contexte : ils
 *   rendent l'empreinte courte du contexte (12 caractères du sha256 du texte normalisé) et les numéros de tranche.
 * Recette (simulation du geste transcrire) : comme la recette du lanceur, AGENT_TIERS_AGY_JS désigne un script JS qui tient lieu
 *   d'agy.exe, sur un poste factice (USERPROFILE et LOCALAPPDATA vers des dossiers jetables) ; aucun agent réel n'est lancé.
 *   AGENT_TIERS_PYTHON choisit l'interpréteur Python (défaut : python).
 * Sortie : JSON {verdict, reunion {date, debut, contexte_empreinte}, transcript, decoupe, tranches:[{tranche, verdict, duree_s, reprise,
 *   essai, motif}], assemblage}
 * Exit : 0 PASS (toutes les tranches PASS, transcript écrit), ou ABSENT (Antigravity non configuré : rien n'est transcrit, ce
 *          n'est pas une erreur, Claude n'écoute pas un audio et le dit)
 *        · 1 FAIL (contextes divergents, aucune trame MPEG lisible, aucune tranche transcrite, assemblage impossible)
 *        · 2 REFUS d'usage (argument manquant, inconnu ou sans valeur, contexte absent, dossier sous un dépôt ou déjà découpé
 *          autrement, refus du lanceur)
 *        · 3 prérequis absent (Python 3 introuvable)
 *        · 4 PARTIEL (transcript écrit, une tranche au moins PARTIEL ou non transcrite, un essai de relance en FAIL, un tour ou un
 *          repère écarté à l'assemblage : Claude le juge avant usage)
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, statSync, rmSync, renameSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const LANCEUR = join(ICI, "agent-tiers.mjs");
const DECOUPER = join(ICI, "decouper.py");
const ASSEMBLER = join(ICI, "assembler.py");
const PYTHON = process.env.AGENT_TIERS_PYTHON || "python";
// Le geste transcrire est mesuré sur 18 min 45 s (05/12/2026) ; la section Transcrire du skill borne une tranche à 20 minutes.
const TRANCHE_DEFAUT_S = 1125;
const TRANCHE_MAX_S = 1200;
const CHEVAUCHEMENT_MAX_S = 15;
const PARALLELE_MAX = 3;
// Version du contrat de provenance de la chaîne : à changer quand le format d'un transcript retenu ou ce que la provenance vérifie change.
const CONTRAT = 2;

const args = process.argv.slice(2);
const present = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const sortieJson = opt("--sortie");

function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste: "transcrire-reunion", ...corps }, null, 1) + "\n";
  if (sortieJson) writeFileSync(sortieJson, s);
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message) => fin("REFUS", { message }, 2);
// trimStart retire aussi une marque d'ordre d'octets de tête : U+FEFF est un blanc pour JavaScript (TF-2826 : aucun invisible littéral ici).
const lireJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8").trimStart()); } catch { return null; } };
// T24 et T27 : une empreinte sha256 (hex) d'un texte UTF-8 ou d'un contenu binaire. Le même calcul que assembler.py (empreinte_contexte).
const sha256 = (contenu) => createHash("sha256").update(contenu).digest("hex");

const AIDE = `transcrire-reunion.mjs : enregistrement MP3 de réunion -> transcript Markdown horodaté (découpe, geste transcrire, assemblage).

Usage :
  node transcrire-reunion.mjs --audio <enregistrement.mp3> --travail <dossier hors dépôt> --transcript <sortie.md>
       (--contexte "<texte>" | --fichier-contexte <f.txt>) --titre "<titre>" --date AAAA-MM-JJ
       [--debut HH:MM[:SS]] [--participants "A ; B"] [--source "<texte>"] [--tranche-s 1125]
       [--parallele <1 à 3>] [--chevauchement-s <0 à 15>]
       [--refaire | --refaire-tranches 2,5] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <res.json>] [--aide]

Le contexte est obligatoire. Une option inconnue, un argument isolé ou une option sans valeur est refusé en code 2.
--parallele : au plus 3 transcriptions à la fois, ordre des tranches conservé ; défaut 1. Le gain de temps n'est PAS mesuré sur le
  quota réel de l'abonnement : mesurer sur 2 tranches avant d'en lancer plusieurs dizaines.
--chevauchement-s : recouvre chaque tranche sur la fin de la précédente ; l'assemblage ne garde chaque tour de la zone que d'une tranche.
Les sorties ne recopient ni titre, ni participants, ni contexte : une empreinte courte du contexte et les numéros de tranche.
Reprise : un contexte différent de celui de l'appel arrête tout (code 1, --refaire-tranches pour le lever) ; un autre modèle, contrat ou tranche refait la tranche.
Exit : 0 PASS ou ABSENT · 1 FAIL · 2 refus d'usage · 3 prérequis absent (Python 3) · 4 PARTIEL.
`;
if (present("--aide")) { process.stdout.write(AIDE); process.exit(0); }

// 0. T20 : les options se contrôlent d'abord. Une option à valeur doit en avoir une ; un mot isolé n'est la valeur d'aucune option.
const OPTIONS_VALEUR = ["--audio", "--travail", "--transcript", "--contexte", "--fichier-contexte", "--titre", "--date", "--debut", "--participants",
  "--source", "--tranche-s", "--parallele", "--chevauchement-s", "--refaire-tranches", "--delai", "--modele", "--effort", "--sortie"];
const OPTIONS_DRAPEAU = ["--refaire", "--aide"];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (OPTIONS_DRAPEAU.includes(a)) continue;
  if (OPTIONS_VALEUR.includes(a)) {
    if (i + 1 >= args.length || args[i + 1].startsWith("--")) refus(`${a} attend une valeur (usage : --aide)`);
    i++;
    continue;
  }
  // Un mot isolé n'est jamais recopié : il peut être le morceau d'un contexte ou d'un titre mal guillemeté (T27).
  refus(a.startsWith("--") ? `option inconnue : ${a} (usage : --aide)` : `argument isolé n° ${i + 1} : aucune option ne l'attend (un texte à plusieurs mots se met entre guillemets ; usage : --aide)`);
}

// 1. Le contexte d'abord : sans lui, rien ne part, rien n'est même découpé.
if (present("--contexte") && present("--fichier-contexte")) refus("--contexte et --fichier-contexte s'excluent : un seul contexte par réunion");
let contexte = opt("--contexte");
if (present("--fichier-contexte")) {
  const f = opt("--fichier-contexte");
  if (!f || !existsSync(f) || !statSync(f).isFile()) refus(`--fichier-contexte : fichier absent : ${f || "(aucun chemin)"}`);
  contexte = readFileSync(f, "utf8");
}
contexte = (contexte || "").replace(/\r\n/g, "\n").trim();   // trim retire aussi la marque d'ordre d'octets d'un fichier de contexte
if (!contexte) {
  refus("contexte de la réunion obligatoire : --contexte \"<texte>\" ou --fichier-contexte <f.txt> (qui parle, pour quel client, de quoi). "
    + "Sans lui, aucune tranche ne part : le 10/12/2026, 9 tranches sur 23 sont parties avec le contexte d'un autre client, resté écrit en dur "
    + "dans un lanceur recopié (TF-3184).");
}
const contexteSha = sha256(contexte);              // la provenance d'une tranche
const contexteEmpreinte = contexteSha.slice(0, 12);   // ce que les sorties disent du contexte (T27)

// 2. Les autres arguments.
const audioArg = opt("--audio");
if (!audioArg) refus("--audio attendu : l'enregistrement MP3 de la réunion");
const audio = resolve(audioArg);
if (!existsSync(audio) || !statSync(audio).isFile()) refus(`--audio : fichier absent : ${audio}`);
const travailArg = opt("--travail");
if (!travailArg) refus("--travail attendu : un dossier de travail hors de tout dépôt git (une tranche par sous-dossier)");
const travail = resolve(travailArg);
for (let d = travail; ; d = dirname(d)) {
  if (existsSync(join(d, ".git"))) refus(`--travail sous un dépôt git (${d}) : le lanceur refuse un dossier jetable sous un dépôt ; choisir un dossier hors dépôt`);
  if (dirname(d) === d) break;
}
const transcriptArg = opt("--transcript");
if (!transcriptArg || !/\.md$/i.test(transcriptArg)) refus("--transcript attendu : le fichier Markdown à écrire (.md)");
const transcript = resolve(transcriptArg);
const titre = (opt("--titre") || "").trim();
if (!titre) refus("--titre attendu : le titre de la réunion, écrit en tête du transcript");
const date = opt("--date") || "";
const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
const dateValide = jour && (() => { const d = new Date(Date.UTC(+jour[1], +jour[2] - 1, +jour[3])); return d.getUTCFullYear() === +jour[1] && d.getUTCMonth() === +jour[2] - 1 && d.getUTCDate() === +jour[3]; })();
if (!dateValide) refus("--date attendue : AAAA-MM-JJ, le jour de la réunion");
let debut = null;
if (present("--debut")) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(opt("--debut") || "");
  if (!m || +m[1] > 23 || +m[2] > 59 || +(m[3] || 0) > 59) refus("--debut : HH:MM ou HH:MM:SS, l'heure du début de l'enregistrement");
  debut = `${m[1].padStart(2, "0")}:${m[2]}:${m[3] || "00"}`;
}
const brutParticipants = opt("--participants") || "";
const participants = brutParticipants.split(brutParticipants.includes(";") ? ";" : ",").map((s) => s.trim()).filter(Boolean);
const trancheS = present("--tranche-s") ? Number(opt("--tranche-s")) : TRANCHE_DEFAUT_S;
if (!(trancheS >= 10 && trancheS <= TRANCHE_MAX_S)) refus(`--tranche-s : entre 10 et ${TRANCHE_MAX_S} secondes (le geste transcrire est mesuré sur 18 min 45 s, borné à 20 minutes)`);
const parallele = present("--parallele") ? (/^[0-9]+$/.test(opt("--parallele") || "") ? Number(opt("--parallele")) : 0) : 1;
if (!(parallele >= 1 && parallele <= PARALLELE_MAX)) refus(`--parallele : un entier de 1 à ${PARALLELE_MAX} (défaut 1 ; le gain de temps n'est pas mesuré sur le quota réel)`);
const chevauchement = present("--chevauchement-s") ? (/^[0-9]+(\.[0-9]+)?$/.test(opt("--chevauchement-s") || "") ? Number(opt("--chevauchement-s")) : -1) : 0;
if (!(chevauchement >= 0 && chevauchement <= CHEVAUCHEMENT_MAX_S && chevauchement <= trancheS / 2)) refus(`--chevauchement-s : entre 0 et ${CHEVAUCHEMENT_MAX_S} secondes, et au plus la moitié de --tranche-s (défaut 0)`);
const refaireTout = present("--refaire");
const refaireListe = (opt("--refaire-tranches") || "").split(",").map((s) => s.trim()).filter(Boolean).map(Number);
if (present("--refaire-tranches") && (!refaireListe.length || refaireListe.some((n) => !Number.isInteger(n) || n < 1))) refus("--refaire-tranches : des numéros de tranche séparés par des virgules (2,5)");
const modeleDemande = opt("--modele");   // le modèle demandé à cet appel (null : celui du lanceur) ; fait partie de la provenance

// 3. Prérequis : Python 3 pour la découpe et l'assemblage.
const essai = spawnSync(PYTHON, ["-I", "-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
if (essai.status !== 0 || String(essai.stdout).trim() !== "3") {
  fin("PREREQUIS_ABSENT", { message: `Python 3 introuvable (${PYTHON}) : la découpe et l'assemblage sont des scripts Python du skill ; AGENT_TIERS_PYTHON désigne l'interpréteur` }, 3);
}
const python = (script, a) => {
  const r = spawnSync(PYTHON, ["-I", script, ...a], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, maxBuffer: 16 * 1024 * 1024 });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j: j || {}, stderr: (r.stderr || "").slice(-1500) };
};

// 4. Découpe (refaite à l'identique sur un dossier repris du même audio ; refusée sur un dossier découpé autrement).
mkdirSync(travail, { recursive: true });
const dec = python(DECOUPER, ["--audio", audio, "--travail", travail, "--tranche-s", String(trancheS), "--chevauchement-s", String(chevauchement)]);
if (dec.code === 2) refus(`découpe refusée : ${dec.j.message || dec.stderr}`);
if (dec.code !== 0) fin("FAIL", { motif: `découpe impossible (code ${dec.code}) : ${dec.j.message || dec.stderr}` }, 1);
const index = lireJson(join(travail, "index.json"));
const decoupe = { tranches: index.tranches.length, duree_s: index.duree_s, tranche_s: index.tranche_s, chevauchement_s: index.chevauchement_s ?? 0, format: index.format,
  reprise: dec.j.reprise === true, ...(dec.j.reprise === true ? { reutilisees: dec.j.reutilisees, reecrites: dec.j.reecrites } : {}) };

// 5. Identification de la réunion. Elle s'écrit d'abord en CANDIDATE : la garde des contextes la lit, et elle ne devient reunion.json
//    qu'après la garde (T7). Une reprise lancée avec le contexte d'un autre client échoue sans avoir altéré le reunion.json acquis.
const reunion = { titre, date, debut, participants, source: opt("--source") || null, contexte, audio: index.audio.nom, duree_s: index.duree_s };
const candidate = join(travail, "reunion.candidate.json");
writeFileSync(candidate, JSON.stringify(reunion, null, 1) + "\n");
// T27 : ce que les sorties disent de la réunion : sa date, son début et l'empreinte du contexte, jamais le titre, les participants ni le contexte.
const resumeReunion = { date, debut, contexte_empreinte: contexteEmpreinte };

// 6. Plan : une tranche déjà transcrite est reprise, sauf demande de la refaire ou provenance qui diffère (T24).
mkdirSync(join(travail, "resultats"), { recursive: true });
/** Le contexte d'un transcript acquis diffère-t-il de celui de cet appel ? (provenance.json ou contexte.txt). Ce n'est JAMAIS une raison de
 *  refaire la tranche : la garde des contextes (TF-3184) refuse alors tout, code 1, et le remède est --refaire-tranches. */
const contexteDiffere = (t) => {
  const p = lireJson(join(travail, t.dossier, "provenance.json"));
  if (p && typeof p.contexte_empreinte === "string" && p.contexte_empreinte !== contexteSha) return true;
  const f = join(travail, t.dossier, "contexte.txt");
  return existsSync(f) && readFileSync(f, "utf8").replace(/\r\n/g, "\n").trim() !== contexte;
};
/** Ce qui fait refaire d'elle-même un transcript acquis (hors contexte) : sa provenance absente avec aucun contexte.txt pour en tenir lieu, ou
 *  une provenance dont le contrat, la tranche ou le modèle demandé diffèrent de cet appel. null : elle concorde. Une provenance absente avec un
 *  contexte.txt (dossier antérieur au lot) ne refait rien : la garde juge ce contexte, sans coût de quota. */
const ecartProvenance = (t) => {
  const p = lireJson(join(travail, t.dossier, "provenance.json"));
  if (!p) return existsSync(join(travail, t.dossier, "contexte.txt")) ? null : "provenance et contexte.txt absents (transcript acquis sans trace de ce qui l'a produit)";
  if (p.contrat !== CONTRAT) return "version du contrat de la chaîne différente";
  if (p.tranche_empreinte !== (t.empreinte || sha256(readFileSync(join(travail, t.dossier, t.fichier))))) return "tranche différente de celle qui a été transcrite";
  if ((p.modele_demande ?? null) !== (modeleDemande ?? null)) return "modèle demandé différent";
  return null;
};
const plan = index.tranches.map((t) => {
  const ancien = lireJson(join(travail, "resultats", `${t.dossier}.json`));
  const aRefaire = refaireTout || refaireListe.includes(t.tranche);
  const acquis = Boolean(ancien && ["PASS", "PARTIEL"].includes(ancien.verdict) && existsSync(join(travail, t.dossier, "transcript.json")));
  const ecart = acquis && !aRefaire && !contexteDiffere(t) ? ecartProvenance(t) : null;
  return { t, reprise: acquis && !aRefaire && !ecart, ancien, acquis, refaitePour: ecart };
});
const inconnues = refaireListe.filter((n) => !index.tranches.some((t) => t.tranche === n));
if (inconnues.length) { rmSync(candidate, { force: true }); refus(`--refaire-tranches : tranche(s) inconnue(s) de la découpe (${inconnues.join(", ")} ; ${index.tranches.length} tranche(s))`); }

// 7. Garde des contextes avant toute transcription : une tranche reprise doit porter le contexte de cet appel.
const aTranscrire = plan.filter((p) => !p.reprise).map((p) => p.t.tranche);
const garde = python(ASSEMBLER, ["--travail", travail, "--reunion", candidate, "--verifier-contextes", "--ignorer", aTranscrire.join(",")]);
if (garde.code !== 0) rmSync(candidate, { force: true });
if (garde.code === 1) fin("FAIL", { reunion: resumeReunion, decoupe, motif: garde.j.motif, tranches_divergentes: garde.j.tranches_divergentes, transcript_ecrit: false }, 1);
if (garde.code !== 0) fin("FAIL", { reunion: resumeReunion, decoupe, motif: `garde des contextes injouable (code ${garde.code}) : ${garde.j.message || garde.stderr}` }, 1);
renameSync(candidate, join(travail, "reunion.json"));   // la garde est passée : l'identification devient celle de la réunion

// 8. Transcription par le lanceur du skill, au plus `parallele` tranches à la fois. Chaque essai écrit ses propres fichiers.
/** Un lancement asynchrone : rend {status, stdout, stderr} comme spawnSync, sans bloquer les autres tranches. */
const lancer = (cmd, argv) => new Promise((fini) => {
  const enfant = spawn(cmd, argv, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let out = "", err = "";
  enfant.stdout.setEncoding("utf8"); enfant.stderr.setEncoding("utf8");
  enfant.stdout.on("data", (d) => { out += d; });
  enfant.stderr.on("data", (d) => { err += d; });
  enfant.on("error", (e) => fini({ status: null, stdout: out, stderr: `${err}${e.message}` }));
  enfant.on("close", (code) => fini({ status: code, stdout: out, stderr: err }));
});
const heure = () => new Date().toTimeString().slice(0, 8);
/** Le rang du prochain essai d'une tranche : une ligne d'essais.jsonl par essai déjà joué. */
const prochainEssai = (dossier) => { const f = join(dossier, "essais.jsonl"); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).length + 1 : 1; };

/** Promeut un essai PASS ou PARTIEL à la place du transcript actif. Le contexte et le transcript d'abord, la provenance en dernier :
 *  une coupure entre les deux laisse une provenance qui ne concorde pas, donc une tranche refaite, jamais un transcript sans témoin. */
function promouvoir(dossier, t, k, resultatEssai, provenance) {
  renameSync(join(dossier, `essai-${k}.contexte.txt`), join(dossier, "contexte.txt"));
  renameSync(join(dossier, `essai-${k}.transcript.json`), join(dossier, "transcript.json"));
  renameSync(resultatEssai, join(travail, "resultats", `${t.dossier}.json`));
  rmSync(join(dossier, "transcript-fail.json"), { force: true });   // le fichier d'un échec antérieur n'a plus lieu d'être : le transcript actif est neuf
  writeFileSync(join(dossier, "provenance.json"), JSON.stringify(provenance, null, 1) + "\n");
}

async function transcrireTranche({ t, acquis, ancien, refaitePour }) {
  const dossier = join(travail, t.dossier);
  const k = prochainEssai(dossier);
  const resultatEssai = join(travail, "resultats", `${t.dossier}.essai-${k}.json`);
  writeFileSync(join(dossier, `essai-${k}.contexte.txt`), `${contexte}\n`);
  const a = ["transcrire", "--agent", "antigravity", "--dossier", dossier, "--audio", t.fichier, "--duree", String(Math.max(1, Math.round(t.duree_s))), "--contexte", contexte,
    "--nom", `essai-${k}.transcript.json`, "--sortie", resultatEssai];
  for (const o of ["--delai", "--modele", "--effort"]) if (opt(o)) a.push(o, opt(o));
  process.stderr.write(`tranche ${t.tranche}/${index.tranches.length} : transcription lancée (${Math.round(t.duree_s)} s d'audio, essai ${k}) à ${heure()}\n`);
  const r = await lancer(process.execPath, [LANCEUR, ...a]);
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé plus bas */ }
  if (!j) j = { verdict: "FAIL", motif: `sortie du lanceur illisible (code ${r.status}) : ${(r.stderr || r.stdout || "").slice(-500)}` };
  const aEcarter = [`essai-${k}.contexte.txt`];
  if (j.verdict === "ABSENT" || j.verdict === "REFUS") {
    for (const f of aEcarter) rmSync(join(dossier, f), { force: true });
    return { stop: j.verdict, j, t };
  }
  const fichierEssai = join(dossier, `essai-${k}.transcript.json`);
  // Un PASS ou PARTIEL du lanceur sans le fichier de l'essai ne se promeut pas : il se dit FAIL, le transcript acquis reste en place.
  if (["PASS", "PARTIEL"].includes(j.verdict) && !existsSync(fichierEssai)) j = { ...j, verdict: "FAIL", motif: `le lanceur dit ${j.verdict} mais le fichier de l'essai ${k} est absent` };
  const retenu = ["PASS", "PARTIEL"].includes(j.verdict);
  if (retenu && !existsSync(resultatEssai)) writeFileSync(resultatEssai, JSON.stringify(j, null, 1) + "\n");
  const provenance = { contrat: CONTRAT, essai: k, tranche: t.tranche, tranche_empreinte: t.empreinte || sha256(readFileSync(join(dossier, t.fichier))),
    contexte_empreinte: contexteSha, modele_demande: modeleDemande ?? null, verdict: j.verdict, ts: new Date().toISOString() };
  appendFileSync(join(dossier, "essais.jsonl"), `${JSON.stringify({ ...provenance, promu: retenu })}\n`);
  if (retenu) promouvoir(dossier, t, k, resultatEssai, provenance);
  else {
    // Un FAIL du lanceur écarte le fichier de l'essai : un transcript écrit avant un plantage peut être faux. Le transcript ACQUIS, lui,
    // n'est pas touché (T7) : il reste assemblé, et l'échec de la relance se dit.
    if (existsSync(fichierEssai)) renameSync(fichierEssai, join(dossier, "transcript-fail.json"));
    for (const f of aEcarter) rmSync(join(dossier, f), { force: true });
  }
  process.stderr.write(`tranche ${t.tranche}/${index.tranches.length} : ${j.verdict}${j.duree_s !== undefined ? ` en ${j.duree_s} s` : ""}\n`);
  const conserve = !retenu && acquis;
  return { t, entree: { tranche: t.tranche, verdict: j.verdict, duree_s: j.duree_s ?? null, reprise: false, essai: k, ...(refaitePour ? { refaite_pour: refaitePour } : {}),
    ...(conserve ? { acquis_conserve: true, verdict_acquis: ancien.verdict } : {}), ...(j.motif ? { motif: j.motif } : {}), ...(j.controle ? { controle: j.controle } : {}) } };
}

/** Une file de tâches dont au plus `n` tournent à la fois ; un `stop` (ABSENT, REFUS) arrête les lancements, les tâches en cours finissent. */
async function file(taches, n, fn) {
  const sorties = new Array(taches.length);
  let suivant = 0, arret = false;
  const ouvrier = async () => {
    while (!arret) {
      const i = suivant++;
      if (i >= taches.length) return;
      sorties[i] = await fn(taches[i]);
      if (sorties[i].stop) arret = true;
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, taches.length) }, ouvrier));
  return sorties;
}
const faites = await file(plan.filter((p) => !p.reprise), parallele, transcrireTranche);
const arrets = faites.filter((x) => x && x.stop);
const absent = arrets.find((x) => x.stop === "ABSENT");
if (absent) {
  fin("ABSENT", { reunion: resumeReunion, decoupe, annonce: absent.j.annonce || null, procedure: absent.j.procedure || null,
    message: "Antigravity n'est pas configuré sur ce poste : aucune tranche n'est transcrite. Claude n'écoute pas un audio ; ce n'est pas une erreur de la chaîne. La découpe reste dans le dossier de travail pour une reprise." }, 0);
}
if (arrets.length) {
  const x = arrets[0];
  fin("REFUS", { reunion: resumeReunion, decoupe, tranche: x.t.tranche, message: `le lanceur refuse la tranche ${x.t.tranche} : ${x.j.message || "(sans message)"}` }, 2);
}
const parTranche = new Map(faites.map((x) => [x.t.tranche, x.entree]));
const tranches = plan.map((p) => p.reprise
  ? { tranche: p.t.tranche, verdict: p.ancien.verdict, duree_s: p.ancien.duree_s ?? null, reprise: true }
  : parTranche.get(p.t.tranche));
// Le verdict en vigueur d'une tranche : celui du transcript assemblé (l'acquis, quand la relance a échoué).
const enVigueur = (x) => (x.acquis_conserve ? x.verdict_acquis : x.verdict);

// 9. Assemblage : la garde des contextes rejoue sur toutes les tranches transcrites, puis le Markdown s'écrit.
if (!tranches.some((x) => ["PASS", "PARTIEL"].includes(enVigueur(x)))) {
  fin("FAIL", { reunion: resumeReunion, decoupe, tranches, transcript_ecrit: false, motif: "aucune tranche transcrite : rien à assembler. Les motifs du lanceur sont dans tranches[].motif." }, 1);
}
const asm = python(ASSEMBLER, ["--travail", travail, "--transcript", transcript]);
if (asm.code === 1) fin("FAIL", { reunion: resumeReunion, decoupe, tranches, motif: asm.j.motif, tranches_divergentes: asm.j.tranches_divergentes, transcript_ecrit: false }, 1);
if (asm.code !== 0 && asm.code !== 4) fin("FAIL", { reunion: resumeReunion, decoupe, tranches, motif: `assemblage impossible (code ${asm.code}) : ${asm.j.message || asm.stderr}`, transcript_ecrit: false }, 1);
const relancesEchouees = tranches.filter((x) => x.acquis_conserve).map((x) => x.tranche);
const complet = asm.code === 0 && tranches.every((x) => x.verdict === "PASS") && !relancesEchouees.length;
const assemblage = { tours: asm.j.tours, mots: asm.j.mots, recalees: asm.j.recalees, manquantes: asm.j.manquantes, tranches_verifiees: asm.j.tranches_verifiees,
  tours_ecartes: asm.j.tours_ecartes, reperes_ecartes: asm.j.reperes_ecartes, tours_chevauchement: asm.j.tours_chevauchement, ...(asm.j.ecartes && asm.j.ecartes.length ? { ecartes: asm.j.ecartes } : {}) };
const motifs = [];
if (!complet) motifs.push("une tranche au moins est PARTIEL ou non transcrite (tranches[].verdict, assemblage.manquantes) : Claude juge le transcript avant usage, et retranscrit une tranche par --refaire-tranches.");
if (relancesEchouees.length) motifs.push(`la relance de la tranche ${relancesEchouees.join(", ")} a échoué : le transcript acquis, conservé, est celui qui est assemblé.`);
if (asm.j.motif && asm.code === 4) motifs.push(asm.j.motif);
fin(complet ? "PASS" : "PARTIEL", {
  reunion: resumeReunion, transcript, transcript_ecrit: true, decoupe, tranches, assemblage, parallele,
  ...(complet ? {} : { motif: motifs.join(" ") }),
}, complet ? 0 : 4);
