#!/usr/bin/env node
// self-test.mjs — garde des gabarits de github-repo-analyzer (TF-3057, décision D-274 (a) du 05/12/2026).
//
// Le skill est entré dans la forge avec deux défauts de gabarit que la Factory interdit : l'effort de
// reprise prescrit en « jours-homme » (TF-0408 : l'effort parle en complexité × durée, contrôles E8
// d'oracle-etude-opportunite et S10 d'oracle-synthese) et un émoji en tête de puce (règle d'écriture
// n° 9, EC-4 d'oracle-ecriture). Cette recette les tient, dans les deux sens :
//   vert  : le skill tel que livré passe, et les formulations voisines légitimes (une durée de fait,
//           « 90j » de collecte, un drapeau en texte) ne sont pas refusées ;
//   rouge : chaque variante fautive, posée sur une copie jetable du skill, échoue sur SA règle.
//
// Règles : J1 aucun effort en jours-homme ni en jours chiffrés sur une ligne de coût ou d'estimation ·
//          J2 aucun émoji en tête de puce ou de ligne · J3 les trois lignes d'effort portent complexité et durée.
//
// Usage : node scripts/self-test.mjs                  recette complète, exit 0 si tout passe
//         node scripts/self-test.mjs --dossier <skill> juge un dossier de skill, exit 1 s'il porte un défaut
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const SKILL = join(ICI, '..');

// Les marqueurs de ligne d'estimation sont ceux d'E8 (oracle-etude-opportunite), plus « effort ».
const MARQUEUR_ESTIMATION = /co[uû]t|estimation|effort|charge estimée/i;
const JOURS_HOMME = /jours?[- ]hommes?|\bj\/h\b|\bj[- ]h\b|\bJH\b|man[- ]?days?|person[- ]?days?/i;
const JOURS_CHIFFRES = /(?:\d+(?:[.,]\d+)?|½)\s*(?:à\s*\d+(?:[.,]\d+)?\s*)?j(?:ours?)?\b/i;
const EMOJI_EN_TETE = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?\p{Extended_Pictographic}/u;
const LIGNES_D_EFFORT = [/Réutilisation directe\*\*/, /Adaptation au contexte Digit-AI\*\*/, /Industrialisation client\*\*/];

function fichiersMd(dossier) {
  const sortie = [];
  const marcher = (rel) => {
    for (const e of readdirSync(join(dossier, rel), { withFileTypes: true })) {
      if (e.isDirectory()) { if (e.name !== 'node_modules') marcher(join(rel, e.name)); }
      else if (e.name.endsWith('.md')) sortie.push(join(rel, e.name));
    }
  };
  marcher('');
  return sortie.sort();
}

/** Les défauts d'un dossier de skill : [{ regle, fichier, ligne, texte }]. */
export function defauts(dossier) {
  const rendu = [];
  for (const chemin of fichiersMd(dossier)) {
    const rel = chemin.split('\\').join('/');
    const lignes = readFileSync(join(dossier, chemin), 'utf8').replace(/\r\n/g, '\n').split('\n');
    lignes.forEach((l, i) => {
      const pose = (regle) => rendu.push({ regle, fichier: rel, ligne: i + 1, texte: l.trim().slice(0, 90) });
      if (JOURS_HOMME.test(l) || (MARQUEUR_ESTIMATION.test(l) && JOURS_CHIFFRES.test(l))) pose('J1');
      if (EMOJI_EN_TETE.test(l)) pose('J2');
    });
    if (rel.endsWith('references/pipeline-detail.md')) {
      for (const motif of LIGNES_D_EFFORT) {
        const ligne = lignes.find((l) => motif.test(l) && /^\s*-\s/.test(l));
        if (!ligne) rendu.push({ regle: 'J3', fichier: rel, ligne: 0, texte: `ligne d'effort absente : ${motif.source}` });
        else if (!/complexité/i.test(ligne) || !/durée/i.test(ligne)) rendu.push({ regle: 'J3', fichier: rel, ligne: lignes.indexOf(ligne) + 1, texte: ligne.trim().slice(0, 90) });
      }
    }
  }
  return rendu;
}

