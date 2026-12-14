#!/usr/bin/env node
// oracle-azure-pipelines — Domaine « Gabarits Azure Pipelines (YAML) » (TF-3209, 14/12/2026).
// Scaffoldé par write-an-oracle, puis durci.
//
// LE FAIT (retour d'un produit de déploiement Azure, Produit-90, 14/12/2026). 7 fichiers YAML Azure
// Pipelines ont été livrés sans oracle au registre ; la session du produit a écrit un contrôle maison
// pour les juger. Il a trouvé un gabarit qui ne déclarait aucun des 3 paramètres que le pipeline lui
// passait : Azure Pipelines refuse un tel pipeline à la compilation, avant tout agent, et aucun des
// contrôles du poste (lecture du YAML, relecture) ne le voyait. Le registre n'avait aucune ligne pour ce
// domaine : le contrôle est remonté ici (règle §4 de quality-oracles).
//
// Checklist canonique :
//   Y1 le fichier est un YAML lisible : tabulation d'indentation, indentation incohérente, clé en double,
//      chaîne ou collection de flux non fermée, « : » dans une valeur non guillemetée (le piège
//      classique d'un displayName ou d'un script) — la première ligne illisible est localisée ;
//   Y2 tout gabarit référencé (`- template: x.yml`, `extends: template:`) est présent : le chemin se
//      résout depuis le dossier du fichier qui le cite, ou depuis la racine du dépôt pour un chemin en « / » ;
//   Y3 tout paramètre passé à un gabarit (`parameters:` frère de `template:`) y est déclaré — un gabarit
//      sans `parameters:` qui en reçoit est le cas du fait ;
//   Y4 tout paramètre déclaré par le gabarit sans `default` est passé (il est requis).
// Entrée : un fichier .yml ou .yaml portant `stages:`, `jobs:` ou `steps:` en tête de ligne, ou un
// dossier (tous ceux qui les portent, hors .github, .git, node_modules ; les gabarits qu'ils citent sont
// jugés à leur tour, même s'ils ne portent aucune de ces clés).
// Aucun analyseur YAML dans le dépôt (aucun oracle voisin n'en importe un, et aucun package.json) : un
// analyseur de sous-ensemble est écrit ici, sans dépendance, puis étalonné sur les fichiers du poste
// contre PyYAML — l'étalonnage est un banc, l'oracle n'a besoin ni de Python ni de PyYAML.
//
// Usage : node oracle-azure-pipelines.mjs <fichier.yml|.yaml|dossier>
// Contrat JSON commun · exit 0 PASS / 1 FAIL / 2 SKIP · tout SKIP porte `motif` (TF-1447).
import fs from 'node:fs';
import path from 'node:path';
import { ecrivainDeContrat } from './lib/contrat.mjs';
import { argumentsOuRefus } from './lib/arguments.mjs';

const contratJSON = ecrivainDeContrat({ premier: true });
const cible = argumentsOuRefus(process.argv.slice(2), {}, 'node oracle-azure-pipelines.mjs <fichier.yml|.yaml|dossier>').positionnels[0];
const DOM = 'Gabarits Azure Pipelines (YAML)';
const LIMITES = [
  'le schéma d Azure Pipelines : tâches, entrées de tâche, noms de clés propres à Azure (trigger, pool, stages…) ne sont pas jugés — seuls la lecture du YAML (Y1) et les liens gabarit-pipeline (Y2 à Y4) le sont',
  'les expressions ${{ }} et $( ) : un chemin de gabarit qui en porte, ou des paramètres passés sous forme de texte unique, sont comptés et non jugés ; un paramètre passé seulement sous une condition ${{ if }} est tenu pour passé',
  'les gabarits d un autre dépôt (template: x.yml@alias, resources.repositories) : non résolus, comptés et dits ; @self est résolu dans le dépôt',
  'le type et les valeurs admises des paramètres (type, values) et la valeur passée : non jugés ; la casse du nom d un paramètre n est pas distinguée',
  'un pipeline qui ne porte ni stages:, jobs: ni steps: (extends: seul) trouvé dans un dossier : non jugé ; donné en fichier, il est refusé en SKIP',
  'l analyseur lit le sous-ensemble de YAML des pipelines (mappings, listes, scalaires, blocs | et >, collections de flux) : ancres, alias, étiquettes et clés complexes ne sont pas analysés',
];
const out = (verdict, findings, nonJuge, code, extra = {}) => {
  process.stdout.write(contratJSON({ oracle: 'oracle-azure-pipelines', domaine: DOM, artefact: cible || null, verdict, findings, non_juge: nonJuge, ...extra }));
  process.exit(code);
};
const skip = (motif, extra = {}) => out('SKIP', [], [motif, ...LIMITES], 2, { motif, ...extra });

