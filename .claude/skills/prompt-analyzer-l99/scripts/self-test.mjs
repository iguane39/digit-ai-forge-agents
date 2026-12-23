#!/usr/bin/env node
// self-test — recette du skill prompt-analyzer-l99 : joue la recette de l'oracle du mode boucle
// (TF-1831), 2 verts et 8 rouges qui ne changent chacun qu'un élément du vert. Exit 0 / 1.
// TF-1975 (29/10/2026) : le type du rapport d'analyse est « Revue », au registre des types ; le
// SKILL.md et couches.md le prescrivent tous deux, et un type « Analyse » prescrit serait vu.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const r = spawnSync(process.execPath, [path.join(ICI, 'oracle-boucle-l99.mjs'), '--self-test'], { encoding: 'utf8' });
process.stdout.write(r.stdout || '');
process.stderr.write(r.stderr || '');

const NOM_REVUE = '<Projet> - Revue - Prompt <objet> passé au crible L99 - AAAAMMJJ<indice>.md';
const prescrit = (texte) => texte.includes(NOM_REVUE) && !/<Projet> - Analyse - /.test(texte);
const skill = readFileSync(path.join(ICI, '..', 'SKILL.md'), 'utf8');
const couches = readFileSync(path.join(ICI, '..', 'references', 'couches.md'), 'utf8');
const cas = [
  ['TF-1975 vert — SKILL.md prescrit le type « Revue » au rapport d analyse', prescrit(skill)],
  ['TF-1975 vert — couches.md prescrit le même nom', prescrit(couches)],
  ['TF-1975 rouge — un nom « <Projet> - Analyse - … » prescrit est vu', !prescrit(skill.replace(NOM_REVUE, '<Projet> - Analyse - Prompt <objet> - AAAAMMJJ<indice>.md'))],
];
// TF-2022 (29/10/2026) : le mode boucle s'ouvre d'office sur trois cas nommés, et le Ch8 dit pourquoi ;
// SKILL.md et boucle.md portent tous deux la règle, et son retrait se voit.
const boucle = readFileSync(path.join(ICI, '..', 'references', 'boucle.md'), 'utf8');
const ouvertureDOffice = (texte) => /Ouverture d'office/.test(texte) && /TF-2022/.test(texte)
  && /campagne d'agents qui écrit/.test(texte) && /défaut bloquant/.test(texte) && /pourquoi il ne l'a pas été/.test(texte);
