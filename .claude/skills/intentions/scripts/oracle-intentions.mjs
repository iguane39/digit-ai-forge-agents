#!/usr/bin/env node
// oracle-intentions — Domaine « Revue des intentions d'un produit : JSON source, Markdown et page de sélection ».
// Squelette tiré de write-an-oracle (contrat JSON commun, exit 0/1/2, non_juge obligatoire), durci pour le skill
// intentions. Il juge la revue livrée, jamais l'intention de son auteur.
//
// Checklist canonique :
//   I0 SCHÉMA — le JSON suit references/schema-revue.json.
//   I1 IDENTIFIANTS — chaque identifiant (D-nn, IU-nn, B-nn) est unique dans la revue.
//   I2 LIENS — chaque défaut est lié à au moins un sujet, et chaque sujet lié existe.
//   I3 GROUPES — chaque groupe recommandé n'est fait que de sujets IU existants.
//   I4 PRÉSENCE — chaque information du JSON (chaîne ou nombre) se lit dans le Markdown ET dans la page,
//      hors les 3 champs que nomme A.10 : defauts[].sujets, defauts[].lien_infere, sujets[].arbitrages.
//   I5 PROPAGATION — les données de propagation de la page (bloc #donnees-revue) portent exactement les liens
//      défaut-sujet du JSON, et chaque sujet du JSON y a ses champs de prompt.
//   I7 CASES — chaque défaut porte une case ; chaque sujet en porte une dans la liste générale et une dans le
//      tableau de chacun de ses rôles.
//   I6 SÉQUENCE — dans un navigateur de banc (scripts/banc-coches.py) : la séquence des coches A, B, S, A, A ;
//      un défaut lié à 2 sujets les coche tous les 2 ;
//      le même état d'un sujet dans ses 2 tableaux ; chaque Tous et Aucun, filtre actif compris ; le compte
//      jamais sous 0 ; la sélection vide ; la copie depuis le fichier, comparée au prompt affiché.
//
// Usage : node oracle-intentions.mjs <revue.json> [--md <f.md>] [--html <f.html>] [--sans-navigateur]
// Le Markdown et la page se cherchent sous le radical du JSON. Sans navigateur, I6 rend SKIP motivé (exit 2) si
// rien d'autre n'échoue : un SKIP n'est jamais un PASS.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SKILLDIR, lireJson, noteFr, plier, options } from './lib.mjs';
import { valider } from './schema.mjs';

const DOMAINE = 'Revue des intentions d\'un produit : JSON source, Markdown et page de sélection';
const NON_JUGE = [
  'la justesse des constats, des notes et des priorités : l\'oracle juge la forme et la cohérence de la revue, pas le jugement des modèles',
  'les valeurs booléennes (sans_defaut, lien_infere) : elles ne se cherchent pas comme texte',
  'la présence d\'un nombre court (une note de 6) se lit dans tout le texte : un nombre ne prouve pas sa place',
  'le rendu visuel, le contraste et le débordement : render_page.py et check_html.py du socle',
  'la copie dans un navigateur réel d\'utilisateur : le banc relit le presse-papier de Chromium sans tête',
];
const EXCLUS = [/^\$\.defauts\[\d+\]\.sujets(\[\d+\])?$/, /^\$\.defauts\[\d+\]\.lien_infere$/, /^\$\.sujets\[\d+\]\.arbitrages(\[\d+\])?$/];

function emettre(artefact, findings, nonJuge, skipMotif = null) {
  const bloquants = findings.filter((f) => f.sev === 'bloquant');
  const verdict = bloquants.length ? 'FAIL' : skipMotif ? 'SKIP' : 'PASS';
  const sortie = { oracle: 'oracle-intentions', domaine: DOMAINE, artefact, verdict, findings, non_juge: skipMotif ? [skipMotif, ...nonJuge] : nonJuge };
  if (skipMotif) sortie.motif = skipMotif;
  process.stdout.write(JSON.stringify(sortie, null, 1) + '\n');
  process.exit(verdict === 'FAIL' ? 1 : verdict === 'SKIP' ? 2 : 0);
}

