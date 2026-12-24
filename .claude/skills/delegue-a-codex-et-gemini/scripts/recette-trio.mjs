#!/usr/bin/env node
/**
 * recette-trio.mjs — recette du lot d de la campagne trio-1.13 (revue « Challenge du Trio par le Trio » du 15/12/2026), sans aucun agent
 * réel : un faux lanceur, désigné par TRIO_LANCEUR_JS, tient lieu d'agent-tiers.mjs, et chaque cas porte son rouge et son vert.
 *   T13 trio.mjs : parallélisme, relance unique (PARTIEL sans preuve de lecture, FAIL d'aveu), reprise après interruption, copies sans
 *       .git ni .env, nettoyage, agent absent, CLAUDE_SEUL, options refusées, porte des noms et son remède, sortie sans texte de constat.
 *   T8 confronter.mjs : regroupement par lieu et par titre, matrice vu par 1, 2 ou 3, étiquettes A, B, C tirées au hasard, correspondance
 *       hors de la sortie standard, réponse de Claude passée par verifier-extraits, tableau d'arbitrage.
 *   Campagne trio-1.14, lot l2a (revue 20261215b) : V1 union des livrables et copie vérifiée, V3 options relayées, V7 relance et résumé,
 *       V8 --relancer et empreintes, V9 et V13 croisement, V18 vérification de l'état, V21 dossier de travail, V25 variables du journal,
 *       commande de confrontation exacte. La recette d'intégration (recette-integration.mjs) joue les mêmes coutures sur le vrai lanceur.
 * Usage : node recette-trio.mjs · exit 0 = vert, 1 = au moins un cas rouge.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { proximite, regrouper, matrice, extraireConstats, normaliserGravite, masquerTiers } from "./confronter.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const SKILL = dirname(ICI);
const TRIO = join(ICI, "trio.mjs"), CONFRONTER = join(ICI, "confronter.mjs");
let pass = 0, fail = 0;
const check = (nom, fn) => { try { fn(); console.log(`  [PASS] ${nom}`); pass++; } catch (e) { console.error(`  [FAIL] ${nom} — ${e.message}`); fail++; } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const T = mkdtempSync(join(tmpdir(), "recette-trio-"));

// Le faux lanceur : `etat` rend les agents de FAUX_DISPONIBLES ; un geste suit le mode FAUX_<AGENT> et note chaque appel dans FAUX_JOURNAL
// (agent, essai, début, fin, arguments, contenu du dossier reçu) ; `verifier-extraits` suit FAUX_VERIF. Aucun agent réel n'est lancé.
// Campagne trio-1.14 (lot l2a) : `etat` porte le dernier succès de chaque agent (FAUX_SUCCES_<AGENT> : absent, vieux, ou maintenant par défaut)
// et `etat --verifier` la sonde (FAUX_VERIFIE_<AGENT>=echec la fait échouer), notée au journal ; chaque appel note AGENT_TIERS_DEMANDE et
// AGENT_TIERS_ESSAI reçus ; les sorties portent les champs des interfaces 2, 3 et 6 (delai_atteint, delai_s, aveu_erreur, preuve_lecture).
const FAUX = join(T, "faux-lanceur.cjs");
const MOTIF_LANCEUR = "contrôle des extraits : 3 extraits introuvables dans le fichier à la ligne citée (3 ou plus)";
const AVERT_LANCEUR = "3 extrait(s) cité(s) par Codex ne se retrouve(nt) pas dans le fichier, à la ligne citée (à 2 lignes près) : propositions[0], propositions[1], propositions[1]. Claude ne retient aucun constat sur une citation fausse.";
const ALERTE_LANCEUR = "porte des noms NON_VERIFIE : table des noms interdits absente de ce poste. Claude le dit dans sa restitution : ce n'est pas un contrôle sans nom.";
const ERREUR_LANCEUR = `${"trace sans intérêt ".repeat(120)}\nprint_timeout atteint : Antigravity s'est arrêté de lui-même au délai`;
writeFileSync(FAUX, `const fs = require("fs"), path = require("path");
const [geste, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
const J = process.env.FAUX_JOURNAL;
const lire = () => (J && fs.existsSync(J) ? fs.readFileSync(J, "utf8").split("\\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
// T2 (revue 20261217a) : le sceau de la réponse de Claude que trio-etat.json garde au moment où l'agent est lancé, noté avec chaque appel.
const sceauVu = () => { try { const e = JSON.parse(fs.readFileSync(path.join(path.dirname(opt("--dossier")), "trio-etat.json"), "utf8")); return e.reponse_claude || null; } catch { return null; } };
// Trio25 (C17) : de même, le sceau de la rubrique que trio-etat.json garde quand l'agent est lancé.
const rubriqueVue = () => { try { const e = JSON.parse(fs.readFileSync(path.join(path.dirname(opt("--dossier")), "trio-etat.json"), "utf8")); return e.rubrique || null; } catch { return null; } };
const noter = (o) => { if (J) fs.appendFileSync(J, JSON.stringify(Object.assign({ sceau_vu: sceauVu(), rubrique_vue: rubriqueVue() }, o)) + "\\n"); };
const dormir = (ms) => { if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const rendre = (o, code) => { process.stdout.write(JSON.stringify(o)); process.exit(code); };
if (geste === "etat") {
  const d = (process.env.FAUX_DISPONIBLES ?? "codex,antigravity").split(",").filter(Boolean);
  const verifier = a.includes("--verifier");
  // Trio-25 (C2) : etat --agent <a> ne détecte et ne sonde que cet agent (TF-3285) ; la sonde se note avec l'agent visé.
  const cible = opt("--agent");
  if (verifier) noter({ geste, verifier, agent_sonde: cible });
  const succes = (ag) => { const v = process.env["FAUX_SUCCES_" + ag.toUpperCase()]; return v === "absent" ? null : v === "vieux" ? new Date(Date.now() - 48 * 3600 * 1000).toISOString() : v || new Date().toISOString(); };
  const agents = {};
  for (const ag of ["codex", "antigravity"].filter((x) => !cible || x === cible)) {
    const x = agents[ag] = { installe: d.includes(ag), connecte: d.includes(ag), disponible: d.includes(ag), dernier_succes: d.includes(ag) ? succes(ag) : null };
    if (verifier && x.disponible) {
      const ko = process.env["FAUX_VERIFIE_" + ag.toUpperCase()] === "echec";
      x.verifie = { ok: !ko, motif: ko ? "sonde en échec (recette) : session expirée" : "sonde réussie (recette)", le: new Date().toISOString() };
      if (ko) x.disponible = false; else x.dernier_succes = x.verifie.le;
    }
  }
  const disp = Object.keys(agents).filter((ag) => agents[ag].disponible);
  rendre({ verdict: disp.length ? "PRET" : "CLAUDE_SEUL", agents, disponibles: disp, annonce: null }, 0);
}
if (geste === "verifier-extraits") {
  noter({ geste, json: opt("--json"), dossier: opt("--dossier") });
  const v = process.env.FAUX_VERIF || "PASS";
  if (v === "absent") rendre({ verdict: "REFUS", message: "geste attendu : etat, relire, concevoir, image ou transcrire" }, 2);
  if (v === "PASS") rendre({ verdict: "PASS", controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] } }, 0);
  rendre({ verdict: "PARTIEL", controle_extraits: { total: 2, verifies: 1, introuvables: [{ chemin: "propositions[1]", fichier: "doc.md", ligne: 9, extrait: "recomposé" }], non_verifiables: [] } }, 4);
}
const agent = opt("--agent"), dossier = opt("--dossier");
const mode = process.env["FAUX_" + String(agent).toUpperCase()] || "pass";
const essai = lire().filter((x) => x.agent === agent && x.geste === geste).length + 1;
const lister = (d, p = "") => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(path.join(d, e.name), p + e.name + "/") : [p + e.name]));
const debut = Date.now(), contenu = lister(dossier);
// T16 (lot trio-l2g) : à blanc, le lanceur rend l'empreinte de la base et les verdicts des 2 contrôles ; FAUX_A_BLANC=refus rend un REFUS (code 2). L'appel se note sans clé agent :
// il ne compte pas comme un geste d'agent.
if (a.includes("--a-blanc")) {
  const empreinte_base = require("crypto").createHash("sha256").update(geste + JSON.stringify(contenu)).digest("hex");
  noter({ geste, a_blanc: true, agent_a_blanc: agent, contenu_base: contenu, empreinte_base, argv: a });
  if (process.env.FAUX_A_BLANC === "refus") rendre({ verdict: "REFUS", geste, message: "porte des noms refusée (recette)", controle_noms: { verdict: "REFUS" } }, 2);
  // Lot 1 du challenge ISTO : FAUX_A_BLANC=non-verifie rend la porte qui n'a rien pu juger (table absente du poste), comme le lanceur 1.20.0, à blanc compris.
  if (process.env.FAUX_A_BLANC === "non-verifie") rendre({ verdict: "NON_VERIFIE", geste, agent, motif: "table des noms interdits absente de ce poste (recette)", message: "porte des noms non vérifiée : rien n'est envoyé, Claude fait le geste seul (recette)", controle_noms: { verdict: "NON_VERIFIE", motif: "table des noms interdits absente de ce poste (recette)" } }, 0);
  rendre({ verdict: "A_BLANC", geste, agent, empreinte_base, controle_noms: { verdict: "PASS", fichiers: contenu.length }, controle_secrets: { verdict: "PASS", fichiers: contenu.length + 1 } }, 0);
}
const recus = { demande: process.env.AGENT_TIERS_DEMANDE ?? null, essai_env: process.env.AGENT_TIERS_ESSAI ?? null, objet: opt("--objet"), objet_env: process.env.AGENT_TIERS_OBJET ?? null, parcours: process.env.AGENT_TIERS_PARCOURS ?? null, angle: process.env.AGENT_TIERS_ANGLE ?? null };
const base = { geste, agent, modele: "faux", dossier, fichiers_ecrits: [] };
const constats = (propre) => ({ propositions: [{ titre: "Le défaut commun aux deux relecteurs", gravite: "grave", fichier: "doc.md", ligne: 3, extrait: "ligne trois du document" }, { titre: propre, gravite: "majeur", fichier: "doc.md", ligne: agent === "codex" ? 40 : 90, extrait: "autre ligne" }] });
if (mode === "tue-parent") {
  noter({ agent, geste, essai, debut, contenu, mode, ...recus });
  const etatF = path.join(path.dirname(dossier), "trio-etat.json");
  for (let i = 0; i < 300; i++) { try { const e = JSON.parse(fs.readFileSync(etatF, "utf8")); if (e.taches.codex && e.taches.codex.etat === "finie") break; } catch {} dormir(100); }
  try { process.kill(process.ppid); } catch {}
  process.exit(0);
}
dormir(Number(process.env.FAUX_DELAI_MS || 0));
const delaiRecu = Number(opt("--delai") || 400);
// Interface 6 : toute relecture --json porte preuve_lecture ; interface 3 : un FAIL d'aveu porte aveu_erreur ; interface 2 : un délai atteint porte
// delai_atteint, delai_s (le délai accordé) et le statut « delai depasse ».
const vide = { ...base, verdict: "PARTIEL", statut: "ok", json: { relecteur: agent, note_sur_100: 0, propositions: [] }, motif: "le JSON rendu est vide", preuve_lecture: { ok: false, motif: "aucun extrait vérifié" } };
const aveu = { ...base, verdict: "FAIL", statut: "ok", json: { defauts: [], verdict: null, erreur: "sans exécuter de commande" }, motif: "erreur déclarée", aveu_erreur: true };
const failDelai = { ...base, verdict: "FAIL", statut: "delai depasse", json: null, delai_atteint: true, delai_s: delaiRecu, motif: "délai atteint : relance avec --delai " + 2 * delaiRecu };
const reussi = () => {
  if (geste === "concevoir") { fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>variante</html>"); return { ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ["maquette.html"], json: null }; }
  if (geste === "image") { const n = opt("--nom"); fs.writeFileSync(path.join(dossier, n), Buffer.from([0x89, 0x50, 0x4e, 0x47])); return { ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: [n], json: null }; }
  // R3 (lot trio-l2g) : avec --annexe, le lanceur pose dans annexe le forfait de délai (0 avec un --delai explicite) et les exclusions du dépôt (T5 et T7).
  const annexe = a.includes("--annexe") ? { annexe: { depot: opt("--annexe"), commit: opt("--commit"), fichiers: 3, ko: 1, exclus: { git: 0 }, renommes: 0, forfait_delai_s: a.includes("--delai") ? 0 : 150,
    exclusions_depot: { depot: "depot-fictif", motifs: [".codex/cache/**", "docs/**"], date: "2026-12-17", sans_effet: ["docs/**"] } } } : {};
  return { ...base, verdict: "PASS", statut: "ok", json: constats(agent === "codex" ? "Contraste insuffisant du bandeau" : "Horodatage absent du journal"), controle_extraits: { total: 2, verifies: 2, introuvables: [], non_verifiables: [] }, controle_noms: { verdict: "PASS", fichiers: contenu.length }, ...annexe };
};
let s, code;
if (mode === "pass") [s, code] = [reussi(), 0];
else if (mode === "vide") [s, code] = [vide, 4];
else if (mode === "vide-puis-pass") [s, code] = essai === 1 ? [vide, 4] : [reussi(), 0];
else if (mode === "aveu-puis-pass") [s, code] = essai === 1 ? [aveu, 1] : [reussi(), 0];
else if (mode === "fail") [s, code] = [{ ...base, verdict: "FAIL", statut: "echec", json: null }, 1];
else if (mode === "fail-delai") [s, code] = [failDelai, 1];
else if (mode === "delai-puis-pass") [s, code] = essai === 1 ? [failDelai, 1] : [reussi(), 0];
else if (mode === "partiel-delai") { fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>partielle</html>"); [s, code] = [{ ...base, verdict: "PARTIEL", statut: "delai depasse", delai_atteint: true, delai_s: delaiRecu, fichiers_ecrits: ["maquette.html"], livrables: ["maquette.html"], json: null, motif: "délai atteint avec des fichiers écrits" }, 4]; }
else if (mode === "erreur-cle") [s, code] = [{ ...base, verdict: "FAIL", statut: "ok", json: { defauts: [], erreur: "un fichier d'entrée a changé" }, motif: "relecture en lecture seule : 1 fichier(s) d'entrée modifié(s) (doc.md)", fichiers_entree_modifies: ["doc.md"] }, 1];
else if (mode === "fail-constats") [s, code] = [{ ...base, verdict: "FAIL", statut: "ok", json: constats("Constat d'un relecteur en échec"), motif: "relecture en lecture seule : 1 fichier(s) d'entrée modifié(s) (doc.md)" }, 1];
else if (mode === "partiel-avert") [s, code] = [{ ...base, verdict: "PARTIEL", statut: "ok", json: constats("x"), motif: ${JSON.stringify(MOTIF_LANCEUR)}, avertissement: ${JSON.stringify(AVERT_LANCEUR)}, alerte_noms: ${JSON.stringify(ALERTE_LANCEUR)}, preuve_lecture: { ok: true }, controle_extraits: { total: 6, verifies: 3, introuvables: [{ chemin: "propositions[0]" }, { chemin: "propositions[1]" }, { chemin: "propositions[1]" }], non_verifiables: [] } }, 4];
else if (mode === "pass-avec-trace") [s, code] = [{ ...reussi(), erreur: "Reading additional input from stdin..." }, 0];
else if (mode === "fail-sans-motif") [s, code] = [{ ...base, verdict: "FAIL", statut: "echec", json: null, erreur: ${JSON.stringify(ERREUR_LANCEUR)} }, 1];
else if (mode === "sans-liste") {
  // V1 : le geste a écrit ses fichiers, mais fichiers_ecrits ne les nomme pas (le défaut du lanceur, image récupérée ou fichier modifié en place).
  if (geste === "concevoir") { fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>variante</html>"); fs.writeFileSync(path.join(dossier, "vide.html"), ""); }
  if (geste === "image") fs.writeFileSync(path.join(dossier, opt("--nom")), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  [s, code] = [{ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: [], json: null }, 0];
}
else if (mode === "inchange") {
  // T13 (revue 20261217a) : le geste écrit direction.md et laisse doc.md, copié de l'entrée, tel quel.
  fs.writeFileSync(path.join(dossier, "direction.md"), "# Direction de l'agent");
  [s, code] = [{ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ["direction.md"], json: null }, 0];
}
else if (mode === "fail-ecrit" || mode === "fail-admis") {
  // T13 : un FAIL qui a écrit 2 fichiers ; « fail-admis » dit en plus lequel le contrôle des livrables a admis (champ \`livrables\` du lanceur).
  fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>admise</html>"); fs.writeFileSync(path.join(dossier, "bad.html"), "<html>refusée</html>");
  [s, code] = [{ ...base, verdict: "FAIL", statut: "ok", fichiers_ecrits: ["maquette.html", "bad.html"], ...(mode === "fail-admis" ? { livrables: ["maquette.html"] } : {}), json: null, motif: "livrable refusé par le contrôle" }, 1];
}
else if (mode === "piege-copie") {
  // V1 : la copie du livrable ne peut pas se faire (un dossier occupe déjà sa place sous livrables/).
  fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>variante</html>");
  fs.mkdirSync(path.join(path.dirname(dossier), "livrables", agent, "maquette.html"), { recursive: true });
  [s, code] = [{ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ["maquette.html"], json: null }, 0];
}
else if (mode === "partiel-lu") [s, code] = [{ ...base, verdict: "PARTIEL", statut: "ok", json: constats("x"), controle_extraits: { total: 5, verifies: 2, introuvables: [{ chemin: "propositions[0]" }, { chemin: "propositions[1]" }, { chemin: "propositions[1]" }], non_verifiables: [] }, motif: "3 extraits introuvables" }, 4];
// Lot 2a du challenge ISTO (changement 9) : la maquette nommée et un fichier de notes hors de --livrables, que l'agent nomme d'après lui-même, tous 2 dans fichiers_ecrits.
else if (mode === "deux-fichiers") {
  fs.writeFileSync(path.join(dossier, "maquette.html"), "<html>variante</html>"); fs.writeFileSync(path.join(dossier, "notes-" + agent + ".txt"), "notes de travail");
  [s, code] = [{ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ["maquette.html", "notes-" + agent + ".txt"], json: null }, 0];
}
// Lot 2a (changement 11) : les variantes maquette-1.html … maquette-N.html de --variantes N ; « variantes-courtes » en écrit une de moins et rend PASS quand même
// (le compte de la demande, jugé par trio.mjs, le rattrape).
else if (mode === "variantes" || mode === "variantes-courtes") {
  const n = Number(opt("--variantes") || 0) - (mode === "variantes-courtes" ? 1 : 0), ecrits = [];
  for (let k = 1; k <= n; k++) { fs.writeFileSync(path.join(dossier, "maquette-" + k + ".html"), "<html>variante " + k + "</html>"); ecrits.push("maquette-" + k + ".html"); }
  [s, code] = [{ ...base, verdict: "PASS", statut: "ok", fichiers_ecrits: ecrits, json: null, oracles_design_verdict: "NON_JOUE" }, 0];
}
else if (mode === "refus") [s, code] = [{ verdict: "REFUS", geste, message: "1 occurrence d'un nom de la table, fichier n°1 ligne 2", controle_noms: { verdict: "REFUS" } }, 2];
else if (mode === "non-verifie") [s, code] = [{ verdict: "NON_VERIFIE", geste, agent, dossier, motif: "table des noms interdits absente de ce poste (recette)", message: "porte des noms non vérifiée : rien n'est envoyé à Codex, Claude fait le geste seul (recette)", controle_noms: { verdict: "NON_VERIFIE", motif: "table des noms interdits absente de ce poste (recette)" } }, 0];
noter({ agent, geste, essai, debut, fin: Date.now(), argv: a, contenu, mode, ...recus });
rendre(s, code);
`);

// L'entrée du Trio : un document, un sous-dossier, et ce que la copie doit laisser derrière elle (.git, .env, .env.*), aux valeurs fictives.
const E = join(T, "entree");
mkdirSync(join(E, "sous"), { recursive: true }); mkdirSync(join(E, ".git"));
writeFileSync(join(E, "doc.md"), "# Document\n\nligne trois du document\n");
writeFileSync(join(E, "sous", "note.md"), "note\n");
writeFileSync(join(E, ".git", "config"), "[core]\n");
writeFileSync(join(E, ".env"), "CLE_FICTIVE=valeur-de-recette\n");
writeFileSync(join(E, "sous", ".env.local"), "CLE_FICTIVE=valeur-de-recette\n");
const C = join(T, "consigne.md"); writeFileSync(C, "Relis doc.md à charge et rends un JSON.");
let n = 0;
const nouveau = (nom) => { n++; return { travail: join(T, `travail-${n}-${nom}`), journal: join(T, `journal-${n}-${nom}.jsonl`) }; };
// Les variables que trio.mjs pose lui-même (V25) ne s'héritent pas de la session qui joue la recette : leur présence chez le faux lanceur le prouve.
// Lot 1 du challenge ISTO : AGENT_TIERS_OBJET de même ; et les journaux (clore, bilan) vivent dans un dossier utilisateur jetable, jamais dans celui du porteur.
const ENV_BASE = { ...process.env, FORGE_UTILISATEUR_DIR: join(T, "poste-utilisateur") };
for (const k of ["AGENT_TIERS_DEMANDE", "AGENT_TIERS_ESSAI", "AGENT_TIERS_OBJET", "AGENT_TIERS_PARCOURS", "AGENT_TIERS_JOURNAL", "CLAUDE_CODE_SESSION_ID", "AGENT_TIERS_ANGLE", "TRIO_ANGLES_GRAINE"]) delete ENV_BASE[k];
// Lot 1 du challenge ISTO (STR-1, STR-3) : les recettes posent --objet recette ; `lancer` l'ajoute à tout geste de trio.mjs qui n'en donne pas (Trio-25, C1 : --objet est obligatoire ;
// les cas du refus appellent trio.mjs sans passer par lui).
const avecObjet = (script, args) => (script === TRIO && ["relire", "concevoir", "image"].includes(args[0]) && !args.includes("--objet") ? [...args, "--objet", "recette"] : args);
// Trio25 (STR-2, TF-3315, C17) : concevoir exige --rubrique ; `lancer` pose le gabarit du skill (références/rubrique-conception.json, copié ici) à tout concevoir de trio.mjs qui n'en
// donne pas. Les cas du refus appellent trio.mjs sans passer par lui.
const RUBRIQUE = join(T, "rubrique.json"); writeFileSync(RUBRIQUE, readFileSync(join(SKILL, "references", "rubrique-conception.json")));
const avecRubrique = (script, args) => (script === TRIO && args[0] === "concevoir" && !args.includes("--rubrique") ? [...args, "--rubrique", RUBRIQUE] : args);
const lancer = (script, args, env = {}) => {
  const r = spawnSync(process.execPath, [script, ...avecRubrique(script, avecObjet(script, args))], { encoding: "utf8", env: { ...ENV_BASE, TRIO_LANCEUR_JS: FAUX, ...env }, timeout: 120000 });
  let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé par le code */ }
  return { code: r.status, j, brut: r.stdout || "", err: r.stderr || "" };
};
const appels = (journal) => (existsSync(journal) ? readFileSync(journal, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const relire = (c, plus = [], env = {}) => lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--json", "--travail", c.travail, ...plus], { FAUX_JOURNAL: c.journal, ...env });
const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const attendreMort = (pid) => { const finAttente = Date.now() + 15000; while (pid && vivant(pid) && Date.now() < finAttente) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); };

// ——— T13 — la commande trio ———
const seChevauchent = (a, b) => Math.max(a.debut, b.debut) < Math.min(a.fin, b.fin);
check("T13 VERT : deux agents prêts tournent EN PARALLÈLE (leurs intervalles se chevauchent) ; ROUGE : le même prédicat refuse deux appels en série", () => {
  ok(!seChevauchent({ debut: 0, fin: 1500 }, { debut: 1600, fin: 3100 }), "le prédicat accepte deux appels en série : le rouge ne prouve rien");
  const c = nouveau("parallele");
  const r = relire(c, [], { FAUX_DELAI_MS: "1500" });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || r.err.slice(-300)}`);
  const [x, g] = ["codex", "antigravity"].map((a) => appels(c.journal).find((l) => l.agent === a));
  ok(x && g && seChevauchent(x, g), `appels en série : codex ${x && x.debut}-${x && x.fin}, antigravity ${g && g.debut}-${g && g.fin}`);
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.antigravity.verdict === "PASS" && r.j.croisement.vu_par_2 === 1 && r.j.croisement.vu_par_1 === 2, JSON.stringify(r.j.croisement));
});
check("T13 ROUGE→VERT : un PARTIEL de JSON vide est relancé une fois et rend PASS ; un PARTIEL vide qui récidive reste PARTIEL après 2 essais, jamais 3", () => {
  const c = nouveau("relance-vide");
  const r = relire(c, [], { FAUX_CODEX: "vide-puis-pass", FAUX_ANTIGRAVITY: "vide" });
  ok(r.code === 4 && r.j.verdict === "PARTIEL", `exit ${r.code} ${r.j.verdict}`);
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.codex.essais === 2 && /preuve de lecture/.test(r.j.agents.codex.relance || ""), JSON.stringify(r.j.agents.codex));
  ok(r.j.agents.antigravity.verdict === "PARTIEL" && r.j.agents.antigravity.essais === 2, JSON.stringify(r.j.agents.antigravity));
  const nb = (a) => appels(c.journal).filter((l) => l.agent === a).length;
  ok(nb("codex") === 2 && nb("antigravity") === 2, `appels : codex ${nb("codex")}, antigravity ${nb("antigravity")}`);
  ok(existsSync(join(c.travail, "sorties", "codex-essai1.json")) && existsSync(join(c.travail, "sorties", "codex-essai2.json")), "les essais ne sont pas gardés dans sorties/");
});
// V7 (campagne trio-1.14) : un FAIL au délai se relance désormais (cas V7 plus bas) ; le FAIL non relancé de ce cas est un échec ordinaire, sans
// delai_atteint ni aveu_erreur, et l'aveu se lit sur aveu_erreur du lanceur (interface 3).
check("T13 ROUGE→VERT : un FAIL d'aveu (aveu_erreur du lanceur) est relancé une fois ; un FAIL ordinaire (ni délai atteint, ni aveu) et un PARTIEL aux extraits vérifiés ne le sont pas", () => {
  const c = nouveau("relance-aveu");
  const r = relire(c, [], { FAUX_CODEX: "aveu-puis-pass", FAUX_ANTIGRAVITY: "fail" });
  ok(r.j.agents.codex.verdict === "PASS" && r.j.agents.codex.essais === 2 && /aveu/.test(r.j.agents.codex.relance || ""), JSON.stringify(r.j.agents.codex));
  ok(r.j.agents.antigravity.verdict === "FAIL" && r.j.agents.antigravity.essais === 1 && r.j.agents.antigravity.relance === null, JSON.stringify(r.j.agents.antigravity));
  ok(r.j.verdict === "PARTIEL" && r.code === 4, `${r.j.verdict} ${r.code}`);
  const c2 = nouveau("partiel-lu");
  const r2 = relire(c2, [], { FAUX_CODEX: "partiel-lu", FAUX_DISPONIBLES: "codex" });
  ok(r2.j.agents.codex.verdict === "PARTIEL" && r2.j.agents.codex.essais === 1, `un PARTIEL aux extraits vérifiés a été relancé : ${JSON.stringify(r2.j.agents.codex)}`);
});
check("T13 ROUGE→VERT : interrompu après la fin de Codex, --reprendre ne relance que la tâche interrompue (Codex 1 appel, Antigravity 2)", () => {
  const c = nouveau("reprise");
  const r1 = relire(c, [], { FAUX_ANTIGRAVITY: "tue-parent" });
  ok(r1.code !== 0 && !r1.j.verdict, `la commande n'a pas été interrompue : exit ${r1.code} ${r1.j.verdict}`);
  const e = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
  ok(e.taches.codex.etat === "finie" && e.taches.antigravity.etat === "en_cours", `état gardé : codex ${e.taches.codex.etat}, antigravity ${e.taches.antigravity.etat}`);
  attendreMort(e.taches.antigravity.pid);
  const r2 = relire(c, ["--reprendre"]);
  ok(r2.code === 0 && r2.j.verdict === "PASS", `reprise : exit ${r2.code} ${r2.j.verdict} ${r2.j.message || ""}`);
  const nb = (a) => appels(c.journal).filter((l) => l.agent === a).length;
  ok(nb("codex") === 1 && nb("antigravity") === 2, `appels : codex ${nb("codex")} (attendu 1), antigravity ${nb("antigravity")} (attendu 2)`);
  ok(r2.j.agents.codex.essais === 1 && r2.j.agents.antigravity.essais === 2, `essais : ${r2.j.agents.codex.essais}, ${r2.j.agents.antigravity.essais}`);
});
check("T13 ROUGE : un état existant sans --reprendre, la reprise d'une autre demande, --reprendre sans --travail ou sans état sont refusés (code 2)", () => {
  const c = nouveau("etat-existant");
  ok(relire(c).code === 0, "premier passage en échec");
  const sans = relire(c);
  ok(sans.code === 2 && /--reprendre/.test(sans.j.message || ""), `sans --reprendre : exit ${sans.code} ${sans.j.message}`);
  const C2 = join(T, "consigne-2.md"); writeFileSync(C2, "Une autre consigne.");
  const autre = lancer(TRIO, ["relire", "--entree", E, "--consigne", C2, "--json", "--travail", c.travail, "--reprendre"], { FAUX_JOURNAL: c.journal });
  ok(autre.code === 2 && /autre demande/.test(autre.j.message || ""), `autre demande : exit ${autre.code} ${autre.j.message}`);
  ok(lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--reprendre"]).code === 2, "--reprendre sans --travail accepté");
  ok(relire(nouveau("rien-a-reprendre"), ["--reprendre"]).code === 2, "--reprendre sans état accepté");
});
check("T13 VERT : les copies se retirent après le geste, sorties et livrables restent ; --garder les laisse ; la copie n'emporte ni .git, ni .env, ni .env.*", () => {
  const c = nouveau("nettoyage");
  const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  ok(!existsSync(join(c.travail, "codex")) && !existsSync(join(c.travail, "antigravity")), "les copies jetables n'ont pas été retirées");
  ok(existsSync(join(c.travail, "livrables", "codex", "maquette.html")) && existsSync(join(c.travail, "livrables", "antigravity", "maquette.html")), "les livrables n'ont pas été ressortis");
  ok(existsSync(join(c.travail, "sorties", "codex.json")) && existsSync(join(c.travail, "trio-etat.json")), "sorties ou état absents");
  ok(r.j.croisement.livrables.codex.join() === "livrables/codex/maquette.html", JSON.stringify(r.j.croisement));
  const recu = appels(c.journal).find((l) => l.agent === "codex").contenu.sort().join(" ");
  ok(recu === "doc.md sous/note.md", `copie reçue par l'agent : ${recu}`);
  const g = nouveau("garder");
  ok(relire(g, ["--garder"]).code === 0, "--garder en échec");
  const garde = readdirSync(join(g.travail, "codex"), { recursive: true }).map(String).map((f) => f.replace(/\\/g, "/")).sort().join(" ");
  ok(garde === "doc.md sous sous/note.md", `copie gardée : ${garde}`);
});
check("T13 VERT : un agent absent laisse l'autre travailler (PASS, ABSENT nommé, aucun appel) ; aucun agent prêt rend CLAUDE_SEUL en code 0 sans rien créer", () => {
  const c = nouveau("un-absent");
  const r = relire(c, [], { FAUX_DISPONIBLES: "codex" });
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.agents.antigravity.verdict === "ABSENT" && /pas une erreur/.test(r.j.agents.antigravity.message || ""), JSON.stringify(r.j.agents));
  ok(!appels(c.journal).some((l) => l.agent === "antigravity"), "l'agent absent a été lancé");
  const v = nouveau("aucun");
  const rv = relire(v, [], { FAUX_DISPONIBLES: "" });
  ok(rv.code === 0 && rv.j.verdict === "CLAUDE_SEUL" && /pas une erreur/.test(rv.j.consigne || ""), `exit ${rv.code} ${rv.j.verdict}`);
  ok(!existsSync(v.travail) && !appels(v.journal).length, "CLAUDE_SEUL a créé le dossier de travail ou lancé un agent");
});
check("T13 ROUGE : option inconnue (--pseudo), --correspondance hors relire, --travail sous un dépôt git, image sans --nom : refus en code 2, aucun agent lancé", () => {
  const c = nouveau("options");
  const inconnue = relire(c, ["--pseudo", C]);
  ok(inconnue.code === 2 && /option inconnue : --pseudo/.test(inconnue.j.message || ""), `exit ${inconnue.code} ${inconnue.j.message}`);
  const hors = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--correspondance", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
  ok(hors.code === 2 && /refusée pour le geste concevoir/.test(hors.j.message || ""), `exit ${hors.code} ${hors.j.message}`);
  const depot = join(T, "depot"); mkdirSync(join(depot, ".git"), { recursive: true });
  const sous = lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--travail", join(depot, "w")], { FAUX_JOURNAL: c.journal });
  ok(sous.code === 2 && /dépôt git/.test(sous.j.message || ""), `exit ${sous.code} ${sous.j.message}`);
  ok(lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--travail", c.travail], { FAUX_JOURNAL: c.journal }).code === 2, "image sans --nom acceptée");
  ok(!appels(c.journal).length, "un agent a été lancé malgré un refus");
});
check("T13 VERT : le lanceur est appelé en sous-processus avec la commande attendue, jamais recopié ; la sortie ne porte aucun texte de constat", () => {
  const c = nouveau("commande");
  const r = relire(c);
  const a = appels(c.journal).find((l) => l.agent === "codex").argv.join(" ");
  ok(a.includes(`--agent codex --dossier ${join(c.travail, "codex")}`) && a.includes(`--consigne ${C}`) && a.includes("--json"), a);
  const src = readFileSync(TRIO, "utf8");
  ok(!/function controlerNoms|function verifierExtraits|"read-only"|--mode", "plan|spawnSync\(exe/.test(src), "trio.mjs recopie une part du lanceur");
  ok(!r.brut.includes("Le défaut commun aux deux relecteurs") && !r.brut.includes("ligne trois du document"), "la sortie de trio porte le texte d'un constat");
  ok(/confronter\.mjs/.test(r.j.consigne || ""), "la sortie ne renvoie pas à la confrontation à l'aveugle");
});
check("T13 ROUGE→VERT : un refus de la porte des noms rend REFUS (code 2) et propose --pseudonymes comme remède ; avec --pseudonymes, l'option passe au lanceur", () => {
  const c = nouveau("porte");
  const r = relire(c, [], { FAUX_CODEX: "refus", FAUX_ANTIGRAVITY: "refus" });
  ok(r.code === 2 && r.j.verdict === "REFUS" && /--pseudonymes/.test(r.j.remede || ""), `exit ${r.code} ${r.j.verdict} ${r.j.remede}`);
  const table = join(T, "pseudonymes.txt"); writeFileSync(table, "Zorglub-Fictif => Client-A\n");
  const p = nouveau("pseudonymes");
  relire(p, ["--pseudonymes", table]);
  ok(appels(p.journal).every((l) => l.argv.join(" ").includes(`--pseudonymes ${table}`)), "--pseudonymes n'est pas passé au lanceur");
});

// ——— Campagne trio-1.14, lot l2a (revue 20261215b) : V1, V3, V7, V8, V9, V13, V18, V21, V25 et la commande de confrontation ———
const etatTrio = (c) => JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
const appelsDe = (c, a) => appels(c.journal).filter((l) => l.agent === a);
check("V3 ROUGE→VERT : --delai, --modele et --effort sont acceptés pour relire, concevoir et image, et relayés tels quels au lanceur", () => {
  for (const [g, args] of [["relire", ["--consigne", C, "--json"]], ["concevoir", ["--consigne", C]], ["image", ["--prompt", "un phare", "--nom", "phare.png"]]]) {
    const c = nouveau(`v3-${g}`);
    const r = lancer(TRIO, [g, "--entree", E, ...args, "--travail", c.travail, "--delai", "900", "--modele", "modele-de-recette", "--effort", "high"], { FAUX_JOURNAL: c.journal });
    ok(r.code === 0 && r.j.verdict === "PASS", `${g} : exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    const l = appels(c.journal).filter((x) => x.agent);
    ok(l.length === 2 && l.every((x) => { const s = x.argv.join(" "); return s.includes("--delai 900") && s.includes("--modele modele-de-recette") && s.includes("--effort high"); }), `${g} : ${l.map((x) => x.argv.join(" ")).join(" | ")}`);
  }
});
check("V25 ROUGE→VERT : chaque lancement pose AGENT_TIERS_DEMANDE (12 hexadécimaux tirés une fois par demande, gardés dans trio-etat.json) et AGENT_TIERS_ESSAI (le numéro d'essai de la tâche)", () => {
  const c = nouveau("v25");
  relire(c, [], { FAUX_CODEX: "vide-puis-pass" });
  const e = etatTrio(c);
  ok(/^[0-9a-f]{12}$/.test(e.demande || ""), `demande dans trio-etat.json : ${e.demande}`);
  const l = appels(c.journal).filter((x) => x.agent);
  ok(l.length === 3 && l.every((x) => x.demande === e.demande), `demandes reçues : ${l.map((x) => x.demande).join(", ")}`);
  const essais = (a) => l.filter((x) => x.agent === a).map((x) => x.essai_env).join(",");
  ok(essais("codex") === "1,2" && essais("antigravity") === "1", `essais reçus : codex ${essais("codex")}, antigravity ${essais("antigravity")}`);
  const c2 = nouveau("v25-autre");
  relire(c2);
  ok(etatTrio(c2).demande !== e.demande, "deux demandes ont reçu le même identifiant");
});
// T4 (revue 20261217a) : les textes du lanceur se recopient, noms de modèle et d'agent masqués (les mots des tiers que `masquerTiers` de confronter.mjs retire) ; le reste tel quel.
check("V7 ROUGE→VERT : le résumé recopie motif, statut, avertissement et alerte_noms du lanceur (noms de modèle masqués, T4) ; sans motif, il porte la fin de erreur", () => {
  const c = nouveau("v7-resume");
  const r = relire(c, [], { FAUX_CODEX: "partiel-avert", FAUX_ANTIGRAVITY: "fail-sans-motif" });
  const x = r.j.agents.codex, g = r.j.agents.antigravity;
  ok(x.motif === MOTIF_LANCEUR && x.statut === "ok" && x.avertissement === masquerTiers(AVERT_LANCEUR) && x.alerte_noms === ALERTE_LANCEUR && !("erreur_fin" in x), JSON.stringify(x));
  ok(g.motif === null && g.statut === "echec" && typeof g.erreur_fin === "string" && g.erreur_fin.length <= 300 && masquerTiers(ERREUR_LANCEUR).endsWith(g.erreur_fin) && /print_timeout/.test(g.erreur_fin), JSON.stringify(g));
  ok(!r.brut.includes("Le défaut commun aux deux relecteurs"), "la sortie porte le texte d'un constat");
  // Essai réel du 15/12/2026 (1.14.0) : un PASS de Codex dont la sortie d'erreur porte une trace ordinaire n'a pas de erreur_fin.
  const p = relire(nouveau("v7-pass-trace"), [], { FAUX_CODEX: "pass-avec-trace", FAUX_ANTIGRAVITY: "pass" });
  ok(p.j.agents.codex.verdict === "PASS" && !("erreur_fin" in p.j.agents.codex), JSON.stringify(p.j.agents.codex));
});
check("V7 ROUGE→VERT : un FAIL au délai (delai_atteint) est relancé une fois à 2 × delai_s, avec ou sans --delai ; un délai qui récidive s'arrête à 2 essais", () => {
  const c = nouveau("v7-delai");
  const r = relire(c, ["--delai", "300"], { FAUX_ANTIGRAVITY: "delai-puis-pass", FAUX_DISPONIBLES: "antigravity" });
  ok(r.code === 0 && r.j.agents.antigravity.verdict === "PASS" && r.j.agents.antigravity.essais === 2 && /délai/.test(r.j.agents.antigravity.relance || ""), `exit ${r.code} ${r.j.message || ""} ${JSON.stringify(r.j.agents && r.j.agents.antigravity)}`);
  const l = appelsDe(c, "antigravity").map((x) => x.argv.join(" "));
  ok(l.length === 2 && l[0].includes("--delai 300") && l[1].includes("--delai 600") && !l[1].includes("--delai 300"), l.join(" | "));
  const d = nouveau("v7-delai-defaut");
  relire(d, [], { FAUX_ANTIGRAVITY: "delai-puis-pass", FAUX_DISPONIBLES: "antigravity" });
  const ld = appelsDe(d, "antigravity").map((x) => x.argv.join(" "));
  ok(ld.length === 2 && !ld[0].includes("--delai") && ld[1].includes("--delai 800"), ld.join(" | "));
  const k = nouveau("v7-delai-recidive");
  const rk = relire(k, ["--delai", "300"], { FAUX_ANTIGRAVITY: "fail-delai", FAUX_DISPONIBLES: "antigravity" });
  ok(rk.code === 1 && rk.j.agents.antigravity.verdict === "FAIL" && rk.j.agents.antigravity.essais === 2 && appelsDe(k, "antigravity").length === 2, JSON.stringify(rk.j.agents && rk.j.agents.antigravity));
});
check("V7 BORNE : un PARTIEL au délai, livrables écrits, n'est pas relancé (la relance effacerait la copie) ; ses livrables sont ressortis", () => {
  const c = nouveau("v7-partiel-delai");
  const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal, FAUX_CODEX: "partiel-delai", FAUX_DISPONIBLES: "codex" });
  ok(r.code === 4 && r.j.agents.codex.verdict === "PARTIEL" && r.j.agents.codex.essais === 1 && appelsDe(c, "codex").length === 1, JSON.stringify(r.j.agents && r.j.agents.codex));
  ok(readFileSync(join(c.travail, "livrables", "codex", "maquette.html"), "utf8") === "<html>partielle</html>", "le livrable du PARTIEL au délai n'est pas ressorti");
});
check("V7 ROUGE→VERT : l'aveu se relance sur aveu_erreur du lanceur, jamais sur la seule clé erreur d'un JSON en FAIL", () => {
  const c = nouveau("v7-erreur-cle");
  const r = relire(c, [], { FAUX_CODEX: "erreur-cle", FAUX_ANTIGRAVITY: "aveu-puis-pass" });
  ok(r.j.agents.codex.verdict === "FAIL" && r.j.agents.codex.essais === 1 && r.j.agents.codex.relance === null && appelsDe(c, "codex").length === 1, JSON.stringify(r.j.agents.codex));
  ok(r.j.agents.antigravity.verdict === "PASS" && r.j.agents.antigravity.essais === 2 && /aveu/.test(r.j.agents.antigravity.relance || ""), JSON.stringify(r.j.agents.antigravity));
});
check("V7 ROUGE→VERT : le chemin du dossier de travail s'écrit sur la sortie d'erreur dès sa création : une commande interrompue l'a déjà dit, une commande sans --travail nomme son dossier neuf", () => {
  const c = nouveau("v7-chemin");
  const r = relire(c, [], { FAUX_ANTIGRAVITY: "tue-parent" });
  ok(!r.j.verdict && r.err.includes(c.travail), `sortie d'erreur de la commande interrompue : ${r.err.slice(0, 300)}`);
  attendreMort(etatTrio(c).taches.antigravity.pid);
  const r2 = lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--json"], { FAUX_JOURNAL: nouveau("v7-chemin-neuf").journal });
  const neuf = r2.j.travail || "";
  if (neuf && dirname(neuf) === tmpdir() && /^trio-/.test(basename(neuf))) rmSync(neuf, { recursive: true, force: true });
  ok(neuf && r2.err.includes(neuf), `dossier neuf ${neuf} absent de la sortie d'erreur : ${r2.err.slice(0, 300)}`);
});
check("V8 ROUGE→VERT : --relancer <agent> relance un agent fini, en échec ou non, sur le même --travail ; l'essai suivant est gardé dans sorties/ et l'autre agent n'est pas relancé", () => {
  const c = nouveau("v8-relancer");
  const r1 = relire(c, [], { FAUX_ANTIGRAVITY: "fail" });
  ok(r1.j.agents.antigravity.verdict === "FAIL" && r1.j.agents.antigravity.essais === 1, JSON.stringify(r1.j.agents.antigravity));
  const r2 = relire(c, ["--relancer", "antigravity"]);
  ok(r2.code === 0 && r2.j.verdict === "PASS" && r2.j.agents.antigravity.verdict === "PASS" && r2.j.agents.antigravity.essais === 2 && r2.j.agents.codex.essais === 1, `exit ${r2.code} ${r2.j.verdict} ${r2.j.message || ""} ${JSON.stringify(r2.j.agents || {})}`);
  ok(appelsDe(c, "codex").length === 1 && appelsDe(c, "antigravity").length === 2, `appels : codex ${appelsDe(c, "codex").length}, antigravity ${appelsDe(c, "antigravity").length}`);
  ok(["antigravity-essai1.json", "antigravity-essai2.json"].every((f) => existsSync(join(c.travail, "sorties", f))) && JSON.parse(readFileSync(join(c.travail, "sorties", "antigravity.json"), "utf8")).verdict === "PASS", "les essais ne sont pas gardés dans sorties/");
  const r3 = relire(c, ["--relancer", "codex"]);
  ok(r3.j.agents && r3.j.agents.codex.essais === 2 && appelsDe(c, "codex").length === 2 && appelsDe(c, "antigravity").length === 2, `un agent fini en PASS n'est pas relancé : ${JSON.stringify(r3.j.agents || r3.j.message)}`);
  ok(relire(c, ["--relancer", "gemini"]).code === 2 && relire(nouveau("v8-sans-etat"), ["--relancer", "codex"]).code === 2, "--relancer d'un agent inconnu, ou sans état à reprendre, accepté");
});
check("V8 ROUGE→VERT : trio-etat.json garde les empreintes de l'entrée, de la consigne et des sorties ; --reprendre refuse une entrée ou une consigne modifiée au même chemin, et un état d'une autre version", () => {
  const E8 = join(T, "entree-v8"); mkdirSync(join(E8, "sous"), { recursive: true });
  writeFileSync(join(E8, "doc.md"), "# Document\n\nligne trois du document\n"); writeFileSync(join(E8, "sous", "note.md"), "note\n");
  const C8 = join(T, "consigne-v8.md"); writeFileSync(C8, "Relis doc.md à charge et rends un JSON.");
  const c = nouveau("v8-empreintes");
  const trio8 = (plus = []) => lancer(TRIO, ["relire", "--entree", E8, "--consigne", C8, "--json", "--travail", c.travail, ...plus], { FAUX_JOURNAL: c.journal });
  trio8();
  const e = etatTrio(c), h = /^[0-9a-f]{64}$/;
  ok(e.empreintes && h.test(e.empreintes.entree) && h.test(e.empreintes.consigne) && h.test(e.taches.codex.empreinte_sortie || "") && h.test(e.taches.antigravity.empreinte_sortie || ""), JSON.stringify({ empreintes: e.empreintes, codex: e.taches.codex.empreinte_sortie }));
  writeFileSync(join(E8, "sous", "note.md"), "note modifiée\n");
  const r1 = trio8(["--reprendre"]);
  ok(r1.code === 2 && /entrée/.test(r1.j.message || "") && /modifi/.test(r1.j.message || ""), `entrée modifiée : exit ${r1.code} ${r1.j.message}`);
  writeFileSync(join(E8, "sous", "note.md"), "note\n");
  writeFileSync(C8, "Une autre consigne, au même chemin.");
  const r2 = trio8(["--reprendre"]);
  ok(r2.code === 2 && /consigne/.test(r2.j.message || "") && /modifi/.test(r2.j.message || ""), `consigne modifiée : exit ${r2.code} ${r2.j.message}`);
  writeFileSync(C8, "Relis doc.md à charge et rends un JSON.");
  const r3 = trio8(["--reprendre"]);
  ok(r3.code === 0 && r3.j.verdict === "PASS" && appelsDe(c, "codex").length === 1, `entrée et consigne rétablies : exit ${r3.code} ${r3.j.message || ""}`);
  const v = nouveau("v8-version"); mkdirSync(v.travail);
  writeFileSync(join(v.travail, "trio-etat.json"), JSON.stringify({ version: 1, signature: {}, taches: {} }));
  const rv = relire(v, ["--reprendre"]);
  ok(rv.code === 2 && /version/.test(rv.j.message || ""), `état d'une autre version : exit ${rv.code} ${rv.j.message}`);
});
check("V8 ROUGE→VERT : --reprendre relance une tâche finie dont la sortie a disparu ou a été modifiée, sous la même demande", () => {
  const c = nouveau("v8-sortie");
  relire(c);
  const demande = etatTrio(c).demande;
  rmSync(join(c.travail, "sorties", "codex.json"));
  writeFileSync(join(c.travail, "sorties", "antigravity.json"), "{}\n");
  const r = relire(c, ["--reprendre"]);
  ok(r.code === 0 && r.j.verdict === "PASS" && r.j.agents.codex.essais === 2 && r.j.agents.antigravity.essais === 2, `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.agents || {})}`);
  ok(/disparu/.test(r.j.agents.codex.reprise || "") && /modifi/.test(r.j.agents.antigravity.reprise || ""), JSON.stringify([r.j.agents.codex.reprise, r.j.agents.antigravity.reprise]));
  ok(appelsDe(c, "codex").length === 2 && appelsDe(c, "antigravity").length === 2, "les tâches aux sorties perdues n'ont pas été relancées");
  ok(demande && etatTrio(c).demande === demande && appelsDe(c, "codex").every((l) => l.demande === demande), "la reprise a changé l'identifiant de la demande");
});
check("V9 ROUGE→VERT : le croisement ne porte aucun compte de constats par agent nommé : vu_par_1, vu_par_2, constats_total et sources, des nombres", () => {
  const c = nouveau("v9");
  const r = relire(c);
  ok(Object.keys(r.j.croisement || {}).sort().join(",") === "constats_total,sources,vu_par_1,vu_par_2", JSON.stringify(r.j.croisement));
  ok(r.j.croisement.vu_par_2 === 1 && r.j.croisement.vu_par_1 === 2 && r.j.croisement.constats_total === 4 && r.j.croisement.sources === 2, JSON.stringify(r.j.croisement));
  ok(!/constats_par_agent|seuls_par_agent/.test(r.brut), "la sortie porte encore un compte par agent");
});
check("V13 ROUGE→VERT : le croisement ne compte que les sorties en PASS ou PARTIEL : un FAIL qui porte un JSON de constats n'y entre pas", () => {
  const c = nouveau("v13");
  const r = relire(c, [], { FAUX_ANTIGRAVITY: "fail-constats" });
  ok(r.j.agents.antigravity.verdict === "FAIL" && r.j.agents.antigravity.essais === 1, JSON.stringify(r.j.agents.antigravity));
  ok(r.j.croisement.sources === 1 && r.j.croisement.vu_par_2 === 0 && r.j.croisement.vu_par_1 === 2 && r.j.croisement.constats_total === 2, JSON.stringify(r.j.croisement));
  const p = nouveau("v13-partiel");
  const rp = relire(p, [], { FAUX_ANTIGRAVITY: "partiel-avert" });
  // T11 : un PARTIEL est une source du croisement (sources === 2), mais son constat commun a l'extrait que le contrôle du lanceur déclare introuvable :
  // il ne fait plus « vu par 2 » (4 constats vus chacun par 1). Le même constat aux extraits vérifiés fait « vu par 2 » (cas V9 ci-dessus).
  ok(rp.j.croisement.sources === 2 && rp.j.croisement.vu_par_2 === 0 && rp.j.croisement.vu_par_1 === 4 && rp.j.croisement.constats_total === 4, `un PARTIEL est compté comme source, son extrait introuvable ne fait pas d'accord : ${JSON.stringify(rp.j.croisement)}`);
});
check("V18 ROUGE→VERT : un agent sans dernier succès, ou au succès de plus de 24 h, passe par etat --verifier ; non vérifié, il n'est pas lancé et sa part revient à Claude, dite dans la sortie", () => {
  const c = nouveau("v18-echec");
  const r = relire(c, [], { FAUX_SUCCES_ANTIGRAVITY: "absent", FAUX_VERIFIE_ANTIGRAVITY: "echec" });
  const g = r.j.agents.antigravity;
  ok(r.code === 0 && r.j.verdict === "PASS" && g.verdict === "NON_VERIFIE" && /sonde en échec/.test(g.motif || "") && /Claude fait sa part/.test(g.message || ""), `exit ${r.code} ${r.j.verdict} ${JSON.stringify(g)}`);
  ok(!appelsDe(c, "antigravity").length && appelsDe(c, "codex").length === 1, "l'agent non vérifié a été lancé, ou l'autre ne l'a pas été");
  ok(appels(c.journal).filter((l) => l.geste === "etat" && l.verifier).length === 1, "etat --verifier n'a pas été appelé une fois");
  const v = nouveau("v18-vieux");
  const rv = relire(v, [], { FAUX_SUCCES_CODEX: "vieux" });
  ok(rv.j.verdict === "PASS" && appels(v.journal).filter((l) => l.geste === "etat").length === 1 && appelsDe(v, "codex").length === 1, `succès de plus de 24 h : ${rv.j.verdict}, ${JSON.stringify(appels(v.journal).map((l) => l.geste))}`);
  const f = nouveau("v18-frais");
  relire(f);
  ok(!appels(f.journal).some((l) => l.geste === "etat"), "etat --verifier appelé alors que les 2 succès datent de moins de 24 h");
  const n = nouveau("v18-aucun");
  const rn = relire(n, [], { FAUX_SUCCES_CODEX: "absent", FAUX_SUCCES_ANTIGRAVITY: "absent", FAUX_VERIFIE_CODEX: "echec", FAUX_VERIFIE_ANTIGRAVITY: "echec" });
  ok(rn.code === 0 && rn.j.verdict === "CLAUDE_SEUL" && rn.j.agents.codex.verdict === "NON_VERIFIE" && rn.j.agents.antigravity.verdict === "NON_VERIFIE" && !existsSync(n.travail) && !appelsDe(n, "codex").length, `aucun agent vérifié : exit ${rn.code} ${rn.j.verdict} ${JSON.stringify(rn.j.agents || {})}`);
});
check("V21 ROUGE→VERT : un premier lancement refuse un --travail existant non vide (code 2, rien d'effacé, aucun agent lancé) ; un dossier existant vide est accepté", () => {
  const c = nouveau("v21-plein");
  mkdirSync(join(c.travail, "codex"), { recursive: true }); writeFileSync(join(c.travail, "codex", "precieux.txt"), "à garder");
  const r = relire(c);
  ok(r.code === 2 && /non vide/.test(r.j.message || ""), `exit ${r.code} ${r.j.message}`);
  ok(existsSync(join(c.travail, "codex", "precieux.txt")) && !appels(c.journal).length, "le dossier a perdu un fichier, ou un agent a été lancé");
  const v = nouveau("v21-vide"); mkdirSync(v.travail);
  const rv = relire(v);
  ok(rv.code === 0 && rv.j.verdict === "PASS", `dossier vide : exit ${rv.code} ${rv.j.message || ""}`);
});
check("V21 ROUGE→VERT : seules les copies créées par l'exécution s'effacent : à la reprise, la copie de l'agent fini lors de l'exécution interrompue reste", () => {
  const c = nouveau("v21-reprise");
  relire(c, [], { FAUX_ANTIGRAVITY: "tue-parent" });
  attendreMort(etatTrio(c).taches.antigravity.pid);
  ok(existsSync(join(c.travail, "codex", "doc.md")), "la copie de Codex manque après l'interruption");
  const r = relire(c, ["--reprendre"]);
  ok(r.code === 0 && r.j.verdict === "PASS", `reprise : exit ${r.code} ${r.j.message || ""}`);
  ok(existsSync(join(c.travail, "codex", "doc.md")) && !existsSync(join(c.travail, "antigravity")), `copies après la reprise : codex ${existsSync(join(c.travail, "codex"))}, antigravity ${existsSync(join(c.travail, "antigravity"))}`);
});
// Lot 2a du challenge ISTO (STR-2, changement 11) : 1 livrable sur les 3 nommés est un compte court ; la demande rend PARTIEL (code 4) même quand le faux lanceur dit PASS.
check("V1 ROUGE→VERT, mis à jour par le changement 11 : la commande ressort l'union de fichiers_ecrits, des noms de --livrables et de --nom présents et non vides, même absents de fichiers_ecrits ; le compte court (1 sur 3) rend la demande PARTIEL", () => {
  const c = nouveau("v1-concevoir");
  const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html,absent.html,vide.html", "--travail", c.travail], { FAUX_JOURNAL: c.journal, FAUX_CODEX: "sans-liste", FAUX_DISPONIBLES: "codex" });
  ok(r.code === 4 && r.j.verdict === "PARTIEL" && JSON.stringify(r.j.compte) === JSON.stringify({ attendu: 3, livre: 1 }) && r.j.agents && (r.j.agents.codex.livrables || []).join() === "livrables/codex/maquette.html", `exit ${r.code} ${JSON.stringify(r.j.agents && r.j.agents.codex)}`);
  ok(readFileSync(join(c.travail, "livrables", "codex", "maquette.html"), "utf8") === "<html>variante</html>" && !existsSync(join(c.travail, "codex")), "livrable non ressorti, ou copie non retirée");
  const i = nouveau("v1-image");
  const ri = lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--nom", "phare.png", "--travail", i.travail], { FAUX_JOURNAL: i.journal, FAUX_CODEX: "sans-liste", FAUX_DISPONIBLES: "codex" });
  ok(ri.j.agents && (ri.j.agents.codex.livrables || []).join() === "livrables/codex/phare.png" && existsSync(join(i.travail, "livrables", "codex", "phare.png")), JSON.stringify(ri.j.agents && ri.j.agents.codex));
});
check("T23 ROUGE→VERT : image se lance sans --entree : chaque agent reçoit un dossier vide, l'image sort dans livrables/, la reprise sans --entree ne relance pas l'agent fini ; relire et concevoir exigent toujours --entree", () => {
  const c = nouveau("t23-image");
  const args = ["image", "--prompt", "un phare", "--nom", "phare.png", "--travail", c.travail];
  const env = { FAUX_JOURNAL: c.journal, FAUX_CODEX: "sans-liste", FAUX_DISPONIBLES: "codex" };
  const r = lancer(TRIO, args, env);
  ok(r.code === 0 && r.j.verdict === "PASS", `image sans --entree : exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  ok((r.j.agents.codex.livrables || []).join() === "livrables/codex/phare.png" && existsSync(join(c.travail, "livrables", "codex", "phare.png")), JSON.stringify(r.j.agents && r.j.agents.codex));
  ok(appelsDe(c, "codex").length === 1 && appelsDe(c, "codex")[0].contenu.length === 0, `l'agent n'a pas reçu un dossier vide : ${JSON.stringify(appelsDe(c, "codex").map((l) => l.contenu))}`);
  const reprise = lancer(TRIO, [...args, "--reprendre"], env);
  ok(reprise.code === 0 && reprise.j.verdict === "PASS" && appelsDe(c, "codex").length === 1, `reprise sans --entree : exit ${reprise.code} ${reprise.j.message || ""} ; appels ${appelsDe(c, "codex").length}`);
  for (const [geste, plus] of [["relire", ["--consigne", C]], ["concevoir", ["--consigne", C]]]) {
    const x = lancer(TRIO, [geste, ...plus, "--travail", join(T, `t23-refus-${geste}`)], env);
    ok(x.code === 2 && x.j.verdict === "REFUS" && /--entree attendu/.test(x.j.message || ""), `${geste} sans --entree : exit ${x.code} ${x.j.message}`);
  }
});
check("V1 ROUGE→VERT : une copie de livrable qui ne se vérifie pas garde le dossier de l'agent, et la sortie le dit", () => {
  const c = nouveau("v1-piege");
  const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal, FAUX_CODEX: "piege-copie", FAUX_DISPONIBLES: "codex" });
  ok(r.j.agents && (r.j.agents.codex.copies_non_verifiees || []).join() === "maquette.html", `exit ${r.code} ${JSON.stringify(r.j.agents && r.j.agents.codex)} ${r.err.slice(-300)}`);
  ok(existsSync(join(c.travail, "codex", "maquette.html")), "le dossier de l'agent a été effacé alors que la copie de son livrable a échoué");
});
// ——— T13 (revue 20261217a) : manifeste des livrables, reprise, livrable inchangé, geste en FAIL ———
const concevoirTrio = (c, plus = [], env = {}) => lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--travail", c.travail, ...plus], { FAUX_JOURNAL: c.journal, ...env });
check("T13 ROUGE→VERT : trio-etat.json garde par agent un manifeste d'empreintes des livrables ressortis (essai, nom, SHA-256) ; --reprendre sans toucher aux livrables ne relance personne", () => {
  const c = nouveau("t13-manifeste");
  const r = concevoirTrio(c);
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  for (const a of ["codex", "antigravity"]) {
    const m = etatTrio(c).taches[a].manifeste;
    ok(m && m.essai === 1 && m.livrables && Object.keys(m.livrables).join() === "maquette.html" && /^[0-9a-f]{64}$/.test(m.livrables["maquette.html"]), `${a} : manifeste ${JSON.stringify(m)}`);
  }
  const r2 = concevoirTrio(c, ["--reprendre"]);
  ok(r2.code === 0 && r2.j.verdict === "PASS" && appelsDe(c, "codex").length === 1 && appelsDe(c, "antigravity").length === 1 && !r2.j.agents.codex.reprise, `reprise intacte : exit ${r2.code} ${JSON.stringify(r2.j.agents || {})}`);
});
check("T13 ROUGE→VERT : un livrable modifié, ou disparu, entre 2 appels de --reprendre relance l'agent qui l'a rendu, et lui seul ; la relance remet le livrable et un manifeste neuf", () => {
  const c = nouveau("t13-reprise");
  concevoirTrio(c);
  const livre = (a) => join(c.travail, "livrables", a, "maquette.html");
  writeFileSync(livre("codex"), "<html>retouché à la main entre 2 appels</html>");
  const r = concevoirTrio(c, ["--reprendre"]);
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
  ok(appelsDe(c, "codex").length === 2 && appelsDe(c, "antigravity").length === 1, `appels : codex ${appelsDe(c, "codex").length} (attendu 2), antigravity ${appelsDe(c, "antigravity").length} (attendu 1)`);
  ok(/livrable/.test(r.j.agents.codex.reprise || "") && /maquette\.html/.test(r.j.agents.codex.reprise || "") && /modifi/.test(r.j.agents.codex.reprise || ""), `motif de reprise : ${r.j.agents.codex.reprise}`);
  ok(readFileSync(livre("codex"), "utf8") === "<html>variante</html>" && etatTrio(c).taches.codex.manifeste.essai === 2, "le livrable n'est pas remis par la relance, ou le manifeste n'est pas celui du 2e essai");
  rmSync(livre("antigravity"));
  const r2 = concevoirTrio(c, ["--reprendre"]);
  ok(appelsDe(c, "antigravity").length === 2 && appelsDe(c, "codex").length === 2 && /disparu/.test(r2.j.agents.antigravity.reprise || ""), `livrable disparu : codex ${appelsDe(c, "codex").length}, antigravity ${appelsDe(c, "antigravity").length}, ${r2.j.agents.antigravity.reprise}`);
  ok(existsSync(livre("antigravity")), "le livrable disparu n'est pas remis par la relance");
});
check("T13 ROUGE→VERT : un livrable resté identique à l'entrée ne ressort jamais, même nommé par --livrables ; la sortie le dit (livrables_inchanges), le manifeste ne le porte pas", () => {
  const c2 = nouveau("t13-inchange");
  const r2 = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "doc.md,direction.md", "--travail", c2.travail], { FAUX_JOURNAL: c2.journal, FAUX_CODEX: "inchange", FAUX_DISPONIBLES: "codex" });
  // Lot 2a (changement 11) : le livrable inchangé ne ressort pas, le compte est court (1 sur 2) et la demande rend PARTIEL (code 4), le faux lanceur disant PASS.
  ok(r2.code === 4 && r2.j.verdict === "PARTIEL" && JSON.stringify(r2.j.compte) === JSON.stringify({ attendu: 2, livre: 1 }) && r2.j.agents.codex.verdict === "PASS", `exit ${r2.code} ${JSON.stringify(r2.j.agents || {})}`);
  ok((r2.j.agents.codex.livrables || []).join() === "livrables/codex/direction.md" && !existsSync(join(c2.travail, "livrables", "codex", "doc.md")), `livrables ressortis : ${JSON.stringify(r2.j.agents.codex.livrables)}`);
  ok((r2.j.agents.codex.livrables_inchanges || []).join() === "doc.md" && Object.keys(etatTrio(c2).taches.codex.manifeste.livrables).join() === "direction.md", `inchangés : ${JSON.stringify(r2.j.agents.codex.livrables_inchanges)}, manifeste ${JSON.stringify(etatTrio(c2).taches.codex.manifeste)}`);
});
check("T13 ROUGE→VERT : un geste en FAIL ne ressort que les fichiers que le contrôle des livrables a admis : aucun sans champ livrables, seulement ceux qu'il nomme sinon", () => {
  const a = nouveau("t13-fail-ecrit");
  const ra = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--travail", a.travail], { FAUX_JOURNAL: a.journal, FAUX_CODEX: "fail-ecrit", FAUX_DISPONIBLES: "codex" });
  ok(ra.code === 1 && ra.j.agents.codex.verdict === "FAIL" && (ra.j.agents.codex.livrables || []).length === 0 && !existsSync(join(a.travail, "livrables", "codex")), `FAIL sans champ livrables : exit ${ra.code} ${JSON.stringify(ra.j.agents && ra.j.agents.codex)}`);
  const b = nouveau("t13-fail-admis");
  const rb = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--travail", b.travail], { FAUX_JOURNAL: b.journal, FAUX_CODEX: "fail-admis", FAUX_DISPONIBLES: "codex" });
  ok((rb.j.agents.codex.livrables || []).join() === "livrables/codex/maquette.html" && !existsSync(join(b.travail, "livrables", "codex", "bad.html")), `FAIL qui nomme un livrable admis : ${JSON.stringify(rb.j.agents && rb.j.agents.codex)}`);
});
check("ROUGE→VERT : la consigne de relire donne la commande confronter.mjs exacte : chemin absolu du script, --dossier vers l'entrée, les seules sources qui ont rendu une sortie", () => {
  const c = nouveau("commande-confronter");
  const r = relire(c, [], { FAUX_DISPONIBLES: "codex" });
  const k = r.j.consigne || "";
  ok(k.includes(`node "${CONFRONTER}"`) && k.includes(`--dossier "${E}"`), k);
  ok(k.includes(`--codex "${join(c.travail, "sorties", "codex.json")}"`) && !k.includes("--antigravity"), k);
  ok(!/<travail>|<entrée>/.test(k), `la commande garde des emplacements à remplir : ${k}`);
});

// ——— T8 — la confrontation à l'aveugle ———
const F8 = join(T, "t8"); mkdirSync(F8);
const ecrire = (nom, o) => { const f = join(F8, nom); writeFileSync(f, JSON.stringify(o)); return f; };
// T11 (revue 20261217a) : un accord ne se compte qu'entre extraits VÉRIFIÉS. Le constat commun (JSON vide) et le constat « consigne » portent donc chacun un extrait
// vérifié chez les 3 sources ; le constat « sans rapport » de Codex porte l'extrait que son contrôle déclare introuvable (marqué dans le tableau, seul de son groupe).
const CL = ecrire("claude.json", { relecteur: "claude", propositions: [
  { titre: "Le lanceur accepte un JSON vide comme une relecture", gravite: "grave", fichier: "doc.md", ligne: 10, extrait: "ligne dix" },
  { titre: "La consigne passe par la ligne de commande", gravite: "majeur", fichier: "doc.md", ligne: 30, extrait: "la consigne passe par la ligne de commande" },
  { titre: "Un défaut que seul ce relecteur voit dans la conclusion", gravite: "mineur", fichier: "doc.md", ligne: 80 }] });
const CX = ecrire("codex.json", { verdict: "PASS", geste: "relire", agent: "codex", json: { propositions: [
  { titre: "JSON vide accepté", gravite: "grave", fichier: "scripts/doc.md", ligne: 12, extrait: "ligne dix" },
  { titre: "La consigne passe encore par la ligne de commande Windows", gravite: "majeur", fichier: "doc.md", ligne: 55, extrait: "la consigne passe encore par la ligne de commande" },
  { titre: "Titre sans rapport aucun", gravite: "majeur", fichier: "autre.md", ligne: 10, extrait: "citation recomposée" }] },
  controle_extraits: { total: 3, verifies: 2, introuvables: [{ chemin: "propositions[2]", fichier: "autre.md", ligne: 10 }], non_verifiables: [] } });
const CG = ecrire("agy.json", { defauts: [
  { titre: "Garde du JSON vide contournée", severite: "critique", fichier: "doc.md", ligne: 11, extrait: "ligne dix" },
  { titre: "Chiffre faux dans le tableau des durées", severite: "majeur", fichier: "doc.md", ligne: 20 }] });
const confronter = (plus = [], env = {}) => {
  const journal = join(F8, `journal-${++n}.jsonl`), sortie = join(F8, `sortie-${n}.json`), md = join(F8, `tableau-${n}.md`);
  const r = lancer(CONFRONTER, ["--claude", CL, "--codex", CX, "--antigravity", CG, "--dossier", E, "--sortie", sortie, "--md", md, ...plus], { FAUX_JOURNAL: journal, ...env });
  return { ...r, journal, sortie, md };
};
check("T8 VERT : les constats se regroupent par lieu (lignes à 3 près) et par titre proche, la matrice compte vu par 3, 2 et 1 ; ROUGE : deux fichiers différents, ou deux lignes à plus de 3 d'écart aux titres sans rapport, ne se regroupent pas", () => {
  ok(proximite({ titre: "Même titre exact ici", fichier: "a.md", ligne: 10 }, { titre: "Même titre exact ici", fichier: "b.md", ligne: 10 }) === 0, "deux fichiers différents se regroupent");
  ok(proximite({ titre: "Contraste trop faible", fichier: "a.md", ligne: 10 }, { titre: "Fichier absent du dossier", fichier: "a.md", ligne: 20 }) === 0, "deux lignes éloignées aux titres sans rapport se regroupent");
  ok(proximite({ titre: "x", fichier: "doc.md", ligne: 10 }, { titre: "y", fichier: "scripts/doc.md", ligne: 13 }) >= 2, "même fichier à 3 lignes près non regroupé");
  ok(normaliserGravite("critique") === "grave" && normaliserGravite("Majeur") === "majeur" && normaliserGravite("low") === "mineur" && normaliserGravite("") === "non classé", "gravités mal ramenées");
  const r = confronter();
  ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.motif || r.j.message || ""}`);
  ok(r.j.matrice.vu_par_3 === 1 && r.j.matrice.vu_par_2 === 1 && r.j.matrice.vu_par_1 === 3, JSON.stringify(r.j.matrice));
  ok(r.j.constats[0].vu_par === 3 && r.j.constats[0].gravite === "grave" && r.j.constats[0].sources.join("") === "ABC", JSON.stringify(r.j.constats[0]));
});
check("T8 VERT : les sources sortent sous A, B, C ; la correspondance n'est que dans --sortie (revelation), jamais sur la sortie standard ni dans le tableau ; le tirage varie d'une fois à l'autre", () => {
  const r = confronter();
  const visible = JSON.stringify({ c: r.j.constats, m: r.j.matrice, s: r.j.sources, rev: r.j.revelation });
  ok(!/claude|codex|antigravity|gemini/i.test(visible.replace(/"consigne":"[^"]*"/, "")), `la sortie standard révèle une source : ${visible.slice(0, 300)}`);
  ok(r.j.revelation && r.j.revelation.fichier === r.sortie && !("A" in r.j.revelation), JSON.stringify(r.j.revelation));
  const rev = JSON.parse(readFileSync(r.sortie, "utf8")).revelation;
  ok(Object.keys(rev).sort().join("") === "ABC" && Object.values(rev).sort().join() === "antigravity,claude,codex", JSON.stringify(rev));
  const md = readFileSync(r.md, "utf8");
  ok(!/codex|antigravity|gemini/i.test(md), "le tableau révèle une source");
  const tirages = new Set([JSON.stringify(rev)]);
  for (let i = 0; i < 7 && tirages.size < 2; i++) tirages.add(JSON.stringify(JSON.parse(readFileSync(confronter().sortie, "utf8")).revelation));
  ok(tirages.size >= 2, "8 tirages ont donné la même correspondance : les étiquettes ne sont pas tirées au hasard");
});
check("T8 ROUGE→VERT : la réponse de Claude passe par verifier-extraits : PASS rend PASS (code 0), un extrait introuvable rend PARTIEL (code 4), un lanceur sans ce geste rend PARTIEL « non joué »", () => {
  const r = confronter();
  const appel = appels(r.journal).find((l) => l.geste === "verifier-extraits");
  ok(appel && appel.json === CL && appel.dossier === E, `appel de verifier-extraits : ${JSON.stringify(appel)}`);
  ok(r.j.controle_extraits_claude.joue && r.j.controle_extraits_claude.verdict === "PASS", JSON.stringify(r.j.controle_extraits_claude));
  const p = confronter([], { FAUX_VERIF: "PARTIEL" });
  ok(p.code === 4 && p.j.verdict === "PARTIEL" && /extraits introuvables/.test(p.j.motif || ""), `exit ${p.code} ${p.j.verdict} ${p.j.motif}`);
  const a = confronter([], { FAUX_VERIF: "absent" });
  ok(a.code === 4 && a.j.verdict === "PARTIEL" && /non joué/.test(a.j.motif || "") && a.j.controle_extraits_claude.joue === false, `exit ${a.code} ${a.j.motif}`);
  ok(/non joué/.test(readFileSync(a.md, "utf8")), "le tableau ne dit pas que le contrôle des extraits de Claude n'a pas été joué");
});
check("T8 VERT : une sortie du lanceur se lit par son champ json, et un extrait que son contrôle déclare introuvable se marque dans le tableau", () => {
  ok(extraireConstats({ propositions: [{ titre: "a", gravite: "grave" }], note: { titre: "pas un constat" } }).length === 1, "un objet hors liste compte comme constat");
  const r = confronter();
  const rev = JSON.parse(readFileSync(r.sortie, "utf8")).revelation;
  const lettreCodex = Object.keys(rev).find((l) => rev[l] === "codex");
  // T11 : le constat à l'extrait introuvable de Codex (« sans rapport ») est seul de son groupe ; on le cherche par l'étiquette, il n'est plus en tête.
  ok(r.j.constats.some((c) => c.extraits[lettreCodex] === "introuvable"), JSON.stringify(r.j.constats.map((c) => c.extraits)));
  ok(readFileSync(r.md, "utf8").includes(`${lettreCodex} introuvable`), "le tableau ne marque pas l'extrait introuvable");
});
check("T8 VERT : le tableau d'arbitrage porte les colonnes Retenu ou écarté et Preuve, la règle du défaut grave écarté remonté au porteur, et sépare les mineurs", () => {
  const md = readFileSync(confronter().md, "utf8");
  ok(/\| N° \| Gravité \| Constat \| Lieu \| Sources \| Vu par \| Extraits \| Retenu ou écarté \| Preuve \|/.test(md), "colonnes absentes");
  ok(/défaut grave écarté remonte au porteur/.test(md) && /vu par une seule source se recompte à la source/.test(md), "règles d'arbitrage absentes");
  ok(/## Défauts graves, majeurs et non classés/.test(md) && /## Défauts mineurs/.test(md), "sections absentes");
});
check("T8 ROUGE : --claude absent, --dossier absent, option inconnue : refus en code 2", () => {
  ok(lancer(CONFRONTER, ["--codex", CX, "--dossier", E]).code === 2, "--claude absent accepté");
  ok(lancer(CONFRONTER, ["--claude", CL]).code === 2, "--dossier absent accepté");
  ok(lancer(CONFRONTER, ["--claude", CL, "--dossier", E, "--gemini", CG]).code === 2, "option inconnue acceptée");
});
// Le regroupement des sorties réelles se juge par les fonctions exportées : un groupe ne porte jamais deux constats d'une même source.
check("T8 BORNE : un groupe porte au plus un constat par source, et la matrice compte chaque groupe une fois", () => {
  const g = regrouper([{ source: "codex", constats: [{ titre: "Même défaut", fichier: "a.md", ligne: 5 }, { titre: "Même défaut", fichier: "a.md", ligne: 6 }] }]);
  ok(g.length === 2 && g.every((x) => x.sources.length === 1), `deux constats d'une même source regroupés : ${JSON.stringify(g.map((x) => x.sources))}`);
  const m = matrice(g, ["codex"]);
  ok(m.vu_par_1 === 2 && m.par_source.codex.constats === 2 && m.par_source.codex.seul === 2, JSON.stringify(m));
});

// ——— T18 — l'extrait des règles jugées dérive des oracles ———
// Des oracles fictifs : un run-oracles-design.mjs dont la passe de fichier lance oracle-fictif.mjs (une règle bloquante ZZ9, une majeure
// ZZ8), un render_page.py dont la table FAMILLES porte une famille bloquante fictive et une en avertissement, un check_html.py exclu en entier.
const VRJ = join(ICI, "verifier-regles-jugees.mjs");
const F18 = join(T, "t18"), D18 = join(F18, "design"), P18 = join(F18, "page");
mkdirSync(D18, { recursive: true }); mkdirSync(P18, { recursive: true });
writeFileSync(join(D18, "run-oracles-design.mjs"), "function passeFichier(fichier, { muet = false } = {}) {\n  const out = [];\n  out.push(lancer('oracle-fictif.mjs', [fichier]));\n  return out;\n}\nlancer('oracle-hors-passe.mjs', []);\n");
writeFileSync(join(D18, "oracle-fictif.mjs"), "add('bloquant', 'ZZ9', 'règle fictive de recette', file);\nadd('majeur', 'ZZ8', 'règle majeure', file);\n");
writeFileSync(join(D18, "oracle-hors-passe.mjs"), "add('bloquant', 'HP1', 'hors de la passe de fichier', file);\n");
writeFileSync(join(P18, "render_page.py"), 'FAMILLES = [\n    ("v1_overflow", "V1 débordement horizontal", "bloquant"),\n    ("zz_famille", "Famille fictive de recette", "bloquant"),\n    ("v3_align", "V3 alignement", "avertissement"),\n]\n');
writeFileSync(join(P18, "check_html.py"), 'import json\nprint(json.dumps({"regles": ["A1"]}))\n');
const EXCL_CHECK = { oracle: "check_html.py", motif: "oracle de la charte Digit-AI, non joué au retour de concevoir (recette)" };
const verifier = (texteExtrait, exclusions) => {
  const ex = join(F18, `extrait-${++n}.md`), xf = join(F18, `exclusions-${n}.json`);
  writeFileSync(ex, texteExtrait); writeFileSync(xf, JSON.stringify(exclusions));
  return lancer(VRJ, ["--extrait", ex, "--exclusions", xf, "--oracles-design", D18, "--page-html", P18]);
};
const BASE18 = "1. **Débordement (V1).** Aucun débordement.\n2. **Famille (zz_famille).** Une consigne.\n";
check("T18 ROUGE→VERT : une règle bloquante fictive (ZZ9) de la passe de fichier rend FAIL tant que l'extrait ne la cite pas ; citée, ou exclue avec motif, PASS ; exclue sans motif, FAIL", () => {
  const rouge = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [] });
  ok(rouge.code === 1 && rouge.j.verdict === "FAIL" && rouge.j.manquantes.length === 1 && rouge.j.manquantes[0].regle === "ZZ9" && rouge.j.manquantes[0].oracle === "oracle-fictif.mjs", `exit ${rouge.code} ${JSON.stringify(rouge.j.manquantes)}`);
  ok(!rouge.j.manquantes.some((m) => m.regle === "ZZ8" || m.regle === "HP1"), "une règle majeure, ou d'un oracle hors de la passe de fichier, est exigée");
  const citee = verifier(BASE18 + "3. **Fictive (ZZ9).** Une consigne.\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(citee.code === 0 && citee.j.verdict === "PASS" && citee.j.citees === 3, `citée : exit ${citee.code} ${JSON.stringify(citee.j.manquantes)}`);
  const exclue = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [{ regle: "ZZ9", oracle: "oracle-fictif.mjs", motif: "règle fictive qu'aucune page de concevoir ne déclenche (recette)" }] });
  ok(exclue.code === 0 && exclue.j.exclues === 1, `exclue avec motif : exit ${exclue.code}`);
  const nue = verifier(BASE18, { oracles: [EXCL_CHECK], regles: [{ regle: "ZZ9", oracle: "oracle-fictif.mjs", motif: "non" }] });
  ok(nue.code === 1 && nue.j.exclusions_sans_motif.includes("ZZ9"), `exclue sans motif : exit ${nue.code} ${JSON.stringify(nue.j.exclusions_sans_motif)}`);
});
check("T18 BORNE : un identifiant prolongé (ZZ9-1, AZZ9) ne cite pas ZZ9 ; une famille bloquante de render_page.py est exigée, une famille en avertissement ne l'est pas ; un oracle exclu en entier avec motif n'exige rien", () => {
  const prolonge = verifier(BASE18 + "3. **Autre (ZZ9-1, AZZ9).** Une consigne.\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(prolonge.code === 1 && prolonge.j.manquantes.some((m) => m.regle === "ZZ9"), "ZZ9-1 ou AZZ9 compte comme une citation de ZZ9");
  const sansFamille = verifier("1. **Débordement (V1).**\n3. **Fictive (ZZ9).**\n", { oracles: [EXCL_CHECK], regles: [] });
  ok(sansFamille.code === 1 && sansFamille.j.manquantes.map((m) => m.regle).join() === "zz_famille" && sansFamille.j.manquantes[0].oracle === "render_page.py", JSON.stringify(sansFamille.j.manquantes));
  const oracleExclu = verifier(BASE18, { oracles: [EXCL_CHECK, { oracle: "oracle-fictif.mjs", motif: "oracle fictif qu'aucune page de concevoir ne déclenche (recette)" }], regles: [] });
  ok(oracleExclu.code === 0 && oracleExclu.j.verdict === "PASS", `oracle exclu : exit ${oracleExclu.code} ${JSON.stringify(oracleExclu.j.manquantes)}`);
  const sansLanceur = lancer(VRJ, ["--oracles-design", join(F18, "absent"), "--page-html", P18]);
  ok(sansLanceur.code === 3, `oracles introuvables : exit ${sansLanceur.code}`);
});
check("T18 VERT : l'extrait du skill dit que le pilote joue render_page.py et run-oracles-design.mjs au retour, que l'agent n'a pas à les lancer, et garde {FORGE_ROOT}", () => {
  const texte = readFileSync(join(SKILL, "references", "regles-jugees-concevoir.md"), "utf8");
  ok(/le pilote joue lui-même/.test(texte) && /Tu n'as pas à les lancer/.test(texte) && /Ne les lance pas toi-même/.test(texte), "l'extrait ne dit pas que le pilote joue les oracles au retour");
  ok(texte.includes("{FORGE_ROOT}/digit-ai-forge-design/oracles/run-oracles-design.mjs") && /render_page\.py/.test(texte), "commandes ou racine du parc absentes");
  ok(!/Commandes à rejouer|si tes outils le permettent/.test(texte), "l'extrait demande encore à l'agent de rejouer les oracles");
});
const DESIGN_REEL = join(process.env.FORGE_ROOT || dirname(dirname(dirname(dirname(SKILL)))), "digit-ai-forge-design", "oracles", "run-oracles-design.mjs");
if (existsSync(DESIGN_REEL)) {
  check("T18 VERT : sur les oracles du poste, l'extrait et les exclusions du skill couvrent chaque règle bloquante", () => {
    const r = lancer(VRJ, []);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} : ${JSON.stringify(r.j.manquantes || r.j.message)}`);
    ok(r.j.regles_bloquantes >= 50 && r.j.oracles_lus.length >= 3, `trop peu de règles lues : ${r.j.regles_bloquantes}`);
  });
} else console.log(`  [SKIP] T18 sur les oracles du poste : ${DESIGN_REEL} absent (ni compté PASS, ni compté FAIL)`);

// TF-3287 : le hook d'écriture du pilot juge le fichier entier à chaque édition ; lanceur.md doit passer oracle-ecriture (EC-8 et EC-10), sinon
// chaque agent qui l'édite reçoit un FAIL sur des lignes qu'il n'a pas touchées.
const ECRITURE_REEL = join(process.env.FORGE_ROOT || dirname(dirname(dirname(dirname(SKILL)))), "digit-ai-factory", "oracles", "oracle-ecriture.mjs");
if (existsSync(ECRITURE_REEL)) {
  check("TF-3287 VERT : references/lanceur.md passe oracle-ecriture du pilot (EC-8 en-tête de colonne, EC-10 blocs de code)", () => {
    const r = spawnSync(process.execPath, [ECRITURE_REEL, join("references", "lanceur.md")], { cwd: SKILL, encoding: "utf8", timeout: 120000 });
    let j = null;
    try { j = JSON.parse(r.stdout); } catch { /* sortie illisible : le contrôle suivant le dit */ }
    ok(j, `sortie d'oracle-ecriture illisible (exit ${r.status}) : ${String(r.stderr).slice(0, 200)}`);
    const refus = (j.findings || []).filter((f) => f.statut === "FAIL").map((f) => `${f.regle} l.${f.ligne || "?"}`);
    ok(j.verdict === "PASS" && !refus.length, `verdict ${j.verdict} : ${refus.join(", ")}`);
  });
} else console.log(`  [SKIP] TF-3287 sur oracle-ecriture du poste : ${ECRITURE_REEL} absent (ni compté PASS, ni compté FAIL)`);

// ——— T26, T28, T29 et la documentation de ce qu'ajoutent les lots v1, v2 et a ———
const lireDoc = (f) => readFileSync(join(SKILL, f), "utf8").replace(/\r\n/g, "\n");
const SKILL_MD = lireDoc("SKILL.md"), LANCEUR_MD = lireDoc(join("references", "lanceur.md"));
const INSTALLER_MD = lireDoc(join("references", "installer-codex-et-gemini.md")), HISTORIQUE_MD = lireDoc(join("references", "historique.md"));
const TRANSCRIPTION_MD = lireDoc(join("references", "transcription.md"));
check("T26 ROUGE→VERT : SKILL.md pèse moins de 12 000 octets et porte la table « verdict, cause, geste de Claude » ; un texte de 28 317 octets est refusé", () => {
  const leger = (t) => Buffer.byteLength(t, "utf8") < 12000;
  ok(!leger("x".repeat(28317)), "le prédicat accepte 28 Ko : le rouge ne prouve rien");
  const octets = Buffer.byteLength(readFileSync(join(SKILL, "SKILL.md")));
  ok(octets < 12000, `SKILL.md pèse ${octets} octets`);
  ok(/\| Verdict \| Cause \| Geste de Claude \|/.test(SKILL_MD), "table « verdict, cause, geste de Claude » absente");
});
check("T26 : les récits d'incidents quittent SKILL.md sans rien perdre : chaque référence de la version 1.12.0 se retrouve dans SKILL.md ou references/historique.md", () => {
  const REFS_1_12 = ["20261123c", "20261127d", "20261127e", "20261201c", "20261205a", "20261206f", "20261206g", "D-231", "D-240", "RP-229", "RP-231", "RP-232", "RT-124", "RT-155", "RT-156", "RT-68", "RT-69", "RT-93", "TF-2908", "TF-2915", "TF-2916", "TF-2989", "TF-3047", "TF-3053", "TF-3097", "TF-3098", "TF-3133", "TF-3184", "TF-3186", "essai A-6"];
  const perdues = REFS_1_12.filter((r) => !SKILL_MD.includes(r) && !HISTORIQUE_MD.includes(r));
  ok(!perdues.length, `références perdues : ${perdues.join(", ")}`);
  // Les phrases se comparent espaces repliés : le texte déplacé garde ses retours à la ligne d'origine.
  const replier = (t) => t.replace(/\s+/g, " ");
  ok(!/Le fait, lot Produit-82|ledger seq 1278|168 796 octets|Codex a plafonné/.test(replier(SKILL_MD)), "SKILL.md garde un récit d'incident");
  for (const phrase of ["Codex a plafonné sa note à 40", "9 tranches sur 23 sont parties", "Codex n'a rien lu et a rendu en 48 s", "un juge Claude notait seul Claude", "168 796 octets", "9 % de sa fenêtre de 5 heures"])
    ok(replier(HISTORIQUE_MD).includes(phrase), `historique.md a perdu : ${phrase}`);
});
check("T26 : 4 gestes partout ; SKILL.md et la procédure d'installation nomment les 4, « 3 gestes » ne paraît plus", () => {
  ok(/## Les 4 gestes/.test(SKILL_MD) && ["relire", "concevoir", "image", "transcrire"].every((g) => SKILL_MD.includes(`| \`${g}\` |`)), "la table des 4 gestes est incomplète");
  ok(!/\b3 gestes\b/.test(SKILL_MD + INSTALLER_MD), "un « 3 gestes » subsiste");
  ok(/4 gestes/.test(INSTALLER_MD) && /transcrire un audio/.test(INSTALLER_MD), "la procédure d'installation ne dit pas les 4 gestes");
});
check("T28 ROUGE→VERT : sous un mandat de lecture seule ou de constats seuls, la ligne « un document » prescrit les constats et les corrections proposées, sans écriture", () => {
  const ligne = (t) => t.split("\n").find((l) => l.startsWith("| un document, un prompt, une analyse |")) || "";
  const suitLeMandat = (l) => /lecture seule/.test(l) && /constats seuls/.test(l) && /corrections proposées/.test(l) && /sans écriture/.test(l) && /version corrigée/.test(l);
  ok(!suitLeMandat("| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine | `relire` à charge ; un défaut vu par un seul se recompte à la source |"), "le prédicat accepte la ligne de la version 1.12.0 : le rouge ne prouve rien");
  ok(suitLeMandat(ligne(SKILL_MD)), `la ligne ne suit pas le mandat : ${ligne(SKILL_MD).slice(0, 220)}`);
});
check("T29 ROUGE→VERT : la procédure d'installation et SKILL.md disent la même règle sur l'API payante (jamais de clé pour le lanceur ; la transcription seule, après un échec mesuré et l'accord du porteur sur la dépense)", () => {
  const regle = (t) => /jamais de clé d'API/.test(t) && /transcription/.test(t) && /(échec|FAIL) mesuré/.test(t) && /accord .{0,30}sur la dépense/.test(t);
  ok(!regle("Chaque agent consomme votre abonnement, jamais une clé d'API : la Factory n'autorise aucune API payante hors de Claude."), "le prédicat accepte la phrase de la version 1.12.0 : le rouge ne prouve rien");
  ok(regle(SKILL_MD), "SKILL.md ne dit pas la règle");
  ok(regle(INSTALLER_MD), "la procédure d'installation ne dit pas la règle");
  ok(/--verifier/.test(INSTALLER_MD) && /Logged in using an API key/.test(INSTALLER_MD), "la procédure ne dit pas que la vérification du poste refuse une connexion par clé");
});
check("Documentation : chaque ajout des lots v1, v2 et a, et des T8, T12 à T18, est nommé dans SKILL.md ou references/lanceur.md", () => {
  const DOCS = SKILL_MD + "\n" + LANCEUR_MD + "\n" + TRANSCRIPTION_MD;
  const attendus = [
    [/trio\.mjs/, "commande trio (T13)"], [/voie par défaut d'une demande au Trio/, "trio, voie par défaut"],
    [/confronter\.mjs/, "confronter (T8)"], [/sous A, B, C/, "variantes sous A, B, C (T8)"], [/défaut grave écarté par Claude remonte au porteur/, "grave écarté remonté (T8)"],
    [/tableau d'arbitrage/, "tableau d'arbitrage (T8)"], [/remède par défaut/, "--pseudonymes, remède par défaut (T12)"],
    [/agents-tiers-journal\.jsonl/, "journal des gestes (T14)"], [/AGENT_TIERS_JOURNAL=0/, "journal coupé (T14)"],
    [/etat \[--verifier\]/, "etat --verifier (T15)"], [/Consigne par fichier/, "consigne par fichier (T9)"], [/Contrôle strict des options/, "contrôle strict (T20)"],
    [/`--sandbox` : non prouvé/, "confinement de l'écriture non prouvé (T16, le banc est retiré)"], [/commandes pour `concevoir` seul/, "moindre privilège d'Antigravity (T16)"],
    [/verifier-extraits/, "geste verifier-extraits"], [/joue lui-même `render_page\.py` et `run-oracles-design\.mjs`/, "oracles de design côté pilote (T18)"],
    [/oracles_design/, "verdict oracles_design"], [/verifier-regles-jugees\.mjs/, "vérificateur des règles jugées (T18)"],
    [/preuve de lecture/, "preuve de lecture (T1)"], [/livrable déclaré manquant/, "livrables manquants (T3)"], [/PNG/, "image PNG (T3)"],
    [/20 %/, "seuils des extraits (T4)"], [/banc de chargement/, "banc de chargement (T5)"], [/enveloppe/, "enveloppe d'Antigravity (T23)"],
    [/--parallele/, "--parallele (T24)"], [/--chevauchement-s/, "--chevauchement-s (T24)"], [/provenance/, "provenance des tranches"],
    [/mesurer-fidelite\.mjs/, "mesurer-fidelite (T30)"], [/modeles-tiers\.json/, "référentiel des modèles (T19)"],
    [/arbre de processus/, "délai qui arrête l'arbre (T21)"], [/fichier d'entrée modifié/, "relecture qui modifie l'entrée (T22)"],
  ];
  const manquent = attendus.filter(([m]) => !m.test(DOCS)).map(([, nom]) => nom);
  ok(!manquent.length, `non documenté : ${manquent.join(" ; ")}`);
  ok(SKILL_MD.includes("](references/lanceur.md)") && SKILL_MD.includes("](references/historique.md)"), "SKILL.md ne renvoie pas à lanceur.md et historique.md");
});

// V12 (revue 20261215b) : lanceur.md se relit contre le code fusionné ; il ne garde ni l'aveu d'une doc écrite sans voir le code, ni les
// marques internes des lots, et nomme chaque ajout de la campagne trio-1.14.
check("V12 : lanceur.md réconcilié avec la 1.14.0, sans marque de lot, et chaque ajout de la campagne trio-1.14 documenté", () => {
  ok(!/sans que l'auteur de ce fichier ait vu leur code/.test(LANCEUR_MD), "lanceur.md avoue encore une doc écrite sans voir le code");
  ok(!/\(lots? v[12]|lot v[12]\)|\(lot a\)|interface \d/.test(LANCEUR_MD), "lanceur.md garde des marques internes de lot ou d'interface");
  const DOCS = SKILL_MD + "\n" + LANCEUR_MD + "\n" + TRANSCRIPTION_MD;
  const attendus = [
    [/delai_atteint/, "délai atteint (V7)"], [/1 s par 4 Ko/, "délai de relire selon la taille (V3)"], [/preuves_lecture/, "preuve de lecture par contenu (V4)"],
    [/15 caractères/, "extraits de 15 caractères (V6)"], [/livrables_inchanges/, "livrable inchangé (V2)"], [/aveu_erreur/, "aveu d'erreur (V7)"],
    [/OPENAI_API_KEY/, "clés d'API retirées (V16)"], [/agent-tiers-zone/, "zone du lanceur (V15)"], [/TRONQUÉE/, "inventaire tronqué (V29)"],
    [/--avec-reponse/, "réponse brute (V32)"], [/offline=True/, "banc hors ligne (V34)"], [/--relancer/, "relance ciblée (V8)"],
    [/NON_VERIFIE/, "agent non vérifié (V18)"], [/--details/, "détail anonyme (V9)"], [/--variantes/, "variantes A, B, C (V10)"],
    [/sources_ecartees/, "source écartée (V13)"], [/couple oracle et règle/, "exclusion par couple (V30)"], [/--fichier-contexte/, "contexte par fichier (V23)"],
    [/motif_code/, "code de motif (V28)"], [/recette-integration\.mjs/, "recette d'intégration (V11)"],
  ];
  const manquent = attendus.filter(([m]) => !m.test(DOCS)).map(([, nom]) => nom);
  ok(!manquent.length, `non documenté : ${manquent.join(" ; ")}`);
});

// ——— TF-3253 — l'annexe projet/ du geste relire, côté commande du Trio (le lanceur la pose ; recette-lancement.mjs et recette-integration.mjs la jugent) ———
{
  const gitF = (cwd, ...a) => spawnSync("git", ["-c", "user.name=recette", "-c", "user.email=recette@exemple.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8" });
  const D = join(T, "depot-annexe"); mkdirSync(join(D, "src"), { recursive: true });
  gitF(D, "init", "-q"); writeFileSync(join(D, "src", "a.mjs"), "export const a = 1;\n"); gitF(D, "add", "-A"); gitF(D, "commit", "-q", "-m", "un");
  const SHA1 = gitF(D, "rev-parse", "HEAD").stdout.trim();
  const REPONSE = join(T, "reponse-claude.json"); writeFileSync(REPONSE, JSON.stringify({ propositions: [] }));
  const ANNEXE = ["--annexe", D, "--exclure", "*.log", "--exclure", "docs/**", "--reponse-claude", REPONSE];
  check("TF-3253 ROUGE→VERT : trio.mjs relire --annexe résout HEAD une fois, passe --annexe, --commit <sha> et chaque --exclure aux 2 lanceurs (jamais la réponse de Claude), écrit le commit dans la sortie et dans trio-etat.json ; une reprise relance sur ce commit même si HEAD a bougé", () => {
    const c = nouveau("annexe");
    const r = relire(c, ANNEXE);
    ok(r.code === 0 && r.j.verdict === "PASS" && r.j.annexe && r.j.annexe.commit === SHA1 && r.j.annexe.depot === D, `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.annexe)} ${r.j.message || ""}`);
    for (const a of ["codex", "antigravity"]) {
      const x = appels(c.journal).find((l) => l.agent === a), s = x ? x.argv.join(" ") : "";
      ok(s.includes(`--annexe ${D}`) && s.includes(`--commit ${SHA1}`) && s.includes("--exclure *.log") && s.includes("--exclure docs/**") && !s.includes(REPONSE), `${a} : ${s.slice(0, 400)}`);
    }
    ok(JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8")).annexe_commit === SHA1, "trio-etat.json ne garde pas le commit de l'annexe");
    const k = nouveau("annexe-reprise");
    const r1 = relire(k, ANNEXE, { FAUX_ANTIGRAVITY: "tue-parent" });
    ok(r1.code !== 0 && !r1.j.verdict, `la commande n'a pas été interrompue : exit ${r1.code} ${r1.j.verdict} ${r1.j.message || ""}`);
    attendreMort(JSON.parse(readFileSync(join(k.travail, "trio-etat.json"), "utf8")).taches.antigravity.pid);
    writeFileSync(join(D, "src", "b.mjs"), "export const b = 2;\n"); gitF(D, "add", "-A"); gitF(D, "commit", "-q", "-m", "deux");
    const r2 = relire(k, [...ANNEXE, "--reprendre"]);
    // Le mode tue-parent du faux lanceur ne note pas ses arguments : seul l'essai de la reprise se lit.
    const essais = appels(k.journal).filter((l) => l.agent === "antigravity").map((l) => (l.argv || []).join(" "));
    ok(r2.code === 0 && r2.j.annexe.commit === SHA1 && essais.length === 2 && essais[1].includes(`--commit ${SHA1}`), `reprise : exit ${r2.code} ${JSON.stringify(r2.j.annexe)} ; essais : ${essais.map((x) => x.slice(0, 120)).join(" | ")}`);
  });
  check("TF-3253 ROUGE→VERT : aveugle de l'auteur — trio.mjs refuse (code 2) une annexe dont le dépôt contient --travail ou la réponse de Claude, et --annexe sans --reponse-claude ; --annexe avec concevoir ou image, et --commit ou --exclure sans --annexe, sont refusés ; rien n'est lancé", () => {
    const dedansTravail = { travail: join(D, "travail-du-trio"), journal: join(T, "journal-aveugle-1.jsonl") };
    const a = relire(dedansTravail, ANNEXE);
    ok(a.code === 2 && /aveugle de l'auteur/.test(a.j.message || "") && /dossier de travail/.test(a.j.message || "") && !existsSync(dedansTravail.travail), `--travail dans le dépôt : exit ${a.code} ${a.j.message}`);
    const reponseDedans = join(D, "reponse-claude.json"); writeFileSync(reponseDedans, "{}");
    const b = relire(nouveau("reponse-dedans"), ["--annexe", D, "--reponse-claude", reponseDedans]);
    ok(b.code === 2 && /aveugle de l'auteur/.test(b.j.message || "") && /réponse de Claude/.test(b.j.message || ""), `réponse dans le dépôt : exit ${b.code} ${b.j.message}`);
    rmSync(reponseDedans, { force: true });
    const s = relire(nouveau("sans-reponse"), ["--annexe", D]);
    ok(s.code === 2 && /--annexe exige --reponse-claude/.test(s.j.message || ""), `sans --reponse-claude : exit ${s.code} ${s.j.message}`);
    for (const g of ["concevoir", "image"]) {
      const x = lancer(TRIO, [g, "--entree", E, ...(g === "image" ? ["--prompt", "un phare", "--nom", "phare.png"] : ["--consigne", C]), "--annexe", D, "--travail", nouveau(`annexe-${g}`).travail]);
      ok(x.code === 2 && new RegExp(`--annexe : option refusée pour le geste ${g}`).test(x.j.message || ""), `${g} : exit ${x.code} ${x.j.message}`);
    }
    const z = relire(nouveau("commit-seul"), ["--commit", SHA1]);
    ok(z.code === 2 && /ne vont qu'avec --annexe/.test(z.j.message || ""), `--commit seul : exit ${z.code} ${z.j.message}`);
  });
  // T3 (revue 20261217a) : la commande de confrontation porte l'annexe et le commit résolu du lancement, pas HEAD d'aujourd'hui.
  check("T3 ROUGE→VERT : avec --annexe, la commande de confrontation de la consigne porte --annexe <dépôt> et --commit <sha résolu du lancement>, --etat et le chemin de la réponse", () => {
    const c = nouveau("t3-annexe");
    const r = relire(c, ANNEXE);
    const k = r.j.consigne || "";
    ok(r.code === 0 && /^[0-9a-f]{40}$/.test(r.j.annexe.commit) && k.includes(`--annexe "${D}" --commit ${r.j.annexe.commit}`) && k.includes(`--etat "${join(c.travail, "trio-etat.json")}"`) && k.includes(`--claude "${REPONSE}"`), `commande : ${k}`);
  });
  // R2 (reste du lot 1, T3) : les motifs --exclure du lancement ne s'arrêtent pas aux lanceurs, la confrontation les relaie pour juger les extraits de Claude.
  check("R2 ROUGE→VERT : avec --annexe et --exclure, la commande de confrontation de la consigne relaie chaque motif, dans l'ordre, après --annexe et --commit ; sans --exclure, elle n'en porte aucun", () => {
    const r = relire(nouveau("r2-exclure"), ANNEXE);
    const k = r.j.consigne || "";
    ok(r.code === 0 && k.includes(`--annexe "${D}" --commit ${r.j.annexe.commit} --exclure "*.log" --exclure "docs/**"`), `motifs non relayés à la confrontation : ${k}`);
    const sans = relire(nouveau("r2-sans"), ["--annexe", D, "--reponse-claude", REPONSE]);
    ok(sans.code === 0 && /--annexe "/.test(sans.j.consigne || "") && !/--exclure/.test(sans.j.consigne || ""), `sans --exclure, la commande en porte : ${sans.j.consigne}`);
  });
  // R3 (lot trio-l2g) : annexe.forfait_delai_s (T5) et annexe.exclusions_depot (T7) restent dans sorties/<agent>.json ; le Trio les relaye par agent, noms de modèle masqués (T4).
  check("R3 ROUGE→VERT : trio.mjs relire --annexe relaye par agent le forfait de délai et les exclusions du dépôt (motifs, date, motifs sans effet) du lanceur, le nom d'un agent dans un motif masqué ; --delai explicite : forfait 0 ; sans annexe, aucune clé", () => {
    const c = nouveau("r3-annexe");
    const r = relire(c, ANNEXE);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    for (const a of ["codex", "antigravity"]) {
      const x = r.j.agents[a].reglages_annexe, s = JSON.parse(readFileSync(join(c.travail, "sorties", `${a}.json`), "utf8")).annexe;
      ok(s && s.forfait_delai_s === 150 && s.exclusions_depot.motifs.includes(".codex/cache/**"), `${a} : le lanceur ne porte pas ce que la recette attend : ${JSON.stringify(s)}`);
      ok(x && x.forfait_delai_s === 150 && x.exclusions_depot && x.exclusions_depot.depot === "depot-fictif" && x.exclusions_depot.date === "2026-12-17"
        && x.exclusions_depot.motifs.join() === `${masquerTiers(".codex/cache/**")},docs/**` && x.exclusions_depot.sans_effet.join() === "docs/**", `${a} : reglages_annexe ${JSON.stringify(x)}`);
    }
    // Fusion du second lot : depuis R1 (lot trio-l2d), un nom pris dans un chemin (« .codex/cache/** ») n'est plus masqué ; les motifs
    // d'exclusion sont des chemins du dépôt, qui n'attribuent aucun constat. Ils sont jugés plus haut par égalité avec masquerTiers ; le reste
    // des réglages relayés ne nomme aucun agent.
    const relayes = JSON.stringify(["codex", "antigravity"].map((a) => { const x = r.j.agents[a].reglages_annexe || {}; return { ...x, exclusions_depot: { ...(x.exclusions_depot || {}), motifs: undefined, sans_effet: undefined } }; }));
    ok(!/codex|gemini|antigravity/i.test(relayes), `un nom d'agent reste dans les réglages relayés : ${(relayes.match(/.{0,30}(codex|gemini|antigravity).{0,20}/i) || [""])[0]}`);
    const d = relire(nouveau("r3-delai"), [...ANNEXE, "--delai", "40"]);
    ok(d.j.agents.codex.reglages_annexe && d.j.agents.codex.reglages_annexe.forfait_delai_s === 0, `avec --delai : ${JSON.stringify(d.j.agents.codex.reglages_annexe)}`);
    const n = relire(nouveau("r3-sans"));
    ok(n.code === 0 && !("reglages_annexe" in n.j.agents.codex) && !("reglages_annexe" in n.j.agents.antigravity), "sans annexe, le résumé porte reglages_annexe");
  });
}

// ——— TF-3256 — --secrets-acceptes, côté commande du Trio (le lanceur juge les entrées ; recette-lancement.mjs le prouve) : trio.mjs relaie le fichier tel quel aux 2 lanceurs ———
{
  const ACCEPTES = join(T, "secrets-acceptes.json");
  writeFileSync(ACCEPTES, JSON.stringify([{ fichier: "doc.md", ligne: 3, regle: "generic-api-key", motif: "valeur factice d'une fixture, sans service", empreinte: "0123456789abcdef" }]));
  check("TF-3256 ROUGE→VERT : trio.mjs relire, concevoir et image passent --secrets-acceptes (chemin absolu, tel quel) aux 2 lanceurs ; un fichier absent est refusé en code 2, rien n'est lancé ; l'option entre dans la demande (une reprise exige la même)", () => {
    const c = nouveau("secrets-relire");
    const r = relire(c, ["--secrets-acceptes", ACCEPTES]);
    ok(r.code === 0 && r.j.verdict === "PASS", `relire : exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    for (const a of ["codex", "antigravity"]) {
      const x = appels(c.journal).find((l) => l.agent === a), s = x ? x.argv.join(" ") : "";
      ok(s.includes(`--secrets-acceptes ${ACCEPTES}`), `${a} : ${s.slice(0, 300)}`);
    }
    const k = nouveau("secrets-concevoir");
    const g = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", k.travail, "--secrets-acceptes", ACCEPTES], { FAUX_JOURNAL: k.journal });
    ok(g.code === 0 && ["codex", "antigravity"].every((a) => (appels(k.journal).find((l) => l.agent === a) || { argv: [] }).argv.join(" ").includes(`--secrets-acceptes ${ACCEPTES}`)), `concevoir : exit ${g.code} ${g.j.verdict} ${g.j.message || ""}`);
    const m = nouveau("secrets-image");
    const i = lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--nom", "phare.png", "--travail", m.travail, "--secrets-acceptes", ACCEPTES], { FAUX_JOURNAL: m.journal });
    ok(i.code === 0 && ["codex", "antigravity"].every((a) => (appels(m.journal).find((l) => l.agent === a) || { argv: [] }).argv.join(" ").includes(`--secrets-acceptes ${ACCEPTES}`)), `image : exit ${i.code} ${i.j.verdict} ${i.j.message || ""}`);
    const sans = nouveau("secrets-sans");
    relire(sans);
    ok(!appels(sans.journal).some((l) => (l.argv || []).includes("--secrets-acceptes")), "sans l'option, le lanceur ne la reçoit pas");
    const absent = nouveau("secrets-absent");
    const a = relire(absent, ["--secrets-acceptes", join(T, "inexistant.json")]);
    ok(a.code === 2 && /--secrets-acceptes : fichier absent/.test(a.j.message || "") && !appels(absent.journal).length, `fichier absent : exit ${a.code} ${a.j.message}`);
    const e = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
    ok(e.signature && e.signature.secrets_acceptes === ACCEPTES && !("secrets_acceptes" in JSON.parse(readFileSync(join(sans.travail, "trio-etat.json"), "utf8")).signature), "la signature de la demande ne porte pas (ou porte à tort) le fichier");
    const reprise = relire(c, ["--reprendre"]);
    ok(reprise.code === 2 && /une autre demande/.test(reprise.j.message || ""), `reprise sans l'option : exit ${reprise.code} ${reprise.j.message}`);
  });
}

// ——— T2 (revue 20261217a) — le sceau de la réponse de Claude : gardé par trio.mjs avant le lancement, contrôlé par confronter.mjs ———
{
  const CONSTAT_CLAUDE = { titre: "Le défaut commun aux deux relecteurs", gravite: "grave", fichier: "doc.md", ligne: 3, extrait: "ligne trois du document" };
  const reponse = (nom, plus = []) => { const f = join(T, nom); writeFileSync(f, JSON.stringify({ propositions: [CONSTAT_CLAUDE, ...plus] })); return f; };
  check("T2 ROUGE→VERT : --reponse-claude admis sans --annexe ; l'empreinte SHA-256 et l'heure sont dans trio-etat.json AVANT le lancement des 2 agents (le faux lanceur les lit à son appel), la réponse ne part jamais aux agents ; une autre réponse donne une autre empreinte", () => {
    const REP = reponse("reponse-t2.json"), c = nouveau("t2-sceau");
    const r = relire(c, ["--reponse-claude", REP]);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    const s = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8")).reponse_claude;
    ok(s && /^[0-9a-f]{64}$/.test(s.empreinte) && s.chemin === REP && !Number.isNaN(Date.parse(s.scelle_le)), `sceau de l'état : ${JSON.stringify(s)}`);
    const lances = appels(c.journal).filter((l) => l.agent);
    ok(lances.length === 2 && lances.every((l) => l.sceau_vu && l.sceau_vu.empreinte === s.empreinte), `le sceau n'était pas dans l'état au lancement : ${JSON.stringify(lances.map((l) => l.sceau_vu))}`);
    ok(lances.every((l) => !l.argv.join(" ").includes(REP)), "la réponse de Claude est passée au lanceur");
    ok(r.j.reponse_claude && r.j.reponse_claude.empreinte === s.empreinte, `la sortie ne dit pas le sceau : ${JSON.stringify(r.j.reponse_claude)}`);
    const k = nouveau("t2-autre");
    relire(k, ["--reponse-claude", reponse("reponse-t2-autre.json", [{ titre: "Un autre défaut", gravite: "mineur" }])]);
    ok(JSON.parse(readFileSync(join(k.travail, "trio-etat.json"), "utf8")).reponse_claude.empreinte !== s.empreinte, "deux réponses différentes ont la même empreinte");
  });
  check("T2 ROUGE→VERT : une réponse de Claude rangée dans --entree est refusée (code 2), rien n'est lancé ni créé ; --reponse-claude est refusé pour concevoir et image", () => {
    const dedans = join(E, "reponse-dans-entree.json"); writeFileSync(dedans, JSON.stringify({ propositions: [] }));
    try {
      const c = nouveau("t2-dedans");
      const r = relire(c, ["--reponse-claude", dedans]);
      ok(r.code === 2 && /aveugle de l'auteur/.test(r.j.message || "") && /--entree/.test(r.j.message || "") && !appels(c.journal).length && !existsSync(c.travail), `exit ${r.code} ${r.j.message}`);
    } finally { rmSync(dedans, { force: true }); }
    const REP = reponse("reponse-t2-gestes.json");
    const g = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--reponse-claude", REP, "--travail", nouveau("t2-concevoir").travail]);
    ok(g.code === 2 && /--reponse-claude : option refusée pour le geste concevoir/.test(g.j.message || ""), `concevoir : exit ${g.code} ${g.j.message}`);
  });
  check("T2 ROUGE→VERT : une reprise refuse une réponse de Claude modifiée depuis le premier lancement (empreinte), et reprend quand elle est intacte", () => {
    const REP = reponse("reponse-t2-reprise.json"), c = nouveau("t2-reprise");
    const r1 = relire(c, ["--reponse-claude", REP], { FAUX_ANTIGRAVITY: "tue-parent" });
    ok(r1.code !== 0 && !r1.j.verdict, `la commande n'a pas été interrompue : exit ${r1.code} ${r1.j.verdict}`);
    attendreMort(JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8")).taches.antigravity.pid);
    const avant = readFileSync(REP, "utf8");
    writeFileSync(REP, avant.replace("grave", "mineur"));
    const r2 = relire(c, ["--reponse-claude", REP, "--reprendre"]);
    ok(r2.code === 2 && /réponse de Claude/.test(r2.j.message || "") && /modifi/.test(r2.j.message || ""), `réponse modifiée : exit ${r2.code} ${r2.j.message}`);
    writeFileSync(REP, avant);
    const r3 = relire(c, ["--reponse-claude", REP, "--reprendre"]);
    ok(r3.code === 0 && r3.j.verdict === "PASS", `réponse rétablie : exit ${r3.code} ${r3.j.message || ""}`);
  });
  check("T2 ROUGE→VERT : confronter.mjs --etat refuse (code 2, ni tableau ni sortie écrits) une réponse de Claude dont l'empreinte a changé depuis le lancement, et accepte la réponse intacte ; un état sans sceau est refusé", () => {
    const REP = reponse("reponse-t2-confronter.json"), c = nouveau("t2-confronter");
    const r = relire(c, ["--reponse-claude", REP]);
    ok(r.code === 0, `lancement : exit ${r.code} ${r.j.message || ""}`);
    const etat = join(c.travail, "trio-etat.json");
    const conf = (nom, plus = []) => {
      const sortie = join(c.travail, `${nom}.json`), md = join(c.travail, `${nom}.md`);
      return { ...lancer(CONFRONTER, ["--claude", REP, "--codex", join(c.travail, "sorties", "codex.json"), "--dossier", E, "--etat", etat, "--sortie", sortie, "--md", md, ...plus], { FAUX_JOURNAL: c.journal }), sortie, md };
    };
    const bon = conf("intacte");
    ok(bon.code === 0 && bon.j.sceau_claude && bon.j.sceau_claude.verifie === true && existsSync(bon.sortie), `réponse intacte : exit ${bon.code} ${JSON.stringify(bon.j.sceau_claude)} ${bon.j.message || bon.j.motif || ""}`);
    const avant = readFileSync(REP, "utf8");
    writeFileSync(REP, avant.replace("grave", "mineur"));
    const mauvais = conf("modifiee");
    ok(mauvais.code === 2 && mauvais.j.verdict === "REFUS" && /empreinte/.test(mauvais.j.message || "") && /scell/.test(mauvais.j.message || "") && !existsSync(mauvais.sortie) && !existsSync(mauvais.md), `réponse modifiée : exit ${mauvais.code} ${mauvais.j.message}`);
    writeFileSync(REP, avant);
    const sans = nouveau("t2-sans-sceau");
    relire(sans);
    const s = lancer(CONFRONTER, ["--claude", REP, "--dossier", E, "--etat", join(sans.travail, "trio-etat.json")], { FAUX_JOURNAL: sans.journal });
    ok(s.code === 2 && /aucune empreinte/.test(s.j.message || ""), `état sans sceau : exit ${s.code} ${s.j.message}`);
    const absent = lancer(CONFRONTER, ["--claude", REP, "--dossier", E, "--etat", join(c.travail, "absent.json")]);
    ok(absent.code === 2 && /--etat/.test(absent.j.message || ""), `état absent : exit ${absent.code} ${absent.j.message}`);
  });
}

// ——— T3 (revue 20261217a) — la commande de confrontation se donne complète, pour relire et pour concevoir ———
{
  const jetons = (consigne) => { const i = consigne.indexOf("node "); return [...consigne.slice(i + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2])); };
  check("T3 ROUGE→VERT : relire donne --correspondance (la table du lancement), --md, --details et --sortie sous le dossier de travail ; le seul emplacement qui reste est la réponse de Claude, quand le lancement ne l'a pas reçue", () => {
    const table = join(T, "table-t3.txt"); writeFileSync(table, "alias-opaque.md => doc.md\n");
    const c = nouveau("t3-relire");
    const r = relire(c, ["--correspondance", table]);
    const k = r.j.consigne || "", t = jetons(k), valeur = (o) => t[t.indexOf(o) + 1];
    ok(r.code === 0 && valeur("--correspondance") === table, `--correspondance : ${k}`);
    ok(valeur("--md") === join(c.travail, "arbitrage-tableau.md") && valeur("--details") === join(c.travail, "arbitrage-details.md") && valeur("--sortie") === join(c.travail, "confrontation.json"), `fichiers de sortie : ${k}`);
    ok(t.filter((x) => /^<.*>$/.test(x)).join() === "<reponse-claude.json>", `emplacements restants : ${t.filter((x) => /^<.*>$/.test(x))}`);
    const sans = nouveau("t3-sans-table");
    ok(!/--correspondance|--annexe|--commit|--etat/.test(relire(sans).j.consigne || ""), "sans table, sans annexe et sans réponse, la commande porte des options en trop");
    const rep = join(T, "reponse-t3.json"); writeFileSync(rep, JSON.stringify({ propositions: [] }));
    const scelle = relire(nouveau("t3-scelle"), ["--reponse-claude", rep]);
    ok(!/<|>/.test(scelle.j.consigne.slice(scelle.j.consigne.indexOf("node "))), `la commande d'un lancement scellé garde un emplacement : ${scelle.j.consigne}`);
  });
  check("T3 ROUGE→VERT : concevoir donne la commande --variantes (dossiers de livrables des tiers, --sortie sous le dossier de travail) et elle se joue : A, B, C sans nom de modèle ; sans livrable de tiers, la phrase seule", () => {
    const c = nouveau("t3-concevoir");
    const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
    const k = r.j.consigne || "", t = jetons(k);
    ok(r.code === 0 && k.includes("--variantes") && t[t.indexOf("--codex") + 1] === join(c.travail, "livrables", "codex") && t[t.indexOf("--antigravity") + 1] === join(c.travail, "livrables", "antigravity") && t[t.indexOf("--sortie") + 1] === join(c.travail, "variantes"), `commande : ${k}`);
    ok(t.filter((x) => /^<.*>$/.test(x)).join() === "<dossier-livrables-claude>", `emplacements restants : ${t.filter((x) => /^<.*>$/.test(x))}`);
    const dossierClaude = join(T, "livrables-claude-t3"); mkdirSync(dossierClaude); writeFileSync(join(dossierClaude, "maquette.html"), "<html>variante de Claude</html>");
    const commande = t.map((x) => (/^<.*>$/.test(x) ? dossierClaude : x));
    const j = spawnSync(process.execPath, commande, { encoding: "utf8", env: { ...ENV_BASE, AGENT_TIERS_RENDER_PAGE: join(T, "absent", "render_page.py") }, timeout: 120000 });
    let v = {}; try { v = JSON.parse(j.stdout); } catch { /* jugé */ }
    ok(j.status === 0 && v.verdict === "PASS" && (v.variantes || []).join("") === "ABC" && readdirSync(join(c.travail, "variantes")).sort().join("") === "ABC", `exit ${j.status} ${v.verdict} ${j.stdout.slice(0, 300)} ${j.stderr.slice(-200)}`);
    const sans = nouveau("t3-sans-livrable");
    const s = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", sans.travail], { FAUX_JOURNAL: sans.journal, FAUX_CODEX: "fail", FAUX_ANTIGRAVITY: "fail" });
    ok(!/--variantes/.test(s.j.consigne || "") && /étiquettes A, B, C/.test(s.j.consigne || ""), `sans livrable : ${s.j.consigne}`);
  });
}

// ——— T4 (revue 20261217a) — la sortie standard de trio.mjs ne nomme aucun modèle et ne compte rien par agent ———
{
  const NOM_MODELE = /codex|gemini|antigravity|openai|\bgpt|\bagy\b/i;
  check("T4 ROUGE→VERT : le résumé de chaque agent n'a ni `modele` ni compte d'extraits ; les textes du lanceur (avertissement, message d'un agent absent, fin d'erreur) sortent masqués ; les comptes et le modèle par agent sont dans <travail>/revelation-trio.json, que la sortie nomme", () => {
    const c = nouveau("t4-resume");
    const r = relire(c, [], { FAUX_CODEX: "partiel-avert", FAUX_DISPONIBLES: "codex" });
    const x = r.j.agents.codex, y = r.j.agents.antigravity;
    ok(x && !("modele" in x) && !("controle_extraits" in x), `le résumé garde le modèle ou les comptes : ${JSON.stringify(x)}`);
    ok(x.avertissement === masquerTiers(AVERT_LANCEUR) && /\[masqué\]/.test(x.avertissement) && !NOM_MODELE.test(x.avertissement), `avertissement : ${x.avertissement}`);
    ok(x.motif === MOTIF_LANCEUR && x.alerte_noms === ALERTE_LANCEUR, `motif ou alerte altérés : ${x.motif} / ${x.alerte_noms}`);
    ok(y.verdict === "ABSENT" && /\[masqué\]/.test(y.message) && !NOM_MODELE.test(y.message), `message d'un agent absent : ${y.message}`);
    const f = nouveau("t4-erreur");
    const e = relire(f, [], { FAUX_CODEX: "fail-sans-motif", FAUX_DISPONIBLES: "codex" });
    ok(typeof e.j.agents.codex.erreur_fin === "string" && !NOM_MODELE.test(e.j.agents.codex.erreur_fin) && /\[masqué\]/.test(e.j.agents.codex.erreur_fin), `fin d'erreur : ${e.j.agents.codex.erreur_fin}`);
    // Les chemins (sortie, livrables, dossier_garde) portent le nom d'agent de leur dossier : ils servent à ouvrir, relancer et confronter, et n'attribuent aucun constat.
    const valeurs = Object.entries(x).filter(([k]) => !["sortie", "livrables", "dossier_garde", "copies_non_verifiees"].includes(k)).map(([, v]) => v);
    ok(!NOM_MODELE.test(JSON.stringify(valeurs)) && !NOM_MODELE.test(JSON.stringify(r.j.croisement)), `une valeur du résumé ou du croisement nomme un modèle : ${JSON.stringify(valeurs).match(NOM_MODELE)}`);
    ok(r.j.revelation && r.j.revelation.fichier === join(c.travail, "revelation-trio.json") && existsSync(r.j.revelation.fichier), `révélation : ${JSON.stringify(r.j.revelation)}`);
    const rev = JSON.parse(readFileSync(r.j.revelation.fichier, "utf8"));
    ok(rev.agents.codex.modele === "faux" && rev.agents.codex.controle_extraits.total === 6 && rev.agents.codex.controle_extraits.verifies === 3 && rev.agents.codex.controle_extraits.introuvables === 3 && rev.agents.codex.constats === 2, `comptes de la révélation : ${JSON.stringify(rev.agents.codex)}`);
    ok(!/"(total|verifies|introuvables|non_verifiables)"\s*:/.test(r.brut) && !r.brut.includes('"faux"'), "la sortie standard porte un compte ou le modèle d'un agent");
  });
}

// ——— T16 (lot trio-l2g) — les contrôles avant envoi se jouent une fois pour les 2 agents : un seul « à blanc » du lanceur sur une base jetable, scellée par l'empreinte ———
{
  const aBlancs = (journal) => appels(journal).filter((l) => l.a_blanc);
  const reels = (journal) => appels(journal).filter((l) => l.agent);
  check("T16 ROUGE→VERT : 2 agents prêts, trio.mjs joue UN seul à blanc du lanceur sur une copie jetable de l'entrée (sans .git ni .env), écrit base-scellee.json (empreinte et 2 verdicts du lanceur), le passe aux 2 lanceurs par --base-scellee et retire la copie ; la sortie dit la base scellée, sans nom d'agent", () => {
    const c = nouveau("t16-relire");
    const r = relire(c);
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    const blancs = aBlancs(c.journal), lances = reels(c.journal), f = join(c.travail, "base-scellee.json");
    ok(blancs.length === 1 && lances.length === 2, `à blanc ${blancs.length} (1 attendu), lancements ${lances.length}`);
    ok(blancs[0].contenu_base.join() === lances[0].contenu.join() && !blancs[0].contenu_base.some((x) => /\.git|\.env/.test(x)), `base jetable : ${blancs[0].contenu_base} ; copie d'un agent : ${lances[0].contenu}`);
    ok(!blancs[0].argv.includes("--base-scellee") && !blancs[0].argv.some((x) => x.includes(`${c.travail}${process.platform === "win32" ? "\\" : "/"}codex`)), `l'appel à blanc porte un sceau ou un dossier d'agent : ${blancs[0].argv.join(" ").slice(0, 300)}`);
    const sceau = JSON.parse(readFileSync(f, "utf8"));
    ok(sceau.version === 1 && sceau.empreinte === blancs[0].empreinte_base && sceau.controle_noms.verdict === "PASS" && sceau.controle_secrets.verdict === "PASS" && !Number.isNaN(Date.parse(sceau.scelle_le)), `sceau : ${JSON.stringify(sceau)}`);
    for (const l of lances) ok(l.argv.includes("--base-scellee") && l.argv[l.argv.indexOf("--base-scellee") + 1] === f, `${l.agent} : ${l.argv.join(" ").slice(0, 300)}`);
    ok(!existsSync(join(c.travail, "base-controles")), "la copie jetable de la base n'est pas retirée");
    ok(r.j.base_scellee && r.j.base_scellee.scellee === true && r.j.base_scellee.empreinte === sceau.empreinte && !/codex|gemini|antigravity/i.test(JSON.stringify(r.j.base_scellee)), `sortie : ${JSON.stringify(r.j.base_scellee)}`);
    const h = nouveau("t16-concevoir"), g = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", h.travail], { FAUX_JOURNAL: h.journal });
    const m = nouveau("t16-image"), i = lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--nom", "phare.png", "--travail", m.travail], { FAUX_JOURNAL: m.journal });
    ok(g.code === 0 && i.code === 0 && aBlancs(h.journal).length === 1 && aBlancs(m.journal).length === 1 && reels(h.journal).every((l) => l.argv.includes("--base-scellee")) && reels(m.journal).every((l) => l.argv.includes("--base-scellee")), "concevoir ou image : un seul à blanc, sceau aux 2 lanceurs");
  });
  check("T16 ROUGE→VERT : un seul agent prêt, ou un à blanc refusé par le lanceur (porte des noms, oracle des secrets) : aucun sceau n'est posé, chaque lanceur joue ses contrôles seul et le refus vient de lui ; la relance interne garde le sceau", () => {
    const seul = nouveau("t16-seul");
    const a = relire(seul, [], { FAUX_DISPONIBLES: "codex" });
    ok(a.code === 0 && !aBlancs(seul.journal).length && !existsSync(join(seul.travail, "base-scellee.json")) && !reels(seul.journal)[0].argv.includes("--base-scellee") && !("base_scellee" in a.j), `un seul agent : à blanc ${aBlancs(seul.journal).length}, ${JSON.stringify(a.j.base_scellee)}`);
    const refuse = nouveau("t16-refus");
    const b = relire(refuse, [], { FAUX_A_BLANC: "refus" });
    ok(aBlancs(refuse.journal).length === 1 && !existsSync(join(refuse.travail, "base-scellee.json")) && reels(refuse.journal).length === 2 && reels(refuse.journal).every((l) => !l.argv.includes("--base-scellee")), `à blanc refusé : sceau ou lancements inattendus (${reels(refuse.journal).length} lancements)`);
    ok(b.j.base_scellee && b.j.base_scellee.scellee === false && b.j.base_scellee.verdict === "REFUS" && !("empreinte" in b.j.base_scellee), `sortie : ${JSON.stringify(b.j.base_scellee)}`);
    const relance = nouveau("t16-relance");
    const r = relire(relance, [], { FAUX_CODEX: "vide-puis-pass" });
    const codex = reels(relance.journal).filter((l) => l.agent === "codex");
    ok(r.j.agents.codex.essais === 2 && aBlancs(relance.journal).length === 1 && codex.length === 2 && codex.every((l) => l.argv.includes("--base-scellee")), `relance : essais ${r.j.agents.codex.essais}, à blanc ${aBlancs(relance.journal).length}, sceau passé aux ${codex.filter((l) => l.argv.includes("--base-scellee")).length}/${codex.length} essais`);
  });
}

// ——— R5 (lot trio-l2g) — la commande de clôture de l'arbitrage et l'identifiant de demande, dans un champ à part de la sortie de relire ———
{
  const jetons = (commande) => { const i = commande.indexOf("node "); return [...commande.slice(i + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2])); };
  check("R5 ROUGE→VERT : trio.mjs relire donne `cloture` (champ à part : commande confronter.mjs --clore, arbitrage et confrontation préremplis sous le dossier de travail, identifiant de demande de trio-etat.json) ; la commande de `consigne` n'en porte rien ; concevoir et image n'ont pas ce champ", () => {
    const c = nouveau("r5-relire");
    const r = relire(c);
    const etat = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
    const k = r.j.cloture;
    ok(r.code === 0 && k && typeof k.commande === "string", `pas de champ cloture : ${JSON.stringify(k)} ; clés ${Object.keys(r.j)}`);
    const t = jetons(k.commande), valeur = (o) => t[t.indexOf(o) + 1];
    ok(t[0].endsWith("confronter.mjs") && valeur("--clore") === join(c.travail, "arbitrage.json") && valeur("--confrontation") === join(c.travail, "confrontation.json") && valeur("--demande") === etat.demande,
      `commande de clôture : ${k.commande}`);
    ok(k.arbitrage === join(c.travail, "arbitrage.json") && k.confrontation === join(c.travail, "confrontation.json") && k.demande === etat.demande && /^[0-9a-f]{12}$/.test(k.demande), `champs : ${JSON.stringify(k)}`);
    // La confrontation que la clôture lit est celle que la commande de `consigne` écrit.
    const conf = jetons(r.j.consigne), sortie = conf[conf.indexOf("--sortie") + 1];
    ok(sortie === valeur("--confrontation") && !/--clore|--demande/.test(r.j.consigne), `la commande de consigne : ${r.j.consigne}`);
    const g = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", nouveau("r5-concevoir").travail]);
    const i = lancer(TRIO, ["image", "--entree", E, "--prompt", "un phare", "--nom", "phare.png", "--travail", nouveau("r5-image").travail]);
    ok(g.code === 0 && i.code === 0 && !("cloture" in g.j) && !("cloture" in i.j), "concevoir ou image porte cloture");
    const seul = relire(nouveau("r5-claude-seul"), [], { FAUX_DISPONIBLES: "" });
    ok(seul.j.verdict === "CLAUDE_SEUL" && !("cloture" in seul.j), "sans agent, la sortie porte cloture");
  });
}

// ——— Lot 1 du challenge ISTO (1.20.0) : chaque cas nomme la stratégie de la cascade qu'il sert (references/CASCADE.json) ———
{
  const JOURNAL_ARBITRAGE = join(ENV_BASE.FORGE_UTILISATEUR_DIR, "agents-tiers-arbitrage.jsonl");
  const NOM_DE_MODELE = /codex|gemini|antigravity|openai|\bgpt|\bagy\b/i;
  const lignesArbitrage = () => (existsSync(JOURNAL_ARBITRAGE) ? readFileSync(JOURNAL_ARBITRAGE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const reponse = (nom, texte) => { const f = join(T, nom); writeFileSync(f, texte); return f; };
  const REP_CLAUDE = reponse("reponse-lot1.json", JSON.stringify({ propositions: [{ titre: "Le document ne dit pas son lecteur", gravite: "majeur", fichier: "doc.md", ligne: 1, extrait: "# Document" }] }));
  // TF-3314 (levier L3, C14 et C15) : les cas écrits avant l'arbitre neuf closent par la règle de transition, une preuve sur chaque groupe retenu et la dérogation dite.
  const PREUVE_RETENU = "doc.md:3 relu : la ligne porte bien ce défaut";
  // TF-3451 (STR-4) : depuis la règle du démenti, un groupe écarté porte son motif ; les cas écrits avant reçoivent « dementi » par la même règle de transition.
  const prouve = (a) => ({ ...a, groupes: a.groupes.map((g) => (/^retenu$/i.test(String(g.decision || "")) && g.rejoint === undefined && g.preuve === undefined ? { ...g, preuve: PREUVE_RETENU }
    : /^(écarté|ecarte)$/i.test(String(g.decision || "")) && g.rejoint === undefined && g.motif === undefined ? { ...g, motif: "dementi" } : g)) });
  const SANS_ARBITRE = ["--sans-arbitre", "cas de recette écrit avant l'arbitre neuf : la dérogation de transition"];
  check("STR-3 ROUGE→VERT : relire --reponse-claude enchaîne la confrontation : arbitrer donne tableau, détail, fichier d'arbitrage et commande de clôture, les fichiers existent sous --travail, la sortie ne porte ni constat des tiers ni correspondance", () => {
    const c = nouveau("str3-arbitrer");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const x = r.j.arbitrer || {};
    ok(r.code === 0 && r.j.verdict === "PASS" && x.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${JSON.stringify(x)} ${r.j.message || ""}`);
    ok(x.tableau === join(c.travail, "arbitrage-tableau.md") && x.details === join(c.travail, "arbitrage-details.md") && x.fichier_arbitrage === join(c.travail, "arbitrage.json") && x.confrontation === join(c.travail, "confrontation.json"), JSON.stringify(x));
    ok([x.tableau, x.details, x.confrontation].every((f) => existsSync(f)) && !existsSync(x.fichier_arbitrage) && /Arbitrage à l'aveugle/.test(readFileSync(x.tableau, "utf8")), "fichiers de la confrontation absents, ou arbitrage écrit à la place de Claude");
    ok(x.commande_clore === `node "${TRIO}" clore --travail "${c.travail}"`, `commande de clôture : ${x.commande_clore}`);
    ok(!/Contraste insuffisant|Horodatage absent/.test(r.brut) && !/"revelation"\s*:\s*\{\s*"A"/.test(r.brut), "la sortie porte un constat des tiers ou la correspondance des étiquettes");
    ok(/confrontation à l'aveugle est faite/.test(r.j.consigne || "") && (r.j.consigne || "").includes(`node "${CONFRONTER}"`), `consigne : ${r.j.consigne}`);
    const sans = relire(nouveau("str3-sans-reponse"));
    ok(sans.code === 0 && !("arbitrer" in sans.j) && !existsSync(join(sans.j.travail, "confrontation.json")), "sans --reponse-claude, la confrontation s'est jouée");
  });
  check("STR-3 ROUGE→VERT : une confrontation enchaînée qui n'aboutit pas (réponse de Claude illisible) laisse le verdict des agents, se dit dans arbitrer.motif, et la commande de consigne la rejoue", () => {
    const c = nouveau("str3-echec");
    const r = relire(c, ["--reponse-claude", reponse("reponse-illisible.json", "ceci n'est pas un JSON")]);
    ok(r.code === 0 && r.j.verdict === "PASS" && r.j.agents.codex.verdict === "PASS" && r.j.arbitrer && r.j.arbitrer.verdict === "REFUS" && /JSON illisible/.test(r.j.arbitrer.motif || "") && !r.j.arbitrer.tableau,
      `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.arbitrer)}`);
    ok(/n'a pas abouti/.test(r.j.consigne || "") && (r.j.consigne || "").includes(`node "${CONFRONTER}"`) && (r.j.consigne || "").includes("--sortie"), `consigne : ${r.j.consigne}`);
  });
  // trio25 (C7, TF-3311 du pilot) met à jour ce cas : le champ livraison du fichier d'arbitrage est retiré, la livraison ne se déclare que par trio.mjs livrer. Un fichier ancien
  // qui le porte, même mal formé (verdict BOF, refusé avant trio25), se clôt : la ligne ne le recopie pas et la sortie le signale.
  check("STR-3 et STR-1 ROUGE→VERT, mis à jour par C7 de trio25 : trio.mjs clore --travail clôt sans commande recopiée : la ligne du journal d'arbitrage porte la demande et l'objet de trio-etat.json et les comptes des tiers, jamais le champ livraison d'un fichier d'arbitrage ancien, que la sortie signale ; la sortie rend la correspondance des étiquettes et la révélation ; refus sans travail ou sans confrontation", () => {
    const c = nouveau("str3-clore");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8"));
    // Lot 2a du challenge ISTO (changement 2) : le groupe écarté, le défaut commun que les 2 tiers déclarent grave, porte sa preuve et dit s'il remonte au porteur.
    const arbitrage = (livraison) => ({ groupes: conf.constats.map((g, i) => ({ n: g.n, decision: i === 0 ? "écarté" : "retenu", ...(i === 0 ? { preuve: "doc.md:3 relu : la ligne trois ne porte pas ce défaut", remonte: true } : {}) })), livraison });
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve(arbitrage({ constats_appliques: 2, oracle: "oracle-synthese", verdict: "BOF" }))));
    const avant = lignesArbitrage().length;
    // Fusion trio25 (adaptations 3 et 5) : les lots b et e rendaient ce cas contradictoire. Le lot e attendait encore le refus d'une livraison mal formée (verdict BOF) ;
    // le lot b retire le champ livraison (C7), qui n'est plus jugé. La règle de b est gardée, c'est sa mission ; de e, la clôture garde la dérogation à l'arbitre neuf
    // (--sans-arbitre) et la preuve de chaque groupe retenu (prouve).
    const k = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE]);
    const etat = JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8")), l = k.j.ligne || {};
    ok(k.code === 0 && k.j.verdict === "PASS" && k.j.geste === "clore" && l.demande === etat.demande && l.objet === "recette" && k.j.objet === "recette", `clore : exit ${k.code} ${k.j.message || ""} ${JSON.stringify(l).slice(0, 300)}`);
    ok(!("livraison" in l) && lignesArbitrage().length === avant + 1 && !("livraison" in lignesArbitrage().pop()) && /livraison/.test(k.j.avertissement || "") && /trio\.mjs livrer/.test(k.j.avertissement || ""), `champ livraison : ligne ${JSON.stringify(l.livraison)}, avertissement ${k.j.avertissement}`);
    // 4 groupes : le défaut commun (grave, vu par les 2 tiers, écarté), le constat propre de Claude et celui de chaque tiers (majeurs, retenus).
    ok(conf.constats.length === 4
      && JSON.stringify(l.tiers) === JSON.stringify({ groupes: 3, retenus: 2, ecartes: 1, graves: 1, graves_ecartes: 1 }) && JSON.stringify(l.tiers_seuls) === JSON.stringify({ groupes: 3, retenus: 2 }), `ligne : ${JSON.stringify(l)}`);
    ok(lignesArbitrage().length === avant + 1 && lignesArbitrage().pop().demande === etat.demande, "le journal d'arbitrage n'a pas reçu une ligne de cette demande");
    ok(Object.keys(k.j.correspondance || {}).sort().join("") === "ABC" && Object.values(k.j.correspondance).sort().join() === "antigravity,claude,codex" && k.j.revelation && k.j.revelation.agents.codex.modele === "faux",
      `révélation : ${JSON.stringify([k.j.correspondance, k.j.revelation && k.j.revelation.agents])}`);
    ok(lancer(TRIO, ["clore"]).code === 2 && lancer(TRIO, ["clore", "--travail", c.travail, "--json"]).code === 2, "clore sans --travail, ou avec une option inconnue, accepté");
    const sansConf = relire(nouveau("str3-clore-sans-confrontation"));
    const s = lancer(TRIO, ["clore", "--travail", sansConf.j.travail]);
    ok(s.code === 2 && /confrontation/.test(s.j.message || ""), `sans confrontation : exit ${s.code} ${s.j.message}`);
  });
  // Lot 2a du challenge ISTO (boucles 2 et 3 du 18/12/2026) : chaque cas nomme la stratégie de la cascade qu'il sert.
  check("Changement 3 (STR-3, STR-4) ROUGE→VERT : trio.mjs clore ne révèle qu'après la ligne écrite et la clôture gardée : journal inaccessible, FAIL (code 1) sans correspondance, sans révélation ni clôture dans l'état ; rejouée, PASS, l'état garde les groupes retenus avec leurs sources ; rejouée encore, la ligne n'est pas doublée", () => {
    const c = nouveau("clore-persistee");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8"));
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu" })) })));
    const fichier = join(T, "pas-un-dossier-clore"); writeFileSync(fichier, "x");
    const ko = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE], { FORGE_UTILISATEUR_DIR: fichier });
    ok(ko.code === 1 && ko.j.verdict === "FAIL" && !("correspondance" in ko.j) && !("revelation" in ko.j) && /rien n'est révélé/.test(ko.j.message || "") && !etatTrio(c).cloture, `journal inaccessible : exit ${ko.code} ${ko.brut.slice(0, 300)}`);
    const avant = lignesArbitrage().length;
    const k = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE]);
    const e = etatTrio(c), cl = e.cloture || {};
    ok(k.code === 0 && k.j.verdict === "PASS" && k.j.correspondance && k.j.revelation && lignesArbitrage().length === avant + 1, `rejouée : exit ${k.code} ${k.brut.slice(0, 300)}`);
    ok(cl.empreinte_confrontation === k.j.ligne.empreinte_confrontation && Array.isArray(cl.groupes_retenus) && cl.groupes_retenus.length === conf.constats.length
      && cl.groupes_retenus.every((g) => Array.isArray(g.sources) && g.sources.length && g.sources.every((x) => ["claude", "codex", "antigravity"].includes(x))), `clôture gardée : ${JSON.stringify(e.cloture)}`);
    ok(JSON.stringify(k.j.groupes_retenus) === JSON.stringify(cl.groupes_retenus), `groupes rendus : ${JSON.stringify(k.j.groupes_retenus)}`);
    const k2 = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE]);
    ok(k2.code === 0 && k2.j.deja_close === true && k2.j.correspondance && lignesArbitrage().length === avant + 1, `rejouée encore : exit ${k2.code}, ${lignesArbitrage().length - avant} ligne(s) ${k2.brut.slice(0, 200)}`);
  });
  check("Changement 4 (STR-1) ROUGE→VERT : trio.mjs livrer, après clore, écrit une ligne type livraison (objet, oracle, verdict, groupes appliqués, vus par un tiers, absents de la réponse de Claude) ; refusé avant clore, sur un groupe écarté ou fondu, un groupe répété, une variante en relecture, un oracle en chemin ou un verdict inconnu, sans rien écrire", () => {
    const c = nouveau("livrer-relire");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const avant = lignesArbitrage().length;
    const livrer = (plus) => lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "oracle-synthese", "--verdict", "PASS", ...plus]);
    const tot = livrer(["--appliques", "1"]);
    ok(tot.code === 2 && /clore/.test(tot.j.message || "") && lignesArbitrage().length === avant, `avant clore : exit ${tot.code} ${tot.brut.slice(0, 200)}`);
    // 4 groupes : le n° 1, défaut commun aux 2 tiers (grave) ; puis le constat de Claude seul et celui de chaque tiers (majeurs). Celui de Claude rejoint celui du 1er tiers.
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8")), rev = conf.revelation;
    const seul = (pred) => conf.constats.filter((g) => g.sources.length === 1 && pred(rev[g.sources[0]])).map((g) => g.n);
    const [nClaude] = seul((s) => s === "claude"), [nTiers1, nTiers2] = seul((s) => s !== "claude");
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: [{ n: 1, decision: "retenu" }, { n: nClaude, rejoint: nTiers1 }, { n: nTiers1, decision: "retenu" },
      { n: nTiers2, decision: "écarté", preuve: "doc.md:90 relu : le journal porte l'horodatage" }] })));
    const k = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE]);
    ok(k.code === 0 && /livrer/.test((k.j.livraison || {}).commande || ""), `clore : exit ${k.code} ${k.brut.slice(0, 300)}`);
    const apresClore = lignesArbitrage().length;
    const refus = { "groupe écarté": [["--appliques", String(nTiers2)], /n'est pas un groupe retenu/], "groupe fondu": [["--appliques", String(nClaude)], new RegExp(`rejoint le groupe n° ${nTiers1}`)],
      "groupe répété": [["--appliques", "1,1"], /deux fois/], "numéro illisible": [["--appliques", "1,x"], /numéros/], "variante en relecture": [["--variante", "A"], /--variante va avec concevoir/] };
    for (const [nom, [plus, cause]] of Object.entries(refus)) { const x = livrer(plus); ok(x.code === 2 && cause.test(x.j.message || ""), `${nom} : exit ${x.code} ${x.brut.slice(0, 200)}`); }
    const oracle = lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "C:\\oracles\\x.mjs", "--verdict", "PASS"]), verdict = lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "oracle-synthese", "--verdict", "VERT"]);
    ok(oracle.code === 2 && /--oracle/.test(oracle.j.message || "") && verdict.code === 2 && /--verdict/.test(verdict.j.message || "") && lignesArbitrage().length === apresClore, `oracle ${oracle.code}, verdict ${verdict.code}, journal ${lignesArbitrage().length - apresClore}`);
    const bon = livrer(["--appliques", `1,${nTiers1}`]);
    const l = bon.j.ligne || {}, etat = etatTrio(c);
    ok(bon.code === 0 && bon.j.verdict === "PASS" && bon.j.geste === "livrer" && lignesArbitrage().length === apresClore + 1 && JSON.stringify(lignesArbitrage().pop()) === JSON.stringify(l), `livrer : exit ${bon.code} ${bon.brut.slice(0, 300)}`);
    // Le n° 1 vient des seuls tiers ; le groupe fondu porte Claude et le 1er tiers.
    ok(l.type === "livraison" && l.geste === "relire" && l.demande === etat.demande && l.objet === "recette" && l.oracle === "oracle-synthese" && l.verdict === "PASS"
      && l.appliques === 2 && l.appliques_tiers === 2 && l.appliques_seuls_tiers === 1 && !("variante_retenue" in l), `ligne : ${JSON.stringify(l)}`);
    const aucun = livrer([]);
    ok(aucun.code === 0 && aucun.j.ligne.appliques === 0 && aucun.j.ligne.appliques_seuls_tiers === 0, `sans --appliques : exit ${aucun.code} ${aucun.brut.slice(0, 200)}`);
  });
  check("Changement 4 (STR-2) ROUGE→VERT : en conception, livrer --variante lit la révélation de la présentation A, B, C et écrit variante_retenue ; refusé avant la présentation, avec --appliques ou une lettre absente", () => {
    const c = nouveau("livrer-concevoir");
    const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
    ok(r.code === 0 && /livrer/.test((r.j.livraison || {}).commande || "") && /--variante/.test(r.j.livraison.commande), `concevoir : exit ${r.code} ${JSON.stringify(r.j.livraison)}`);
    const livrer = (plus) => lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "run-oracles-design", "--verdict", "PASS", ...plus]);
    const avant = lignesArbitrage().length;
    const tot = livrer(["--variante", "A"]);
    ok(tot.code === 2 && /variantes/.test(tot.j.message || "") && lignesArbitrage().length === avant, `avant la présentation : exit ${tot.code} ${tot.brut.slice(0, 200)}`);
    const dossierClaude = join(T, "livrables-claude-livrer"); mkdirSync(dossierClaude, { recursive: true }); writeFileSync(join(dossierClaude, "maquette.html"), "<html>variante de Claude</html>");
    const p = spawnSync(process.execPath, [CONFRONTER, "--variantes", "--claude", dossierClaude, "--codex", join(c.travail, "livrables", "codex"), "--antigravity", join(c.travail, "livrables", "antigravity"), "--sortie", join(c.travail, "variantes"), "--etat", join(c.travail, "trio-etat.json")],
      { encoding: "utf8", env: { ...ENV_BASE, AGENT_TIERS_RENDER_PAGE: join(T, "absent", "render_page.py") }, timeout: 120000 });
    ok(p.status === 0, `présentation : exit ${p.status} ${String(p.stdout).slice(0, 200)}`);
    const rev = JSON.parse(readFileSync(join(c.travail, "variantes.revelation.json"), "utf8")).revelation, lettre = Object.keys(rev).find((x) => rev[x] === "codex");
    // Trio25 (C17) : les notes de la rubrique scellée, que livrer exige en conception : toutes les variantes à 3 sur chaque critère de la rubrique de recette.
    const notes = join(T, "notes-livrer-concevoir.json"); writeFileSync(notes, JSON.stringify(Object.fromEntries(Object.keys(rev).map((x) => [x, { intention: 3, hierarchie: 3, lisibilite: 3, completude: 3 }]))));
    ok(livrer(["--variante", lettre, "--appliques", "1", "--notes", notes]).code === 2 && livrer(["--variante", "D", "--notes", notes]).code === 2 && lignesArbitrage().length === avant, "--appliques en conception, ou une lettre hors de A, B, C, acceptés");
    const bon = livrer(["--variante", lettre, "--notes", notes]), l = bon.j.ligne || {};
    ok(bon.code === 0 && l.type === "livraison" && l.geste === "concevoir" && l.variante_retenue === "codex" && l.objet === "recette" && l.verdict === "PASS" && !("appliques" in l) && lignesArbitrage().length === avant + 1, `livrer : exit ${bon.code} ${bon.brut.slice(0, 300)}`);
  });
  // Trio25 (STR-2, TF-3315, C17) : la rubrique de notation, scellée avant le premier agent, exigée à la conception et à la livraison.
  check("C17 ROUGE→VERT : concevoir sans --rubrique est refusé (code 2) avec ce qu'il faut fournir, avant tout agent ; une rubrique invalide ou absente aussi ; --rubrique n'est admise qu'avec concevoir", () => {
    const c = nouveau("c17-sans");
    const direct = (plus) => { const r = spawnSync(process.execPath, [TRIO, "concevoir", "--entree", E, "--consigne", C, "--objet", "recette", "--travail", c.travail, ...plus], { encoding: "utf8", env: { ...ENV_BASE, TRIO_LANCEUR_JS: FAUX, FAUX_JOURNAL: c.journal }, timeout: 120000 }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé */ } return { code: r.status, j }; };
    const sans = direct([]);
    ok(sans.code === 2 && /--rubrique/.test(sans.j.message || "") && /rubrique-conception\.json/.test(sans.j.message || "") && /AVANT/.test(sans.j.message || ""), `sans --rubrique : exit ${sans.code} ${sans.j.message}`);
    ok(appels(c.journal).length === 0 && !existsSync(join(c.travail, "trio-etat.json")), "un agent a été lancé, ou un état écrit, malgré le refus");
    const mauvaise = join(T, "rubrique-c17-mauvaise.json"); writeFileSync(mauvaise, "pas du json");
    ok(direct(["--rubrique", mauvaise]).code === 2 && direct(["--rubrique", join(T, "rubrique-c17-absente.json")]).code === 2, "une rubrique illisible ou absente acceptée");
    const horsGeste = lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--json", "--rubrique", RUBRIQUE, "--travail", nouveau("c17-relire").travail]);
    ok(horsGeste.code === 2 && /option refusée pour le geste relire/.test(horsGeste.j.message || ""), `relire --rubrique : exit ${horsGeste.code} ${horsGeste.j.message}`);
  });
  check("C17 ROUGE→VERT : le sceau de la rubrique (chemin, empreinte, date) est écrit dans trio-etat.json AVANT le lancement du premier agent ; la reprise refuse une rubrique modifiée", () => {
    const c = nouveau("c17-sceau"), rub = join(T, "rubrique-c17-sceau.json"); writeFileSync(rub, readFileSync(RUBRIQUE));
    const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--rubrique", rub, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
    const e = etatTrio(c);
    ok(r.code === 0 && e.rubrique && e.rubrique.chemin === rub && /^[0-9a-f]{64}$/.test(e.rubrique.empreinte) && e.signature.rubrique === rub && r.j.rubrique && r.j.rubrique.empreinte === e.rubrique.empreinte, `état : exit ${r.code} ${JSON.stringify(e.rubrique)}`);
    const premier = appelsDe(c, "codex")[0];
    ok(premier && premier.rubrique_vue && premier.rubrique_vue.empreinte === e.rubrique.empreinte && Date.parse(premier.rubrique_vue.scelle_le) <= premier.debut, `le premier agent a été lancé sans le sceau : ${JSON.stringify(premier && premier.rubrique_vue)}`);
    writeFileSync(rub, readFileSync(RUBRIQUE, "utf8").replace('"poids": 3', '"poids": 9'));
    const reprise = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--rubrique", rub, "--travail", c.travail, "--reprendre"], { FAUX_JOURNAL: c.journal });
    ok(reprise.code === 2 && /rubrique a été modifiée/.test(reprise.j.message || ""), `reprise sur rubrique modifiée : exit ${reprise.code} ${reprise.j.message}`);
  });
  check("C17 ROUGE→VERT : en conception, livrer exige les notes sur les critères de la rubrique scellée (critère hors rubrique, manquant, hors échelle refusés), refuse une rubrique absente, modifiée ou jamais scellée, et écrit le classement pondéré et le rang de la variante retenue", () => {
    const c = nouveau("c17-livrer"), rub = join(T, "rubrique-c17-livrer.json"); writeFileSync(rub, readFileSync(RUBRIQUE));
    const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--rubrique", rub, "--travail", c.travail], { FAUX_JOURNAL: c.journal });
    ok(r.code === 0 && /--notes/.test((r.j.livraison || {}).commande || ""), `concevoir : exit ${r.code} ${JSON.stringify(r.j.livraison)}`);
    const dossierClaude = join(T, "livrables-claude-c17"); mkdirSync(dossierClaude, { recursive: true }); writeFileSync(join(dossierClaude, "maquette.html"), "<html>variante de Claude</html>");
    const consigne = r.j.consigne || "", jetonsC = [...consigne.slice(consigne.indexOf("node ") + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2]));
    const k = jetonsC.map((x) => (/^<.*>$/.test(x) ? dossierClaude : x));
    const p = spawnSync(process.execPath, k, { encoding: "utf8", env: { ...ENV_BASE, AGENT_TIERS_RENDER_PAGE: join(T, "absent", "render_page.py") }, timeout: 120000 });
    ok(p.status === 0 && JSON.parse(p.stdout).rubrique.verifiee === true, `présentation : exit ${p.status} ${String(p.stdout).slice(0, 300)}`);
    const rev = JSON.parse(readFileSync(join(c.travail, "variantes.revelation.json"), "utf8")).revelation, lettreDe = (s) => Object.keys(rev).find((x) => rev[x] === s);
    let avant = lignesArbitrage().length;
    const livrer = (plus) => lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "run-oracles-design", "--verdict", "PASS", ...plus]);
    const note = (i, h, l, x) => ({ intention: i, hierarchie: h, lisibilite: l, completude: x });
    const ecrireNotes = (nom, o) => { const f = join(T, `notes-c17-${nom}.json`); writeFileSync(f, JSON.stringify(o)); return f; };
    const parSource = (par) => Object.fromEntries(Object.entries(par).map(([s, v]) => [lettreDe(s), v]));
    // Poids 3, 3, 2, 2 : claude (5,1,1,1) = 2,2 ; codex (2,2,2,2) = 2 ; antigravity (1,3,3,3) = 2,4 : classement antigravity, claude, codex ; la moyenne simple mettrait claude et codex à égalité.
    const bonnes = parSource({ claude: note(5, 1, 1, 1), codex: note(2, 2, 2, 2), antigravity: note(1, 3, 3, 3) });
    const refuse = (nom, plus, motif) => { const x = livrer(plus); ok(x.code === 2 && motif.test(x.j.message || "") && lignesArbitrage().length === avant, `${nom} : exit ${x.code} ${x.brut.slice(0, 260)}`); };
    refuse("sans --notes", ["--variante", lettreDe("claude")], /--notes/);
    refuse("critère hors rubrique", ["--variante", lettreDe("claude"), "--notes", ecrireNotes("hors", { ...bonnes, [lettreDe("claude")]: { ...bonnes[lettreDe("claude")], esthetique: 4 } })], /hors de la rubrique scellée/);
    const sansCritere = { ...bonnes[lettreDe("codex")] }; delete sansCritere.completude;
    refuse("critère manquant", ["--variante", lettreDe("claude"), "--notes", ecrireNotes("manque", { ...bonnes, [lettreDe("codex")]: sansCritere })], /n'est pas notée sur « completude »/);
    refuse("note hors échelle", ["--variante", lettreDe("claude"), "--notes", ecrireNotes("echelle", { ...bonnes, [lettreDe("codex")]: note(2, 2, 2, 7) })], /hors de l'échelle/);
    refuse("variante sans note", ["--variante", lettreDe("claude"), "--notes", ecrireNotes("sans", Object.fromEntries(Object.entries(bonnes).slice(0, 2)))], /n'a pas de note/);
    const bonnesNotes = ecrireNotes("bonnes", bonnes);
    writeFileSync(rub, readFileSync(RUBRIQUE, "utf8").replace('"poids": 3', '"poids": 1'));
    refuse("rubrique modifiée", ["--variante", lettreDe("claude"), "--notes", bonnesNotes], /a changé depuis son scellement/);
    rmSync(rub);
    refuse("rubrique absente", ["--variante", lettreDe("claude"), "--notes", bonnesNotes], /rubrique scellée est absente/);
    writeFileSync(rub, readFileSync(RUBRIQUE));
    const bon = livrer(["--variante", lettreDe("claude"), "--notes", bonnesNotes]), l = bon.j.ligne || {};
    ok(bon.code === 0 && l.type === "livraison" && l.variante_retenue === "claude" && l.rang_variante_retenue === 2 && l.note_variante_retenue === 2.2 && l.variantes_notees === 3 && /^[0-9a-f]{12}$/.test(l.rubrique_empreinte) && lignesArbitrage().length === avant + 1, `livrer : exit ${bon.code} ${bon.brut.slice(0, 400)}`);
    ok(bon.j.classement.classement.map((x) => rev[x]).join() === "antigravity,claude,codex" && bon.j.classement.scores[lettreDe("antigravity")] === 2.4 && bon.j.classement.scores[lettreDe("codex")] === 2, `classement : ${JSON.stringify(bon.j.classement)}`);
    avant = lignesArbitrage().length;
    const e = etatTrio(c); delete e.rubrique; writeFileSync(join(c.travail, "trio-etat.json"), JSON.stringify(e));
    refuse("conception jamais scellée", ["--variante", lettreDe("claude"), "--notes", bonnesNotes], /sans --rubrique/);
  });
  // Lot 2a du challenge ISTO (changement 6) met à jour ce cas : sans --objet, l'objet n'est plus présumé porteur, il vaut non_dit (dans la signature, comme tout objet autre que porteur).
  check("Trio-25 C1 ROUGE→VERT : sans --objet, relire, concevoir et image sont refusés (code 2) avec les 4 valeurs, avant tout travail (ni dossier de travail ni appel du lanceur) ; un objet inconnu ou non_dit aussi ; --objet recette se garde dans trio-etat.json et passe au lanceur par --objet, jamais par AGENT_TIERS_OBJET ; l'objet n'est plus par défaut", () => {
    for (const [geste, plus] of [["relire", ["--consigne", C, "--json"]], ["concevoir", ["--consigne", C]], ["image", ["--prompt", "un phare", "--nom", "phare.png"]]]) {
      for (const objet of [null, "autre", "non_dit"]) {
        const d = nouveau(`objet-refus-${geste}-${objet}`);
        const r = spawnSync(process.execPath, [TRIO, geste, "--entree", E, ...plus, "--travail", d.travail, ...(objet ? ["--objet", objet] : [])], { encoding: "utf8", env: { ...ENV_BASE, TRIO_LANCEUR_JS: FAUX, FAUX_JOURNAL: d.journal }, timeout: 120000 });
        let j = {}; try { j = JSON.parse(r.stdout); } catch { /* jugé */ }
        ok(r.status === 2 && j.verdict === "REFUS" && /porteur, challenge, banc, recette/.test(j.message || "") && /--objet/.test(j.message || ""), `${geste} ${objet} : exit ${r.status} ${j.message}`);
        ok(!existsSync(d.travail) && !appels(d.journal).length, `${geste} ${objet} : un travail ou un appel du lanceur malgré le refus`);
      }
    }
    const c = nouveau("objet-recette");
    const r = relire(c);
    const e = etatTrio(c);
    ok(r.j.objet === "recette" && !("objet_par_defaut" in r.j) && e.objet === "recette" && e.signature.objet === "recette", `recette : ${r.j.objet} ; état ${JSON.stringify([e.objet, e.signature.objet])}`);
    const gestes = appels(c.journal).filter((l) => l.agent);
    ok(gestes.length === 2 && gestes.every((l) => l.objet === "recette" && l.objet_env === null), `--objet reçu par le lanceur : ${JSON.stringify(gestes.map((l) => [l.objet, l.objet_env]))}`);
    const seul = relire(nouveau("objet-claude-seul"), [], { FAUX_DISPONIBLES: "" });
    ok(seul.j.verdict === "CLAUDE_SEUL" && seul.j.objet === "recette", `CLAUDE_SEUL : ${seul.j.objet}`);
  });
  check("Trio-25 C3 ROUGE→VERT : trio.mjs pose le parcours « trio.mjs <demande> » à chaque lancement du lanceur, relances et reprises comprises ; la demande est celle de trio-etat.json", () => {
    const c = nouveau("parcours");
    const r = relire(c, [], { FAUX_CODEX: "vide-puis-pass" });
    const e = etatTrio(c);
    const gestes = appels(c.journal).filter((l) => l.agent);
    ok(r.code === 0 && gestes.length === 3 && gestes.every((l) => l.parcours === `trio.mjs ${e.demande}`), `parcours reçus : ${JSON.stringify(gestes.map((l) => l.parcours))} ; demande ${e.demande}`);
    const re = relire(c, ["--relancer", "codex"]);
    const apres = appels(c.journal).filter((l) => l.agent);
    ok(re.code === 0 && apres.length === 4 && apres.every((l) => l.parcours === `trio.mjs ${e.demande}`), `après --relancer : ${JSON.stringify(apres.map((l) => l.parcours))}`);
  });
  check("Changement 6 (STR-1, STR-3) ROUGE→VERT, mis à jour par Trio-25 C1 : une reprise avec un autre objet, ou sans --objet, est refusée (code 2) sans rien relancer ; la commande de secours de cloture porte --objet ; l'état d'une demande d'avant, d'objet non dit, se clôt encore sous non_dit mais ne se reprend plus", () => {
    const c = nouveau("objet-reprise");
    ok(relire(c).code === 0, "premier lancement en échec");
    const n0 = appels(c.journal).filter((l) => l.agent).length;
    const autre = relire(c, ["--reprendre", "--objet", "challenge"]);
    const sans = spawnSync(process.execPath, [TRIO, "relire", "--entree", E, "--consigne", C, "--json", "--travail", c.travail, "--reprendre"], { encoding: "utf8", env: { ...ENV_BASE, TRIO_LANCEUR_JS: FAUX, FAUX_JOURNAL: c.journal }, timeout: 120000 });
    let js = {}; try { js = JSON.parse(sans.stdout); } catch { /* jugé */ }
    ok(autre.code === 2 && /objet challenge/.test(autre.j.message || "") && /--objet recette/.test(autre.j.message || ""), `autre objet : exit ${autre.code} ${autre.j.message}`);
    ok(sans.status === 2 && /--objet est obligatoire/.test(js.message || "") && /porteur, challenge, banc, recette/.test(js.message || "") && appels(c.journal).filter((l) => l.agent).length === n0, `sans --objet : exit ${sans.status} ${js.message}`);
    const jetonsDe = (commande) => { const i = commande.indexOf("node "); return [...commande.slice(i + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2])); };
    const t = jetonsDe((relire(nouveau("objet-cloture")).j.cloture || {}).commande || "");
    ok(t[t.indexOf("--objet") + 1] === "recette", `commande de secours : ${t.join(" ")}`);
    // Une demande d'avant Trio-25, d'objet non dit, se clôt par trio.mjs clore, qui passe --objet non_dit à confronter.mjs --clore : l'état d'avant se fabrique en réécrivant l'objet de l'état.
    const d = nouveau("objet-non-dit-clore");
    const r = relire(d, ["--reponse-claude", REP_CLAUDE]);
    let jr = r.j;
    const etatAvant = etatTrio(d); etatAvant.objet = "non_dit"; delete etatAvant.signature.objet;
    writeFileSync(join(d.travail, "trio-etat.json"), JSON.stringify(etatAvant, null, 1) + "\n");
    const repriseAvant = relire(d, ["--reponse-claude", REP_CLAUDE, "--reprendre"]);
    ok(repriseAvant.code === 2 && /pas d'objet dit/.test(repriseAvant.j.message || "") && /--travail neuf/.test(repriseAvant.j.message || ""), `reprise d'une demande d'avant : exit ${repriseAvant.code} ${repriseAvant.j.message}`);
    const conf = JSON.parse(readFileSync(jr.arbitrer.confrontation, "utf8"));
    writeFileSync(jr.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu" })) })));
    const k = lancer(TRIO, ["clore", "--travail", d.travail, ...SANS_ARBITRE]);
    ok(k.code === 0 && k.j.ligne.objet === "non_dit" && k.j.objet === "non_dit", `clore non dit : exit ${k.code} ${k.brut.slice(0, 200)}`);
  });
  check("Changement 6 (STR-1, STR-3) ROUGE→VERT : bilan compte les lignes de la période sans objet dit (non_dit, null ou absent), quel que soit --objet, et avertit dès qu'il y en a ; --objet non_dit les retient ; sans elles, aucun avertissement", () => {
    const dir = join(T, "bilan-non-dit"); mkdirSync(dir, { recursive: true });
    const ts = "2026-12-18T10:00:00.000Z";
    const g = (demande, objet) => ({ ts, geste: "relire", agent: "codex", modele: "faux", effort: null, duree_s: 60, verdict: "PASS", statut: "ok", extraits: null, fichiers_ecrits: 0, version_skill: "1.20.0", delai_s: 400, taille_entree_ko: 1, nb_fichiers: 1, essai: 1, demande, ...(objet === undefined ? {} : { objet }) });
    writeFileSync(join(dir, "agents-tiers-journal.jsonl"), [g("n1", "porteur"), g("n2", "non_dit"), g("n3", null), g("n4")].map((l) => JSON.stringify(l)).join("\n") + "\n");
    writeFileSync(join(dir, "agents-tiers-arbitrage.jsonl"), JSON.stringify({ ts, geste: "relire", version_skill: "1.20.0", demande: "n2", objet: "non_dit", groupes: 1, retenus: 1, ecartes: 0, graves_ecartes: 0, par_membre: { claude: {} } }) + "\n");
    const b = lancer(TRIO, ["bilan", "--objet", "porteur"], { FORGE_UTILISATEUR_DIR: dir });
    ok(b.code === 0 && b.j.journaux.gestes === 1 && JSON.stringify(b.j.journaux.lignes_non_dit) === JSON.stringify({ gestes: 3, arbitrage: 1 }) && (b.j.avertissements || []).some((x) => /non_dit/.test(x) && /4 ligne/.test(x)), `bilan porteur : ${JSON.stringify([b.j.journaux, b.j.avertissements])}`);
    const nd = lancer(TRIO, ["bilan", "--objet", "non_dit"], { FORGE_UTILISATEUR_DIR: dir });
    ok(nd.code === 0 && nd.j.journaux.gestes === 3 && nd.j.journaux.arbitrage === 1, `bilan non_dit : ${JSON.stringify(nd.j.journaux || nd.j.message)}`);
    const propre = join(T, "bilan-dit"); mkdirSync(propre, { recursive: true });
    writeFileSync(join(propre, "agents-tiers-journal.jsonl"), JSON.stringify(g("n1", "porteur")) + "\n");
    const p = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: propre });
    ok(p.code === 0 && !("avertissements" in p.j) && p.j.journaux.lignes_non_dit.gestes === 0, `sans ligne non dite : ${JSON.stringify([p.j.journaux, p.j.avertissements])}`);
  });
  check("Trio-25 C3 ROUGE→VERT : bilan compte les gestes de la période dont la ligne dit « hors parcours », quel que soit --objet, et avertit ; une ligne d'un parcours trio.mjs ou de transcrire-reunion.mjs, ou d'avant (sans parcours), ne compte pas ; sans geste hors parcours, ni compte ni avertissement", () => {
    const dir = join(T, "bilan-hors-parcours"); mkdirSync(dir, { recursive: true });
    const ts = "2026-12-23T10:00:00.000Z";
    const g = (demande, objet, parcours) => ({ ts, geste: "relire", agent: "codex", modele: "faux", effort: null, duree_s: 60, verdict: "PASS", statut: "ok", extraits: null, fichiers_ecrits: 0, version_skill: "1.25.0", delai_s: 400, taille_entree_ko: 1, nb_fichiers: 1, essai: 1, demande, objet, ...(parcours === undefined ? {} : { parcours, session: null }) });
    writeFileSync(join(dir, "agents-tiers-journal.jsonl"), [g("h1", "porteur", "hors parcours"), g(null, "challenge", "hors parcours"), g("h3", "porteur", "trio.mjs h3"), g("h4", "porteur", "transcrire-reunion.mjs"), g("h5", "porteur")].map((l) => JSON.stringify(l)).join("\n") + "\n");
    const tous = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: dir });
    ok(tous.code === 0 && tous.j.journaux.gestes_hors_parcours === 2 && (tous.j.avertissements || []).some((x) => /2 geste\(s\)/.test(x) && /hors parcours/.test(x) && /--agent/.test(x)), `bilan : ${JSON.stringify([tous.j.journaux, tous.j.avertissements])}`);
    const porteur = lancer(TRIO, ["bilan", "--objet", "porteur"], { FORGE_UTILISATEUR_DIR: dir });
    ok(porteur.code === 0 && porteur.j.journaux.gestes === 4 && porteur.j.journaux.gestes_hors_parcours === 2, `bilan porteur : ${JSON.stringify(porteur.j.journaux)}`);
    const vide = lancer(TRIO, ["bilan", "--version", "1.20.0"], { FORGE_UTILISATEUR_DIR: dir });
    ok(vide.code === 0 && !("avertissements" in vide.j) && vide.j.journaux.gestes_hors_parcours === 0, `une période sans geste hors parcours ne compte ni n'avertit : ${JSON.stringify([vide.j.journaux, vide.j.avertissements])}`);
  });
  check("Trio-25 C2 ROUGE→VERT : relire --agent codex fait passer un seul tiers par le parcours complet : seul Codex est sondé et lancé, l'autre est dit NON_DEMANDE, la confrontation enchaînée et trio.mjs clore aboutissent avec ce seul tiers, la demande est celle d'un tiers (agent_demande) ; --agent inconnu refusé ; la reprise redit le même --agent ; concevoir et image acceptent --agent", () => {
    const c = nouveau("agent-seul");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE, "--agent", "codex"], { FAUX_SUCCES_CODEX: "vieux" });
    ok(r.code === 0 && r.j.agent_demande === "codex" && r.j.agents.antigravity.verdict === "NON_DEMANDE" && r.j.agents.codex.verdict === "PASS", `relire --agent : exit ${r.code} ${r.brut.slice(0, 400)}`);
    const appelsC = appels(c.journal);
    ok(appelsC.filter((l) => l.agent === "codex" && !l.a_blanc).length === 1 && !appelsC.some((l) => l.agent === "antigravity") && !appelsC.some((l) => l.a_blanc), `un seul tiers lancé, sans à blanc : ${JSON.stringify(appelsC.map((l) => [l.agent, l.geste, l.verifier, l.a_blanc]))}`);
    const sonde = appelsC.find((l) => l.verifier);
    ok(sonde && sonde.agent_sonde === "codex", `la sonde vise Codex seul : ${JSON.stringify(sonde)}`);
    ok(r.j.arbitrer && r.j.arbitrer.verdict && existsSync(r.j.arbitrer.tableau) && existsSync(join(c.travail, "confrontation.json")), `confrontation enchaînée : ${JSON.stringify(r.j.arbitrer)}`);
    ok(r.j.croisement && r.j.croisement.sources === 1, `croisement d'un seul tiers : ${JSON.stringify(r.j.croisement)}`);
    const e = etatTrio(c);
    ok(e.signature.agent === "codex" && Object.keys(e.taches).join() === "codex", `état : ${JSON.stringify([e.signature.agent, Object.keys(e.taches)])}`);
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8"));
    // Fusion trio25 (adaptation 3) : la clôture d'un tiers seul suit la règle de l'arbitre neuf (lot e) : preuve de chaque groupe retenu, dérogation de transition dite.
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((gr) => ({ n: gr.n, decision: "retenu" })) })));
    const k = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE]);
    ok(k.code === 0 && k.j.ligne.objet === "recette" && k.j.ligne.demande === e.demande, `clore : exit ${k.code} ${k.brut.slice(0, 300)}`);
    // la reprise redit le même tiers seul ; un autre --agent, ou aucun, est une autre demande
    ok(relire(c, ["--reponse-claude", REP_CLAUDE, "--agent", "codex", "--reprendre"]).code === 0, "la reprise du même tiers seul est refusée");
    const autre = relire(c, ["--reponse-claude", REP_CLAUDE, "--agent", "antigravity", "--reprendre"]), sans = relire(c, ["--reponse-claude", REP_CLAUDE, "--reprendre"]);
    ok(autre.code === 2 && sans.code === 2 && /autre demande/.test(autre.j.message || "") && /autre demande/.test(sans.j.message || ""), `autre --agent : ${autre.code} ${autre.j.message} ; sans : ${sans.code} ${sans.j.message}`);
    const inconnu = relire(nouveau("agent-inconnu"), ["--agent", "gpt"]);
    ok(inconnu.code === 2 && /--agent/.test(inconnu.j.message || "") && /codex/.test(inconnu.j.message || ""), `--agent inconnu : exit ${inconnu.code} ${inconnu.j.message}`);
    const relance = relire(nouveau("agent-relancer-autre"), ["--agent", "codex", "--relancer", "antigravity", "--reprendre"]);
    ok(relance.code === 2 && /--relancer antigravity/.test(relance.j.message || ""), `--relancer hors cible : exit ${relance.code} ${relance.j.message}`);
    const g = nouveau("agent-antigravity");
    const conc = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--travail", g.travail, "--agent", "antigravity"], { FAUX_JOURNAL: g.journal });
    ok(conc.code === 0 && conc.j.agents.codex.verdict === "NON_DEMANDE" && conc.j.agents.antigravity.verdict === "PASS" && !appels(g.journal).some((l) => l.agent === "codex"), `concevoir --agent antigravity : exit ${conc.code} ${conc.brut.slice(0, 300)}`);
    const i = nouveau("agent-image");
    const im = lancer(TRIO, ["image", "--prompt", "un phare", "--nom", "phare.png", "--travail", i.travail, "--agent", "codex"], { FAUX_JOURNAL: i.journal });
    ok(im.code === 0 && im.j.agents.antigravity.verdict === "NON_DEMANDE" && im.j.croisement.livrables.codex.length === 1, `image --agent codex : exit ${im.code} ${im.brut.slice(0, 300)}`);
  });
  check("Trio-25 C2 ROUGE→VERT : --agent d'un tiers absent ou non vérifié rend CLAUDE_SEUL sans erreur, sans lancer l'autre", () => {
    const a = nouveau("agent-absent");
    const r = relire(a, ["--agent", "antigravity"], { FAUX_DISPONIBLES: "codex" });
    ok(r.code === 0 && r.j.verdict === "CLAUDE_SEUL" && r.j.agent_demande === "antigravity" && r.j.agents.antigravity.verdict === "ABSENT" && r.j.agents.codex.verdict === "NON_DEMANDE" && !appels(a.journal).some((l) => l.agent), `absent : exit ${r.code} ${r.brut.slice(0, 300)}`);
    const v = nouveau("agent-non-verifie");
    const n = relire(v, ["--agent", "codex"], { FAUX_SUCCES_CODEX: "vieux", FAUX_VERIFIE_CODEX: "echec" });
    ok(n.code === 0 && n.j.verdict === "CLAUDE_SEUL" && n.j.agents.codex.verdict === "NON_VERIFIE" && n.j.agents.antigravity.verdict === "NON_DEMANDE" && !appels(v.journal).some((l) => l.agent), `non vérifié : exit ${n.code} ${n.brut.slice(0, 300)}`);
  });
  check("Changement 7 (STR-3) ROUGE→VERT : sans retour arbitrable (2 FAIL, ou 2 REFUS), ni confrontation enchaînée, ni champ cloture, ni commande de confrontation : la consigne dit qu'il n'y a rien à confronter ; un seul tiers en PASS suffit à confronter", () => {
    const ff = nouveau("sans-retour-fail");
    const a = relire(ff, ["--reponse-claude", REP_CLAUDE], { FAUX_CODEX: "fail", FAUX_ANTIGRAVITY: "fail" });
    ok(a.code === 1 && a.j.verdict === "FAIL" && !("cloture" in a.j) && !("arbitrer" in a.j) && !existsSync(join(ff.travail, "confrontation.json")) && /rien à confronter/.test(a.j.consigne || "") && !/confronter\.mjs/.test(a.j.consigne || ""),
      `2 FAIL : exit ${a.code} ${a.j.verdict} ${JSON.stringify([a.j.cloture, a.j.arbitrer])} ${a.j.consigne}`);
    const rr = nouveau("sans-retour-refus");
    const b = relire(rr, ["--reponse-claude", REP_CLAUDE], { FAUX_CODEX: "refus", FAUX_ANTIGRAVITY: "refus" });
    ok(b.code === 2 && b.j.verdict === "REFUS" && !("cloture" in b.j) && !("arbitrer" in b.j) && /rien à confronter/.test(b.j.consigne || "") && /--pseudonymes/.test(b.j.remede || ""), `2 REFUS : exit ${b.code} ${b.j.verdict} ${b.j.consigne}`);
    const un = nouveau("un-retour");
    const c = relire(un, ["--reponse-claude", REP_CLAUDE], { FAUX_ANTIGRAVITY: "fail" });
    ok(c.code === 4 && c.j.verdict === "PARTIEL" && c.j.cloture && c.j.arbitrer && c.j.arbitrer.tableau && existsSync(join(un.travail, "confrontation.json")), `1 PASS et 1 FAIL : exit ${c.code} ${JSON.stringify(c.j.arbitrer)}`);
  });
  check("Changement 9 (STR-2) ROUGE→VERT : avec --livrables, seul le fichier nommé ressort sous livrables/<agent>/ ; le fichier de notes écrit hors de --livrables n'est pas copié et se liste dans fichiers_non_ressortis, nom de l'agent masqué ; sans --livrables, rien ne se filtre", () => {
    const c = nouveau("c9-nommes");
    const r = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--travail", c.travail], { FAUX_JOURNAL: c.journal, FAUX_CODEX: "deux-fichiers", FAUX_ANTIGRAVITY: "deux-fichiers" });
    ok(r.code === 0 && r.j.verdict === "PASS", `exit ${r.code} ${r.j.verdict} ${r.j.message || ""}`);
    for (const a of ["codex", "antigravity"]) {
      const x = r.j.agents[a];
      ok((x.livrables || []).join() === `livrables/${a}/maquette.html` && !existsSync(join(c.travail, "livrables", a, `notes-${a}.txt`)), `${a} : livrables ${JSON.stringify(x.livrables)}`);
      ok((x.fichiers_non_ressortis || []).join() === "notes-[masqué].txt", `${a} : fichiers_non_ressortis ${JSON.stringify(x.fichiers_non_ressortis)}`);
    }
    const s = nouveau("c9-sans-liste");
    const rs = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", s.travail], { FAUX_JOURNAL: s.journal, FAUX_CODEX: "deux-fichiers", FAUX_DISPONIBLES: "codex" });
    ok((rs.j.agents.codex.livrables || []).length === 2 && !("fichiers_non_ressortis" in rs.j.agents.codex), `sans --livrables : ${JSON.stringify(rs.j.agents.codex)}`);
  });
  check("Changement 11 (STR-2, incident RT-68) ROUGE→VERT : concevoir --variantes 3 relaie --variantes au lanceur et le garde dans la signature ; compte {attendu, livre} par agent et pour la demande, Claude compris avec --livrables-claude ; un compte court, d'un agent ou de Claude, rend PARTIEL (code 4) avec son motif ; refus sans --livrables, sur un dossier de Claude absent, hors de concevoir", () => {
    const dc = join(T, "livrables-claude-c11"); mkdirSync(dc, { recursive: true });
    for (const k of [1, 2, 3]) writeFileSync(join(dc, `maquette-${k}.html`), `<html>Claude ${k}</html>`);
    const avec = (c, plus, env) => lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--variantes", "3", ...plus, "--travail", c.travail], { FAUX_JOURNAL: c.journal, ...env });
    const c = nouveau("c11-plein");
    const r = avec(c, ["--livrables-claude", dc], { FAUX_CODEX: "variantes", FAUX_ANTIGRAVITY: "variantes" });
    ok(r.code === 0 && r.j.verdict === "PASS" && JSON.stringify(r.j.compte) === JSON.stringify({ attendu: 9, livre: 9, claude: { attendu: 3, livre: 3 } }), `plein : exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.compte)} ${r.j.message || ""}`);
    ok(["codex", "antigravity"].every((a) => JSON.stringify(r.j.agents[a].compte) === JSON.stringify({ attendu: 3, livre: 3 }) && r.j.agents[a].livrables.length === 3 && r.j.agents[a].oracles_design_verdict === "NON_JOUE"), JSON.stringify(r.j.agents));
    const recu = (appelsDe(c, "codex")[0] || { argv: [] }).argv;
    ok(recu[recu.indexOf("--variantes") + 1] === "3" && etatTrio(c).signature.variantes === 3, `--variantes non relayé ou hors de la signature : ${recu.join(" ")}`);
    const k = nouveau("c11-court");
    const rk = avec(k, [], { FAUX_CODEX: "variantes", FAUX_ANTIGRAVITY: "variantes-courtes" });
    ok(rk.code === 4 && rk.j.verdict === "PARTIEL" && JSON.stringify(rk.j.compte) === JSON.stringify({ attendu: 6, livre: 5 }) && /compte court : 5 livrable\(s\) sur 6/.test(rk.j.motif || "") && JSON.stringify(rk.j.agents.antigravity.compte) === JSON.stringify({ attendu: 3, livre: 2 }),
      `agent court : exit ${rk.code} ${rk.j.verdict} ${JSON.stringify(rk.j.compte)} ${rk.j.motif}`);
    rmSync(join(dc, "maquette-3.html"));
    const rc = avec(nouveau("c11-claude-court"), ["--livrables-claude", dc], { FAUX_CODEX: "variantes", FAUX_ANTIGRAVITY: "variantes" });
    ok(rc.code === 4 && rc.j.verdict === "PARTIEL" && JSON.stringify(rc.j.compte) === JSON.stringify({ attendu: 9, livre: 8, claude: { attendu: 3, livre: 2 } }) && /2 sur 3 chez Claude/.test(rc.j.motif || ""), `Claude court : exit ${rc.code} ${JSON.stringify(rc.j.compte)} ${rc.j.motif}`);
    const sans = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", nouveau("c11-sans-liste").travail], { FAUX_CODEX: "pass", FAUX_DISPONIBLES: "codex" });
    ok(sans.code === 0 && JSON.stringify(sans.j.compte) === JSON.stringify({ attendu: null, livre: 1 }), `sans --livrables : ${JSON.stringify(sans.j.compte)}`);
    ok(lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--variantes", "3", "--travail", join(T, "c11-refus-1")]).code === 2
      && lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--livrables-claude", join(T, "dossier-absent"), "--travail", join(T, "c11-refus-2")]).code === 2
      && lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--livrables", "maquette.html", "--variantes", "0", "--travail", join(T, "c11-refus-3")]).code === 2
      && lancer(TRIO, ["relire", "--entree", E, "--consigne", C, "--variantes", "2", "--travail", join(T, "c11-refus-4")]).code === 2, "un --variantes sans --livrables, à 0 ou hors de concevoir, ou un --livrables-claude absent, accepté");
  });
  // Lot 2a du challenge ISTO (STR-1 à STR-5, changement 5) réécrit ce cas : les indicateurs portent les noms de references/CASCADE.json, se dédupliquent par demande et
  // agent sur le dernier essai, et --jusqua et --version rejouent la mesure avant et après une évolution.
  check("Changement 5 (STR-1 à STR-5) ROUGE→VERT : trio.mjs bilan rend les indicateurs de la cascade sous leurs noms, chacun {numerateur, denominateur, valeur, source}, filtrés par --objet, --depuis, --jusqua et --version ; une clôture ou une livraison rejouée compte une fois, le dernier essai d'un agent l'emporte ; STR-5 dans non_mesure ; sans ligne, valeur null et un motif", () => {
    const dir = join(T, "bilan-poste"); mkdirSync(dir, { recursive: true });
    const ts = "2026-12-15T10:00:00.000Z", vieux = "2026-12-01T10:00:00.000Z", apres = "2026-12-20T10:00:00.000Z";
    const g = (demande, geste, agent, verdict, duree_s, { fichiers = 0, essai = 1, objet = "porteur", quand = ts, version = "1.22.0", conception = null } = {}) => ({ ts: quand, geste, agent, modele: "faux", effort: null, duree_s, verdict, statut: "ok", extraits: null,
      fichiers_ecrits: fichiers, version_skill: version, delai_s: 400, taille_entree_ko: 1, nb_fichiers: 1, essai, demande, objet, ...(conception ? { livrables_attendus: conception[0], livrables_livres: conception[1], oracles_design: conception[2] } : {}) });
    writeFileSync(join(dir, "agents-tiers-journal.jsonl"), [
      g("d1", "relire", "codex", "PASS", 100), g("d1", "relire", "antigravity", "PASS", 200),
      g("d2", "relire", "codex", "FAIL", 50), g("d2", "relire", "codex", "PASS", 60, { essai: 2 }), g("d2", "relire", "antigravity", "PASS", 90),
      g("d3", "relire", "codex", "FAIL", 40), g("d3", "relire", "antigravity", "FAIL", 30),
      g("d18", "relire", "codex", "PASS", 70), g("d16", "relire", "codex", "PASS", 80, { version: "1.20.0" }),
      g("d4", "concevoir", "codex", "PASS", 300, { fichiers: 2, conception: [2, 2, "PASS"] }), g("d4", "concevoir", "antigravity", "PARTIEL", 400, { fichiers: 1, conception: [2, 1, "PASS"] }),
      g("d4", "concevoir", "antigravity", "PASS", 500, { fichiers: 2, essai: 2, conception: [2, 2, "NON_JOUE"] }),
      g("d5", "concevoir", "codex", "FAIL", 100, { conception: [1, 0, "SANS_OBJET"] }), g("d6", "concevoir", "codex", "PASS", 200, { fichiers: 1 }),
      g("d7", "image", "codex", "PASS", 30, { fichiers: 1 }), g("d7", "image", "antigravity", "FAIL", 40), g("d7", "image", "antigravity", "PARTIEL", 45, { fichiers: 1, essai: 2 }),
      g("d8", "image", "codex", "FAIL", 20),
      g("d9", "relire", "codex", "PASS", 999, { objet: "recette" }), g("d10", "relire", "codex", "PASS", 777, { quand: vieux }), g("d11", "relire", "codex", "PASS", 555, { quand: apres }),
      g("d13", "transcrire", "antigravity", "PASS", 500), g("d14", "concevoir", "codex", "NON_VERIFIE", null),
    ].map((l) => JSON.stringify(l)).join("\n") + "\nligne illisible\n");
    const a = (demande, tiers, tiersSeuls, claude, lot2a, { objet = "porteur", quand = ts, version = "1.22.0" } = {}) => ({ ts: quand, geste: "relire", version_skill: version, demande, objet, groupes: tiers.groupes + 1, retenus: 1, ecartes: 0, graves_ecartes: 0,
      vu_par: { 1: 1, 2: 0, 3: 0 }, retenus_par_gravite: {}, annexe: { groupes: 0, retenus: 0 }, par_membre: { claude }, tiers, tiers_seuls: tiersSeuls, livraison: null, ...(lot2a || {}) });
    const T3 = (groupes, ecartes, graves, gravesEcartes) => ({ groupes, retenus: groupes - ecartes, ecartes, graves, graves_ecartes: gravesEcartes });
    const lot2a = (prouves, gravesEcartes, gravesDeclasses, remontes) => ({ fusionnes: 0, tiers_ecartes_prouves: prouves, graves_tiers_ecartes: gravesEcartes, graves_tiers_declasses: gravesDeclasses, graves_remontes: remontes, empreinte_confrontation: "0123456789abcdef" });
    const livre = (demande, geste, plus, { quand = ts, objet = "porteur" } = {}) => ({ ts: quand, type: "livraison", geste, version_skill: "1.22.0", demande, objet, oracle: "oracle-synthese", verdict: "PASS", ...plus });
    writeFileSync(join(dir, "agents-tiers-arbitrage.jsonl"), [
      a("d1", T3(3, 1, 1, 0), { groupes: 1, retenus: 1 }, { seuls: 2, seuls_retenus: 1 }, lot2a(1, 0, 1, 1)),
      a("d2", T3(9, 9, 9, 9), { groupes: 5, retenus: 5 }, { seuls: 9, seuls_retenus: 0 }, lot2a(9, 9, 0, 0)),
      a("d2", T3(2, 2, 1, 1), { groupes: 1, retenus: 0 }, { seuls: 1, seuls_retenus: 1 }, lot2a(2, 1, 0, 0)),
      a("d16", T3(2, 1, 0, 0), { groupes: 1, retenus: 1 }, { seuls: 1, seuls_retenus: 0 }, null, { version: "1.20.0" }),
      { ts, geste: "relire", version_skill: "1.19.0", demande: "d17", objet: "porteur", groupes: 2, retenus: 2, ecartes: 0, graves_ecartes: 0, par_membre: { claude: {} } },
      a("d9", T3(4, 4, 4, 4), { groupes: 4, retenus: 4 }, { seuls: 4, seuls_retenus: 0 }, lot2a(4, 4, 0, 4), { objet: "recette" }),
      livre("d1", "relire", { appliques: 2, appliques_tiers: 2, appliques_seuls_tiers: 1 }),
      livre("d2", "relire", { appliques: 1, appliques_tiers: 1, appliques_seuls_tiers: 1 }), livre("d2", "relire", { appliques: 1, appliques_tiers: 0, appliques_seuls_tiers: 0 }),
      livre("d4", "concevoir", { variante_retenue: "codex" }), livre("d7", "image", { variante_retenue: "claude" }),
    ].map((l) => JSON.stringify(l)).join("\n") + "\n");
    const b = lancer(TRIO, ["bilan", "--objet", "porteur", "--depuis", "2026-12-10", "--jusqua", "2026-12-18"], { FORGE_UTILISATEUR_DIR: dir });
    const S = b.j.strategies || {}, v = (s, i) => (S[s] && S[s][i] ? [S[s][i].numerateur, S[s][i].denominateur, S[s][i].valeur].map((x) => (x !== null && typeof x === "object" ? JSON.stringify(x) : x)).join("/") : "absent");
    const J = b.j.journaux || {};
    ok(b.code === 0 && b.j.verdict === "PASS" && b.j.geste === "bilan" && J.gestes === 20 && J.arbitrage === 4 && J.livraisons === 4 && J.arbitrage_sans_comptes_des_tiers === 1 && J.arbitrage_sans_preuves === 1 && J.conceptions_non_jugees === 1 && J.lignes_illisibles.gestes === 1,
      `bilan : exit ${b.code} ${JSON.stringify(b.j.journaux || b.j.message)}`);
    ok(JSON.stringify(b.j.filtres) === JSON.stringify({ objet: "porteur", depuis: "2026-12-10", jusqua: "2026-12-18", version: null }), `filtres : ${JSON.stringify(b.j.filtres)}`);
    const attendus = { "STR-1 apport_livre": "1/4/0.25", "STR-1 apport_propre": "2/3/0.67",
      "STR-2 conception_utilisable": "1/3/0.33", "STR-2 variante_tiers_retenue": "1/2/0.5", "STR-2 image_aboutie": "2/3/0.67",
      "STR-3 cloture": "3/4/0.75", "STR-3 arbitrables": "4/5/0.8", "STR-3 livraison": "2/4/0.5", "STR-3 duree_mediane_s": '/{"relire":4,"concevoir":2,"image":1}/{"relire":95,"concevoir":550,"image":85}',
      "STR-4 ecart_tiers": "4/7/0.57", "STR-4 ecart_claude": "2/4/0.5", "STR-4 ecarts_sans_preuve": "0/3/0", "STR-4 graves_remontes": "1/2/0.5" };
    const ecarts = Object.entries(attendus).filter(([k, x]) => v(...k.split(" ")) !== x).map(([k, x]) => `${k} : ${v(...k.split(" "))} au lieu de ${x}`);
    ok(!ecarts.length, ecarts.join(" ; "));
    ok(Object.values(S).every((s) => Object.values(s).every((i) => typeof i.source === "string" && i.source)) && typeof (b.j.non_mesure || {})["STR-5"] === "string", "un indicateur sans source, ou STR-5 absent de non_mesure");
    const tout = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: dir });
    ok(tout.code === 0 && tout.j.journaux.arbitrage === 5 && tout.j.journaux.gestes === 23, `sans filtre : ${JSON.stringify(tout.j.journaux)}`);
    // STR-5 : --version et --jusqua rejouent la mesure d'avant une évolution.
    const v120 = lancer(TRIO, ["bilan", "--objet", "porteur", "--version", "1.20.0"], { FORGE_UTILISATEUR_DIR: dir }), avant = lancer(TRIO, ["bilan", "--objet", "porteur", "--jusqua", "2026-12-14"], { FORGE_UTILISATEUR_DIR: dir });
    ok(v120.code === 0 && v120.j.journaux.gestes === 1 && v120.j.journaux.arbitrage === 1 && v120.j.strategies["STR-3"].cloture.valeur === 1 && avant.code === 0 && avant.j.journaux.gestes === 1 && avant.j.journaux.arbitrage === 0,
      `--version 1.20.0 : ${JSON.stringify(v120.j.journaux)} ; --jusqua 2026-12-14 : ${JSON.stringify(avant.j.journaux)}`);
    const vide = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: join(T, "bilan-vide") });
    ok(vide.code === 0 && vide.j.verdict === "PASS" && Object.values(vide.j.strategies).every((s) => Object.values(s).every((i) => i.valeur === null && typeof i.motif === "string" && i.motif)), `bilan vide : ${JSON.stringify(vide.j.strategies || vide.j.message).slice(0, 300)}`);
    const refus = [["--objet", "autre"], ["--depuis", "18/12/2026"], ["--jusqua", "18/12/2026"], ["--depuis", "2026-12-18", "--jusqua", "2026-12-10"], ["--version", "1.22"], ["--travail", T]];
    ok(refus.every((x) => lancer(TRIO, ["bilan", ...x]).code === 2), "un objet inconnu, une date mal formée, une période vide, une version mal formée ou une option de clore acceptés par bilan");
  });
  check("Changement 14 (STR-5) ROUGE→VERT : les identifiants d'indicateurs de references/CASCADE.json (formules des stratégies dont la source est trio.mjs bilan), avec les compagnons arbitrables, livraison, ecart_tiers et ecart_claude, sont exactement ceux que trio.mjs bilan rend, stratégie par stratégie ; une formule qui nomme un indicateur absent du bilan se voit", () => {
    const cascade = JSON.parse(readFileSync(join(SKILL, "references", "CASCADE.json"), "utf8"));
    const COMPAGNONS = { "STR-3": ["arbitrables", "livraison"], "STR-4": ["ecart_tiers", "ecart_claude"] };
    // Un identifiant : un nom suivi de « = » (cloture =), ou un nom à tiret bas (duree_mediane_s, image_aboutie).
    const identifiants = (formule) => [...String(formule).matchAll(/([a-z][a-z0-9]*(?:_[a-z0-9]+)*)\s*=/g)].map((m) => m[1]).concat([...String(formule).matchAll(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g)].map((m) => m[0]));
    const attendus = (c) => Object.fromEntries(c.strategies.filter((s) => /trio\.mjs bilan/.test((s.indicateur && s.indicateur.source) || "")).map((s) => [s.id, [...new Set([...identifiants(s.indicateur.formule), ...(COMPAGNONS[s.id] || [])])].sort()]));
    const b = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: join(T, "bilan-cascade") });
    const rendus = Object.fromEntries(Object.entries(b.j.strategies || {}).map(([k, x]) => [k, Object.keys(x).sort()]));
    const ecarts = (att) => [...new Set([...Object.keys(att), ...Object.keys(rendus)])].filter((k) => JSON.stringify(att[k] || []) !== JSON.stringify(rendus[k] || [])).map((k) => `${k} : cascade ${JSON.stringify(att[k] || [])}, bilan ${JSON.stringify(rendus[k] || [])}`);
    const reels = ecarts(attendus(cascade));
    ok(b.code === 0 && !reels.length && Object.keys(rendus).sort().join() === "STR-1,STR-2,STR-3,STR-4", reels.join(" ; ") || `bilan : exit ${b.code} ${JSON.stringify(rendus)}`);
    const str5 = cascade.strategies.find((s) => s.id === "STR-5");
    ok(str5 && !/trio\.mjs bilan/.test(str5.indicateur.source) && typeof (b.j.non_mesure || {})["STR-5"] === "string", "STR-5 : sa source n'est pas le bilan, qui le dit dans non_mesure");
    const fantome = JSON.parse(JSON.stringify(cascade)); fantome.strategies.find((s) => s.id === "STR-1").indicateur.formule += " ; indicateur_fantome = x ÷ y";
    ok(ecarts(attendus(fantome)).some((x) => /^STR-1/.test(x) && /indicateur_fantome/.test(x)), "le comparateur ne voit pas un indicateur de la cascade absent du bilan");
  });
  check("Contrainte « aucun nom de client chez un tiers » ROUGE→VERT : un à blanc NON_VERIFIE (porte des noms sans table) ne laisse lancer aucun des 2 agents ; un lanceur seul qui rend NON_VERIFIE compte comme un agent non vérifié ; CLAUDE_SEUL en code 0, Claude fait le geste seul", () => {
    const c = nouveau("porte-non-verifiee");
    const r = relire(c, [], { FAUX_A_BLANC: "non-verifie" });
    ok(r.code === 0 && r.j.verdict === "CLAUDE_SEUL" && ["codex", "antigravity"].every((a) => r.j.agents[a].verdict === "NON_VERIFIE" && /Claude fait le geste seul/.test(r.j.agents[a].message || "") && /table/.test(r.j.agents[a].motif || "")),
      `exit ${r.code} ${r.j.verdict} ${JSON.stringify(r.j.agents)}`);
    ok(appels(c.journal).filter((l) => l.a_blanc).length === 1 && !appels(c.journal).some((l) => l.agent), `appels : ${JSON.stringify(appels(c.journal).map((l) => l.agent || "à blanc"))}`);
    ok(/Claude fait le geste seul/.test(r.j.consigne || "") && !("cloture" in r.j) && !("arbitrer" in r.j) && !NOM_DE_MODELE.test(JSON.stringify(Object.values(r.j.agents))), `consigne : ${r.j.consigne} ; agents ${JSON.stringify(r.j.agents)}`);
    const s = relire(nouveau("porte-non-verifiee-seul"), [], { FAUX_CODEX: "non-verifie", FAUX_DISPONIBLES: "codex" });
    ok(s.code === 0 && s.j.verdict === "CLAUDE_SEUL" && s.j.agents.codex.verdict === "NON_VERIFIE" && /table/.test(s.j.agents.codex.motif || "") && s.j.agents.antigravity.verdict === "ABSENT", `un agent : exit ${s.code} ${s.j.verdict} ${JSON.stringify(s.j.agents)}`);
  });

  // ——— TF-3314 (levier L3 de l'étude 20261222c du pilot, C12 à C16, STR-4) : l'arbitre neuf dans le parcours de trio.mjs ———
  // 4 groupes graves ou majeurs : le défaut commun aux 2 tiers (grave), le constat propre de Claude et celui de chaque tiers (majeurs).
  const jetonsDe = (commande) => { const i = commande.indexOf("node "); return i < 0 ? [] : [...commande.slice(i + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2])); };
  const P_AVIS = { fichier: "doc.md", ligne: 3, extrait: "ligne trois du document" };
  const empreinteDe = (consigne) => (/`([0-9a-f]{16})`/.exec(existsSync(consigne) ? readFileSync(consigne, "utf8") : "") || [])[1] || "absente";
  const messageAvis = (empreinte, groupes) => `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify({ confrontation: empreinte, groupes }, null, 1)}\n\`\`\`\n`;
  check("TF-3314 C12 ROUGE→VERT : trio.mjs relire --reponse-claude écrit la consigne de l'arbitre neuf sous --travail et la nomme dans arbitrer.arbitre (groupes graves et majeurs, avis attendu, agent relecteur, phrase à lui donner) ; la commande de confrontation de consigne la récrit ; cloture.commande porte --avis et --dossier", () => {
    const c = nouveau("arbitre-relire");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const x = (r.j.arbitrer || {}).arbitre || {};
    const conf = existsSync(join(c.travail, "confrontation.json")) ? JSON.parse(readFileSync(join(c.travail, "confrontation.json"), "utf8")) : { constats: [] };
    const dus = conf.constats.filter((g) => ["grave", "majeur"].includes(g.gravite)).map((g) => g.n);
    ok(r.code === 0 && x.du === true && dus.length === 4 && JSON.stringify(x.groupes) === JSON.stringify(dus) && x.consigne === join(c.travail, "consigne-arbitre.md") && existsSync(x.consigne || "")
      && x.avis === join(c.travail, "avis-arbitre.md") && !existsSync(x.avis) && x.agent === "relecteur" && (x.phrase || "").includes(x.consigne), `arbitrer.arbitre : ${JSON.stringify(x)}`);
    ok(/arbitre\.phrase/.test(r.j.arbitrer.consigne || "") && /desaccord/.test(r.j.arbitrer.consigne || "") && /--sans-arbitre/.test(r.j.arbitrer.consigne || ""), `consigne d'arbitrage : ${r.j.arbitrer.consigne}`);
    const tc = jetonsDe(r.j.consigne || ""), tk = jetonsDe((r.j.cloture || {}).commande || "");
    ok(tc[tc.indexOf("--consigne-arbitre") + 1] === x.consigne && tk[tk.indexOf("--avis") + 1] === x.avis && tk[tk.indexOf("--dossier") + 1] === E, `commandes : ${r.j.consigne} | ${(r.j.cloture || {}).commande}`);
    const texte = readFileSync(x.consigne, "utf8");
    ok(dus.every((n) => texte.includes(`### Constat n° ${n} (`)) && !NOM_DE_MODELE.test(texte) && !/claude/i.test(texte) && empreinteDe(x.consigne) !== "absente", "la consigne ne porte pas les 4 groupes, ou nomme un modèle");
  });
  check("TF-3314 C13 et C14 ROUGE→VERT : trio.mjs clore lit <travail>/avis-arbitre.md, la réponse de l'arbitre telle quelle, et en contrôle les preuves sur l'entrée de la demande ; sans avis, refus (code 2) qui nomme la consigne, rien d'écrit ni révélé ; un --avis absent, un avis incomplet refusés ; l'avis complet clôt", () => {
    const c = nouveau("arbitre-clore");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const x = r.j.arbitrer.arbitre, conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8")), empreinte = empreinteDe(x.consigne);
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu" })) })));
    const avant = lignesArbitrage().length, env = { FAUX_JOURNAL: c.journal };
    const sans = lancer(TRIO, ["clore", "--travail", c.travail], env);
    ok(sans.code === 2 && sans.j.verdict === "REFUS" && /arbitre neuf est dû/.test(sans.j.message || "") && /consigne-arbitre\.md/.test(sans.j.message || "") && !("correspondance" in sans.j) && lignesArbitrage().length === avant, `sans avis : exit ${sans.code} ${sans.brut.slice(0, 300)}`);
    const absent = lancer(TRIO, ["clore", "--travail", c.travail, "--avis", join(c.travail, "autre-avis.md")], env);
    ok(absent.code === 2 && /--avis/.test(absent.j.message || ""), `--avis absent : exit ${absent.code} ${absent.brut.slice(0, 200)}`);
    writeFileSync(x.avis, messageAvis(empreinte, x.groupes.slice(1).map((n) => ({ n, jugement: "fondé", preuve: P_AVIS }))));
    const incomplet = lancer(TRIO, ["clore", "--travail", c.travail], env);
    ok(incomplet.code === 2 && new RegExp(`n° ${x.groupes[0]}`).test(incomplet.j.message || "") && lignesArbitrage().length === avant, `avis incomplet : exit ${incomplet.code} ${incomplet.brut.slice(0, 300)}`);
    writeFileSync(x.avis, messageAvis(empreinte, x.groupes.map((n) => ({ n, jugement: "fondé", preuve: P_AVIS }))));
    const k = lancer(TRIO, ["clore", "--travail", c.travail], env), a = (k.j.ligne || {}).arbitre || {};
    ok(k.code === 0 && k.j.verdict === "PASS" && a.avis === true && a.juges === x.groupes.length && a.desaccords === 0 && k.j.correspondance && lignesArbitrage().length === avant + 1, `avis complet : exit ${k.code} ${k.brut.slice(0, 300)}`);
    const preuves = appels(c.journal).filter((l) => l.geste === "verifier-extraits" && /avis-preuves\.json$/.test(l.json || ""));
    ok(preuves.length >= 1 && preuves.every((l) => l.dossier === E), `contrôle des preuves de l'avis : ${JSON.stringify(preuves)}`);
  });
  check("TF-3314 transition ROUGE→VERT : une demande ouverte avant l'arbitre neuf (ni consigne de l'arbitre, ni champ arbitre dans sa confrontation) refuse de se clore sans la dérogation dite, que le refus nomme comme règle de transition ; --sans-arbitre « motif » la clôt, le journal garde le motif et le bilan la compte sous STR-4 sans_arbitre", () => {
    const c = nouveau("arbitre-transition");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    // La demande telle que la version d'avant la laissait au poste.
    rmSync(join(c.travail, "consigne-arbitre.md"), { force: true });
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8")); delete conf.arbitre;
    writeFileSync(r.j.arbitrer.confrontation, JSON.stringify(conf, null, 1) + "\n");
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu" })) })));
    const env = { FORGE_UTILISATEUR_DIR: join(T, "poste-transition") };
    const sans = lancer(TRIO, ["clore", "--travail", c.travail], env);
    ok(sans.code === 2 && /règle de transition/.test(sans.j.message || "") && /--sans-arbitre/.test(sans.j.message || ""), `sans dérogation : exit ${sans.code} ${sans.brut.slice(0, 300)}`);
    const MOTIF = "demande ouverte avant l'arbitre neuf (TF-3314), close par la règle de transition";
    const k = lancer(TRIO, ["clore", "--travail", c.travail, "--sans-arbitre", MOTIF], env);
    ok(k.code === 0 && k.j.ligne && k.j.ligne.arbitre && k.j.ligne.arbitre.du === true && k.j.ligne.arbitre.sans_arbitre === MOTIF && k.j.correspondance, `dérogation dite : exit ${k.code} ${k.brut.slice(0, 300)}`);
    const b = lancer(TRIO, ["bilan"], env), s = ((b.j.strategies || {})["STR-4"] || {}).sans_arbitre || {};
    ok(b.code === 0 && s.numerateur === 1 && s.denominateur === 1 && s.valeur === 1, `bilan : ${JSON.stringify(s)}`);
  });
  check("TF-3314 C15 ROUGE→VERT : sous « fondé, remède non établi », un groupe retenu sans l'appliquer (applique: false) se clôt, et trio.mjs livrer refuse de le déclarer appliqué ; un autre groupe retenu se livre", () => {
    const c = nouveau("arbitre-livrer");
    const r = relire(c, ["--reponse-claude", REP_CLAUDE]);
    const x = r.j.arbitrer.arbitre, conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8")), [n1, n2] = x.groupes;
    writeFileSync(x.avis, messageAvis(empreinteDe(x.consigne), x.groupes.map((n) => ({ n, jugement: n === n1 ? "fondé, remède non établi" : "fondé", preuve: P_AVIS }))));
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify(prouve({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", ...(g.n === n1 ? { applique: false } : {}) })) })));
    const k = lancer(TRIO, ["clore", "--travail", c.travail], { FAUX_JOURNAL: c.journal });
    ok(k.code === 0 && k.j.ligne.arbitre.remedes.sans_application === 1 && (k.j.groupes_retenus.find((g) => g.n === n1) || {}).applique === false, `clore : exit ${k.code} ${k.brut.slice(0, 300)}`);
    const livrer = (n) => lancer(TRIO, ["livrer", "--travail", c.travail, "--appliques", String(n), "--oracle", "oracle-synthese", "--verdict", "PASS"]);
    const refuse = livrer(n1);
    ok(refuse.code === 2 && /sans l'appliquer/.test(refuse.j.message || ""), `livrer le groupe non appliqué : exit ${refuse.code} ${refuse.brut.slice(0, 200)}`);
    const bon = livrer(n2);
    ok(bon.code === 0 && bon.j.ligne.appliques === 1, `livrer un autre groupe : exit ${bon.code} ${bon.brut.slice(0, 200)}`);
  });
  check("TF-3314 C14 et C16 ROUGE→VERT : trio.mjs bilan rend sous STR-4 desaccords_arbitre, arbitre_change_issue et sans_arbitre, sur les seules lignes qui portent le bloc arbitre ; une ligne d'avant ne compte dans aucun dénominateur (journaux.arbitrage_avant_arbitre_neuf) ; sans ligne, valeur nulle et un motif", () => {
    const dir = join(T, "bilan-arbitre"); mkdirSync(dir, { recursive: true });
    const ts = "2026-12-23T10:00:00.000Z";
    const l = (demande, arbitre) => ({ ts, geste: "relire", version_skill: "1.24.0", demande, objet: "porteur", groupes: 4, retenus: 3, ecartes: 1, graves_ecartes: 0, par_membre: { claude: {} }, ...(arbitre ? { arbitre } : {}) });
    const bloc = (du, avis, plus = {}) => ({ du, groupes_dus: du ? 4 : 0, avis, sans_arbitre: null, jugements: { fonde: 0, fonde_remede_non_etabli: 0, infonde: 0, indecidable: 0 }, juges: 0, desaccords: 0, motifs_desaccord: [],
      avant_avis: 0, issue_changee: 0, remedes: { dits: 0, sans_application: 0 }, graves_contre_avis: 0, ...plus });
    writeFileSync(join(dir, "agents-tiers-arbitrage.jsonl"), [l("a1", bloc(true, true, { juges: 4, desaccords: 1, avant_avis: 4, issue_changee: 1 })), l("a2", bloc(true, true, { juges: 6, desaccords: 2, avant_avis: 2, issue_changee: 1 })),
      l("a3", bloc(true, false, { sans_arbitre: "demande ouverte avant l'arbitre neuf, règle de transition" })), l("a4", bloc(false, false)), l("a5", null)].map((x) => JSON.stringify(x)).join("\n") + "\n");
    const b = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: dir });
    const S = (b.j.strategies || {})["STR-4"] || {}, v = (i) => (S[i] ? `${S[i].numerateur}/${S[i].denominateur}/${S[i].valeur}` : "absent");
    ok(b.code === 0 && v("desaccords_arbitre") === "3/10/0.3" && v("arbitre_change_issue") === "2/6/0.33" && v("sans_arbitre") === "1/3/0.33" && (b.j.journaux || {}).arbitrage_avant_arbitre_neuf === 1,
      `STR-4 : ${["desaccords_arbitre", "arbitre_change_issue", "sans_arbitre"].map(v).join(" ; ")} ; ${JSON.stringify(b.j.journaux)}`);
    const vide = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: join(T, "bilan-arbitre-vide") }), V = (vide.j.strategies || {})["STR-4"] || {};
    ok(["desaccords_arbitre", "arbitre_change_issue", "sans_arbitre"].every((i) => V[i] && V[i].valeur === null && typeof V[i].motif === "string" && V[i].motif), `bilan vide : ${JSON.stringify(V)}`);
  });
}

// Lot trio25-d (L7, changement C11, STR-1) : relire --angles <fichier> donne un angle par tiers ; le tirage se fixe par TRIO_ANGLES_GRAINE (recettes seulement).
{
  const ANGLES = join(T, "angles.md");
  writeFileSync(ANGLES, "## verifier — Vérifier les affirmations décisives\nMARQUEUR-VERIF : vérifie une à une les affirmations qui portent la conclusion, contre le dossier.\n\n"
    + "## contre-exemples — Chercher les contre-exemples\nMARQUEUR-CONTRE : cherche ce qui contredit la conclusion et ce que le dossier ne couvre pas.\n");
  const consigneRecue = (c, a) => { const x = appels(c.journal).filter((l) => l.agent === a).pop(); return readFileSync(x.argv[x.argv.indexOf("--consigne") + 1], "utf8"); };
  const etatDe = (c) => JSON.parse(readFileSync(join(c.travail, "trio-etat.json"), "utf8"));
  const angleRecu = (c, a) => (c ? appels(c.journal).filter((l) => l.agent === a).pop().angle : null);
  const marqueur = (texte) => (texte.includes("MARQUEUR-VERIF") ? "verifier" : texte.includes("MARQUEUR-CONTRE") ? "contre-exemples" : null);
  const attribution = (c) => Object.fromEntries(["codex", "antigravity"].map((a) => [a, marqueur(consigneRecue(c, a))]));
  check("C11 ROUGE→VERT : relire --angles donne un angle à chaque tiers, tiré selon TRIO_ANGLES_GRAINE ; la consigne de chacun est la consigne de la demande suivie de son seul angle ; l'attribution est dans trio-etat.json, dans revelation-trio.json et dans l'environnement du lanceur (AGENT_TIERS_ANGLE), jamais dans la sortie avant l'arbitrage ; sans --angles, rien ne change", () => {
    const c1 = nouveau("angles-g1"), c2 = nouveau("angles-g3");
    const r1 = relire(c1, ["--angles", ANGLES], { TRIO_ANGLES_GRAINE: "g1" }), r2 = relire(c2, ["--angles", ANGLES], { TRIO_ANGLES_GRAINE: "g3" });
    ok(r1.code === 0 && r1.j.verdict === "PASS" && r2.code === 0, `exit ${r1.code}/${r2.code} ${r1.j.message || ""} ${r2.j.message || ""}`);
    const [a1, a2] = [attribution(c1), attribution(c2)];
    ok(new Set(Object.values(a1)).size === 2 && new Set(Object.values(a2)).size === 2, `un angle chacun, 2 angles distincts : ${JSON.stringify([a1, a2])}`);
    ok(JSON.stringify(a1) !== JSON.stringify(a2), `2 graines, 2 attributions différentes attendues (changer de graine) : ${JSON.stringify([a1, a2])}`);
    const base = readFileSync(C, "utf8");
    for (const a of ["codex", "antigravity"]) {
      const t = consigneRecue(c1, a);
      ok(t.startsWith(base.trimEnd()) && /Angle de ta relecture/.test(t) && (t.match(/MARQUEUR-/g) || []).length === 1, `consigne de ${a} : ${t.slice(0, 200)}`);
      ok(angleRecu(c1, a) === a1[a], `AGENT_TIERS_ANGLE de ${a} : ${angleRecu(c1, a)}, attendu ${a1[a]}`);
    }
    const e = etatDe(c1);
    ok(e.angles && e.angles.tirage === "graine" && e.angles.attribution.codex.id === a1.codex && e.angles.attribution.antigravity.id === a1.antigravity
      && e.angles.attribution.codex.numero === (a1.codex === "verifier" ? 1 : 2) && e.signature.angles === ANGLES && typeof e.empreintes.angles === "string", JSON.stringify(e.angles));
    const rev = JSON.parse(readFileSync(join(c1.travail, "revelation-trio.json"), "utf8"));
    ok(rev.agents.codex.angle.id === a1.codex && rev.agents.antigravity.angle.id === a1.antigravity, `revelation-trio.json : ${JSON.stringify(rev.agents)}`);
    ok(!/verifier|contre-exemples|MARQUEUR/.test(JSON.stringify(r1.j)) && r1.j.angles && r1.j.angles.tiers === 2, `la sortie dit l'attribution avant l'arbitrage : ${JSON.stringify(r1.j.angles)}`);
    // Sans --angles : même consigne pour les 2 tiers, aucune clé neuve.
    const s = nouveau("sans-angles"), rs = relire(s);
    const lus = appels(s.journal).filter((l) => l.agent).map((l) => l.argv[l.argv.indexOf("--consigne") + 1]);
    ok(rs.code === 0 && lus.length === 2 && lus.every((p) => p === C) && appels(s.journal).filter((l) => l.agent).every((l) => l.angle === null), `sans --angles : ${JSON.stringify(lus)}`);
    const es = etatDe(s);
    ok(!("angles" in es) && !("angles" in es.signature) && !("angles" in es.empreintes) && !("angles" in rs.j) && !("angle" in JSON.parse(readFileSync(join(s.travail, "revelation-trio.json"), "utf8")).agents.codex), "clé neuve sans --angles");
  });
  check("C11 ROUGE→VERT : un fichier d'angles vide, au mauvais compte (1 ou 3 pour 2 tiers), sans titre, au texte avant le premier titre, aux identifiants répétés ou invalides, à un angle sans texte, absent, ou donné à concevoir est refusé (code 2) avant tout lancement", () => {
    const un = "## verifier\ntexte un\n", deux = `${un}\n## contre-exemples\ntexte deux\n`;
    const cas = {
      vide: ["", /vide|aucun angle/i], "espaces seuls": ["  \n\n", /vide|aucun angle/i], "un seul angle": [un, /2 angle/], "trois angles": [`${deux}\n## troisieme\ntexte trois\n`, /2 angle/],
      "sans titre": ["du texte sans titre\nencore du texte\n", /titre|avant le premier/i], "texte avant le premier titre": [`préambule\n${deux}`, /avant le premier/i],
      "identifiant répété": [`${un}\n## verifier\nautre texte\n`, /répété|deux fois|déjà/i], "identifiant invalide": [`${un}\n## Contre exemples !\ntexte\n`, /identifiant/i],
      "angle sans texte": [`${un}\n## contre-exemples\n\n`, /sans texte|vide/i],
    };
    for (const [nom, [contenu, motif]] of Object.entries(cas)) {
      const f = join(T, `angles-refus-${nom.replace(/\W+/g, "-")}.md`); writeFileSync(f, contenu);
      const c = nouveau("angles-refus"), r = relire(c, ["--angles", f]);
      ok(r.code === 2 && r.j.verdict === "REFUS" && motif.test(r.j.message || "") && !appels(c.journal).length && !existsSync(join(c.travail, "trio-etat.json")), `${nom} : exit ${r.code} ${r.j.message}`);
    }
    const absent = relire(nouveau("angles-absent"), ["--angles", join(T, "angles-absent.md")]);
    ok(absent.code === 2 && /--angles/.test(absent.j.message || ""), `absent : ${absent.code} ${absent.j.message}`);
    const concevoir = lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--angles", ANGLES, "--travail", nouveau("angles-concevoir").travail]);
    ok(concevoir.code === 2 && /--angles/.test(concevoir.j.message || ""), `concevoir : ${concevoir.code} ${concevoir.j.message}`);
  });
  check("C11 ROUGE→VERT : --reprendre et --relancer gardent l'attribution déjà tirée (même avec une autre graine) et rendent à l'agent relancé son angle ; une reprise refuse un fichier d'angles modifié ou retiré, et --angles ajouté à une demande qui n'en avait pas", () => {
    const c = nouveau("angles-reprise"), r0 = relire(c, ["--angles", ANGLES], { TRIO_ANGLES_GRAINE: "g1" });
    ok(r0.code === 0, `premier lancement : ${r0.code} ${r0.j.message}`);
    const avant = attribution(c), etat0 = etatDe(c).angles;
    const r1 = relire(c, ["--angles", ANGLES, "--relancer", "codex"], { TRIO_ANGLES_GRAINE: "g3" });
    ok(r1.code === 0, `--relancer : ${r1.code} ${r1.j.message}`);
    ok(JSON.stringify(etatDe(c).angles) === JSON.stringify(etat0) && JSON.stringify(attribution(c)) === JSON.stringify(avant) && angleRecu(c, "codex") === avant.codex && appels(c.journal).filter((l) => l.agent === "codex").length === 2 && appels(c.journal).filter((l) => l.agent === "antigravity").length === 1,
      `--relancer : attribution ${JSON.stringify(attribution(c))}, avant ${JSON.stringify(avant)}`);
    const r2 = relire(c, ["--angles", ANGLES, "--reprendre"]);
    ok(r2.code === 0 && JSON.stringify(etatDe(c).angles) === JSON.stringify(etat0) && appels(c.journal).filter((l) => l.agent).length === 3, `--reprendre : ${r2.code} ${r2.j.message}`);
    const modifie = join(T, "angles-modifie.md"); writeFileSync(modifie, readFileSync(ANGLES, "utf8").replace("MARQUEUR-CONTRE", "MARQUEUR-CONTRE et autre chose"));
    const m = relire(c, ["--angles", modifie, "--reprendre"]);
    ok(m.code === 2 && /autre demande|angles/i.test(m.j.message || "") && appels(c.journal).filter((l) => l.agent).length === 3, `autre fichier : ${m.code} ${m.j.message}`);
    const sans = relire(c, ["--reprendre"]);
    ok(sans.code === 2 && /autre demande|même commande/.test(sans.j.message || ""), `sans --angles : ${sans.code} ${sans.j.message}`);
    const k = nouveau("angles-meme-chemin"), copie = join(T, "angles-meme-chemin.md"); writeFileSync(copie, readFileSync(ANGLES, "utf8"));
    ok(relire(k, ["--angles", copie], { TRIO_ANGLES_GRAINE: "g1" }).code === 0, "lancement");
    writeFileSync(copie, readFileSync(ANGLES, "utf8").replace("MARQUEUR-VERIF", "MARQUEUR-VERIF modifié"));
    const mc = relire(k, ["--angles", copie, "--reprendre"]);
    ok(mc.code === 2 && /angles/i.test(mc.j.message || "") && /empreinte|modifi/i.test(mc.j.message || ""), `même chemin modifié : ${mc.code} ${mc.j.message}`);
    const sansDepart = nouveau("angles-ajoute"); ok(relire(sansDepart).code === 0, "sans angles");
    const ajoute = relire(sansDepart, ["--angles", ANGLES, "--reprendre"]);
    ok(ajoute.code === 2 && !("angles" in etatDe(sansDepart)), `angles ajouté : ${ajoute.code} ${ajoute.j.message}`);
  });
  check("C11 VERT : sans graine, le tirage est un hasard valide (chaque angle à un tiers, tirage « hasard ») ; un seul tiers prêt reçoit son angle et l'autre angle reste sans tiers ; sans aucun tiers, CLAUDE_SEUL sans état ni tirage", () => {
    const c = nouveau("angles-hasard"), r = relire(c, ["--angles", ANGLES]);
    const a = attribution(c);
    ok(r.code === 0 && etatDe(c).angles.tirage === "hasard" && new Set(Object.values(a)).size === 2, `hasard : ${r.code} ${JSON.stringify(a)}`);
    const seul = nouveau("angles-un-tiers"), rs = relire(seul, ["--angles", ANGLES], { FAUX_DISPONIBLES: "codex", TRIO_ANGLES_GRAINE: "g1" });
    const e = etatDe(seul).angles;
    ok(rs.code === 4 || rs.code === 0, `un tiers : exit ${rs.code} ${rs.j.message}`);
    ok(marqueur(consigneRecue(seul, "codex")) === e.attribution.codex.id && !appels(seul.journal).some((l) => l.agent === "antigravity") && e.attribution.antigravity.id !== e.attribution.codex.id, `un tiers : ${JSON.stringify(e)}`);
    const aucun = nouveau("angles-claude-seul"), ra = relire(aucun, ["--angles", ANGLES], { FAUX_DISPONIBLES: "" });
    ok(ra.code === 0 && ra.j.verdict === "CLAUDE_SEUL" && !existsSync(join(aucun.travail, "trio-etat.json")), `claude seul : ${ra.code} ${ra.j.verdict}`);
  });
  // Fusion trio25 (adaptation 1, lots a et d) : avec --agent, le seul tiers demandé reçoit l'unique angle du fichier, sans tirage.
  check("Fusion trio25 (adaptation 1) ROUGE→VERT : relire --agent codex --angles donne l'unique angle au seul tiers demandé, sans tirage (« direct ») ; l'autre tiers est NON_DEMANDE, ni lancé ni pourvu d'un angle ; un fichier de 2 angles est refusé avec --agent (1 attendu) avant tout lancement", () => {
    const UN = join(T, "angles-un.md");
    writeFileSync(UN, "## verifier — Vérifier les affirmations décisives\nMARQUEUR-VERIF : vérifie une à une les affirmations qui portent la conclusion, contre le dossier.\n");
    const c = nouveau("angles-agent"), r = relire(c, ["--angles", UN, "--agent", "codex"]);
    ok(r.code === 0 && r.j.verdict === "PASS" && r.j.agent_demande === "codex" && r.j.agents.antigravity.verdict === "NON_DEMANDE", `--angles avec --agent : exit ${r.code} ${r.brut.slice(0, 300)}`);
    const e = etatDe(c).angles;
    ok(e && e.tirage === "direct" && Object.keys(e.attribution).join() === "codex" && e.attribution.codex.id === "verifier" && e.attribution.codex.numero === 1, `attribution : ${JSON.stringify(e)}`);
    ok(marqueur(consigneRecue(c, "codex")) === "verifier" && angleRecu(c, "codex") === "verifier" && !appels(c.journal).some((l) => l.agent === "antigravity"), `consigne et angle du seul tiers : ${JSON.stringify(appels(c.journal).map((l) => [l.agent, l.angle]))}`);
    ok(r.j.angles && r.j.angles.tiers === 1 && r.j.angles.tirage === "direct" && !/verifier|MARQUEUR/.test(JSON.stringify(r.j)), `la sortie dit l'angle avant l'arbitrage : ${JSON.stringify(r.j.angles)}`);
    const deux = nouveau("angles-agent-deux"), rd = relire(deux, ["--angles", ANGLES, "--agent", "codex"]);
    ok(rd.code === 2 && /1 angle\(s\) attendu/.test(rd.j.message || "") && !appels(deux.journal).length && !existsSync(join(deux.travail, "trio-etat.json")), `2 angles avec --agent : exit ${rd.code} ${rd.j.message}`);
  });
}

// ——— trio25 (levier L2 de l'étude 20261222c du pilot, TF-3311, STR-3) : toute demande du porteur finit close ou abandonnée avec un motif ———
// Chaque cas a joué son rouge sur le code d'avant (a0909d6), où ni la commande abandonner, ni le refus des relectures ouvertes, ni les délais, ni les indicateurs neufs n'existent.
// Le faux lanceur n'écrit pas le journal des gestes : chaque cas y pose les lignes d'agent d'une demande, à la forme du vrai lanceur, dans un poste jetable.
{
  const J = 86400000, maintenant = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const posteJetable = (nom) => { const d = join(T, `poste-${nom}`); mkdirSync(d, { recursive: true }); return d; };
  const lignes = (d, f) => { const p = join(d, f); return existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; };
  const ajouter = (d, f, ...ls) => writeFileSync(join(d, f), (existsSync(join(d, f)) ? readFileSync(join(d, f), "utf8") : "") + ls.map((l) => JSON.stringify(l)).join("\n") + "\n");
  // Une ligne d'agent du journal des gestes (T14, V25, objet), lancée il y a `ilYa` jours ; une ligne de clôture et une d'abandon du journal d'arbitrage.
  const geste = (demande, { objet = "porteur", geste: g = "relire", agent = "codex", verdict = "PASS", ilYa = 1, duree = 120 } = {}) => ({ ts: iso(maintenant - ilYa * J), geste: g, agent, modele: "faux", effort: null, duree_s: duree,
    verdict, statut: "ok", extraits: null, fichiers_ecrits: 0, version_skill: "1.24.0", delai_s: 400, taille_entree_ko: 1, nb_fichiers: 1, essai: 1, demande, objet });
  const cloture = (demande, { objet = "porteur", ilYa = 1, plus = {} } = {}) => ({ ts: iso(maintenant - ilYa * J), geste: "relire", version_skill: "1.24.0", demande, objet, groupes: 1, retenus: 1, ecartes: 0, graves_ecartes: 0,
    vu_par: { 1: 1, 2: 0, 3: 0 }, retenus_par_gravite: {}, annexe: { groupes: 0, retenus: 0 }, par_membre: { claude: { vus: 1, retenus: 1, ecartes: 0, seuls: 1, seuls_retenus: 1, annexe: 0, annexe_retenus: 0 } },
    tiers: { groupes: 0, retenus: 0, ecartes: 0, graves: 0, graves_ecartes: 0 }, tiers_seuls: { groupes: 0, retenus: 0 }, ...plus });
  const abandon = (demande, motif, { objet = "porteur", ilYa = 1, note = null } = {}) => ({ ts: iso(maintenant - ilYa * J), type: "abandon", geste: "relire", version_skill: "1.24.0", demande, objet, motif, note });
  const REP = join(T, "reponse-trio25.json");
  writeFileSync(REP, JSON.stringify({ propositions: [{ titre: "Le document ne dit pas son lecteur", gravite: "majeur", fichier: "doc.md", ligne: 1, extrait: "# Document" }] }));
  const jetonsDe = (commande) => { const i = commande.indexOf("node "); return [...commande.slice(i + 5).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2])); };
  // Le remède d'un refus se joue tel que trio.mjs le rend (TF-1013), l'emplacement du motif remplacé par un motif fermé.
  const jouer = (commande, env, motif = "demande_doublon") => { const t = jetonsDe(commande.replace(/<[^<>]*\|[^<>]*>/, motif)); return lancer(t[0], t.slice(1), env); };
  // Fusion trio25 (adaptation 3, lots b et e) : l'arbitrage complet d'une demande réelle comprend l'avis de l'arbitre neuf quand un groupe est grave ou majeur. La session
  // l'enregistre là où trio.mjs clore le lit (<travail>/avis-arbitre.md), chaque groupe soumis « fondé » sur une citation exacte du document, et chaque groupe retenu porte
  // sa preuve : la commande clore que rend le refus se joue alors telle quelle (TF-1013).
  const PREUVE_AVIS = { fichier: "doc.md", ligne: 3, extrait: "ligne trois du document" };
  const arbitrerTout = (r) => {
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8")), x = r.j.arbitrer.arbitre || {};
    if (x.du) {
      const empreinte = (/`([0-9a-f]{16})`/.exec(readFileSync(x.consigne, "utf8")) || [])[1];
      writeFileSync(x.avis, `Provenance : arbitre neuf (relecteur), aucune hypothèse non résolue.\n\n\`\`\`json\n${JSON.stringify({ confrontation: empreinte, groupes: x.groupes.map((n) => ({ n, jugement: "fondé", preuve: PREUVE_AVIS })) }, null, 1)}\n\`\`\`\n`);
    }
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", preuve: "doc.md:3 relu : la ligne porte bien ce défaut" })) }));
  };

  check("C4 (STR-3) ROUGE→VERT : une demande neuve du porteur est refusée (code 2) tant qu'une relecture du porteur au retour arbitrable, lancée depuis moins de 7 jours, n'est ni close ni abandonnée ; le refus nomme chaque relecture ouverte (demande, date, geste, dossier de travail) avec ses 2 commandes, et rien ne part chez un tiers ; challenge, banc et recette passent, Claude seul et le journal coupé aussi", () => {
    const d = posteJetable("c4-refus"), env = { FORGE_UTILISATEUR_DIR: d };
    // p1 bloque. p2 sans retour arbitrable, p3 de 8 jours, p4 close, p5 abandonnée, c1 d'un challenge, k1 une conception : aucun ne bloque.
    ajouter(d, "agents-tiers-journal.jsonl", geste("p1a1b1c1d1e1", { ilYa: 2 }), geste("p1a1b1c1d1e1", { agent: "antigravity", verdict: "FAIL", ilYa: 2 }),
      geste("p2a2b2c2d2e2", { verdict: "REFUS" }), geste("p2a2b2c2d2e2", { agent: "antigravity", verdict: "REFUS" }), geste("p3a3b3c3d3e3", { ilYa: 8 }),
      geste("p4a4b4c4d4e4"), geste("p5a5b5c5d5e5"), geste("c1a1b1c1d1e1", { objet: "challenge" }), geste("k1a1b1c1d1e1", { geste: "concevoir" }));
    ajouter(d, "agents-tiers-arbitrage.jsonl", cloture("p4a4b4c4d4e4"), abandon("p5a5b5c5d5e5", "retours_inexploitables"));
    // Le dossier de travail de p1 se lit au fichier des demandes, que trio.mjs écrit au lancement d'une demande du porteur.
    const dossierP1 = join(T, "c4-travail-p1"); mkdirSync(dossierP1, { recursive: true });
    writeFileSync(join(dossierP1, "trio-etat.json"), JSON.stringify({ version: 2, demande: "p1a1b1c1d1e1", objet: "porteur", signature: { geste: "relire" }, taches: {} }));
    ajouter(d, "agents-tiers-demandes.jsonl", { ts: iso(maintenant - 2 * J), demande: "p1a1b1c1d1e1", geste: "relire", objet: "porteur", travail: dossierP1 });
    const c = nouveau("c4-refus");
    const r = relire(c, ["--objet", "porteur"], env);
    const o = r.j.ouvertes || [];
    ok(r.code === 2 && r.j.verdict === "REFUS" && o.length === 1 && o[0].demande === "p1a1b1c1d1e1" && o[0].geste === "relire" && o[0].travail === dossierP1 && o[0].lancee_le === iso(maintenant - 2 * J - 120000),
      `refus : exit ${r.code} ${r.brut.slice(0, 400)}`);
    ok(/p1a1b1c1d1e1/.test(r.j.message || "") && /7 jours/.test(r.j.message || "") && !/p2a2|p3a3|p4a4|p5a5|c1a1|k1a1/.test(r.brut), `message : ${r.j.message}`);
    ok(o[0].commandes && o[0].commandes.clore === `node "${TRIO}" clore --travail "${dossierP1}"` && o[0].commandes.abandonner.startsWith(`node "${TRIO}" abandonner --travail "${dossierP1}" --motif <`), `commandes : ${JSON.stringify(o[0].commandes)}`);
    ok(!appels(c.journal).length && !existsSync(c.travail), `rien ne doit partir ni se créer : ${JSON.stringify(appels(c.journal))}`);
    for (const x of ["challenge", "banc", "recette"]) { const k = relire(nouveau(`c4-${x}`), ["--objet", x], env); ok(k.code === 0 && k.j.verdict === "PASS", `objet ${x} : exit ${k.code} ${k.brut.slice(0, 200)}`); }
    const seul = relire(nouveau("c4-claude-seul"), ["--objet", "porteur"], { ...env, FAUX_DISPONIBLES: "" });
    ok(seul.code === 0 && seul.j.verdict === "CLAUDE_SEUL", `Claude seul (C-3) : exit ${seul.code} ${seul.brut.slice(0, 200)}`);
    const coupe = relire(nouveau("c4-journal-coupe"), ["--objet", "porteur"], { ...env, AGENT_TIERS_JOURNAL: "0" });
    ok(coupe.code === 0 && coupe.j.verdict === "PASS", `journal coupé : exit ${coupe.code} ${coupe.brut.slice(0, 200)}`);
  });
  // Fusion trio25 (adaptation 8, lots b et c) : les tirages du banc (objet banc) ne se closent jamais ; ils ne doivent ni bloquer une demande du porteur, ni être bloqués.
  check("Fusion trio25 (adaptation 8) ROUGE→VERT : un tirage du banc n'est ni bloqué ni bloquant : 2 relectures du banc au retour arbitrable, récentes et jamais closes, laissent partir une demande neuve du porteur, et le bilan du porteur ne les compte pas ouvertes ; un tirage du banc part pendant qu'une relecture du porteur est ouverte", () => {
    const d = posteJetable("a8-banc"), env = { FORGE_UTILISATEUR_DIR: d };
    ajouter(d, "agents-tiers-journal.jsonl", geste("b8a8b8c8d8e8", { objet: "banc", ilYa: 1 }), geste("b8a8b8c8d8e8", { objet: "banc", agent: "antigravity", ilYa: 1 }), geste("b9a9b9c9d9e9", { objet: "banc", ilYa: 0 }));
    const porteur = relire(nouveau("a8-porteur"), ["--objet", "porteur"], env);
    ok(porteur.code === 0 && porteur.j.verdict === "PASS" && !porteur.j.ouvertes, `le banc bloque une demande du porteur : exit ${porteur.code} ${porteur.brut.slice(0, 300)}`);
    const b = lancer(TRIO, ["bilan", "--objet", "porteur"], env), S = ((b.j.strategies || {})["STR-3"] || {}).ni_close_ni_abandonnee || {};
    ok(b.code === 0 && Array.isArray(S.ouvertes) && !S.ouvertes.some((x) => /^b[89]a/.test(x.demande)), `bilan du porteur : ${JSON.stringify(S)}`);
    ajouter(d, "agents-tiers-journal.jsonl", geste("p8a8b8c8d8e8", { ilYa: 1 }));
    const bloquee = relire(nouveau("a8-porteur-2"), ["--objet", "porteur"], env);
    ok(bloquee.code === 2 && (bloquee.j.ouvertes || []).map((x) => x.demande).join() === "p8a8b8c8d8e8", `la relecture ouverte du porteur doit bloquer, seule : exit ${bloquee.code} ${bloquee.brut.slice(0, 300)}`);
    const tirage = relire(nouveau("a8-tirage"), ["--objet", "banc"], env);
    ok(tirage.code === 0 && tirage.j.verdict === "PASS", `un tirage du banc est bloqué : exit ${tirage.code} ${tirage.brut.slice(0, 300)}`);
  });
  check("C4 (STR-3) ROUGE→VERT, le remède joué : la commande clore que rend le refus clôt la relecture ouverte et la demande suivante part ; la commande abandonner aussi ; un dossier de travail perdu rend abandonner --demande, qui débloque de même ; une reprise n'est pas une demande neuve", () => {
    const d = posteJetable("c4-remede"), env = { FORGE_UTILISATEUR_DIR: d };
    const premiere = nouveau("c4-remede-1");
    const r1 = relire(premiere, ["--objet", "porteur", "--reponse-claude", REP], env);
    ok(r1.code === 0 && r1.j.verdict === "PASS" && r1.j.arbitrer && r1.j.arbitrer.tableau, `1re relecture : exit ${r1.code} ${r1.brut.slice(0, 300)}`);
    const dem1 = etatTrio(premiere).demande;
    ok(lignes(d, "agents-tiers-demandes.jsonl").some((l) => l.demande === dem1 && l.travail === premiere.travail && l.objet === "porteur" && l.geste === "relire"), `fichier des demandes : ${JSON.stringify(lignes(d, "agents-tiers-demandes.jsonl"))}`);
    ajouter(d, "agents-tiers-journal.jsonl", geste(dem1, { ilYa: 0 }), geste(dem1, { agent: "antigravity", ilYa: 0 }));
    const r2 = relire(nouveau("c4-remede-2"), ["--objet", "porteur"], env);
    const o2 = (r2.j.ouvertes || [])[0] || {};
    ok(r2.code === 2 && o2.demande === dem1 && o2.travail === premiere.travail, `refus : exit ${r2.code} ${r2.brut.slice(0, 300)}`);
    ok(relire(premiere, ["--objet", "porteur", "--reponse-claude", REP, "--reprendre"], env).code === 0, "la reprise de la relecture ouverte est refusée comme une demande neuve");
    arbitrerTout(r1);
    const k = jouer(o2.commandes.clore, env);
    ok(k.code === 0 && k.j.verdict === "PASS" && k.j.ligne.demande === dem1, `clore du refus : exit ${k.code} ${k.brut.slice(0, 300)}`);
    const deuxieme = nouveau("c4-remede-3");
    ok(relire(deuxieme, ["--objet", "porteur"], env).code === 0, "après clore, la demande suivante est encore refusée");
    const dem2 = etatTrio(deuxieme).demande;
    ajouter(d, "agents-tiers-journal.jsonl", geste(dem2, { ilYa: 0 }));
    const r4 = relire(nouveau("c4-remede-4"), ["--objet", "porteur"], env);
    const o4 = (r4.j.ouvertes || [])[0] || {};
    ok(r4.code === 2 && o4.demande === dem2, `refus : exit ${r4.code} ${r4.brut.slice(0, 300)}`);
    const a = jouer(o4.commandes.abandonner, env);
    ok(a.code === 0 && a.j.verdict === "PASS" && a.j.ligne.type === "abandon" && a.j.ligne.motif === "demande_doublon" && a.j.ligne.demande === dem2, `abandonner du refus : exit ${a.code} ${a.brut.slice(0, 300)}`);
    const troisieme = nouveau("c4-remede-5");
    ok(relire(troisieme, ["--objet", "porteur"], env).code === 0, "après abandonner, la demande suivante est encore refusée");
    const dem3 = etatTrio(troisieme).demande;
    ajouter(d, "agents-tiers-journal.jsonl", geste(dem3, { ilYa: 0 }));
    rmSync(troisieme.travail, { recursive: true, force: true });
    const r6 = relire(nouveau("c4-remede-6"), ["--objet", "porteur"], env);
    const o6 = (r6.j.ouvertes || [])[0] || {};
    ok(r6.code === 2 && o6.demande === dem3 && o6.travail === null && (o6.commandes || {}).abandonner.startsWith(`node "${TRIO}" abandonner --demande ${dem3} --motif <`) && /<dossier/.test(o6.commandes.clore || ""), `dossier perdu : ${r6.brut.slice(0, 400)}`);
    ok(jouer(o6.commandes.abandonner, env, "livrable_abandonne").code === 0 && relire(nouveau("c4-remede-7"), ["--objet", "porteur"], env).code === 0, "abandonner --demande ne débloque pas la demande suivante");
  });
  check("C5 (STR-3) ROUGE→VERT : trio.mjs abandonner écrit une ligne type abandon (demande, objet, motif fermé, note) au journal d'arbitrage, sans chemin, et garde l'abandon dans trio-etat.json ; le même abandon rejoué ne double pas la ligne ; refusé (code 2, rien d'écrit) sans motif fermé, autre sans note, une note courte ou qui porte un chemin, --travail et --demande ensemble ou aucun, une demande inconnue, une conception, une demande close, ou déjà abandonnée d'un autre motif", () => {
    const d = posteJetable("c5"), env = { FORGE_UTILISATEUR_DIR: d };
    const ab = (args, plus = {}) => lancer(TRIO, ["abandonner", ...args], { ...env, ...plus });
    const journal = () => lignes(d, "agents-tiers-arbitrage.jsonl");
    const c = nouveau("c5-relire");
    ok(relire(c, ["--objet", "porteur"], env).code === 0, "relecture de départ en échec");
    const dem = etatTrio(c).demande;
    const refus = {
      "sans motif": [["--travail", c.travail], /--motif/], "motif inconnu": [["--travail", c.travail, "--motif", "lassitude"], /--motif/],
      "autre sans note": [["--travail", c.travail, "--motif", "autre"], /--note/], "note trop courte": [["--travail", c.travail, "--motif", "autre", "--note", "bof"], /--note/],
      "note avec un chemin": [["--travail", c.travail, "--motif", "autre", "--note", "voir C:\\Users\\x\\notes.md pour le détail"], /chemin/],
      "--travail et --demande": [["--travail", c.travail, "--demande", dem, "--motif", "demande_doublon"], /l'un ou l'autre/],
      "ni l'un ni l'autre": [["--motif", "demande_doublon"], /--travail/], "demande inconnue": [["--demande", "ffffffffffff", "--motif", "demande_doublon"], /journal des gestes/],
      "option inconnue": [["--travail", c.travail, "--motif", "demande_doublon", "--json", "x"], /option inconnue/] };
    for (const [nom, [args, cause]] of Object.entries(refus)) { const x = ab(args); ok(x.code === 2 && x.j.verdict === "REFUS" && cause.test(x.j.message || ""), `${nom} : exit ${x.code} ${x.brut.slice(0, 250)}`); }
    ok(!journal().length && !etatTrio(c).abandon, "un refus a écrit au journal ou dans l'état");
    const NOTE = "le porteur a changé de livrable en cours de route";
    const bon = ab(["--travail", c.travail, "--motif", "autre", "--note", NOTE]);
    const l = bon.j.ligne || {};
    ok(bon.code === 0 && bon.j.verdict === "PASS" && bon.j.geste === "abandonner" && l.type === "abandon" && l.geste === "relire" && l.demande === dem && l.objet === "porteur" && l.motif === "autre" && l.note === NOTE && journal().length === 1,
      `abandon : exit ${bon.code} ${bon.brut.slice(0, 300)}`);
    const e = etatTrio(c).abandon || {};
    ok(e.motif === "autre" && e.note === NOTE && e.ligne_ts === l.ts && e.journal === "écrit" && !/[A-Za-z]:[\\/]/.test(readFileSync(join(d, "agents-tiers-arbitrage.jsonl"), "utf8")), `état : ${JSON.stringify(etatTrio(c).abandon)}`);
    const encore = ab(["--travail", c.travail, "--motif", "autre", "--note", NOTE]);
    ok(encore.code === 0 && encore.j.deja_abandonnee === true && encore.j.ligne.ts === l.ts && journal().length === 1, `rejoué : exit ${encore.code} ${encore.brut.slice(0, 200)}`);
    const autre = ab(["--travail", c.travail, "--motif", "demande_doublon"]);
    ok(autre.code === 2 && /déjà abandonnée/.test(autre.j.message || "") && journal().length === 1, `autre motif : exit ${autre.code} ${autre.brut.slice(0, 200)}`);
    // Une demande close ne s'abandonne ni par son dossier ni par son identifiant ; une conception ne s'abandonne pas, elle se livre.
    const k = nouveau("c5-close");
    const rk = relire(k, ["--reponse-claude", REP], env);
    arbitrerTout(rk);
    ok(lancer(TRIO, ["clore", "--travail", k.travail], env).code === 0, "clôture de départ en échec");
    const demK = etatTrio(k).demande;
    ajouter(d, "agents-tiers-journal.jsonl", geste(demK, { objet: "recette", ilYa: 0 }));
    const n0 = journal().length;
    const closeT = ab(["--travail", k.travail, "--motif", "delai_depasse"]), closeD = ab(["--demande", demK, "--motif", "delai_depasse"]);
    ok(closeT.code === 2 && /close/.test(closeT.j.message || "") && closeD.code === 2 && /close/.test(closeD.j.message || "") && journal().length === n0, `demande close : ${closeT.brut.slice(0, 200)} ; ${closeD.brut.slice(0, 200)}`);
    const g = nouveau("c5-concevoir");
    ok(lancer(TRIO, ["concevoir", "--entree", E, "--consigne", C, "--travail", g.travail], env).code === 0, "conception de départ en échec");
    const cg = ab(["--travail", g.travail, "--motif", "livrable_abandonne"]);
    ok(cg.code === 2 && /relecture/.test(cg.j.message || "") && journal().length === n0, `conception : exit ${cg.code} ${cg.brut.slice(0, 200)}`);
    // --demande, quand le dossier est perdu : l'objet se lit au journal des gestes, et aucun état n'est écrit.
    ajouter(d, "agents-tiers-journal.jsonl", geste("d5a5b5c5d5e5", { objet: "challenge", ilYa: 0 }));
    const parId = ab(["--demande", "d5a5b5c5d5e5", "--motif", "retours_inexploitables"]);
    ok(parId.code === 0 && parId.j.ligne.objet === "challenge" && parId.j.ligne.demande === "d5a5b5c5d5e5" && parId.j.ligne.note === null && !("travail" in parId.j) && journal().length === n0 + 1, `--demande : exit ${parId.code} ${parId.brut.slice(0, 300)}`);
  });
  check("C5 (STR-3) ROUGE→VERT : un journal d'arbitrage inaccessible rend FAIL (code 1) sans rien écrire, ni au journal ni dans l'état ; journal coupé (AGENT_TIERS_JOURNAL=0), PASS, journal nul, et l'état seul garde l'abandon", () => {
    const d = posteJetable("c5-journal"), env = { FORGE_UTILISATEUR_DIR: d };
    const c = nouveau("c5-journal");
    ok(relire(c, [], env).code === 0, "relecture de départ en échec");
    const fichier = join(T, "c5-pas-un-dossier"); writeFileSync(fichier, "x");
    const ko = lancer(TRIO, ["abandonner", "--travail", c.travail, "--motif", "delai_depasse"], { FORGE_UTILISATEUR_DIR: fichier });
    ok(ko.code === 1 && ko.j.verdict === "FAIL" && /inaccessible/.test(ko.j.message || "") && !etatTrio(c).abandon, `inaccessible : exit ${ko.code} ${ko.brut.slice(0, 300)}`);
    const coupe = lancer(TRIO, ["abandonner", "--travail", c.travail, "--motif", "delai_depasse"], { ...env, AGENT_TIERS_JOURNAL: "0" });
    ok(coupe.code === 0 && coupe.j.journal === null && (etatTrio(c).abandon || {}).journal === "coupé" && !lignes(d, "agents-tiers-arbitrage.jsonl").length, `coupé : exit ${coupe.code} ${coupe.brut.slice(0, 300)}`);
  });
  check("C6 (STR-3) ROUGE→VERT : le bilan compte les abandons par motif, à part des clôtures : cloture ne compte pas un abandon, abandon dit la part des relectures abandonnées, ni_close_ni_abandonnee celles de 7 jours ou plus sans l'un ni l'autre, et liste les ouvertes ; une clôture après un abandon l'emporte ; les 4 sorts font le compte des relectures au retour arbitrable ; confronter.mjs --bilan compte les abandons à part des lignes ignorées", () => {
    const d = posteJetable("c6");
    ajouter(d, "agents-tiers-journal.jsonl", ...["b1", "b2", "b3", "b4", "b5", "b6"].map((x) => geste(`${x}a1b1c1d1e1`, { ilYa: x === "b5" ? 9 : 2 })), geste("b7a1b1c1d1e1", { verdict: "REFUS" }), geste("b8a1b1c1d1e1", { objet: "recette" }));
    ajouter(d, "agents-tiers-arbitrage.jsonl", cloture("b1a1b1c1d1e1"), abandon("b2a1b1c1d1e1", "demande_doublon"), abandon("b3a1b1c1d1e1", "autre", { note: "le livrable a changé de main" }),
      abandon("b6a1b1c1d1e1", "delai_depasse", { ilYa: 2 }), cloture("b6a1b1c1d1e1"), abandon("b8a1b1c1d1e1", "demande_doublon", { objet: "recette" }));
    const b = lancer(TRIO, ["bilan", "--objet", "porteur"], { FORGE_UTILISATEUR_DIR: d });
    const S = (b.j.strategies || {})["STR-3"] || {};
    const v = (i) => (S[i] ? [S[i].numerateur, S[i].denominateur, S[i].valeur].join("/") : "absent");
    ok(b.code === 0 && v("cloture") === "2/6/0.33" && v("abandon") === "2/6/0.33" && v("ni_close_ni_abandonnee") === "1/6/0.17", `cloture ${v("cloture")}, abandon ${v("abandon")}, ni_close_ni_abandonnee ${v("ni_close_ni_abandonnee")}`);
    ok(JSON.stringify((S.abandon || {}).par_motif) === JSON.stringify({ demande_doublon: 1, autre: 1 }), `par motif : ${JSON.stringify(S.abandon)}`);
    const ouvertes = (S.ni_close_ni_abandonnee || {}).ouvertes || [];
    ok(ouvertes.length === 1 && ouvertes[0].demande === "b4a1b1c1d1e1" && S.ni_close_ni_abandonnee.jours === 7, `ouvertes : ${JSON.stringify(S.ni_close_ni_abandonnee)}`);
    ok(S.cloture.numerateur + S.abandon.numerateur + S.ni_close_ni_abandonnee.numerateur + ouvertes.length === S.cloture.denominateur, "les 4 sorts ne font pas le compte des relectures au retour arbitrable");
    const r = lancer(TRIO, ["bilan", "--objet", "recette"], { FORGE_UTILISATEUR_DIR: d }), R = ((r.j.strategies || {})["STR-3"] || {}).abandon || {};
    ok(r.code === 0 && R.numerateur === 1 && R.denominateur === 1 && JSON.stringify(R.par_motif) === JSON.stringify({ demande_doublon: 1 }), `recette : ${JSON.stringify(R)}`);
    const brut = lancer(CONFRONTER, ["--bilan"], { FORGE_UTILISATEUR_DIR: d });
    ok(brut.code === 0 && brut.j.abandons === 4 && brut.j.ignorees === 0 && brut.j.lignes === 2, `confronter --bilan : ${brut.brut.slice(0, 300)}`);
  });
  check("C8 (STR-3) ROUGE→VERT : clore écrit au journal la durée de l'arbitrage (du retour des tiers à la clôture) et le délai de clôture (du lancement à la clôture), livrer le délai de correction (de la clôture à la livraison) ; la commande de secours de cloture passe les 2 heures ; le bilan en rend les médianes sous STR-3, sur les seules lignes qui les portent", () => {
    const d = posteJetable("c8"), env = { FORGE_UTILISATEUR_DIR: d };
    const c = nouveau("c8");
    const r = relire(c, ["--reponse-claude", REP], env);
    ok(r.code === 0 && r.j.arbitrer && r.j.arbitrer.tableau, `relire : exit ${r.code} ${r.brut.slice(0, 200)}`);
    const t = jetonsDe((r.j.cloture || {}).commande || ""), e0 = etatTrio(c);
    const retour = Object.values(e0.taches).map((x) => x.fin).sort().pop();
    ok(t.includes("--lance-le") && t[t.indexOf("--lance-le") + 1] === e0.debut && t.includes("--retour-le") && t[t.indexOf("--retour-le") + 1] === retour, `commande de secours : ${t.join(" ")}`);
    // Le lancement 1 heure plus tôt, le retour des tiers 30 minutes plus tôt, la clôture 10 minutes avant la livraison : chaque délai se vérifie à la minute.
    const e = etatTrio(c); e.debut = iso(Date.now() - 3600000); for (const x of Object.values(e.taches)) x.fin = iso(Date.now() - 1800000);
    writeFileSync(join(c.travail, "trio-etat.json"), JSON.stringify(e, null, 1));
    arbitrerTout(r);
    const k = lancer(TRIO, ["clore", "--travail", c.travail], env), l = k.j.ligne || {};
    const proche = (x, cible) => Number.isInteger(x) && Math.abs(x - cible) <= 60;
    ok(k.code === 0 && proche(l.delai_cloture_s, 3600) && proche(l.duree_arbitrage_s, 1800), `clore : exit ${k.code} delai_cloture_s ${l.delai_cloture_s}, duree_arbitrage_s ${l.duree_arbitrage_s}`);
    const ecrite = lignes(d, "agents-tiers-arbitrage.jsonl").pop() || {};
    ok(ecrite.delai_cloture_s === l.delai_cloture_s && ecrite.duree_arbitrage_s === l.duree_arbitrage_s, `journal : ${JSON.stringify(ecrite).slice(0, 300)}`);
    const e2 = etatTrio(c); e2.cloture.ligne_ts = iso(Date.now() - 600000); writeFileSync(join(c.travail, "trio-etat.json"), JSON.stringify(e2, null, 1));
    const lv = lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "oracle-synthese", "--verdict", "PASS"], env);
    ok(lv.code === 0 && proche((lv.j.ligne || {}).delai_correction_s, 600) && (lignes(d, "agents-tiers-arbitrage.jsonl").pop() || {}).delai_correction_s === lv.j.ligne.delai_correction_s, `livrer : exit ${lv.code} ${lv.brut.slice(0, 300)}`);
    // Les médianes : une clôture d'avant trio25 (m4) ne porte aucun délai et ne compte pas ; une durée nulle (m3) non plus.
    const b0 = posteJetable("c8-bilan");
    const livre = (demande, delai) => ({ ts: iso(maintenant - J), type: "livraison", geste: "relire", version_skill: "1.24.0", demande, objet: "porteur", oracle: "oracle-synthese", verdict: "PASS", appliques: 1, appliques_tiers: 1, appliques_seuls_tiers: 0, delai_correction_s: delai });
    ajouter(b0, "agents-tiers-arbitrage.jsonl", cloture("m1a1b1c1d1e1", { plus: { delai_cloture_s: 100, duree_arbitrage_s: 50 } }), cloture("m2a1b1c1d1e1", { plus: { delai_cloture_s: 900, duree_arbitrage_s: 70 } }),
      cloture("m3a1b1c1d1e1", { plus: { delai_cloture_s: 300, duree_arbitrage_s: null } }), cloture("m4a1b1c1d1e1"), livre("m1a1b1c1d1e1", 30), livre("m2a1b1c1d1e1", 150));
    const b = lancer(TRIO, ["bilan", "--objet", "porteur"], { FORGE_UTILISATEUR_DIR: b0 }), S = (b.j.strategies || {})["STR-3"] || {};
    const m = (i) => (S[i] ? `${S[i].denominateur}/${S[i].valeur}` : "absent");
    ok(b.code === 0 && m("delai_cloture_median_s") === "3/300" && m("duree_arbitrage_mediane_s") === "2/60" && m("delai_correction_median_s") === "2/90",
      `médianes : delai_cloture_median_s ${m("delai_cloture_median_s")}, duree_arbitrage_mediane_s ${m("duree_arbitrage_mediane_s")}, delai_correction_median_s ${m("delai_correction_median_s")}`);
  });
}

