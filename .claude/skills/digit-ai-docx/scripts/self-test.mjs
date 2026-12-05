#!/usr/bin/env node
// self-test — digit-ai-docx (TF-1027). Double sens, zéro dépendance, rejouable.
//
//   VERT  un plan de mémoire technique rendu sur une marque synthétique : oracle-docx PASS (D1-D6,
//         D6 déléguée au verifier-ooxml.py du pilot) ; relecture par une bibliothèque TIERCE
//         (python-docx) quand elle est installée — titres, puces et tableau retrouvés ;
//   ROUGE quatre paquets abîmés à partir du vert, chacun pour UNE raison, et chacun doit tomber
//         sur SA règle : w:sectPr en tête du corps (D5), w:pPr après un run (D5), styles.xml
//         retiré sous sa relation (D3), corps tronqué (D4) ;
//   ROUGE une marque sans police de corps : le rendu REFUSE (exit 2) au lieu d'inventer ;
//   TRAME le vert sert de trame imposée à un second plan : oracle PASS, styles.xml repris OCTET
//         pour OCTET, format de page repris, relevé qui retrouve les styles de titre.
// Sortie JSON · exit 0 = tout conforme, 1 = un cas au moins en échec.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ecrireZip, lireZip } from './lib-zip.mjs';
import { juger, wordInstalle, limiteOuvertureWord } from './oracle-docx.mjs';
import { rendreSurMarque, rendreSurTrame, lireMarque, relever } from './rendre-docx.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const F = path.resolve(ICI, '..', 'fixtures');
const cas = [];
const non_juge = [];
const verif = (nom, ok, detail = '') => cas.push({ nom, ok: !!ok, detail: String(detail).slice(0, 300) });
const regles = (r) => r.findings.filter((f) => f.sev === 'bloquant').map((f) => f.msg.split(' — ')[0]);

const plan = JSON.parse(fs.readFileSync(path.join(F, 'plan-memoire.json'), 'utf8'));
const vert = rendreSurMarque(plan, lireMarque(path.join(F, 'marque')));
const jv = juger(vert.buffer, 'vert.docx');
verif('VERT — le mémoire rendu sur la marque passe D1-D6', jv.findings.length === 0, JSON.stringify(jv.findings));
const d6 = jv.non_juge.find((n) => n.startsWith('D6 NON JUGÉE'));
if (d6) non_juge.push(d6); else verif('VERT — D6 jouée par le verifier-ooxml.py du pilot', jv.mesure.drawingml_controles !== undefined, JSON.stringify(jv.mesure));
verif('VERT — deux rendus du même plan donnent les mêmes octets', rendreSurMarque(plan, lireMarque(path.join(F, 'marque'))).buffer.equals(vert.buffer));

