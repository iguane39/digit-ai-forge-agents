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
 * - il est écrit avec chaque tranche, dans son dossier (contexte.txt), au moment où elle part au transcripteur ;
 * - l'assemblage vérifie que toutes les tranches transcrites portent ce même contexte ; sinon il refuse (code 1), nomme les
 *   tranches divergentes et n'écrit rien. La même garde joue avant toute transcription quand un dossier de travail est repris.
 *
 * Usage :
 *   node transcrire-reunion.mjs --audio <enregistrement.mp3> --travail <dossier hors dépôt> --transcript <sortie.md>
 *        (--contexte "<texte>" | --fichier-contexte <f.txt>) --titre "<titre>" --date AAAA-MM-JJ
 *        [--debut HH:MM[:SS]] [--participants "A ; B"] [--source "<texte>"] [--tranche-s 1125]
 *        [--refaire | --refaire-tranches 2,5] [--delai <s>] [--modele <id>] [--effort <niveau>] [--sortie <res.json>]
 *   --participants : séparés par des points-virgules, ou par des virgules s'il n'y a aucun point-virgule.
 *   --travail : hors de tout dépôt git (le lanceur refuse un dossier jetable sous un dépôt) ; une tranche par sous-dossier tNN,
 *     plus index.json (découpe), reunion.json (identification) et resultats/tNN.json (sortie du lanceur, tranche par tranche).
 *     Une tranche que le lanceur rend FAIL voit son transcript écarté (transcript-fail.json) : l'assemblage la dit non transcrite.
 * Reprise : un dossier de travail déjà découpé du même audio est repris ; une tranche déjà transcrite (PASS ou PARTIEL) n'est pas
 *   refaite, sauf --refaire (toutes) ou --refaire-tranches (celles nommées), retranscrites sous le contexte de cet appel.
 * Recette (simulation du geste transcrire) : comme la recette du lanceur, AGENT_TIERS_AGY_JS désigne un script JS qui tient lieu
 *   d'agy.exe, sur un poste factice (USERPROFILE et LOCALAPPDATA vers des dossiers jetables) ; aucun agent réel n'est lancé.
 *   AGENT_TIERS_PYTHON choisit l'interpréteur Python (défaut : python).
 * Sortie : JSON {verdict, reunion, transcript, decoupe, tranches:[{tranche, verdict, duree_s, reprise, motif}], assemblage}
 * Exit : 0 PASS (toutes les tranches PASS, transcript écrit), ou ABSENT (Antigravity non configuré : rien n'est transcrit, ce
 *          n'est pas une erreur, Claude n'écoute pas un audio et le dit)
 *        · 1 FAIL (contextes divergents, aucune trame MPEG lisible, aucune tranche transcrite, assemblage impossible)
 *        · 2 REFUS d'usage (argument manquant, contexte absent, dossier sous un dépôt ou déjà découpé autrement, refus du lanceur)
 *        · 3 prérequis absent (Python 3 introuvable)
 *        · 4 PARTIEL (transcript écrit, une tranche au moins PARTIEL ou non transcrite : Claude le juge avant usage)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync, rmSync, renameSync } from "node:fs";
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
const refaireTout = present("--refaire");
const refaireListe = (opt("--refaire-tranches") || "").split(",").map((s) => s.trim()).filter(Boolean).map(Number);
if (present("--refaire-tranches") && (!refaireListe.length || refaireListe.some((n) => !Number.isInteger(n) || n < 1))) refus("--refaire-tranches : des numéros de tranche séparés par des virgules (2,5)");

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
const dec = python(DECOUPER, ["--audio", audio, "--travail", travail, "--tranche-s", String(trancheS)]);
if (dec.code === 2) refus(`découpe refusée : ${dec.j.message || dec.stderr}`);
if (dec.code !== 0) fin("FAIL", { motif: `découpe impossible (code ${dec.code}) : ${dec.j.message || dec.stderr}` }, 1);
const index = lireJson(join(travail, "index.json"));
const decoupe = { tranches: index.tranches.length, duree_s: index.duree_s, tranche_s: index.tranche_s, format: index.format, reprise: dec.j.reprise === true };

// 5. Identification de la réunion : reunion.json, lu par l'assemblage pour l'en-tête et pour la garde des contextes.
const reunion = { titre, date, debut, participants, source: opt("--source") || null, contexte, audio: index.audio.nom, duree_s: index.duree_s };
writeFileSync(join(travail, "reunion.json"), JSON.stringify(reunion, null, 1) + "\n");
const resumeReunion = { titre, date, debut, participants, contexte_extrait: contexte.replace(/\s+/g, " ").slice(0, 120) };

// 6. Plan : une tranche déjà transcrite est reprise, sauf demande de la refaire.
mkdirSync(join(travail, "resultats"), { recursive: true });
const plan = index.tranches.map((t) => {
  const ancien = lireJson(join(travail, "resultats", `${t.dossier}.json`));
  const aRefaire = refaireTout || refaireListe.includes(t.tranche);
  const reprise = !aRefaire && ancien && ["PASS", "PARTIEL"].includes(ancien.verdict) && existsSync(join(travail, t.dossier, "transcript.json"));
  return { t, reprise: Boolean(reprise), ancien };
});
const inconnues = refaireListe.filter((n) => !index.tranches.some((t) => t.tranche === n));
if (inconnues.length) refus(`--refaire-tranches : tranche(s) inconnue(s) de la découpe (${inconnues.join(", ")} ; ${index.tranches.length} tranche(s))`);