// ——— TF-3451 (STR-4, décision du porteur du 24/12/2026) : un constat ne s'écarte que démenti ; trio.mjs dit la règle, liste les réserves à la clôture et les compte au bilan ———
// Chacun de ces cas est rouge sur la version 1.26.1, qui ne lisait ni motif ni réserve.
{
  const SANS_ARBITRE_D = ["--sans-arbitre", "cas de recette de la règle du démenti : la dérogation dite"];
  const REP_D = join(T, "reponse-dementi.json");
  writeFileSync(REP_D, JSON.stringify({ propositions: [{ titre: "Le document ne dit pas son lecteur", gravite: "majeur", fichier: "doc.md", ligne: 1, extrait: "# Document" }] }));
  const PREUVE_D = "doc.md:3 relu : la ligne porte bien ce défaut";
  const PHRASE_D = "Un constat ne s'écarte que si la source relue le dément";
  check("TF-3451 ROUGE→VERT : la consigne d'arbitrage du parcours (arbitrer.consigne de trio.mjs relire) dit la règle du démenti, dans les mots du tableau d'arbitrage", () => {
    const r = relire(nouveau("dementi-consigne"), ["--reponse-claude", REP_D]);
    const x = r.j.arbitrer || {}, tableau = x.tableau && existsSync(x.tableau) ? readFileSync(x.tableau, "utf8") : "";
    ok(r.code === 0 && x.verdict === "PASS" && (x.consigne || "").includes(PHRASE_D) && /`hors_consigne`/.test(x.consigne || "") && /`reserve`/.test(x.consigne || "") && tableau.includes(PHRASE_D), `consigne : ${(x.consigne || r.brut).slice(0, 400)}`);
  });
  check("TF-3451 ROUGE→VERT : trio.mjs clore liste à part les groupes retenus sous réserve (groupes_sous_reserve, avec leur réserve et leurs sources), que trio-etat.json garde, et la ligne les compte ; livrer accepte un groupe sous réserve parmi les appliqués sans l'y attendre", () => {
    const c = nouveau("dementi-clore");
    const r = relire(c, ["--reponse-claude", REP_D]);
    const conf = JSON.parse(readFileSync(r.j.arbitrer.confrontation, "utf8"));
    const RES = "les faits tiennent à la source ; la gravité du constat se discute";
    const [g1, g2] = conf.constats;
    writeFileSync(r.j.arbitrer.fichier_arbitrage, JSON.stringify({ groupes: conf.constats.map((g) => ({ n: g.n, decision: "retenu", preuve: PREUVE_D, ...(g === g1 ? { reserve: RES } : {}) })) }));
    const k = lancer(TRIO, ["clore", "--travail", c.travail, ...SANS_ARBITRE_D]);
    const sr = k.j.groupes_sous_reserve;
    ok(k.code === 0 && Array.isArray(sr) && sr.length === 1 && sr[0].n === g1.n && sr[0].reserve === RES && Array.isArray(sr[0].sources) && sr[0].sources.length > 0 && (k.j.ligne || {}).reserves === 1,
      `clore : exit ${k.code} ${JSON.stringify(sr)} ${k.brut.slice(0, 300)}`);
    ok((etatTrio(c).cloture.groupes_retenus || []).some((g) => g.n === g1.n && g.reserve === RES), "trio-etat.json ne garde pas la réserve du groupe retenu");
    ok(/sous réserve/.test((k.j.livraison || {}).consigne || ""), `consigne de livraison : ${(k.j.livraison || {}).consigne}`);
    const livrer = (plus) => lancer(TRIO, ["livrer", "--travail", c.travail, "--oracle", "oracle-synthese", "--verdict", "PASS", ...plus]);
    const avec = livrer(["--appliques", String(g1.n)]), sans = livrer(["--appliques", String(g2.n)]);
    ok(avec.code === 0 && avec.j.ligne.appliques === 1 && sans.code === 0 && sans.j.ligne.appliques === 1, `livrer : avec le groupe sous réserve, exit ${avec.code} ${avec.brut.slice(0, 200)} ; sans lui, exit ${sans.code} ${sans.brut.slice(0, 200)}`);
  });
  check("TF-3451 ROUGE→VERT : trio.mjs bilan rend sous STR-4 retenus_sous_reserve (sur les lignes qui portent reserves) et ecartes_par_motif ; une ligne d'avant, sans ces champs, se lit toujours et n'entre dans aucun de leurs dénominateurs (journaux.arbitrage_avant_reserves)", () => {
    const dir = join(T, "bilan-dementi"); mkdirSync(dir, { recursive: true });
    const ts = new Date(Date.now() - 3600000).toISOString();
    const ligne = (demande, plus) => ({ ts, geste: "relire", version_skill: "1.27.0", demande, objet: "porteur", groupes: 6, retenus: 4, ecartes: 2, graves_ecartes: 0, vu_par: { 1: 6, 2: 0, 3: 0 },
      retenus_par_gravite: {}, annexe: { groupes: 0, retenus: 0 }, par_membre: { claude: { vus: 6, retenus: 4, ecartes: 2, seuls: 6, seuls_retenus: 4 } },
      tiers: { groupes: 0, retenus: 0, ecartes: 0, graves: 0, graves_ecartes: 0 }, tiers_seuls: { groupes: 0, retenus: 0 }, ...plus });
    writeFileSync(join(dir, "agents-tiers-arbitrage.jsonl"), [
      ligne("a1b1c1d1e1f1", { version_skill: "1.26.1" }),
      ligne("a2b2c2d2e2f2", { ecartes_par_motif: { dementi: 1, hors_consigne: 1 }, reserves: 1, tiers_reserves: 0 }),
      ligne("a3b3c3d3e3f3", { retenus: 2, ecartes: 1, ecartes_par_motif: { dementi: 1, hors_consigne: 0 }, reserves: 1, tiers_reserves: 1 }),
    ].map((l) => JSON.stringify(l)).join("\n") + "\n");
    const b = lancer(TRIO, ["bilan", "--objet", "porteur"], { FORGE_UTILISATEUR_DIR: dir });
    const S = (b.j.strategies || {})["STR-4"] || {}, rr = S.retenus_sous_reserve || {}, em = S.ecartes_par_motif || {};
    ok(b.code === 0 && (b.j.journaux || {}).arbitrage === 3 && b.j.journaux.arbitrage_avant_reserves === 1, `journaux : exit ${b.code} ${JSON.stringify(b.j.journaux || b.brut.slice(0, 300))}`);
    ok(rr.numerateur === 2 && rr.denominateur === 6 && rr.valeur === 0.33 && typeof rr.source === "string" && rr.source, `retenus_sous_reserve : ${JSON.stringify(rr)}`);
    ok(em.denominateur === 3 && JSON.stringify(em.valeur) === JSON.stringify({ dementi: 2, hors_consigne: 1 }) && typeof em.source === "string" && em.source, `ecartes_par_motif : ${JSON.stringify(em)}`);
    ok(S.ecart_claude && S.ecart_claude.denominateur === 18, `la ligne d'avant ne se lit plus : ecart_claude ${JSON.stringify(S.ecart_claude)}`);
    const avant = join(T, "bilan-dementi-avant"); mkdirSync(avant, { recursive: true });
    writeFileSync(join(avant, "agents-tiers-arbitrage.jsonl"), JSON.stringify(ligne("a4b4c4d4e4f4", { version_skill: "1.26.1" })) + "\n");
    const v = lancer(TRIO, ["bilan"], { FORGE_UTILISATEUR_DIR: avant }), V = (v.j.strategies || {})["STR-4"] || {};
    ok(v.code === 0 && V.retenus_sous_reserve && V.retenus_sous_reserve.valeur === null && /règle du démenti/.test(V.retenus_sous_reserve.motif || "") && V.ecartes_par_motif && V.ecartes_par_motif.valeur === null && typeof V.ecartes_par_motif.motif === "string",
      `journal d'avant seul : ${JSON.stringify(V).slice(0, 400)}`);
  });
}

rmSync(T, { recursive: true, force: true });
console.log(`trio-d :${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