/** Le texte lisible d'un Markdown : marques de code et de gras retirées, barres échappées rendues. */
export const normaliser = (s) => plier(String(s).replace(/`/g, '').replace(/\*\*/g, ''));
export function texteMarkdown(md) {
  return normaliser(md.replace(/\\\|/g, '|'));
}
// Les balises en ligne se retirent sans espace (« rend <code>False</code>, et » se lit « rend False, et ») ;
// les autres séparent leurs voisins d'une espace.
const EN_LIGNE = /<\/?(a|abbr|b|code|em|i|span|strong|small|sub|sup|mark|kbd|label)\b[^>]*>/gi;
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
/** Le texte lisible d'une page : scripts, styles et commentaires retirés, balises remplacées par une espace. */
export function texteHtml(html) {
  return normaliser(html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(EN_LIGNE, '').replace(/<[^>]+>/g, ' ').replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITES[e.toLowerCase()] ?? m;
    }));
}
/** Les feuilles d'information du JSON : chemin et valeur, hors des 3 champs exclus et des booléens. */
export function feuilles(o, chemin = '$', acc = []) {
  if (EXCLUS.some((re) => re.test(chemin))) return acc;
  if (Array.isArray(o)) o.forEach((v, i) => feuilles(v, `${chemin}[${i}]`, acc));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) feuilles(v, `${chemin}.${k}`, acc);
  else if (typeof o === 'string' && o.trim()) acc.push([chemin, o]);
  else if (typeof o === 'number') acc.push([chemin, o]);
  return acc;
}
const aiguille = (v) => (typeof v === 'number' ? noteFr(v) : normaliser(v));

export function controlesStatiques(revue, md, html) {
  const F = [];
  const add = (regle, msg, ou = null) => F.push({ regle, sev: 'bloquant', msg, ou });
  // I1
  const vus = new Map();
  const ids = [...revue.defauts.map((d) => d.id), ...revue.sujets.map((s) => s.id), ...revue.roles.flatMap((r) => r.bons_points.map((b) => b.id))];
  for (const id of ids) vus.set(id, (vus.get(id) || 0) + 1);
  for (const [id, n] of vus) if (n > 1) add('I1', `identifiant ${id} porté ${n} fois : chaque identifiant est unique dans la revue`, id);
  // I2
  const sujets = new Set(revue.sujets.map((s) => s.id));
  for (const d of revue.defauts) {
    if (!d.sujets.length) add('I2', `le défaut ${d.id} n'est lié à aucun sujet : chaque défaut se lie à au moins un sujet qui le corrige`, d.id);
    for (const s of d.sujets) if (!sujets.has(s)) add('I2', `le défaut ${d.id} est lié au sujet ${s}, absent de la revue`, d.id);
  }
  // I3
  revue.groupes.forEach((g, i) => { for (const s of g.sujets) if (!sujets.has(s)) add('I3', `le groupe « ${g.titre} » cite ${s}, qui n'est pas un sujet de la revue`, `$.groupes[${i}]`); });
  // I4
  const tMd = md === null ? null : texteMarkdown(md);
  const tHtml = html === null ? null : texteHtml(html);
  let manquesMd = 0; let manquesHtml = 0;
  for (const [chemin, v] of feuilles(revue)) {
    const a = aiguille(v);
    if (!a) continue;
    if (tMd !== null && !tMd.includes(a)) { manquesMd++; if (manquesMd <= 12) add('I4', `Markdown : l'information ${chemin} (« ${String(v).slice(0, 80)} ») ne s'y lit pas`, chemin); }
    if (tHtml !== null && !tHtml.includes(a)) { manquesHtml++; if (manquesHtml <= 12) add('I4', `page : l'information ${chemin} (« ${String(v).slice(0, 80)} ») ne s'y lit pas`, chemin); }
  }
  if (manquesMd > 12) add('I4', `Markdown : ${manquesMd - 12} autre(s) information(s) absente(s)`);
  if (manquesHtml > 12) add('I4', `page : ${manquesHtml - 12} autre(s) information(s) absente(s)`);
  // I7 : une case par défaut, une case par sujet dans la liste générale et dans le tableau de chacun de ses rôles.
  if (html !== null) {
    const compter = (classe, attr, id) => (html.match(new RegExp(`class="${classe}" ${attr}="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g')) || []).length;
    for (const d of revue.defauts) if (compter('coche-defaut', 'data-defaut', d.id) < 1) add('I7', `le défaut ${d.id} n'a pas de case à cocher dans la page`, d.id);
    for (const s of revue.sujets) {
      const attendu = 1 + revue.roles.filter((r) => s.roles.includes(r.nom)).length;
      const vu = compter('coche-sujet', 'data-sujet', s.id);
      if (vu < attendu) add('I7', `le sujet ${s.id} porte ${vu} case(s) dans la page, ${attendu} attendues (liste générale et tableau de chacun de ses rôles)`, s.id);
    }
  }
  // I5
  if (html !== null) {
    const m = /<script type="application\/json" id="donnees-revue">([\s\S]*?)<\/script>/.exec(html);
    if (!m) add('I5', 'la page ne porte pas de bloc de données #donnees-revue : la propagation des coches n\'a pas de source');
    else {
      let donnees = null;
      try { donnees = JSON.parse(m[1]); } catch (e) { add('I5', `bloc #donnees-revue illisible (${e.message})`); }
      if (donnees) {
        const liens = donnees.liens || {};
        for (const d of revue.defauts) {
          const attendu = [...d.sujets].sort().join(',');
          const vu = [...(liens[d.id] || [])].sort().join(',');
          if (attendu !== vu) add('I5', `liens du défaut ${d.id} dans la page : [${vu}] pour [${attendu}] dans le JSON`, d.id);
        }
        for (const d of Object.keys(liens)) if (!revue.defauts.some((x) => x.id === d)) add('I5', `la page propage un défaut ${d} que le JSON ne porte pas`, d);
        for (const s of revue.sujets) {
          const p = (donnees.sujets || {})[s.id];
          if (!p) { add('I5', `le sujet ${s.id} manque aux données du prompt de la page`, s.id); continue; }
          for (const k of ['titre', 'pourquoi', 'comment', 'priorite', 'effort']) if (p[k] !== s[k]) add('I5', `le champ ${k} du sujet ${s.id} diffère entre la page et le JSON`, s.id);
        }
        if (donnees.markdown !== revue.fichiers.markdown) add('I5', 'le chemin du Markdown porté par le prompt diffère de fichiers.markdown du JSON');
      }
    }
  }
  return F;
}

function jouerBanc(htmlChemin) {
  const banc = path.join(SKILLDIR, 'scripts', 'banc-coches.py');
  for (const py of [process.env.PYTHON, 'python', 'python3', 'py'].filter(Boolean)) {
    const r = spawnSync(py, [banc, htmlChemin], { encoding: 'utf8', timeout: 240000, env: { ...process.env, PYTHONUTF8: '1' }, maxBuffer: 32e6 });
    if (r.error && r.error.code === 'ENOENT') continue;
    try { return JSON.parse(String(r.stdout || '').trim()); } catch { return { navigateur: false, motif: `banc illisible (${String(r.stderr || '').trim().slice(0, 200)})`, pas: [], ecarts: [] }; }
  }
  return { navigateur: false, motif: 'aucun interpréteur Python trouvé pour le banc', pas: [], ecarts: [] };
}

function main() {
  const o = options(process.argv.slice(2), ['md', 'html']);
  const fichier = o._[0];
  if (!fichier || !fs.existsSync(fichier)) emettre(fichier || null, [{ regle: 'USAGE', sev: 'info', msg: 'usage : node oracle-intentions.mjs <revue.json> [--md f.md] [--html f.html] [--sans-navigateur]' }], NON_JUGE, 'JSON de la revue absent');
  const base = fichier.replace(/\.json$/i, '');
  const mdChemin = o.md || `${base}.md`;
  const htmlChemin = o.html || `${base}.html`;
  let revue;
  try { revue = lireJson(fichier); } catch (e) { emettre(fichier, [{ regle: 'I0', sev: 'bloquant', msg: `JSON illisible : ${e.message}` }], NON_JUGE); }
  const ecarts = valider(lireJson(path.join(SKILLDIR, 'references', 'schema-revue.json')), revue);
  if (ecarts.length) emettre(fichier, ecarts.slice(0, 20).map((e) => ({ regle: 'I0', sev: 'bloquant', msg: `schéma : ${e}` })), NON_JUGE);
  const md = fs.existsSync(mdChemin) ? fs.readFileSync(mdChemin, 'utf8') : null;
  const html = fs.existsSync(htmlChemin) ? fs.readFileSync(htmlChemin, 'utf8') : null;
  const findings = [];
  if (md === null) findings.push({ regle: 'I4', sev: 'bloquant', msg: `Markdown absent : ${mdChemin}` });
  if (html === null) findings.push({ regle: 'I4', sev: 'bloquant', msg: `page absente : ${htmlChemin}` });
  findings.push(...controlesStatiques(revue, md, html));
  let skip = null;
  if (html !== null && !o['sans-navigateur']) {
    const b = jouerBanc(path.resolve(htmlChemin));
    if (!b.navigateur) skip = `I6 non jouée : ${b.motif}`;
    for (const e of b.ecarts || []) findings.push({ regle: 'I6', sev: 'bloquant', msg: e });
    findings.push({ regle: 'I6', sev: 'info', msg: `banc des coches : ${(b.pas || []).length} pas joués, ${(b.ecarts || []).length} écart(s)` });
  } else if (o['sans-navigateur']) skip = 'I6 non jouée : --sans-navigateur demandé';
  if (!findings.some((f) => f.sev === 'bloquant')) findings.push({ regle: 'I0-I5', sev: 'info', msg: `${feuilles(revue).length} informations cherchées dans le Markdown et la page, ${revue.defauts.length} défauts, ${revue.sujets.length} sujets` });
  emettre(fichier, findings, NON_JUGE, skip);
}

main();