// ---- l'analyseur : sous-ensemble de YAML, une erreur lève, la première ligne illisible est dite -----
class ErreurYaml extends Error { constructor(ligne, msg) { super(msg); this.ligne = ligne; } }

// Coupe le commentaire d'une ligne (un « # » précédé d'un blanc, hors guillemets) ; rend aussi l'état de
// guillemet à la fin. Un guillemet n'ouvre une chaîne qu'en tête de jeton : « it's » reste du texte.
function balayer(s, q0 = null) {
  let q = q0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === '"') { if (c === '\\') i++; else if (c === '"') q = null; continue; }
    if (q === "'") { if (c === "'") { if (s[i + 1] === "'") i++; else q = null; } continue; }
    if (c === '"' || c === "'") {
      let j = i - 1;
      while (j >= 0 && s[j] === ' ') j--;
      if (j < 0 || ('[{,'.includes(s[j])) || ((':-'.includes(s[j])) && j < i - 1)) q = c;
      continue;
    }
    if (c === '#' && (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t')) return { txt: s.slice(0, i).replace(/\s+$/, ''), q: null };
  }
  return { txt: s.replace(/\s+$/, ''), q };
}
const dequote = (s) => {
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') return s.slice(1, -1).replace(/\\(["\\\/])/g, '$1');
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
};
// Fin d'une chaîne entre guillemets qui commence en s[0] : l'index du guillemet fermant, ou -1.
function fermeture(s) {
  const q = s[0];
  for (let i = 1; i < s.length; i++) {
    if (q === '"') { if (s[i] === '\\') i++; else if (s[i] === '"') return i; }
    else if (s[i] === "'") { if (s[i + 1] === "'") i++; else return i; }
  }
  return -1;
}
// « clé: reste » — null quand la ligne n'est pas une entrée de mapping.
function decouperCle(txt) {
  if (txt[0] === '"' || txt[0] === "'") {
    const f = fermeture(txt);
    if (f < 0) return null;
    let j = f + 1;
    while (txt[j] === ' ') j++;
    if (txt[j] === ':' && (j + 1 === txt.length || txt[j + 1] === ' ')) return { cle: dequote(txt.slice(0, f + 1)), reste: txt.slice(j + 1).trim() };
    return null;
  }
  if (txt[0] === '[' || txt[0] === '{') return null;
  const m = /:( |$)/.exec(txt);
  if (!m || m.index === 0) return null;
  return { cle: txt.slice(0, m.index).trim(), reste: txt.slice(m.index + 1).trim() };
}
// Ancre ou étiquette en tête de valeur (« key: &a » puis le bloc) : retirée, la valeur est ce qui suit.
const sansProprietes = (s) => s.replace(/^(?:[&!][^\s]*(?:\s+|$))+/, '');
const estTiret = (t) => t === '-' || t.startsWith('- ');
const sca = (text, line, cite = false) => ({ type: 'scalar', text, line, cite });