function main() {
  const i = process.argv.indexOf('--dossier');
  if (i !== -1) {
    const dossier = process.argv[i + 1];
    if (!dossier || !existsSync(dossier)) { console.error('usage : node scripts/self-test.mjs --dossier <dossier du skill>'); process.exit(2); }
    const d = defauts(dossier);
    for (const x of d) console.log(`${x.regle} ${x.fichier}:${x.ligne} ${x.texte}`);
    console.log(d.length ? `FAIL — ${d.length} défaut(s)` : 'PASS — aucun défaut de gabarit');
    process.exit(d.length ? 1 : 0);
  }

  let ok = 0;
  let ko = 0;
  const verifier = (nom, vrai) => { if (vrai) ok++; else { ko++; console.log('ECHEC', nom); } };

  // Vert : le skill tel que livré.
  const livre = defauts(SKILL);
  verifier(`le skill livré ne porte aucun défaut (${livre.length} : ${livre.map((x) => `${x.regle} ${x.fichier}:${x.ligne}`).join(', ')})`, livre.length === 0);

  const tmp = mkdtempSync(join(tmpdir(), 'github-repo-analyzer-selftest-'));
  let n = 0;
  const copie = (nom) => { const d = join(tmp, `${nom}-${++n}`); cpSync(SKILL, d, { recursive: true }); return d; };
  const ajouter = (dossier, rel, ligne) => {
    const p = join(dossier, rel);
    writeFileSync(p, readFileSync(p, 'utf8') + `\n${ligne}\n`);
  };
  const PIPELINE = join('references', 'pipeline-detail.md');
  try {
    // Vert : formulations voisines légitimes, jamais refusées.
    const verts = {
      'une collecte sur 90j (fait daté, hors ligne de coût)': ['SKILL.md', 'Commits sur 90j, dernier commit à 3 jours.'],
      'un drapeau en texte': [PIPELINE, '- Bloquant : licence incompatible'],
      'une estimation à l’échelle': [PIPELINE, '- Coût de reprise : complexité moyen · durée long'],
      'un émoji hors tête de ligne': ['SKILL.md', 'La note est présentée avec un repère ✅ au milieu de la phrase.'],
    };
    for (const [nom, [rel, ligne]] of Object.entries(verts)) {
      const d = copie('vert');
      ajouter(d, rel, ligne);
      const x = defauts(d);
      verifier(`vert — ${nom} n'est pas refusé (${x.map((y) => y.regle).join(',')})`, x.length === 0);
    }

    // Rouge : chaque variante échoue sur sa règle, et sur elle seule.
    const rouges = [
      ['J1', 'l’ancienne ligne « X jours-homme »', PIPELINE, '- **Réutilisation directe** (installation) : X jours-homme'],
      ['J1', 'jour-homme au singulier', PIPELINE, 'Effort de reprise : 1 jour-homme'],
      ['J1', 'j/h', PIPELINE, 'Reprise estimée à 3 j/h'],
      ['J1', 'jours chiffrés sur une ligne de coût', 'SKILL.md', 'Coût : 2-3 jours'],
      ['J1', 'jours chiffrés sur une ligne d’estimation', PIPELINE, 'Estimation : 4 j'],
      ['J2', 'l’ancien drapeau rouge', PIPELINE, '- \u{1F534} Secret exposé'],
      ['J2', 'une croix en tête de puce', 'SKILL.md', '- \u274C Lire uniquement le README'],
      ['J2', 'un émoji en tête de puce numérotée', PIPELINE, '1. \u{1F534} Licence incompatible'],
      ['J2', 'un émoji en tête de ligne', 'SKILL.md', '\u26A0\uFE0F Attention'],
    ];
    for (const [regle, nom, rel, ligne] of rouges) {
      const d = copie('rouge');
      ajouter(d, rel, ligne);
      const x = defauts(d);
      verifier(`rouge — ${nom} échoue sur ${regle} seule (${x.map((y) => y.regle).join(',') || 'rien'})`, x.length > 0 && x.every((y) => y.regle === regle));
    }

    // Rouge J3 : une ligne d'effort sans l'échelle, et une ligne d'effort retirée.
    const sansEchelle = copie('rouge-j3a');
    const p = join(sansEchelle, PIPELINE);
    writeFileSync(p, readFileSync(p, 'utf8').replace(/(Réutilisation directe\*\*[^\n]*?) : complexité[^\n]*/, '$1 : à estimer'));
    const xa = defauts(sansEchelle);
    verifier(`rouge — une ligne d'effort sans complexité ni durée échoue sur J3 (${xa.map((y) => y.regle).join(',') || 'rien'})`, xa.length > 0 && xa.every((y) => y.regle === 'J3'));
    const sansLigne = copie('rouge-j3b');
    const q = join(sansLigne, PIPELINE);
    writeFileSync(q, readFileSync(q, 'utf8').split('\n').filter((l) => !/Industrialisation client\*\*/.test(l)).join('\n'));
    const xb = defauts(sansLigne);
    verifier(`rouge — une ligne d'effort retirée échoue sur J3 (${xb.map((y) => y.regle).join(',') || 'rien'})`, xb.length > 0 && xb.every((y) => y.regle === 'J3'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  console.log(ko ? `SELF-TEST FAIL — ${ko} échec(s), ${ok} contrôle(s) vert(s)` : `SELF-TEST PASS — ${ok} contrôles (gabarits sans jours-homme ni émoji en puce, échelle complexité × durée tenue)`);
  process.exit(ko ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