// 7. Garde des contextes avant toute transcription : une tranche reprise doit porter le contexte de cet appel.
const aTranscrire = plan.filter((p) => !p.reprise).map((p) => p.t.tranche);
const garde = python(ASSEMBLER, ["--travail", travail, "--verifier-contextes", "--ignorer", aTranscrire.join(",")]);
if (garde.code === 1) fin("FAIL", { reunion: resumeReunion, decoupe, motif: garde.j.motif, tranches_divergentes: garde.j.tranches_divergentes, transcript_ecrit: false }, 1);
if (garde.code !== 0) fin("FAIL", { reunion: resumeReunion, decoupe, motif: `garde des contextes injouable (code ${garde.code}) : ${garde.j.message || garde.stderr}` }, 1);

// 8. Transcription, tranche par tranche, par le lanceur du skill.
const tranches = [];
for (const { t, reprise, ancien } of plan) {
  if (reprise) { tranches.push({ tranche: t.tranche, verdict: ancien.verdict, duree_s: ancien.duree_s ?? null, reprise: true }); continue; }
  const dossier = join(travail, t.dossier);
  const resultat = join(travail, "resultats", `${t.dossier}.json`);
  rmSync(join(dossier, "transcript.json"), { force: true });
  writeFileSync(join(dossier, "contexte.txt"), `${contexte}\n`);
  const a = ["transcrire", "--agent", "antigravity", "--dossier", dossier, "--audio", t.fichier, "--duree", String(Math.max(1, Math.round(t.duree_s))), "--contexte", contexte, "--sortie", resultat];
  for (const o of ["--delai", "--modele", "--effort"]) if (opt(o)) a.push(o, opt(o));
  process.stderr.write(`tranche ${t.tranche}/${index.tranches.length} : transcription lancée (${Math.round(t.duree_s)} s d'audio) à ${new Date().toTimeString().slice(0, 8)}\n`);
  const r = spawnSync(process.execPath, [LANCEUR, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé plus bas */ }
  if (!j) j = { verdict: "FAIL", motif: `sortie du lanceur illisible (code ${r.status}) : ${(r.stderr || r.stdout || "").slice(-500)}` };
  if (j.verdict === "ABSENT") {
    fin("ABSENT", { reunion: resumeReunion, decoupe, annonce: j.annonce || null, procedure: j.procedure || null,
      message: "Antigravity n'est pas configuré sur ce poste : aucune tranche n'est transcrite. Claude n'écoute pas un audio ; ce n'est pas une erreur de la chaîne. La découpe reste dans le dossier de travail pour une reprise." }, 0);
  }
  if (j.verdict === "REFUS") fin("REFUS", { reunion: resumeReunion, decoupe, tranche: t.tranche, message: `le lanceur refuse la tranche ${t.tranche} : ${j.message || "(sans message)"}` }, 2);
  // Un FAIL du lanceur écarte le fichier : un transcript écrit avant un plantage peut être faux, et l'assemblage le dirait sain.
  if (j.verdict === "FAIL" && existsSync(join(dossier, "transcript.json"))) renameSync(join(dossier, "transcript.json"), join(dossier, "transcript-fail.json"));
  process.stderr.write(`tranche ${t.tranche}/${index.tranches.length} : ${j.verdict}${j.duree_s !== undefined ? ` en ${j.duree_s} s` : ""}\n`);
  tranches.push({ tranche: t.tranche, verdict: j.verdict, duree_s: j.duree_s ?? null, reprise: false, ...(j.motif ? { motif: j.motif } : {}), ...(j.controle ? { controle: j.controle } : {}) });
}

// 9. Assemblage : la garde des contextes rejoue sur toutes les tranches transcrites, puis le Markdown s'écrit.
if (!tranches.some((x) => ["PASS", "PARTIEL"].includes(x.verdict))) {
  fin("FAIL", { reunion: resumeReunion, decoupe, tranches, transcript_ecrit: false, motif: "aucune tranche transcrite : rien à assembler. Les motifs du lanceur sont dans tranches[].motif." }, 1);
}
const asm = python(ASSEMBLER, ["--travail", travail, "--transcript", transcript]);
if (asm.code === 1) fin("FAIL", { reunion: resumeReunion, decoupe, tranches, motif: asm.j.motif, tranches_divergentes: asm.j.tranches_divergentes, transcript_ecrit: false }, 1);
if (asm.code !== 0 && asm.code !== 4) fin("FAIL", { reunion: resumeReunion, decoupe, tranches, motif: `assemblage impossible (code ${asm.code}) : ${asm.j.message || asm.stderr}`, transcript_ecrit: false }, 1);
const complet = asm.code === 0 && tranches.every((x) => x.verdict === "PASS");
const assemblage = { tours: asm.j.tours, mots: asm.j.mots, recalees: asm.j.recalees, manquantes: asm.j.manquantes, tranches_verifiees: asm.j.tranches_verifiees };
fin(complet ? "PASS" : "PARTIEL", {
  reunion: resumeReunion, transcript, transcript_ecrit: true, decoupe, tranches, assemblage,
  ...(complet ? {} : { motif: "une tranche au moins est PARTIEL ou non transcrite (tranches[].verdict, assemblage.manquantes) : Claude juge le transcript avant usage, et retranscrit une tranche par --refaire-tranches." }),
}, complet ? 0 : 4);
