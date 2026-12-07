#!/usr/bin/env node
// fixtures.mjs — écrit ou vérifie les fixtures de l'oracle : une verte et une rouge par famille de contrôle
// (identifiants, liens, groupes, présence, propagation, séquence des coches). Produit fictif « Exemple », tenants
// client-a et client-b : aucune donnée réelle.
//
//   node fixtures.mjs --ecrire     (ré)écrit fixtures/<cas>/ depuis la revue verte et ses mutations
//   node fixtures.mjs --verifier   rend 1 si une fixture du dépôt diffère de ce que ce script écrit (dérive)
//   node fixtures.mjs --vers <d>   écrit les fixtures dans un autre dossier (la recette)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKILLDIR, options } from './lib.mjs';
import { rendreMarkdown, rendreHtml } from './rendre.mjs';

export const RADICAL = 'Exemple - Revue - Intentions des utilisateurs - 20261206a';
const preuve = (fichier, ligne, extrait) => ({ fichier, ligne, extrait });

export function revueVerte() {
  return {
    schema: 'intentions-revue/1', produit: 'Exemple', commit: 'a1b2c3d', date: '2026-12-06', radical: RADICAL,
    fichiers: { markdown: `output/${RADICAL}.md`, html: `output/${RADICAL}.html`, json: `output/${RADICAL}.json` },
    lecteur: 'le porteur du produit Exemple, qui choisit quoi construire au prochain run.',
    chapeau: 'Revue fictive de la recette du skill intentions : 2 rôles existants, 1 rôle à créer, 4 défauts et 4 sujets, tenants client-a et client-b.',
    statut_remise: 'complète', fonctions_cassees: [],
    page_livree: { page: 'base', raison: 'Page de base de la recette, rendue par le gabarit du skill.' },
    methode: {
      dossier_lecture: ['app/routes.py', 'app/droits.py', 'docs/FONCTIONNEL.md'],
      agents: [{ modele: 'Claude', sortie: 'notes écrites avant lecture des tiers', duree_s: null }, { modele: 'Codex', sortie: 'sortie valide', duree_s: 180 }, { modele: 'Gemini', sortie: 'sortie valide', duree_s: 240 }],
      notes: ['Dossier pseudonymisé : les tenants sont client-a et client-b.'],
    },
    echelle: [
      { notes: '0 à 2', sens: 'l\'intention principale ne peut pas être accomplie' },
      { notes: '3 à 4', sens: 'accomplie en partie, avec un contournement' },
      { notes: '5 à 6', sens: 'accomplie, avec des frictions majeures' },
      { notes: '7 à 8', sens: 'accomplie, frictions mineures seulement' },
      { notes: '9 à 10', sens: 'accomplie sans friction' },
    ],
    roles: [
      { nom: 'Administrateur', statut: 'existant', intention_principale: { texte: 'Donner aux bonnes personnes l\'accès dont elles ont besoin.', modeles: ['Claude', 'Codex', 'Gemini'] },
        intentions_secondaires: [{ texte: 'Retirer vite un accès.', modeles: ['Claude', 'Codex'] }, { texte: 'Suivre la dépense de client-a.', modeles: ['Gemini'] }, { texte: 'Prouver qui a fait quoi.', modeles: ['Claude'] }],
        notes: [{ modele: 'Claude', note: 6, avant_recompte: 7 }, { modele: 'Codex', note: 5 }, { modele: 'Gemini', note: 6 }], note_retenue: 6,
        pourquoi_note: 'Il administre tout depuis le portail, mais une révocation laisse une clé active.',
        bons_points: [{ id: 'B-01', texte: 'Invitation par lien à usage unique.', preuves: [preuve('app/routes.py', '40', 'def inviter(personne):')], modeles: ['Claude', 'Codex'] }], sans_defaut: false },
      { nom: 'Utilisateur', statut: 'existant', intention_principale: { texte: 'Obtenir une réponse utile sans connaître la technique.', modeles: ['Claude', 'Codex', 'Gemini'] },
        intentions_secondaires: [{ texte: 'Reprendre une conversation.', modeles: ['Claude', 'Gemini'] }, { texte: 'Exporter sa réponse.', modeles: ['Codex'] }, { texte: 'Savoir où part son message.', modeles: ['Claude'] }],
        notes: [{ modele: 'Claude', note: 7 }, { modele: 'Gemini', note: 6 }], note_retenue: 6.5,
        pourquoi_note: 'Un usage courant se fait de bout en bout ; l\'export manque.',
        bons_points: [{ id: 'B-02', texte: 'Réponse en flux avec arrêt.', preuves: [preuve('app/routes.py', '88', 'async def repondre(flux):')], modeles: ['Claude', 'Codex', 'Gemini'] }], sans_defaut: false },
      { nom: 'Auditeur', statut: 'à créer', propose_par: ['Gemini'], intention_principale: { texte: 'Revoir les accès sans droit d\'administration.', modeles: ['Gemini'] },
        intentions_secondaires: [], notes: [{ modele: 'Gemini', note: 2 }], note_retenue: 2,
        pourquoi_note: 'Aucun rôle de lecture seule ne sert cette intention aujourd\'hui.', bons_points: [], sans_defaut: false },
    ],
    defauts: [
      { id: 'D-01', roles: ['Administrateur'], gravite: 'grave', texte: 'Révoquer une personne laisse sa seconde clé active pendant la bascule.', preuves: [preuve('app/routes.py', '120-124', 'for cle in cles[:1]:')], modeles: ['Codex', 'Gemini'], sujets: ['IU-61', 'IU-62'], lien_infere: false },
      { id: 'D-02', roles: ['Administrateur'], gravite: 'majeur', texte: 'La révocation ne journalise pas son auteur.', preuves: [{ type: 'absence', perimetre: ['app/routes.py', 'app/droits.py'], motif: 'journaliser_revocation', commande: 'git grep -n journaliser_revocation a1b2c3d -- app/routes.py app/droits.py', resultat: 'aucune ligne' }], modeles: ['Claude'], sujets: ['IU-61'], lien_infere: false },
      { id: 'D-03', roles: ['Utilisateur'], gravite: 'mineur', texte: 'Le libellé « Exporter » ouvre un menu vide.', preuves: [preuve('app/vues.py', '15', 'bouton("Exporter")')], modeles: ['Gemini'], sujets: ['IU-63'], lien_infere: 'lien inféré : même rôle, sujet IU-63 du tableau « À implémenter ».' },
      { id: 'D-04', roles: ['Auditeur'], gravite: 'majeur', texte: 'Aucun rôle ne lit les accès sans pouvoir les modifier.', preuves: [preuve('app/droits.py', '7', 'ROLES = ("admin", "utilisateur")')], modeles: ['Gemini'], sujets: ['IU-64'], lien_infere: false },
    ],
    sujets: [
      { id: 'IU-61', titre: 'Révoquer toutes les clés d\'une personne, et journaliser l\'auteur', roles: ['Administrateur'], priorite: 'P1', effort: 'S', recommandation: 'retenir', pourquoi: 'Couper une personne d\'un seul geste, et le prouver.', comment: 'Boucle sur toutes les clés du titulaire, puis une ligne de journal.', modeles: ['Claude', 'Codex', 'Gemini'], arbitrages: ['priorité P1 (Codex) contre P2 (Claude) : la plus haute'] },
      { id: 'IU-62', titre: 'Clore la bascule à la révocation', roles: ['Administrateur', 'Utilisateur'], priorite: 'P2', effort: 'M', recommandation: 'retenir après IU-61', pourquoi: 'Aucune clé ne survit à une révocation.', comment: 'Fermer la fenêtre de bascule dans la même transaction.', modeles: ['Gemini'], arbitrages: [] },
      { id: 'IU-63', titre: 'Export de la réponse', roles: ['Utilisateur'], priorite: 'P3', effort: 'S', recommandation: 'différer', pourquoi: 'Reprendre la réponse dans son document.', comment: 'Bouton qui télécharge la réponse en Markdown.', modeles: ['Codex', 'Gemini'], arbitrages: ['effort S (Codex) contre M (Gemini) : le plus grand serait M, ramené à S après recompte'] },
      { id: 'IU-64', titre: 'Rôle Auditeur en lecture seule', roles: ['Auditeur'], priorite: 'P2', effort: 'L', recommandation: 'décision du porteur : un rôle nouveau', pourquoi: 'Revoir les accès sans pouvoir les modifier.', comment: 'Droit de lecture sur les pages Comptes et Journal.', modeles: ['Gemini'], arbitrages: [] },
    ],
    groupes: [{ titre: 'Lot 1, sécurité', sujets: ['IU-61', 'IU-62'], raison: 'Les 2 ferment la même faille de révocation.' }, { titre: 'À décider', sujets: ['IU-64'], raison: 'Un rôle nouveau change le référentiel des droits.' }],
    recomptes: [{ defaut: 'D-01', commande: 'git show a1b2c3d:app/routes.py', resultat: 'lignes 120 à 124 : seule la première clé est révoquée', verdict: 'confirmé' }, { defaut: 'D-02', commande: 'git grep -n journaliser_revocation a1b2c3d -- app/routes.py app/droits.py', resultat: 'aucune ligne', verdict: 'confirmé' }],
    desaccords: ['D-01 : Codex le classe grave, Gemini majeur ; retenu grave après lecture des lignes 120 à 124.'],
    hors_jugement: ['Aucun parcours rejoué sur une pile : les notes portent sur le code lu.'],
    provenance: ['Revue fictive écrite pour la recette du skill.'],
  };
}

