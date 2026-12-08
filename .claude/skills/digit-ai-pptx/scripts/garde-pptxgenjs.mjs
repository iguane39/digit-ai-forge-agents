#!/usr/bin/env node
// garde-pptxgenjs — refuse, ou remplace, une géométrie que PowerPoint ne connaît pas, avant qu'elle soit écrite (TF-3164).
// Node pur, zéro dépendance, déterministe.
//
// LE FAIT (retour RP-246 du 08/12/2026, lot digit-ai-marketing 20261208a). La constante `FOLDED_CORNER` de
// pptxgenjs 4.0.1 vaut « folderCorner », que ST_ShapeType (ECMA-376) ne contient pas : le lot rapporte que
// PowerPoint refuse d'ouvrir le fichier entier, et oracle-pptx le jugeait PASS. Mesure du 08/12/2026 : sur les 184
// constantes de `pptx.shapes`, 5 écrivent un `prst` hors liste (FOLDED_CORNER, LINE_CALLOUT_4,
// LINE_CALLOUT_4_BORDER_AND_ACCENT_BAR, LINE_CALLOUT_4_NO_BORDER, LINE_CALLOUT_4_ACCENT_BAR). La règle PG1
// d'oracle-pptx les refuse sur le fichier ; ce garde les arrête AVANT l'écriture, là où le script de construction
// appelle pptxgenjs, avec le message qui dit pourquoi.
//
// Les valeurs ne vivent pas ici (loi n° 4) : la liste des géométries valides et les constantes fautives sont lues dans
// quality-oracles/references/geometries-ooxml.json. Sans ce fichier, le garde REFUSE de juger (il ne retombe sur aucune
// liste écrite en dur).
//
// DEUX USAGES.
//   1. Dans le script de construction (le garde s'applique à l'exécution) :
//        import PptxGenJS from 'pptxgenjs';
//        import { poserGarde } from '<skill digit-ai-pptx>/scripts/garde-pptxgenjs.mjs';
//        const pptx = poserGarde(new PptxGenJS());          // remplace la constante fautive qui a un équivalent, refuse les autres
//        const pptx = poserGarde(new PptxGenJS(), { remplacer: false });   // refuse toute géométrie hors liste
//      Chaque `addShape` de chaque diapositive passe par le garde ; une géométrie hors liste sans équivalent lève une erreur
//      qui dit pourquoi. Un remplacement s'annonce sur stderr, il ne se fait jamais en silence.
//   2. Sur le texte d'un script de construction, avant de le lancer :
//        node scripts/garde-pptxgenjs.mjs <script.mjs|.cjs|.js> [...]
//      Exit 0 aucun nom fautif ; 1 un nom fautif cité (fichier:ligne et pourquoi) ; 2 usage ou liste introuvable.
//      Les lignes de commentaire ne comptent pas. Un nom construit à l'exécution (concaténation) échappe à ce contrôle :
//      c'est l'usage 1, ou la règle PG1 d'oracle-pptx sur le fichier produit, qui le voit.
//
// CE QU'IL NE FAIT PAS. Il ne couvre pas les formes d'un masque (`defineSlideMaster`, objets déclaratifs), ni une forme
// ajoutée par un autre moyen que `addShape` ; la règle PG1 d'oracle-pptx les juge sur le fichier produit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
export const LISTE_PAR_DEFAUT = path.join(ICI, '..', '..', 'quality-oracles', 'references', 'geometries-ooxml.json');

/** Lit la donnée ; lève une erreur qui dit où elle a cherché si elle manque ou ne se lit pas. */
export function chargerGeometries(chemin = LISTE_PAR_DEFAUT) {
  let d;
  try { d = JSON.parse(fs.readFileSync(chemin, 'utf8')); } catch (e) {
    throw new Error(`liste des géométries OOXML illisible (${chemin.replace(/\\/g, '/')}) : ${e.message}. Le garde ne retombe sur aucune liste écrite en dur : le skill quality-oracles doit être présent à côté de digit-ai-pptx, ou la liste désignée par l'option « liste ».`);
  }
  if (!Array.isArray(d.geometries) || !d.geometries.length || !d.constantes_pptxgenjs_fautives || typeof d.constantes_pptxgenjs_fautives.valeurs !== 'object') {
    throw new Error(`liste des géométries OOXML mal formée (${chemin.replace(/\\/g, '/')}) : « geometries » et « constantes_pptxgenjs_fautives.valeurs » sont attendues`);
  }
  return { valides: new Set(d.geometries), fautives: d.constantes_pptxgenjs_fautives.valeurs, version: d.constantes_pptxgenjs_fautives.version_de_pptxgenjs };
}