// TF-2062 — la limite « ouverture réelle dans Word » dit ce que le POSTE a, jamais un « aucun Word » en dur.
// Le 02/11/2026, l'oracle affirmait « aucun Word sur le poste de recette » sur un poste où Word est installé.
const ligneWord = (r) => r.non_juge.find((n) => n.startsWith("l'OUVERTURE réelle dans Word")) || '';
verif("NON JUGÉ — Word installé : la limite le dit et n'affirme pas « aucun Word »", /est installé/.test(limiteOuvertureWord(true)) && !/aucun Word/.test(limiteOuvertureWord(true)), limiteOuvertureWord(true));
verif("NON JUGÉ — Word absent : la limite dit « non détecté » et ne prétend pas qu'il est installé", /non détecté/.test(limiteOuvertureWord(false)) && !/est installé/.test(limiteOuvertureWord(false)), limiteOuvertureWord(false));
// Seconde voie, indépendante du code jugé : PowerShell lit les mêmes clés du registre par un autre chemin.
let sonde = null;
if (process.platform === 'win32') {
  const cles = ['HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WINWORD.EXE', 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WINWORD.EXE', 'Registry::HKEY_CLASSES_ROOT\\Word.Application\\CLSID'];
  const ps = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `[bool](${cles.map((c) => `(Test-Path '${c}')`).join(' -or ')})`],
    { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  if (/^(True|False)$/m.test(ps.stdout || '')) sonde = /^True$/m.test(ps.stdout);
} else sonde = false;
if (sonde === null) non_juge.push('détection de Word NON recoupée : PowerShell indisponible pour la seconde voie');
else verif(`NON JUGÉ — la limite de l'oracle suit le poste réel (Word ${sonde ? 'installé' : 'absent'} d'après une seconde voie)`, wordInstalle() === sonde && ligneWord(jv) === limiteOuvertureWord(sonde), `${wordInstalle()} / ${sonde} / ${ligneWord(jv)}`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'digit-ai-docx-'));
const fVert = path.join(tmp, 'vert.docx');
fs.writeFileSync(fVert, vert.buffer);
const py = spawnSync('python', ['-c', [
  'import sys, json, docx',
  'd = docx.Document(sys.argv[1])',
  'print(json.dumps({"titres": [p.text for p in d.paragraphs if p.style.name.startswith("Heading")], "puces": sum(1 for p in d.paragraphs if p.style.name == "List Bullet"), "tableaux": len(d.tables), "cellule": d.tables[0].cell(0, 0).text if d.tables else None}))',
].join('\n'), fVert], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
let lu = null;
try { lu = JSON.parse(py.stdout); } catch { /* bibliothèque absente */ }
if (!lu) non_juge.push(`relecture tierce NON JOUÉE : python-docx indisponible (${(py.stderr || '').trim().split('\n').pop() || 'python absent'})`);
else {
  const attendus = plan.sections.map((s) => s.titre);
  verif('VERT — une bibliothèque tierce relit les titres MOT POUR MOT', JSON.stringify(lu.titres) === JSON.stringify(attendus), JSON.stringify(lu.titres));
  verif('VERT — … les puces et le tableau', lu.puces === 3 && lu.tableaux === 1 && lu.cellule === 'Exigence', JSON.stringify(lu));
}

const abimer = (transfo) => {
  const p = lireZip(vert.buffer);
  const parts = [...p].map(([nom, donnees]) => ({ nom, donnees }));
  return ecrireZip(transfo(parts));
};
const surDoc = (f) => (parts) => parts.map((q) => (q.nom === 'word/document.xml' ? { ...q, donnees: f(q.donnees.toString('utf8')) } : q));
const rouges = [
  ['w:sectPr en tête du corps', surDoc((d) => d.replace(/(<w:body>)([\s\S]*)(<w:sectPr>[\s\S]*<\/w:sectPr>)(<\/w:body>)/, '$1$3$2$4')), 'D5', /sectPr/],
  ['w:pPr après un run', surDoc((d) => d.replace(/<w:p><w:pPr>([\s\S]*?)<\/w:pPr>(<w:r>[\s\S]*?<\/w:r>)/, '<w:p>$2<w:pPr>$1</w:pPr>')), 'D5', /w:pPr/],
  ['styles.xml retiré sous sa relation', (parts) => parts.filter((q) => q.nom !== 'word/styles.xml'), 'D3', /styles\.xml/],
  ['corps tronqué (</w:body> perdu)', surDoc((d) => d.replace('</w:body>', '')), 'D4', /jamais fermé|ferme/],
];
for (const [nom, transfo, regle, motif] of rouges) {
  const r = juger(abimer(transfo), 'rouge.docx', { deleguer: false });
  const msgs = r.findings.map((f) => f.msg).join(' | ');
  verif(`ROUGE — ${nom} → ${regle}`, regles(r).includes(regle) && motif.test(msgs), msgs || 'aucun constat');
}

// TF-2369 — D4 juge la FORME du XML, pas seulement l'équilibre des balises. Le 28/09/2026, une esperluette nue dans
// un w:t (« Assurance & Retraite ») a rendu PASS pendant que Word refusait d'ouvrir le fichier et que lxml disait
// « xmlParseEntityRef: no name ». Fixtures à double sens : chaque forme fautive tombe sur D4, chaque référence
// valide (nommée, décimale, hexadécimale, esperluette en CDATA ou en commentaire) passe.
const injecte = (texte) => surDoc((d) => d.replace('</w:t>', `${texte}</w:t>`));
const jD4 = (transfo) => juger(abimer(transfo), 'esperluette.docx', { deleguer: false });
for (const [nom, texte] of [
  ['esperluette nue dans un w:t', ' Assurance & Retraite'],
  ['référence sans point-virgule', ' &amp Retraite'],
  ['référence numérique incomplète', ' &#; Retraite'],
  ['référence hexadécimale non hexadécimale', ' &#xZZ; Retraite'],
  ['entité nommée inconnue (aucune DTD ne la définit)', ' &nbsp; Retraite'],
]) {
  const r = jD4(injecte(texte));
  verif(`ROUGE — ${nom} → D4`, regles(r).includes('D4') && /référence|esperluette/i.test(r.findings.map((f) => f.msg).join(' | ')), r.findings.map((f) => f.msg).join(' | ') || 'aucun constat');
}
{
  const r = jD4(surDoc((d) => d.replace('<w:body>', '<w:body xml:lang="a & b">')));
  verif('ROUGE — esperluette nue dans une valeur d\'attribut → D4', regles(r).includes('D4'), r.findings.map((f) => f.msg).join(' | ') || 'aucun constat');
}
{
  const r = jD4(injecte(' Assurance &amp; Retraite &lt;&gt;&quot;&apos; &#233; &#xE9; &#xe9;<![CDATA[ a & b ]]><!-- c & d -->'));
  verif('VERT — références valides, CDATA et commentaire avec esperluette : D4 passe', r.findings.length === 0, r.findings.map((f) => f.msg).join(' | '));
}
{
  const planAmp = { ...plan, sections: [{ titre: 'Assurance & Retraite', niveau: 1, blocs: [{ type: 'paragraphe', texte: 'R&D <test> "cité"' }] }] };
  const r = juger(rendreSurMarque(planAmp, lireMarque(path.join(F, 'marque'))).buffer, 'amp.docx', { deleguer: false });
  verif('VERT — un plan qui porte « & », « < » et « " » rend un paquet que D4 accepte', r.findings.length === 0, r.findings.map((f) => f.msg).join(' | '));
}

let refus = null;
try { lireMarque(path.join(F, 'marque-incomplete')); } catch (e) { refus = e.message; }
verif('ROUGE — marque sans police de corps : le rendu REFUSE au lieu d\'inventer', refus && /--sans/.test(refus), refus || 'aucun refus');

const planTrame = JSON.parse(fs.readFileSync(path.join(F, 'plan-sur-trame.json'), 'utf8'));
const surTrame = rendreSurTrame(planTrame, vert.buffer);
const jt = juger(surTrame.buffer, 'trame.docx', { deleguer: false });
verif('TRAME — le document rendu sur la trame passe D1-D5', jt.findings.length === 0, JSON.stringify(jt.findings));
const pv = lireZip(vert.buffer), pt = lireZip(surTrame.buffer);
verif('TRAME — styles.xml de la trame repris OCTET POUR OCTET', pv.get('word/styles.xml').equals(pt.get('word/styles.xml')));
const sect = (b) => (/<w:sectPr>[\s\S]*<\/w:sectPr>/.exec(b.get('word/document.xml').toString('utf8')) || [''])[0];
verif('TRAME — format de page de la trame repris', sect(pv) && sect(pv) === sect(pt));
const rel = relever(vert.buffer);
verif('TRAME — le relevé retrouve titre, titres 1-2, puce et tableau', rel.correspondance.h1 === 'Heading1' && rel.correspondance.h2 === 'Heading2' && rel.correspondance.puce === 'ListBullet' && rel.correspondance.tableau === 'TableauMarque', JSON.stringify(rel.correspondance));

// TF-3054 (RP-230) — un compte rendu Word à la marque : marges étroites, en-tête et pied (logo, texte, champs PAGE et NUMPAGES),
// aplats de cellule et encadré. Le 05/12/2026, le plan JSON n'en portait aucun et 3 documents ont été rendus hors du skill.
// Chaque capacité a son cas ROUGE (refus, ou oracle qui tombe sur D5) et son cas VERT lu par une bibliothèque tierce.
const marqueF = lireMarque(path.join(F, 'marque'));
const planCR = JSON.parse(fs.readFileSync(path.join(F, 'plan-compte-rendu.json'), 'utf8'));
const cr = rendreSurMarque(planCR, marqueF, { base: F });
const jcr = juger(cr.buffer, 'compte-rendu.docx', { deleguer: false });
verif('TF-3054 VERT — le compte rendu (marges 12,7 mm, en-tête avec logo, pied paginé, aplats, encadrés) passe D1-D5', jcr.findings.length === 0, JSON.stringify(jcr.findings));
const pcr = lireZip(cr.buffer);
const dcr = pcr.get('word/document.xml').toString('utf8');
verif('TF-3054 VERT — marges de 12,7 mm = 720 twips sur les quatre côtés, en-tête et pied à 6 mm (340)', /<w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="340" w:footer="340"/.test(dcr), (/<w:pgMar[^>]*>/.exec(dcr) || [''])[0]);
verif('TF-3054 VERT — les références d\'en-tête et de pied précèdent w:pgSz', /<w:sectPr><w:headerReference [^>]*\/><w:footerReference [^>]*\/><w:pgSz/.test(dcr), (/<w:sectPr>[\s\S]*?<w:pgSz/.exec(dcr) || [''])[0]);
const pied = (pcr.get('word/footer1.xml') || Buffer.alloc(0)).toString('utf8');
verif('TF-3054 VERT — le pied porte les champs PAGE et NUMPAGES', /w:instr=" PAGE "/.test(pied) && /w:instr=" NUMPAGES "/.test(pied), pied.slice(0, 300));
const entete = (pcr.get('word/header1.xml') || Buffer.alloc(0)).toString('utf8');
verif('TF-3054 VERT — l\'en-tête embarque le logo PNG (image, relation, type de contenu) avec son texte alternatif', /<a:blip r:embed="rId1"/.test(entete) && /descr="Logo de l&apos;émetteur synthétique"|descr="Logo de l'émetteur synthétique"/.test(entete) && pcr.has('word/media/logo-entete.png') && pcr.get('word/media/logo-entete.png').equals(fs.readFileSync(path.join(F, 'logo-fixture.png'))) && /Extension="png"/.test(pcr.get('[Content_Types].xml').toString('utf8')), entete.slice(0, 200));
verif('TF-3054 VERT — le logo garde ses proportions (160 x 48 px à 9 mm de haut = 30 mm de large)', /<wp:extent cx="1080000" cy="324000"\/>/.test(entete), (/<wp:extent[^>]*>/.exec(entete) || [''])[0]);
verif('TF-3054 VERT — les aplats viennent des jetons de la marque de fixture (accent 1E5AA8, line CBD5E1), l\'encre sur le fond sombre est blanche', /w:fill="1E5AA8"/.test(dcr) && /w:fill="CBD5E1"/.test(dcr) && /<w:color w:val="FFFFFF"\/>/.test(dcr), (dcr.match(/w:fill="[0-9A-F]{6}"/g) || []).join(' '));
verif('TF-3054 VERT — l\'encadré porte sa bordure sur les quatre côtés, à la couleur du filet de la marque', /<w:pBdr><w:top [^>]*w:color="CBD5E1"\/><w:left [^>]*\/><w:bottom [^>]*\/><w:right [^>]*\/><\/w:pBdr>/.test(dcr), (/<w:pBdr>[\s\S]*?<\/w:pBdr>/.exec(dcr) || [''])[0]);
verif('TF-3054 VERT — deux rendus du compte rendu donnent les mêmes octets', rendreSurMarque(planCR, marqueF, { base: F }).buffer.equals(cr.buffer));
verif('TF-3054 VERT — un plan sans page, sans en-tête ni pied garde les marges de 25 mm (1 417 twips) et n\'écrit aucune partie d\'en-tête', /<w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708"/.test(lireZip(vert.buffer).get('word/document.xml').toString('utf8')) && ![...lireZip(vert.buffer).keys()].some((n) => /header|footer|media/.test(n)));
{
  const f = path.join(tmp, 'cr.docx');
  fs.writeFileSync(f, cr.buffer);
  const tp = spawnSync('python', ['-c', [
    'import sys, json, docx',
    'd = docx.Document(sys.argv[1]); s = d.sections[0]',
    'print(json.dumps({"gauche": round(s.left_margin.mm, 1), "haut": round(s.top_margin.mm, 1), "entete": [p.text for p in s.header.paragraphs], "pied": [p.text for p in s.footer.paragraphs], "tableaux": len(d.tables)}))',
  ].join('\n'), f], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } });
  let t = null;
  try { t = JSON.parse(tp.stdout); } catch { /* bibliothèque absente */ }
  if (!t) non_juge.push('TF-3054 : relecture tierce du compte rendu NON JOUÉE (python-docx indisponible)');
  else verif('TF-3054 VERT — python-docx relit les marges (12,7 mm), le texte d\'en-tête, le pied et le tableau', t.gauche === 12.7 && t.haut === 12.7 && t.entete.join('').includes('Compte rendu de séance') && t.pied.join('').includes('document de fixture') && t.tableaux === 1, JSON.stringify(t));
}
non_juge.push('TF-3054 : la PAGINATION rendue ("Page 1 sur N") et la position du logo se constatent dans un PDF exporté par Word, que cette recette ne lance pas (Word COM : plusieurs dizaines de secondes) ; constat du 05/12/2026 sur la fixture : marges 12,7 mm, logo 30 x 9 mm à 12,7 mm du bord, « Page 1 sur 1 »');
const refusDe = (f) => { try { f(); return null; } catch (e) { return e.message; } };
for (const [nom, plan2, motif] of [
  ['un aplat qui nomme un jeton absent de la marque', { sections: [{ titre: 'A', niveau: 1, blocs: [{ type: 'encadre', texte: 'x', aplat: 'surface' }] }] }, /jeton --surface absent/],
  ['un logo qui n\'est pas un PNG', { entete: { logo: 'plan-memoire.json' }, sections: [] }, /seul le format PNG/],
  ['un logo introuvable', { entete: { logo: 'absent.png' }, sections: [] }, /logo introuvable/],
  ['des marges hors bornes (2 mm)', { page: { marges_mm: 2 }, sections: [] }, /entre 5 et 50/],
  ['une clé d\'en-tête inconnue', { entete: { texte: 'x', couleur: 'rouge' }, sections: [] }, /clé inconnue couleur/],
  ['un encadré vide', { sections: [{ titre: 'A', niveau: 1, blocs: [{ type: 'encadre' }] }] }, /encadré vide/],
]) {
  const m = refusDe(() => rendreSurMarque(plan2, marqueF, { base: F }));
  verif(`TF-3054 ROUGE — ${nom} : le rendu REFUSE au lieu d'inventer`, m && motif.test(m), m || 'aucun refus');
}
{
  const m = refusDe(() => rendreSurTrame({ ...planTrame, page: { marges_mm: 12.7 } }, vert.buffer));
  verif('TF-3054 ROUGE — une trame impose sa page : un plan qui déclare page, entête ou pied est refusé', m && /TRAME, qui impose/.test(m), m || 'aucun refus');
  const m2 = refusDe(() => rendreSurTrame({ sections: [{ titre: '1. Présentation du candidat', niveau: 1, blocs: [{ type: 'encadre', texte: 'x', aplat: 'accent' }] }] }, vert.buffer));
  verif('TF-3054 ROUGE — sur une trame, un aplat par jeton est refusé (pas de marque) ; en #RRGGBB il passe', m2 && /pas de jetons de marque/.test(m2) && !refusDe(() => rendreSurTrame({ sections: [{ titre: '1. Présentation du candidat', niveau: 1, blocs: [{ type: 'encadre', texte: 'x', aplat: '#DDEEFF' }] }] }, vert.buffer)), m2 || 'aucun refus');
}
for (const [nom, transfo, motif] of [
  ['w:headerReference après w:pgSz', (d) => d.replace(/(<w:sectPr>)(<w:headerReference [^>]*\/><w:footerReference [^>]*\/>)(<w:pgSz [^>]*\/>)/, '$1$3$2'), /w:sectPr : w:headerReference vient après w:pgSz|w:sectPr : w:footerReference vient après w:pgSz/],
  ['w:shd avant w:tcW', (d) => d.replace(/(<w:tcPr>)(<w:tcW [^>]*\/>)(<w:shd [^>]*\/>)/, '$1$3$2'), /w:tcPr : w:tcW vient après w:shd/],
  ['w:shd avant w:pBdr', (d) => d.replace(/(<w:pPr>)(<w:pBdr>[\s\S]*?<\/w:pBdr>)(<w:shd [^>]*\/>)/, '$1$3$2'), /w:pPr : w:pBdr vient après w:shd/],
]) {
  const r = juger(ecrireZip([...pcr].map(([n, donnees]) => ({ nom: n, donnees: n === 'word/document.xml' ? Buffer.from(transfo(dcr), 'utf8') : donnees }))), 'rouge-ordre.docx', { deleguer: false });
  const msgs = r.findings.map((f) => f.msg).join(' | ');
  verif(`TF-3054 ROUGE — ${nom} → D5`, regles(r).includes('D5') && motif.test(msgs), msgs || 'aucun constat');
}

fs.rmSync(tmp, { recursive: true, force: true });
const rates = cas.filter((c) => !c.ok);
process.stdout.write(JSON.stringify({ self_test: 'digit-ai-docx', verdict: rates.length ? 'FAIL' : 'PASS', cas: cas.map((c) => `${c.ok ? 'OK   ' : 'ECHEC'} ${c.nom}${c.ok ? '' : ' — ' + c.detail}`), non_juge }, null, 2) + '\n');
process.exit(rates.length ? 1 : 0);