function fluxVersNoeud(s, n) {
  let i = 0;
  const ws = () => { while (s[i] === ' ') i++; };
  const jeton = (cle) => {
    ws();
    if (s[i] === '"' || s[i] === "'") {
      const f = fermeture(s.slice(i));
      if (f < 0) throw new ErreurYaml(n, 'chaîne entre guillemets non fermée dans une collection de flux');
      const t = s.slice(i, i + f + 1); i += f + 1; return sca(dequote(t), n, true);
    }
    const d = i;
    while (i < s.length && !',]}'.includes(s[i]) && !(cle && s[i] === ':' && (i + 1 === s.length || ' ,}'.includes(s[i + 1])))) i++;
    return sca(s.slice(d, i).trim(), n);
  };
  const valeur = () => {
    ws();
    if (s[i] === '[') {
      i++; const items = [];
      for (;;) {
        ws();
        if (s[i] === ']') { i++; break; }
        if (i >= s.length) throw new ErreurYaml(n, 'collection de flux « [ » non fermée');
        items.push({ value: valeur(), line: n }); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; break; }
        throw new ErreurYaml(n, 'collection de flux : « , » ou « ] » attendu');
      }
      return { type: 'seq', items, line: n };
    }
    if (s[i] === '{') {
      i++; const entries = [];
      for (;;) {
        ws();
        if (s[i] === '}') { i++; break; }
        if (i >= s.length) throw new ErreurYaml(n, 'collection de flux « { » non fermée');
        const k = jeton(true); ws();
        let v = sca('', n);
        if (s[i] === ':') { i++; ws(); if (s[i] !== ',' && s[i] !== '}') v = valeur(); }
        entries.push({ key: k.text, line: n, value: v }); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; break; }
        throw new ErreurYaml(n, 'collection de flux : « , » ou « } » attendu');
      }
      return { type: 'map', entries, line: n };
    }
    return jeton(false);
  };
  const v = valeur(); ws();
  if (i < s.length) throw new ErreurYaml(n, 'texte après la fin de la collection de flux');
  return v;
}
const equilibre = (s) => {
  let d = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === '"') { if (c === '\\') i++; else if (c === '"') q = null; continue; }
    if (q === "'") { if (c === "'") q = null; continue; }
    if ((c === '"' || c === "'") && (i === 0 || '[{, :'.includes(s[i - 1]))) { q = c; continue; }
    if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') d--;
  }
  return d;
};