/** Le message qui dit pourquoi une géométrie est refusée, avec le remède quand il existe. */
export function messageRefus(prst, donnee) {
  const connue = donnee.fautives[prst];
  const base = `géométrie « ${prst} » refusée : ST_ShapeType (ECMA-376) ne la contient pas, et PowerPoint refuse d'ouvrir le fichier entier qui l'écrit (RP-246, rapporté par le lot du 08/12/2026).`;
  if (connue) {
    return `${base} Elle vient de la constante ${connue.constante} de pptxgenjs ${donnee.version}.` + (connue.remplacement ? ` Passer la chaîne « ${connue.remplacement} » à addShape.` : ` ${connue.note}.`);
  }
  const proche = [...donnee.valides].find((v) => v.toLowerCase() === String(prst).toLowerCase());
  return `${base} ` + (proche ? `La casse compte : « ${proche} ».` : 'Choisir une valeur de quality-oracles/references/geometries-ooxml.json.');
}

/**
 * Pose le garde sur une instance de pptxgenjs : chaque `addShape` de chaque diapositive est jugé avant l'écriture.
 * `remplacer` (défaut vrai) : une constante fautive qui a un équivalent exact est remplacée, et le dit sur stderr ;
 * faux : toute géométrie hors liste est refusée. Une géométrie hors liste sans équivalent est toujours refusée.
 */
export function poserGarde(pptx, { remplacer = true, liste = LISTE_PAR_DEFAUT, journal = (m) => process.stderr.write(m + '\n') } = {}) {
  const donnee = chargerGeometries(liste);
  const addSlide = pptx.addSlide.bind(pptx);
  pptx.addSlide = (...args) => {
    const slide = addSlide(...args);
    const addShape = slide.addShape.bind(slide);
    slide.addShape = (forme, ...reste) => {
      if (typeof forme !== 'string' || donnee.valides.has(forme)) return addShape(forme, ...reste);
      const connue = donnee.fautives[forme];
      if (remplacer && connue && connue.remplacement) {
        journal(`garde-pptxgenjs : ${messageRefus(forme, donnee)} Remplacée par « ${connue.remplacement} ».`);
        return addShape(connue.remplacement, ...reste);
      }
      throw new Error('garde-pptxgenjs : ' + messageRefus(forme, donnee));
    };
    return slide;
  };
  return pptx;
}

/** Cherche, dans le texte d'un script, les noms fautifs (constante ou valeur) hors des lignes de commentaire. */
export function verifierSource(texte, donnee, nom = 'script') {
  const noms = [];
  for (const [prst, v] of Object.entries(donnee.fautives)) {
    noms.push({ jeton: v.constante, prst });
    noms.push({ jeton: prst, prst });
  }
  const trouves = [];
  texte.split(/\r?\n/).forEach((ligne, i) => {
    const t = ligne.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('#')) return;
    for (const { jeton, prst } of noms) {
      const re = new RegExp(`(?<![A-Za-z0-9_])${jeton.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`);
      if (re.test(ligne)) trouves.push({ ou: `${nom}:${i + 1}`, jeton, message: messageRefus(prst, donnee) });
    }
  });
  return trouves;
}

// ---------------------------------------------------------------- ligne de commande
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const iListe = args.indexOf('--liste');
  const liste = iListe >= 0 ? args[iListe + 1] : LISTE_PAR_DEFAUT;
  const fichiers = args.filter((a, i) => !a.startsWith('--') && !(iListe >= 0 && i === iListe + 1));
  if (!fichiers.length) { console.error('usage : node garde-pptxgenjs.mjs [--liste <geometries-ooxml.json>] <script de construction> [...]'); process.exit(2); }
  let donnee;
  try { donnee = chargerGeometries(liste); } catch (e) { console.error('garde-pptxgenjs : ' + e.message); process.exit(2); }
  const constats = [];
  for (const f of fichiers) {
    if (!fs.existsSync(f)) { console.error(`garde-pptxgenjs : fichier absent : ${f}`); process.exit(2); }
    constats.push(...verifierSource(fs.readFileSync(f, 'utf8'), donnee, f.replace(/\\/g, '/')));
  }
  process.stdout.write(JSON.stringify({ outil: 'garde-pptxgenjs', fichiers: fichiers.length, verdict: constats.length ? 'FAIL' : 'PASS', constats }, null, 2) + '\n');
  process.exit(constats.length ? 1 : 0);
}
