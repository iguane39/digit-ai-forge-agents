#!/usr/bin/env node
/**
 * recette-chaine-audio.mjs — recette du lot « a » de la campagne trio-1.13 (revue du Trio par le Trio du 15/12/2026) : la chaîne de
 * transcription d'une réunion (transcrire-reunion.mjs, decouper.py, assembler.py) et la mesure de fidélité (mesurer-fidelite.mjs).
 * Autonome : son dossier temporaire, ses faux agents (un faux Antigravity par AGENT_TIERS_AGY_JS), aucun appel réel, aucun nom de client
 * (tous les noms sont inventés). Chaque proposition a sa fixture ROUGE (le défaut reproduit) et sa fixture VERTE (le cas juste) :
 *   T7  : une relance en échec ne détruit pas le transcript acquis ; reunion.json s'écrit après la garde des contextes ;
 *   T11 : l'assemblage lit les repères de l'interface 8, n'assemble que les tours valides, ne recale jamais sur un repère illisible
 *         ou supérieur à 3 fois la durée de la tranche, et compte ce qu'il écarte ;
 *   T20 : une option inconnue ou sans valeur est refusée en code 2 ;
 *   T24 : parallèle borné (au plus 3, ordre conservé), tranches intactes réutilisées, provenance vérifiée avant reprise, chevauchement ;
 *   T27 : les sorties ne recopient ni titre, ni participants, ni contexte, mais une empreinte courte ;
 *   T30 : mesurer-fidelite.mjs, sur des textes fictifs.
 * Preuve rouge : RECETTE_CHAINE_SCRIPTS=<dossier scripts d'une version antérieure> rejoue la recette contre elle ; les cas du lot échouent.
 * Prérequis : Python 3 (AGENT_TIERS_PYTHON choisit l'interpréteur, défaut : python).
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = process.env.RECETTE_CHAINE_SCRIPTS || ICI;
const REUNION = join(SCRIPTS, "transcrire-reunion.mjs");
const ASSEMBLEUR = join(SCRIPTS, "assembler.py");
const DECOUPEUR = join(SCRIPTS, "decouper.py");
const MESUREUR = join(SCRIPTS, "mesurer-fidelite.mjs");
const PYTHON = process.env.AGENT_TIERS_PYTHON || "python";

let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
// T24 et T27 : l'empreinte courte d'un contexte, recalculée ici par la même règle que la chaîne (sha256 du texte normalisé, 12 caractères).
const empreinte = (texte) => createHash("sha256").update(texte.replace(/\r\n/g, "\n").trim(), "utf8").digest("hex");

const T = mkdtempSync(join(tmpdir(), "chaine-audio-test-"));
// La porte des noms du lanceur lit des tables ; celles de la recette sont des fixtures jetables aux noms inventés (comme self-test.mjs).
const TABLE_NOMS = join(T, "table-noms-fictive.json"); writeFileSync(TABLE_NOMS, JSON.stringify({ noms: ["Zorglub-Fictif"], identifiants: [] }));
const TABLE_PRODUITS = join(T, "table-produits-fictive.json"); writeFileSync(TABLE_PRODUITS, JSON.stringify({ produits: { "Produit-Fictif-Quark": "Produit-00" } }));

// MPEG-2 couche III, 32 kbit/s, 16 kHz, mono : trames de 144 octets (36 ms), 4 000 octets par seconde ; une étiquette ID3v2 en tête, une ID3v1 en fin.
const mp3Factice = (secondes) => {
  const trame = Buffer.alloc(144); trame[0] = 0xff; trame[1] = 0xf3; trame[2] = 0x48; trame[3] = 0xc0;
  const id3 = Buffer.concat([Buffer.from("ID3"), Buffer.from([3, 0, 0, 0, 0, 0, 20]), Buffer.alloc(20)]);
  return Buffer.concat([id3, ...Array.from({ length: Math.ceil(secondes / 0.036) }, () => trame), Buffer.from("TAG"), Buffer.alloc(125)]);
};
const AUDIO = join(T, "enregistrement-fictif.mp3"); writeFileSync(AUDIO, mp3Factice(75));   // 2 084 trames, 75,024 s

const CONTEXTE_A = "Atelier fictif Quasar-Lumen entre Alice (Société Fictive A) et Bob (Société Fictive B), feuille de route du produit.";
const CONTEXTE_AUTRE = "Atelier fictif avec Carole (Société Fictive C), un autre client, projet Nébuleuse-Rouge.";
const TITRE = "Réunion fictive Zéphyr-Orion";
const PARTICIPANTS = "Zacharie Fictif ; Yvonne Fictive";

// Le faux Antigravity : un script JS que la chaîne lance par le lanceur du skill. Son comportement vient de variables d'environnement :
//   FAUX_MODE=plante:<tNN>   écrit son transcript puis plante sur cette tranche ; FAUX_ETIREMENT dérive les repères ; FAUX_MARQUE signe le texte ;
//   FAUX_ABSOLU=1            des tours toutes les 5 s de l'enregistrement, repérés d'après index.json ; FAUX_PAUSE_MS retarde l'essai ;
//   FAUX_ATTENDRE=N          l'essai attend que N essais tournent ensemble (preuve de simultanéité sans compter sur la vitesse du poste).
// Il écrit le fichier que la consigne lui nomme (« écris le fichier X »), cherché dans l'invite et dans les fichiers texte du dossier.
function corpsFauxAgent() {
  const fs = require("fs"), path = require("path");
  const cwd = process.cwd();
  const prompt = process.argv[process.argv.indexOf("-p") + 1];
  const brut = [prompt, ...fs.readdirSync(cwd).filter((f) => /\.(txt|md)$/.test(f)).map((f) => fs.readFileSync(path.join(cwd, f), "utf8"))].join("\n");
  fs.writeFileSync(path.join(cwd, "consigne-recue.txt"), prompt);
  const mp3 = fs.readdirSync(cwd).find((f) => f.endsWith(".mp3"));
  const travail = path.join(cwd, "..");
  fs.appendFileSync(path.join(travail, "appels.txt"), mp3 + "\n");
  fs.appendFileSync(path.join(travail, "concurrence.log"), "debut " + Date.now() + " " + mp3 + "\n");
  const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  dormir(Number(process.env.FAUX_PAUSE_MS || 0));
  // FAUX_ATTENDRE=N : l'essai attend (au plus 20 s) que N essais soient en cours ensemble, ou que les 3 tranches de la recette aient démarré.
  // La simultanéité se prouve donc sans compter sur la vitesse du poste.
  const attendre = Number(process.env.FAUX_ATTENDRE || 0);
  for (const limite = Date.now() + 20000; attendre && Date.now() < limite; dormir(50)) {
    const lignes = fs.readFileSync(path.join(travail, "concurrence.log"), "utf8").trim().split("\n");
    const debuts = lignes.filter((l) => l.startsWith("debut")).length, fins = lignes.filter((l) => l.startsWith("fin")).length;
    if (debuts - fins >= attendre || debuts >= 3) break;
  }
  const d = fs.statSync(path.join(cwd, mp3)).size / 4000 * Number(process.env.FAUX_ETIREMENT || 1);
  const mmss = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const cible = (/écris le fichier (\S+\.json)/.exec(brut) || [])[1] || "transcript.json";
  const marque = process.env.FAUX_MARQUE || "";
  let tours;
  if (process.env.FAUX_ABSOLU === "1") {
    const t = JSON.parse(fs.readFileSync(path.join(travail, "index.json"), "utf8")).tranches.find((x) => x.fichier === mp3);
    tours = [];
    for (let abs = 0; abs <= 75; abs += 5) if (abs >= t.debut_s && abs < t.debut_s + t.duree_s) tours.push({ t: mmss(abs - t.debut_s), locuteur: "Alice", texte: "Tour a " + abs + " s" });
  } else {
    tours = [
      { t: "00:00", locuteur: "Locuteur 1", texte: "Bonjour, on ouvre " + mp3 + " " + marque },
      { t: mmss(d * 0.4), locuteur: "Alice", texte: "On regarde la feuille de route." },
      { t: mmss(d * 0.92), locuteur: "Locuteur 2", texte: "Merci, à mercredi." }];
  }
  fs.writeFileSync(path.join(cwd, cible), JSON.stringify({ tours }));
  fs.appendFileSync(path.join(travail, "concurrence.log"), "fin " + Date.now() + " " + mp3 + "\n");
  const mode = process.env.FAUX_MODE || "";
  if (mode.startsWith("plante:") && mp3.includes(mode.slice(7))) { process.stdout.write(JSON.stringify({ status: "ERROR", response: "plantage simulé" })); process.exit(1); }
  process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Transcript écrit." })); process.exit(0);
}
const FAUX_AGY = join(T, "faux-agy.js");
writeFileSync(FAUX_AGY, `(${corpsFauxAgent.toString()})();\n`);

/** Une réunion à transcrire : son poste factice (Antigravity installé et connecté), son dossier de travail, sa sortie. */
const chaine = (nom) => {
  const H = join(T, `poste-${nom}`);
  mkdirSync(join(H, "Local", "agy", "bin"), { recursive: true }); writeFileSync(join(H, "Local", "agy", "bin", "agy.exe"), "");
  mkdirSync(join(H, ".gemini", "antigravity-cli"), { recursive: true }); writeFileSync(join(H, ".gemini", "antigravity-cli", "settings.json"), "{}");
  const env = { ...process.env, USERPROFILE: H, HOME: H, APPDATA: join(H, "Roaming"), LOCALAPPDATA: join(H, "Local"), CODEX_HOME: join(H, ".codex"), FORGE_UTILISATEUR_DIR: join(H, ".digit-ai"),
    AGENT_TIERS_AGY_JS: FAUX_AGY, AGENT_TIERS_MARGE_S: "5", FORGE_NOMS_INTERDITS: TABLE_NOMS, FORGE_PRODUITS_PSEUDO: TABLE_PRODUITS };
  const travail = join(T, `travail-${nom}`), md = join(T, `${nom}.md`), sortie = join(T, `${nom}-sortie.json`);
  const run = ({ contexte = ["--contexte", CONTEXTE_A], audio = AUDIO, trancheS = "30", plus = [], titre = TITRE, participants = PARTICIPANTS, date = "2026-12-10", env: extra = {} } = {}) => {
    const r = spawnSync(process.execPath, [REUNION, "--audio", audio, "--travail", travail, "--transcript", md, ...contexte, "--titre", titre, "--date", date, "--debut", "09:30",
      "--participants", participants, "--tranche-s", trancheS, "--delai", "40", "--sortie", sortie, ...plus], { encoding: "utf8", env: { ...env, ...extra } });
    let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
    return { code: r.status, j, stdout: r.stdout || "", stderr: r.stderr || "", sortie };
  };
  return { run, travail, md, sortie };
};
const lire = (...chemin) => readFileSync(join(...chemin), "utf8");
const lireJ = (...chemin) => JSON.parse(lire(...chemin));
const appels = (travail) => lire(travail, "appels.txt").trim().split("\n").length;

