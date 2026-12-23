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
 * Campagne trio-1.14 (revue du Trio 1.13.1 du 15/12/2026, lot l3) :
 *   V23 : chaque essai travaille dans un dossier propre (la tranche et le contexte de CET appel), le contexte passe au lanceur par fichier et
 *         jamais en argument, la provenance dit l'effort demandé et le modèle effectif, et une reprise les compare ;
 *   V24 : le chevauchement ne retire un tour que si la tranche voisine porte un tour équivalent ; une voisine manquante ne retire rien ; un
 *         repère illisible n'est jamais retiré comme chevauchement ; decouper.py rend une tranche quand tout tient dans --tranche-s ;
 *   V28 : la promotion d'un essai est un renommage de dossier, et une coupure à chaque opération laisse l'ancien essai entier ou le nouveau
 *         entier ; les sorties de la chaîne ne recopient plus le motif libre du lanceur mais un code de motif.
 * Preuve rouge : RECETTE_CHAINE_SCRIPTS=<dossier scripts d'une version antérieure> rejoue la recette contre elle ; les cas du lot échouent.
 * Prérequis : Python 3 (AGENT_TIERS_PYTHON choisit l'interpréteur, défaut : python).
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, appendFileSync, cpSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = process.env.RECETTE_CHAINE_SCRIPTS || ICI;
const REUNION = join(SCRIPTS, "transcrire-reunion.mjs");
const ASSEMBLEUR = join(SCRIPTS, "assembler.py");
const DECOUPEUR = join(SCRIPTS, "decouper.py");
const MESUREUR = join(SCRIPTS, "mesurer-fidelite.mjs");
const PYTHON = process.env.AGENT_TIERS_PYTHON || "python";

let pass = 0, fail = 0;
// RECETTE_CHAINE_FILTRE=<expression régulière> ne joue que les cas dont le nom la satisfait (travail sur un cas : « V28 »).
const FILTRE = process.env.RECETTE_CHAINE_FILTRE ? new RegExp(process.env.RECETTE_CHAINE_FILTRE) : null;
const check = (nom, fn) => { if (FILTRE && !FILTRE.test(nom)) return; try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const checkAsync = async (nom, fn) => { if (FILTRE && !FILTRE.test(nom)) return; try { await fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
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
//   FAUX_ATTENDRE=N          l'essai attend que N essais tournent ensemble (preuve de simultanéité sans compter sur la vitesse du poste) ;
//   FAUX_ERREUR=<texte>      (V28) l'agent dit ne pas entendre l'audio, avec ce texte libre.
// Il écrit le fichier que la consigne lui nomme (« écris le fichier X »), cherché dans l'invite et dans les fichiers texte du dossier.
// V23 : il consigne dans listings.jsonl, avant d'écrire quoi que ce soit, ce que son dossier de travail contient (noms et textes).
// Son dossier est celui de la tranche (avant V23) ou celui de l'essai (depuis) : le dossier de travail est le premier parent qui porte index.json.
function corpsFauxAgent() {
  const fs = require("fs"), path = require("path");
  const cwd = process.cwd();
  const prompt = process.argv[process.argv.indexOf("-p") + 1];
  // T21 (revue 20261217a) : la sonde de `etat --verifier`, que la chaîne joue avant la découpe, est une invite « Réponds par le seul mot OK » dans un dossier vide.
  // FAUX_SONDES (un fichier) note ses arguments et si index.json (FAUX_INDEX) existait déjà ; FAUX_SONDE=echec la fait échouer.
  if (/^Réponds par le seul mot OK/.test(prompt)) {
    if (process.env.FAUX_SONDES) fs.appendFileSync(process.env.FAUX_SONDES, JSON.stringify({ argv: process.argv.slice(2), index_existait: process.env.FAUX_INDEX ? fs.existsSync(process.env.FAUX_INDEX) : null }) + "\n");
    const echec = process.env.FAUX_SONDE === "echec";
    process.stdout.write(JSON.stringify({ status: echec ? "ERROR" : "SUCCESS", response: echec ? "session expirée (recette)" : "OK" })); process.exit(0);
  }
  const brut = [prompt, ...fs.readdirSync(cwd).filter((f) => /\.(txt|md)$/.test(f)).map((f) => fs.readFileSync(path.join(cwd, f), "utf8"))].join("\n");
  const mp3 = fs.readdirSync(cwd).find((f) => f.endsWith(".mp3"));
  let travail = cwd;
  while (!fs.existsSync(path.join(travail, "index.json")) && path.dirname(travail) !== travail) travail = path.dirname(travail);
  const textes = {};
  for (const f of fs.readdirSync(cwd)) if (/\.(txt|md)$/.test(f)) textes[f] = fs.readFileSync(path.join(cwd, f), "utf8");
  fs.appendFileSync(path.join(travail, "listings.jsonl"), JSON.stringify({ mp3, fichiers: fs.readdirSync(cwd).sort(), textes }) + "\n");
  fs.writeFileSync(path.join(cwd, "consigne-recue.txt"), prompt);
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
  fs.writeFileSync(path.join(cwd, cible), JSON.stringify(process.env.FAUX_ERREUR ? { tours: [], erreur: process.env.FAUX_ERREUR } : { tours }));
  fs.appendFileSync(path.join(travail, "concurrence.log"), "fin " + Date.now() + " " + mp3 + "\n");
  const mode = process.env.FAUX_MODE || "";
  if (mode.startsWith("plante:") && mp3.includes(mode.slice(7))) { process.stdout.write(JSON.stringify({ status: "ERROR", response: "plantage simulé" })); process.exit(1); }
  process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "Transcript écrit." + (marque ? " " + marque : "") })); process.exit(0);
}
const FAUX_AGY = join(T, "faux-agy.js");
writeFileSync(FAUX_AGY, `(${corpsFauxAgent.toString()})();\n`);

/** Le poste factice d'une réunion : Antigravity installé et connecté, son profil et ses tables jetables ; rend l'environnement des processus lancés. */
const poste = (nom) => {
  const H = join(T, `poste-${nom}`);
  mkdirSync(join(H, "Local", "agy", "bin"), { recursive: true }); writeFileSync(join(H, "Local", "agy", "bin", "agy.exe"), "");
  mkdirSync(join(H, ".gemini", "antigravity-cli"), { recursive: true }); writeFileSync(join(H, ".gemini", "antigravity-cli", "settings.json"), "{}");
  return { ...process.env, USERPROFILE: H, HOME: H, APPDATA: join(H, "Roaming"), LOCALAPPDATA: join(H, "Local"), CODEX_HOME: join(H, ".codex"), FORGE_UTILISATEUR_DIR: join(H, ".digit-ai"),
    AGENT_TIERS_AGY_JS: FAUX_AGY, AGENT_TIERS_MARGE_S: "5", FORGE_NOMS_INTERDITS: TABLE_NOMS, FORGE_PRODUITS_PSEUDO: TABLE_PRODUITS };
};
/** Une réunion à transcrire : son poste factice (Antigravity installé et connecté), son dossier de travail, sa sortie. */
const chaine = (nom) => {
  const env = poste(nom);
  const travail = join(T, `travail-${nom}`), md = join(T, `${nom}.md`), sortie = join(T, `${nom}-sortie.json`);
  const sondes = join(T, `${nom}-sondes.jsonl`), journal = join(env.FORGE_UTILISATEUR_DIR, "agents-tiers-journal.jsonl");
  Object.assign(env, { FAUX_SONDES: sondes, FAUX_INDEX: join(travail, "index.json") });
  // Trio-25 (C1) : --objet est obligatoire ; la recette pose recette, sauf `objet: null` (le cas du refus).
  const argv =({ contexte = ["--contexte", CONTEXTE_A], audio = AUDIO, trancheS = "30", plus = [], titre = TITRE, participants = PARTICIPANTS, date = "2026-12-10", objet = "recette" } = {}) =>
    [REUNION, "--audio", audio, "--travail", travail, "--transcript", md, ...contexte, "--titre", titre, "--date", date, "--debut", "09:30",
      "--participants", participants, "--tranche-s", trancheS, "--delai", "40", "--sortie", sortie, ...(objet ? ["--objet", objet] : []), ...plus];
  const rendu = (r) => { let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ } return { code: r.status, j, stdout: r.stdout || "", stderr: r.stderr || "", sortie }; };
  const run = (o = {}) => rendu(spawnSync(process.execPath, argv(o), { encoding: "utf8", env: { ...env, ...(o.env || {}) } }));
  // La même chaîne, lancée sans bloquer : le cas des coupures (V28) en joue plusieurs à la fois, chacune dans son dossier de travail.
  const runAsync = (o = {}) => new Promise((fini) => {
    const enfant = spawn(process.execPath, argv(o), { env: { ...env, ...(o.env || {}) }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "", err = "";
    enfant.stdout.setEncoding("utf8"); enfant.stderr.setEncoding("utf8");
    enfant.stdout.on("data", (d) => { out += d; }); enfant.stderr.on("data", (d) => { err += d; });
    enfant.on("close", (code) => fini(rendu({ status: code, stdout: out, stderr: err })));
  });
  return { run, runAsync, travail, md, sortie, sondes, journal };
};
const lire = (...chemin) => readFileSync(join(...chemin), "utf8");
const lireJ = (...chemin) => JSON.parse(lire(...chemin));
const appels = (travail) => lire(travail, "appels.txt").trim().split("\n").length;
/** V23 : ce que le faux agent a vu dans son dossier de travail, un enregistrement par essai (noms de fichier, textes). */
const listings = (travail) => lire(travail, "listings.jsonl").trim().split("\n").map((l) => JSON.parse(l));
/** V28 : le dossier actif d'une tranche. C'est tNN ; seule une coupure entre les deux renommages de la bascule laisse tNN.acquis (l'ancien essai, entier). */
const dossierActif = (travail, d) => (existsSync(join(travail, d)) ? join(travail, d) : existsSync(join(travail, `${d}.acquis`)) ? join(travail, `${d}.acquis`) : null);
/** Le résultat du lanceur qui accompagne le transcript actif : resultat.json du dossier actif (V28), ou resultats/tNN.json d'avant. */
const resultatActif = (travail, d) => {
  const a = dossierActif(travail, d);
  return a && existsSync(join(a, "resultat.json")) ? lireJ(a, "resultat.json") : lireJ(travail, "resultats", `${d}.json`);
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Trio-25 (C1, C3, STR-3) : l'objet de la réunion est obligatoire et se journalise à chaque tranche, avec le parcours de la chaîne.
// ---------------------------------------------------------------------------------------------------------------------------------
check("Trio-25 C1 et C3 ROUGE→VERT : sans --objet, ou avec un objet inconnu ou non_dit, la chaîne est refusée en code 2 (les 4 valeurs au message) avant toute découpe ; avec --objet banc, chaque tranche transcrite porte l'objet banc et le parcours « transcrire-reunion.mjs » au journal du lanceur", () => {
  for (const objet of [null, "autre", "non_dit"]) {
    const c = chaine(`trio25-objet-${objet}`);
    const r = c.run({ objet });
    ok(r.code === 2 && r.j.verdict === "REFUS" && /porteur, challenge, banc, recette/.test(r.j.message || "") && !existsSync(c.travail) && !existsSync(c.md), `objet ${objet} : exit ${r.code}, ${r.j.message || r.stdout}`);
  }
  const c = chaine("trio25-objet-banc");
  const r = c.run({ objet: "banc" });
  ok(r.code === 0 && r.j.verdict === "PASS", `objet banc : exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  const lignes = lire(c.journal).trim().split("\n").map((l) => JSON.parse(l)).filter((x) => x.geste === "transcrire");
  ok(lignes.length >= 1 && lignes.every((x) => x.objet === "banc" && x.parcours === "transcrire-reunion.mjs"), `journal : ${JSON.stringify(lignes.map((x) => [x.objet, x.parcours]))}`);
});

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
  ok(resultatActif(c.travail, "t02").verdict === "PASS", "le résultat du lanceur du dossier actif doit rester celui du transcript acquis");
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
  ok(prov.contrat === 3 && prov.contexte_empreinte === empreinte(CONTEXTE_A) && prov.modele_demande === "modele-fictif-1" && prov.tranche === 1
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
// V24 : ce cas portait des tours de la zone recouverte sans équivalent dans la tranche voisine (« a22 » face à « b22 ») et les retirait ; depuis V24
// la zone ne retire que les tours que la voisine porte aussi : les deux tranches disent ici les mêmes paroles (u22, u26), à la même seconde.
check("T24 ROUGE→VERT : l'assemblage retire les tours de la zone recouverte qu'une des deux tranches porte déjà (arête au milieu de la zone) et les compte", () => {
  const a = assemblage([
    { index: { duree_s: 28 }, tours: [tour("00:00", "a0"), tour("00:18", "a18"), tour("00:22", "u22"), tour("00:26", "u26")] },
    { index: { debut_s: 20, duree_s: 40, recouvrement_s: 8 }, tours: [tour("00:02", "u22"), tour("00:06", "u26"), tour("00:12", "b32"), tour("00:30", "b50")] }], { du: 30 });
  ok(a.code === 0, `exit ${a.code}, ${a.stdout} ${a.stderr}`);
  const textes = [...a.md.matchAll(/— ([abu]\d+)\n/g)].map((m) => m[1]);
  // La zone recouverte va de 20 à 28 s ; l'arête est à 24 s. Gardés : la tranche 1 avant 24 s, la tranche 2 à partir de 24 s.
  ok(textes.join() === "a0,a18,u22,u26,b32,b50", textes.join());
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
// V23 (campagne trio-1.14) : un dossier propre par essai, le contexte par fichier, la provenance complète.
// ---------------------------------------------------------------------------------------------------------------------------------
const LANCEUR = join(SCRIPTS, "agent-tiers.mjs");
// Un espion chargé par NODE_OPTIONS : il consigne les arguments de chaque lancement d'agent-tiers.mjs (le lanceur), jamais ceux d'un autre processus.
const ESPION = join(T, "espion.js");
writeFileSync(ESPION, `if (/agent-tiers\\.mjs$/.test(process.argv[1] || "") && process.env.ESPION_ARGV) require("fs").appendFileSync(process.env.ESPION_ARGV, JSON.stringify(process.argv.slice(2)) + "\\n");\n`);
const avecPreload = (script) => `--require "${script.replace(/\\/g, "/")}"`;
// Les cas de V23 et V28 qui rejouent la chaîne coupent l'enregistrement de 75 s en une tranche (--tranche-s 80) ou en deux (--tranche-s 40) :
// un lancement du lanceur coûte plusieurs secondes sur un poste chargé, et la recette tient dans la limite que le self-test lui laisse.
check("V23 ROUGE→VERT : chaque essai travaille dans un dossier propre, qui ne porte que la tranche audio, le contexte de CET appel et la consigne du lanceur : ni l'ancien contexte, ni le transcript acquis, ni essais.jsonl, ni transcript-fail.json", () => {
  const c = chaine("v23-dossier");
  ok(c.run({ trancheS: "80", env: { FAUX_MARQUE: "v1" } }).code === 0, "essai 1 : chaîne de départ en échec");
  ok(lireJ(c.travail, "t01", "provenance.json").effort_demande === null, "sans --effort, effort_demande doit valoir null");
  const echec = c.run({ trancheS: "80", plus: ["--refaire-tranches", "1"], env: { FAUX_MODE: "plante:t01", FAUX_MARQUE: "v2" } });
  ok(echec.code === 4 && existsSync(join(c.travail, "t01", "transcript-fail.json")), `essai 2 en échec : exit ${echec.code}`);
  // L'essai 3 change de contexte (l'autre client) : le dossier de la tranche porte alors l'ancien contexte, le transcript acquis, l'échec et l'historique.
  const r3 = c.run({ trancheS: "80", contexte: ["--contexte", CONTEXTE_AUTRE], plus: ["--refaire-tranches", "1"], env: { FAUX_MARQUE: "v3" } });
  ok(r3.code === 0 && r3.j.verdict === "PASS", `essai 3 : exit ${r3.code}, ${r3.j.motif || r3.j.message || ""}`);
  const vus = listings(c.travail);
  ok(vus.length === 3, `${vus.length} essais vus (3 attendus)`);
  const permis = ["audio-t01.mp3", "CONSIGNE-AGENT.md", "contexte.txt"];
  vus.forEach((x, i) => {
    const intrus = x.fichiers.filter((f) => !permis.includes(f));
    ok(!intrus.length, `essai ${i + 1} : le dossier porte aussi ${intrus.join(", ")}`);
    ok(x.fichiers.includes("audio-t01.mp3"), `essai ${i + 1} : la tranche audio manque au dossier de l'essai`);
  });
  const lu = Object.values(vus[2].textes).join("\n");
  ok(!lu.includes("Quasar-Lumen") && lu.includes("Nébuleuse-Rouge"), "l'essai 3 voit encore le contexte du précédent, ou ne voit pas le sien");
  ok(vus[2].textes["contexte.txt"] === undefined || vus[2].textes["contexte.txt"].trim() === CONTEXTE_AUTRE, "le contexte.txt de l'essai 3 n'est pas celui de l'appel");
  ok(lire(c.travail, "t01", "contexte.txt").trim() === CONTEXTE_AUTRE && lire(c.travail, "t01", "transcript.json").includes("v3") && !existsSync(join(c.travail, "t01", "transcript-fail.json")),
    "le dossier actif de la tranche doit porter l'essai 3 (contexte, transcript), sans le fichier de l'échec");
  ok(lire(c.travail, "t01", "essais.jsonl").trim().split("\n").length === 3, "l'historique des 3 essais doit suivre le dossier actif");
});
// Le faux Antigravity de ce cas copie la consigne que le lanceur lui pose : la preuve que le contexte lu dans le fichier arrive à l'agent.
const FAUX_COPIE = join(T, "faux-copie-consigne.js");
writeFileSync(FAUX_COPIE, `const fs = require("fs"); fs.copyFileSync("CONSIGNE-AGENT.md", process.env.FAUX_COPIE); fs.writeFileSync("transcript.json", JSON.stringify({ tours: [{ t: "00:00", locuteur: "Alice", texte: "Bonjour à tous." }] })); process.stdout.write(JSON.stringify({ status: "SUCCESS", response: "ok" }));\n`);
check("V23 ROUGE→VERT : agent-tiers transcrire --fichier-contexte lit le texte comme --contexte (marque d'ordre, CRLF) ; les deux options s'excluent ; un fichier absent ou vide est refusé en code 2", () => {
  const env = poste("v23-lanceur");
  const dossier = join(T, "v23-lanceur-dossier"); mkdirSync(dossier, { recursive: true }); writeFileSync(join(dossier, "x.mp3"), mp3Factice(5));
  const f = join(T, "v23-contexte.txt"); writeFileSync(f, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(`${CONTEXTE_A}\r\n`)]));   // marque UTF-8 en octets
  const copie = join(T, "v23-consigne-copiee.md");
  const joue = (...a) => {
    const r = spawnSync(process.execPath, [LANCEUR, "transcrire", "--agent", "antigravity", "--dossier", dossier, "--audio", "x.mp3", "--delai", "40", "--objet", "recette", ...a],
      { encoding: "utf8", env: { ...env, AGENT_TIERS_AGY_JS: FAUX_COPIE, FAUX_COPIE: copie } });
    let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
    return { code: r.status, j, stdout: r.stdout || "" };
  };
  const bon = joue("--fichier-contexte", f);
  ok(bon.code === 0 && bon.j.verdict === "PASS", `--fichier-contexte : exit ${bon.code}, ${bon.j.verdict} ${bon.j.message || bon.j.motif || ""}`);
  ok(lire(copie).includes(`Contexte donné par l'appelant : ${CONTEXTE_A}\n\nÉcoute-le`), "le contexte du fichier n'est pas dans la consigne posée à l'agent, tel que --contexte l'y met");
  const deux = joue("--contexte", "un autre", "--fichier-contexte", f);
  ok(deux.code === 2 && deux.j.verdict === "REFUS" && /s'excluent/.test(deux.j.message || ""), `les deux options : exit ${deux.code}, ${deux.j.message}`);
  const absent = joue("--fichier-contexte", join(T, "v23-n-existe-pas.txt"));
  ok(absent.code === 2 && /--fichier-contexte/.test(absent.j.message || "") && !(absent.j.message || "").includes("v23-n-existe-pas"), `fichier absent : exit ${absent.code}, ${absent.j.message}`);
  const vide = join(T, "v23-contexte-vide.txt"); writeFileSync(vide, "  \r\n");
  const v = joue("--fichier-contexte", vide);
  ok(v.code === 2 && /--fichier-contexte/.test(v.j.message || ""), `fichier vide : exit ${v.code}, ${v.j.message}`);
  const relire = spawnSync(process.execPath, [LANCEUR, "relire", "--agent", "codex", "--dossier", dossier, "--consigne", f, "--fichier-contexte", f, "--objet", "recette"], { encoding: "utf8", env });
  ok(relire.status === 2 && /transcrire/.test(relire.stdout), `relire --fichier-contexte : exit ${relire.status} (l'option est du geste transcrire seulement)`);
});
check("V23 ROUGE→VERT : le contexte passe au lanceur par --fichier-contexte, jamais en argument ; la provenance enregistre l'effort demandé et le modèle effectif lu dans la sortie du lanceur ; une reprise les compare : un autre effort, ou un autre modèle effectif, refait la tranche et le dit", () => {
  const c = chaine("v23-provenance");
  const journal = join(T, "v23-argv.jsonl");
  const r1 = c.run({ trancheS: "40", plus: ["--effort", "high"], env: { NODE_OPTIONS: avecPreload(ESPION), ESPION_ARGV: journal } });
  ok(r1.code === 0 && r1.j.verdict === "PASS" && r1.j.decoupe.tranches === 2, `départ : exit ${r1.code}, ${r1.j.motif || r1.j.message || ""}`);
  // Le contexte ne figure dans aucun argument de ligne de commande du lanceur.
  // T21 (revue 20261217a) : le premier lancement du lanceur est la sonde d'etat --verifier, jouée avant la découpe ; viennent ensuite un lancement par tranche.
  const tous = lire(journal).trim().split("\n").map((l) => JSON.parse(l));
  ok(tous.length === 3 && tous[0][0] === "etat" && tous[0].includes("--verifier") && tous.slice(1).every((a) => a[0] === "transcrire"), `${tous.length} lancements du lanceur relevés (la sonde, puis 2 tranches attendus) : ${tous.map((a) => a[0]).join()}`);
  const lancements = tous.slice(1);
  for (const a of lancements) {
    ok(!a.includes("--contexte"), `le lancement porte --contexte : ${a.slice(0, 6).join(" ")}`);
    ok(!a.some((x) => /Quasar-Lumen|feuille de route du produit/.test(x)), "le texte du contexte est dans un argument de ligne de commande");
    ok(a.includes("--fichier-contexte"), "le lancement ne porte pas --fichier-contexte");
  }
  const p = lireJ(c.travail, "t01", "provenance.json"), lanceur = resultatActif(c.travail, "t01");   // le résultat du lanceur qui accompagne le transcript actif
  ok(p.effort_demande === "high" && typeof p.modele_effectif === "string" && p.modele_effectif !== "" && p.modele_effectif === lanceur.modele, `provenance : ${JSON.stringify(p)} ; modèle du lanceur ${lanceur.modele}`);
  const memes = c.run({ trancheS: "40", plus: ["--effort", "high"] });
  ok(memes.code === 0 && memes.j.tranches.every((t) => t.reprise) && appels(c.travail) === 2, `mêmes effort et modèle : ${appels(c.travail)} appels, ${JSON.stringify(memes.j.tranches)}`);
  const autreEffort = c.run({ trancheS: "40", plus: ["--effort", "low"] });
  ok(autreEffort.code === 0 && autreEffort.j.tranches.every((t) => !t.reprise && /effort demandé différent/.test(t.refaite_pour || "")) && appels(c.travail) === 4, `autre effort : ${JSON.stringify(autreEffort.j.tranches)}`);
  ok(lireJ(c.travail, "t01", "provenance.json").effort_demande === "low", "la provenance doit suivre le nouvel essai promu");
  const q = lireJ(c.travail, "t02", "provenance.json"); q.modele_effectif = "modele-fictif-d-avant";
  writeFileSync(join(c.travail, "t02", "provenance.json"), JSON.stringify(q));
  const autreModele = c.run({ trancheS: "40", plus: ["--effort", "low"] });
  ok(autreModele.code === 0 && autreModele.j.tranches.map((t) => t.reprise).join() === "true,false" && /modèle effectif différent/.test(autreModele.j.tranches[1].refaite_pour || "") && appels(c.travail) === 5,
    `autre modèle effectif : ${JSON.stringify(autreModele.j.tranches)}`);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// V24 (campagne trio-1.14) : le chevauchement ne retire un tour que si la tranche voisine en porte un équivalent.
// ---------------------------------------------------------------------------------------------------------------------------------
// Deux tranches : la première couvre 0 à 100 s, la seconde 90 à 150 s (10 s recouverts, arête à 95 s).
const deuxTranches = (t1, t2) => assemblage([{ index: { duree_s: 100 }, tours: t1 }, { index: { debut_s: 90, duree_s: 60, recouvrement_s: 10 }, tours: t2 }], { du: 100 });
const compte = (md, texte) => md.split(texte).length - 1;
check("V24 ROUGE→VERT : une réplique que les deux tranches portent à 94 s et 96 s autour de la coupure (95 s) est gardée une fois : elle n'est plus retirée des deux côtés", () => {
  const a = deuxTranches([tour("00:10", "intro"), tour("01:36", "Merci beaucoup pour cette présentation")], [tour("00:04", "Merci beaucoup pour cette présentation."), tour("00:30", "suite")]);
  ok(a.code === 0, `exit ${a.code}, ${a.stdout} ${a.stderr}`);
  ok(compte(a.md, "Merci beaucoup pour cette présentation") === 1, `la réplique est écrite ${compte(a.md, "Merci beaucoup pour cette présentation")} fois (1 attendue)`);
  ok(a.j.tours === 3 && a.j.tours_chevauchement === 1, `tours ${a.j.tours}, chevauchement ${a.j.tours_chevauchement}`);
});
check("V24 ROUGE→VERT : une tranche voisine manquante ne retire rien : le dernier mot de la première tranche et le premier de la seconde restent", () => {
  const a = deuxTranches([tour("00:10", "intro"), tour("01:36", "dernier mot de la première tranche")], []);
  ok(a.code === 4 && a.md.includes("dernier mot de la première tranche") && a.j.tours_chevauchement === 0, `voisine suivante manquante : exit ${a.code}, ${a.stdout}`);
  const b = deuxTranches([], [tour("00:01", "premier mot de la seconde tranche"), tour("00:30", "suite")]);
  ok(b.code === 4 && b.md.includes("premier mot de la seconde tranche") && b.j.tours_chevauchement === 0, `voisine précédente manquante : exit ${b.code}, ${b.stdout}`);
});
check("V24 ROUGE→VERT : un tour à repère illisible n'est jamais retiré comme chevauchement (il prend la place du précédent, comme avant)", () => {
  const a = deuxTranches([tour("00:10", "intro")], [tour("bientôt", "Parole sans repère lisible"), tour("00:30", "suite")]);
  ok(a.md.includes("Parole sans repère lisible") && a.j.tours_chevauchement === 0 && a.j.reperes_ecartes === 1, `exit ${a.code}, ${a.stdout}`);
});
check("V24 ROUGE→VERT : sans équivalent (texte différent à la même seconde, ou même texte à plus de 5 s), un tour de la zone recouverte est gardé", () => {
  const a = deuxTranches([tour("01:36", "Je valide le plan")], [tour("00:04", "On passe au budget"), tour("00:40", "suite")]);
  ok(a.md.includes("Je valide le plan") && a.md.includes("On passe au budget") && a.j.tours_chevauchement === 0, `texte différent : ${a.stdout}`);
  const b = deuxTranches([tour("01:36", "Oui, d'accord.")], [tour("00:00", "Oui, d'accord."), tour("00:40", "suite")]);   // 96 s et 90 s : 6 s d'écart
  ok(compte(b.md, "Oui, d'accord.") === 2 && b.j.tours_chevauchement === 0, `même texte à 6 s : ${compte(b.md, "Oui, d'accord.")} fois, ${b.stdout}`);
  const c = deuxTranches([tour("01:36", "Oui, d'accord.")], [tour("00:08", "oui d accord"), tour("00:40", "suite")]);   // 96 s et 98 s, ponctuation et casse près
  ok(c.j.tours_chevauchement === 1 && c.j.tours === 2, `même texte à 2 s, à la ponctuation près : chevauchement ${c.j.tours_chevauchement}, tours ${c.j.tours}`);
});
// T24 (revue 20261217a) : deux répliques à 0,94 de ressemblance qui se contredisent (négation, nombre) étaient fondues en une ; la zone recouverte les garde toutes deux.
check("T24 (revue 20261217a) ROUGE→VERT : une négation de différence (« validons » contre « ne validons pas », « oui » contre « non ») empêche la fusion des deux répliques de la zone recouverte ; le même texte est toujours fondu", () => {
  const sans = "Nous validons le budget de cinq mille euros pour le projet.", avec = "Nous ne validons pas le budget de cinq mille euros pour le projet.";
  const a = deuxTranches([tour("01:36", sans)], [tour("00:04", avec), tour("00:40", "suite")]);   // 96 s et 94 s : 0,94 de ressemblance
  ok(a.j.tours_chevauchement === 0 && a.j.tours === 3 && a.md.includes(sans) && a.md.includes(avec), `négation : chevauchement ${a.j.tours_chevauchement}, tours ${a.j.tours}, ${a.stdout}`);
  const b = deuxTranches([tour("01:36", "Oui, je valide le plan.")], [tour("00:04", "Non, je valide le plan."), tour("00:40", "suite")]);
  ok(b.j.tours_chevauchement === 0 && b.j.tours === 3, `oui contre non : chevauchement ${b.j.tours_chevauchement}, tours ${b.j.tours}`);
  const c = deuxTranches([tour("01:36", avec)], [tour("00:04", avec), tour("00:40", "suite")]);
  ok(c.j.tours_chevauchement === 1 && c.j.tours === 2 && compte(c.md, avec) === 1, `même négation : chevauchement ${c.j.tours_chevauchement}, tours ${c.j.tours}`);
});
check("T24 (revue 20261217a) ROUGE→VERT : un nombre de différence (« 5 000 » contre « 50 000 euros », « 17 » contre « 27 mai ») empêche la fusion ; « 5 000 » contre « 5000 » reste une même réplique", () => {
  const cinq = "Le budget du projet est fixé à 5 000 euros pour cette année.", cinquante = "Le budget du projet est fixé à 50 000 euros pour cette année.";
  const a = deuxTranches([tour("01:36", cinq)], [tour("00:04", cinquante), tour("00:40", "suite")]);
  ok(a.j.tours_chevauchement === 0 && a.j.tours === 3 && a.md.includes(cinq) && a.md.includes(cinquante), `montant : chevauchement ${a.j.tours_chevauchement}, tours ${a.j.tours}, ${a.stdout}`);
  const b = deuxTranches([tour("01:36", "La réunion de cadrage aura lieu le 17 mai prochain à Lyon.")], [tour("00:04", "La réunion de cadrage aura lieu le 27 mai prochain à Lyon."), tour("00:40", "suite")]);
  ok(b.j.tours_chevauchement === 0 && b.j.tours === 3, `date : chevauchement ${b.j.tours_chevauchement}, tours ${b.j.tours}`);
  const c = deuxTranches([tour("01:36", cinq)], [tour("00:04", cinq.replace("5 000", "5000")), tour("00:40", "suite")]);
  ok(c.j.tours_chevauchement === 1 && c.j.tours === 2, `même montant écrit sans espace : chevauchement ${c.j.tours_chevauchement}, tours ${c.j.tours}`);
});
check("V24 ROUGE→VERT : decouper.py rend une seule tranche quand la durée totale tient dans --tranche-s, même avec un chevauchement ; la chaîne complète en dit autant", () => {
  const f = join(T, "travail-decouper-une"); mkdirSync(f, { recursive: true });
  const r = spawnSync(PYTHON, ["-I", DECOUPEUR, "--audio", AUDIO, "--travail", join(f, "a"), "--tranche-s", "80", "--chevauchement-s", "10"], { encoding: "utf8" });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  ok(r.status === 0 && j.tranches.length === 1 && j.tranches[0].recouvrement_s === 0 && Math.abs(j.tranches[0].duree_s - 75.024) < 0.001, `75 s sous --tranche-s 80 et 10 s de chevauchement : exit ${r.status}, ${j.tranches ? j.tranches.length : r.stdout} tranche(s)`);
  const c = chaine("v24-une");
  const x = c.run({ trancheS: "80", plus: ["--chevauchement-s", "10"] });
  ok(x.code === 0 && x.j.decoupe.tranches === 1 && x.j.assemblage.tours === 3 && x.j.assemblage.tours_chevauchement === 0, `chaîne : exit ${x.code}, ${JSON.stringify(x.j.decoupe)}`);
  const deux = spawnSync(PYTHON, ["-I", DECOUPEUR, "--audio", AUDIO, "--travail", join(f, "b"), "--tranche-s", "50", "--chevauchement-s", "10"], { encoding: "utf8" });
  let k = {}; try { k = JSON.parse(deux.stdout); } catch { /* jugé par le code */ }
  ok(deux.status === 0 && k.tranches.length === 2, `75 s sous --tranche-s 50 : ${k.tranches ? k.tranches.length : deux.stdout} tranche(s) (2 attendues, la durée ne tient pas)`);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// V28 (campagne trio-1.14) : la promotion est atomique ; les sorties ne portent plus le motif libre du lanceur.
// ---------------------------------------------------------------------------------------------------------------------------------
// Un préchargement qui coupe la chaîne (et seulement elle) AVANT sa N-ième opération d'écriture sur un chemin de la tranche 2 : renommage, écriture,
// ajout, suppression, copie, création de dossier. COUPURE_N=0 ne coupe pas et dénombre ces opérations dans COUPURE_JOURNAL.
const COUPURE = join(T, "coupure.js");
writeFileSync(COUPURE, `const fs = require("fs");
if (/transcrire-reunion\\.mjs$/.test(process.argv[1] || "") && process.env.COUPURE_MOTIF) {
  const motif = process.env.COUPURE_MOTIF, n = Number(process.env.COUPURE_N || 0), journal = process.env.COUPURE_JOURNAL, ajouter = fs.appendFileSync;
  let vu = 0;
  for (const nom of ["renameSync", "writeFileSync", "appendFileSync", "rmSync", "copyFileSync", "mkdirSync", "unlinkSync", "rmdirSync", "cpSync", "linkSync"]) {
    const f = fs[nom];
    if (typeof f !== "function") continue;
    fs[nom] = function (...a) {
      if (a.some((x) => typeof x === "string" && x !== journal && x.includes(motif))) {
        vu++;
        if (journal) ajouter(journal, nom + " " + vu + "\\n");
        if (n && vu === n) process.exit(99);
      }
      return f.apply(this, a);
    };
  }
  require("module").syncBuiltinESMExports();
}
`);
/** L'état que lit un lecteur de la tranche : transcript, contexte, provenance et résultat du lanceur, chacun rattaché à l'essai qui l'a écrit. */
const etatTranche = (travail, d) => {
  const a = dossierActif(travail, d);
  if (!a) return { coherent: false, mesure: "ni le dossier de la tranche ni son ancien : aucun état lisible", marque: null };
  const marque = (texte) => (/\b(v\d)\b/.exec(texte || "") || [])[1] || null;
  let transcript, prov, res;
  try { transcript = lire(a, "transcript.json"); prov = lireJ(a, "provenance.json"); res = resultatActif(travail, d); } catch (e) { return { coherent: false, mesure: `un élément de l'état manque : ${e.code || e.message}`, marque: null }; }
  const t = marque(transcript), r = marque(res.reponse), p = prov.essai === 1 ? "v1" : prov.essai === 2 ? "v2" : null;
  const contexte = lire(a, "contexte.txt").trim() === CONTEXTE_A;
  return { coherent: Boolean(t) && t === r && t === p && contexte, marque: t, mesure: `transcript ${t}, résultat du lanceur ${r}, provenance de l'essai ${prov.essai} (${p}), contexte ${contexte ? "juste" : "autre"}` };
};
// Les coupures sont indépendantes : chacune a son dossier de travail (copie de celui de départ) et se joue en parallèle, par groupes de 4.
await checkAsync("V28 ROUGE→VERT : coupée avant chacune de ses opérations d'écriture sur la tranche 2, la chaîne laisse l'ancien essai entier ou le nouveau entier (jamais un mélange), et la reprise suivante rend PASS", async () => {
  const TR = "40";                         // 75 s en 2 tranches : la tranche refaite est la 2
  const MODELE = ["--modele", "modele-fictif-28"];   // demandé : une reprise n'a pas à lire le modèle effectif par un lancement à blanc (plusieurs secondes de moins chacune)
  const base = chaine("v28-base");
  ok(base.run({ trancheS: TR, plus: MODELE, env: { FAUX_MARQUE: "v1" } }).code === 0, "essai de départ en échec");
  ok(etatTranche(base.travail, "t02").coherent, "l'état de départ doit être cohérent");
  const copie = (nom) => { const c = chaine(`v28-${nom}`); rmSync(c.travail, { recursive: true, force: true }); cpSync(base.travail, c.travail, { recursive: true }); return c; };
  const refaire = (c, extra) => c.runAsync({ trancheS: TR, plus: ["--refaire-tranches", "2", ...MODELE], env: { NODE_OPTIONS: avecPreload(COUPURE), COUPURE_MOTIF: "t02", FAUX_MARQUE: "v2", ...extra } });
  const journal = join(T, "v28-journal.txt");
  const sansCoupure = copie("entier");
  const entier = await refaire(sansCoupure, { COUPURE_JOURNAL: journal });
  ok(entier.code === 0 && entier.j.verdict === "PASS" && etatTranche(sansCoupure.travail, "t02").marque === "v2", `essai sans coupure : exit ${entier.code}`);
  const total = lire(journal).trim().split("\n").length;
  ok(total >= 4, `${total} opérations d'écriture dénombrées sur la tranche 2 (4 au moins attendues : le préchargement ne coupe rien ?)`);
  // Une coupure se juge à chaque opération ; la reprise (une chaîne entière) ne se joue qu'une fois par situation du disque : mêmes dossiers de la
  // tranche 2, mêmes fichiers dedans, même essai lu.
  const signature = (c, marque) => readdirSync(c.travail).filter((x) => /^t02/.test(x)).sort().map((x) => `${x}[${readdirSync(join(c.travail, x)).sort().join(",")}]`).join("|") + `=${marque}`;
  const vus = new Array(total), reprises = new Set();
  const coupure = async (n) => {
    const c = copie(`coupure-${n}`);
    const r = await refaire(c, { COUPURE_N: String(n) });
    ok(r.code === 99, `coupure avant l'opération ${n}/${total} : la chaîne n'a pas été coupée (exit ${r.code})`);
    const e = etatTranche(c.travail, "t02");
    ok(e.coherent, `coupure avant l'opération ${n}/${total} : état mêlé ou illisible : ${e.mesure}`);
    vus[n - 1] = e.marque;
    const situation = signature(c, e.marque);
    if (reprises.has(situation)) return;
    reprises.add(situation);
    const suite = await c.runAsync({ trancheS: TR, plus: MODELE, env: { FAUX_MARQUE: "v2" } });
    ok(suite.code === 0 && suite.j.verdict === "PASS", `reprise après la coupure ${n} : exit ${suite.code}, ${suite.j.motif || suite.j.message || ""}`);
    ok(etatTranche(c.travail, "t02").coherent && lire(c.md).split("\n").filter((l) => /audio-t0[12]\.mp3/.test(l)).length === 2, `reprise après la coupure ${n} : état final mêlé ou transcript incomplet`);
    ok(readdirSync(c.travail).filter((x) => /^t\d+\.(acquis|essai-\d+)$/.test(x)).length === 0, `reprise après la coupure ${n} : un dossier d'essai ou d'ancien essai reste dans le dossier de travail`);
  };
  for (let n = 1; n <= total; n += 4) await Promise.all(Array.from({ length: Math.min(4, total - n + 1) }, (_, i) => coupure(n + i)));
  ok(vus.includes("v1") && vus.includes("v2"), `les coupures doivent voir l'ancien essai (avant la bascule) et le nouveau (après) : ${[...new Set(vus)].join(", ")}`);
  console.log(`    (${total} coupures jouées, états lus : ${vus.join(" ")} ; ${reprises.size} situations du disque distinctes reprises)`);
});
check("V28 ROUGE→VERT : les sorties de la chaîne ne recopient pas le motif libre du lanceur (agent qui n'entend pas, horodatages hors audio, nom interdit) : un code de motif, les comptes, le fichier de détail", () => {
  // Un agent qui n'entend pas l'audio : son texte libre est écrit au résultat du lanceur, sur disque, jamais aux sorties.
  const a = chaine("v28-erreur");
  const ra = a.run({ trancheS: "80", env: { FAUX_ERREUR: "Je ne reconnais pas la voix de Mélusine-Inventée dans cet enregistrement" } });
  ok(ra.code === 1 && ra.j.verdict === "FAIL", `agent qui n'entend pas : exit ${ra.code}, ${ra.j.motif || ra.j.message || ""}`);
  for (const [nom, texte] of [["stdout", ra.stdout], ["--sortie", lire(a.sortie)], ["stderr", ra.stderr]]) ok(!texte.includes("Mélusine-Inventée") && !texte.includes("ne pas entendre"), `${nom} recopie le motif du lanceur`);
  ok(ra.j.tranches.every((t) => t.verdict === "FAIL" && t.motif_code === "audio_non_entendu" && !("motif" in t) && t.detail === `resultats/t0${t.tranche}.essai-1.json`), JSON.stringify(ra.j.tranches));
  ok(lire(a.travail, "resultats", "t01.essai-1.json").includes("Mélusine-Inventée"), "le motif complet du lanceur doit rester dans le fichier de détail, sur disque");
  // Des horodatages au-delà de l'audio : PARTIEL, le code dit la cause, les comptes (tours, couverture) restent.
  const b = chaine("v28-derive");
  const rb = b.run({ trancheS: "80", env: { FAUX_ETIREMENT: "1.25" } });
  ok(rb.code === 4 && rb.j.verdict === "PARTIEL", `dérive : exit ${rb.code}`);
  ok(rb.j.tranches.every((t) => t.motif_code === "horodatages_hors_audio" && !("motif" in t) && t.controle && t.controle.tours === 3 && typeof t.controle.couverture === "string"), JSON.stringify(rb.j.tranches));
  ok(!rb.stdout.includes("au-delà de l'audio : dernier à"), "stdout recopie le motif du lanceur");
  // Le lanceur refuse la tranche (porte des noms) : un code, pas son message.
  const c = chaine("v28-refus");
  const rc = c.run({ trancheS: "80", contexte: ["--contexte", "Atelier fictif chez Zorglub-Fictif, un client réel."] });
  ok(rc.code === 2 && rc.j.verdict === "REFUS" && rc.j.motif_code === "nom_interdit" && rc.j.tranche === 1 && rc.j.detail === "resultats/t01.essai-1.json", `refus : exit ${rc.code}, ${rc.stdout.slice(0, 400)}`);
  for (const [nom, texte] of [["stdout", rc.stdout], ["--sortie", lire(c.sortie)]]) ok(!texte.includes("Zorglub-Fictif") && !texte.includes("nom interdit trouvé") && !texte.includes("essai-1.contexte"), `${nom} recopie le message du lanceur`);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// T21 (revue 20261217a) : la sonde d'Antigravity avant la découpe ; la demande et l'essai dans le journal du lanceur.
// ---------------------------------------------------------------------------------------------------------------------------------
check("T21 (revue 20261217a) ROUGE→VERT : la sonde d'Antigravity est jouée avant la découpe ; en échec, la chaîne s'arrête en code 1 avec le motif de la sonde, sans rien découper ni écrire ; réussie, elle se dit dans la sortie", () => {
  const e = chaine("t21-sonde-echec");
  const r = e.run({ env: { FAUX_SONDE: "echec" } });
  ok(r.code === 1 && r.j.verdict === "FAIL" && r.j.motif_code === "sonde_en_echec" && r.j.transcript_ecrit === false, `exit ${r.code}, ${r.stdout.slice(0, 400)}`);
  ok(r.j.sonde && r.j.sonde.agent === "antigravity" && r.j.sonde.jouee === true && r.j.sonde.ok === false && /statut ERROR/.test(r.j.sonde.motif) && /sonde d'Antigravity est en échec/.test(r.j.motif), JSON.stringify(r.j));
  ok(!existsSync(e.travail) && !existsSync(e.md), "le dossier de travail ou le transcript a été écrit malgré la sonde en échec");
  for (const [nom, texte] of [["stdout", r.stdout], ["--sortie", lire(e.sortie)]]) for (const interdit of ["Zéphyr-Orion", "Zacharie", "Quasar-Lumen"]) ok(!texte.includes(interdit), `${nom} recopie « ${interdit} »`);
  const v = chaine("t21-sonde-vert");
  const rv = v.run();
  ok(rv.code === 0 && rv.j.verdict === "PASS" && rv.j.sonde && rv.j.sonde.ok === true && rv.j.sonde.jouee === true, `exit ${rv.code}, sonde ${JSON.stringify(rv.j.sonde)}`);
  const sondes = lire(v.sondes).trim().split("\n").map((l) => JSON.parse(l));
  ok(sondes.length === 1 && sondes[0].index_existait === false, `la sonde doit être jouée une fois, avant que index.json (la découpe) existe : ${JSON.stringify(sondes)}`);
});
check("T21 (revue 20261217a) ROUGE→VERT : Antigravity non connecté : la chaîne ne s'arrête pas sur la sonde, elle découpe et rend ABSENT comme avant", () => {
  const c = chaine("t21-non-connecte");
  rmSync(join(T, "poste-t21-non-connecte", ".gemini", "antigravity-cli", "settings.json"));   // le fichier que la connexion pose : Antigravity n'est plus connecté
  const r = c.run();
  ok(r.code === 0 && r.j.verdict === "ABSENT" && r.j.decoupe.tranches === 3, `exit ${r.code}, ${r.stdout.slice(0, 300)}`);
  ok(r.j.sonde && r.j.sonde.jouee === false && r.j.sonde.ok === null && /non connecté/.test(r.j.sonde.motif) && !existsSync(c.sondes), `sonde : ${JSON.stringify(r.j.sonde)}`);
});
// Lot 1 du challenge ISTO (1.20.0, contrainte « aucun nom de client chez un tiers ») : le contexte d'une réunion nomme le client ; sans table des noms, le lanceur
// n'envoie plus rien (NON_VERIFIE) et la chaîne s'arrête comme pour un agent absent, au lieu de compter des tranches en échec.
check("Contrainte « aucun nom de client chez un tiers » ROUGE→VERT : sans table des noms sur le poste, aucune tranche ne part chez Antigravity ; la chaîne rend NON_VERIFIE en code 0, sans transcript, la découpe gardée", () => {
  const c = chaine("isto-sans-table");
  const r = c.run({ env: { FORGE_NOMS_INTERDITS: join(T, "table-absente.json"), FORGE_PRODUITS_PSEUDO: join(T, "table-absente.json"), FORGE_ROOT: join(T, "racine-sans-canal") } });
  ok(r.code === 0 && r.j.verdict === "NON_VERIFIE" && r.j.motif_code === "porte_non_verifiee" && /aucune tranche n'est envoyée/.test(r.j.message || "") && !existsSync(c.md), `exit ${r.code}, ${r.stdout.slice(0, 400)}`);
  ok(!existsSync(join(c.travail, "appels.txt")) && existsSync(join(c.travail, "index.json")), "une tranche est partie chez le faux Antigravity, ou la découpe n'est pas gardée");
  for (const [nom, texte] of [["stdout", r.stdout], ["--sortie", lire(c.sortie)]]) for (const interdit of ["Zéphyr-Orion", "Zacharie", "Quasar-Lumen"]) ok(!texte.includes(interdit), `${nom} recopie « ${interdit} »`);
});
// TF-3285 : la chaîne n'emploie qu'Antigravity, sa sonde ne vise que lui ; une reprise sans tranche à transcrire n'appelle aucun agent, donc ne sonde rien.
const FAUX_CODEX_SONDE = join(T, "faux-codex-sonde.js");
writeFileSync(FAUX_CODEX_SONDE, `require("fs").appendFileSync(process.env.FAUX_CODEX_TRACE, process.argv.slice(2).join(" ") + "\\n"); process.stderr.write("Logged in using ChatGPT");\n`);
check("TF-3285 ROUGE→VERT : la sonde de la chaîne ne vise qu'Antigravity : un Codex installé et connecté n'est ni détecté ni lancé (ni `login status` ni invite)", () => {
  const c = chaine("tf3285-sans-codex");
  const H = join(T, "poste-tf3285-sans-codex"), trace = join(T, "tf3285-codex-trace.txt");
  mkdirSync(join(H, ".codex"), { recursive: true }); writeFileSync(join(H, ".codex", "auth.json"), "{}");
  const r = c.run({ env: { AGENT_TIERS_CODEX_JS: FAUX_CODEX_SONDE, FAUX_CODEX_TRACE: trace } });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.sonde && r.j.sonde.jouee === true && r.j.sonde.ok === true, `exit ${r.code}, ${r.stdout.slice(0, 300)}`);
  ok(!existsSync(trace), `la chaîne a fait lancer Codex : ${existsSync(trace) ? lire(trace).slice(0, 200) : ""}`);
  ok(lire(c.sondes).trim().split("\n").length === 1, "la sonde d'Antigravity doit être jouée une fois");
});
check("TF-3285 ROUGE→VERT : une reprise sans tranche à transcrire ne sonde aucun agent et le dit (même avec une sonde qui échouerait) ; une reprise qui refait une tranche sonde, et s'arrête sans rien transcrire si la sonde échoue", () => {
  const c = chaine("tf3285-reprise");
  const r1 = c.run();
  ok(r1.code === 0 && r1.j.verdict === "PASS" && r1.j.sonde.jouee === true, `départ : exit ${r1.code}, ${r1.j.motif || ""}`);
  const sondesAvant = lire(c.sondes).trim().split("\n").length, appelsAvant = appels(c.travail);
  const r2 = c.run({ env: { FAUX_SONDE: "echec" } });
  ok(r2.code === 0 && r2.j.verdict === "PASS" && r2.j.tranches.length === 3 && r2.j.tranches.every((t) => t.reprise === true), `reprise complète : exit ${r2.code}, ${r2.stdout.slice(0, 300)}`);
  ok(r2.j.sonde && r2.j.sonde.jouee === false && r2.j.sonde.ok === null && /sans tranche à transcrire/.test(r2.j.sonde.motif), `la sortie doit dire qu'aucune sonde n'a été jouée : ${JSON.stringify(r2.j.sonde)}`);
  ok(lire(c.sondes).trim().split("\n").length === sondesAvant && appels(c.travail) === appelsAvant, "une sonde ou un appel d'agent a eu lieu à la reprise complète");
  const md = lire(c.md);
  const r3 = c.run({ plus: ["--refaire-tranches", "2"], env: { FAUX_SONDE: "echec" } });
  ok(r3.code === 1 && r3.j.motif_code === "sonde_en_echec" && r3.j.sonde.jouee === true && r3.j.sonde.ok === false && /tranche\(s\) à transcrire n'est lancée/.test(r3.j.motif), `reprise avec une tranche à refaire : exit ${r3.code}, ${r3.stdout.slice(0, 400)}`);
  ok(appels(c.travail) === appelsAvant && lire(c.md) === md, "une tranche a été transcrite ou le transcript réécrit malgré la sonde en échec");
});
check("T21 (revue 20261217a) ROUGE→VERT : le journal du lanceur porte, pour chaque tranche, la demande de la réunion (12 hexadécimaux, la même partout, gardée à la reprise) et le numéro d'essai de la tranche", () => {
  const c = chaine("t21-journal");
  const lignes = () => lire(c.journal).trim().split("\n").map((l) => JSON.parse(l)).filter((x) => x.geste === "transcrire");
  const r1 = c.run();
  ok(r1.code === 0 && r1.j.verdict === "PASS", `départ : exit ${r1.code}, ${r1.j.motif || ""}`);
  const l1 = lignes();
  ok(l1.length === 3 && l1.every((x) => /^[0-9a-f]{12}$/.test(x.demande) && x.essai === 1) && new Set(l1.map((x) => x.demande)).size === 1, `journal : ${JSON.stringify(l1.map((x) => [x.demande, x.essai]))}`);
  ok(r1.j.reunion.demande === l1[0].demande && lireJ(c.travail, "demande.json").demande === l1[0].demande, `la sortie et demande.json doivent porter la demande du journal : ${r1.j.reunion.demande}`);
  const r2 = c.run({ plus: ["--refaire-tranches", "2"] });
  ok(r2.code === 0 && r2.j.verdict === "PASS" && r2.j.reunion.demande === l1[0].demande, `reprise : exit ${r2.code}, demande ${r2.j.reunion.demande}`);
  const l2 = lignes();
  ok(l2.length === 4 && l2[3].essai === 2 && l2[3].demande === l1[0].demande, `la tranche refaite doit être au journal en essai 2, sous la même demande : ${JSON.stringify(l2.map((x) => [x.demande, x.essai]))}`);
  const autre = chaine("t21-journal-autre").run();
  ok(autre.code === 0 && /^[0-9a-f]{12}$/.test(autre.j.reunion.demande) && autre.j.reunion.demande !== l1[0].demande, `une autre réunion doit avoir sa demande : ${autre.j.reunion.demande}`);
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
check("B16 ROUGE→VERT : « deux cent quarante-sept mille » contre « 247 000 » et « dix-sept » contre « 17 » font des erreurs au taux brut, aucune au taux hors nombres", () => {
  const ref = { tours: [{ t: "00:00", locuteur: "Alice", texte: "Le budget est de deux cent quarante-sept mille euros, le dix-sept mai, pour un an." }] };
  const r = mesurer({ tours: [{ t: "00:00", locuteur: "Alice", texte: "Le budget est de 247 000 euros, le 17 mai, pour un an." }] }, ref);
  ok(r.code === 0 && r.j.mots.wer > 0.3, `taux brut attendu au-dessus de 0,3 : ${JSON.stringify(r.j.mots)}`);
  const h = r.j.mots_hors_nombres;
  ok(h && h.reference === 10 && h.hypothese === 10 && h.wer === 0, `taux hors nombres : ${JSON.stringify(h)}`);
  const faux = mesurer({ tours: [{ t: "00:00", locuteur: "Alice", texte: "Le budget est de 247 000 dollars, le 17 mai, pour un an." }] }, ref);
  ok(faux.j.mots_hors_nombres.substitutions === 1 && faux.j.mots_hors_nombres.wer === 0.1, `un mot faux hors nombres reste compté : ${JSON.stringify(faux.j.mots_hors_nombres)}`);
});
// T17 (revue 20261217a) : le taux hors nombres retire les nombres des deux côtés, donc « 5 000 euros » et « 50 000 euros » y sont identiques. La mesure
// `valeurs` lit les montants, dates, pourcentages, durées et nombres (chiffres ou lettres) et les compare à côté, sans toucher aux deux taux.
const un = (texte) => ({ tours: [{ t: "00:00", locuteur: "Alice", texte }] });
check("T17 (revue 20261217a) ROUGE→VERT : « 5 000 euros » contre « 50 000 euros » : 0 erreur au taux hors nombres, 1 erreur de valeur (1 substitution, un montant) ; les taux de mots ne changent pas de forme", () => {
  const r = mesurer(un("Le budget est de 50 000 euros."), un("Le budget est de 5 000 euros."));
  ok(r.code === 0 && r.j.mots_hors_nombres.wer === 0, `taux hors nombres : ${JSON.stringify(r.j.mots_hors_nombres)}`);
  const v = r.j.valeurs;
  ok(v && v.reference === 1 && v.hypothese === 1 && v.substitutions === 1 && v.omissions === 0 && v.insertions === 0 && v.erreurs === 1 && v.taux === 1, `valeurs : ${JSON.stringify(v)}`);
  ok(v.par_categorie.montants.reference === 1 && v.par_categorie.montants.erreurs === 1 && v.par_categorie.dates.erreurs === 0, JSON.stringify(v.par_categorie));
  ok(JSON.stringify(v.ecarts) === JSON.stringify([{ categorie: "montants", type: "substitution", reference: "5000 eur", hypothese: "50000 eur" }]), JSON.stringify(v.ecarts));
  ok(Object.keys(r.j.mots).join() === "reference,hypothese,substitutions,omissions,insertions,wer" && Object.keys(r.j.mots_hors_nombres).join() === "reference,hypothese,substitutions,omissions,insertions,wer",
    `les clés des taux de mots ont changé : ${Object.keys(r.j.mots)} | ${Object.keys(r.j.mots_hors_nombres)}`);
  const juste = mesurer(un("Le budget est de 5 000 euros."), un("Le budget est de 5 000 euros."));
  ok(juste.j.valeurs.erreurs === 0 && juste.j.valeurs.taux === 0 && juste.j.valeurs.reference === 1, JSON.stringify(juste.j.valeurs));
});
check("T17 (revue 20261217a) ROUGE→VERT : un nombre écrit en lettres d'un côté et en chiffres de l'autre n'est pas une erreur de valeur (montant, date, pourcentage, durée, décimal, date numérique) ; « 5000 » et « 5 000 » non plus", () => {
  const paires = [
    ["Le budget est de deux cent quarante-sept mille euros, le dix-sept mai, pour un an.", "Le budget est de 247 000 euros, le 17 mai, pour 1 an.", 3],
    ["Une remise de cinq pour cent sur quatre-vingt-dix-sept jours.", "Une remise de 5 % sur 97 jours.", 2],
    ["Nous sommes quatre-vingts, soixante et onze et mille deux cents.", "Nous sommes 80, 71 et 1 200.", 3],
    ["Un budget de deux virgule cinq millions d'euros.", "Un budget de 2,5 millions d'euros.", 1],
    ["La réunion aura lieu le 17/05/2026.", "La réunion aura lieu le dix-sept mai deux mille vingt-six.", 2],
    ["Un budget de 5000 euros.", "Un budget de 5 000 euros.", 1]];
  for (const [ref, hyp, attendu] of paires) {
    const r = mesurer(un(hyp), un(ref));
    ok(r.code === 0 && r.j.valeurs.erreurs === 0 && r.j.valeurs.reference === attendu && r.j.valeurs.hypothese === attendu, `« ${ref} » contre « ${hyp} » : ${JSON.stringify(r.j.valeurs)}`);
  }
});
check("T17 (revue 20261217a) ROUGE→VERT : une date, un pourcentage, une unité ou une durée faux, un nombre omis ou ajouté sont comptés, par catégorie", () => {
  const date = mesurer(un("La réunion est le 27 mai."), un("La réunion est le 17 mai.")).j.valeurs;
  ok(date.erreurs === 1 && date.par_categorie.dates.erreurs === 1 && date.par_categorie.dates.reference === 1, `date : ${JSON.stringify(date)}`);
  const pct = mesurer(un("Une remise de 15 %."), un("Une remise de 5 %.")).j.valeurs;
  ok(pct.erreurs === 1 && pct.par_categorie.pourcentages.erreurs === 1, `pourcentage : ${JSON.stringify(pct)}`);
  const unite = mesurer(un("Un budget de 5 000 dollars."), un("Un budget de 5 000 euros.")).j.valeurs;
  ok(unite.erreurs === 1 && unite.substitutions === 1 && unite.par_categorie.montants.erreurs === 1, `unité : ${JSON.stringify(unite)}`);
  const duree = mesurer(un("Un délai de 4 semaines."), un("Un délai de 4 jours.")).j.valeurs;
  ok(duree.erreurs === 1 && duree.par_categorie.durees.erreurs === 1, `durée : ${JSON.stringify(duree)}`);
  const omis = mesurer(un("Un délai de 3 jours."), un("Un délai de 3 jours et un budget de 5 000 euros.")).j.valeurs;
  ok(omis.reference === 2 && omis.omissions === 1 && omis.erreurs === 1 && omis.taux === 0.5 && omis.par_categorie.montants.erreurs === 1, `omission : ${JSON.stringify(omis)}`);
  const ajoute = mesurer(un("Un délai de 3 jours et un budget de 5 000 euros."), un("Un délai de 3 jours.")).j.valeurs;
  ok(ajoute.insertions === 1 && ajoute.erreurs === 1 && ajoute.taux === 1, `insertion : ${JSON.stringify(ajoute)}`);
  const aucune = mesurer(un("Bonjour tout le monde."), un("Bonjour tout le monde.")).j.valeurs;
  ok(aucune.reference === 0 && aucune.erreurs === 0 && aucune.taux === null, `sans valeur : ${JSON.stringify(aucune)}`);
  const article = mesurer(un("Un ami est là."), un("Un ami est là.")).j.valeurs;
  ok(article.reference === 0, `« un » article ne compte pas : ${JSON.stringify(article)}`);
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