function lire(texte) {
  const brut = texte.replace(/^\uFEFF/, '').split(/\r?\n/);
  let L = brut.map((raw, k) => ({ n: k + 1, raw, ind: raw.length - raw.replace(/^ +/, '').length, calc: false, txt: '', fin: k }));
  let multi = false;
  // marqueurs de document : le premier (---) est ignoré, le second coupe la lecture et se dit
  let debut = 0;
  while (debut < L.length && (L[debut].raw.trim() === '' || /^(#|%)/.test(L[debut].raw))) debut++;
  if (debut < L.length && /^---(\s|$)/.test(L[debut].raw)) L[debut].raw = '';
  const coupe = L.findIndex((l, k) => k > debut && /^(---|\.\.\.)(\s|$)/.test(l.raw));
  if (coupe >= 0) { L = L.slice(0, coupe); multi = true; }
  const P = { i: 0 };
  const blanc = (l) => l.raw.trim() === '' || l.raw.trim()[0] === '#';
  const calculer = (l) => {
    if (l.calc) return;
    if (/^ *\t/.test(l.raw)) throw new ErreurYaml(l.n, 'tabulation dans l indentation — YAML n accepte que des espaces');
    let s = l.raw.slice(l.ind);
    let r = balayer(s);
    let k = P.i;
    while (r.q) {
      if (k + 1 >= L.length) throw new ErreurYaml(l.n, 'chaîne entre guillemets non fermée');
      k++; s += ' ' + L[k].raw.trim(); r = balayer(s);
    }
    l.txt = r.txt; l.fin = k; l.calc = true;
  };
  const voir = () => {
    while (P.i < L.length && blanc(L[P.i])) P.i++;
    if (P.i >= L.length) return null;
    calculer(L[P.i]);
    return L[P.i];
  };
  const prendre = (l) => { P.i = l.fin + 1; };
  const etendre = (l, reste) => { // collection de flux : on ajoute les lignes jusqu'à l'équilibre des crochets
    let s = reste;
    while (equilibre(s) > 0) {
      if (l.fin + 1 >= L.length) throw new ErreurYaml(l.n, 'collection de flux non fermée avant la fin du fichier');
      l.fin++; s += ' ' + balayer(L[l.fin].raw.trim()).txt;
    }
    return s;
  };
  const blocScalaire = (l, pind, entete = "") => { // | et > : toutes les lignes plus indentées que la clé, ou vides
    prendre(l);
    let debutBloc = -1; // l'indentation de la première ligne non vide fixe celle du bloc
    while (P.i < L.length && (L[P.i].raw.trim() === '' || L[P.i].ind > pind)) {
      const c = L[P.i];
      if (c.raw.trim() !== '') {
        if (debutBloc < 0) debutBloc = /\d/.test(entete) ? 0 : c.ind;
        else if (c.ind < debutBloc) throw new ErreurYaml(c.n, `ligne moins indentée (${c.ind}) que le début du bloc | ou > (${debutBloc}) alors que plus indentée que sa clé — YAML refuse ; aligner la ligne sur le bloc`);
      }
      P.i++;
    }
  };
  const valeurPlate = (l, reste, ind) => {
    const verifie = (s, n) => {
      if (/:( |$)/.test(s)) throw new ErreurYaml(n, 'deux-points suivi d un blanc dans une valeur non guillemetée (« mapping values are not allowed here ») — mettre la valeur entre guillemets');
    };
    if (/^[@`]/.test(reste)) throw new ErreurYaml(l.n, `une valeur ne peut pas commencer par « ${reste[0]} » (indicateur réservé de YAML) — la mettre entre guillemets`);
    verifie(reste, l.n);
    let t = reste;
    prendre(l);
    for (let s = voir(); s && s.ind > ind; s = voir()) { verifie(s.txt, s.n); t += ' ' + s.txt; prendre(s); }
    return sca(t, l.n);
  };
  const valeurDeCle = (l, reste, ind) => {
    if (/^[|>][+-]?\d*[+-]?$/.test(reste)) { blocScalaire(l, ind, reste); return sca(reste, l.n); }
    if (reste[0] === '[' || reste[0] === '{') {
      const s = etendre(l, reste); prendre(l);
      return fluxVersNoeud(s, l.n);
    }
    if (reste[0] === '"' || reste[0] === "'") {
      const f = fermeture(reste);
      if (f < 0) throw new ErreurYaml(l.n, 'chaîne entre guillemets non fermée');
      if (reste.slice(f + 1).trim() !== '') throw new ErreurYaml(l.n, 'texte après la chaîne entre guillemets');
      prendre(l);
      return sca(dequote(reste.slice(0, f + 1)), l.n, true);
    }
    return valeurPlate(l, reste, ind);
  };
  function noeud(minInd) {
    const l = voir();
    if (!l || l.ind < minInd) return null;
    if (estTiret(l.txt)) return sequence(l.ind);
    if (decouperCle(l.txt)) return mapping(l.ind);
    return valeurDeCle(l, l.txt, l.ind - 1);
  }
  function sequence(ind) {
    const nd = { type: 'seq', items: [], line: 0 };
    for (;;) {
      const l = voir();
      if (!l || l.ind !== ind || !estTiret(l.txt)) break;
      if (!nd.line) nd.line = l.n;
      const m = l.txt.match(/^-( *)(.*)$/);
      m[2] = sansProprietes(m[2]);
      let v;
      if (m[2] === '') { prendre(l); const s = voir(); v = s && s.ind > ind ? noeud(ind + 1) : null; }
      else if (/^[|>][+-]?\d*[+-]?$/.test(m[2])) { blocScalaire(l, ind, m[2]); v = sca(m[2], l.n); }
      else { l.ind = ind + 1 + m[1].length; l.txt = m[2]; v = noeud(l.ind); }
      nd.items.push({ value: v, line: l.n });
    }
    return nd;
  }
  function mapping(ind) {
    const nd = { type: 'map', entries: [], line: 0 };
    const vues = new Set();
    for (;;) {
      const l = voir();
      if (!l || l.ind !== ind || estTiret(l.txt)) break;
      if (!nd.line) nd.line = l.n;
      const k = decouperCle(l.txt);
      if (k && /^[@`]/.test(k.cle)) throw new ErreurYaml(l.n, `une clé ne peut pas commencer par « ${k.cle[0]} » (indicateur réservé de YAML) — ligne d un bloc | ou > moins indentée que son contenu, ou clé à guillemeter`);
      if (!k) throw new ErreurYaml(l.n, 'ligne sans « clé: valeur » dans un mapping — deux-points manquant, ou indentation incohérente avec la ligne précédente');
      if (!k.cle.startsWith('${{') && vues.has(k.cle)) throw new ErreurYaml(l.n, `clé « ${k.cle} » en double dans le même mapping (YAML veut des clés uniques ; la seconde écrase la première)`);
      vues.add(k.cle);
      let v;
      k.reste = sansProprietes(k.reste);
      if (k.reste === '') {
        prendre(l);
        const s = voir();
        if (s && s.ind > ind) v = noeud(ind + 1);
        else if (s && s.ind === ind && estTiret(s.txt)) v = sequence(ind);
        else v = null;
      } else v = valeurDeCle(l, k.reste, ind);
      nd.entries.push({ key: k.cle, line: l.n, value: v });
    }
    return nd;
  }
  const racine = noeud(0);
  const reste = voir();
  if (reste) throw new ErreurYaml(reste.n, 'contenu inattendu : indentation incohérente avec ce qui précède');
  return { racine, multi };
}

// ---- les gabarits ----------------------------------------------------------------------------------
const MOTIF_CLES = /^(stages|jobs|steps)[ \t]*:/m;
const ECARTES = new Set(['.git', 'node_modules', '.terraform', '.github', '.venv', 'dist']);
const findings = [], nonJuge = [];
if (!cible || !fs.existsSync(cible)) skip('fichier absent');
const estDossier = fs.statSync(cible).isDirectory();
if (!estDossier && !/\.ya?ml$/i.test(cible)) skip(`extension non gérée (${path.extname(cible) || 'aucune'}) : .yml, .yaml, ou un dossier`);
const base = path.resolve(estDossier ? cible : path.dirname(cible));
const rel = (p) => path.relative(base, p).split(path.sep).join('/') || path.basename(p);

const racineDepot = (() => {
  for (let d = base; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return base;
  }
})();

const cache = new Map(); // chemin absolu -> { racine, erreur }
const analyser = (abs) => {
  if (cache.has(abs)) return cache.get(abs);
  let r;
  try { r = lire(fs.readFileSync(abs, 'utf8')); } catch (e) {
    if (e instanceof ErreurYaml) r = { racine: null, erreur: e };
    else throw e;
  }
  cache.set(abs, r);
  return r;
};

const aJuger = [];
if (estDossier) {
  let ignores = 0;
  const marcher = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!ECARTES.has(e.name)) marcher(p); }
      else if (/\.ya?ml$/i.test(e.name)) { if (MOTIF_CLES.test(fs.readFileSync(p, 'utf8'))) aJuger.push(p); else ignores++; }
    }
  };
  marcher(path.resolve(cible));
  if (ignores) nonJuge.push(`${ignores} fichier(s) YAML du dossier sans stages:, jobs: ni steps: en tête de ligne : écarté(s) s'ils ne sont pas cités comme gabarit`);
  if (!aJuger.length) skip('aucun fichier .yml ou .yaml du dossier ne porte stages:, jobs: ou steps: — pas un dossier de pipelines Azure');
} else {
  if (!MOTIF_CLES.test(fs.readFileSync(cible, 'utf8'))) skip('le fichier ne porte ni stages:, jobs: ni steps: en tête de ligne — pas un pipeline ni un gabarit Azure Pipelines');
  aJuger.push(path.resolve(cible));
}

