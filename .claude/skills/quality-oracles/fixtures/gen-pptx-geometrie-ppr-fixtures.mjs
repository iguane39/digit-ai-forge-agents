#!/usr/bin/env node
// Génération scriptée des fixtures « géométrie hors ST_ShapeType » (règle PG1, TF-3164) et « <a:pPr> intermédiaire »
// (règle PP1, TF-3165) d'oracle-pptx. Tout est FICTIF. Decks produits par un VRAI pptxgenjs 4.0.1 : ces deux défauts sont ceux
// de la bibliothèque, un zip écrit à la main n'en prouverait pas l'existence (retours RP-246 et RP-247 du lot du 08/12/2026).
//
// Sorties, dans ce dossier :
//   pptx-geometrie-red.pptx    deux diapositives : la constante FOLDED_CORNER (écrit prst="folderCorner") et la constante
//                              LINE_CALLOUT_4 (écrit prst="borderCallout4") ; ni l'une ni l'autre n'est dans ST_ShapeType ;
//   pptx-geometrie-green.pptx  les mêmes diapositives, bâties à travers le garde de digit-ai-pptx (scripts/garde-pptxgenjs.mjs) :
//                              FOLDED_CORNER est remplacée par « foldedCorner », la bulle par « borderCallout3 » (le remède du
//                              message, joué) ; le fichier est valide ;
//   pptx-ppr-red.pptx          un paragraphe à trois passages et un titre à deux passages : pptxgenjs écrit un <a:pPr> par
//                              passage, au milieu du paragraphe ;
//   pptx-ppr-green.pptx        le deck rouge passé par digit-ai-pptx/scripts/retirer-ppr-intermediaires.py (le remède, joué) ;
//   pptx-ppr-champ-green.pptx  le deck vert où un champ <a:fld> porte son propre <a:pPr>, à sa place (CT_TextField) : PP1 ne le compte pas.
// Rejouable : node gen-pptx-geometrie-ppr-fixtures.mjs <dossier qui contient node_modules/pptxgenjs>
// (sans argument, pptxgenjs est cherché depuis ce dossier, puis en global).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const racine = process.argv[2] ? path.resolve(process.argv[2]) + path.sep : ICI + path.sep;
const PptxGenJS = createRequire(racine)('pptxgenjs');
const SKILL_PPTX = path.join(ICI, '..', '..', 'digit-ai-pptx', 'scripts');
const { poserGarde } = await import(pathToFileURL(path.join(SKILL_PPTX, 'garde-pptxgenjs.mjs')).href);

const FR = { lang: 'fr-FR' };

function deckGeometrie(avecGarde) {
  const base = new PptxGenJS();
  const p = avecGarde ? poserGarde(base, { journal: () => {} }) : base;
  const s1 = p.addSlide();
  s1.addText('Fiche d\'étape', { x: 0.5, y: 0.3, w: 9, h: 0.5, fontSize: 22, bold: true, ...FR });
  s1.addShape(p.shapes.FOLDED_CORNER, { x: 0.5, y: 1.2, w: 3, h: 2, fill: { color: 'FFF4CC' }, line: { color: 'B08A00', width: 1 } });
  s1.addShape(p.shapes.RECTANGLE, { x: 4, y: 1.2, w: 3, h: 2, fill: { color: 'DDE3EC' } });
  const s2 = p.addSlide();
  s2.addText('Bulle d\'explication', { x: 0.5, y: 0.3, w: 9, h: 0.5, fontSize: 22, bold: true, ...FR });
  // rouge : la constante de pptxgenjs, qui écrit borderCallout4 ; verte : le remède du message, une bulle que la norme connaît
  s2.addShape(avecGarde ? 'borderCallout3' : p.shapes.LINE_CALLOUT_4, { x: 0.5, y: 1.2, w: 4, h: 1.5, fill: { color: 'FFFFFF' }, line: { color: '3355CC', width: 1 } });
  s2.addShape(p.shapes.OVAL, { x: 5.5, y: 1.2, w: 2, h: 1.5, fill: { color: 'DDE3EC' } });
  return p;
}