// ---------------------------------------------------------------------------------------------------------------------------------
// T20 : une option inconnue ou sans valeur est refusée en code 2, avant toute lecture ; rien n'est découpé ni écrit.
// ---------------------------------------------------------------------------------------------------------------------------------
check("T20 ROUGE : une option inconnue (faute de frappe de --parallele), une option sans valeur et un mot isolé sont refusés en code 2, rien n'est découpé", () => {
  const cas = [["option inconnue", ["--paralele", "2"], /option inconnue : --paralele/], ["valeur manquante en fin", ["--delai"], /--delai attend une valeur/],
    ["valeur manquante avant une autre option", ["--modele", "--effort", "high"], /--modele attend une valeur/], ["mot isolé", ["--refaire", "2"], /argument isolé/]];
  for (const [nom, plus, motif] of cas) {
    const c = chaine(`t20-${nom.replace(/\s/g, "-")}`);
    const r = c.run({ plus });
    ok(r.code === 2 && r.j.verdict === "REFUS" && motif.test(r.j.message || ""), `${nom} : exit ${r.code}, ${r.j.message || r.stdout}`);
    ok(!existsSync(c.travail) && !existsSync(c.md), `${nom} : un dossier de travail ou un transcript a été écrit`);
  }
});
check("T20 VERT : --aide rend l'usage en code 0 et dit que le gain du parallèle n'est pas mesuré ; toutes les options connues passent", () => {
  const a = spawnSync(process.execPath, [REUNION, "--aide"], { encoding: "utf8" });
  ok(a.status === 0 && /--parallele/.test(a.stdout) && /pas mesuré/i.test(a.stdout) && /--chevauchement-s/.test(a.stdout), `exit ${a.status} ${a.stdout.slice(0, 200)}`);
  const c = chaine("t20-vert");
  const r = c.run({ plus: ["--parallele", "1", "--chevauchement-s", "0", "--modele", "modele-fictif", "--effort", "high"] });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, ${r.j.motif || r.j.message || ""}`);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T27 : les sorties ne recopient ni le titre, ni les participants, ni le contexte.
// ---------------------------------------------------------------------------------------------------------------------------------
check("T27 ROUGE→VERT : stdout et --sortie ne portent ni titre, ni participants, ni mot du contexte ; ils portent l'empreinte courte du contexte et les numéros de tranche", () => {
  const c = chaine("t27");
  const r = c.run();
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, ${r.j.motif || r.j.message || ""}`);
  for (const [nom, texte] of [["stdout", r.stdout], ["--sortie", lire(c.sortie)], ["stderr", r.stderr]]) {
    for (const interdit of ["Zéphyr-Orion", "Zacharie", "Yvonne", "Quasar-Lumen", "Société Fictive A", "feuille de route du produit"]) ok(!texte.includes(interdit), `${nom} recopie « ${interdit} »`);
  }
  ok(r.j.reunion && r.j.reunion.contexte_empreinte === empreinte(CONTEXTE_A).slice(0, 12), `empreinte : ${JSON.stringify(r.j.reunion)}`);
  ok(r.j.tranches.map((t) => t.tranche).join() === "1,2,3", "les numéros de tranche manquent");
});
check("T27 ROUGE→VERT : le refus de la garde des contextes nomme les tranches et l'empreinte du contexte qu'elles portent, jamais le contexte d'un autre client", () => {
  const c = chaine("t27-garde");
  ok(c.run().code === 0, "chaîne de départ en échec");
  writeFileSync(join(c.travail, "t02", "contexte.txt"), `${CONTEXTE_AUTRE}\n`);
  const r = c.run();
  ok(r.code === 1 && r.j.verdict === "FAIL" && (r.j.tranches_divergentes || []).length === 1, `exit ${r.code}, ${r.j.motif}`);
  for (const [nom, texte] of [["stdout", r.stdout], ["--sortie", lire(c.sortie)]]) for (const interdit of ["Carole", "Société Fictive C", "Nébuleuse-Rouge", "Quasar-Lumen", "Zéphyr-Orion"]) ok(!texte.includes(interdit), `${nom} recopie « ${interdit} »`);
  ok(r.j.tranches_divergentes[0].empreinte === empreinte(CONTEXTE_AUTRE).slice(0, 12) && r.j.tranches_divergentes[0].tranche === 2, JSON.stringify(r.j.tranches_divergentes));
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T7 : une relance de tranche ne détruit plus le transcript acquis ; reunion.json s'écrit après la garde.
// ---------------------------------------------------------------------------------------------------------------------------------
check("T7 ROUGE→VERT : une relance de la tranche 2 qui échoue laisse le transcript acquis lisible et assemblé ; la chaîne dit l'échec (PARTIEL), puis une relance réussie le remplace", () => {
  const c = chaine("t7-relance");
  const r1 = c.run({ env: { FAUX_MARQUE: "v1" } });
  ok(r1.code === 0 && r1.j.verdict === "PASS", `départ : exit ${r1.code}, ${r1.j.motif || ""}`);
  const acquis = lire(c.travail, "t02", "transcript.json");
  ok(acquis.includes("v1"), "le transcript de départ doit porter la marque v1");
  const r2 = c.run({ plus: ["--refaire-tranches", "2"], env: { FAUX_MODE: "plante:t02", FAUX_MARQUE: "v2" } });
  ok(r2.code === 4 && r2.j.verdict === "PARTIEL" && r2.j.transcript_ecrit === true, `relance en échec : exit ${r2.code}, ${r2.j.verdict}, ${r2.j.motif || r2.j.message || ""}`);
  const t2 = r2.j.tranches.find((t) => t.tranche === 2);
  ok(t2.verdict === "FAIL" && t2.acquis_conserve === true && t2.verdict_acquis === "PASS", JSON.stringify(t2));
  ok(lire(c.travail, "t02", "transcript.json") === acquis, "le transcript acquis a été touché par l'essai en échec");
  ok(lireJ(c.travail, "resultats", "t02.json").verdict === "PASS", "resultats/t02.json doit rester celui du transcript acquis");
  ok(existsSync(join(c.travail, "t02", "transcript-fail.json")) && lire(c.travail, "t02", "transcript-fail.json").includes("v2"), "le fichier de l'essai en échec doit être gardé sous transcript-fail.json");
  ok(lire(c.md).includes("audio-t02.mp3 v1") && !lire(c.md).includes("Tranche non transcrite"), "le transcript assemblé doit porter le transcript acquis de la tranche 2");
  ok(/relance de la tranche 2 a échoué/.test(r2.j.motif || ""), `motif : ${r2.j.motif}`);
  const r3 = c.run({ plus: ["--refaire-tranches", "2"], env: { FAUX_MARQUE: "v3" } });
  ok(r3.code === 0 && r3.j.verdict === "PASS" && lire(c.travail, "t02", "transcript.json").includes("v3") && !existsSync(join(c.travail, "t02", "transcript-fail.json")), `relance réussie : exit ${r3.code}, ${r3.j.motif || ""}`);
  const essais = lire(c.travail, "t02", "essais.jsonl").trim().split("\n").map((l) => JSON.parse(l));
  ok(essais.map((e) => `${e.essai}:${e.verdict}:${e.promu}`).join() === "1:PASS:true,2:FAIL:false,3:PASS:true", JSON.stringify(essais.map((e) => `${e.essai}:${e.verdict}:${e.promu}`)));
});
check("T7 ROUGE→VERT : reunion.json ne s'écrit qu'après la garde des contextes : une reprise refusée par la garde le laisse intact, sans candidat oublié", () => {
  const c = chaine("t7-reunion");
  ok(c.run().code === 0, "chaîne de départ en échec");
  const avant = lire(c.travail, "reunion.json");
  writeFileSync(join(c.travail, "t02", "contexte.txt"), `${CONTEXTE_AUTRE}\n`);
  const r = c.run({ titre: "Autre titre fictif" });
  ok(r.code === 1 && r.j.verdict === "FAIL", `exit ${r.code}, ${r.j.motif || r.j.message || ""}`);
  ok(lire(c.travail, "reunion.json") === avant && !lire(c.travail, "reunion.json").includes("Autre titre fictif"), "reunion.json a été réécrit avant la garde");
  ok(!existsSync(join(c.travail, "reunion.candidate.json")), "la candidate doit être retirée quand la garde refuse");
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T24 : parallèle borné, tranches intactes réutilisées, provenance, chevauchement.
// ---------------------------------------------------------------------------------------------------------------------------------
/** Le plus grand nombre d'essais simultanés lu au journal du faux agent (lignes « debut <ms> <fichier> » et « fin <ms> <fichier> »). */
const concurrenceMax = (travail) => {
  const evenements = lire(travail, "concurrence.log").trim().split("\n").map((l) => l.split(" ")).map(([e, ms]) => [Number(ms), e === "debut" ? 1 : -1]);
  evenements.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let n = 0, max = 0;
  for (const [, delta] of evenements) { n += delta; max = Math.max(max, n); }
  return max;
};
check("T24 ROUGE→VERT : --parallele 2 lance 2 transcriptions à la fois au plus (3 tranches), l'ordre des tranches et du transcript reste celui de l'enregistrement ; par défaut une seule à la fois", () => {
  const seq = chaine("t24-seq");
  const rs = seq.run({ env: { FAUX_PAUSE_MS: "300" } });
  ok(rs.code === 0 && concurrenceMax(seq.travail) === 1, `par défaut : exit ${rs.code}, simultanées ${existsSync(join(seq.travail, "concurrence.log")) ? concurrenceMax(seq.travail) : "?"}`);
  const par = chaine("t24-par");
  const rp = par.run({ plus: ["--parallele", "2"], env: { FAUX_ATTENDRE: "2" } });
  ok(rp.code === 0 && rp.j.verdict === "PASS" && rp.j.parallele === 2, `exit ${rp.code}, ${rp.j.motif || rp.j.message || ""}`);
  ok(concurrenceMax(par.travail) === 2, `simultanées : ${concurrenceMax(par.travail)} (2 attendues)`);
  ok(rp.j.tranches.map((t) => t.tranche).join() === "1,2,3" && rp.j.assemblage.tours === 9, JSON.stringify(rp.j.tranches.map((t) => t.tranche)));
  const reperes = (md) => [...md.matchAll(/\*\*\[(\d\d:\d\d:\d\d)\] ([^*]+)\*\* — ([^\n]*)/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`);
  ok(reperes(lire(par.md)).join("\n") === reperes(lire(seq.md)).join("\n"), "le transcript en parallèle diffère du séquentiel");
  const trois = chaine("t24-trois");
  const r3 = trois.run({ plus: ["--parallele", "3"], env: { FAUX_ATTENDRE: "3" } });
  ok(r3.code === 0 && concurrenceMax(trois.travail) === 3, `3 tranches, simultanées ${concurrenceMax(trois.travail)}`);
});
check("T24 ROUGE : --parallele au-delà de 3, à 0 ou non numérique est refusé en code 2 ; --chevauchement-s au-delà de 15 ou de la moitié de la tranche aussi", () => {
  for (const [nom, plus, motif] of [["4", ["--parallele", "4"], /--parallele/], ["0", ["--parallele", "0"], /--parallele/], ["abc", ["--parallele", "abc"], /--parallele/],
    ["chev 16", ["--chevauchement-s", "16"], /--chevauchement-s/], ["chev négatif", ["--chevauchement-s", "-1"], /--chevauchement-s/]]) {
    const c = chaine(`t24-refus-${nom.replace(/\s/g, "-")}`);
    const r = c.run({ plus });
    ok(r.code === 2 && r.j.verdict === "REFUS" && motif.test(r.j.message || ""), `${nom} : exit ${r.code}, ${r.j.message || r.stdout}`);
    ok(!existsSync(c.travail), `${nom} : un dossier de travail a été écrit`);
  }
  const moitie = chaine("t24-refus-moitie");
  const m = moitie.run({ trancheS: "20", plus: ["--chevauchement-s", "11"] });
  ok(m.code === 2 && /au plus la moitié/.test(m.j.message || ""), `moitié : exit ${m.code}, ${m.j.message}`);
});
check("T24 ROUGE→VERT : à la reprise, decouper.py réutilise les tranches dont le fichier est intact et réécrit les autres ; aucune transcription n'est refaite", () => {
  const c = chaine("t24-reutilisation");
  const r1 = c.run();
  ok(r1.code === 0 && r1.j.decoupe.reprise === false, `départ : exit ${r1.code}`);
  const idx = lireJ(c.travail, "index.json");
  ok(idx.tranches.every((t) => /^[0-9a-f]{64}$/.test(t.empreinte)), "chaque tranche doit porter son empreinte dans index.json");
  const r2 = c.run();
  ok(r2.code === 0 && r2.j.decoupe.reprise === true && r2.j.decoupe.reutilisees === 3 && r2.j.decoupe.reecrites === 0, JSON.stringify(r2.j.decoupe));
  rmSync(join(c.travail, "t02", "audio-t02.mp3"));
  appendFileSync(join(c.travail, "t03", "audio-t03.mp3"), Buffer.from([1, 2, 3]));
  const r3 = c.run();
  ok(r3.code === 0 && r3.j.decoupe.reutilisees === 1 && r3.j.decoupe.reecrites === 2, JSON.stringify(r3.j.decoupe));
  ok(lireJ(c.travail, "index.json").tranches.every((t, i) => t.empreinte === idx.tranches[i].empreinte), "les empreintes doivent être celles de la découpe d'origine");
  ok(appels(c.travail) === 3 && r3.j.tranches.every((t) => t.reprise), `une transcription a été refaite (${appels(c.travail)} appels)`);
});
check("T24 ROUGE→VERT : la provenance (tranche, modèle demandé, contrat) est vérifiée avant toute reprise : un écart refait la tranche et le dit ; provenance et contexte.txt absents aussi ; une provenance qui concorde reprend", () => {
  const c = chaine("t24-provenance");
  ok(c.run({ plus: ["--modele", "modele-fictif-1"] }).code === 0, "chaîne de départ en échec");
  const prov = lireJ(c.travail, "t01", "provenance.json");
  ok(prov.contrat === 2 && prov.contexte_empreinte === empreinte(CONTEXTE_A) && prov.modele_demande === "modele-fictif-1" && prov.tranche === 1
    && prov.tranche_empreinte === lireJ(c.travail, "index.json").tranches[0].empreinte, JSON.stringify(prov));
  const identique = c.run({ plus: ["--modele", "modele-fictif-1"] });
  ok(identique.code === 0 && identique.j.tranches.every((t) => t.reprise) && appels(c.travail) === 3, `provenance concordante : ${appels(c.travail)} appels`);
  const autreModele = c.run({ plus: ["--modele", "modele-fictif-2"] });
  ok(autreModele.code === 0 && autreModele.j.tranches.every((t) => !t.reprise && /modèle demandé différent/.test(t.refaite_pour || "")) && appels(c.travail) === 6, `autre modèle : ${JSON.stringify(autreModele.j.tranches)}`);
  ok(lireJ(c.travail, "t03", "provenance.json").modele_demande === "modele-fictif-2", "la provenance doit suivre le nouvel essai promu");
  rmSync(join(c.travail, "t01", "provenance.json")); rmSync(join(c.travail, "t01", "contexte.txt"));
  const sansTrace = c.run({ plus: ["--modele", "modele-fictif-2"] });
  ok(sansTrace.code === 0 && sansTrace.j.tranches.map((t) => t.reprise).join() === "false,true,true" && /provenance et contexte\.txt absents/.test(sansTrace.j.tranches[0].refaite_pour || "") && appels(c.travail) === 7, JSON.stringify(sansTrace.j.tranches));
  const autreContrat = JSON.parse(lire(c.travail, "t02", "provenance.json")); autreContrat.contrat = 1;
  writeFileSync(join(c.travail, "t02", "provenance.json"), JSON.stringify(autreContrat));
  const r = c.run({ plus: ["--modele", "modele-fictif-2"] });
  ok(r.code === 0 && r.j.tranches.map((t) => t.reprise).join() === "true,false,true" && /contrat/.test(r.j.tranches[1].refaite_pour || "") && appels(c.travail) === 8, `autre contrat : ${JSON.stringify(r.j.tranches)}`);
});
check("T24 / TF-3184 ROUGE→VERT : à la reprise, un contexte différent de celui de l'appel (provenance.json ou contexte.txt) arrête TOUT : code 1, tranches nommées, rien d'écrit, aucun agent lancé ; --refaire-tranches le lève", () => {
  const AUTRE = `${CONTEXTE_A} Un point de plus.`;
  const c = chaine("t24-garde-reprise");
  ok(c.run().code === 0, "chaîne de départ en échec");
  const md = lire(c.md), reunion = lire(c.travail, "reunion.json");
  const r = c.run({ contexte: ["--contexte", AUTRE] });
  ok(r.code === 1 && r.j.verdict === "FAIL" && r.j.transcript_ecrit === false, `exit ${r.code}, ${r.j.verdict} ${r.j.motif || r.j.message || ""}`);
  ok(r.j.tranches_divergentes.map((d) => d.tranche).join() === "1,2,3" && /--refaire-tranches 1,2,3/.test(r.j.motif || ""), JSON.stringify(r.j.tranches_divergentes));
  ok(appels(c.travail) === 3 && lire(c.md) === md && lire(c.travail, "reunion.json") === reunion && !existsSync(join(c.travail, "reunion.candidate.json")), "la garde doit refuser avant tout lancement et ne rien écrire");
  // La provenance seule (contexte.txt au contexte de l'appel) refuse de même.
  const p = lireJ(c.travail, "t02", "provenance.json"); p.contexte_empreinte = empreinte(CONTEXTE_AUTRE);
  writeFileSync(join(c.travail, "t02", "provenance.json"), JSON.stringify(p));
  const q = c.run();
  ok(q.code === 1 && q.j.tranches_divergentes.length === 1 && q.j.tranches_divergentes[0].tranche === 2 && /provenance/.test(q.j.tranches_divergentes[0].cause) && appels(c.travail) === 3, `provenance : exit ${q.code}, ${JSON.stringify(q.j.tranches_divergentes)}`);
  // Un autre modèle en plus du contexte différent ne contourne pas la garde.
  const m = c.run({ contexte: ["--contexte", AUTRE], plus: ["--modele", "modele-fictif-3"] });
  ok(m.code === 1 && m.j.tranches_divergentes.length === 3 && appels(c.travail) === 3, `contexte et modèle différents : exit ${m.code}`);
  const v = c.run({ contexte: ["--contexte", AUTRE], plus: ["--refaire-tranches", "1,2,3"] });
  ok(v.code === 0 && v.j.verdict === "PASS" && v.j.tranches.every((t) => !t.reprise) && appels(c.travail) === 6, `remède : exit ${v.code}, ${v.j.motif || ""}`);
  ok(lireJ(c.travail, "t02", "provenance.json").contexte_empreinte === empreinte(AUTRE), "la provenance doit suivre le nouveau contexte");
});
check("T24 / TF-3184 VERT : un dossier antérieur au lot (aucun provenance.json) au contexte.txt égal au contexte de l'appel est repris sans aucune relance", () => {
  const c = chaine("t24-ancien");
  ok(c.run().code === 0, "chaîne de départ en échec");
  for (const d of ["t01", "t02", "t03"]) rmSync(join(c.travail, d, "provenance.json"));
  const r = c.run();
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.tranches.every((t) => t.reprise && !t.refaite_pour) && appels(c.travail) === 3, `exit ${r.code}, ${JSON.stringify(r.j.tranches)}`);
  writeFileSync(join(c.travail, "t03", "contexte.txt"), `${CONTEXTE_AUTRE}\n`);
  const x = c.run();
  ok(x.code === 1 && x.j.tranches_divergentes.length === 1 && x.j.tranches_divergentes[0].tranche === 3 && appels(c.travail) === 3, `contexte.txt différent sans provenance : exit ${x.code}`);
});
check("T24 ROUGE→VERT : --chevauchement-s 4 recouvre chaque tranche sur la précédente ; l'assemblage garde chaque tour de la zone d'une seule tranche (16 tours toutes les 5 s, aucun doublon)", () => {
  const c = chaine("t24-chevauchement");
  const r = c.run({ plus: ["--chevauchement-s", "4"], env: { FAUX_ABSOLU: "1" } });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code}, ${r.j.motif || r.j.message || ""} ${r.j.tranches ? r.j.tranches.map((t) => t.motif || t.verdict) : ""}`);
  const idx = lireJ(c.travail, "index.json");
  ok(idx.chevauchement_s === 4 && idx.tranches.length === 3 && idx.tranches[0].recouvrement_s === 0, JSON.stringify(idx.tranches.map((t) => [t.debut_s, t.duree_s, t.recouvrement_s])));
  ok(idx.tranches.slice(1).every((t) => Math.abs(t.recouvrement_s - 4) < 0.08) && idx.tranches.every((t) => t.duree_s <= 30), "chaque tranche recouvre la précédente de 4 s à une trame près, et reste sous 30 s");
  const md = lire(c.md);
  for (let abs = 0; abs <= 75; abs += 5) ok(md.split(`— Tour a ${abs} s\n`).length === 2, `le tour de ${abs} s doit apparaître une fois`);
  ok(r.j.assemblage.tours === 16 && r.j.assemblage.tours_chevauchement === 2, JSON.stringify(r.j.assemblage));
  ok(r.j.decoupe.chevauchement_s === 4, JSON.stringify(r.j.decoupe));
  const autre = c.run({ plus: ["--chevauchement-s", "3"], env: { FAUX_ABSOLU: "1" } });
  ok(autre.code === 2 && /autre --chevauchement-s/.test(autre.j.message || ""), `autre chevauchement : exit ${autre.code}, ${autre.j.message}`);
});
check("T24 ROUGE→VERT : decouper.py refuse un chevauchement de plus de 15 s, négatif, de plus de la moitié de la tranche ou plus long que la moitié d'une part propre ; 6 s sur 30 s se découpe en 4 tranches", () => {
  const f = join(T, "travail-decouper"); mkdirSync(f, { recursive: true });
  const joue = (nom, ...a) => { const r = spawnSync(PYTHON, ["-I", DECOUPEUR, "--audio", AUDIO, "--travail", join(f, nom), ...a], { encoding: "utf8" }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ } return { code: r.status, j }; };
  ok(joue("a", "--tranche-s", "30", "--chevauchement-s", "16").code === 2, "16 s accepté");
  ok(joue("b", "--tranche-s", "20", "--chevauchement-s", "11").code === 2, "plus de la moitié accepté");
  ok(joue("c", "--tranche-s", "30", "--chevauchement-s", "-1").code === 2, "négatif accepté");
  const court = joue("d", "--tranche-s", "30", "--chevauchement-s", "15");
  ok(court.code === 2 && /trop courtes/.test(court.j.message || ""), `15 s sur des parts de 12,5 s : exit ${court.code}, ${court.j.message}`);
  const bon = joue("e", "--tranche-s", "30", "--chevauchement-s", "6");
  ok(bon.code === 0 && bon.j.tranches.length === 4 && bon.j.tranches.every((t) => t.duree_s <= 30) && bon.j.tranches.slice(1).every((t) => Math.abs(t.recouvrement_s - 6) < 0.08),
    `6 s sur 30 s : exit ${bon.code}, ${JSON.stringify((bon.j.tranches || []).map((t) => [t.duree_s, t.recouvrement_s]))}`);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T11 (partie assemblage, interface 8) : assembler.py sur des dossiers de travail écrits à la main.
// ---------------------------------------------------------------------------------------------------------------------------------
let nAsm = 0;
/** Un dossier de travail à une ou plusieurs tranches (durée `du` chacune), un transcript par tranche, le même contexte partout. */
const assemblage = (tranches, { du = 600, contexte = CONTEXTE_A } = {}) => {
  const dossier = join(T, `asm-${++nAsm}`); mkdirSync(dossier, { recursive: true });
  const index = { audio: { nom: "x.mp3", octets: 1, sha256: "0".repeat(64) }, tranche_s: du, duree_s: du * tranches.length,
    tranches: tranches.map((t, i) => ({ tranche: i + 1, dossier: `t0${i + 1}`, fichier: `x-t0${i + 1}.mp3`, debut_s: i * du, duree_s: du, recouvrement_s: 0, ...(t.index || {}) })) };
  writeFileSync(join(dossier, "index.json"), JSON.stringify(index));
  writeFileSync(join(dossier, "reunion.json"), JSON.stringify({ titre: "Réunion fictive", date: "2026-12-10", debut: null, participants: [], source: null, contexte }));
  tranches.forEach((t, i) => {
    mkdirSync(join(dossier, `t0${i + 1}`));
    writeFileSync(join(dossier, `t0${i + 1}`, "transcript.json"), JSON.stringify({ tours: t.tours }));
    writeFileSync(join(dossier, `t0${i + 1}`, "contexte.txt"), `${contexte}\n`);
  });
  const md = join(dossier, "sortie.md");
  const r = spawnSync(PYTHON, ["-I", ASSEMBLEUR, "--travail", dossier, "--transcript", md], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" } });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, md: existsSync(md) ? readFileSync(md, "utf8") : "", dossier, stdout: r.stdout, stderr: r.stderr };
};
const tour = (t, texte = "un propos", locuteur = "Alice") => ({ t, locuteur, texte });
check("T11 ROUGE→VERT : « 05:10.500 » vaut 5 min 10 s (plus 5 h 18), et les formes M:SS, MM:SS, H:MM:SS, avec fraction ,mmm et plage a-b ou a–b, se lisent sans recaler la tranche", () => {
  const a = assemblage([{ tours: [tour("0:05"), tour("05:10.500"), tour("12:03,250"), tour("1:02:03", "fin"), tour("20:00-20:30"), tour("21:00\u201321:30")] }], { du: 5400 });
  ok(a.code === 0 && a.j.verdict === "PASS", `exit ${a.code}, ${a.j.motif || a.stdout}`);
  const reperes = [...a.md.matchAll(/\*\*\[(\d\d:\d\d:\d\d)\]/g)].map((m) => m[1]);
  ok(reperes.join() === "00:00:05,00:05:10,00:12:03,01:02:03,00:20:00,00:21:00", reperes.join());
  ok(a.j.recalees.length === 0 && a.j.reperes_ecartes === 0, JSON.stringify(a.j.recalees));
});
check("T11 ROUGE→VERT : un tour sans texte ou sans locuteur n'est pas assemblé, il est compté, et l'assemblage se dit PARTIEL ; des tours tous valides rendent PASS", () => {
  const a = assemblage([{ tours: [tour("00:10", "premier"), { t: "00:20", locuteur: "Alice", texte: "   " }, { t: "00:30", locuteur: "", texte: "sans locuteur" },
    { t: "00:40", texte: "locuteur absent" }, { t: "00:50", locuteur: "Alice", texte: 42 }, tour("01:00", "dernier")] }]);
  ok(a.code === 4 && a.j.verdict === "PARTIEL" && a.j.tours === 2 && a.j.tours_ecartes === 4, `exit ${a.code}, ${a.stdout}`);
  ok(a.md.includes("— premier") && a.md.includes("— dernier") && !a.md.includes("sans locuteur") && !a.md.includes("locuteur absent") && /tours_ecartes: 4/.test(a.md), "les tours écartés ne doivent pas entrer au transcript, et l'en-tête les compte");
  ok(JSON.stringify(a.j.ecartes) === JSON.stringify([{ tranche: 1, tours: 4, reperes: 0 }]) && /4 tour\(s\) écarté\(s\)/.test(a.j.motif), `ecartes : ${JSON.stringify(a.j.ecartes)} ${a.j.motif}`);
  const v = assemblage([{ tours: [tour("00:10"), tour("00:20")] }]);
  ok(v.code === 0 && v.j.verdict === "PASS" && v.j.tours_ecartes === 0, `vert : exit ${v.code}, ${v.stdout}`);
});
check("T11 ROUGE→VERT : un repère illisible ou supérieur à 3 fois la durée de la tranche ne recale pas la tranche, il est écarté et compté ; un repère entre 1 et 3 fois la durée recale", () => {
  const rouge = assemblage([{ tours: [tour("01:00", "a"), tour("bientôt", "b"), tour("50:00", "c"), tour("12h30", "d"), tour("00:75", "e"), tour("02:00", "f")] }], { du: 600 });
  ok(rouge.code === 4 && rouge.j.verdict === "PARTIEL" && rouge.j.reperes_ecartes === 4 && rouge.j.recalees.length === 0 && rouge.j.tours === 6, `exit ${rouge.code}, ${rouge.stdout}`);
  const reperes = [...rouge.md.matchAll(/\*\*\[(\d\d:\d\d:\d\d)\] Alice\*\* — (\w)/g)].map((m) => `${m[2]}${m[1]}`);
  ok(reperes.join() === "a00:01:00,b00:01:00,c00:01:00,d00:01:00,e00:01:00,f00:02:00", `les tours à repère écarté prennent la place du précédent : ${reperes.join()}`);
  ok(/reperes_ecartes: 4/.test(rouge.md), "l'en-tête doit compter les repères écartés");
  const vert = assemblage([{ tours: [tour("01:00", "a"), tour("11:00", "b")] }], { du: 600 });
  ok(vert.code === 0 && vert.j.verdict === "PASS" && vert.j.recalees.length === 1 && vert.j.recalees[0].facteur === 0.909 && vert.j.reperes_ecartes === 0, `recalage légitime : exit ${vert.code}, ${vert.stdout}`);
  const limite = assemblage([{ tours: [tour("01:00", "a"), tour("30:00", "b")] }], { du: 600 });
  ok(limite.j.reperes_ecartes === 0 && limite.j.recalees.length === 1, `exactement 3 fois la durée : ${limite.stdout}`);
});
check("T11 ROUGE→VERT : l'ancien défaut « 05:10.500 compresse toute la tranche » est reproduit puis corrigé : aucun tour ne sort du repère de sa tranche", () => {
  const a = assemblage([{ tours: [tour("00:30", "début"), tour("05:10.500", "milieu"), tour("08:00", "fin")] }], { du: 600 });
  ok(a.code === 0 && a.j.recalees.length === 0, `exit ${a.code}, recalées ${JSON.stringify(a.j.recalees)}`);
  ok(a.md.includes("**[00:08:00] Alice** — fin"), "le dernier repère doit rester à 8 min");
});

// T24 (assemblage du chevauchement) et T27 (empreinte au refus) joués directement sur assembler.py.
check("T24 ROUGE→VERT : l'assemblage retire les tours de la zone recouverte qu'une des deux tranches porte déjà (arête au milieu de la zone) et les compte", () => {
  const a = assemblage([
    { index: { duree_s: 28 }, tours: [tour("00:00", "a0"), tour("00:18", "a18"), tour("00:22", "a22"), tour("00:26", "a26")] },
    { index: { debut_s: 20, duree_s: 40, recouvrement_s: 8 }, tours: [tour("00:02", "b22"), tour("00:07", "b27"), tour("00:12", "b32"), tour("00:30", "b50")] }], { du: 30 });
  ok(a.code === 0, `exit ${a.code}, ${a.stdout} ${a.stderr}`);
  const textes = [...a.md.matchAll(/— ([ab]\d+)\n/g)].map((m) => m[1]);
  // La zone recouverte va de 20 à 28 s ; l'arête est à 24 s. Gardés : la tranche 1 avant 24 s, la tranche 2 à partir de 24 s.
  ok(textes.join() === "a0,a18,a22,b27,b32,b50", textes.join());
  ok(a.j.tours === 6 && a.j.tours_chevauchement === 2, `tours ${a.j.tours}, chevauchement ${a.j.tours_chevauchement}`);
});
check("T27 ROUGE→VERT : la garde des contextes d'assembler.py rend l'empreinte courte du contexte porté, jamais son texte", () => {
  const d = assemblage([{ tours: [tour("00:10")] }]).dossier;
  writeFileSync(join(d, "t01", "contexte.txt"), `${CONTEXTE_AUTRE}\n`);
  const r = spawnSync(PYTHON, ["-I", ASSEMBLEUR, "--travail", d, "--verifier-contextes"], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" } });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  ok(r.status === 1 && j.verdict === "FAIL" && j.tranches_divergentes.length === 1, `exit ${r.status}, ${r.stdout}`);
  for (const interdit of ["Carole", "Société Fictive C", "Nébuleuse-Rouge"]) ok(!r.stdout.includes(interdit), `la sortie recopie « ${interdit} »`);
  ok(j.tranches_divergentes[0].empreinte === empreinte(CONTEXTE_AUTRE).slice(0, 12) && j.contexte_empreinte === empreinte(CONTEXTE_A).slice(0, 12), JSON.stringify(j));
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T30 : mesurer-fidelite.mjs sur des textes fictifs, chiffres recomptés à la main.
// ---------------------------------------------------------------------------------------------------------------------------------
const REFERENCE = {
  cas: "atelier-fictif-t30",
  tours: [
    { t: "00:05", locuteur: "Alice", texte: "Bonjour tout le monde, on commence." },
    { t: "00:20", locuteur: "Bob", texte: "Je présente la feuille de route." },
    { t: "00:40", locuteur: "Alice", texte: "Merci Bob, nous validons le plan." },
    { t: "01:00", locuteur: "Bob", texte: "À mercredi." },
    { t: "01:10", locuteur: "Bob", texte: "Oui, avec plaisir." }],
  silences: [{ debut: "01:20", fin: "02:00" }],
  frontieres: ["01:00"],
};   // 6 + 6 + 6 + 2 + 3 = 23 mots
const mesurer = (hypothese, reference = REFERENCE, ...plus) => {
  const f = join(T, `h-${Math.random().toString(36).slice(2)}${typeof hypothese === "string" ? ".md" : ".json"}`);
  const g = join(T, `r-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(f, typeof hypothese === "string" ? hypothese : JSON.stringify(hypothese)); writeFileSync(g, JSON.stringify(reference));
  const r = spawnSync(process.execPath, [MESUREUR, "--hypothese", f, "--reference", g, ...plus], { encoding: "utf8" });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, stdout: r.stdout, stderr: r.stderr };
};
check("T30 VERT : un transcript identique à la référence mesure 0 erreur de mot, aucun tour omis ni inventé, aucune erreur de locuteur, aucun écart de repère", () => {
  const r = mesurer({ tours: REFERENCE.tours });
  ok(r.code === 0 && r.j.verdict === "MESURE", `exit ${r.code}, ${r.stdout || r.stderr}`);
  ok(r.j.mots.wer === 0 && r.j.mots.reference === 23 && r.j.tours.alignes === 5 && r.j.tours.omis === 0 && r.j.tours.inventes === 0, JSON.stringify(r.j));
  ok(r.j.locuteurs.erreurs === 0 && r.j.reperes.ecart_max_s === 0 && r.j.silences.tours_du_transcript_dans_un_silence === 0, JSON.stringify(r.j));
});
check("T30 ROUGE : 1 substitution, 3 omissions et 5 insertions donnent 9 erreurs sur 23 mots (0,3913), 1 tour omis, 1 inventé dans un silence, 1 erreur de locuteur sur 4 tours alignés, un repère à 8 s", () => {
  const hypothese = { tours: [
    { t: "00:05", locuteur: "Locuteur 1", texte: "Bonjour tout monde on commence" },
    { t: "00:28", locuteur: "Locuteur 2", texte: "Je présente la feuille de routes" },
    { t: "00:40", locuteur: "Locuteur 2", texte: "Merci Bob nous validons le plan" },
    { t: "01:10", locuteur: "Locuteur 2", texte: "Oui avec plaisir mais" },
    { t: "01:30", locuteur: "Locuteur 1", texte: "Merci d'avoir regardé" }] };
  const r = mesurer(hypothese);
  ok(r.code === 0, `exit ${r.code}, ${r.stdout || r.stderr}`);
  const m = r.j.mots;
  ok(m.reference === 23 && m.substitutions === 1 && m.omissions === 3 && m.insertions === 5 && m.wer === 0.3913, JSON.stringify(m));
  ok(r.j.tours.alignes === 4 && r.j.tours.omis === 1 && r.j.tours.inventes === 1 && r.j.tours.omis_numeros.join() === "4", JSON.stringify(r.j.tours));
  ok(r.j.locuteurs.evalues === 4 && r.j.locuteurs.erreurs === 1 && r.j.locuteurs.taux === 0.25 && r.j.locuteurs.correspondance["Locuteur 2"] === "Bob", JSON.stringify(r.j.locuteurs));
  ok(r.j.reperes.alignes === 4 && r.j.reperes.ecart_moyen_s === 2 && r.j.reperes.ecart_median_s === 0 && r.j.reperes.ecart_max_s === 8 && r.j.reperes.au_dela_de_5_s === 1, JSON.stringify(r.j.reperes));
  ok(r.j.silences.tours_du_transcript_dans_un_silence === 1, JSON.stringify(r.j.silences));
  ok(r.j.frontieres.tours_reference_proches === 2 && r.j.frontieres.omis === 1, JSON.stringify(r.j.frontieres));
  const md = [
    "**[00:00:05] Locuteur 1** — Bonjour tout monde on commence", "", "**[00:00:28] Locuteur 2** — Je présente la feuille de routes", "",
    "**[00:00:40] Locuteur 2** — Merci Bob nous validons le plan", "", "**[00:01:10] Locuteur 2** — Oui avec plaisir mais", "", "**[00:01:30] Locuteur 1** — Merci d'avoir regardé", ""].join("\n");
  const rm = mesurer(md);
  ok(rm.code === 0 && rm.j.mots.wer === 0.3913 && rm.j.tours.alignes === 4 && rm.j.reperes.ecart_max_s === 8, `Markdown assemblé : ${rm.stdout || rm.stderr}`);
});
check("T30 ROUGE : une option inconnue, une référence absente ou sans tours, un JSON sans tours et une fenêtre hors bornes sont refusés en code 2", () => {
  const f = join(T, "h-usage.json"); writeFileSync(f, JSON.stringify({ tours: REFERENCE.tours }));
  const g = join(T, "r-usage.json"); writeFileSync(g, JSON.stringify(REFERENCE));
  const joue = (...a) => spawnSync(process.execPath, [MESUREUR, ...a], { encoding: "utf8" });
  ok(joue("--hypothese", f, "--reference", g, "--seuil", "1").status === 2, "option inconnue acceptée");
  ok(joue("--hypothese", f).status === 2, "référence absente acceptée");
  ok(joue("--hypothese", f, "--reference", join(T, "nexiste-pas.json")).status === 2, "référence introuvable acceptée");
  const vide = join(T, "r-vide.json"); writeFileSync(vide, JSON.stringify({ tours: [] }));
  ok(joue("--hypothese", f, "--reference", vide).status === 2, "référence sans tours acceptée");
  const sans = join(T, "h-sans-tours.json"); writeFileSync(sans, JSON.stringify({ autre: 1 }));
  ok(joue("--hypothese", sans, "--reference", g).status === 2, "hypothèse sans tours acceptée");
  ok(joue("--hypothese", f, "--reference", g, "--fenetre-frontiere-s", "500").status === 2, "fenêtre hors bornes acceptée");
});
check("T30 VERT : le README du corpus décrit le format (audio, référence, silences, frontières de tranche) et dit que le corpus n'est pas constitué", () => {
  const readme = lire(dirname(SCRIPTS), "references", "corpus-transcription", "README.md");
  ok(/audio\.mp3/.test(readme) && /reference\.json/.test(readme) && /silences/.test(readme) && /frontieres/.test(readme), "le format du corpus manque au README");
  ok(/Il ne contient aucun corpus/.test(readme) && /annotation faite à l'écoute/.test(readme) && /autorisé|autorisation/.test(readme), "le README doit dire que le corpus n'est pas constitué et pourquoi");
});

rmSync(T, { recursive: true, force: true });
console.log(`a : ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
