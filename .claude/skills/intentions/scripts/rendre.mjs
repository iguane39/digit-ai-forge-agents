#!/usr/bin/env node
// rendre.mjs — dérive le Markdown et la page HTML de la revue depuis son JSON, par un seul script (A.10).
//
//   node rendre.mjs <revue.json> [--md <f.md>] [--html <f.html>] [--gabarit <gabarit.html>] [--seulement md|html]
//
// Le JSON est d'abord validé contre references/schema-revue.json (exit 1 s'il ne l'est pas). Le Markdown
// et la page portent les mêmes informations dans le même ordre ; la page y ajoute le sommaire, un onglet par
// rôle, les cases, les commandes Tous et Aucun, les filtres de tableau et le prompt. Sans --md ni --html, les 2 fichiers
// s'écrivent à côté du JSON, sous son radical. --gabarit rend la page par une copie du gabarit propre à une
// exécution (C.8). Exit 0 rendu, 1 JSON invalide ou emplacement du gabarit non rempli, 2 usage.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKILLDIR, SKILLSROOT, lireJson, noteFr, parPrioriteEtId, options, RANG_GRAVITE } from './lib.mjs';
import { valider } from './schema.mjs';

export const COMPOSANTS_CSS = ['table-filters.css'];
export const COMPOSANTS_JS = ['visibilite-lignes.js', 'table-filters.js', 'table-search.js', 'tabs.js'];
export const CONSIGNE_FINALE = 'Consigne : construis ces sujets dans ce produit en suivant le routage de son CLAUDE.md. Consigne d\'abord le retour au ledger (type: retour), puis suis la route « faire évoluer » (run de version) ; écris les tests de chaque sujet et rends le verdict par l\'audit de la forge de tests (forge_tests), jamais par un pytest direct.';
export const SEUIL_FILTRES = 8;