const plat = (n) => (n && n.type === 'scalar' ? n.text : null);
const cleDe = (n, k) => (n && n.type === 'map' ? n.entries.find((e) => e.key === k) : undefined);
const declares = (racine) => { // les paramètres que le fichier déclare, avec ou sans default
  const e = cleDe(racine, 'parameters');
  const sortie = new Map();
  if (!e || !e.value) return { presents: !!e, liste: sortie };
  if (e.value.type === 'seq') {
    for (const it of e.value.items) {
      const nom = it.value && it.value.type === 'map' ? plat(cleDe(it.value, 'name') && cleDe(it.value, 'name').value) : null;
      if (nom) sortie.set(nom.toLowerCase(), { nom, defaut: !!cleDe(it.value, 'default'), ligne: it.line });
    }
  } else if (e.value.type === 'map') {
    for (const p of e.value.entries) sortie.set(p.key.toLowerCase(), { nom: p.key, defaut: true, ligne: p.line });
  }
  return { presents: true, liste: sortie };
};
const passes = (paramsEntree, conditionnel = false, sortie = []) => { // les noms que la référence passe
  const v = paramsEntree && paramsEntree.value;
  if (!v || v.type !== 'map') return sortie;
  for (const p of v.entries) {
    if (p.key.startsWith('${{')) passes({ value: p.value }, true, sortie);
    else sortie.push({ nom: p.key, ligne: p.line, conditionnel });
  }
  return sortie;
};
const references = (nd, sortie = []) => {
  if (!nd) return sortie;
  if (nd.type === 'map') {
    const t = cleDe(nd, 'template');
    if (t && t.value && t.value.type === 'scalar' && t.value.text) sortie.push({ nom: t.value.text, ligne: t.line, params: cleDe(nd, 'parameters') });
    for (const e of nd.entries) references(e.value, sortie);
  } else if (nd.type === 'seq') for (const it of nd.items) references(it.value, sortie);
  return sortie;
};
const casseExacte = (abs) => { // une casse différente passe sous Windows, pas sur un agent Linux
  const r = path.relative(racineDepot, abs);
  if (r.startsWith('..')) return true;
  let d = racineDepot;
  for (const part of r.split(path.sep)) {
    if (!fs.readdirSync(d).includes(part)) return false;
    d = path.join(d, part);
  }
  return true;
};