/**
 * Une grosse revue (TF-3109) : 44 défauts et 33 sujets, des chemins longs sans espace dans les preuves et les
 * commandes, un dossier de lecture de 60 fichiers, un recompte pour chaque défaut grave. La revue réelle de 39
 * défauts avait dépassé le seuil de capture à 390 px et fait déborder des cartes : la page de cette revue doit
 * rendre sans bloquant de `render_page.py` aux 7 largeurs, en clair et en sombre.
 */
export function revueGrosse() {
  const r = JSON.parse(JSON.stringify(revueVerte()));
  const noms = r.roles.map((x) => x.nom);
  const long = (i) => `backend/application/services/gestion_des_droits_et_des_acces/revocation/orchestrateur_de_revocation_des_cles_secondaires_du_titulaire_${String(i).padStart(2, '0')}.py`;
  r.methode.dossier_lecture = Array.from({ length: 60 }, (_, i) => long(i));
  const gravites = ['grave', 'majeur', 'mineur'];
  r.sujets = Array.from({ length: 33 }, (_, i) => ({
    id: `IU-${61 + i}`, titre: `Sujet ${i + 1} : corriger la révocation et sa trace dans le journal des accès`, roles: [noms[i % 3]], priorite: ['P1', 'P2', 'P3'][i % 3], effort: ['S', 'M', 'L'][i % 3],
    recommandation: i % 2 ? 'retenir' : 'différer', pourquoi: `Le rôle ${noms[i % 3]} atteint son intention sans contournement pour le cas ${i + 1}.`,
    comment: `Fermer la fenêtre dans la même transaction, puis journaliser l'auteur du geste pour le cas ${i + 1}.`, modeles: ['Claude', 'Codex'], arbitrages: [],
  }));
  r.defauts = Array.from({ length: 44 }, (_, i) => {
    const id = `D-${String(i + 1).padStart(2, '0')}`;
    const sujets = [`IU-${61 + (i % 33)}`];
    if (i % 7 === 0) sujets.push(`IU-${61 + ((i + 5) % 33)}`);
    return {
      id, roles: [noms[i % 3]], gravite: gravites[i % 3], texte: `Le cas ${i + 1} laisse un accès actif après la révocation, sans trace du geste dans le journal.`,
      preuves: i % 5 === 4
        ? [{ type: 'absence', perimetre: [long(i), long(i + 1)], motif: 'journaliser_revocation_du_titulaire', commande: `git grep -n journaliser_revocation_du_titulaire a1b2c3d -- ${long(i)} ${long(i + 1)}`, resultat: 'aucune ligne' }]
        : [preuve(long(i), String(100 + i), `for cle_secondaire in cles_du_titulaire_${i}[:1]:`)],
      modeles: i % 4 === 0 ? ['Codex'] : ['Codex', 'Gemini'], sujets, lien_infere: false,
    };
  });
  const ciblees = new Set(r.defauts.flatMap((d) => d.sujets));
  r.sujets.forEach((s) => { if (!ciblees.has(s.id)) throw new Error(`le sujet ${s.id} ne serait corrigé par aucun défaut`); });
  r.groupes = [0, 1, 2, 3].map((g) => ({ titre: `Lot ${g + 1}, révocation`, sujets: r.sujets.filter((_, i) => i % 4 === g).map((s) => s.id), raison: `Les sujets du lot ${g + 1} ferment la même faille de révocation.` }));
  r.recomptes = r.defauts.filter((d) => d.gravite === 'grave').map((d) => ({ defaut: d.id, commande: `git show a1b2c3d:${d.preuves[0].fichier || d.preuves[0].perimetre[0]}`, resultat: 'les lignes citées gardent seule la première clé du titulaire', verdict: 'confirmé' }));
  return r;
}

