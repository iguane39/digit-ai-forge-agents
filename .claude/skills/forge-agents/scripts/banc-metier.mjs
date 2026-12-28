#!/usr/bin/env node
// banc-metier — rejoue un jeu de cas métier FIGÉ sur plusieurs configurations et rend l'écart
// mesuré avec son coût (TF-3507 du pilot, décision D-345 (a) du 28/12/2026).
//
// Ce que le contrôle voisin ne fait pas : oracle-agent-evals.mjs juge UNE sortie déjà produite.
// Le banc produit les sorties : il pose la même question à chaque configuration (modèle, effort,
// consigne, outils, contexte métier fourni ou non), plusieurs fois, puis confie chaque réponse à
// oracle-agent-evals.mjs. Le juge n'est donc jamais l'exécutant : c'est du code, ou une instance
// séparée quand un critère n'est pas mécanique.
//
// Sans API tierce payante : l'exécutant est la ligne de commande `claude -p` du poste, sur
// l'abonnement, isolée par --safe-mode. Un modèle hors des familles Claude est refusé avant tout
// appel. Un shell ne se donne que borné à une commande nommée (champ `autorises`, règle BM-12).
// Contrat : references/banc-metier.md.
//
// Usage :
//   node banc-metier.mjs verifier <dossier-jeu>
//   node banc-metier.mjs jouer <dossier-jeu> --configurations <fichier.json> --passage <dossier>
//                              --plafond <appels> [--rejeux 3] [--parallele 1]
//   node banc-metier.mjs bilan <dossier-passage>
// Sorties : JSON sur la sortie standard, exit 0 (PASS) / 1 (FAIL) / 2 (SKIP ou refus motivé).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const JUGE = path.join(ICI, "oracle-agent-evals.mjs");
const FAMILLES_CLAUDE = ["haiku", "sonnet", "opus", "fable"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const MECANIQUES = ["EXISTS:", "CONTAINS:", "REGEX:"];
const REJEUX_DEFAUT = 3;
const DELAI_APPEL_MS = 600000;
// Une réponse se borne : sans outil, un modèle peut dérouler de faux appels d'outils sur plus de
// 100 000 jetons (mesuré le 28/12/2026, 350 s par appel). Au-delà du plafond la réponse est coupée,
// sa ligne finale manque et le cas échoue : c'est le verdict juste.
const SORTIE_MAX_JETONS = 8000;

function rendre(objet, code) {
  process.stdout.write(JSON.stringify(objet, null, 1) + "\n");
  process.exit(code);
}
function refus(regle, message) {
  rendre({ outil: "banc-metier", verdict: "SKIP", regle, message }, 2);
}
function lireJson(fichier) {
  return JSON.parse(fs.readFileSync(fichier, "utf8").replace(/^\uFEFF/, ""));
}
function sha(texte) {
  return createHash("sha256").update(texte).digest("hex");
}
function fichiersSous(dossier, prefixe = "") {
  const liste = [];
  for (const entree of fs.readdirSync(dossier, { withFileTypes: true })) {
    const relatif = prefixe ? `${prefixe}/${entree.name}` : entree.name;
    if (entree.isDirectory()) liste.push(...fichiersSous(path.join(dossier, entree.name), relatif));
    else liste.push(relatif);
  }
  return liste.sort();
}
function option(args, nom) {
  const i = args.indexOf(nom);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
}

// --- Le jeu : chaque cas trace à une source, l'empreinte fige le tout -------------------------
function chargerJeu(dossier) {
  const constats = [];
  const fichierJeu = path.join(dossier, "jeu.json");
  if (!fs.existsSync(fichierJeu)) return { constats: [{ regle: "BM-1", message: "jeu.json absent du dossier du jeu" }] };
  let jeu;
  try { jeu = lireJson(fichierJeu); }
  catch (e) { return { constats: [{ regle: "BM-1", message: `jeu.json illisible : ${e.message}` }] }; }
  for (const champ of ["id", "role", "fige_le", "format_reponse"])
    if (typeof jeu[champ] !== "string" || !jeu[champ].trim()) constats.push({ regle: "BM-1", message: `champ « ${champ} » absent du jeu` });
  if (!Array.isArray(jeu.cas) || jeu.cas.length === 0) constats.push({ regle: "BM-1", message: "le jeu ne porte aucun cas" });
  const matiere = path.join(dossier, "matiere");
  const fichiers = fs.existsSync(matiere) ? fichiersSous(matiere) : [];
  if (fichiers.length === 0) constats.push({ regle: "BM-2", message: "dossier matiere/ absent ou vide : le jeu n'a aucune source figée" });
  const vus = new Set();
  for (const cas of jeu.cas || []) {
    const nom = cas && cas.id ? cas.id : "(sans id)";
    if (!cas || typeof cas.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(cas.id)) constats.push({ regle: "BM-1", message: `cas ${nom} : id absent ou hors du motif a-z, 0-9, tiret` });
    else if (vus.has(cas.id)) constats.push({ regle: "BM-1", message: `cas ${nom} : id en double` });
    vus.add(nom);
    if (typeof cas.question !== "string" || !cas.question.trim()) constats.push({ regle: "BM-1", message: `cas ${nom} : question absente` });
    if (!Array.isArray(cas.criteres) || cas.criteres.length === 0 || cas.criteres.some((c) => typeof c !== "string" || !c.trim()))
      constats.push({ regle: "BM-1", message: `cas ${nom} : criteres absents ou vides` });
    // BM-3 : un cas sans source est refusé avant tout appel (critère d'acceptation 4).
    const source = cas.source || {};
    if (typeof source.fichier !== "string" || !source.fichier.trim() || typeof source.origine !== "string" || !source.origine.trim())
      constats.push({ regle: "BM-3", message: `cas ${nom} : source absente (source.fichier et source.origine obligatoires)` });
    else if (!fichiers.includes(source.fichier.replace(/\\/g, "/")))
      constats.push({ regle: "BM-3", message: `cas ${nom} : la source « ${source.fichier} » n'est pas dans matiere/` });
  }
  const parties = [`jeu.json\n${sha(fs.readFileSync(fichierJeu, "utf8").replace(/\r\n/g, "\n"))}`];
  for (const f of fichiers) parties.push(`matiere/${f}\n${sha(fs.readFileSync(path.join(matiere, f)))}`);
  return { jeu, matiere, fichiers, empreinte: sha(parties.join("\n")), constats };
}

// --- Les configurations : modèles Claude seuls, autorisés par écrit, un témoin privé de contexte
function chargerConfigurations(fichier) {
  const constats = [];
  let doc;
  try { doc = lireJson(fichier); }
  catch (e) { return { constats: [{ regle: "BM-4", message: `configurations illisibles : ${e.message}` }] }; }
  const liste = Array.isArray(doc.configurations) ? doc.configurations : [];
  if (liste.length < 2) constats.push({ regle: "BM-4", message: "2 configurations au moins" });
  const autorises = doc.autorisation && Array.isArray(doc.autorisation.modeles) ? doc.autorisation.modeles : null;
  if (!autorises || !doc.autorisation.par || !doc.autorisation.le)
    constats.push({ regle: "BM-6", message: "autorisation absente : dire qui autorise quels modèles à lire la matière, et quand (autorisation.modeles, .par, .le)" });
  if (typeof doc.seuil_ecart !== "number" || !(doc.seuil_ecart > 0) || !(doc.seuil_ecart < 1))
    constats.push({ regle: "BM-4", message: "seuil_ecart absent : une fraction entre 0 et 1, déclarée avant le rejeu" });
  const vus = new Set();
  for (const c of liste) {
    const nom = c && c.id ? c.id : "(sans id)";
    if (!c || typeof c.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(c.id) || vus.has(c.id)) constats.push({ regle: "BM-4", message: `configuration ${nom} : id absent, mal formé ou en double` });
    vus.add(nom);
    // BM-5 : un modèle hors des familles Claude rend un refus motivé, jamais un appel.
    if (!FAMILLES_CLAUDE.includes(c.modele))
      constats.push({ regle: "BM-5", message: `configuration ${nom} : modèle « ${c.modele} » hors des familles Claude (${FAMILLES_CLAUDE.join(", ")}). Le banc n'appelle aucun autre modèle : la règle du pilot écarte toute API tierce payante, et la décision D-345 (a) du 28/12/2026 garde cette voie fermée.` });
    else if (autorises && !autorises.includes(c.modele))
      constats.push({ regle: "BM-6", message: `configuration ${nom} : le modèle « ${c.modele} » n'est pas dans autorisation.modeles ; la matière ne part vers aucun modèle non autorisé` });
    if (c.effort != null && !EFFORTS.includes(c.effort)) constats.push({ regle: "BM-4", message: `configuration ${nom} : effort « ${c.effort} » inconnu` });
    if (typeof c.contexte !== "boolean") constats.push({ regle: "BM-4", message: `configuration ${nom} : contexte (true ou false) obligatoire` });
    if (!Array.isArray(c.outils)) constats.push({ regle: "BM-4", message: `configuration ${nom} : outils (liste, vide admise) obligatoire` });
    // BM-12 : un shell ne se donne que borné à une commande nommée, jamais entier.
    if (c.autorises != null && (!Array.isArray(c.autorises) || c.autorises.some((a) => typeof a !== "string" || !a.trim())))
      constats.push({ regle: "BM-4", message: `configuration ${nom} : autorises est une liste de règles d'autorisation d'outil` });
    else for (const a of c.autorises || [])
      if (/^(Bash|PowerShell)\s*(\(\s*\*?\s*\))?$/.test(a.trim()))
        constats.push({ regle: "BM-12", message: `configuration ${nom} : « ${a} » donnerait un shell entier à un exécutant sans surveillance ; nommer la commande, par exemple « Bash(node *) »` });
  }
  const temoins = liste.filter((c) => c && c.temoin === true);
  // BM-7 : sans témoin privé de contexte, rien ne prouve que le jeu discrimine (critère 1).
  if (temoins.length !== 1 || temoins[0].contexte !== false)
    constats.push({ regle: "BM-7", message: "un témoin, et un seul : une configuration marquée temoin: true et contexte: false, qui doit perdre" });
  return { doc, liste, constats };
}

function resoudreClaude() {
  if (process.platform !== "win32") return { commande: "claude", prefixe: [] };
  const where = spawnSync("where", ["claude"], { encoding: "utf8" });
  const shim = (where.stdout || "").split(/\r?\n/).find(Boolean);
  const candidats = [
    process.env.APPDATA && path.join(process.env.APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"),
    shim && path.join(path.dirname(shim), "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"),
  ].filter(Boolean);
  const exe = candidats.find((c) => fs.existsSync(c));
  return exe ? { commande: exe, prefixe: [] } : null;
}

function lancer(commande, args, entree, cwd, env = process.env) {
  return new Promise((resolve) => {
    let sortie = "", erreur = "", fini = false;
    const enfant = spawn(commande, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const minuterie = setTimeout(() => { if (!fini) { enfant.kill(); } }, DELAI_APPEL_MS);
    enfant.stdout.on("data", (d) => { sortie += d; });
    enfant.stderr.on("data", (d) => { erreur += d; });
    enfant.on("error", (e) => { fini = true; clearTimeout(minuterie); resolve({ code: -1, sortie, erreur: String(e.message) }); });
    enfant.on("close", (code) => { fini = true; clearTimeout(minuterie); resolve({ code, sortie, erreur }); });
    enfant.stdin.on("error", () => {});
    enfant.stdin.end(entree);
  });
}

function copierDossier(source, cible) {
  fs.mkdirSync(cible, { recursive: true });
  for (const f of fichiersSous(source)) {
    const vers = path.join(cible, f);
    fs.mkdirSync(path.dirname(vers), { recursive: true });
    fs.copyFileSync(path.join(source, f), vers);
  }
}

// Une exécution : la question posée à une configuration, dans un dossier jetable.
async function executer(executant, config, cas, jeu, matiere, simulateur) {
  const travail = fs.mkdtempSync(path.join(os.tmpdir(), "banc-metier-"));
  try {
    if (config.contexte) copierDossier(matiere, travail);
    const prompt = [config.consigne || "", cas.question, jeu.format_reponse].filter(Boolean).join("\n\n");
    let r;
    if (simulateur) {
      r = await lancer(process.execPath, [simulateur], JSON.stringify({ configuration: config.id, modele: config.modele, contexte: config.contexte, cas: cas.id, prompt }), travail);
    } else {
      const args = [...executant.prefixe, "-p", "--model", config.modele, "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--output-format", "json", "--tools", config.outils.join(",")];
      if (config.effort) args.push("--effort", config.effort);
      if (config.autorises && config.autorises.length) args.push("--allowedTools", config.autorises.join(","));
      r = await lancer(executant.commande, args, prompt, travail, { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(SORTIE_MAX_JETONS) });
    }
    let j = null;
    try { j = JSON.parse((r.sortie.match(/\{[\s\S]*\}/) || ["null"])[0]); } catch { /* sortie hors contrat */ }
    if (r.code !== 0 || !j || j.is_error || typeof j.result !== "string")
      return { etat: "indisponible", motif: (j && (j.result || j.subtype)) || r.erreur.slice(0, 300) || `exit ${r.code}` };
    const usage = j.usage || {};
    return {
      etat: "repondu", reponse: j.result,
      mesure: {
        duree_ms: j.duration_ms ?? null, tours: j.num_turns ?? null,
        jetons_lus: (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0),
        jetons_ecrits: usage.output_tokens || 0,
        prix_de_liste_usd: typeof j.total_cost_usd === "number" ? j.total_cost_usd : null,
        versions: Object.keys(j.modelUsage || {}),
      },
    };
  } finally {
    fs.rmSync(travail, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// Le jugement : confié au contrôle voisin, sur un dossier de cas écrit pour lui.
function juger(dossierCas, config, cas, reponse) {
  fs.mkdirSync(dossierCas, { recursive: true });
  fs.writeFileSync(path.join(dossierCas, "sortie.md"), reponse);
  fs.writeFileSync(path.join(dossierCas, "cas.json"), JSON.stringify({ agent: `${config.id}/${cas.id}`, artefact: "sortie.md", criteres: cas.criteres }, null, 1));
  const r = spawnSync(process.execPath, [JUGE, dossierCas], { encoding: "utf8", timeout: 240000 });
  let j = null;
  try { j = JSON.parse(r.stdout); } catch { /* juge hors contrat */ }
  if (!j || !["PASS", "FAIL", "SKIP"].includes(j.verdict)) return { verdict: "SKIP", motif: "juge hors contrat" };
  return { verdict: j.verdict, motif: j.verdict === "PASS" ? "" : (j.findings || []).map((f) => f.msg).join(" | ").slice(0, 400) };
}

function nonMecanique(cas) {
  return cas.criteres.some((c) => !MECANIQUES.some((p) => c.startsWith(p)));
}

async function jouer(args) {
  const dossierJeu = args[0];
  const fichierConfigs = option(args, "--configurations");
  const passage = option(args, "--passage");
  const plafond = Number(option(args, "--plafond"));
  const rejeux = Number(option(args, "--rejeux") || REJEUX_DEFAUT);
  const parallele = Math.max(1, Number(option(args, "--parallele") || 1));
  if (!dossierJeu || !fichierConfigs || !passage) refus("usage", "jouer <dossier-jeu> --configurations <fichier.json> --passage <dossier> --plafond <appels>");
  // BM-8 : le plafond d'appels passe avant tout appel, et il n'a pas de valeur par défaut.
  if (!Number.isInteger(plafond) || plafond < 1) refus("BM-8", "--plafond <appels> obligatoire : aucun appel sans plafond déclaré");
  if (!Number.isInteger(rejeux) || rejeux < 2) refus("BM-9", "--rejeux : 2 au moins, un seul rejeu ne dit pas si 2 verdicts opposés sont possibles");
  const j = chargerJeu(dossierJeu);
  const c = chargerConfigurations(fichierConfigs);
  const constats = [...j.constats, ...c.constats];
  if (constats.length) rendre({ outil: "banc-metier", verdict: "SKIP", regle: constats[0].regle, message: "refus avant tout appel", constats, appels: 0 }, 2);

  const simulateur = process.env.BANC_METIER_SIMULATEUR || null;
  const executant = simulateur ? null : resoudreClaude();
  if (!simulateur && !executant) refus("BM-10", "ligne de commande claude introuvable : exécutant indisponible, jamais simulé");

  const prevus = c.liste.length * j.jeu.cas.length * rejeux;
  const jugesPrevus = c.liste.length * j.jeu.cas.filter(nonMecanique).length * rejeux;
  if (prevus + jugesPrevus > plafond)
    refus("BM-8", `le passage demande ${prevus} exécutions et ${jugesPrevus} jugements par modèle, soit ${prevus + jugesPrevus} appels, pour un plafond de ${plafond} : aucun appel lancé`);

  fs.mkdirSync(passage, { recursive: true });
  const fichierPassage = path.join(passage, "passage.json");
  let etat;
  if (fs.existsSync(fichierPassage)) {
    etat = lireJson(fichierPassage);
    // BM-11 : le jeu est figé avant le rejeu ; un jeu ou des configurations qui ont bougé ne se reprennent pas.
    if (etat.empreinte_jeu !== j.empreinte) refus("BM-11", `le jeu a changé depuis l'ouverture du passage (empreinte ${etat.empreinte_jeu.slice(0, 12)} attendue, ${j.empreinte.slice(0, 12)} lue)`);
    if (etat.empreinte_configurations !== sha(JSON.stringify(c.doc))) refus("BM-11", "les configurations ont changé depuis l'ouverture du passage");
    if (etat.rejeux !== rejeux) refus("BM-11", `le passage est ouvert à ${etat.rejeux} rejeux`);
  } else {
    etat = {
      schema: 1, jeu: j.jeu.id, role: j.jeu.role, empreinte_jeu: j.empreinte, empreinte_configurations: sha(JSON.stringify(c.doc)),
      rejeux, plafond, sortie_max_jetons: SORTIE_MAX_JETONS, ouvert_le: new Date().toISOString(), simulation: Boolean(simulateur), appels: 0,
      seuil_ecart: c.doc.seuil_ecart, autorisation: c.doc.autorisation,
      configurations: c.liste, cas: j.jeu.cas.map((x) => x.id),
    };
    fs.writeFileSync(fichierPassage, JSON.stringify(etat, null, 1));
  }
  etat.plafond = plafond;

  const taches = [];
  for (let k = 1; k <= rejeux; k++)
    for (const cas of j.jeu.cas)
      for (const config of c.liste) {
        const dossierCas = path.join(passage, "reponses", config.id, cas.id, `r${k}`);
        const fichierResultat = path.join(dossierCas, "resultat.json");
        if (fs.existsSync(fichierResultat) && lireJson(fichierResultat).etat === "juge") continue;
        taches.push({ k, cas, config, dossierCas, fichierResultat });
      }

  let arret = null;
  const faire = async (t) => {
    const cout = 1 + (nonMecanique(t.cas) ? 1 : 0);
    if (etat.appels + cout > plafond) { arret = `plafond de ${plafond} appels atteint`; return; }
    etat.appels += cout;
    fs.writeFileSync(fichierPassage, JSON.stringify(etat, null, 1));
    const e = await executer(executant, t.config, t.cas, j.jeu, j.matiere, simulateur);
    fs.mkdirSync(t.dossierCas, { recursive: true });
    if (e.etat !== "repondu") {
      fs.writeFileSync(t.fichierResultat, JSON.stringify({ etat: "indisponible", motif: e.motif, le: new Date().toISOString() }, null, 1));
      return;
    }
    const v = juger(t.dossierCas, t.config, t.cas, e.reponse);
    fs.writeFileSync(t.fichierResultat, JSON.stringify({ etat: v.verdict === "SKIP" ? "non-juge" : "juge", verdict: v.verdict, motif: v.motif, mesure: e.mesure, le: new Date().toISOString() }, null, 1));
  };
  let curseur = 0;
  const ouvrier = async () => { while (curseur < taches.length && !arret) { const t = taches[curseur++]; await faire(t); } };
  await Promise.all(Array.from({ length: parallele }, ouvrier));
  etat.dernier_jeu_le = new Date().toISOString();
  fs.writeFileSync(fichierPassage, JSON.stringify(etat, null, 1));
  const b = calculerBilan(passage);
  rendre({ outil: "banc-metier", verdict: arret ? "SKIP" : b.verdict, message: arret || b.message, executions_lancees: taches.length, appels: etat.appels, plafond, bilan: path.join(passage, "bilan.md") }, arret ? 2 : b.code);
}

// --- Le bilan : un écart mesuré sur CE jeu, jamais un classement général ----------------------
function comparer(a, b, seuil) {
  // a et b : taux de réussite par rejeu. Un verdict n'est rendu que s'il tient pour TOUT couple de rejeux.
  const minA = Math.min(...a), maxA = Math.max(...a), minB = Math.min(...b), maxB = Math.max(...b);
  if (minA - maxB >= seuil) return "devant";
  if (minB - maxA >= seuil) return "derriere";
  if (maxA - minB < seuil && maxB - minA < seuil) return "pareil";
  return "non-departage";
}

function calculerBilan(passage) {
  const etat = lireJson(path.join(passage, "passage.json"));
  const lignes = [];
  let incomplet = 0;
  for (const config of etat.configurations) {
    const taux = [], versions = new Set();
    let duree = 0, lus = 0, ecrits = 0, prix = 0, executions = 0, manquants = 0;
    const parCas = {};
    for (let k = 1; k <= etat.rejeux; k++) {
      let reussis = 0;
      for (const cas of etat.cas) {
        const f = path.join(passage, "reponses", config.id, cas, `r${k}`, "resultat.json");
        const r = fs.existsSync(f) ? lireJson(f) : null;
        if (!r || r.etat !== "juge") { manquants++; continue; }
        executions++;
        if (r.verdict === "PASS") { reussis++; parCas[cas] = (parCas[cas] || 0) + 1; }
        const m = r.mesure || {};
        duree += m.duree_ms || 0; lus += m.jetons_lus || 0; ecrits += m.jetons_ecrits || 0; prix += m.prix_de_liste_usd || 0;
        for (const v of m.versions || []) versions.add(v);
      }
      taux.push(reussis / etat.cas.length);
    }
    incomplet += manquants;
    lignes.push({
      id: config.id, modele: config.modele, effort: config.effort || null, contexte: config.contexte, temoin: config.temoin === true,
      versions: [...versions].sort(), taux_par_rejeu: taux, moyenne: taux.reduce((s, x) => s + x, 0) / taux.length,
      etendue: Math.max(...taux) - Math.min(...taux), executions, manquants,
      cas_instables: etat.cas.filter((x) => (parCas[x] || 0) > 0 && (parCas[x] || 0) < etat.rejeux),
      cout: { duree_s: Math.round(duree / 1000), jetons_lus: lus, jetons_ecrits: ecrits, prix_de_liste_usd: Math.round(prix * 10000) / 10000 },
    });
  }
  const comparaisons = [];
  for (let x = 0; x < lignes.length; x++)
    for (let y = x + 1; y < lignes.length; y++)
      comparaisons.push({ a: lignes[x].id, b: lignes[y].id, ecart_moyen: lignes[x].moyenne - lignes[y].moyenne, verdict: incomplet ? "non-rendu" : comparer(lignes[x].taux_par_rejeu, lignes[y].taux_par_rejeu, etat.seuil_ecart) });

  let verdict, code, message;
  const temoin = lignes.find((l) => l.temoin);
  const perdants = incomplet ? [] : lignes.filter((l) => !l.temoin && l.contexte && comparer(l.taux_par_rejeu, temoin.taux_par_rejeu, etat.seuil_ecart) !== "devant");
  if (incomplet) {
    verdict = "SKIP"; code = 2;
    message = `${incomplet} exécution(s) sans réponse jugée : aucun verdict rendu, relancer « jouer » sur le même passage`;
  } else if (perdants.length) {
    // Critère 1 : une configuration privée de contexte qui ne perd pas, et le banc ne s'admet pas.
    verdict = "FAIL"; code = 1;
    message = `le témoin privé de contexte ne perd pas contre ${perdants.map((l) => l.id).join(", ")} : ce jeu ne discrimine pas, ses écarts ne se lisent pas`;
  } else {
    verdict = "PASS"; code = 0;
    message = "le témoin privé de contexte perd contre chaque configuration complète : les écarts se lisent";
  }
  const bilan = {
    outil: "banc-metier", verdict, message, simulation: etat.simulation === true, jeu: etat.jeu, role: etat.role, empreinte_jeu: etat.empreinte_jeu,
    ouvert_le: etat.ouvert_le, rejeux: etat.rejeux, sortie_max_jetons: etat.sortie_max_jetons ?? null, cas: etat.cas.length, seuil_ecart: etat.seuil_ecart, appels: etat.appels, plafond: etat.plafond,
    configurations: lignes, comparaisons,
    portee: "Écart mesuré sur ce jeu de cas, pour ce rôle, à cette date. Ce n'est pas un classement général de modèles.",
  };
  fs.writeFileSync(path.join(passage, "bilan.json"), JSON.stringify(bilan, null, 1));
  fs.writeFileSync(path.join(passage, "bilan.md"), bilanEnTexte(bilan));
  return { verdict, code, message, bilan };
}

function pct(x) { return `${Math.round(x * 1000) / 10} %`; }
function bilanEnTexte(b) {
  const mots = { devant: "devant", derriere: "derrière", pareil: "à égalité", "non-departage": "non départagé", "non-rendu": "non rendu" };
  const l = [];
  l.push(`# Bilan du banc d'évaluation métier — jeu ${b.jeu}, rôle ${b.role}`, "");
  if (b.simulation) l.push("SIMULATION : exécutant remplacé par un script de recette. Aucun modèle n'a répondu, ce bilan ne mesure rien.", "");
  l.push(`Verdict du banc : ${b.verdict}. ${b.message}.`, "");
  l.push(`Passage ouvert le ${b.ouvert_le}. Jeu figé, empreinte \`${b.empreinte_jeu.slice(0, 12)}\` : ${b.cas} cas, ${b.rejeux} rejeux par configuration, seuil d'écart déclaré ${pct(b.seuil_ecart)}. Appels consommés : ${b.appels} sur un plafond de ${b.plafond}. Réponse bornée à ${b.sortie_max_jetons ?? "?"} jetons par appel.`, "");
  l.push("| Configuration | Modèle, version servie | Effort | Contexte | Réussite par rejeu | Moyenne | Étendue | Durée | Jetons lus, écrits | Prix de liste |", "|---|---|---|---|---|---|---|---|---|---|");
  for (const c of b.configurations)
    l.push(`| ${c.id}${c.temoin ? " (témoin)" : ""} | ${c.modele}, ${c.versions.join(" + ") || "non relevée"} | ${c.effort || "non déclaré"} | ${c.contexte ? "fourni" : "retiré"} | ${c.taux_par_rejeu.map(pct).join(" · ")} | ${pct(c.moyenne)} | ${pct(c.etendue)} | ${c.cout.duree_s} s | ${c.cout.jetons_lus}, ${c.cout.jetons_ecrits} | ${c.cout.prix_de_liste_usd} USD |`);
  l.push("", "Le prix de liste est celui que la ligne de commande calcule ; sous l'abonnement, il n'est pas facturé.", "");
  l.push("| Comparaison | Écart moyen | Verdict |", "|---|---|---|");
  for (const c of b.comparaisons) l.push(`| ${c.a} contre ${c.b} | ${pct(c.ecart_moyen)} | ${c.a} ${mots[c.verdict]} |`);
  l.push("", "Un verdict « devant » ou « derrière » tient pour tout couple de rejeux, au seuil déclaré. « Non départagé » : les rejeux se chevauchent.", "");
  const instables = b.configurations.filter((c) => c.cas_instables.length);
  if (instables.length) {
    l.push("Cas dont le verdict change d'un rejeu à l'autre :", "");
    for (const c of instables) l.push(`- ${c.id} : ${c.cas_instables.join(", ")}`);
    l.push("");
  }
  l.push(b.portee, "");
  return l.join("\n");
}

// --- Entrée -------------------------------------------------------------------------------------
const [verbe, ...reste] = process.argv.slice(2);
if (verbe === "verifier") {
  if (!reste[0] || !fs.existsSync(reste[0])) refus("usage", "verifier <dossier-jeu>");
  const j = chargerJeu(reste[0]);
  if (j.constats.length) rendre({ outil: "banc-metier", verdict: "FAIL", constats: j.constats }, 1);
  rendre({ outil: "banc-metier", verdict: "PASS", jeu: j.jeu.id, role: j.jeu.role, cas: j.jeu.cas.length, sources: j.fichiers.length, empreinte: j.empreinte, cas_a_juge_par_modele: j.jeu.cas.filter(nonMecanique).length }, 0);
} else if (verbe === "jouer") {
  await jouer(reste);
} else if (verbe === "bilan") {
  if (!reste[0] || !fs.existsSync(path.join(reste[0], "passage.json"))) refus("usage", "bilan <dossier-passage> (passage.json attendu)");
  const b = calculerBilan(reste[0]);
  rendre(b.bilan, b.code);
} else {
  refus("usage", "verbes : verifier <dossier-jeu> · jouer <dossier-jeu> --configurations <f> --passage <d> --plafond <n> · bilan <dossier-passage>");
}