function deckPpr() {
  const p = new PptxGenJS();
  const s = p.addSlide();
  // un titre à deux passages (le second passage termine la ligne)
  s.addText([
    { text: 'Le déploiement tient ', options: { align: 'left' } },
    { text: 'en trois étapes', options: { align: 'left', bold: true } },
  ], { x: 0.5, y: 0.3, w: 9, h: 0.6, fontSize: 22, align: 'left', ...FR });
  // un paragraphe à trois passages (texte, code en ligne, texte), puis un second paragraphe
  s.addText([
    { text: 'Le fichier ', options: { align: 'left' } },
    { text: 'config.json', options: { fontFace: 'Courier New', align: 'left' } },
    { text: ' porte la clé de version.', options: { align: 'left', breakLine: true } },
    { text: 'Chaque étape est validée par le comité.', options: { align: 'left' } },
  ], { x: 0.5, y: 1.2, w: 9, h: 1.5, fontSize: 14, align: 'left', lineSpacingMultiple: 1.2, ...FR });
  return p;
}

const sorties = [];
for (const [nom, deck] of [['pptx-geometrie-red.pptx', deckGeometrie(false)], ['pptx-geometrie-green.pptx', deckGeometrie(true)], ['pptx-ppr-red.pptx', deckPpr()]]) {
  const cible = path.join(ICI, nom);
  if (fs.existsSync(cible)) fs.rmSync(cible);
  await deck.writeFile({ fileName: cible });
  sorties.push(cible);
}
// pptx-ppr-green : le remède, joué sur le deck rouge
const verte = path.join(ICI, 'pptx-ppr-green.pptx');
if (fs.existsSync(verte)) fs.rmSync(verte);
const py = process.platform === 'win32' ? 'python' : 'python3';
const r = spawnSync(py, [path.join(SKILL_PPTX, 'retirer-ppr-intermediaires.py'), path.join(ICI, 'pptx-ppr-red.pptx'), '--out', verte], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
if (r.status !== 0) { console.error('retirer-ppr-intermediaires.py a échoué :', r.stdout, r.stderr); process.exit(1); }
console.log(r.stdout.trim());
// pptx-ppr-champ-green : le deck propre où un champ <a:fld> porte son propre <a:pPr>, à sa place (CT_TextField : rPr, pPr, t). Mesuré le
// 08/12/2026 sur la page de notes d'un deck réenregistré par PowerPoint : un contrôle qui compte tous les <a:pPr> du paragraphe le refuserait à tort.
const champ = path.join(ICI, 'pptx-ppr-champ-green.pptx');
if (fs.existsSync(champ)) fs.rmSync(champ);
const rc = spawnSync(py, ['-c', [
  'import sys, zipfile',
  'src, dst = sys.argv[1:3]',
  'fld = \'<a:fld id="{5A0B0001-0000-4000-8000-000000000001}" type="slidenum"><a:rPr lang="fr-FR"/><a:pPr algn="r"/><a:t>1</a:t></a:fld>\'',
  'with zipfile.ZipFile(src) as zi, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zo:',
  '    for info in zi.infolist():',
  '        d = zi.read(info.filename)',
  '        if info.filename == "ppt/slides/slide1.xml":',
  '            t = d.decode("utf-8")',
  '            assert "</a:r>" in t, "aucun passage"',
  '            d = t.replace("</a:r>", "</a:r>" + fld, 1).encode("utf-8")',
  '        zo.writestr(info, d)',
].join('\n'), verte, champ], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
if (rc.status !== 0) { console.error('le deck à champ n\'a pas pu s\'écrire :', rc.stderr); process.exit(1); }
for (const f of [...sorties, verte, champ]) console.log('écrit :', path.basename(f));