const cloner = (o) => JSON.parse(JSON.stringify(o));
/** Les cas : [nom, mutation du JSON, mutation des fichiers rendus]. */
export const CAS = [
  ['vert', null, null],
  ['rouge-identifiants', (r) => { r.defauts[1].id = 'D-01'; }, null],
  ['rouge-liens', (r) => { r.defauts[2].sujets = []; }, null],
  ['rouge-groupes', (r) => { r.groupes[0].sujets.push('IU-99'); }, null],
  ['rouge-presence', null, (f) => { f.md = f.md.split('La révocation ne journalise pas son auteur.').join('La révocation est muette.'); }],
  ['rouge-propagation', null, (f) => { f.html = f.html.replace('"D-02":["IU-61"]', '"D-02":[]'); }],
  ['rouge-sequence', null, (f) => { f.html = f.html.replace("if (choix[s] === 'decoche') { choix[s] = null; }", ''); }],
];

export async function ecrireCas(vers) {
  const ecrits = [];
  for (const [nom, muterJson, muterFichiers] of CAS) {
    const r = cloner(revueVerte());
    if (muterJson) muterJson(r);
    const f = { md: rendreMarkdown(r), html: await rendreHtml(r) };
    if (muterFichiers) {
      const avant = { ...f };
      muterFichiers(f);
      if (f.md === avant.md && f.html === avant.html) throw new Error(`la mutation du cas ${nom} n'a rien changé : la fixture rouge ne prouverait rien`);
    }
    const d = path.join(vers, nom);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, `${RADICAL}.json`), JSON.stringify(r, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(d, `${RADICAL}.md`), f.md, 'utf8');
    fs.writeFileSync(path.join(d, `${RADICAL}.html`), f.html, 'utf8');
    ecrits.push(nom);
  }
  return ecrits;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = options(process.argv.slice(2), ['vers']);
  const depot = path.join(SKILLDIR, 'fixtures');
  if (o.ecrire || o.vers) { console.log(JSON.stringify({ ecrits: await ecrireCas(o.vers || depot) })); }
  else if (o.verifier) {
    const tmp = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'intentions-fixtures-'));
    await ecrireCas(tmp);
    const derives = [];
    for (const [nom] of CAS) for (const ext of ['json', 'md', 'html']) {
      const a = path.join(depot, nom, `${RADICAL}.${ext}`); const b = path.join(tmp, nom, `${RADICAL}.${ext}`);
      // Les fins de ligne se replient : sous core.autocrlf, git rend les .json en CRLF à l'extraction (ils ne sont pas
      // dans .gitattributes), alors que le générateur écrit LF. Seul le contenu compte.
      const lf = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
      if (!fs.existsSync(a) || lf(a) !== lf(b)) derives.push(`${nom}/${ext}`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(JSON.stringify({ derives }));
    process.exit(derives.length ? 1 : 0);
  } else { console.error('usage : node fixtures.mjs --ecrire | --verifier | --vers <dossier>'); process.exit(2); }
}
