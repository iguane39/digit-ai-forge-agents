#!/usr/bin/env node
// Exécutant de RECETTE du banc métier : il tient la place de `claude -p` dans le self-test, pour
// que les fixtures se rejouent sans appeler de modèle. Il ne sert jamais une mesure : un passage
// joué avec lui est marqué « simulation » et son bilan le dit en première ligne.
//
// Il répond comme le ferait un exécutant honnête : il cherche la réponse dans le dossier de
// travail. Quand le banc n'y a pas copié la matière (configuration privée de contexte), il ne
// trouve rien. Le mode se lit dans BANC_METIER_SIMULATEUR_MODE :
//   honnete  (défaut) la réponse vient de la matière, ou « inconnu »
//   devin    la bonne réponse sort même sans matière : le jeu ne discrimine pas
//   instable la configuration « b » se trompe sur le cas c4 à son 2e passage
//   panne    l'exécutant échoue, comme un modèle indisponible
import fs from "node:fs";
import path from "node:path";

const MOTIFS = {
  c1: /rétractation : (\d+)/, c2: /Franco de port : à partir de (\d+)/, c3: /Garantie des appareils : (\d+)/, c4: /adhérents : (\d+)/,
};
const SAVOIR_DU_DEVIN = { c1: "14", c2: "60", c3: "24", c4: "5" };

const mode = process.env.BANC_METIER_SIMULATEUR_MODE || "honnete";
const demande = JSON.parse(fs.readFileSync(0, "utf8"));
if (mode === "panne") { process.stderr.write("modèle indisponible (recette)\n"); process.exit(1); }

const fichier = path.join(process.cwd(), "regles-de-vente.md");
let valeur = "inconnu";
if (fs.existsSync(fichier)) {
  const trouve = fs.readFileSync(fichier, "utf8").match(MOTIFS[demande.cas]);
  if (trouve) valeur = trouve[1];
} else if (mode === "devin") valeur = SAVOIR_DU_DEVIN[demande.cas];

if (mode === "instable" && demande.configuration === "b" && demande.cas === "c4") {
  const compteur = path.join(process.env.BANC_METIER_SIMULATEUR_ETAT, "b-c4.txt");
  const passages = fs.existsSync(compteur) ? Number(fs.readFileSync(compteur, "utf8")) + 1 : 1;
  fs.writeFileSync(compteur, String(passages));
  if (passages === 2) valeur = "50";
}

process.stdout.write(JSON.stringify({
  type: "result", is_error: false, result: `Lu dans la matière.\n\nREPONSE : ${valeur}`,
  duration_ms: 10, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 100, output_tokens: 10 },
  modelUsage: { [`simulateur-${demande.modele}`]: {} },
}));