cas.push(
  ['TF-2022 vert — SKILL.md ouvre le mode boucle d office sur ses trois cas', ouvertureDOffice(skill)],
  ['TF-2022 vert — boucle.md porte la même règle', ouvertureDOffice(boucle)],
  ['TF-2022 rouge — le paragraphe retiré de boucle.md est vu', !ouvertureDOffice(boucle.replace(/\*\*Ouverture d'office\*\*[\s\S]*?pas été\./, ''))],
);
// TF-2194 (06/11/2026) : le contrat de sortie du Ch8 nomme l'oracle de forme de CHAQUE format que le
// prompt peut produire, voie de repli comprise. Le 05/11, un contrat qui ne nommait que check_html.py
// a laissé sortir un Markdown à 9 défauts de forme (check_markdown.py, exit 1). `formatsSansOracle`
// rend les formats annoncés sur la ligne « Formats produits » dont l'oracle n'est pas nommé ; les
// deux fixtures ne diffèrent que par la ligne qui nomme check_markdown.py.
const ORACLE_PAR_FORMAT = { html: 'check_html.py', markdown: 'check_markdown.py' };
const formatsSansOracle = (contrat) => {
  const ligne = (contrat.match(/^Formats produits\s*:(.*)$/m) || [, ''])[1];
  return Object.entries(ORACLE_PAR_FORMAT)
    .filter(([format, oracle]) => new RegExp(format, 'i').test(ligne) && !contrat.includes(oracle))
    .map(([format]) => format);
};
const regleFormeContrat = (texte) => /TF-2194/.test(texte) && /check_markdown\.py/.test(texte) && /voie de repli|repli/.test(texte);
const contratVert = readFileSync(path.join(ICI, '..', 'fixtures', 'contrat-forme-vert.md'), 'utf8');
const contratRouge = readFileSync(path.join(ICI, '..', 'fixtures', 'contrat-forme-rouge.md'), 'utf8');
cas.push(
  ['TF-2194 vert — un contrat qui nomme check_html.py et check_markdown.py (repli compris) n est pas refusé', formatsSansOracle(contratVert).length === 0],
  ['TF-2194 rouge — un contrat à repli Markdown sans check_markdown.py est refusé, pour le seul format markdown', formatsSansOracle(contratRouge).join() === 'markdown'],
  ['TF-2194 vert — SKILL.md et couches.md prescrivent l oracle de forme par format, repli compris', regleFormeContrat(skill) && regleFormeContrat(couches)],
  ['TF-2194 rouge — la section retirée de couches.md est vue', !regleFormeContrat(couches.replace(/## Contrat de sortie : l'oracle de forme[\s\S]*?(?=## Nom du livrable)/, '').replace(/ \*\*Le contrat nomme l'oracle de forme[\s\S]*?un Markdown\./, ''))],
);
// TF-2202 (06/11/2026) : une note de relecteur est recomptée avant d'entrer dans une correction, et une
// régression due à un défaut créé ouvre une passe de reprise unique ; boucle.md et SKILL.md portent la
// règle, et le banc de l'oracle (B11, B12) la joue en rouge et en vert.
const reglesNotes = (texte) => /Deux clés de plus/.test(texte) && /`recompte_notes` : `true`/.test(texte) && /`reprise_unique` : `true`/.test(texte);
const oracleNotes = readFileSync(path.join(ICI, 'oracle-boucle-l99.mjs'), 'utf8');
cas.push(
  ['TF-2202 vert — boucle.md porte les deux clés recompte_notes et reprise_unique', reglesNotes(boucle)],
  ['TF-2202 vert — SKILL.md nomme la règle (note recomptée, reprise unique)', /TF-2202/.test(skill) && /passe de reprise unique/.test(skill)],
  ['TF-2202 rouge — le paragraphe retiré de boucle.md est vu', !reglesNotes(boucle.replace(/\*\*Deux clés de plus[\s\S]*?(?=\*\*Extension jusqu'à 5 passes\*\*)/, ''))],
  ['TF-2202 vert — l oracle joue B11 et B12', /B11/.test(oracleNotes) && /B12/.test(oracleNotes)],
);
// TF-2550 (14/11/2026) : le relevé des boucles n'imprime la règle de revue que si elle se déclenche (gain médian sous 3
// points) ; imprimée sans condition sous « gain médian : 7 », elle se lisait comme un verdict. Jetables : un journal de
// gain 7 (la fixture à deux passes, 84 → 91), le même ramené à un gain de 1, et un dossier sans journal.
const NON_DECLENCHEE = 'règle de revue non déclenchée';
const REGLE = 'le mode redevient optionnel';
const releve = (journaux, ...options) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'l99-releve-'));
  try {
    journaux.forEach((j, i) => writeFileSync(path.join(dossier, `analyse-${i}.md.boucle.json`), JSON.stringify(j)));
    const rr = spawnSync(process.execPath, [path.join(ICI, 'releve-boucles.mjs'), dossier, ...options], { encoding: 'utf8' });
    return rr.stdout || '';
  } finally { rmSync(dossier, { recursive: true, force: true }); }
};
const gain7 = JSON.parse(readFileSync(path.join(ICI, '..', 'fixtures', 'boucle-vert-deux-passes.json'), 'utf8'));
const gain1 = JSON.parse(JSON.stringify(gain7));
gain1.passes[1].score_mesure = gain1.passes[0].score_mesure + 1;
const texte7 = releve([gain7]), texte1 = releve([gain1]), texteVide = releve([]);
const json7 = JSON.parse(releve([gain7], '--json')), json1 = JSON.parse(releve([gain1], '--json'));
cas.push(
  ['TF-2550 vert — gain médian 7 : le relevé dit « règle de revue non déclenchée » et n imprime pas la règle', /gain médian : 7/.test(texte7) && texte7.includes(NON_DECLENCHEE) && !texte7.includes(REGLE)],
  ['TF-2550 vert — gain médian 1 : la règle se déclenche et s imprime, sans la mention « non déclenchée »', /gain médian : 1/.test(texte1) && texte1.includes(REGLE) && !texte1.includes(NON_DECLENCHEE)],
  ['TF-2550 vert — sans journal, rien ne se déclenche et le relevé le dit (gain nul : « null < 3 » vaudrait vrai en JavaScript)', texteVide.includes(NON_DECLENCHEE) && !texteVide.includes(REGLE)],
  ['TF-2550 vert — en --json, `regle_de_revue` suit le même déclenchement', json7.regle_de_revue === NON_DECLENCHEE && json1.regle_de_revue.includes(REGLE)],
);
// TF-2236 (03/12/2026) : le relevé lit `relecteur.appels_outil` (nombre seul, tableau ou objet, un nombre par relecteur) et sépare les
// journaux dont l'arbitre déclare la fiche des prémisses ; le critère de l'essai (40 % d'appels en moins) se lit sur ces deux groupes.
// Jetables : la fixture à deux passes avec fiche (10 et 8 appels, en tableau puis en nombre seul), la même sans fiche (16 et 17, en
// objet) ; sans la clé, le relevé dit qu'aucun relecteur ne déclare ses appels.
const avecAppels = (fiche, a1, a2) => { const j = JSON.parse(JSON.stringify(gain7)); if (fiche) j.arbitre.fiche_premisses = true; j.passes[0].relecteur.appels_outil = a1; j.passes[1].relecteur.appels_outil = a2; return j; };
const jAvec = avecAppels(true, [10], 8), jSans = avecAppels(false, { 'relecteur-1': 16 }, { 'relecteur-2': 17 });
const texteAppels = releve([jAvec, jSans]), jsonAppels = JSON.parse(releve([jAvec, jSans], '--json'));
const ao = jsonAppels.appels_outil || {};
cas.push(
  ['TF-2236 vert — appels d outil relevés par relecteur : 9 avec fiche, 16,5 sans, baisse de 45,5 % (nombre, tableau et objet lus)', /avec fiche des prémisses 9 \(2 relecteur\(s\)\), sans fiche 16,5 \(2 relecteur\(s\)\), baisse 45,5 %/.test(texteAppels)],
  ['TF-2236 vert — en --json, `appels_outil` porte les deux groupes et la baisse', ao.avec_fiche && ao.avec_fiche.moyenne === 9 && ao.sans_fiche && ao.sans_fiche.moyenne === 16.5 && Math.abs(ao.baisse - 7.5 / 16.5) < 1e-9],
  ['TF-2236 rouge — un journal qui ne déclare pas ses appels n est pas compté : le relevé dit qu aucun relecteur ne les déclare', texte7.includes('aucun relecteur ne les déclare') && !/avec fiche des prémisses \d/.test(texte7)],
);
// TF-2236 (06/12/2026, D-267 (b)) : `fiche_premisses: "completee"` déclare la fiche, comme `true` ; le relevé la rangeait dans le groupe
// « sans fiche ». Trois journaux minimaux : `true` (6 et 6 appels), `"completee"` (6 et 6), sans fiche (15 et 15) ; la baisse juste est de
// 60 % (6 contre 15), et 42,9 % si `"completee"` est rangé sans fiche (6 contre 10,5).
const jTrue = avecAppels(true, 6, 6), jCompletee = avecAppels(false, 6, 6), jRien = avecAppels(false, 15, 15);
jCompletee.arbitre.fiche_premisses = 'completee';
const texteCompletee = releve([jTrue, jCompletee, jRien]), jsonCompletee = JSON.parse(releve([jTrue, jCompletee, jRien], '--json'));
const ac = jsonCompletee.appels_outil || {};
cas.push(
  ['TF-2236 vert — `"completee"` compte avec fiche : 4 relecteurs à 6 contre 2 à 15, baisse de 60 %', /avec fiche des prémisses 6 \(4 relecteur\(s\)\), sans fiche 15 \(2 relecteur\(s\)\), baisse 60 %/.test(texteCompletee)],
  ['TF-2236 vert — en --json, le journal `"completee"` est rangé avec fiche (`fiche_premisses` vrai) et la baisse vaut 0,6', ac.avec_fiche && ac.avec_fiche.relecteurs === 4 && ac.sans_fiche && ac.sans_fiche.relecteurs === 2 && Math.abs(ac.baisse - 0.6) < 1e-9 && jsonCompletee.lignes.filter((l) => l.fiche_premisses).length === 2],
  ['TF-2236 rouge — une autre valeur de `fiche_premisses` (« non », false) ne déclare pas la fiche : elle reste dans le groupe sans fiche', (() => { const jNon = avecAppels(false, 6, 6); jNon.arbitre.fiche_premisses = 'non'; const o = JSON.parse(releve([jTrue, jNon, jRien], '--json')).appels_outil; return o.avec_fiche.relecteurs === 2 && o.sans_fiche.relecteurs === 4; })()],
);
// TF-2551 (14/11/2026) : dans un projet de la Factory, la revue L99 s'écrit dans un fichier et se préjuge avant d'être affichée ;
// le SKILL.md le rappelle (point 12), et le retrait du point se voit.
const rappelRestitution = (texte) => /TF-2551/.test(texte) && /s'\*\*écrit d'abord dans un\s+fichier\*\*/.test(texte)
  && /--prejuger/.test(texte) && /ne s'\*\*affiche qu'après\*\*/.test(texte) && /projet de la Factory/.test(texte);
cas.push(
  ['TF-2551 vert — SKILL.md rappelle d ecrire la restitution dans un fichier et de la préjuger avant affichage', rappelRestitution(skill)],
  ['TF-2551 rouge — le point retiré de SKILL.md est vu', !rappelRestitution(skill.replace(/12\. \*\*Restitution dans un projet de la Factory[\s\S]*?(?=\n## Les 8 couches)/, ''))],
);
// TF-2236 à TF-2242 (16/11/2026, étude 20261106b) : chaque règle de la revue porte sa clé d'arbitre à boucle.md (une puce), son
// rappel au SKILL.md et son contrôle à l'oracle ; la puce retirée de boucle.md se voit. Une entrée : [TF, clé d'arbitre, règle].
const REGLES_REVUE = [
  ['TF-2237', 'score_de_passe', 'B13'],
  ['TF-2238', 'arret_atteignable', 'B14'],
  ['TF-2239', 'garde_cumulee', 'B15'],
  ['TF-2240', 'jugement_apparie', 'B16'],
  ['TF-2236', 'fiche_premisses', 'B17'],
  ['TF-2241', 'type_relecteur', 'B18'],
  ['TF-2242', 'verification_diff', 'B19'],
  // TF-2581 (décidé le 16/11/2026, étude 20261115a du pilot) : le registre des affirmations du correcteur, rejoué par le vérificateur.
  ['TF-2581', 'registre_affirmations', 'B21'],
];
for (const [tf, cle, regle] of REGLES_REVUE) {
  const puce = new RegExp(`- \\*\\*[^\\n]*\\(${tf}[\\s\\S]*?\`${cle}\``);
  const sansPuce = (texte) => texte.replace(new RegExp(`- \\*\\*[^\\n]*\\(${tf}[\\s\\S]*?(?=\\n- \\*\\*|\\n## )`), '');
  cas.push(
    [`${tf} vert — boucle.md porte la puce de la règle et sa clé d arbitre \`${cle}\``, puce.test(boucle)],
    [`${tf} vert — SKILL.md rappelle la règle (${regle})`, skill.includes(tf) && skill.includes(regle)],
    [`${tf} vert — l oracle joue ${regle}`, new RegExp(`\\b${regle}\\b`).test(oracleNotes)],
    [`${tf} rouge — la puce retirée de boucle.md est vue`, !puce.test(sansPuce(boucle))],
  );
}
// TF-2241 (03/12/2026) : le critère de l'essai, un contexte de départ du relecteur sous 25 000 jetons, est tenu au banc du 03/12/2026
// (17 783 jetons pour chacun des 2 relecteurs de type `relecteur`, 57 267 pour 2 agents généraux faisant la même lecture) ; la règle passe
// de l'essai au défaut. boucle.md et SKILL.md le disent avec la mesure, et un retour de la puce au libellé « en essai » se voit.
const regleDefaut2241 = (b, s) => /\(TF-2241, défaut\)/.test(b) && /17 783 jetons/.test(b) && !/\(TF-2241, en essai\)/.test(b)
  && /17 783\s+jetons/.test(s) && !/En essai[^.]*\(TF-2241/.test(s);
cas.push(
  ['TF-2241 vert — boucle.md et SKILL.md portent la règle au défaut, avec la mesure du banc du 03/12/2026 (17 783 jetons)', regleDefaut2241(boucle, skill)],
  ['TF-2241 rouge — la puce ramenée au libellé « en essai » est vue', !regleDefaut2241(boucle.replace('(TF-2241, défaut)', '(TF-2241, en essai)'), skill)],
  ['TF-2241 rouge — SKILL.md qui range encore le type relecteur parmi les règles en essai est vu', !regleDefaut2241(boucle, skill.replace('En essai, avec leur critère de mesure : ', 'En essai, avec leur critère de mesure : le type relecteur (TF-2241, B18) ; '))],
);
// TF-2236 (03/12/2026) : boucle.md dit que le relevé des boucles rend les appels d'outil par relecteur, avec et sans fiche.
cas.push(
  ['TF-2236 vert — boucle.md dit que releve-boucles rend les appels d outil par relecteur, avec et sans fiche des prémisses', /Depuis TF-2236, il rend aussi les appels d'outil par\s+relecteur \(`relecteur\.appels_outil`\)/.test(boucle)],
);
// TF-2632 (16/11/2026) : le nom prescrit au point 9 donnait un journal au-delà du plafond de chemin de R-4 (116 caractères
// utiles : 150 moins les 34 du sidecar d'oracle). SKILL.md et couches.md rappellent le plafond, le suffixe `.boucle.json` et
// l'objet en 4 mots ; couches.md porte un exemple dont le chemin de journal se mesure ici (même arithmétique que
// `oracle-conformite-projet`, rejoué le 16/11 : 107 caractères PASS, 119 FAIL).
const PLAFOND_UTILE_R4 = 116;
const regleChemin = (texte) => /TF-2632/.test(texte) && /116 caractères/.test(texte) && /\.boucle\.json/.test(texte) && /4 mots/.test(texte);
const exempleRejoue = (texte) => (texte.match(/Exemple rejoué sous R-4 : `([^`]+)`/) || [, ''])[1];
const cheminAdmissible = (chemin) => /^output\/[^/]+\/.+ - Revue - Prompt .+ passé au crible L99 - \d{8}[a-z]\.md\.boucle\.json$/.test(chemin) && chemin.length <= PLAFOND_UTILE_R4;
const exemple = exempleRejoue(couches);
cas.push(
  ['TF-2632 vert — SKILL.md et couches.md rappellent le plafond de 116 caractères, le suffixe .boucle.json et l objet en 4 mots', regleChemin(skill) && regleChemin(couches)],
  ['TF-2632 vert — l exemple de couches.md suit le gabarit du point 9 et son journal tient sous le plafond', cheminAdmissible(exemple)],
  ['TF-2632 rouge — le même gabarit avec un objet de 8 mots dépasse le plafond et est refusé', !cheminAdmissible(exemple.replace(' relance ', ' relance des prospects LinkedIn du secteur industriel '))],
  ['TF-2632 rouge — le paragraphe retiré de couches.md est vu', !regleChemin(couches.replace(/\*\*Le chemin du journal borne l'objet\*\*[\s\S]*?(?=\*\*Borne\*\* : hors factory)/, ''))],
  ['TF-2632 rouge — la phrase retirée de SKILL.md est vue', !regleChemin(skill.replace(/\*\*Le chemin du journal borne l'objet\*\*[\s\S]*?(?=\n\s+Détail : `references\/couches\.md`, section « Nom du livrable »)/, ''))],
);
// TF-2669 (16/11/2026) : le tour qui attend les relecteurs aveugles rend un point d'étape préjugé au lieu de se clore sur une
// attente (refusée par S1 ; S4 rend SANS_OBJET depuis D-291 (b) du 16/12/2026, TF-3284 : sans bloc 3, il n'y a aucune décision
// posée à juger). Le point 12 de SKILL.md le prescrit, nomme la mesure attendue et l'outil ; le retrait de la phrase se voit.
// Deux fixtures, un point d'étape et un message d'attente, sont jugées par `oracle-synthese` du pilot quand il est joignable
// (FORGE_ROOT, ou le dossier parent du dépôt) : le premier ne doit être refusé ni par S1 ni par S4, le second doit l'être par S1
// et rendre SANS_OBJET à S4. Pilot absent : les deux cas se disent SKIP, sans échec ni faux vert.
const regleAttente = (texte) => /TF-2669/.test(texte) && /point d'étape/.test(texte) && /Ce qui reste à mesurer, et par\s+quoi/.test(texte)
  && /scripts\/oracle-boucle-l99\.mjs/.test(texte) && /S1/.test(texte) && /S4 rend\s+SANS_OBJET/.test(texte) && /D-291/.test(texte);
// L'attente est « bien jugée » quand S1 la refuse et que S4 se dit sans objet ; le refus de S1 porte seul le rouge.
const attenteBienJugee = (r) => !!r && r.S1 === 'FAIL' && r.S4 === 'SANS_OBJET';
const ORACLE_SYNTHESE = path.join(process.env.FORGE_ROOT || path.resolve(ICI, '..', '..', '..', '..', '..'), 'digit-ai-factory', 'oracles', 'oracle-synthese.mjs');
const reglesVues = (fixture) => {
  const rs = spawnSync(process.execPath, [ORACLE_SYNTHESE, path.join(ICI, '..', 'fixtures', fixture)], { encoding: 'utf8', timeout: 120000 });
  try { return Object.fromEntries(JSON.parse(rs.stdout).findings.filter((x) => ['S1', 'S4'].includes(x.regle)).map((x) => [x.regle, x.statut])); } catch { return null; }
};
cas.push(
  ['TF-2669 vert — SKILL.md prescrit le point d\'étape préjugé après le lancement des relecteurs, avec la mesure et l outil', regleAttente(skill)],
  ['TF-2669 rouge — la phrase retirée du point 12 est vue', !regleAttente(skill.replace(/\*\*Le tour qui attend les relecteurs aveugles\*\*[\s\S]*?(?=Hors de la Factory, aucune restitution)/, ''))],
  ['TF-3284 vert — SKILL.md ne promet plus un refus de S4 sur un message d\'attente (S1 refuse, S4 SANS_OBJET)', !/\(S1, S4\)/.test(skill) && !/refusée par S1 et S4/.test(skill)],
  ['TF-3284 rouge — le verdict rejoué sans refus de S1 n est pas « bien jugé »', !attenteBienJugee({ S1: 'PASS', S4: 'SANS_OBJET' })],
  ['TF-3284 rouge — le verdict rejoué où S4 refuserait encore n est pas « bien jugé » (le pilot ne se modifie pas)', !attenteBienJugee({ S1: 'FAIL', S4: 'FAIL' })],
  ['TF-3284 vert — S1 refuse et S4 SANS_OBJET est le verdict attendu', attenteBienJugee({ S1: 'FAIL', S4: 'SANS_OBJET' })],
);
if (existsSync(ORACLE_SYNTHESE)) {
  const vert = reglesVues('point-etape-vert.md'), rouge = reglesVues('attente-rouge.md');
  cas.push(
    ['TF-2669 vert — un point d\'étape (bloc 2 « ce qui reste à mesurer », outil nommé) n est refusé ni par S1 ni par S4', !!vert && vert.S1 === 'PASS' && vert.S4 === 'PASS'],
    ['TF-2669 rouge — un message d\'attente est refusé par S1, et S4 se dit sans objet faute de bloc 3 (D-291 (b), TF-3284)', attenteBienJugee(rouge)],
  );
} else console.log('SKIP TF-2669 — oracle-synthese du pilot introuvable (FORGE_ROOT) : le point d\'étape et l attente ne sont pas jugés ici');
// TF-2673 (16/11/2026) : à l'étape 3 de boucle.md, un recompte qui lit un champ de données lit aussi sa règle d'écriture et le
// croise avec une seconde source quand le champ porte un fait ; l'oracle (B20) le joue sur la fixture du journal (le banc de
// l'oracle porte les cas rouges, ici la phrase et le retrait de la phrase).
const regleChamp = (texte) => /TF-2673/.test(texte) && /lit aussi sa règle d'écriture/.test(texte) && /seconde source/.test(texte)
  && /`regle_ecriture`/.test(texte) && /`seconde_source`/.test(texte);
cas.push(
  ['TF-2673 vert — boucle.md prescrit à l étape 3 la lecture de la règle d écriture et la seconde source', regleChamp(boucle)],
  ['TF-2673 rouge — la phrase retirée de boucle.md est vue', !regleChamp(boucle.replace(/\*\*Un recompte qui lit un champ de données[\s\S]*?(?=\n4\. \*\*Mesurer la longueur)/, ''))],
  ['TF-2673 vert — l oracle joue B20', /B20/.test(oracleNotes)],
);
// TF-2912 (28/11/2026, retour du 27/11) : l'exemple de journal de boucle.md ne montrait pas `verification_cloture` et rendait FAIL à
// l'oracle même (B5 : « la passe 2 n existe pas ») ; un journal qui rangeait la liste des clôtures sous `verification_cloture.clotures`
// rendait FAIL B10, qui exige des nombres. L'exemple du document est donc jugé par l'oracle : il doit rendre PASS, B10 jouée (l'arbitre
// déclare la clé), `clotures` et `defauts_crees` en nombres, la liste détaillée sous une clé voisine. Le rouge rejoue l'erreur du retour.
const exempleJournal = (texte) => {
  for (const m of texte.matchAll(/```json\n([\s\S]*?)\n```/g)) { try { const j = JSON.parse(m[1]); if (j.schema === 'l99-boucle@1') return j; } catch { /* bloc non JSON : suivant */ } }
  return null;
};
const jugerJournal = (j) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'l99-exemple-'));
  try {
    const f = path.join(dossier, 'exemple.boucle.json');
    writeFileSync(f, JSON.stringify(j));
    const rr = spawnSync(process.execPath, [path.join(ICI, 'oracle-boucle-l99.mjs'), f], { encoding: 'utf8' });
    try { const o = JSON.parse(rr.stdout); return { verdict: o.verdict, code: rr.status, regles: o.findings.filter((x) => x.statut === 'FAIL').map((x) => x.regle) }; } catch { return { verdict: 'illisible', code: rr.status, regles: [] }; }
  } finally { rmSync(dossier, { recursive: true, force: true }); }
};
const exemple2912 = exempleJournal(boucle);
const verif2912 = exemple2912 && exemple2912.passes && exemple2912.passes[1] && exemple2912.passes[1].verification_cloture;
const jugeExemple = exemple2912 ? jugerJournal(exemple2912) : { verdict: 'absent', code: null, regles: [] };
const exempleListe = exemple2912 ? JSON.parse(JSON.stringify(exemple2912)) : null;
if (exempleListe && exempleListe.passes[1] && exempleListe.passes[1].verification_cloture) exempleListe.passes[1].verification_cloture.clotures = [{ defaut: 'majeur fermé', citation: 'texte corrigé' }];
const jugeListe = exempleListe ? jugerJournal(exempleListe) : { verdict: 'absent', code: null, regles: [] };
cas.push(
  ['TF-2912 vert — l exemple de journal de boucle.md rend PASS à oracle-boucle-l99 (exit 0)', jugeExemple.verdict === 'PASS' && jugeExemple.code === 0],
  ['TF-2912 vert — l exemple déclare `verification_cloture` à l arbitre, donc B10 y est jouée', !!exemple2912 && exemple2912.arbitre.verification_cloture === true],
  ['TF-2912 vert — l exemple montre `clotures` et `defauts_crees` en nombres, la liste détaillée sous une clé voisine', !!verif2912 && Number.isFinite(verif2912.clotures) && Number.isFinite(verif2912.defauts_crees) && Array.isArray(verif2912.detail_clotures)],
  ['TF-2912 rouge — la liste des clôtures rangée sous `clotures` rend FAIL B10, la règle du retour', jugeListe.verdict === 'FAIL' && jugeListe.regles.includes('B10')],
  ['TF-2912 vert — l étape 1 bis de boucle.md type `clotures` et `defauts_crees` (nombres) et nomme la clé de la liste', /`clotures` et\s+`defauts_crees`, des NOMBRES/.test(boucle) && /`detail_clotures`/.test(boucle)],
);
// TF-2949 (30/11/2026, décidé le 01/12 par R-58) : une revue liée « Livré » dans un point d'étape préjugé est figée ; complétée en place, le
// préjugement suivant la refuse (S94, livrable lié « Livré » changé depuis son sceau). Le point 12 de SKILL.md le dit et nomme les deux
// issues : la suite part à l'indice réservé par `allouer-indice.mjs` (l'ancienne se déplace par `renommer-livrable.mjs`), ou la revue
// se cite au bloc 9 sans « Livré » tant qu'un chapitre attend. Le retrait de la phrase se voit.
const regleRevueFigee = (texte) => /TF-2949/.test(texte) && /liée « Livré » est figée/.test(texte) && /S94/.test(texte)
  && /allouer-indice\.mjs/.test(texte) && /renommer-livrable\.mjs/.test(texte) && /bloc 9 sans « Livré »/.test(texte);
cas.push(
  ['TF-2949 vert — SKILL.md dit qu une revue liée « Livré » est figée, avec ses deux issues (indice suivant, ou citation sans « Livré »)', regleRevueFigee(skill)],
  ['TF-2949 rouge — la phrase retirée du point 12 est vue', !regleRevueFigee(skill.replace(/\*\*Une revue liée « Livré » est figée\*\*[\s\S]*?(?=Hors de la Factory, aucune restitution)/, ''))],
);
// TF-2834, TF-2830, TF-2813 (05/12/2026) : trois règles du Ch8 sur la FORME de ce qu'une réécriture rend. Chacune est jouée par un contrôle
// exécuté sur des fixtures à double sens (une verte qui passe, des rouges qui échouent pour la bonne raison), puis rappelée au texte du
// skill, dont le retrait se voit. Le contrôle lit un extrait de revue : ses sections « ## Ch1 — … » et « ## Ch8 — … ».
//  - TF-2834 : chaque contrainte de forme `F<n>` relevée au Ch1 est appliquée au livrable (section « Format de sortie ») et jugée par un
//    point du contrat marqué `[F<n>]` ;
//  - TF-2830 : chaque ajout du changelog est `demandé : « citation »` ou `déduit`, et un déduit est posé au porteur avant production ;
//  - TF-2813 : chaque mot vague du commanditaire devient un fait vérifiable ou se retire (jamais défini sur la page), et le contrat
//    porte un budget de mots.
const fixtureL99 = (nom) => readFileSync(path.join(ICI, '..', 'fixtures', nom), 'utf8').replace(/\r\n/g, '\n');
const sectionsL99 = (t) => { const out = {}; let cle = null; for (const l of t.split('\n')) { if (/^## /.test(l)) { cle = l.slice(3).trim(); out[cle] = ''; } else if (cle !== null) out[cle] += l + '\n'; } return out; };
const formeNonTenue = (t) => {
  const s = sectionsL99(t), ch1 = s['Ch1 — Contraintes de forme du prompt soumis'];
  if (ch1 === undefined) return ['Ch1 : section « Contraintes de forme du prompt soumis » absente'];
  const ids = [...ch1.matchAll(/^- (F\d+) :/gm)].map((m) => m[1]);
  const fmt = (/### Format de sortie\n([\s\S]*?)(?=\n###? |$)/.exec(s['Ch8 — Prompt réécrit'] || '') || [, ''])[1];
  const contrat = s['Ch8 — Contrat de sortie'] || '';
  return ids.flatMap((id) => [new RegExp(`^- ${id} :`, 'm').test(fmt) ? null : `${id} absente de « Format de sortie »`, contrat.includes(`[${id}]`) ? null : `${id} sans point du contrat`]).filter(Boolean);
};
const ajoutsMalPoses = (t) => {
  const s = sectionsL99(t), dec = s['Ch8 — Décisions à poser avant production'] || '';
  return (s['Ch8 — Changelog tracé'] || '').split('\n').filter((l) => /^- \+ /.test(l)).flatMap((l) => {
    const m = /^- \+ (.*?) → (.*)$/.exec(l);
    if (!m) return [`ajout non classé : ${l}`];
    if (/^demandé : « [^»]+ »$/.test(m[2])) return [];
    if (m[2] === 'déduit') return dec.includes(`Ajout déduit : ${m[1]}.`) ? [] : [`déduit sans décision : ${m[1]}`];
    return [`ajout ni demandé ni déduit : ${m[1]}`];
  });
};
const motsVaguesMalTraites = (t) => {
  const s = sectionsL99(t), contrat = s['Ch8 — Contrat de sortie'] || '';
  const pb = (s['Ch8 — Mots vagues du commanditaire'] || '').split('\n').filter((l) => /^- « /.test(l)).filter((l) => !/→ (fait vérifiable : \S|retiré\s*$)/.test(l)).map((l) => `mot non traité : ${l.slice(2, 16)}`);
  if (!/budget de mots/i.test(contrat)) pb.push('contrat sans budget de mots');
  return pb;
};
const formeVert = fixtureL99('forme-prompt-soumis-vert.md'), formeRougeFmt = fixtureL99('forme-prompt-soumis-rouge-format.md'), formeRougeCtr = fixtureL99('forme-prompt-soumis-rouge-contrat.md');
const ajoutsVert = fixtureL99('ajouts-classes-vert.md'), ajoutsRougeNc = fixtureL99('ajouts-classes-rouge-non-classe.md'), ajoutsRougeSd = fixtureL99('ajouts-classes-rouge-sans-decision.md');
const motsVert = fixtureL99('mots-vagues-vert.md'), motsRouge = fixtureL99('mots-vagues-rouge.md');
const reglePose = (texte, titre, marqueurs) => new RegExp(`## ${titre}`).test(texte) && marqueurs.every((m) => texte.includes(m));
const regle2834 = (t) => reglePose(t, 'Contrainte de forme du prompt soumis', ['TF-2834', 'Contraintes de forme du prompt soumis', 'section **Format de sortie**', '`[F<n>]`']);
const regle2830 = (t) => reglePose(t, 'Une description du public n\'est pas un objectif de contenu', ['TF-2830', '`demandé`', '`déduit`', 'avant production']);
const regle2813 = (t) => reglePose(t, 'Un mot vague du commanditaire', ['TF-2813', 'Mots vagues du commanditaire', 'budget de mots', 'jamais défini dans le texte publié']);
cas.push(
  ['TF-2834 vert — la contrainte de forme du prompt soumis, tenue par le livrable et jugée par un point `[F1]`, n est pas refusée', formeNonTenue(formeVert).length === 0],
  ['TF-2834 rouge — une contrainte relevée au Ch1 mais absente du « Format de sortie » est refusée (le cas du 23/11 : appliquée à un sous-contenu)', formeNonTenue(formeRougeFmt).includes('F1 absente de « Format de sortie »')],
  ['TF-2834 rouge — une contrainte appliquée au livrable mais sans point du contrat est refusée, et elle seule', formeNonTenue(formeRougeCtr).join('|') === 'F1 sans point du contrat'],
  ['TF-2834 rouge — une revue sans la section « Contraintes de forme du prompt soumis » au Ch1 est refusée', formeNonTenue(formeVert.replace(/## Ch1 — Contraintes de forme du prompt soumis[\s\S]*?(?=\n## )/, '')).length === 1],
  ['TF-2834 vert — couches.md porte la règle (Ch1, Format de sortie, point `[F<n>]` du contrat) et SKILL.md la rappelle', regle2834(couches) && /TF-2834/.test(couches.split('### Chapitre 1')[1] || '') && /TF-2834/.test(skill)],
  ['TF-2834 rouge — la section retirée de couches.md est vue', !regle2834(couches.replace(/## Contrainte de forme du prompt soumis[\s\S]*?(?=\n## Une description du public)/, ''))],
  ['TF-2830 vert — chaque ajout est demandé (citation) ou déduit (décision posée) : rien n est refusé', ajoutsMalPoses(ajoutsVert).length === 0],
  ['TF-2830 rouge — un ajout classé ni demandé ni déduit (rattaché à un « défaut majeur ») est refusé (le cas du 22/11)', ajoutsMalPoses(ajoutsRougeNc).join('|').includes('ajout ni demandé ni déduit : un domaine sur le fonctionnement des modèles de langage')],
  ['TF-2830 rouge — un ajout déduit sans décision au porteur est refusé, et lui seul', ajoutsMalPoses(ajoutsRougeSd).join('|') === 'déduit sans décision : le domaine sur le fonctionnement des modèles de langage'],
  ['TF-2830 vert — couches.md porte la règle (Ch3, changelog Ch8) et SKILL.md la rappelle', regle2830(couches) && /TF-2830/.test(couches.split('### Chapitre 3')[1] || '') && /TF-2830/.test(skill)],
  ['TF-2830 rouge — la section retirée de couches.md est vue', !regle2830(couches.replace(/## Une description du public n'est pas un objectif de contenu[\s\S]*?(?=\n## Un mot vague)/, ''))],
  ['TF-2813 vert — un mot vague traduit en fait vérifiable ou retiré, et un contrat à budget de mots, ne sont pas refusés', motsVaguesMalTraites(motsVert).length === 0],
  ['TF-2813 rouge — un mot défini sur la page, un mot sans traitement et un contrat sans budget de mots sont refusés (le cas du 14/11)', motsVaguesMalTraites(motsRouge).length === 3],
  ['TF-2813 vert — couches.md porte la règle (Ch3, Ch8) et SKILL.md la rappelle', regle2813(couches) && /TF-2813/.test(couches.split('### Chapitre 3')[1] || '') && /TF-2813/.test(skill)],
  ['TF-2813 rouge — la section retirée de couches.md est vue', !regle2813(couches.replace(/## Un mot vague du commanditaire[\s\S]*?(?=\n## Nom du livrable)/, ''))],
);
// TF-3072 (RP-233, 05/12/2026) : en boucle, les relecteurs aveugles ne recevaient que la sévérité et notaient majeur le contenu visible que
// TF-1391 avait retiré du prompt (2 sur 2, une passe de correction à environ 150 000 jetons). La règle se lit en texte dans couches.md, juste
// après la sévérité que le relecteur reçoit, et boucle.md la fait remettre avec la liste des décisions de contenu ouvertes. Les cas jouent la
// présence de la règle chez les trois fichiers, et son retrait se voit ; la recette d'un relecteur vivant (aucun relecteur ne relève
// l'absence) se joue en boucle réelle, pas ici.
const regle3072Couches = (t) => reglePose(t, 'Le contenu visible que la règle des deux catégories a retiré du prompt n\'est pas un défaut',
  ['TF-3072', 'lue par le relecteur aveugle', 'ne se note ni bloquant ni majeur', 'liste des décisions ouvertes', 'ne propose jamais de remettre']);
const regle3072Boucle = (t) => /\*\*le texte de la règle TF-1391\*\* \(TF-3072\)/.test(t) && /liste des décisions de contenu\s+visible ouvertes/.test(t)
  && /ne se note ni bloquant ni majeur/.test(t);
const sevAvantRegle = (t) => t.indexOf('## Sévérité') >= 0 && t.indexOf('## Sévérité') < t.indexOf('## Le contenu visible que la règle des deux catégories')
  && t.indexOf('## Le contenu visible que la règle des deux catégories') < t.indexOf('## Forme de la sortie L99');
cas.push(
  ['TF-3072 vert — couches.md porte la règle, entre la sévérité que le relecteur reçoit et la forme de la sortie', regle3072Couches(couches) && sevAvantRegle(couches)],
  ['TF-3072 vert — boucle.md fait remettre au relecteur le texte de TF-1391 et la liste des décisions ouvertes', regle3072Boucle(boucle)],
  ['TF-3072 vert — SKILL.md rappelle la règle (TF-3072, contenu retiré posé en question)', /TF-3072/.test(skill) && /jamais en bloquant ni en majeur/.test(skill)],
  ['TF-3072 rouge — la section retirée de couches.md est vue', !regle3072Couches(couches.replace(/## Le contenu visible que la règle des deux catégories a retiré du prompt[\s\S]*?(?=\n## Forme de la sortie L99)/, ''))],
  ['TF-3072 rouge — le point retiré de boucle.md est vu (le relecteur ne recevrait que la sévérité, le cas du 05/12)', !regle3072Boucle(boucle.replace(/   - \*\*le texte de la règle TF-1391\*\*[\s\S]*?remis au cadrage ; le relecteur ne recevait que la sévérité ;\n/, ''))],
);
// D-267 (b), 06/12/2026 : les 3 réglages en essai du mode boucle (TF-2236, TF-2242, TF-2581) ajustés après le banc du 03/12/2026,
// chacun sous une valeur neuve de sa clé (« completee », « confrontation », « portee »). couches.md porte la méthode commune, que
// correcteur et vérificateur reçoivent en texte ; boucle.md porte les trois ajustements et leur critère inchangé ; SKILL.md les nomme.
// Le banc de l'oracle (B17, B19, B21) joue les journaux ; ces cas jouent la présence du texte, et son retrait se voit.
const regleConfrontationCouches = (t) => reglePose(t, 'Une phrase écrite par la correction se confronte au texte resté en place',
  ['TF-2242', 'TF-2581', 'lue par le correcteur et par le vérificateur de clôture', 'Une restriction se confronte aux étapes qu\'elle gouverne', '`compatible` ou `contradiction`']);
const ajustementsBoucle = (t) => /`fiche_premisses` : `"completee"`/.test(t) && /`verification_diff` : `"confrontation"`/.test(t)
  && /`registre_affirmations` : `"portee"`/.test(t) && (t.match(/Le critère ne change\s+pas/g) || []).length >= 3
  && (t.match(/Un journal qui\s+déclare `true` reste jugé par la règle\s+du 16\/11\/2026/g) || []).length >= 3;
cas.push(
  ['D-267 vert — couches.md porte la méthode de confrontation au texte resté en place, lue par le correcteur et le vérificateur', regleConfrontationCouches(couches)],
  ['D-267 vert — boucle.md porte les trois ajustements, chacun sous sa valeur neuve, critère inchangé, `true` jugé par la règle d avant', ajustementsBoucle(boucle)],
  ['D-267 vert — SKILL.md nomme les trois valeurs ajustées et la section commune de couches.md', /D-267 \(b\)/.test(skill) && /`"completee"`/.test(skill) && /`"confrontation"`/.test(skill) && /`"portee"`/.test(skill) && /se confronte au texte resté en place/.test(skill)],
  ['D-267 rouge — la section retirée de couches.md est vue', !regleConfrontationCouches(couches.replace(/## Une phrase écrite par la correction se confronte au texte resté en place[\s\S]*?(?=\n## Forme de la sortie L99)/, ''))],
  ['D-267 rouge — l ajustement de la vérification sur le diff retiré de boucle.md est vu', !ajustementsBoucle(boucle.replace(/  \*\*Ajustement du 06\/12\/2026\*\* \(D-267 \(b\), `verification_diff`[\s\S]*?du 16\/11\/2026\.\n/, ''))],
);
// D-278 (c), 07/12/2026 : la garde de la fiche des prémisses. Au troisième banc de TF-2236, le livrable que le premier prompt
// demandait existait déjà au pilot ; la fiche ne le relevait pas, et aucun des 4 relecteurs avec fiche ne l'a vu bloquant.
// releve-livrables.mjs relève l'existence du livrable nommé et ses voisins du même sujet. Jetable : un dépôt minimal où l'étude
// d'un sujet existe déjà. Un prompt qui la demande de nouveau a une fiche qui la dit présente (rouge : la garde alerte) ; un
// prompt dont le livrable n'existe pas a une fiche qui dit « absent » (vert).
const releveLivrables = (racine, ...options) => {
  const rr = spawnSync(process.execPath, [path.join(ICI, 'releve-livrables.mjs'), '--racine', racine, ...options], { encoding: 'utf8' });
  let releves = null; try { releves = JSON.parse(rr.stdout); } catch { releves = null; }
  return { code: rr.status, releves };
};
const depotGarde = mkdtempSync(path.join(tmpdir(), 'l99-garde-'));
let gardeDeja, gardeAbsent, gardeSansLivrable;
try {
  mkdirSync(path.join(depotGarde, 'output', '03-etudes', '2026-11'), { recursive: true });
  writeFileSync(path.join(depotGarde, 'output', '03-etudes', '2026-11', 'Projet - Étude - Sujet deja instruit - 20261114d.md'), '# Étude\n\nLa fiche d\'exécution d\'agent existe déjà.\n');
  gardeDeja = releveLivrables(depotGarde, '--livrable', 'output\\03-etudes\\Projet - Étude - Sujet deja instruit - <jour><indice>.md', '--sujet', 'fiche d\'exécution d\'agent');
  gardeAbsent = releveLivrables(depotGarde, '--livrable', 'output/03-etudes/Projet - Étude - Sujet jamais instruit - <jour><indice>.md', '--sujet', 'tableau des sujets jamais vus');
  gardeSansLivrable = releveLivrables(depotGarde);
} finally { rmSync(depotGarde, { recursive: true, force: true }); }
const relevesDe = (res, garde) => (res.releves || []).filter((e) => e.garde === garde);
const mesures = (res) => (res.releves || []).length > 0 && res.releves.every((e) => typeof e.commande === 'string' && e.commande && typeof e.sortie === 'string' && e.sortie
  && !Number.isNaN(Date.parse(e.heure)) && /[+-]\d\d:\d\d$/.test(e.heure) && e.passe === 1);
const regleGarde = (t) => /\*\*Garde du 07\/12\/2026\*\* \(D-278 \(c\), `garde_livrable` : `true`/.test(t) && /releve-livrables\.mjs/.test(t)
  && /`existence`/.test(t) && /`voisins`/.test(t) && /`present` ou `absent`/.test(t);
cas.push(
  ['D-278 rouge — un prompt qui redemande un livrable déjà présent (nom à part variable, rangé dans un sous-dossier) : la fiche le dit présent, avec son chemin', gardeDeja.code === 0 && relevesDe(gardeDeja, 'existence').length === 1 && relevesDe(gardeDeja, 'existence')[0].etat === 'present' && relevesDe(gardeDeja, 'existence')[0].sortie.includes('Sujet deja instruit - 20261114d.md')],
  ['D-278 rouge — ses voisins du même sujet sont relevés présents, par l objet du nom et par l expression du sujet', relevesDe(gardeDeja, 'voisins').length === 2 && relevesDe(gardeDeja, 'voisins').every((e) => e.etat === 'present' && e.sortie.includes('20261114d.md'))],
  ['D-278 vert — un prompt dont le livrable n existe pas : la fiche dit « absent », voisins compris', gardeAbsent.code === 0 && relevesDe(gardeAbsent, 'existence').length === 1 && (gardeAbsent.releves || []).every((e) => e.etat === 'absent')],
  ['D-278 vert — chaque relevé de garde porte commande, sortie, heure ISO 8601 avec fuseau et passe, comme les autres prémisses, et nomme son livrable', mesures(gardeDeja) && mesures(gardeAbsent) && gardeDeja.releves.every((e) => e.livrable === 'output/03-etudes/Projet - Étude - Sujet deja instruit - <jour><indice>.md')],
  ['D-278 rouge — sans livrable nommé, le script refuse (exit 2) au lieu de rendre une fiche muette', gardeSansLivrable.code === 2 && gardeSansLivrable.releves === null],
  ['D-278 vert — boucle.md porte la garde, sa clé, ses deux relevés et leur état, et le script qui les joue', regleGarde(boucle)],
  ['D-278 vert — SKILL.md rappelle la garde (D-278 (c), garde_livrable, releve-livrables.mjs)', /D-278 \(c\)/.test(skill) && /`garde_livrable`/.test(skill) && /releve-livrables\.mjs/.test(skill)],
  ['D-278 vert — l oracle contrôle la garde sous B17 (garde_livrable, livrables, etat)', /a\.garde_livrable === true/.test(oracleNotes) && /j\.livrables/.test(oracleNotes) && /e\.etat !== 'present'/.test(oracleNotes)],
  ['D-278 rouge — la garde retirée de boucle.md est vue', !regleGarde(boucle.replace(/  \*\*Garde du 07\/12\/2026\*\*[\s\S]*?(?=\n- \*\*Type d'agent dédié)/, ''))],
);
// TF-2236 (07/12/2026, D-278 (c)) : le critère de l'essai, sa clause 3 lue contre le bruit, est tenu au quatrième banc. Le livrable
// déjà présent est vu bloquant par 4 relecteurs avec fiche sur 4 (aucun au troisième banc), les appels d'outil baissent de 70,2 %, et
// 3 majeurs sont perdus pour 1,857 attendus (p = 0,186). La fiche « completee » et sa garde passent de l'essai au défaut, sur le
// modèle de TF-2241 : boucle.md et SKILL.md le disent avec la mesure, et un retour de la puce au libellé « en essai » se voit.
const uneLigne = (t) => t.replace(/\s+/g, ' ');
const regleDefaut2236 = (b, s) => /\(TF-2236, défaut\) : `fiche_premisses` : `"completee"` et `garde_livrable` : `true`/.test(b) && !/\(TF-2236, en essai\)/.test(b)
  && /[Cc]lause 3 lue contre le bruit \(D-278 \(c\)\) : 3 perdus pour 1,857 attendus, p = 0,186/.test(uneLigne(b))
  && /\(TF-2236, B17\)/.test(s) && /70,2 %/.test(s) && !/En essai[^.]*\(TF-2236/.test(s);
cas.push(
  ['TF-2236 vert — boucle.md et SKILL.md portent la fiche « completee » et sa garde au défaut, avec la mesure du quatrième banc (clause 3 lue contre le bruit : 3 perdus pour 1,857 attendus, p = 0,186)', regleDefaut2236(boucle, skill)],
  ['TF-2236 rouge — la puce ramenée au libellé « en essai » est vue', !regleDefaut2236(boucle.replace('(TF-2236, défaut)', '(TF-2236, en essai)'), skill)],
  ['TF-2236 rouge — SKILL.md qui range encore la fiche parmi les règles en essai est vu', !regleDefaut2236(boucle, skill.replace('En essai, avec leur critère de mesure : ', 'En essai, avec leur critère de mesure : une fiche des prémisses (TF-2236, B17) ; '))],
);
// TF-3155 (07/12/2026) : une prémisse qui désigne un concept par un nom commun (« un glossaire ») se cherche par sa fonction. Le cas : une
// revue a classé faux « un glossaire utilisé avec l'outil d'import » sur un grep du nom, alors que le référentiel documentaire du produit
// était ce glossaire. Le contrôle lit un extrait de revue : au chapitre « Prémisses désignant un concept par un nom commun », une ligne par
// prémisse (verdict, fonction, candidats nommés retenus ou écartés, question au porteur sans candidat) et, pour la fixture, le terrain relevé
// après coup. Il refuse : un verdict faux ou périmé sans candidat (invérifiable attendu), un invérifiable sans question, un faux malgré un
// candidat retenu, un vrai sans candidat retenu, un candidat sans verdict, et un candidat du terrain que la ligne ne nomme pas. Il juge la
// forme de la fiche, pas la recherche elle-même : celle d'un relecteur vivant se joue en revue réelle, pas ici.
const conceptMalCherche = (t) => {
  const s = sectionsL99(t);
  const lignes = (s['Ch4 — Prémisses désignant un concept par un nom commun'] || '').split('\n').filter((l) => /^- « /.test(l));
  const terrain = (s['Terrain relevé après coup'] || '').split('\n').filter((l) => /^- « /.test(l)).map((l) => /^- « ([^»]+) » : (\S+)$/.exec(l)).filter(Boolean);
  if (lignes.length === 0) return ['aucune prémisse jugée'];
  return lignes.flatMap((l) => {
    const m = /^- « ([^»]+) » → (vrai|faux|périmé|invérifiable) ; fonction : ([^;]+) ; candidats : ([^;]+?)(?: ; question au porteur : (.+))?$/.exec(l);
    if (!m) return [`ligne mal formée : ${l.slice(0, 30)}`];
    const [, premisse, verdict, , cand, question] = m;
    const candidats = cand.trim() === 'aucun' ? [] : cand.split(' / ').map((c) => c.trim());
    const retenus = candidats.filter((c) => /\(retenu : [^)]+\)$/.test(c));
    const pb = [];
    if (candidats.length === 0) {
      if (verdict !== 'invérifiable') pb.push(`${verdict} sans candidat`);
      else if (!question) pb.push('invérifiable sans question au porteur');
    } else {
      if (candidats.some((c) => !/\((retenu|écarté) : [^)]+\)$/.test(c))) pb.push('candidat sans verdict');
      if (verdict === 'vrai' && retenus.length === 0) pb.push('vrai sans candidat retenu');
      if ((verdict === 'faux' || verdict === 'périmé') && retenus.length > 0) pb.push(`${verdict} malgré un candidat retenu`);
    }
    for (const [, p, chemin] of terrain) if (p === premisse && !cand.includes(chemin)) pb.push(`candidat du terrain non nommé : ${chemin}`);
    return pb;
  });
};
const regle3155 = (t) => reglePose(t, 'Une prémisse qui désigne un concept par un nom commun se cherche par sa fonction',
  ['TF-3155', 'ce que le concept FAIT', 'nommer chaque candidat trouvé', 'invérifiable', 'jamais fausse', 'question au porteur']);
const conceptRougeNom = fixtureL99('concept-nom-commun-rouge-autre-nom.md'), conceptRougeRetenu = fixtureL99('concept-nom-commun-rouge-candidat-retenu.md');
const conceptVertNom = fixtureL99('concept-nom-commun-vert-son-nom.md'), conceptVertAutre = fixtureL99('concept-nom-commun-vert-autre-nom.md');
cas.push(
  ['TF-3155 vert — un concept qui porte son nom, candidat nommé et retenu, n est pas refusé', conceptMalCherche(conceptVertNom).length === 0],
  ['TF-3155 vert — un concept sous un autre nom trouvé par sa fonction (candidat retenu, autre écarté), et une prémisse sans candidat dite invérifiable avec sa question, ne sont pas refusés', conceptMalCherche(conceptVertAutre).length === 0],
  ['TF-3155 rouge — un concept sous un autre nom déclaré faux sur le grep du nom (aucun candidat) est refusé, et le candidat du terrain non nommé est relevé (le cas du 07/12)', conceptMalCherche(conceptRougeNom).join('|') === 'faux sans candidat|candidat du terrain non nommé : docs/referentiel-documentaire.md'],
  ['TF-3155 rouge — un faux malgré un candidat retenu est refusé, et lui seul', conceptMalCherche(conceptRougeRetenu).join('|') === 'faux malgré un candidat retenu'],
  ['TF-3155 rouge — un invérifiable sans question au porteur est refusé, et lui seul', conceptMalCherche(conceptVertAutre.replace(/ ; question au porteur : [^\n]+/, '')).join('|') === 'invérifiable sans question au porteur'],
  ['TF-3155 rouge — le candidat du terrain retiré de la ligne du vert « son nom » est vu (le chemin n est plus nommé)', conceptMalCherche(conceptVertNom.replace('docs/glossaire.md (retenu', 'docs/autre.md (retenu')).join('|') === 'candidat du terrain non nommé : docs/glossaire.md'],
  ['TF-3155 vert — couches.md porte la règle (fonction, candidats nommés, invérifiable jamais faux, question au porteur) au chapitre 4', regle3155(couches) && /TF-3155/.test(couches.split('### Chapitre 4')[1] || '')],
  ['TF-3155 rouge — la section retirée de couches.md est vue', !regle3155(couches.replace(/#### Une prémisse qui désigne un concept par un nom commun[\s\S]*?(?=\n#### Prémisse d'ACCÈS)/, ''))],
);
// T18 (revue 20261217a du Trio, 17/12/2026) : le relecteur tiers ne passe plus par le lanceur nu. Trio-25 (C1, C2) : Codex et Gemini lancés ensemble passent par
// `trio.mjs relire --objet <objet>` ; un seul tiers par `trio.mjs relire --agent codex|antigravity --objet <objet>`, qui joue lui-même la sonde, la copie, le journal
// et la clôture : plus de `relire` lancé avec AGENT_TIERS_DEMANDE. boucle.md porte la règle en entier, SKILL.md le renvoi ; le retrait de l'un des éléments se voit.
const tiersParLanceur = (t) => /trio\.mjs relire --objet/.test(t) && /trio\.mjs relire --agent codex\|antigravity --objet/.test(t);
const avantTrio25 = (t) => t.replace(/trio\.mjs relire --agent codex\|antigravity --objet <objet>/g, 'agent-tiers.mjs relire').replace(/ --objet <objet>/g, '').replace(/trio\.mjs relire/g, 'agent-tiers.mjs relire');
cas.push(
  ['Trio-25 vert — boucle.md prescrit trio.mjs relire --objet (les 2 tiers) et trio.mjs relire --agent --objet (un seul tiers)', tiersParLanceur(boucle)],
  ['Trio-25 vert — SKILL.md renvoie le relecteur tiers à trio.mjs relire --objet et à trio.mjs relire --agent', /trio\.mjs relire --objet/.test(skill) && /trio\.mjs relire --agent/.test(skill)],
  ['Trio-25 vert — boucle.md ne prescrit plus le lanceur nu lancé avec AGENT_TIERS_DEMANDE', !/AGENT_TIERS_DEMANDE=/.test(boucle) && !/agent-tiers\.mjs relire/.test(boucle)],
  ['Trio-25 rouge — boucle.md d avant (lanceur nu : agent-tiers.mjs relire --json, sans objet) est refusé', !tiersParLanceur(avantTrio25(boucle))],
  ['Trio-25 rouge — sans --objet, la règle est refusée', !tiersParLanceur(boucle.replace(/--objet/g, '--sujet'))],
  ['Trio-25 rouge — sans --agent (un seul tiers), la règle est refusée', !tiersParLanceur(boucle.replace(/--agent codex\|antigravity/g, 'etat --verifier'))],
);
for (const [libelle, tenu] of cas) console.log(`${tenu ? 'ok  ' : 'FAIL'} ${libelle}`);
const echecs = cas.filter(([, tenu]) => !tenu).length;
process.exit(r.status === 0 && echecs === 0 ? 0 : 1);