const vus = new Set();
const file = [...aJuger];
let nbRefs = 0, nbExpr = 0, nbExt = 0, nbGabarits = 0;
const jugesY1 = new Set();
while (file.length) {
  const abs = file.shift();
  if (vus.has(abs)) continue;
  vus.add(abs);
  const a = analyser(abs);
  if (!jugesY1.has(abs)) {
    jugesY1.add(abs);
    if (a.erreur) { findings.push({ sev: 'bloquant', regle: 'Y1', msg: `Y1 — YAML illisible : ${a.erreur.message}`, where: `${rel(abs)}:${a.erreur.ligne}` }); continue; }
    if (a.multi) findings.push({ sev: 'warn', regle: 'Y1', msg: 'Y1 — plusieurs documents YAML dans le fichier (--- ou ... en cours de fichier) : seul le premier est jugé', where: rel(abs) });
  }
  if (!a.racine) continue;
  const refs = [];
  if (a.racine.type === 'map') for (const e of a.racine.entries) if (e.key !== 'parameters') references(e.value, refs);
  for (const r of refs) {
    nbRefs++;
    let nom = r.nom;
    if (/\$\{\{|\$\(/.test(nom)) { nbExpr++; continue; }
    const ext = nom.match(/@([\w.-]+)$/);
    if (ext) { if (ext[1] === 'self') nom = nom.slice(0, -5); else { nbExt++; continue; } }
    const cibleAbs = nom.startsWith('/') ? path.join(racineDepot, nom) : path.resolve(path.dirname(abs), nom);
    const ou = `${rel(abs)}:${r.ligne}`;
    if (!fs.existsSync(cibleAbs) || !fs.statSync(cibleAbs).isFile()) {
      findings.push({ sev: 'bloquant', regle: 'Y2', msg: `Y2 — gabarit « ${r.nom} » introuvable (cherché ${rel(cibleAbs)}) — Azure Pipelines refuse le pipeline à la compilation ; un chemin sans « / » initial se résout depuis le dossier du fichier qui le cite`, where: ou });
      continue;
    }
    if (!casseExacte(cibleAbs)) findings.push({ sev: 'warn', regle: 'Y2', msg: `Y2 — gabarit « ${r.nom} » : la casse du chemin diffère de celle du disque (${rel(cibleAbs)}) — le poste Windows l'accepte, un dépôt git lu sur Linux peut le refuser`, where: ou });
    if (!vus.has(cibleAbs)) { file.push(cibleAbs); }
    const cib = analyser(cibleAbs);
    if (cib.erreur || !cib.racine) continue; // illisible : Y1 le dit à son tour
    nbGabarits++;
    const dec = declares(cib.racine);
    const pas = passes(r.params);
    const paramsScalaire = r.params && r.params.value && r.params.value.type !== 'map';
    if (paramsScalaire) { nbExpr++; continue; }
    const connus = new Set();
    for (const p of pas) {
      connus.add(p.nom.toLowerCase());
      if (!dec.liste.has(p.nom.toLowerCase())) {
        const sans = !dec.presents ? ` ; ce gabarit ne déclare aucun paramètre (pas de « parameters: » dans ${rel(cibleAbs)})` : ` ; il déclare : ${[...dec.liste.values()].map((d) => d.nom).join(', ') || 'aucun'}`;
        findings.push({ sev: 'bloquant', regle: 'Y3', msg: `Y3 — le paramètre « ${p.nom} » est passé au gabarit « ${r.nom} » qui ne le déclare pas${sans} — Azure Pipelines refuse un paramètre inconnu ; le déclarer dans le gabarit ou ne plus le passer`, where: `${rel(abs)}:${p.ligne}` });
      }
    }
    for (const d of dec.liste.values()) {
      if (!d.defaut && !connus.has(d.nom.toLowerCase())) findings.push({ sev: 'bloquant', regle: 'Y4', msg: `Y4 — le paramètre « ${d.nom} » du gabarit « ${r.nom} » n'a pas de default et n'est pas passé — il est requis ; le passer, ou lui donner un default dans le gabarit (${rel(cibleAbs)}:${d.ligne})`, where: ou });
    }
  }
}
if (nbExpr) nonJuge.push(`${nbExpr} référence(s) de gabarit à chemin ou paramètres en expression : comptée(s), non jugée(s) par Y2 à Y4`);
if (nbExt) nonJuge.push(`${nbExt} gabarit(s) d un autre dépôt (@alias) : non résolu(s)`);

const bloquants = findings.filter((f) => f.sev === 'bloquant');
const extra = { fichiers: vus.size, references: nbRefs };
if (bloquants.length) out('FAIL', findings, [...nonJuge, ...LIMITES], 1, extra);
findings.push({ sev: 'info', msg: `conforme : ${vus.size} fichier(s) lu(s) dont ${aJuger.length} pipeline(s) ou gabarit(s) en entrée, ${nbRefs} référence(s) de gabarit dont ${nbGabarits} jugée(s) par Y2 à Y4`, where: path.basename(cible) });
out('PASS', findings, [...nonJuge, ...LIMITES], 0, extra);