// Les familles d'identifiants qu'une revue emploie, et ce que chacune désigne (L18 bis du socle).
export const FAMILLES = {
  'IU-': 'sujet à implémenter (intention utilisateur), numéroté à la suite des revues antérieures du produit',
  'D-': 'défaut relevé par un modèle et retenu après recompte, lié aux sujets qui le corrigent',
  'B-': 'bon point prouvé par un fichier et une ligne du commit figé',
  'EF-': 'exigence fonctionnelle du produit, dans son référentiel d\'exigences',
  'ENF-': 'exigence non fonctionnelle du produit, dans son référentiel d\'exigences',
};
const RE_JETON = /\b(IU|D|B|EF|ENF)-[0-9]{1,4}\b/g;
const LEGENDES = {
  gravite: 'Gravité : grave, l\'intention échoue ou une faille est ouverte ; majeur, l\'intention passe avec une friction visible en usage réel ; mineur, un confort ou un libellé.',
  priorite: 'Priorité : P1 au prochain run, parce que le sujet corrige une faille ou une friction quotidienne ; P2 au run suivant ; P3 du confort.',
  effort: 'Effort : S simple, M moyen, L lourd ; un ordre de grandeur, sans chiffrage.',
  note: 'Note retenue : la médiane des notes données au rôle ; 2 notes donnent leur moyenne, 1 note se retient telle quelle, aucune s\'affiche « non noté ».',
};

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const mdCellule = (s) => String(s).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
// Un extrait de code se lit en code dans le Markdown comme dans la page : en clair, ses accolades et ses balises passent pour de
// la plomberie (M14 de check_markdown.py). La clôture prend un accent grave de plus que la plus longue suite de l'extrait.
const codeMd = (s) => {
  const t = mdCellule(s);
  const f = '`'.repeat(Math.max(0, ...[...t.matchAll(/`+/g)].map((m) => m[0].length)) + 1);
  const marge = /^`|`$/.test(t) ? ' ' : '';
  return `${f}${marge}${t}${marge}${f}`;
};
const liste = (a) => a.join(', ');
const vuPar = (m) => (m.length === 3 ? 'les 3' : liste(m));
const ancreSujet = (id) => `sujet-${id}`;
// Exemples de lecture (L10 du socle) : tirés des données, jamais inventés.
export function exemplesLecture(revue) {
  const r = revue.roles.find((x) => x.notes.length) || revue.roles[0];
  const s = [...revue.sujets].sort(parPrioriteEtId)[0];
  const d = revue.defauts.find((x) => x.sujets.length);
  const rc = revue.recomptes[0];
  return {
    recompte: rc ? `Exemple de lecture : le défaut ${rc.defaut} s'est vérifié par « ${rc.commande} » ; verdict : ${rc.verdict}.` : '',
    notes: `Exemple de lecture : le rôle « ${r.nom} » a reçu ${r.notes.map((n) => `${noteFr(n.note)} de ${n.modele}`).join(', ') || 'aucune note'} ; sa note retenue est ${noteFr(r.note_retenue)}.`,
    sujets: s ? `Exemple de lecture : ${s.id}, priorité ${s.priorite} et effort ${s.effort}, sert ${s.roles.length} rôle(s) ; sa recommandation est « ${s.recommandation} ».` : 'Exemple de lecture : aucun sujet.',
    roles: d ? `Exemple de lecture : cocher le défaut ${d.id} coche aussi le sujet ${d.sujets.join(', ')}, dans chaque tableau où il apparaît.` : 'Exemple de lecture : aucun défaut lié.',
  };
}

/** Les familles présentes dans la revue, dans l'ordre de FAMILLES. */
export function famillesPresentes(revue) {
  const texte = JSON.stringify(revue);
  return Object.keys(FAMILLES).filter((p) => new RegExp(`\\b${p}[0-9]{1,4}\\b`).test(texte));
}

function preuveMd(p) {
  if (p.type === 'absence') return `absence cherchée : « ${mdCellule(p.motif)} » dans ${mdCellule(liste(p.perimetre))}, rejouée par \`${mdCellule(p.commande)}\` : ${mdCellule(p.resultat)}`;
  return `\`${p.fichier}:${p.ligne}\` « ${codeMd(p.extrait)} »`;
}
const notesDe = (role, modele) => {
  const n = role.notes.find((x) => x.modele === modele);
  if (!n) return '—';
  return n.avant_recompte !== undefined ? `${noteFr(n.note)} (${noteFr(n.avant_recompte)} avant recompte)` : noteFr(n.note);
};
const notesPar = (role) => (role.notes.length ? liste(role.notes.map((n) => n.modele)) : 'aucun modèle');
const titreRole = (role) => `${role.nom} : ${role.note_retenue === null ? 'non noté' : noteFr(role.note_retenue) + ' sur 10'}`;

/** Le modèle de document commun aux 2 rendus : sections dans l'ordre, chacune décrite une fois. */
export function modele(revue) {
  const sujets = [...revue.sujets].sort(parPrioriteEtId);
  const graves = revue.defauts.filter((d) => d.gravite === 'grave');
  const roles = revue.roles.map((r, i) => ({
    role: r, rang: i + 1,
    defauts: revue.defauts.filter((d) => d.roles.includes(r.nom)).sort((a, b) => (RANG_GRAVITE[a.gravite] - RANG_GRAVITE[b.gravite]) || a.id.localeCompare(b.id)),
    sujets: sujets.filter((s) => s.roles.includes(r.nom)),
  }));
  return { sujets, graves, roles };
}

export function rendreMarkdown(revue) {
  const { sujets, graves, roles } = modele(revue);
  const L = [];
  L.push('---', 'destinataire: humain', `role_destinataire: ${revue.lecteur.replace(/\n/g, ' ')}`,
    `role: revue des intentions de chaque rôle du produit ${revue.produit}, notes sur 10 et sujets à implémenter, au commit ${revue.commit}`,
    `sources_de_verite: ${JSON.stringify(revue.methode.dossier_lecture.map((f) => `${f}@${revue.commit}`))}`, `verifie_le: ${revue.date}`, '---', '');
  L.push(`# ${revue.produit} : ce que chaque utilisateur veut faire, et la note de l'application`, '');
  L.push(`Lecteur : ${revue.lecteur}`, '', revue.chapeau, '');
  if (revue.statut_remise === 'remise partielle') L.push(`**Statut : remise partielle.** Fonctions cassées : ${revue.fonctions_cassees.join(' ; ')}.`, '');
  else L.push('Statut : remise complète.', '');
  L.push(`Page livrée : page ${revue.page_livree.page}. ${revue.page_livree.raison}`, '');
  L.push('Légende des repères :', '');
  for (const p of famillesPresentes(revue)) L.push(`- ${p}nn : ${FAMILLES[p]}.`);
  for (const k of ['gravite', 'priorite', 'effort', 'note']) L.push(`- ${LEGENDES[k]}`);
  L.push('');

  L.push('## 1. Méthode', '', `Ce chapitre dit ce qui a été lu, par qui, et sur quelle échelle. Commit figé : \`${revue.commit}\`, revue du ${revue.date}.`, '');
  for (const n of revue.methode.notes) L.push(`- ${n}`);
  L.push('', '| Modèle | Sortie | Durée |', '|---|---|---|');
  for (const a of revue.methode.agents) L.push(`| ${a.modele} | ${mdCellule(a.sortie)} | ${a.duree_s === null || a.duree_s === undefined ? '—' : a.duree_s + ' s'} |`);
  if (revue.commits) {
    L.push('', 'Dépôts lus, chacun à son commit figé :', '');
    for (const [depot, sha] of Object.entries(revue.commits)) L.push(`- \`${depot}\` : \`${sha}\``);
  }
  L.push('', 'Dossier de lecture, copié depuis le commit figé :', '');
  for (const f of revue.methode.dossier_lecture) L.push(`- \`${f}\``);
  L.push('', 'Échelle des notes, la même pour chaque modèle :', '', '| Note | Sens |', '|---|---|');
  for (const e of revue.echelle) L.push(`| ${e.notes} | ${mdCellule(e.sens)} |`);
  L.push('');

  L.push('## 2. Les notes', '', 'La note retenue est la médiane des notes données au rôle ; le tableau dit quels modèles ont noté chaque rôle.', '', exemplesLecture(revue).notes, '');
  L.push('| Rôle | Statut | Intention principale | Claude | Codex | Gemini | Note retenue | Noté par |', '|---|---|---|---|---|---|---|---|');
  for (const { role } of roles) {
    L.push(`| ${mdCellule(role.nom)} | ${role.statut} | ${mdCellule(role.intention_principale.texte)} | ${notesDe(role, 'Claude')} | ${notesDe(role, 'Codex')} | ${notesDe(role, 'Gemini')} | ${noteFr(role.note_retenue)} | ${notesPar(role)} |`);
  }
  L.push('');

  L.push('## 3. À traiter d\'abord : les défauts graves', '', 'Ce chapitre liste les défauts graves restés après recompte ; chacun est lié aux sujets qui le corrigent.', '');
  if (!graves.length) L.push('Aucun défaut grave ne reste après le recompte.', '');
  graves.forEach((d, i) => L.push(`${i + 1}. **${d.id}** ${d.texte} Preuve : ${d.preuves.map(preuveMd).join(' ; ')}. Corrigé par : ${d.sujets.join(', ') || 'aucun sujet'}. Vu par : ${vuPar(d.modeles)}.`));
  if (graves.length) L.push('');

  L.push('## 4. Sujets à sélectionner', '', 'Ce chapitre range les sujets par priorité puis par identifiant, avec les rôles qu\'ils servent et les groupes à construire ensemble.', '', exemplesLecture(revue).sujets, '');
  L.push('| Id | Sujet | Rôles servis | Priorité | Effort | Recommandation | Vu par |', '|---|---|---|---|---|---|---|');
  for (const s of sujets) L.push(`| ${s.id} | ${mdCellule(s.titre)} | ${mdCellule(liste(s.roles))} | ${s.priorite} | ${s.effort} | ${mdCellule(s.recommandation)} | ${vuPar(s.modeles)} |`);
  L.push('', '### Groupes recommandés', '', 'Chaque groupe réunit des sujets à construire ensemble.', '');
  revue.groupes.forEach((g, i) => L.push(`${i + 1}. **${g.titre}** : ${g.sujets.join(', ')}. ${g.raison}`));
  if (!revue.groupes.length) L.push('Aucun groupe recommandé.');
  L.push('');

  L.push('## 5. Rôle par rôle', '', 'Chaque rôle porte ses intentions, ses notes, ses bons et ses mauvais points, et les sujets qui le servent.', '', exemplesLecture(revue).roles, '');
  for (const { role, rang, defauts, sujets: ss } of roles) {
    L.push(`### 5.${rang} ${titreRole(role)}`, '');
    L.push(`Statut du rôle : ${role.statut}${role.propose_par ? `, proposé par ${liste(role.propose_par)}` : ''}.`, '');
    L.push(`Intention principale : ${role.intention_principale.texte} (${vuPar(role.intention_principale.modeles)}).`, '');
    L.push('Intentions secondaires :', '');
    if (!role.intentions_secondaires.length) L.push('- aucune intention secondaire relevée');
    for (const s of role.intentions_secondaires) L.push(`- ${s.texte} (${vuPar(s.modeles)})`);
    L.push('', `Pourquoi ${noteFr(role.note_retenue)} : ${role.pourquoi_note}`, '');
    L.push(`Notes : Claude ${notesDe(role, 'Claude')}, Codex ${notesDe(role, 'Codex')}, Gemini ${notesDe(role, 'Gemini')}. Noté par : ${notesPar(role)}.`, '');
    L.push('Bons points :', '');
    if (!role.bons_points.length) L.push('- aucun bon point relevé');
    for (const b of role.bons_points) L.push(`- ${b.id} ${b.texte} Preuve : ${b.preuves.map(preuveMd).join(' ; ')} (${vuPar(b.modeles)})`);
    L.push('', 'Mauvais points :', '', 'Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.', '');
    if (role.sans_defaut || !defauts.length) L.push('Rôle examiné sans défaut.', '');
    else {
      L.push('| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |', '|---|---|---|---|---|---|');
      for (const d of defauts) L.push(`| ${d.id} | ${d.gravite} | ${mdCellule(d.texte)} | ${d.preuves.map(preuveMd).join(' ; ')} | ${d.sujets.join(', ') || '—'} | ${vuPar(d.modeles)} |`);
      L.push('');
    }
    L.push('À implémenter :', '', 'Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l\'effet attendu pour le rôle, « Comment » la voie de correction.', '');
    if (!ss.length) L.push('Aucun sujet pour ce rôle.', '');
    else {
      L.push('| Id | Priorité | Élément | Pourquoi | Comment | Effort |', '|---|---|---|---|---|---|');
      for (const s of ss) L.push(`| ${s.id} | ${s.priorite} | ${mdCellule(s.titre)} | ${mdCellule(s.pourquoi)} | ${mdCellule(s.comment)} | ${s.effort} |`);
      L.push('');
    }
  }

  L.push('## 6. Recompte à la source', '', 'Chaque défaut grave et chaque défaut vu par un seul modèle se vérifie au commit figé, commande et résultat à l\'appui.', '');
  if (!revue.recomptes.length) L.push('Aucun recompte n\'a été dû.', '');
  else {
    L.push(exemplesLecture(revue).recompte, '');
    L.push('| Défaut | Commande | Résultat | Verdict |', '|---|---|---|---|');
    for (const r of revue.recomptes) L.push(`| ${r.defaut} | \`${mdCellule(r.commande)}\` | ${mdCellule(r.resultat)} | ${r.verdict} |`);
    L.push('');
  }
  L.push('## 7. Désaccords et constats écartés', '', 'Ce chapitre nomme les arbitrages entre modèles et les défauts que la source a démentis.', '');
  if (!revue.desaccords.length) L.push('Aucun désaccord.');
  for (const d of revue.desaccords) L.push(`- ${d}`);
  L.push('', '## 8. Hors du jugement', '', 'Ce que la revue n\'a pas jugé, dit pour que personne ne le croie couvert.', '');
  for (const h of revue.hors_jugement) L.push(`- ${h}`);
  L.push('', '## Provenance', '', `Radical : ${revue.radical}. Schéma : ${revue.schema}. Date de la revue : ${revue.date}.`, '');
  L.push(`- JSON : \`${revue.fichiers.json}\``, `- Markdown : \`${revue.fichiers.markdown}\``, `- Page : \`${revue.fichiers.html}\``);
  for (const p of revue.provenance) L.push(`- ${p}`);
  L.push('');
  return L.join('\n');
}

// ---------------------------------------------------------------------------------------------- page HTML

/** Les gloses des identifiants de la revue : le titre d'un sujet, le texte d'un défaut ou d'un bon point. */
function gloses(revue) {
  const g = {};
  for (const s of revue.sujets) g[s.id] = `${s.id} : ${s.titre}`;
  for (const d of revue.defauts) g[d.id] = `${d.id} : ${d.texte}`.slice(0, 150);
  for (const r of revue.roles) for (const b of r.bons_points) g[b.id] = `${b.id} : ${b.texte}`.slice(0, 150);
  return g;
}
/** Texte d'un champ vers la page : échappé, code entre accents graves en <code>, chaque identifiant glosé. */
function fabriqueEnLigne(revue) {
  const g = gloses(revue);
  const idsSujets = new Set(revue.sujets.map((s) => s.id));
  const gloser = (morceau) => esc(morceau).replace(RE_JETON, (j) => {
    if (idsSujets.has(j)) return `<a href="#${ancreSujet(j)}" title="${esc(g[j])}">${j}</a>`;
    const fam = Object.keys(FAMILLES).find((p) => j.startsWith(p));
    return `<span class="repere" title="${esc(g[j] || `${j} : ${FAMILLES[fam]}`)}">${j}</span>`;
  });
  return (s) => String(s).split(/(`[^`]+`)/).map((m) => (/^`[^`]+`$/.test(m) ? `<code>${esc(m.slice(1, -1))}</code>` : gloser(m))).join('');
}
function preuveHtml(p) {
  if (p.type === 'absence') {
    return `<div class="preuve">absence cherchée : « ${esc(p.motif)} » dans ${esc(liste(p.perimetre))}, rejouée par <code>${esc(p.commande)}</code> : ${esc(p.resultat)}</div>`;
  }
  return `<div class="preuve"><code>${esc(p.fichier)}:${esc(p.ligne)}</code><blockquote data-motif-ok="extrait du code cité mot pour mot au commit figé"><code>${esc(p.extrait)}</code></blockquote></div>`;
}
const th = (libelle, definition, extra = '') => `<th scope="col" data-definition="${esc(definition)}"${extra}>${libelle}</th>`;
const offFiltre = (raison) => ` data-filter-col="off" data-filter-reason="${esc(raison)}"`;
const thCase = () => th('<span class="visuellement-cache">Choix</span>', 'case à cocher : choisit la ligne pour composer le prompt de construction', ` class="case" data-sort-col="off"${offFiltre('case de sélection')}`);
const thId = (quoi) => th('Id', `identifiant stable ${quoi} dans la revue`, offFiltre('identifiant unique par ligne, couvert par la recherche'));
const badge = (classe, legende) => `<span class="badge ${esc(classe)}" aria-describedby="${legende}">${esc(classe)}</span>`;
const caseDefaut = (d) => `<input type="checkbox" class="coche-defaut" data-defaut="${esc(d.id)}" aria-label="Choisir le défaut ${esc(d.id)}">`;
const caseSujet = (s) => `<input type="checkbox" class="coche-sujet" data-sujet="${esc(s.id)}" aria-label="Choisir le sujet ${esc(s.id)}">`;
function commandes(cible, idTable, nom) {
  const quoi = cible === 'defauts' ? 'les défauts' : 'les sujets';
  return `<div class="commandes" role="group" aria-label="Sélection du tableau ${esc(nom)}"><span class="libelle">${cible === 'defauts' ? 'Défauts' : 'Sujets'} de ce tableau :</span>`
    + `<button type="button" data-action="tous" data-cible="${cible}" data-table="${idTable}" aria-label="Tous : cocher ${quoi} du tableau ${esc(nom)}">Tous</button>`
    + `<button type="button" data-action="aucun" data-cible="${cible}" data-table="${idTable}" aria-label="Aucun : décocher ${quoi} du tableau ${esc(nom)}">Aucun</button></div>`;
}
function enveloppe(idTable, nom, lignes, tableHtml, toujours = false) {
  if (lignes < SEUIL_FILTRES && !toujours) return `<div class="table-hote">${tableHtml}</div>`;
  return `<div class="recherche" role="search"><label for="r-${idTable}">Rechercher dans le tableau ${esc(nom)}</label>`
    + `<input id="r-${idTable}" type="search" data-table-search="${idTable}" autocomplete="off"></div>`
    + `<div class="table-hote">${tableHtml}</div><div class="tf-count" data-tf-count-for="${idTable}" aria-live="polite"></div>`;
}
const attrFiltrable = (lignes, toujours = false) => (lignes >= SEUIL_FILTRES || toujours ? ' data-filterable' : '');
const recommandationFacette = (r) => String(r).split(/[:,(]/)[0].trim();

function tableDefauts(defauts, idTable, nom, enLigne) {
  const corps = defauts.map((d) => `<tr><td class="case">${caseDefaut(d)}</td><td data-label="Id" class="cellule-id" title="${esc(`${d.id} : ${d.texte}`.slice(0, 150))}">${esc(d.id)}</td>`
    + `<td data-label="Gravité" data-tf-valeur="${esc(d.gravite)}">${badge(d.gravite, 'leg-gravite')}</td>`
    + `<td data-label="Constat">${enLigne(d.texte)}</td><td data-label="Preuve">${d.preuves.map(preuveHtml).join('')}</td>`
    + `<td data-label="Corrigé par">${enLigne(d.sujets.join(', ') || '—')}</td><td data-label="Vu par">${esc(vuPar(d.modeles))}</td></tr>`).join('\n');
  const t = `<table id="${idTable}" class="repli-cartes"${attrFiltrable(defauts.length)}><caption>${esc(nom)}</caption><thead><tr>`
    + thCase() + thId('du défaut (D-nn)') + th('Gravité', 'grave, majeur ou mineur, après recompte à la source ; légende en tête de page', ' aria-describedby="leg-gravite"')
    + th('Constat', 'l\'écart observé, en une phrase', offFiltre('texte libre, couvert par la recherche'))
    + th('Preuve', 'fichier et ligne au commit figé, avec l\'extrait cité', offFiltre('texte libre, couvert par la recherche'))
    + th('Corrigé par', 'les sujets qui corrigent ce défaut ; cocher le défaut les coche', offFiltre('liste d\'identifiants de sujets, couverte par la recherche'))
    + th('Vu par', 'les modèles qui ont relevé le constat : Claude, Codex, Gemini')
    + `</tr></thead><tbody>\n${corps}\n</tbody></table>`;
  return commandes('defauts', idTable, nom) + enveloppe(idTable, nom, defauts.length, t);
}
function tableSujetsRole(ss, idTable, nom, enLigne) {
  const corps = ss.map((s) => `<tr><td class="case">${caseSujet(s)}</td><td data-label="Id" class="cellule-id"><a href="#${ancreSujet(s.id)}" title="${esc(`${s.id} : ${s.titre}`)}">${esc(s.id)}</a></td>`
    + `<td data-label="Priorité" data-tf-valeur="${esc(s.priorite)}">${badge(s.priorite, 'leg-priorite')}</td>`
    + `<td data-label="Élément">${enLigne(s.titre)}</td><td data-label="Pourquoi">${enLigne(s.pourquoi)}</td>`
    + `<td data-label="Comment">${enLigne(s.comment)}</td><td data-label="Effort">${esc(s.effort)}</td></tr>`).join('\n');
  const t = `<table id="${idTable}" class="repli-cartes"${attrFiltrable(ss.length)}><caption>${esc(nom)}</caption><thead><tr>`
    + thCase() + thId('du sujet (IU-nn)') + th('Priorité', 'P1, P2 ou P3 ; ordonne le tableau ; légende en tête de page', ' aria-describedby="leg-priorite"')
    + th('Élément', 'ce qu\'il faut construire', offFiltre('texte libre, couvert par la recherche'))
    + th('Pourquoi', 'l\'effet attendu pour le rôle', offFiltre('texte libre, couvert par la recherche'))
    + th('Comment', 'la voie de correction proposée, dans le code du produit', offFiltre('texte libre, couvert par la recherche'))
    + th('Effort', 'S, M ou L : ordre de grandeur, sans chiffrage', ' aria-describedby="leg-effort"')
    + `</tr></thead><tbody>\n${corps}\n</tbody></table>`;
  return commandes('sujets', idTable, nom) + enveloppe(idTable, nom, ss.length, t);
}

export const SOMMAIRE = [
  ['methode', '1. Méthode', 'ce qui a été lu, par qui, sur quelle échelle'],
  ['notes', '2. Les notes', 'la note de chaque rôle et ses modèles'],
  ['graves', '3. Défauts graves', 'ce qui se traite en premier'],
  ['sujets', '4. Sujets à sélectionner', 'la liste générale et les groupes'],
  ['roles', '5. Rôle par rôle', 'intentions, points et sujets de chaque rôle'],
  ['recompte', '6. Recompte', 'les défauts vérifiés à la source'],
  ['desaccords', '7. Désaccords', 'arbitrages et constats écartés'],
  ['hors-jugement', '8. Hors du jugement', 'ce que la revue ne couvre pas'],
  ['provenance', 'Provenance', 'radical, fichiers et sources'],
  ['prompt', 'Prompt', 'le texte à coller dans une session'],
];
export function rendreSommaire() {
  return '<nav class="toc" aria-label="Sommaire"><ol>'
    + SOMMAIRE.map(([id, t, d]) => `<li><a href="#${id}"><span class="toc-t">${esc(t)}</span><span class="toc-d">${esc(d)}</span></a></li>`).join('')
    + '</ol></nav>';
}

export function rendreContenuHtml(revue) {
  const { sujets, graves, roles } = modele(revue);
  const enLigne = fabriqueEnLigne(revue);
  const H = [];
  H.push(`<p class="chapeau">Lecteur : ${enLigne(revue.lecteur)}</p>`, `<p class="chapeau">${enLigne(revue.chapeau)}</p>`);
  if (revue.statut_remise === 'remise partielle') {
    H.push(`<div class="card alerte" role="note"><p><strong>Statut : remise partielle.</strong> Fonctions cassées : ${revue.fonctions_cassees.map(enLigne).join(' ; ')}.</p></div>`);
  } else H.push('<p>Statut : remise complète.</p>');
  H.push(`<p>Page livrée : page ${esc(revue.page_livree.page)}. ${enLigne(revue.page_livree.raison)}</p>`);
  const familles = famillesPresentes(revue);
  H.push(`<div class="card legende" data-legende-codes="${familles.join(',')}"><p>Légende des repères :</p><ul class="serre">`
    + familles.map((p) => `<li><strong>${p}nn</strong> : ${esc(FAMILLES[p])}.</li>`).join('')
    + `<li id="leg-gravite">${esc(LEGENDES.gravite)}</li><li id="leg-priorite">${esc(LEGENDES.priorite)}</li><li id="leg-effort">${esc(LEGENDES.effort)}</li><li id="leg-note">${esc(LEGENDES.note)}</li></ul></div>`);
  H.push('<div class="card barre-selection" role="group" aria-label="Sélection sur toute la page">'
    + '<div class="commandes"><span class="libelle">Tous les défauts de la page :</span><button type="button" data-action="tous" data-cible="defauts" data-table="" aria-label="Tous : cocher tous les défauts de la page">Tous</button><button type="button" data-action="aucun" data-cible="defauts" data-table="" aria-label="Aucun : décocher tous les défauts de la page">Aucun</button></div>'
    + '<div class="commandes"><span class="libelle">Tous les sujets de la page :</span><button type="button" data-action="tous" data-cible="sujets" data-table="" aria-label="Tous : cocher tous les sujets de la page">Tous</button><button type="button" data-action="aucun" data-cible="sujets" data-table="" aria-label="Aucun : décocher tous les sujets de la page">Aucun</button></div>'
    + '<p class="compte-choix"><span data-compte-choix>aucun sujet choisi</span> · <a href="#prompt">aller au prompt</a></p></div>');

  H.push('<section id="methode"><h2>1. Méthode</h2>', `<p class="ch-apprend contenu">Ce chapitre dit ce qui a été lu, par qui, et sur quelle échelle. Commit figé : <code>${esc(revue.commit)}</code>, revue du ${esc(revue.date)}.</p>`);
  H.push('<ul class="serre">' + revue.methode.notes.map((n) => `<li>${enLigne(n)}</li>`).join('') + '</ul>');
  H.push('<div class="table-hote"><table class="repli-cartes"><caption>Modèles et sorties</caption><thead><tr>'
    + th('Modèle', 'le modèle qui a relu le dossier figé') + th('Sortie', 'ce que le modèle a rendu, et si sa sortie a passé la validation') + th('Durée', 'durée du geste du modèle, en secondes', ' class="num"')
    + '</tr></thead><tbody>'
    + revue.methode.agents.map((a) => `<tr><td data-label="Modèle">${esc(a.modele)}</td><td data-label="Sortie">${enLigne(a.sortie)}</td><td data-label="Durée" class="num">${a.duree_s === null || a.duree_s === undefined ? '—' : esc(a.duree_s) + ' s'}</td></tr>`).join('')
    + '</tbody></table></div>');
  if (revue.commits) H.push('<p>Dépôts lus, chacun à son commit figé :</p><ul class="serre">' + Object.entries(revue.commits).map(([depot, sha]) => `<li><code>${esc(depot)}</code> : <code>${esc(sha)}</code></li>`).join('') + '</ul>');
  H.push('<p id="def-dossier">Dossier de lecture, copié depuis le commit figé :</p><div class="liste-defilante" role="region" tabindex="0" aria-labelledby="def-dossier"><ul class="serre">' + revue.methode.dossier_lecture.map((f) => `<li><code>${esc(f)}</code></li>`).join('') + '</ul></div>');
  H.push('<p id="def-echelle">Échelle des notes, la même pour chaque modèle :</p><div class="table-hote"><table class="repli-cartes"><caption>Échelle des notes</caption><thead><tr>'
    + th('Note', 'tranche de note sur 10', ' aria-describedby="def-echelle"') + th('Sens', 'ce que la tranche dit de l\'intention principale du rôle')
    + '</tr></thead><tbody>'
    + revue.echelle.map((e) => `<tr><td data-label="Note">${esc(e.notes)}</td><td data-label="Sens">${enLigne(e.sens)}</td></tr>`).join('') + '</tbody></table></div></section>');

  H.push('<section id="notes"><h2>2. Les notes</h2><p class="ch-apprend contenu" id="def-note-retenue">La note retenue est la médiane des notes données au rôle ; le tableau dit quels modèles ont noté chaque rôle.</p>' + `<p class="exemple-lecture">${enLigne(exemplesLecture(revue).notes)}</p>`);
  const exemptionNotes = roles.length >= SEUIL_FILTRES ? ' data-filterable="off" data-filterable-reason="synthèse d\'une ligne par rôle, lue en entier ; chaque rôle a son chapitre"' : '';
  H.push(`<div class="table-hote"><table class="repli-cartes"${exemptionNotes}><caption>Notes par rôle et par modèle</caption><thead><tr>`
    + th('Rôle', 'rôle réel du produit, ou rôle à créer') + th('Statut', 'existant dans le code, ou à créer') + th('Intention principale', 'ce que le rôle veut accomplir avant tout')
    + th('Claude', 'note sur 10 de Claude, après recompte ; celle d\'avant entre parenthèses') + th('Codex', 'note sur 10 de Codex') + th('Gemini', 'note sur 10 de Gemini')
    + th('Note retenue', 'médiane des notes du rôle, sur 10', ' aria-describedby="def-note-retenue"') + th('Noté par', 'les modèles qui ont noté le rôle')
    + '</tr></thead><tbody>'
    + roles.map(({ role, rang }) => `<tr><td data-label="Rôle"><a href="#role-${rang}-titre">${esc(role.nom)}</a></td><td data-label="Statut">${esc(role.statut)}</td><td data-label="Intention principale">${enLigne(role.intention_principale.texte)}</td>`
      + `<td data-label="Claude">${esc(notesDe(role, 'Claude'))}</td><td data-label="Codex">${esc(notesDe(role, 'Codex'))}</td><td data-label="Gemini">${esc(notesDe(role, 'Gemini'))}</td>`
      + `<td data-label="Note retenue"><strong>${esc(noteFr(role.note_retenue))}</strong></td><td data-label="Noté par">${esc(notesPar(role))}</td></tr>`).join('')
    + '</tbody></table></div></section>');

  H.push('<section id="graves"><h2>3. À traiter d\'abord : les défauts graves</h2><p class="ch-apprend contenu">Ce chapitre liste les défauts graves restés après recompte ; chacun est lié aux sujets qui le corrigent.</p>');
  if (!graves.length) H.push('<p>Aucun défaut grave ne reste après le recompte.</p>');
  else H.push('<ol>' + graves.map((d) => `<li><label class="ligne-grave">${caseDefaut(d)} <strong title="${esc(`${d.id} : ${d.texte}`.slice(0, 150))}">${esc(d.id)}</strong></label> ${enLigne(d.texte)} Preuve : ${d.preuves.map(preuveHtml).join('')} Corrigé par : ${enLigne(d.sujets.join(', ') || 'aucun sujet')}. Vu par : ${esc(vuPar(d.modeles))}.</li>`).join('') + '</ol>');
  H.push('</section>');

  const idGeneral = 't-sujets';
  H.push('<section id="sujets"><h2>4. Sujets à sélectionner</h2><p class="ch-apprend contenu">Ce chapitre range les sujets par priorité puis par identifiant, avec les rôles qu\'ils servent et les groupes à construire ensemble.</p>', `<p class="exemple-lecture">${enLigne(exemplesLecture(revue).sujets)}</p>`);
  const corpsSujets = sujets.map((s) => `<tr id="${ancreSujet(s.id)}"><td class="case">${caseSujet(s)}</td><td data-label="Id" class="cellule-id" title="${esc(`${s.id} : ${s.titre}`)}">${esc(s.id)}</td><td data-label="Sujet">${enLigne(s.titre)}</td><td data-label="Rôles servis">${esc(liste(s.roles))}</td>`
    + `<td data-label="Priorité" data-tf-valeur="${esc(s.priorite)}">${badge(s.priorite, 'leg-priorite')}</td><td data-label="Effort">${esc(s.effort)}</td>`
    + `<td data-label="Recommandation" data-tf-valeur="${esc(recommandationFacette(s.recommandation))}">${enLigne(s.recommandation)}</td><td data-label="Vu par">${esc(vuPar(s.modeles))}</td></tr>`).join('\n');
  const tableGenerale = `<table id="${idGeneral}" class="repli-cartes" data-filterable><caption>Tous les sujets</caption><thead><tr>`
    + thCase() + thId('du sujet (IU-nn)') + th('Sujet', 'ce qu\'il faut construire', offFiltre('texte libre, couvert par la recherche'))
    + th('Rôles servis', 'les rôles que le sujet sert', offFiltre('liste de rôles, couverte par la recherche'))
    + th('Priorité', 'P1, P2 ou P3 ; ordonne le tableau ; légende en tête de page', ' aria-describedby="leg-priorite"')
    + th('Effort', 'S, M ou L : ordre de grandeur, sans chiffrage', ' aria-describedby="leg-effort"')
    + th('Recommandation', 'retenir, différer, ou décision du porteur') + th('Vu par', 'les modèles qui ont proposé le sujet')
    + `</tr></thead><tbody>\n${corpsSujets}\n</tbody></table>`;
  H.push(commandes('sujets', idGeneral, 'Tous les sujets'));
  H.push(enveloppe(idGeneral, 'Tous les sujets', sujets.length, tableGenerale, true));
  H.push('<h3>Groupes recommandés</h3><p>Chaque groupe réunit des sujets à construire ensemble.</p>');
  if (!revue.groupes.length) H.push('<p>Aucun groupe recommandé.</p>');
  else H.push('<ol>' + revue.groupes.map((g, i) => `<li><strong>${esc(g.titre)}</strong> : ${enLigne(g.sujets.join(', '))}. ${enLigne(g.raison)}`
    + `<span class="groupe-actions" role="group" aria-label="Sélection du groupe ${esc(g.titre)}"><button type="button" data-action="groupe-tous" data-groupe="${i}" aria-label="Cocher les sujets du groupe ${esc(g.titre)}">Cocher le groupe</button>`
    + `<button type="button" data-action="groupe-aucun" data-groupe="${i}" aria-label="Décocher les sujets du groupe ${esc(g.titre)}">Décocher le groupe</button></span></li>`).join('') + '</ol>');
  H.push('</section>');

  // Un onglet par rôle (composant tabs.js du socle) : la page tient sous le seuil de capture de render_page.py
  // (CAP-1, 50 000 px) quel que soit le nombre de rôles. Les cases, Tous et Aucun de la page, la propagation et
  // le prompt agissent sur toutes les cases du document, panneaux masqués compris.
  H.push('<section id="roles"><h2>5. Rôle par rôle</h2><p class="ch-apprend contenu">Chaque rôle porte ses intentions, ses notes, ses bons et ses mauvais points, et les sujets qui le servent. Un onglet par rôle ; une coche vaut pour tous les onglets, et Tous et Aucun en tête de page agissent aussi sur les rôles masqués.</p>' + `<p class="exemple-lecture">${enLigne(exemplesLecture(revue).roles)}</p>`);
  H.push('<div class="tabs onglets-roles" data-tabs><div role="tablist" aria-label="Rôles du produit">'
    + roles.map(({ role, rang }) => `<button type="button" role="tab" id="onglet-role-${rang}" aria-controls="role-${rang}" aria-selected="${rang === 1 ? 'true' : 'false'}"${rang === 1 ? '' : ' tabindex="-1"'}>${esc(role.nom)} <span class="onglet-note"><span class="visuellement-cache">note retenue </span>${esc(noteFr(role.note_retenue))}</span></button>`).join('')
    + '</div>');
  for (const { role, rang, defauts, sujets: ss } of roles) {
    H.push(`<section id="role-${rang}" class="role" role="tabpanel" aria-labelledby="onglet-role-${rang}"${rang === 1 ? '' : ' hidden'}><h3 id="role-${rang}-titre">5.${rang} ${esc(titreRole(role))}</h3>`);
    H.push(`<p>Statut du rôle : ${esc(role.statut)}${role.propose_par ? `, proposé par ${esc(liste(role.propose_par))}` : ''}.</p>`);
    H.push(`<p>Intention principale : ${enLigne(role.intention_principale.texte)} <span class="modeles">(${esc(vuPar(role.intention_principale.modeles))})</span>.</p>`);
    H.push('<p>Intentions secondaires :</p><ul class="serre">' + (role.intentions_secondaires.length ? role.intentions_secondaires.map((s) => `<li>${enLigne(s.texte)} <span class="modeles">(${esc(vuPar(s.modeles))})</span></li>`).join('') : '<li>aucune intention secondaire relevée</li>') + '</ul>');
    H.push(`<p>Pourquoi ${esc(noteFr(role.note_retenue))} : ${enLigne(role.pourquoi_note)}</p>`);
    H.push(`<p>Notes : Claude ${esc(notesDe(role, 'Claude'))}, Codex ${esc(notesDe(role, 'Codex'))}, Gemini ${esc(notesDe(role, 'Gemini'))}. Noté par : ${esc(notesPar(role))}.</p>`);
    H.push('<h4>Bons points</h4>');
    if (!role.bons_points.length) H.push('<p>Aucun bon point relevé.</p>');
    else H.push('<ul class="serre">' + role.bons_points.map((b) => `<li><span class="repere" title="${esc(`${b.id} : ${b.texte}`.slice(0, 150))}">${esc(b.id)}</span> ${enLigne(b.texte)} Preuve : ${b.preuves.map(preuveHtml).join('')} <span class="modeles">(${esc(vuPar(b.modeles))})</span></li>`).join('') + '</ul>');
    H.push('<h4>Mauvais points</h4>', '<p>Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.</p>');
    if (role.sans_defaut || !defauts.length) H.push('<p>Rôle examiné sans défaut.</p>');
    else H.push(tableDefauts(defauts, `t-defauts-${rang}`, `Mauvais points, ${role.nom}`, enLigne));
    H.push('<h4>À implémenter</h4>', '<p>Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l\'effet attendu pour le rôle, « Comment » la voie de correction.</p>');
    if (!ss.length) H.push('<p>Aucun sujet pour ce rôle.</p>');
    else H.push(tableSujetsRole(ss, `t-sujets-${rang}`, `À implémenter, ${role.nom}`, enLigne));
    H.push('</section>');
  }
  H.push('</div></section>');

  H.push('<section id="recompte"><h2>6. Recompte à la source</h2><p class="ch-apprend contenu">Chaque défaut grave et chaque défaut vu par un seul modèle se vérifie au commit figé, commande et résultat à l\'appui.</p>');
  if (!revue.recomptes.length) H.push('<p>Aucun recompte n\'a été dû.</p>');
  else {
    H.push(`<p class="exemple-lecture">${enLigne(exemplesLecture(revue).recompte)}</p>`);
    const exemption = revue.recomptes.length >= SEUIL_FILTRES ? ' data-filterable="off" data-filterable-reason="journal de vérification lu en entier, jamais filtré"' : '';
    H.push(`<div class="table-hote" role="region" tabindex="0" aria-label="Recompte des défauts, tableau défilant"><table class="repli-cartes"${exemption}><caption>Recompte des défauts</caption><thead><tr>`
      + th('Défaut', 'le défaut recompté') + th('Commande', 'la commande rejouée au commit figé') + th('Résultat', 'ce que la commande a rendu') + th('Verdict', 'confirmé, démenti, ou confirmé à une autre gravité')
      + '</tr></thead><tbody>'
      + revue.recomptes.map((r) => `<tr><td data-label="Défaut" class="cellule-code">${enLigne(r.defaut)}</td><td data-label="Commande" class="cellule-code">${esc(r.commande)}</td><td data-label="Résultat">${enLigne(r.resultat)}</td><td data-label="Verdict">${esc(r.verdict)}</td></tr>`).join('') + '</tbody></table></div>');
  }
  H.push('</section>');
  H.push('<section id="desaccords"><h2>7. Désaccords et constats écartés</h2><p class="ch-apprend contenu">Ce chapitre nomme les arbitrages entre modèles et les défauts que la source a démentis.</p>'
    + (revue.desaccords.length ? '<ul>' + revue.desaccords.map((d) => `<li>${enLigne(d)}</li>`).join('') + '</ul>' : '<p>Aucun désaccord.</p>') + '</section>');
  H.push('<section id="hors-jugement"><h2>8. Hors du jugement</h2><p class="ch-apprend contenu">Ce que la revue n\'a pas jugé, dit pour que personne ne le croie couvert.</p><ul>'
    + revue.hors_jugement.map((h) => `<li>${enLigne(h)}</li>`).join('') + '</ul></section>');
  H.push(`<section id="provenance"><h2>Provenance</h2><p class="ch-apprend contenu">Ce chapitre dit d'où vient chaque fichier de la revue et quelles sources elle a lues.</p><p>Radical : ${esc(revue.radical)}. Schéma : ${esc(revue.schema)}. Date de la revue : ${esc(revue.date)}.</p><ul>`
    + `<li>JSON : <code>${esc(revue.fichiers.json)}</code></li><li>Markdown : <code>${esc(revue.fichiers.markdown)}</code></li><li>Page : <code>${esc(revue.fichiers.html)}</code></li>`
    + revue.provenance.map((p) => `<li>${enLigne(p)}</li>`).join('') + '</ul></section>');
  H.push('<section id="prompt" aria-labelledby="prompt-titre"><h2 id="prompt-titre">Prompt de construction</h2>'
    + '<p class="ch-apprend contenu">Le prompt se recompose à chaque coche. Collez-le dans une nouvelle session ouverte dans le produit.</p>'
    + '<p id="prompt-vide">Aucun sujet choisi : cochez un défaut ou un sujet pour composer le prompt.</p>'
    + '<label for="prompt-texte" class="visuellement-cache">Texte du prompt</label><textarea id="prompt-texte" readonly hidden></textarea>'
    + '<div class="prompt-actions"><button type="button" id="prompt-copier" disabled>Copier le prompt</button><p id="prompt-etat" class="etat-copie" aria-live="polite"></p></div></section>');
  return H.join('\n');
}

/** Les données de propagation et du prompt : seuls des champs du JSON, échappés pour un bloc de données. */
export function donneesPage(revue) {
  const liens = {};
  for (const d of revue.defauts) liens[d.id] = [...d.sujets];
  const sujets = {};
  for (const s of revue.sujets) sujets[s.id] = { titre: s.titre, roles: s.roles, pourquoi: s.pourquoi, comment: s.comment, priorite: s.priorite, effort: s.effort };
  const groupes = revue.groupes.map((g) => [...g.sujets]);
  return JSON.stringify({ liens, sujets, groupes, markdown: revue.fichiers.markdown, consigne_finale: CONSIGNE_FINALE }).replace(/</g, '\\u003c');
}

export async function blocsComposants(noms) {
  // Le bloc canonique du socle (embarquer-composants.mjs) : marqué, empreinte comprise, jamais une copie collée à la main.
  const { blocCanonique } = await import('../../digit-ai-page-html/scripts/embarquer-composants.mjs');
  return noms.map((n) => blocCanonique(n, fs.readFileSync(path.join(SKILLSROOT, 'digit-ai-page-html', 'assets', n), 'utf8'))).join('\n');
}

export async function rendreHtml(revue, gabaritChemin = path.join(SKILLDIR, 'assets', 'gabarit-intentions.html')) {
  const gabarit = fs.readFileSync(gabaritChemin, 'utf8');
  const indice = (/(\d{8}[a-z]{1,2})$/.exec(revue.radical) || [])[1] || revue.date.replace(/-/g, '');
  const remplacements = {
    TITRE: esc(`Digit-AI — Intentions des utilisateurs · ${revue.produit} — ${indice}`),
    DESCRIPTION: esc(`Revue des intentions de chaque rôle de ${revue.produit} au commit ${revue.commit}, notes sur 10, défauts prouvés et sujets à choisir pour composer un prompt de construction.`),
    LETTRE: encodeURIComponent(revue.produit.trim()[0].toUpperCase()),
    SURTITRE: esc(`${revue.produit} · Revue des intentions · commit ${revue.commit}`),
    H1: esc(`${revue.produit} : ce que chaque utilisateur veut faire, et la note de l'application`),
    SOMMAIRE: rendreSommaire(),
    CONTENU: rendreContenuHtml(revue),
    PIED: esc(`${revue.produit} · ${revue.radical} · ${revue.date}`),
    DONNEES: donneesPage(revue),
    COMPOSANTS_CSS: await blocsComposants(COMPOSANTS_CSS),
    COMPOSANTS_JS: await blocsComposants(COMPOSANTS_JS),
  };
  let html = gabarit;
  for (const [k, v] of Object.entries(remplacements)) html = html.split(`@@${k}@@`).join(v);
  const reste = /@@[A-Z_]+@@/.exec(html);
  if (reste) throw new Error(`emplacement du gabarit non rempli : ${reste[0]}`);
  return html;
}

export function validerRevue(revue) {
  const schema = lireJson(path.join(SKILLDIR, 'references', 'schema-revue.json'));
  return valider(schema, revue);
}

async function main() {
  const o = options(process.argv.slice(2), ['md', 'html', 'gabarit', 'seulement']);
  const fichier = o._[0];
  if (!fichier || !fs.existsSync(fichier)) { console.error('usage : node rendre.mjs <revue.json> [--md f.md] [--html f.html] [--gabarit g.html] [--seulement md|html]'); process.exit(2); }
  const revue = lireJson(fichier);
  const ecarts = validerRevue(revue);
  if (ecarts.length) { console.error(`JSON invalide (${ecarts.length} écart(s)) :\n- ${ecarts.slice(0, 40).join('\n- ')}${ecarts.length > 40 ? `\n… ${ecarts.length - 40} de plus` : ''}`); process.exit(1); }
  const base = fichier.replace(/\.json$/i, '');
  const ecrits = [];
  try {
    if (o.seulement !== 'html') { const f = o.md || `${base}.md`; fs.writeFileSync(f, rendreMarkdown(revue), 'utf8'); ecrits.push(f); }
    if (o.seulement !== 'md') { const f = o.html || `${base}.html`; fs.writeFileSync(f, await rendreHtml(revue, o.gabarit || undefined), 'utf8'); ecrits.push(f); }
  } catch (e) { console.error(String(e.message || e)); process.exit(1); }
  console.log(JSON.stringify({ verdict: 'RENDU', fichiers: ecrits }, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
