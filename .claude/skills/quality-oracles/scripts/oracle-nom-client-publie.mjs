#!/usr/bin/env node
// oracle-nom-client-publie — Domaine « Nom de client dans un depot publiable ».
//
// POURQUOI CET ORACLE EXISTE, et le fait est daté. Le 27/08/2026, un balayage a trouvé le nom
// d'un client, celui de son enseigne et deux identifiants d'espace de travail dans 115 fichiers
// et 648 occurrences de NEUF dépôts publics — plus quatre livrables clients entiers (1,79 Mo),
// une adresse professionnelle nominative et trois noms d'hôtes internes. Le nettoyage a demandé
// une réécriture d'historique et neuf envois forcés. RIEN n'aurait empêché la même fuite de se
// reconstituer au versement suivant : c'est ce trou-là que cet oracle bouche.
//
// CE QU'IL JUGE — un DÉPÔT, pas un fichier, et sur QUATRE angles, parce que le nettoyage du
// 27/08 a montré que trois d'entre eux se ratent l'un l'autre :
//   C1 contenus des fichiers SUIVIS de l'arbre courant ;
//   C2 NOMS des fichiers suivis de l'arbre courant ;
//   C3 MESSAGES de commit de tout l'historique — l'angle qui avait été oublié le 27/08, et qui
//      a fait découvrir un neuvième dépôt porteur APRÈS que huit aient été déclarés propres ;
//   C4 CONTENUS et NOMS de fichiers dans tout l'historique — retirer un fichier de l'arbre ne le
//      retire pas des commits, et l'hébergeur sert encore ce qu'un commit ancien contient ;
//   C5 NOMS DE PRODUITS de la table des pseudonymes, dans les contenus, les noms de fichiers et les
//      messages de commit — l'angle ouvert le 05/09 par une réécriture d'historique qui a trouvé
//      des noms de produits là où C1-C4 rendaient PASS (TF-0820). C1-C4 ne lisent que le
//      référentiel des CLIENTS ; la règle du parc dit « aucun nom de client NI DE PRODUIT ».
//
// ET CE QUE C5 NE REFUSE PAS — UN NOM PUBLIC DÉCLARÉ QUI CONTIENT UNE CLÉ (TF-3539, 29/12/2026). Une clé de la table n'est pas cherchée à
// l'intérieur d'un nom public déclaré de l'écosystème (le pilot, les forges, les produits déclarés) qui la contient. Motif mesuré : le 29/12, le nom de
// domaine d'une société est entré à la table, et 26 lignes déjà publiées du pilot ont été refusées parce qu'elles nommaient le site public de la
// Factory, dont ce nom fait partie. Détail, liste lue et limites : le bloc TF-3539 plus bas.
//
// ET DEPUIS QUAND — LA BORNE DE DATE (TF-0982, 08/09/2026). Les deux tables portent un bloc
// `depuis` qui dit à quelle date chaque terme a été INSCRIT. Une occurrence de l'HISTOIRE
// antérieure à cette date est une ANTÉRIORITÉ : déclarée, comptée, NON bloquante. L'ARBRE COURANT
// et les MESSAGES DE COMMIT restent jugés SANS borne. Motif mesuré : sans borne, chaque ligne
// ajoutée à une table rendait tout le passé fautif RÉTROACTIVEMENT — trois réécritures
// d'historique en douze jours. Détail et arbitrages : le bloc TF-0982 plus bas.
//
// ET À QUEL PRIX — CHAQUE BLOB UNE FOIS (TF-1448, 28/09/2026). Le contenu de l'histoire se juge
// par ses blobs UNIQUES, chacun lu une fois sur un arbre synthétique, puis rapporté à chaque
// révision où il vit : même liste de constats, 438,9 s ramenées à 23,2 s sur un clone du dépôt du
// pilot (1 080 révisions, tables jetables de la taille des réelles), le 28/09/2026.
// Détail, garde des attributs `diff` et trou des chemins non ASCII : le bloc TF-1448 plus bas.
//
// LE RÉFÉRENTIEL DES NOMS EST UNE DONNÉE, ET IL VIT HORS DES DÉPÔTS PUBLIÉS (loi transverse n° 4).
// Un contrôle qui embarquerait la liste des noms interdits PUBLIERAIT EXACTEMENT CE QU'IL PROTÈGE :
// il suffirait de lire l'oracle pour connaître les clients. Le référentiel est donc résolu à
// l'exécution, et son ABSENCE rend SKIP — jamais PASS. Un oracle sans son référentiel ne mesure
// rien : le déclarer vert serait produire de la confiance au lieu du doute.
//
// Standard §3 : déterministe, checklist canonique, artefact réel, non_juge déclaré,
// sortie localisante, autoportant, prouvé par fixtures rouge/verte.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ecrivainDeContrat } from './lib/contrat.mjs';
// TF-1447 : le motif d'un SKIP a une place fixe, le champ `motif` (lib/contrat.mjs) ; ici, son domicile.
const contratJSON = ecrivainDeContrat({ premier: true });

const DOM = 'Nom de client dans un depot publiable';
const args = process.argv.slice(2);
const cible = args.find((a) => !a.startsWith('--'));
const optRef = (args.find((a) => a.startsWith('--referentiel=')) || '').split('=')[1];
const optProduits = (args.find((a) => a.startsWith('--produits=')) || '').split('=')[1];
// TF-1071 : juger le SEUL message de commit (hameçon commit-msg). Le dépôt reste l'artefact qui
// sert à résoudre les tables.
const optMessage = (args.find((a) => a.startsWith('--message=')) || '').slice('--message='.length);
// TF-1555 (12/10/2026) : restreindre l'HISTOIRE jugée (C3, C4, C5 d'histoire) aux révisions que
// l'envoi ajoute. Le pre-push du pilot coûtait 9 min 11 s le 27/09, la porte rejugeant à chaque
// envoi toute l'histoire, passé publié compris. `--revs=<jeton,…>` : empreintes à juger, `^<empreinte>`
// et `--not --remotes=<distant>` pour ce qui est déjà publié. Absent : toute l'histoire (`--all`).
// L'arbre (C1, C2) reste jugé entier — celui des révisions envoyées sous `--revs` (TF-1953), le disque sinon.
const optRevs = args.find((a) => a.startsWith('--revs='));
// TF-3539 (29/12/2026) : le CHEMIN d'un fichier JSON qui porte la liste des noms publics déclarés (`{ "noms": ["…"] }` ou un tableau). Absent : la variable FORGE_NOMS_PUBLICS, sinon
// la liste du pilot du parc (`<racine>/digit-ai-factory/scripts/lib-parc.mjs`). Voir le bloc TF-3539 plus bas.
const optPublics = (args.find((a) => a.startsWith('--publics=')) || '').slice('--publics='.length);

// TF-0991 (08/09) — LE TOTAL EST UN CHAMP, PAS UNE PHRASE. La sortie bornée à 200 constats
// poussait son vrai total dans une ligne du `non_juge` ; le pilot a compté les entrées de
// `findings` et publié 200 pour un passif de 939 (facteur 3,8), puis une « invariance 200 avant,
// 200 après » dont les deux termes butaient sur le même plafond. `total`, `rendus` et `bornee`
// sont désormais frères de `findings` (la phrase reste en doublon lisible), et le plafond se
// pilote par FORGE_PORTE_PLAFOND (entier, ou « tout ») pour mesurer un passif sans patcher.
const plafondDe = (brut, defaut) => {
  if (brut === undefined || brut === '') return defaut;
  if (String(brut).toLowerCase() === 'tout') return Infinity;
  const n = Math.floor(Number(brut));
  return n > 0 ? n : defaut;
};
const PLAFOND = plafondDe(process.env.FORGE_PORTE_PLAFOND, 200);
const PLAFOND_ANTERIORITES = plafondDe(process.env.FORGE_PORTE_PLAFOND_ANTERIORITES, 50);

const out = (verdict, findings, nj, code, artefact, compte) => {
  const total = compte ? compte.total : findings.length;
  process.stdout.write(contratJSON({
    oracle: 'oracle-nom-client-publie', domaine: DOM, artefact: artefact ?? cible ?? null,
    verdict, findings, total, rendus: findings.length, bornee: total > findings.length,
    ...(compte && compte.detail ? { comptes: compte.detail } : {}),
    non_juge: nj,
  }));
  process.exit(code);
};

const NON_JUGE = [
  "ne voit que le TEXTE : un nom vivant dans une image, une archive, un document compressé ou un binaire n'est pas détecté — c'est la limite du 27/08, où quatre livrables HTML ont été trouvés parce qu'ils étaient du texte, et où rien ne dit qu'un PDF ne portait pas la même chose",
  "ne connaît QUE les noms du référentiel : un client qui n'y figure pas est invisible, et le canal d'alimentation du référentiel est humain, pas devinable. Un PASS dit « aucun nom CONNU », jamais « aucun nom »",
  "ne dit PAS si le dépôt est réellement public : la visibilité s'interroge chez l'hébergeur, cet oracle travaille hors ligne. Il juge un dépôt PUBLIABLE, et c'est à l'appelant de ne le brancher que sur ce qui se publie",
  "ne juge PAS les fichiers non suivis ni ignorés : ils ne partent pas à la publication. Un nom dans un fichier ignoré reste donc sur le disque sans être signalé ici",
  "ne voit PAS les copies déjà faites : duplications publiques, miroirs et caches d'un moteur de recherche conservent l'ancien contenu, et aucune commande locale ne les atteint",
];

// ---------------------------------------------------------------------------
// LE CANAL CONFIDENTIEL — où les DEUX tables vivent depuis le 07/09/2026 (TF-0887).
//
// LE FAIT, ET IL EST DATÉ. Le 07/09, les deux tables ont quitté les fichiers libres
// `<racine>\_noms-interdits.json` et `<racine>\_produits-pseudonymes.json` pour un dépôt privé
// cloné en `<racine>\_confidentiel\`, dans `tables\`. Les pistes par défaut de cette porte ne
// connaissaient que les anciens emplacements : appelée SANS `--referentiel` ni `--produits` —
// c'est-à-dire exactement comme le `pre-push` l'appelle — elle rendait SKIP, et le hameçon traite
// un SKIP en refus. Tout dépôt portant le hameçon refusait donc CHAQUE push, jusqu'à ce que
// quelqu'un pose deux variables d'environnement à la main. Une porte muette PAR DÉFAUT finit
// contournée avec l'option qui saute les hooks — ce qui est pire qu'une porte absente.
//
// LA RACINE DU PARC, DANS L'ORDRE, et l'ordre a une raison :
//   · FORGE_ROOT quand elle est posée — un parc qui DÉCLARE sa racine fait foi, et une racine
//     déclarée est aussi ce qui rend cette marche MESURABLE : un banc pointe FORGE_ROOT sur une
//     racine jetable et la porte cesse de pouvoir atteindre le canal réel du poste. Sans cela,
//     un cas qui veut prouver l'ABSENCE d'une table lirait la table du parc et mesurerait le
//     contraire de ce qu'il croit ;
//   · sinon les deux racines qu'on DEVINE : le parent du dépôt jugé, puis le parent de cette
//     forge. La seconde sert le cas où l'artefact ne vit pas dans le parc (un `.bundle` en zone
//     temporaire), où seule l'implantation de la forge dit encore où est la racine.
//
// LES ANCIENNES PISTES RESTENT, EN DERNIER RECOURS. Un poste qui n'a pas encore cloné le canal
// garde son fichier libre ; une porte qui cesserait brutalement de le voir referait, à l'envers,
// la panne qu'on est en train de réparer.
// ---------------------------------------------------------------------------
const ICI = path.dirname(fileURLToPath(import.meta.url));
// <forge>/.claude/skills/quality-oracles/scripts → <forge>
const RACINE_FORGE = path.resolve(ICI, '..', '..', '..', '..');

function racinesParc(base) {
  const r = process.env.FORGE_ROOT
    ? [process.env.FORGE_ROOT]
    : [path.resolve(base, '..'), path.resolve(RACINE_FORGE, '..')];
  return [...new Set(r.map((x) => path.resolve(x)))];
}
const pistesCanal = (base, fichier) => racinesParc(base).map((r) => path.join(r, '_confidentiel', 'tables', fichier));

// ---------------------------------------------------------------------------
// Le référentiel : résolution ordonnée, du plus explicite au plus implicite.
// L'ordre n'est pas cosmétique — la marche du CANAL sert le parc réel depuis le 07/09, les
// marches des fichiers libres servent les FIXTURES (un référentiel de jeu d'essai, aux noms
// inventés, posé à côté d'elles) et les postes qui n'ont pas encore cloné le canal. Sans ces
// dernières, prouver l'oracle exigerait de publier un vrai nom de client dans le dépôt qui
// porte l'oracle.
// ---------------------------------------------------------------------------
function resoudreReferentiel(artefact) {
  const pistes = [];
  if (optRef) pistes.push(optRef);
  if (process.env.FORGE_NOMS_INTERDITS) pistes.push(process.env.FORGE_NOMS_INTERDITS);
  const base = fs.existsSync(artefact) && fs.statSync(artefact).isDirectory() ? artefact : path.dirname(artefact);
  pistes.push(...pistesCanal(base, 'noms-interdits.json'));
  pistes.push(path.join(base, '_noms-interdits.json'));
  pistes.push(path.join(base, '..', '_noms-interdits.json'));
  if (process.env.FORGE_ROOT) pistes.push(path.join(process.env.FORGE_ROOT, '_noms-interdits.json'));
  for (const p of pistes) if (p && fs.existsSync(p)) return { chemin: p, pistes };
  return { chemin: null, pistes };
}

// ---------------------------------------------------------------------------
// C5 · LA TABLE DES PSEUDONYMES DE PRODUITS — la SECONDE donnée hors dépôt (TF-0820).
//
// LE FAIT, daté du 05/09/2026 : la passe de réécriture d'historique du pilot, dérivée des DEUX
// tables hors dépôt, a modifié deux fichiers de l'arbre courant d'une forge publique — un nom de
// produit réel, en commentaire et en docstring — alors que CET oracle rendait PASS sur la même
// branche. Mesuré en écrivant cette règle, sur un clone de cette forge : DEUX mentions dans l'arbre
// courant et TROIS dans des messages de commit, portant deux noms de produits distincts. C1-C4 ne
// lisent que le référentiel des CLIENTS. Ce qu'une porte ne juge pas passe par construction, et ce
// trou-là s'est découvert par le geste le plus cher du parc : une réécriture d'historique.
//
// LA TABLE NE SE COPIE JAMAIS DANS UN DÉPÔT, pour la raison exacte du référentiel des clients :
// elle EST la liste des produits. Elle se désigne par `--produits=<chemin>` ou par la variable
// FORGE_PRODUITS_PSEUDO, et son ABSENCE SE DÉCLARE — « C5 non jouée : table absente », au non_juge —
// plutôt que de rendre vert un angle qui n'a pas été regardé. Une table absente ne fait PAS SKIP de
// l'oracle entier : C1-C4 gardent leur valeur, et le lecteur sait exactement ce qui a été mesuré.
//
// LES VARIANTES SONT CELLES DE `todo/anonymiser-entrant.mjs`, ET C'EST UNE RÈGLE, pas une
// coïncidence : deux contrôles du même sujet qui ne s'accordent pas sur les graphies donnent le
// pire des deux mondes — le nettoyage se croit fini, et le refus tombe à la publication, là où il
// coûte le plus cher à comprendre (leçon payée le 01/09 sur la casse des sigles). Une clé de la
// table est donc cherchée (a) TELLE QUELLE, littéralement, sensible à la casse — comme la
// substitution de l'anonymiseur et comme la règle littérale de la réécriture ; (b) dans ses
// VARIANTES de graphie dès qu'elle porte au moins deux mots et huit lettres : ses mots séparés par
// rien, une espace, un tiret ou un souligné, en toute casse, bornés par des non-alphanumériques.
// Une clé qui porte un POINT est une graphie de domaine et se prend telle quelle — la dériver
// attraperait des liens légitimes. Une clé qui est un CHEMIN (`C:\…`) n'est pas un nom : ignorée,
// et le nombre d'ignorées est DIT.
// ---------------------------------------------------------------------------
function resoudreProduits(artefact) {
  const pistes = [];
  if (optProduits) pistes.push(optProduits);
  if (process.env.FORGE_PRODUITS_PSEUDO) pistes.push(process.env.FORGE_PRODUITS_PSEUDO);
  const base = fs.existsSync(artefact) && fs.statSync(artefact).isDirectory() ? artefact : path.dirname(artefact);
  pistes.push(...pistesCanal(base, 'produits-pseudonymes.json'));
  pistes.push(path.join(base, '_produits-pseudonymes.json'));
  pistes.push(path.join(base, '..', '_produits-pseudonymes.json'));
  if (process.env.FORGE_ROOT) pistes.push(path.join(process.env.FORGE_ROOT, '_produits-pseudonymes.json'));
  for (const p of pistes) if (p && fs.existsSync(p)) return { chemin: p, pistes };
  return { chemin: null, pistes };
}

/** Les variantes de graphie d'une clé, ou `null` quand il n'y a rien à dériver. Même règle, mot
 *  pour mot, que `variantes()` de `todo/anonymiser-entrant.mjs` (TF-0742) — SANS le drapeau `g`,
 *  qui rendrait `test()` dépendant de l'appel précédent : un contrôle qui répond oui une fois sur
 *  deux est pire qu'un contrôle absent. */
function variantesProduit(nom) {
  if (typeof nom !== 'string' || nom.includes('.')) return null;
  // TF-1456 (28/09/2026, décision D-51 (a) du 02/10) : le POINT MÉDIAN sépare aussi deux mots —
  // un nom d'affichage en deux parties « A · B » traversait la porte, publié dans 6 fichiers.
  const mots = replier(nom).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s\-_·]+/).filter(Boolean);
  if (mots.length < 2 || mots.join('').length < 8) return null;
  const corps = mots.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-_\\u00B7]*');
  return new RegExp(`(?<![A-Za-z0-9])${corps}(?![A-Za-z0-9])`, 'i');
}

/** TF-1839 (17/10/2026, décision D-16 (a)) — LA FORME COLLÉE d'un nom à séparateurs.
 *
 *  LE FAIT : la porte comparait la graphie EXACTE de la clé, plus ses variantes de mots (tirets,
 *  espaces, soulignés, casse) pour une clé sans point. Restaient aveugles : une clé qui porte un
 *  POINT (graphie de domaine : pas de variantes) et une clé séparée par une autre ponctuation
 *  (apostrophe, esperluette, barre oblique…). Leur forme ÉCRITE COLLÉE — tous les séparateurs
 *  retirés — traversait : mesuré le 17/10, un nom de projet ainsi écrit dans 16 fichiers suivis
 *  du pilot, porte PASS.
 *
 *  LA RÈGLE : accents repliés, tout caractère non alphanumérique retiré ; la forme n'existe que si
 *  la clé portait au moins un séparateur ET que la forme collée fait au moins SEUIL_COLLEE
 *  caractères (en dessous, une suite de lettres devient un mot ordinaire : faux positifs).
 *  Insensible à la casse, bornée à gauche par un non-alphanumérique ; à droite, des CHIFFRES peuvent
 *  suivre (suffixe de version d'un dossier : « <nom collé>2 », mesuré : les 30 occurrences des 16
 *  fichiers du 17/10 sont de cette forme, et une borne `(?![A-Za-z0-9])` les rejetait toutes) ; une
 *  LETTRE après la forme collée l'écarte (mot voisin). Pas de drapeau `g` (cf. `litteral`).
 *  Même règle, mot pour mot, que `formeCollee()` de `todo/anonymiser-entrant.mjs`. */
const SEUIL_COLLEE = 8;
function formeColleeProduit(nom) {
  if (typeof nom !== 'string') return null;
  const pliee = nom.normalize('NFD').replace(/\p{M}+/gu, '');
  const collee = pliee.replace(/[^A-Za-z0-9]+/g, '');
  if (collee.length < SEUIL_COLLEE || collee.length === pliee.length) return null;
  return new RegExp(`(?<![A-Za-z0-9])${collee}\\d*(?![A-Za-z0-9])`, 'i');
}

/** TF-1456 (01/10/2026) — LES ACCENTS SE REPLIENT avant la recherche, des deux côtés : la clé et
 *  le texte. Mesuré : la forme ACCENTUÉE d'un nom de produit, publiée dans 13 fichiers depuis le
 *  21/08, passait la porte, parce que ni la graphie littérale ni les variantes ne repliaient les
 *  accents. Le repli (décomposition canonique, marques retirées) garde la casse et la longueur
 *  en caractères d'une lettre précomposée : les lignes et les bornes restent à leur place. */
const replier = (s) => String(s).normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC');
let dernierTexte = null, dernierReplie = null;
const replierTexte = (s) => (s === dernierTexte ? dernierReplie : (dernierTexte = s, dernierReplie = replier(s)));

// Une clé de table qui est un CHEMIN de disque n'est pas un nom de produit — même écart que
// `scripts/generer-remplacements-historique.mjs` du pilot, qui les saute pour la même raison.
const CLE_CHEMIN = /^[A-Za-z]:[\\/]/;

/** La graphie LITTÉRALE d'une clé, BORNÉE aux deux bouts par un non-alphanumérique (TF-0880).
 *
 *  LE FAIT, ET IL EST DATÉ — 06/09/2026. Cette graphie se cherchait par `hay.includes(cle)`, sans
 *  aucune frontière, alors que les variantes en portaient une DEUX LIGNES PLUS HAUT dans ce même
 *  fichier. Mesuré sur la forge des outils avec les deux tables du canal : TROIS des HUIT constats
 *  C5 tombaient sur la même sous-chaîne d'un blob base64 de police woff2, où la clé vivait entre
 *  deux lettres. 37,5 % de bruit — et un lecteur qui voit trois constats faux décide que les cinq
 *  autres le sont aussi ; le vrai constat se perd dans celui qui ne l'est pas.
 *
 *  POURQUOI LE DÉFAUT NE SE VOYAIT PAS : une clé d'au moins deux mots et huit lettres dérive des
 *  variantes, donc gagnait une frontière PAR LA BANDE. Une clé COURTE d'un seul mot n'en a jamais
 *  eu — et la table venait d'en recevoir une de trois lettres. La règle ne protégeait donc que les
 *  clés qui n'en avaient pas besoin.
 *
 *  L'ARBITRAGE, tranché par le pilot le 07/09 : une clé purement alphanumérique SE BORNE ; une clé
 *  qui porte déjà un séparateur (point, tiret, espace) se cherche TELLE QUELLE — ses séparateurs
 *  restent littéraux, on ne la dérive pas en variantes — mais bornée aux deux bouts de la même
 *  façon. Les deux cas tiennent donc dans UNE seule expression : la clé échappée, encadrée des
 *  deux gardes. Le comportement des VARIANTES ne change pas, et le contrat `findings[]` non plus.
 *
 *  SENSIBLE À LA CASSE, comme l'était `includes` et comme l'est la substitution de
 *  `todo/anonymiser-entrant.mjs` : c'est la graphie littérale, pas une recherche de nom. Et SANS
 *  le drapeau `g`, pour la raison exacte des variantes — `test()` d'un motif global dépend de
 *  l'appel précédent, et un contrôle qui répond oui une fois sur deux est pire qu'un absent. */
function litteralProduit(nom) {
  const corps = String(nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z0-9])${corps}(?![A-Za-z0-9])`);
}

/* TF-0825 (05/09, garde-fou n° 2) — LA FORME BORNÉE D'UN TERME COURT.
 *
 *  LE FAIT. Un nom de client est long et distinctif ; un nom de produit est souvent une
 *  abréviation de TROIS LETTRES, et trois majuscules sont un motif fréquent dans du code tiers.
 *  Mesure du 05/09 sur une forge : la même séquence de trois lettres rendait 3 occurrences sur
 *  les fichiers SUIVIS — la mesure exacte — et 212 sur l'arbre de travail, dont 209 dans
 *  `.venv/`, où ces trois lettres sont un acronyme d'informatique sans aucun rapport.
 *
 *  LE GARDE-FOU. Le référentiel peut porter, pour un terme court, la ou les FORMES BORNÉES
 *  attendues plutôt que la sous-chaîne nue — typiquement l'identifiant de lot « <nom>-FR » et
 *  sa variante « <nom>.FR ». La valeur de la clé devient alors un objet :
 *
 *      "KRP": { "pseudo": "Produit-97", "formes": ["KRP-FR", "KRP.FR"] }
 *
 *  Déclarées, ces formes REMPLACENT la clé nue : la porte ne cherche plus que celles-là, chacune
 *  bornée aux deux bouts comme la clé le serait. Sans `formes`, rien ne change — le comportement
 *  par défaut reste la clé bornée plus ses variantes de graphie.
 *
 *  POURQUOI C'EST UN GARDE-FOU ET NON UN ASSOUPLISSEMENT : sans lui, la seule façon de faire
 *  taire un terme court qui bruite est de le retirer de la table — c'est-à-dire d'éteindre
 *  l'angle. Avec lui, on RESSERRE ce qu'on cherche au lieu d'abandonner ce qu'on garde. Et
 *  c'est un choix DÉCLARÉ, terme par terme, lisible dans la table, jamais une heuristique. */
/* TF-0982 (08/09/2026) — LA BORNE DE DATE : DEPUIS QUAND UN TERME EST-IL INTERDIT.
 *
 * LE FAIT, ET IL EST MESURÉ. Le 08/09, cette porte rendait FAIL sur le dépôt du pilot avec 939
 * constats, TOUS de la règle C5, TOUS dans le CONTENU de l'historique — zéro dans l'arbre courant,
 * zéro en message de commit. Ces occurrences n'avaient pas bougé d'un octet : c'est la TABLE qui
 * venait de grandir de 64 à 65 clés. Chaque extension de table rendait donc le passé fautif
 * RÉTROACTIVEMENT, et c'est la cause directe de TROIS réécritures d'historique en douze jours.
 * Une porte qui condamne un passé qu'on ne peut plus corriger sans réécrire l'histoire ne protège
 * plus rien : elle fabrique le geste le plus cher du parc, à chaque ligne ajoutée à une table.
 *
 * LA BORNE. Les deux tables portent depuis le 08/09 un bloc `depuis` — `{ "<clé>": "AAAA-MM-JJ" }`,
 * la date à laquelle le terme a été INSCRIT. Une occurrence trouvée dans l'HISTOIRE, dans une
 * révision STRICTEMENT antérieure à cette date, est déclarée ANTÉRIORITÉ : nommée, comptée à part,
 * NON bloquante. Une occurrence postérieure — ou de la date même de l'inscription — reste
 * bloquante : ce jour-là, le terme était connu.
 *
 * CE QUE LA BORNE NE COUVRE PAS, ET C'EST LE POINT CENTRAL :
 *   · L'ARBRE COURANT (C1, C2, et les angles d'arbre de C5) est jugé SANS BORNE. Un fichier suivi
 *     se corrige par une ÉDITION : rien ne justifie de l'épargner, quelle que soit l'ancienneté du
 *     terme. C'est là que la porte garde toutes ses dents ;
 *   · les MESSAGES DE COMMIT (C3, et l'angle des messages de C5) sont jugés SANS BORNE AUSSI.
 *     Objection possible : un message ancien ne se corrige qu'en réécrivant. Réponse : le message
 *     du commit qu'on est en train de POUSSER en fait partie, et c'est le seul angle où la porte
 *     attrape encore ce qu'on ajoute — l'exempter reviendrait à ne plus juger les messages du tout ;
 *   · un terme ABSENT du bloc `depuis`, ou dont la date est malformée, est jugé SANS BORNE.
 *     L'absence de date ne vaut JAMAIS exemption : une table incomplète doit rendre la porte plus
 *     sévère, jamais plus douce. C'est la seule direction sûre quand la donnée manque.
 *
 * LA DATE D'UNE OCCURRENCE, et le choix est déclaré :
 *   · pour un CONTENU d'historique, la date d'AUTEUR (`%aI`) de la révision où le blob a mordu ;
 *   · pour un NOM de fichier d'historique, la date d'auteur de la DERNIÈRE révision où le chemin
 *     était PRÉSENT (`--diff-filter=ACMRT` : ajouts, modifications, renommages — jamais la
 *     suppression, qui « touche » le chemin sans que le fichier existe après elle).
 * La date d'AUTEUR plutôt que celle de validation, parce qu'une réécriture d'historique remet les
 * seconde à zéro : borner sur elle rendrait tout postérieur au lendemain de chaque réécriture,
 * c'est-à-dire exactement la boucle qu'on est en train de couper. Une date illisible ne donne
 * AUCUNE exemption — même direction sûre que l'absence de borne.
 *
 * LE PASSIF SE COMPTE, ET IL SE DIT. Les antériorités sont listées dans `findings[]` avec la
 * sévérité `anteriorite`, et leur nombre est déclaré au `non_juge`, terme par terme. Une dette
 * qu'on cesse de bloquer et qu'on cesse de compter est une dette qu'on a effacée sans la payer :
 * un passif qui grossit doit rester VISIBLE au verdict, sinon la borne devient une amnistie. */
/* 27/09/2026 — LA BORNE PEUT ÊTRE UN INSTANT, ET PAS SEULEMENT UN JOUR (décision humaine D-28 (a)).
 *
 * LE FAIT. Une adresse nominative, publiée depuis le 22/08 dans deux fichiers du pilot, a été
 * inscrite à la table le 27/09 à 17:23:29 puis retirée de l'arbre courant. Les enregistrements
 * publiés LE MATIN MÊME portaient encore les deux fichiers intacts : au jour près, ils tombaient
 * « le jour même de l'inscription », donc bloquants — et ils ne se corrigent plus sans réécrire
 * l'historique publié, que la décision excluait. La porte aurait refusé tout envoi du dépôt pour
 * toujours, sur des enregistrements écrits avant que le terme ne soit connu.
 *
 * LA RÈGLE NE CHANGE PAS, SA RÉSOLUTION S'AFFINE. « Une occurrence de la date même de l'inscription
 * reste bloquante : ce jour-là, le terme était connu » est vrai d'une borne au JOUR, qui ne dit pas
 * l'heure. Une borne peut désormais porter l'INSTANT d'inscription, ISO 8601 avec son fuseau
 * (`2026-09-27T17:23:29+02:00`) : une révision dont la date d'auteur lui est strictement antérieure
 * est une antériorité ; une révision de l'instant même ou d'après reste bloquante. La comparaison
 * se fait sur des INSTANTS, jamais sur des chaînes : deux fuseaux différents ne s'ordonnent pas par
 * l'alphabet. Une borne au jour garde exactement son comportement, et une borne malformée reste
 * jugée SANS borne — la direction sûre ne bouge pas. */
const DATE_BORNE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/;

/** La date d'inscription d'une clé au bloc `depuis`, ou `null` — clé absente, bloc absent, ou date
 *  malformée. `null` signifie « jugé SANS borne », jamais « exempté ». */
function borneDe(depuis, cle) {
  const v = depuis && typeof depuis === 'object' ? depuis[cle] : undefined;
  if (typeof v !== 'string' || !DATE_BORNE.test(v.trim())) return null;
  // Un instant qui ne se lit pas (heure impossible) n'est pas une borne : même direction sûre.
  return v.trim().length > 10 && !Number.isFinite(Date.parse(v.trim())) ? null : v.trim();
}

/** L'occurrence est-elle une ANTÉRIORITÉ ? Seulement si le terme porte une borne ET que la date de
 *  l'occurrence est connue ET STRICTEMENT antérieure. Les trois conditions sont nécessaires : sans
 *  borne, sans date, ou le jour même d'une inscription datée au JOUR — l'instant même d'une
 *  inscription datée à l'INSTANT —, l'occurrence reste bloquante. `dateOcc` est la date d'auteur
 *  entière (`%aI`, heure et fuseau compris). */
function estAnteriorite(borne, dateOcc) {
  if (!borne || !dateOcc) return false;
  if (borne.length === 10) return String(dateOcc).slice(0, 10) < borne;
  const b = Date.parse(borne), o = Date.parse(dateOcc);
  return Number.isFinite(b) && Number.isFinite(o) && o < b;
}

/** La sévérité d'un constat d'HISTOIRE — et de l'histoire SEULE : l'arbre courant ne l'appelle jamais.
 *  Les messages de commit l'appellent depuis le 12/10/2026 (D-65 (a)) : un message déjà écrit ne se
 *  corrige pas sans réécrire l'historique, exactement comme un blob ancien. */
const sevHisto = (borne, dateOcc) => (estAnteriorite(borne, dateOcc) ? 'anteriorite' : 'bloquant');

/** De deux bornes, la plus STRICTE — celle qui exempte le moins. Jours différents : le plus ancien.
 *  Même jour : une borne au jour couvre le jour entier, elle l'emporte sur un instant ; entre deux
 *  instants, le plus ancien, comparé en instant et jamais par l'alphabet (27/09/2026). */
function bornePlusStricte(a, b) {
  const ja = a.slice(0, 10), jb = b.slice(0, 10);
  if (ja !== jb) return ja < jb ? a : b;
  if (a.length === 10) return a;
  if (b.length === 10) return b;
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

/** Le suffixe qui NOMME l'antériorité dans le constat : sans lui, un lecteur voit une occurrence
 *  non bloquante sans savoir pourquoi elle ne bloque pas. */
const ditAnteriorite = (borne, dateOcc) => ` — ANTÉRIORITÉ : révision du ${dateOcc}, antérieure à `
  + `l'inscription du terme au référentiel le ${borne} — non bloquante, comptée au passif`;

function formesDeclarees(valeur) {
  if (!valeur || typeof valeur !== 'object' || Array.isArray(valeur)) return null;
  const f = Array.isArray(valeur.formes) ? valeur.formes.filter(x => typeof x === 'string' && x.trim()) : [];
  return f.length ? f : null;
}

/** Le pseudonyme d'une clé de la table : la valeur elle-même, ou son champ `pseudo` (TF-0825). */
const pseudoDe = (valeur) => (typeof valeur === 'string' ? valeur
  : (valeur && typeof valeur === 'object' && typeof valeur.pseudo === 'string' ? valeur.pseudo : null));

function termesProduits(table) {
  const termes = [];
  let ignorees = 0;
  const produits = (table || {}).produits || {};
  // La borne de date vit dans un bloc SÉPARÉ des entrées (TF-0982) : un lecteur qui ne connaît
  // pas `depuis` continue de lire `produits` sans rien voir changer.
  const depuis = (table || {}).depuis;
  for (const cle of Object.keys(produits)) {
    if (CLE_CHEMIN.test(cle)) { ignorees += 1; continue; }
    const formes = formesDeclarees(produits[cle]);
    if (formes) {
      // Les formes déclarées REMPLACENT la clé nue. Chacune est bornée comme la clé l'aurait
      // été : une forme qui vivrait au milieu d'un mot n'est pas une mention, c'est un blob.
      termes.push({ cle, formes, litt: null, re: null, pseudo: pseudoDe(produits[cle]),
                    bornees: formes.map(litteralProduit), depuis: borneDe(depuis, cle) });
      continue;
    }
    const litt = litteralProduit(cle);
    termes.push({ cle, formes: null, litt, littReplie: replier(cle) === cle ? litt : litteralProduit(replier(cle)),
                  re: variantesProduit(cle), collee: formeColleeProduit(cle), pseudo: pseudoDe(produits[cle]), depuis: borneDe(depuis, cle) });
  }
  return { termes, ignorees };
}

/** Une clé de produit dans un texte : dans sa graphie littérale BORNÉE, ou dans une de ses
 *  variantes de graphie. Seule la frontière a changé le 07/09 — la forme d'un constat, non. */
function porteProduit(hay, p) {
  // TF-3539 : les noms publics déclarés qui contiennent cette clé sont effacés du texte avant la recherche.
  if (p.abris && p.abris.length) hay = sansPublics(hay, p.abris);
  if (p.bornees) return p.bornees.some(re => re.test(hay));
  if (p.litt.test(hay) || (p.re ? p.re.test(hay) : false) || (p.collee ? p.collee.test(hay) : false)) return true;
  // TF-1456 : la même recherche sur le texte aux accents repliés, contre la clé repliée.
  const r = replierTexte(hay);
  return r !== hay || p.littReplie !== p.litt
    ? p.littReplie.test(r) || (p.re ? p.re.test(r) : false) || (p.collee ? p.collee.test(r) : false) : false;
}

// ---------------------------------------------------------------------------
// TF-3539 (29/12/2026, décision D-356 (a) du pilot) — UN NOM DE LA TABLE N'EST PAS REFUSÉ À L'INTÉRIEUR D'UN NOM PUBLIC DÉCLARÉ.
//
// LE FAIT, ET IL EST MESURÉ. Le 29/12/2026 à 09:54, l'ouverture d'une session dans le dossier du site d'une société a inscrit son nom de domaine à la
// table des produits. À 10:08, la porte a refusé l'envoi du pilot : 37 constats C5, dont 26 sur des lignes qui ne portaient ce nom qu'à l'intérieur du
// nom du site de la Factory, que le pilot déclare public depuis le 16/11/2026 (`PRODUITS_DE_L_ECOSYSTEME`, `scripts/lib-parc.mjs`). Aucune session ne
// pouvait plus envoyer le pilot, et la garde d'avant-enregistrement réécrivait le nom du site dans tout fichier enregistré.
//
// LA RÈGLE. Pour une clé de la table (ou chacune de ses formes déclarées), les noms publics déclarés qui la CONTIENNENT sont relevés une fois ; les formes
// se comparent sans séparateur ni casse. Avant de chercher la clé dans un texte, les occurrences de ces noms publics y sont effacées, à longueur égale.
// La clé reste refusée partout ailleurs, y compris sur la même ligne. Une clé qu'aucun nom public ne contient est cherchée comme avant, sans aucun coût :
// c'est le cas nominal. Une clé plus LONGUE qu'un nom public, qui le contient, n'est pas concernée.
// MÊME RÈGLE que `nomsPublicsQuiContiennent` et `abriter` de `todo/anonymiser-entrant.mjs` du pilot, et ce n'est pas une coïncidence : deux contrôles du
// même sujet qui ne s'accordent pas donnent le pire des deux mondes (bloc C5 plus haut).
//
// D'OÙ VIENT LA LISTE, DANS L'ORDRE : `--publics=<fichier.json>` ; la variable FORGE_NOMS_PUBLICS ; sinon la liste que le pilot du parc exporte,
// `NOMS_PUBLICS_DE_L_ECOSYSTEME` de `<racine>/digit-ai-factory/scripts/lib-parc.mjs`, lue par import (même échelle de racines que les 2 tables). Un pilot
// d'avant cette liste, un fichier illisible ou un module qui ne se charge pas : AUCUN nom public, et la porte juge comme avant. C'est la direction sûre :
// une liste absente rend la porte plus sévère, jamais plus douce. La source retenue et les clés abritées se DISENT au non_juge.
//
// NON JUGÉ, et c'est déclaré : les termes du référentiel des CLIENTS (C1 à C4), que cette règle ne touche pas ; un nom public écrit avec un autre
// séparateur que le point, le tiret, le souligné ou l'espace ; la justesse de la liste elle-même, qui se décide au pilot.
// ---------------------------------------------------------------------------
const formeSansSeparateur = (s) => replier(String(s)).toLowerCase().replace(/[^a-z0-9]+/g, '');
let PUBLICS = [];            // [{ nom, forme, re }]
let publicsSource = null;    // d'où vient la liste, pour le non_juge
function declarerPublics(noms, source) {
  PUBLICS = [...new Set((noms || []).filter((n) => typeof n === 'string' && n.trim()))].map((nom) => {
    const mots = replier(nom).split(/[^A-Za-z0-9]+/).filter(Boolean).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { nom, forme: formeSansSeparateur(nom), re: new RegExp(`(?<![A-Za-z0-9])${mots.join('[.\\-_ ]?')}(?![A-Za-z0-9])`, 'gi') };
  }).filter((p) => p.forme);
  publicsSource = source;
}
/** Les noms publics déclarés qui contiennent l'un de ces termes de la table (une clé, ou ses formes déclarées), le plus long d'abord. */
function abrisDe(termes) {
  const formes = (termes || []).map(formeSansSeparateur).filter(Boolean);
  if (!formes.length || !PUBLICS.length) return [];
  return PUBLICS.filter((p) => formes.some((f) => p.forme.includes(f))).sort((a, b) => b.forme.length - a.forme.length);
}
/** Le texte sans les occurrences de ces noms publics, effacées à longueur égale : les lignes et les positions ne bougent pas. */
function sansPublics(hay, abris) {
  if (!abris || !abris.length) return hay;
  let h = hay;
  for (const p of abris) { p.re.lastIndex = 0; h = h.replace(p.re, (m) => '#'.repeat(m.length)); }
  return h;
}
async function resoudrePublics(artefact) {
  const lireJson = (p, d) => {
    try {
      const o = JSON.parse(fs.readFileSync(p, 'utf8'));
      const noms = Array.isArray(o) ? o : (o && Array.isArray(o.noms) ? o.noms : null);
      if (!noms) return { noms: [], source: d + ' ' + p + ' : ni tableau ni clé « noms » — aucun nom public' };
      return { noms, source: d + ' ' + p };
    } catch (e) { return { noms: [], source: d + ' ' + p + ' illisible (' + String(e.message).slice(0, 80) + ') — aucun nom public' }; }
  };
  if (optPublics) return lireJson(optPublics, '--publics');
  if (process.env.FORGE_NOMS_PUBLICS) return lireJson(process.env.FORGE_NOMS_PUBLICS, 'FORGE_NOMS_PUBLICS');
  const base = fs.existsSync(artefact) && fs.statSync(artefact).isDirectory() ? artefact : path.dirname(artefact);
  const pistes = racinesParc(base).map((r) => path.join(r, 'digit-ai-factory', 'scripts', 'lib-parc.mjs'));
  for (const p of pistes) {
    if (!fs.existsSync(p)) continue;
    try {
      const m = await import(pathToFileURL(p).href);
      if (Array.isArray(m.NOMS_PUBLICS_DE_L_ECOSYSTEME)) return { noms: m.NOMS_PUBLICS_DE_L_ECOSYSTEME, source: 'liste du pilot ' + p };
      return { noms: [], source: 'pilot ' + p + ' : sans la liste NOMS_PUBLICS_DE_L_ECOSYSTEME (version antérieure au 29/12/2026) — aucun nom public' };
    } catch (e) { return { noms: [], source: 'pilot ' + p + ' : module non chargé (' + String(e.message).slice(0, 80) + ') — aucun nom public' }; }
  }
  return { noms: [], source: 'aucune liste trouvée (ni --publics, ni FORGE_NOMS_PUBLICS, ni pilot sous ' + racinesParc(base).join(' · ') + ') — aucun nom public' };
}

// ---------------------------------------------------------------------------
// L'artefact : un RÉPERTOIRE (dépôt git) ou un BUNDLE (.bundle), cloné en zone temporaire.
// Le bundle n'est pas une coquetterie : c'est le seul format qui tienne dans UN fichier
// commitable tout en portant contenus, noms de fichiers ET messages de commit — donc le seul
// qui permette à une fixture de prouver les quatre contrôles, C3 et C4 compris.
// ---------------------------------------------------------------------------
const git = (repo, ...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
// TF-1555 — les révisions de l'histoire jugée : `--all`, ou les jetons de `--revs` (validés plus bas).
// Sans aucune empreinte à juger (envoi d'une suppression), l'histoire jugée est vide.
let REVS = null;
const aJuger = (r) => (r.indexOf('--not') < 0 ? r : r.slice(0, r.indexOf('--not'))).some((j) => /^[0-9a-f]/.test(j));
const histo = (repo, ...a) => (REVS === null ? git(repo, ...a, '--all')
  : aJuger(REVS) ? git(repo, ...a, ...REVS) : { status: 0, stdout: '' });

function ouvrir(artefact) {
  if (!fs.existsSync(artefact)) return { erreur: 'artefact introuvable' };
  if (fs.statSync(artefact).isDirectory()) {
    if (!fs.existsSync(path.join(artefact, '.git'))) return { erreur: 'répertoire sans .git — ce n\'est pas un dépôt' };
    return { repo: artefact, temporaire: null };
  }
  if (path.extname(artefact).toLowerCase() !== '.bundle') return { erreur: 'extension non gérée — attendu : un répertoire de dépôt, ou un fichier .bundle' };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-ncp-'));
  const r = spawnSync('git', ['clone', '--quiet', artefact, path.join(tmp, 'depot')], { encoding: 'utf8' });
  if (r.status !== 0) return { erreur: 'bundle illisible par git clone : ' + String(r.stderr || '').trim().slice(0, 200) };
  return { repo: path.join(tmp, 'depot'), temporaire: tmp };
}

// Un terme se cherche INSENSIBLE à la casse quand c'est un NOM (« Zorglub », « zorglub »,
// « ZORGLUB » désignent la même entreprise) et SENSIBLE quand c'est un IDENTIFIANT technique (un identifiant
// d'espace de travail est une chaîne, pas un mot). Mélanger les deux dans une seule expression
// est le piège payé en écrivant `oracle-synthese` : le motif technique s'était mis à matcher un
// mot français ordinaire, et la règle rendait vert sans rien juger.
// TROIS GENRES, ET LE TROISIÈME EST NÉ D'UNE MESURE, pas d'une intuition (27/08, second tour).
// Verser un SIGLE court au référentiel comme un nom ordinaire produit des faux positifs immédiats :
// mesuré sur le parc, un sigle de trois lettres pris en SOUS-CHAÎNE attrapait deux identifiants de
// code et rien d'autre, et un nom de marque trop court n'attrapait RIEN D'AUTRE qu'un mot français
// ordinaire qui le contient — zéro vrai positif, un faux à 100 %. Un contrôle qui crie sur de la
// prose ordinaire se fait désactiver dans la semaine, et il aura eu raison une fois pour dix fois
// où il aura menti.
// LES EXEMPLES SONT INVENTÉS, ET VÉRIFIABLES DANS CE DÉPÔT — aucun nom du parc ne s'écrit ici
// (loi transverse n° 4, D-37). Le sigle « ZRG » du jeu d'essai (`fixtures/_noms-interdits.json`)
// pris en sous-chaîne attraperait `azrgue`, `zrgien` et `transzrg` : les trois témoins de la
// fixture VERTE, qui doivent passer. Et un nom aussi court qu'« Erval » n'attraperait rien
// d'autre que le mot `intervalle`.
//   · nom          — insensible à la casse, sous-chaîne. Pour un nom propre assez long pour être
//                    discriminant (« Zorglub », « Chronopode ») ;
//   · identifiant  — SENSIBLE à la casse, sous-chaîne. Une chaîne technique n'est pas un mot ;
//   · sigle        — insensible à la casse, MOT ENTIER. Pour un token court (2 à 5 lettres) qui
//                    vit à l'intérieur de mots ordinaires ;
//   · nom_mot_courant — SENSIBLE à la casse, MOT ENTIER (TF-2130, 04/11/2026). Pour un nom qui est
//                    AUSSI un mot courant de la langue. Le fait : la porte a refusé l'envoi du pilot
//                    sur 2 lignes d'une étude et sur un message de commit qui employaient, au sens
//                    courant, le terme abrégé des tests d'intrusion, parce qu'un produit inscrit à la
//                    table porte ce terme pour nom. Aucun des trois genres ne convenait : le `nom`
//                    (insensible à la casse, sous-chaîne) attrape l'usage courant ET les mots
//                    composés ; le `sigle` (insensible à la casse) attrape l'usage courant ;
//                    l'`identifiant` (sensible à la casse, sous-chaîne) attrape les mots composés.
//                    Le quatrième genre est le SEUL qui cumule la casse exacte et la frontière de
//                    mot : « FooBar » (graphie inventée du jeu d'essai) est attrapé écrit
//                    exactement ainsi, entre deux non-alphanumériques ; « foobar », « FOOBAR »,
//                    « fooBar », « FooBarBaz », « XFooBar » et « FooBar_suite » ne le sont pas. Le
//                    choix est DÉCLARÉ à l'inscription, terme par terme, lisible dans la table : on
//                    resserre ce qu'on cherche au lieu de retirer le terme (et d'éteindre l'angle).
//                    Ce que le genre NE COUVRE PAS se dit : la graphie exacte reste protégée, mais
//                    une mention du même nom en minuscules passe. C'est le prix du mot courant, et
//                    la table ne doit l'accorder qu'à un nom que la langue emploie réellement.
// Deux leçons de casse se tiennent ensemble, et ce genre les respecte toutes deux. Celle du 01/09
// (casse des sigles) : deux contrôles du même sujet doivent s'accorder sur les graphies, sans quoi le
// nettoyage se croit fini et le refus tombe à la publication ; un consommateur de la table qui
// lirait `noms_mot_courant` insensible à la casse recréerait ce désaccord. Celle du 06/09 (TF-0880) :
// une graphie cherchée en sous-chaîne a mordu au milieu d'un blob base64 de police, 3 constats sur 8
// faux. D'où la règle de ce quatrième genre : la casse est exacte PARCE QUE le mot est courant, et la
// frontière est posée PARCE QUE le mot compose.
// La frontière de mot est explicite plutôt que confiée à `\b` : les noms du parc portent tirets,
// points et accents, et `\b` place une frontière au milieu de « Client-A ».
function termes(ref) {
  const t = [];
  // La borne de date (TF-0982) vit dans un bloc `depuis` SÉPARÉ des listes : les lecteurs qui ne la
  // connaissent pas continuent de lire `noms`/`identifiants`/`sigles` à l'identique. Une table qui
  // ne porte pas `noms_mot_courant` (toutes celles d'avant TF-2130) se lit exactement comme avant.
  const d = ref.depuis;
  for (const n of ref.noms || []) t.push({ mot: n, casse: false, genre: 'nom', motEntier: false, depuis: borneDe(d, n) });
  for (const i of ref.identifiants || []) t.push({ mot: i, casse: true, genre: 'identifiant', motEntier: false, depuis: borneDe(d, i) });
  for (const g of ref.sigles || []) t.push({ mot: g, casse: false, genre: 'sigle', motEntier: true, depuis: borneDe(d, g) });
  // Une entrée vide ou non textuelle n'est pas un nom : `git grep -w -e ''` mordrait sur tout.
  for (const m of ref.noms_mot_courant || []) {
    if (typeof m !== 'string' || !m.trim()) continue;
    t.push({ mot: m, casse: true, genre: 'nom_mot_courant', motEntier: true, depuis: borneDe(d, m) });
  }
  return t;
}

// Ce qui NE sépare PAS deux mots : lettres, chiffres, et les liants internes d'un nom composé.
const LIANT = /[\p{L}\p{N}_]/u;

function chercheTexte(hay, terme) {
  const h = terme.casse ? hay : hay.toLowerCase();
  const m = terme.casse ? terme.mot : terme.mot.toLowerCase();
  if (!terme.motEntier) return h.includes(m);
  let i = h.indexOf(m);
  while (i !== -1) {
    const avant = i === 0 ? '' : h[i - 1];
    const apres = i + m.length >= h.length ? '' : h[i + m.length];
    if (!LIANT.test(avant || ' ') && !LIANT.test(apres || ' ')) return true;
    i = h.indexOf(m, i + 1);
  }
  return false;
}

function lots(tab, n) {
  const r = [];
  for (let i = 0; i < tab.length; i += n) r.push(tab.slice(i, i + n));
  return r;
}

// ---------------------------------------------------------------------------
// TF-1448 (28/09/2026) — L'HISTOIRE SE JUGE PAR SES CONTENUS UNIQUES : CHAQUE BLOB UNE FOIS.
//
// LE FAIT, ET IL EST MESURÉ. Le 28/09, la publication du pilot a pris 27 min 19 s (lancée à
// 11:32:34, rendue à 11:59:53), puis 26 min et 15,5 min, alors que le pilot annonçait « trois à
// cinq minutes ». La durée vivait dans l'angle du CONTENU de l'historique (C4, et C5 qui le
// rejoue) : `git grep` recevait des LOTS DE 150 RÉVISIONS et relisait, pour CHAQUE révision,
// chacun de ses fichiers, même inchangé depuis la précédente. Mesure du 28/09 sur le dépôt du
// pilot : 1 080 révisions, 2 490 fichiers suivis et 245 Mo au bout de l'histoire, pour 7 739
// blobs UNIQUES (1,17 Go) dans toute l'histoire. Chaque passe relisait donc la plupart des
// octets des centaines de fois, et il y a une passe par groupe de drapeaux, plus celle des
// produits. S'y ajoutaient une relecture par TERME et par COUPLE (révision, fichier) qui avait
// mordu, et un `git show` par couple pour C5 : un fichier porteur présent dans 300 révisions
// coûtait 300 appels par terme.
//
// CE QUI CHANGE, C'EST LE COÛT, JAMAIS LE JUGEMENT. Le verdict de `git grep -I -F [-i] [-w]` sur
// un fichier ne dépend que de son CONTENU, sauf si un attribut `diff` le déclare binaire ou texte :
// il dépend alors aussi du CHEMIN. D'où quatre temps :
//   1. l'histoire s'inventorie par ses objets : chaque ARBRE est lu une fois (un `git cat-file
//      --batch` par profondeur), chaque blob de fichier régulier est recensé une fois ;
//   2. git dit lui-même si un attribut `diff` touche un chemin de l'histoire (`git check-attr`).
//      Si oui, rien ne change : le contenu de l'histoire se juge par révision, comme avant, et le
//      non_juge le dit ;
//   3. sinon, un ARBRE SYNTHÉTIQUE porte chaque blob unique une fois, écrit dans un magasin
//      d'objets TEMPORAIRE qui emprunte ceux du dépôt (le dépôt jugé n'est jamais écrit), et
//      `git grep` le parcourt avec les mêmes drapeaux. L'outil qui fait foi reste git (règle R3) :
//      la frontière de mot, la casse et l'exclusion des binaires restent les siennes ;
//   4. chaque blob qui a mordu est rapporté à CHAQUE révision et à CHAQUE chemin où il vit, dans
//      l'ordre même où `git grep` les rendait : même liste de constats, même borne de date par
//      révision. Un blob porteur présent avant ET après l'inscription de son terme reste BLOQUANT
//      dans les révisions postérieures ; une porte « incrémentale » qui ne jugerait que le commit
//      d'arrivée d'un blob l'aurait perdu, et la recette le prouve.
//
// UN TROU FERMÉ EN PASSANT, et il se déclare. Sans `-z`, `git grep -l` cite en style C tout
// chemin qui porte un octet non ASCII (`"docs/\303\251tude.md"`), `core.quotePath` n'étant réglé
// nulle part sur le poste. La relecture `-- :(literal)<chemin>` et le `git show <rév>:<chemin>`
// visaient alors un chemin qui n'existe pas, et le couple se perdait EN SILENCE : 73 des 2 829
// chemins de l'histoire du pilot échappaient à cet angle. Les chemins se lisent désormais dans les
// arbres, et la voie par révision lit la sortie de `git grep -z`, qui ne cite pas.
// ---------------------------------------------------------------------------
const MAX_TAMPON = 256 * 1024 * 1024;
// Un fichier RÉGULIER (100644, 100755, et l'ancien 100664) : les seuls que `git grep` lit dans un
// arbre — ni lien symbolique (120000), ni sous-module (160000).
const REGULIER = /^100[0-7]{3}$/;
let magasinTemporaire = null;

/** Lit des objets par UN SEUL `git cat-file --batch` : Map(oid -> { type, contenu }), ou `null`
 *  quand un objet manque ou que git ne répond pas — l'inventaire serait alors incomplet. */
function lireObjets(repo, oids) {
  if (!oids.length) return new Map();
  const r = spawnSync('git', ['-C', repo, 'cat-file', '--batch'], { input: oids.join('\n') + '\n', maxBuffer: MAX_TAMPON });
  if (r.status !== 0 || !Buffer.isBuffer(r.stdout)) return null;
  const buf = r.stdout, objets = new Map();
  let i = 0;
  while (i < buf.length) {
    const fin = buf.indexOf(0x0a, i);
    if (fin < 0) return null;
    const [oid, type, taille] = buf.toString('latin1', i, fin).split(' ');
    if (type === 'missing' || taille === undefined) return null;
    const n = Number(taille);
    objets.set(oid, { type, contenu: buf.subarray(fin + 1, fin + 1 + n) });
    i = fin + 1 + n + 1;
  }
  return objets;
}

/** Les entrées d'un objet arbre brut, dans l'ordre où git les range : [{ mode, nom, oid }]. */
function entreesDArbre(contenu, octetsOid) {
  const entrees = [];
  let i = 0;
  while (i < contenu.length) {
    const sp = contenu.indexOf(0x20, i);
    const nul = sp < 0 ? -1 : contenu.indexOf(0x00, sp + 1);
    if (sp < 0 || nul < 0 || nul + 1 + octetsOid > contenu.length) return null;
    entrees.push({ mode: contenu.toString('latin1', i, sp), nom: contenu.toString('utf8', sp + 1, nul),
                   oid: contenu.toString('hex', nul + 1, nul + 1 + octetsOid) });
    i = nul + 1 + octetsOid;
  }
  return entrees;
}

/** L'histoire par ses objets : l'arbre racine de chaque révision, et chaque arbre lu UNE fois. */
function inventaireHistoire(repo, revs) {
  if (!revs.length) return null;
  const octetsOid = revs[0].length / 2;              // 20 (SHA-1) ou 32 (SHA-256)
  const racineDe = new Map();
  for (const l of (histo(repo, 'log', '--format=%H %T').stdout || '').split('\n')) {
    const m = l.match(/^([0-9a-f]+) ([0-9a-f]+)$/);
    if (m) racineDe.set(m[1], m[2]);
  }
  if (revs.some((rev) => !racineDe.has(rev))) return null;
  const arbres = new Map();
  let aLire = [...new Set(racineDe.values())];
  while (aLire.length) {
    const lus = lireObjets(repo, aLire);
    if (!lus) return null;
    const suivants = new Set();
    for (const oid of aLire) {
      const o = lus.get(oid);
      const entrees = o && o.type === 'tree' ? entreesDArbre(o.contenu, octetsOid) : null;
      if (!entrees) return null;
      arbres.set(oid, entrees);
      for (const e of entrees) if (e.mode === '40000' && !arbres.has(e.oid)) suivants.add(e.oid);
    }
    aLire = [...suivants].filter((oid) => !arbres.has(oid));
  }
  return { racineDe, arbres, octetsOid };
}

/** Chaque blob de fichier régulier de l'histoire, une fois, et tous les chemins où un tel blob a
 *  vécu (ce sont eux que l'attribut `diff` pourrait viser). */
function blobsDeLHistoire(inv) {
  const blobs = new Set(), chemins = new Set(), vus = new Set();
  const pile = [...new Set(inv.racineDe.values())].map((oid) => [oid, '']);
  while (pile.length) {
    const [oid, prefixe] = pile.pop();
    const cle = oid + '\0' + prefixe;
    if (vus.has(cle)) continue;
    vus.add(cle);
    for (const e of inv.arbres.get(oid)) {
      if (e.mode === '40000') pile.push([e.oid, prefixe + e.nom + '/']);
      else if (REGULIER.test(e.mode)) { blobs.add(e.oid); chemins.add(prefixe + e.nom); }
    }
  }
  return { blobs, chemins };
}

/** Combien de ces chemins un attribut `diff` touche-t-il ? C'est le seul attribut que lit
 *  `git grep -I` pour décider qu'un fichier est binaire. `null` quand git ne répond pas. */
function cheminsAAttributDiff(repo, chemins) {
  const r = spawnSync('git', ['-C', repo, 'check-attr', '-z', '--stdin', 'diff'],
    { input: chemins.join('\0') + '\0', encoding: 'utf8', maxBuffer: MAX_TAMPON });
  if (r.status !== 0) return null;
  const champs = (r.stdout || '').split('\0');
  let n = 0;
  for (let i = 0; i + 2 < champs.length; i += 3) if (champs[i + 2] !== 'unspecified') n += 1;
  return n;
}

/** L'arbre synthétique : chaque blob unique une fois, nommé par son empreinte, écrit dans un
 *  magasin d'objets TEMPORAIRE qui emprunte ceux du dépôt. Le dépôt jugé n'est jamais écrit. */
function arbreSynthetique(repo, blobs, octetsOid) {
  const objets = (git(repo, 'rev-parse', '--git-path', 'objects').stdout || '').trim();
  if (!objets) return null;
  magasinTemporaire = fs.mkdtempSync(path.join(os.tmpdir(), 'oracle-ncp-obj-'));
  const alternes = [path.resolve(repo, objets), process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES].filter(Boolean).join(path.delimiter);
  const env = { ...process.env, GIT_OBJECT_DIRECTORY: magasinTemporaire, GIT_ALTERNATE_OBJECT_DIRECTORIES: alternes };
  const morceaux = [];
  for (const oid of [...blobs].sort()) morceaux.push(Buffer.from('100644 ' + oid + '\0', 'latin1'), Buffer.from(oid, 'hex'));
  const r = spawnSync('git', ['-C', repo, 'hash-object', '-t', 'tree', '-w', '--stdin'], { input: Buffer.concat(morceaux), env, encoding: 'utf8' });
  const oid = (r.stdout || '').trim();
  if (r.status !== 0 || oid.length !== octetsOid * 2 || !/^[0-9a-f]+$/.test(oid)) return null;
  return { oid, env };
}

/** `git grep -l -z -I -F` sur l'arbre synthétique, restreint ou non à des blobs : l'ensemble des
 *  blobs qui ont mordu, ou `null` si git n'a pas jugé (toute sortie autre que 0 ou 1). */
function grepSynthetique(repo, synth, drapeaux, aiguilles, restreint) {
  const e = [];
  for (const a of aiguilles) e.push('-e', a);
  const touches = new Set();
  for (const noms of (restreint ? lots([...restreint], 300) : [null])) {
    const r = spawnSync('git', ['-C', repo, 'grep', '-l', '-z', '-I', '-F', ...drapeaux, ...e, synth.oid, ...(noms ? ['--', ...noms] : [])],
      { env: synth.env, encoding: 'utf8', maxBuffer: MAX_TAMPON });
    if (r.status !== 0 && r.status !== 1) return null;
    for (const x of (r.stdout || '').split('\0')) if (x) touches.add(x.slice(synth.oid.length + 1));
  }
  return touches;
}

/** Pour une révision, les [chemin, blob] des blobs CIBLES qu'elle porte, dans l'ordre où `git grep`
 *  parcourt son arbre (l'ordre des entrées, en profondeur). Mémoïsé par arbre : un sous-arbre
 *  inchangé d'une révision à l'autre n'est parcouru qu'une fois. */
function occurrencesDe(inv, cibles) {
  if (!cibles.size) return () => [];
  const memo = new Map();
  const dans = (oid) => {
    let res = memo.get(oid);
    if (res) return res;
    res = [];
    for (const e of inv.arbres.get(oid)) {
      if (e.mode === '40000') { for (const [rel, b] of dans(e.oid)) res.push([e.nom + '/' + rel, b]); }
      else if (REGULIER.test(e.mode) && cibles.has(e.oid)) res.push([e.nom, e.oid]);
    }
    memo.set(oid, res);
    return res;
  };
  return (rev) => dans(inv.racineDe.get(rev));
}

/** La VOIE du contenu de l'histoire : par blobs uniques quand git garantit que le verdict ne
 *  dépend que du contenu, par révision sinon — et le motif du choix se déclare toujours. */
function voieDuContenu(repo, revs) {
  if (process.env.FORGE_PORTE_PAR_REVISION === '1') return { unique: false, motif: 'voie par révision imposée par FORGE_PORTE_PAR_REVISION=1 (banc, mesure)' };
  if (!revs.length) return { unique: false, motif: "voie par révision : l'histoire ne porte aucune révision, rien n'y est à juger" };
  const inv = inventaireHistoire(repo, revs);
  if (!inv) return { unique: false, motif: "voie par révision : l'inventaire des objets de l'histoire est incomplet (objet manquant ou illisible)" };
  const { blobs, chemins } = blobsDeLHistoire(inv);
  // Les noms synthétiques sont soumis au même contrôle : un motif d'attribut pourrait les viser.
  const attr = cheminsAAttributDiff(repo, [...chemins, ...blobs]);
  if (attr === null) return { unique: false, motif: "voie par révision : `git check-attr` n'a pas répondu" };
  if (attr > 0) return { unique: false, motif: `voie par révision : un attribut \`diff\` touche ${attr} chemin(s) de l'histoire — le verdict de \`git grep -I\` y dépend du chemin, pas du seul contenu` };
  const synth = arbreSynthetique(repo, blobs, inv.octetsOid);
  if (!synth) return { unique: false, motif: "voie par révision : l'arbre synthétique n'a pas pu être écrit dans le magasin temporaire" };
  return { unique: true, inv, synth, blobs: blobs.size, chemins: chemins.size };
}

// ---------------------------------------------------------------------------
// TF-1953 (20/10/2026) — L'ARBRE JUGÉ PAR C1, C2 ET C5 D'ARBRE : CELUI QUI PART, PAS CELUI DU DISQUE.
//
// LE FAIT, ET IL EST MESURÉ. Au pre-push du pilot, le 20/10/2026, l'envoi de 5 révisions a été refusé
// par 2 constats C5 sur `todo/relectures-intention.jsonl` lignes 45 et 46 : lignes NON enregistrées
// (HEAD portait 44 lignes, le disque 49). La porte lisait `git ls-files` puis `fs.readFileSync` : ce
// qui est sur le disque, pas ce que l'envoi publie. Le défaut joue dans les DEUX sens — un envoi
// propre est refusé par du travail local, et un nom enregistré puis effacé du disque seulement passe.
//
// LE REMÈDE. Sous `--revs` (le pre-push), l'arbre jugé est celui des révisions envoyées : les
// empreintes POSITIVES avant `--not` (`^<empreinte>` et `--remotes=` bornent l'histoire, ils ne sont
// pas des arbres). Chaque arbre se lit par `git ls-tree -r -z -l`, chaque blob régulier par un
// `git cat-file --batch`, par lots d'au plus TAMPON_ARBRE octets : l'arbre du pilot dépasse 245 Mo,
// jamais lu d'un bloc. Plusieurs révisions envoyées : l'union des couples (chemin, blob), chacun jugé
// une fois. Sans `--revs` (audit d'un répertoire ou d'un bundle), le disque reste jugé, et le verdict
// le dit. Un objet illisible se COMPTE et se déclare au non_juge : jamais un fichier sauté en silence.
// ---------------------------------------------------------------------------
const TAMPON_ARBRE = 48 * 1024 * 1024;
const arbreInfo = { source: 'disque', fichiers: 0, illisibles: 0, tetes: [] };
function tetesEnvoyees() {
  const tetes = [];
  for (const j of REVS || []) {
    if (j === '--not') break;
    if (/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(j)) tetes.push(j);
  }
  return [...new Set(tetes)];
}
function arbreJuge(repo) {
  if (REVS === null) {
    const noms = (git(repo, 'ls-files', '-z').stdout || '').split('\0').filter(Boolean);
    arbreInfo.fichiers = noms.length;
    return { noms, *contenus() {
      for (const rel of noms) {
        let txt = null;
        try { txt = fs.readFileSync(path.join(repo, rel), 'utf8'); } catch { arbreInfo.illisibles += 1; }
        yield [rel, txt];
      }
    } };
  }
  const tetes = tetesEnvoyees();
  arbreInfo.source = 'revisions'; arbreInfo.tetes = tetes;
  const couples = new Map(), noms = new Set();
  for (const tete of tetes) {
    const r = git(repo, 'ls-tree', '-r', '-z', '-l', tete);
    if (r.status !== 0) {
      nettoyer();
      out('SKIP', [], ['arbre de la révision envoyée illisible (`git ls-tree` ' + tete.slice(0, 12) + ' : '
        + String(r.stderr || '').trim().slice(0, 200) + ') — un arbre lu vide par erreur rendrait PASS sans rien juger (TF-1953)'], 2);
    }
    for (const entree of (r.stdout || '').split('\0').filter(Boolean)) {
      const tab = entree.indexOf('\t');
      const [mode, , oid, taille] = entree.slice(0, tab).split(/\s+/);
      const rel = entree.slice(tab + 1);
      noms.add(rel);
      if (!REGULIER.test(mode) && mode !== '120000') continue;     // sous-module : le nom seul se juge
      couples.set(oid + '\0' + rel, { oid, rel, taille: Number(taille) || 0 });
    }
  }
  arbreInfo.fichiers = noms.size;
  const liste = [...couples.values()];
  return { noms: [...noms], *contenus() {
    let lot = [], octets = 0;
    const vider = function* () {
      const lus = lireObjets(repo, [...new Set(lot.map((c) => c.oid))]);
      for (const c of lot) {
        const o = lus ? lus.get(c.oid) : null;
        if (!o || o.type !== 'blob') arbreInfo.illisibles += 1;
        yield [c.rel, o && o.type === 'blob' ? o.contenu.toString('utf8') : null];
      }
      lot = []; octets = 0;
    };
    for (const c of liste) {
      if (lot.length && octets + c.taille > TAMPON_ARBRE) yield* vider();
      lot.push(c); octets += c.taille;
    }
    if (lot.length) yield* vider();
  } };
}

// --- exécution --------------------------------------------------------------
if (!cible) out('SKIP', [], ['aucun artefact — usage : node oracle-nom-client-publie.mjs <depot|fixture.bundle> [--referentiel=<chemin>] [--produits=<chemin>]'], 2);

const { chemin: refPath, pistes } = resoudreReferentiel(cible);
if (!refPath) {
  out('SKIP', [], [
    'RÉFÉRENTIEL DES NOMS INTERDITS ABSENT — cet oracle ne peut rien mesurer, et il refuse de rendre PASS pour autant : un contrôle sans son référentiel produit de la confiance, pas du doute.',
    'REMÈDE : cloner le canal confidentiel du parc, dont la table vit en `<racine>\\_confidentiel\\tables\\noms-interdits.json` — cette piste est explorée par défaut, sans aucun argument. À défaut, créer un fichier `_noms-interdits.json` HORS de tout dépôt publié — `{ "noms": ["…"], "identifiants": ["…"] }` (clés facultatives en plus : `sigles`, mot entier insensible à la casse ; `noms_mot_courant`, mot entier SENSIBLE à la casse, pour un nom qui est aussi un mot courant) — puis le désigner par `--referentiel=<chemin>` ou la variable d\'environnement FORGE_NOMS_INTERDITS.',
    'Pistes explorées, dans l\'ordre : ' + pistes.join(' · '),
  ], 2);
}

let ref;
try { ref = JSON.parse(fs.readFileSync(refPath, 'utf8')); }
catch (e) { out('SKIP', [], ['référentiel illisible (' + refPath + ') : ' + e.message], 2); }
const T = termes(ref);
if (!T.length) out('SKIP', [], ['référentiel vide (' + refPath + ') : ni `noms`, ni `identifiants`, ni `sigles`, ni `noms_mot_courant` — rien à chercher'], 2);

// C5 : la table des produits. SON ABSENCE NE FAIT PAS SKIP DE L'ORACLE ENTIER — elle éteint C5 et
// le DIT. Un oracle qui refuserait de mesurer C1-C4 faute de la seconde table rendrait la porte
// inutilisable là où elle vaut déjà quelque chose ; un oracle qui se tairait rendrait vert un angle
// qu'il n'a pas regardé. Entre les deux, il reste à parler.
const { chemin: prodPath, pistes: pistesProd } = resoudreProduits(cible);
let P = [], prodIgnorees = 0, prodMotif = null;
if (!prodPath) {
  prodMotif = "C5 NON JOUÉE : table absente — les NOMS DE PRODUITS n'ont PAS été cherchés (contenus, "
    + "noms de fichiers, messages de commit). Un PASS ne dirait donc rien des produits. "
    + "REMÈDE : désigner la table des pseudonymes par `--produits=<chemin>` ou par la variable "
    + "d'environnement FORGE_PRODUITS_PSEUDO — elle vit HORS de tout dépôt publié, comme le "
    + "référentiel des clients, et le canal confidentiel du parc la porte en "
    + "`<racine>\\_confidentiel\\tables\\produits-pseudonymes.json`, piste explorée par défaut. "
    + "Pistes explorées, dans l'ordre : " + pistesProd.join(" · ");
} else {
  try {
    const r = termesProduits(JSON.parse(fs.readFileSync(prodPath, 'utf8')));
    P = r.termes; prodIgnorees = r.ignorees;
    if (!P.length) prodMotif = "C5 NON JOUÉE : table sans aucun nom de produit exploitable (" + prodPath
      + ") — " + prodIgnorees + " clé(s) de chemin ignorée(s), et rien d'autre à chercher";
  } catch (e) {
    prodMotif = "C5 NON JOUÉE : table des produits illisible (" + prodPath + ") : " + e.message
      + " — les noms de produits n'ont PAS été cherchés";
  }
}

// TF-2340 (décision du 10/11/2026) — LE DÉPÔT JUGÉ N'EST PAS ACCUSÉ DE SON PROPRE NOM. Le 16/09, le
// nom du dépôt d'un produit est entré à la table des produits : C5 a rendu 200 constats bloquants sur
// les fichiers de ce produit (.env.example, restitutions, README) alors qu'il rendait PASS le matin
// même. Un dépôt écrit son propre nom partout, et n'a aucun pseudonyme à s'y substituer : la clé de
// la table qui EST le nom du dépôt jugé est exemptée, pour ses propres fichiers, noms de fichiers et
// messages — jamais pour les autres dépôts, où la même clé reste un produit tiers à pseudonymiser.
// L'identité du dépôt est le nom de son dossier et le dernier segment de l'adresse de ses distants
// (un arbre lié porte un dossier d'un autre nom que son dépôt) ; un bundle n'en a pas, et rien n'y
// est exempté. L'exemption est DITE au non_juge : un angle réduit en silence se lirait comme vert.
// La clé est comparée ENTIÈRE : « <nom>-suite » reste un autre terme, jugé.
function identiteDepot(artefact) {
  const noms = new Set();
  if (!fs.existsSync(artefact) || !fs.statSync(artefact).isDirectory()) return noms;
  noms.add(path.basename(path.resolve(artefact)).toLowerCase());
  const r = spawnSync('git', ['-C', artefact, 'config', '--get-regexp', '^remote\\..*\\.url$'], { encoding: 'utf8' });
  for (const l of String(r.stdout || '').split('\n')) {
    const url = l.trim().split(/\s+/)[1];
    const seg = url ? url.replace(/[\\/]+$/, '').split(/[\\/:]/).pop().replace(/\.git$/i, '') : '';
    if (seg) noms.add(seg.toLowerCase());
  }
  return noms;
}
const prodExemptes = [];
if (P.length) {
  const moi = identiteDepot(cible);
  const gardes = P.filter((p) => !moi.has(String(p.cle).toLowerCase()));
  for (const p of P) if (!gardes.includes(p)) prodExemptes.push(p.cle);
  if (prodExemptes.length) {
    P = gardes;
    if (!P.length) prodMotif = "C5 NON JOUÉE : le seul terme de la table est le nom du dépôt jugé (« "
      + prodExemptes.join(' », « ') + " »), exempté pour ses propres fichiers (TF-2340) — rien d'autre à chercher";
  }
}

// TF-3539 — LA LISTE DES NOMS PUBLICS SE RÉSOUT ICI, et chaque terme de produit reçoit les noms publics qui le contiennent (le plus souvent aucun).
{
  const r = await resoudrePublics(cible);
  declarerPublics(r.noms, r.source);
  for (const p of P) p.abris = abrisDe(p.formes || [p.cle]);
}
const prodAbrites = P.filter((p) => p.abris && p.abris.length);

// TF-1071 (13/09) — LE MESSAGE SE JUGE AU COMMIT, PAS AU PUSH. Un nom de produit réel est entré
// dans un message au commit, y a survécu deux jours, et ne s'est corrigé qu'en réécrivant 23
// enregistrements de l'histoire locale. Le pre-push le voyait — après coup. En mode `--message`,
// la porte juge le SEUL message (lignes de commentaire de git exclues), au moment où l'auteur a
// encore le mot sous les yeux, et propose le pseudonyme de la table. Le pre-push reste le filet.
if (optMessage) {
  let texte = '';
  try { texte = fs.readFileSync(optMessage, 'utf8'); }
  catch (e) { out('SKIP', [], ['message de commit illisible (' + optMessage + ') : ' + e.message], 2, 'message de commit'); }
  const fm = [];
  texte.split('\n').forEach((l, i) => {
    if (l.startsWith('#')) return;                   // commentaires ajoutés par git : jamais publiés
    for (const t of T) if (chercheTexte(l, t)) fm.push({ sev: 'bloquant', regle: 'C3',
      msg: `${t.genre} interdit « ${t.mot} » dans le MESSAGE de commit — le remplacer par son pseudonyme de rôle (Client-X) avant de valider`,
      where: `message:${i + 1}` });
    for (const pr of P) if (porteProduit(l, pr)) fm.push({ sev: 'bloquant', regle: 'C5',
      msg: `nom de produit interdit « ${pr.cle} » dans le MESSAGE de commit — pseudonyme proposé par la table : ${pr.pseudo || '(aucun : à inscrire à la table)'}`,
      where: `message:${i + 1}` });
  });
  const njm = ['mode --message : SEUL le message est jugé — contenus, noms de fichiers et histoire restent au pre-push, qui garde son filet entier'];
  if (prodMotif) njm.push(prodMotif);
  if (prodAbrites.length) njm.push('C5 : exemption TF-3539 — ' + prodAbrites.length + ' terme(s) de la table non cherché(s) à l’intérieur d’un nom public déclaré qui le contient (' + publicsSource + ')');
  out(fm.length ? 'FAIL' : 'PASS', fm, njm, fm.length ? 1 : 0, 'message de commit');
}

const { repo, temporaire, erreur } = ouvrir(cible);
if (erreur) out('SKIP', [], [erreur], 2);

// TF-1555 — `--revs` validé AVANT tout jugement : seuls des jetons de révision, jamais une option
// git arbitraire ; et une plage que git ne sait pas lire fait SKIP, car une histoire lue vide
// par erreur rendrait PASS sans rien juger.
if (optRevs !== undefined) {
  const jetons = optRevs.slice('--revs='.length).split(',').map((x) => x.trim()).filter(Boolean);
  const fautif = jetons.find((j) => !(/^\^?(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(j) || j === '--not'
    || /^--remotes=[A-Za-z0-9._/-]+$/.test(j)));
  if (fautif !== undefined) out('SKIP', [], ['--revs : jeton refusé « ' + fautif.slice(0, 80) + ' » — attendu : des empreintes complètes, `^<empreinte>`, `--not`, `--remotes=<distant>` (TF-1555)'], 2);
  REVS = jetons;
  const lisible = aJuger(REVS) ? git(repo, 'rev-list', '--count', ...REVS) : { status: 0 };
  if (lisible.status !== 0) out('SKIP', [], ['--revs : git ne lit pas cette plage (' + String(lisible.stderr || '').trim().slice(0, 200) + ') — une histoire lue vide par erreur rendrait PASS sans rien juger (TF-1555)'], 2);
}

const findings = [];
// COMPTEURS DU COÛT DE C4 (TF-0958) — ils ne jugent rien, ils RENDENT COMPTE : le coût de cet
// angle est ce qui décide si la porte est tenable, et un coût non déclaré ne se surveille pas.
let passesC4 = 0, affinagesC4 = 0, lotsC4 = 0;
// TF-1448 : la voie du contenu de l'histoire (par blobs uniques, ou par révision et pourquoi).
let voie = null, voieC5 = null, revCount = 0;
const nettoyer = () => {
  for (const d of [temporaire, magasinTemporaire]) if (d) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* zone temporaire : un reste ne fausse rien */ }
};

try {
  // --- C1 · contenus des fichiers SUIVIS de l'arbre jugé ---------------------
  // TF-1953 (20/10/2026) — L'ARBRE JUGÉ EST CELUI QUI PART, PAS CELUI DU DISQUE. Sous `--revs` (le
  // pre-push), C1, C2 et C5 d'arbre lisaient les fichiers suivis SUR LE DISQUE : un envoi propre était
  // refusé par un fichier modifié non enregistré (2 constats C5 sur todo/relectures-intention.jsonl,
  // lignes 45 et 46 : HEAD portait 44 lignes, le disque 49), et un nom enregistré puis effacé du
  // disque seulement passait la porte. Sous `--revs`, l'arbre jugé est donc celui des révisions
  // envoyées (les empreintes positives avant `--not`), lu dans la base d'objets de git. Sans `--revs`
  // (audit d'un dépôt ou d'un bundle), le disque reste jugé, comme avant.
  const arbre = arbreJuge(repo);
  const suivis = arbre.noms;
  for (const [rel, txt] of arbre.contenus()) {
    if (txt === null) continue;                       // illisible : compté et déclaré en non_juge
    if (txt.includes('\0')) continue;                 // binaire : hors de portée, déclaré en non_juge
    const lignes = txt.split('\n');
    for (const t of T) {
      lignes.forEach((l, i) => {
        if (chercheTexte(l, t)) findings.push({
          sev: 'bloquant', regle: 'C1',
          msg: `${t.genre} interdit « ${t.mot} » dans le contenu d'un fichier suivi`,
          where: `${rel}:${i + 1}`,
        });
      });
    }
    // C5 · le même contenu, jugé sur les NOMS DE PRODUITS (TF-0820).
    for (const pr of P) {
      lignes.forEach((l, i) => {
        if (porteProduit(l, pr)) findings.push({
          sev: 'bloquant', regle: 'C5',
          msg: `nom de produit interdit « ${pr.cle} » dans le contenu d'un fichier suivi`,
          where: `${rel}:${i + 1}`,
        });
      });
    }
  }

  // --- C2 · NOMS des fichiers suivis de l'arbre courant ---------------------
  for (const rel of suivis) for (const t of T) {
    if (chercheTexte(rel, t)) findings.push({
      sev: 'bloquant', regle: 'C2',
      msg: `${t.genre} interdit « ${t.mot} » dans le NOM d'un fichier suivi`,
      where: rel,
    });
  }
  // C5 · les mêmes noms, jugés sur les NOMS DE PRODUITS. Un lot de retours déposé sous son nom de
  // produit se lit dans l'arborescence sans qu'on ouvre un seul fichier.
  for (const rel of suivis) for (const pr of P) {
    if (porteProduit(rel, pr)) findings.push({
      sev: 'bloquant', regle: 'C5',
      msg: `nom de produit interdit « ${pr.cle} » dans le NOM d'un fichier suivi`,
      where: rel,
    });
  }

  // --- C3 · MESSAGES de commit de tout l'historique -------------------------
  // L'angle oublié du 27/08 : huit dépôts déclarés propres, un neuvième trouvé ensuite par ce
  // seul contrôle. Un message de commit est publié aussi sûrement qu'un fichier.
  const sep = '<<<COMMIT>>>';
  // D-65 (a) du 12/10/2026 : la date d'auteur borne le message comme elle borne un blob ancien —
  // un message antérieur à l'inscription de son terme est une ANTÉRIORITÉ, nommée et comptée.
  const journal = (histo(repo, 'log', `--format=${sep}%H%n%aI%n%B`).stdout || '').split(sep).filter((x) => x.trim());
  for (const bloc of journal) {
    const lignes = bloc.split('\n');
    const sha = (lignes[0] || '').trim();
    const dOcc = (lignes[1] || '').trim() || null;
    const corps = lignes.slice(2).join('\n');
    for (const t of T) if (chercheTexte(corps, t)) {
      const sev = sevHisto(t.depuis, dOcc);
      findings.push({
        sev, regle: 'C3',
        msg: `${t.genre} interdit « ${t.mot} » dans un MESSAGE de commit`
          + (sev === 'anteriorite' ? ditAnteriorite(t.depuis, dOcc) : ''),
        where: sha.slice(0, 12),
      });
    }
    // C5 · le même message, jugé sur les NOMS DE PRODUITS. Un message de commit est publié aussi
    // sûrement qu'un fichier, et il ne se corrige pas sans réécrire l'historique.
    for (const pr of P) if (porteProduit(corps, pr)) {
      const sev = sevHisto(pr.depuis, dOcc);
      findings.push({
        sev, regle: 'C5',
        msg: `nom de produit interdit « ${pr.cle} » dans un MESSAGE de commit`
          + (sev === 'anteriorite' ? ditAnteriorite(pr.depuis, dOcc) : ''),
        where: sha.slice(0, 12),
      });
    }
  }

  // --- C4 · contenus ET noms de fichiers dans TOUT l'historique -------------
  // Retirer un fichier de l'arbre ne le retire pas des commits, et l'hébergeur continue de
  // servir par empreinte ce qu'un commit ancien contient.
  const revs = (histo(repo, 'rev-list').stdout || '').split('\n').filter(Boolean);
  revCount = revs.length;
  // TF-1483 — LES NOMS DE FICHIERS SE LISENT AVEC `-z`. Sans lui, `git log --name-only` cite en style
  // C tout chemin qui porte un octet non ASCII (`"synth\303\250se.md"`) : le terme accentué n'y
  // figurait plus sous sa forme lisible, et C4/C5 ne le voyaient pas dans le NOM d'un fichier de
  // l'histoire (73 chemins sur l'histoire du pilot, le 28/09/2026 — TF-1448 avait fermé le même trou
  // pour les contenus seulement). Avec `-z`, git ne cite pas : les noms sont séparés par NUL.
  // `histo` porte l'étendue (`--all`, ou les seules révisions envoyées sous `--revs`, TF-1555).
  const cheminsHisto = new Set((histo(repo, 'log', '-z', '--name-only', '--format=').stdout || '')
    .split('\0').map((x) => x.replace(/^\n+/, '')).filter(Boolean));

  // TF-0982 — LA DATE DE CHAQUE RÉVISION, en UNE invocation. Une par révision aurait coûté 909
  // appels sur le dépôt du pilot, sur un angle qui en coûte déjà 21 : la borne aurait payé sa
  // propre lenteur, et une porte lente se contourne.
  // La date d'AUTEUR (`%aI`), jamais celle de validation — voir le bloc TF-0982 plus haut.
  const dateDeRev = new Map();
  for (const l of (histo(repo, 'log', '--format=%H %aI').stdout || '').split('\n')) {
    // La date d'auteur ENTIÈRE, heure et fuseau compris : une borne à l'instant la compare comme
    // un instant, une borne au jour n'en lit que les dix premiers caractères (27/09/2026).
    const m = l.match(/^([0-9a-f]{7,64}) (\d{4}-\d{2}-\d{2}\S*)/);
    if (m) dateDeRev.set(m[1], m[2]);
  }
  // LA DERNIÈRE PRÉSENCE D'UN CHEMIN, et le filtre n'est pas cosmétique : `--diff-filter=ACMRT`
  // retient les révisions où le chemin EXISTE APRÈS le changement (ajout, modification,
  // renommage, changement de type). La SUPPRESSION « touche » le chemin sans que le fichier
  // existe ensuite : la compter daterait la dernière présence du nom au jour où on l'a retiré,
  // c'est-à-dire au plus tard — soit l'inverse exact de ce qu'on mesure.
  // Un chemin sans date connue reste jugé SANS borne : la direction sûre.
  const dernierePresence = new Map();
  // TF-1483 : `-z` ici aussi (voir plus haut). Le flux est une suite de jetons séparés par NUL : un
  // jeton qui ouvre par l'octet SOH (\x01) est l'en-tête d'une révision (sa date d'auteur), tout
  // autre jeton non vide est un NOM de fichier de cette révision (git y laisse un saut de ligne
  // en tête du premier nom, retiré ici).
  let dRev = null;
  for (const jeton of (histo(repo, 'log', '-z', '--diff-filter=ACMRT', '--name-only', '--format=%x01%aI').stdout || '').split('\0')) {
    const j = jeton.replace(/^\n+/, '');
    if (j.startsWith('\x01')) { dRev = (j.slice(1).trim().match(/^(\d{4}-\d{2}-\d{2}\S*)/) || [])[1] || null; continue; }
    if (!j || !dRev) continue;
    const rel = j;
    const prec = dernierePresence.get(rel);
    // La plus TARDIVE des présences, comparée en instants : deux fuseaux ne s'ordonnent pas par
    // l'alphabet (27/09/2026).
    if (!prec || Date.parse(dRev) > Date.parse(prec)) dernierePresence.set(rel, dRev);
  }

  for (const rel of cheminsHisto) if (!suivis.includes(rel)) for (const t of T) {
    if (!chercheTexte(rel, t)) continue;
    const dOcc = dernierePresence.get(rel) || null;
    const sev = sevHisto(t.depuis, dOcc);
    findings.push({
      sev, regle: 'C4',
      msg: `${t.genre} interdit « ${t.mot} » dans le NOM d'un fichier ayant existé dans l'historique`
        + (sev === 'anteriorite' ? ditAnteriorite(t.depuis, dOcc) : ''),
      where: rel + ' (historique)',
    });
  }
  // TF-0828 (05/09) — C5 REJOUE L'ANGLE C4 : le NOM d'un fichier disparu de l'arbre.
  for (const rel of cheminsHisto) if (!suivis.includes(rel)) for (const pr of P) {
    if (!porteProduit(rel, pr)) continue;
    const dOcc = dernierePresence.get(rel) || null;
    const sev = sevHisto(pr.depuis, dOcc);
    findings.push({
      sev, regle: 'C5',
      msg: `nom de produit interdit « ${pr.cle} » dans le NOM d'un fichier ayant existé dans l'historique`
        + (sev === 'anteriorite' ? ditAnteriorite(pr.depuis, dOcc) : ''),
      where: rel + ' (historique)',
    });
  }
  // Les révisions se passent par LOTS : une ligne de commande portant des milliers d'empreintes
  // se fait tronquer en silence sur ce poste, et un contrôle tronqué rend vert par accident.
  //
  // LE COÛT DE CET ANGLE EST MESURÉ, et c'est lui qui dicte la forme de la boucle (TF-0958,
  // 08/09/2026). Elle lançait un `git grep` par TERME **et** par LOT de révisions : sur le dépôt
  // du pilot (909 révisions, 7 lots) avec le référentiel du parc (10 termes), 70 invocations là
  // où 21 suffisent — et chacune relit LES MÊMES blobs. Un contrôle bloquant qui coûte deux à
  // quatre minutes ne protège plus rien le jour où quelqu'un apprend l'option qui le saute, et
  // cette option est documentée dans le hameçon lui-même : la lenteur d'un gate est un défaut de
  // sécurité, pas d'ergonomie.
  //
  // LES TERMES QUI PARTAGENT LEURS DRAPEAUX TIENNENT DANS UNE SEULE PASSE, avec autant de `-e` —
  // exactement la technique déjà écrite pour C5 quelques lignes plus bas. Le référentiel n'a que
  // TROIS combinaisons possibles (nom : `-i` ; identifiant : aucun ; sigle : `-i -w`), donc au
  // plus trois passes par lot quel que soit le nombre de termes : le coût cesse de croître avec
  // la table, et c'est la table qui grossit.
  //
  // LE PRIX DU GROUPAGE est que `-l` ne dit plus QUEL terme a mordu. La passe groupée sert donc
  // de FILTRE, et le terme n'est identifié que sur les couples (révision, fichier) qui ont
  // mordu — c'est-à-dire presque jamais, le cas nominal d'une porte étant de ne rien trouver.
  // L'IDENTIFICATION FINE EST CONFIÉE AU MÊME OUTIL, avec LES MÊMES DRAPEAUX, terme par terme et
  // sur ce SEUL couple : la frontière de mot et l'exclusion des binaires restent celles de git
  // (règle R3 : l'outil qui fait foi, jamais une copie maison). Réimplémenter `-w` en JavaScript
  // ici aurait rouvert le défaut de cohérence entre angles payé le 27/08 — `\p{L}` place une
  // frontière là où git n'en place pas, et un constat perdu ne se voit pas.
  // Le contrat `findings[]` est inchangé : mêmes constats, même libellé, même localisation.
  const groupes = new Map();
  for (const t of T) {
    const cle = (t.casse ? 'S' : 'i') + (t.motEntier ? 'w' : '-');
    if (!groupes.has(cle)) groupes.set(cle, { drapeaux: [
      ...(t.casse ? [] : ['-i']), ...(t.motEntier ? ['-w'] : []),
    ], termes: [] });
    groupes.get(cle).termes.push(t);
  }
  // TF-1448 — LA VOIE du contenu de l'histoire (bloc TF-1448 plus haut) : par blobs uniques, ou
  // par révision quand git ne peut pas garantir que le verdict ne dépend que du contenu. Tous les
  // passages de git sont faits AVANT le premier constat : une voie qui échoue en route laisse la
  // place à l'autre sans avoir rien écrit.
  voie = voieDuContenu(repo, revs);
  let parGroupe = null;
  if (voie.unique) {
    lotsC4 = 1;                                  // un seul argument : l'arbre synthétique
    parGroupe = [];
    for (const g of groupes.values()) {
      const touches = grepSynthetique(repo, voie.synth, g.drapeaux, g.termes.map((t) => t.mot), null);
      passesC4 += 1;
      if (!touches) { parGroupe = null; break; }
      // QUEL terme ? Une passe par terme, restreinte aux seuls blobs qui ont mordu — mêmes drapeaux.
      const parTerme = new Map();
      for (const t of g.termes) {
        if (g.termes.length === 1) { parTerme.set(t, touches); continue; }
        const s = grepSynthetique(repo, voie.synth, g.drapeaux, [t.mot], touches);
        affinagesC4 += Math.ceil(touches.size / 300);
        if (!s) { parGroupe = null; break; }
        parTerme.set(t, s);
      }
      if (!parGroupe) break;
      parGroupe.push({ g, touches, parTerme });
    }
    if (!parGroupe) voie = { unique: false, motif: "voie par révision : `git grep` n'a pas jugé l'arbre synthétique (sortie autre que 0 ou 1)" };
  }
  if (parGroupe) {
    const cibles = new Set();
    for (const { touches } of parGroupe) for (const b of touches) cibles.add(b);
    const occ = occurrencesDe(voie.inv, cibles);
    // Même parcours que la voie par révision : groupe, puis révisions dans l'ordre de `rev-list`,
    // puis l'arbre de chaque révision dans l'ordre de git, puis les termes du groupe.
    for (const { g, touches, parTerme } of parGroupe) {
      for (const rev of revs) for (const [rel, oid] of occ(rev)) {
        if (!touches.has(oid)) continue;
        if (suivis.includes(rel) && findings.some((f) => f.regle === 'C1' && f.where.startsWith(rel + ':'))) continue;
        for (const t of g.termes) {
          if (!parTerme.get(t).has(oid)) continue;
          const dOcc = dateDeRev.get(rev) || null;
          const sev = sevHisto(t.depuis, dOcc);
          findings.push({
            sev, regle: 'C4',
            msg: `${t.genre} interdit « ${t.mot} » dans le CONTENU d'un fichier de l'historique`
              + (sev === 'anteriorite' ? ditAnteriorite(t.depuis, dOcc) : ''),
            where: `${rev.slice(0, 12)}:${rel}`,
          });
        }
      }
    }
  } else {
  lotsC4 = lots(revs, 150).length;
  for (const g of groupes.values()) {
    // `-w` N'EST PAS COSMÉTIQUE ICI, et son oubli était un DÉFAUT DE COHÉRENCE entre angles :
    // C1, C2 et C3 appliquaient la règle du mot entier, C4 la déléguait à `git grep` qui l'ignorait.
    // Le même sigle était donc interdit dans l'arbre et toléré dans l'historique — ou l'inverse,
    // selon l'angle. Trouvé par la fixture verte, qui criait sur un témoin de faux positif.
    // La frontière de mot est confiée à git plutôt que réimplémentée (règle R3 : l'outil qui fait
    // foi, jamais une copie maison).
    // `-I` EXCLUT LES BINAIRES, et son oubli était un SECOND défaut de cohérence entre angles,
    // de la même famille que celui de `-w`. C1 saute les fichiers binaires (test d'octet nul) et
    // le `non_juge` de cet oracle DÉCLARE « ne voit que le texte » — mais C4 déléguait à
    // `git grep`, qui fouille les blobs binaires. Mesuré le 27/08 : 200 constats sur le pilot et
    // 14 sur la forge du design, TOUS sur des `.png` de référence visuelle, où trois octets
    // ressemblaient à un sigle. Zéro vrai positif, et une contradiction avec ce que l'oracle
    // déclare ne pas juger — le pire genre de faux positif, celui qui dément la notice.
    const argsGrep = ['grep', '-l', '-I', '-F', ...g.drapeaux];
    const eGroupe = [];
    for (const t of g.termes) eGroupe.push('-e', t.mot);
    for (const lot of lots(revs, 150)) {
      // `-z` (TF-1448) : sans lui, un chemin non ASCII revient cité en style C, et le couple se perd.
      const r = git(repo, ...argsGrep, '-z', ...eGroupe, ...lot);
      passesC4 += 1;
      for (const ligne of (r.stdout || '').split('\0').filter(Boolean)) {
        const [rev, ...reste] = ligne.split(':');
        const rel = reste.join(':');
        if (suivis.includes(rel) && findings.some((f) => f.regle === 'C1' && f.where.startsWith(rel + ':'))) continue;
        // QUEL terme ? Le couple est relu UNE fois par terme du groupe, ici seulement — sur un
        // couple qui a déjà mordu. `:(literal)` protège les chemins portant des caractères que
        // git lirait comme un motif de chemin.
        for (const t of g.termes) {
          const rt = git(repo, ...argsGrep, '-e', t.mot, rev, '--', ':(literal)' + rel);
          affinagesC4 += 1;
          if (!(rt.stdout || '').trim()) continue;
          const dOcc = dateDeRev.get(rev) || null;
          const sev = sevHisto(t.depuis, dOcc);
          findings.push({
            sev, regle: 'C4',
            msg: `${t.genre} interdit « ${t.mot} » dans le CONTENU d'un fichier de l'historique`
              + (sev === 'anteriorite' ? ditAnteriorite(t.depuis, dOcc) : ''),
            where: `${rev.slice(0, 12)}:${rel}`,
          });
        }
      }
    }
  }
  }

  // --- C5 · le CONTENU de l'historique, quatrième angle (TF-0828, 05/09) ------------------
  //
  // LE TROU, ET IL EST DE MÊME NATURE QUE CELUI DU 27/08 CÔTÉ CLIENTS. C5 jugeait trois angles
  // sur les quatre que C1-C4 couvrent : contenus et noms des fichiers SUIVIS de l'arbre courant,
  // et messages de commit de tout l'historique. Elle ne rejouait pas C4 — le CONTENU des
  // fichiers de tout l'historique, y compris ceux RETIRÉS de l'arbre. Or retirer un fichier de
  // l'arbre ne le retire pas des commits, et l'hébergeur sert encore par empreinte ce qu'un
  // commit ancien contient. C'est ce même trou qui avait fait découvrir un neuvième dépôt
  // porteur après que huit aient été déclarés propres. L'écart était DÉCLARÉ au non_juge — mais
  // un écart déclaré reste un écart, et une porte verte se lit comme un dépôt propre.
  //
  // MESURE DU 05/09, sur un clone jetable au commit 00097b6 : la porte avec C5 rendait FAIL,
  // 5 constats (2 dans l'arbre courant, 3 dans des messages de commit). Le même balayage étendu
  // au CONTENU de l'historique, joué à la main avec `git grep -l -I -F` sur les 151 révisions,
  // rendait 12 couples (révision, fichier) sur 2 fichiers — douze constats que la porte ne
  // voyait pas.
  //
  // L'ARBITRAGE, ET IL EST BORNÉ. Les clés LITTÉRALES se branchent directement sur le passage
  // par `git grep` déjà écrit pour les clients : `-F` littéral, `-I` pour exclure les binaires,
  // `-w` pour la frontière de mot — confiée à git, jamais réimplémentée (règle R3 : l'outil qui
  // fait foi, jamais une copie maison). Les VARIANTES de graphie, elles, demanderaient un motif
  // que `git grep` sache lire : le lookbehind `(?<![A-Za-z0-9])` de la graphie littérale n'est
  // PAS exprimable en ERE, et le traduire à la main serait exactement la copie maison que R3
  // interdit — c'est le défaut de cohérence entre angles déjà payé le 27/08 sur `-w` et `-I`.
  // Elles restent donc hors de cet angle, et c'est DÉCLARÉ au non_juge, terme à terme.
  //
  // Une clé portant des `formes` déclarées (TF-0825) fait chercher SES FORMES, jamais la clé
  // nue : le garde-fou du terme court vaut dans l'historique comme dans l'arbre.
  //
  // LE COUT, ET IL EST MESURE — c'est ce qui a dicte la forme de cette boucle. Un `git grep` par
  // TERME et par lot de revisions relit les MEMES blobs autant de fois qu'il y a de termes.
  // Mesure du 08/09 sur le depot du pilot (900 revisions, 1 369 fichiers suivis) : la porte y
  // prenait deja 99 s AVANT cet angle, et le coordinateur la mesure a 2-4 min avec les tables
  // reelles. Un gate au-dela de la minute se contourne au premier `--no-verify` : y ajouter une
  // passe par terme aurait ete ajouter au probleme, pas a la couverture.
  //
  // TOUTES LES AIGUILLES DE PRODUIT PARTAGENT LEURS DRAPEAUX (`-l -I -F -w`, sensible a la
  // casse) : elles tiennent donc dans UN SEUL `git grep` par lot, avec autant de `-e`. On paie
  // une passe, pas |P|. Le prix de ce groupage est que `-l` ne dit pas QUELLE aiguille a mordu :
  // la passe groupee sert de FILTRE, et l'aiguille n'est identifiee que sur les couples
  // (revision, fichier) qui ont mordu — c'est-a-dire presque jamais, puisque le cas nominal
  // d'une porte est de ne rien trouver. Le contrat `findings[]` est inchange.
  // TF-0982 — chaque aiguille porte la BORNE de la clé dont elle vient. Deux clés qui partagent une
  // même forme déclarée gardent la borne la PLUS ANCIENNE : l'aiguille est interdite dès la
  // première inscription, et retenir la plus récente exempterait davantage — la mauvaise direction.
  // Une clé SANS borne impose l'absence de borne à ses aiguilles : rien n'exempte par défaut.
  const borneDAiguille = new Map();
  const aiguilles = [];
  // TF-3539 : les noms publics qui contiennent une aiguille, relevés une fois ; `git grep` reste le filtre, l'identification se fait sur le texte abrité.
  const abrisDAiguille = new Map();
  const sansAbris = (texte, a) => { if (!abrisDAiguille.has(a)) abrisDAiguille.set(a, abrisDe([a])); return sansPublics(texte, abrisDAiguille.get(a)); };
  for (const pr of P) for (const a of (pr.formes || [pr.cle])) {
    if (!aiguilles.includes(a)) { aiguilles.push(a); borneDAiguille.set(a, pr.depuis); continue; }
    const prec = borneDAiguille.get(a);
    if (!pr.depuis || !prec) borneDAiguille.set(a, null);
    else borneDAiguille.set(a, bornePlusStricte(pr.depuis, prec));
  }
  if (aiguilles.length) {
    // TF-1448 : par blobs uniques quand la voie le permet — la passe groupée parcourt l'arbre
    // synthétique, et chaque blob porteur est lu UNE fois (un seul `git cat-file --batch`) au lieu
    // d'un `git show` par couple (révision, fichier). L'aiguille s'identifie par la même expression.
    let parBlobs = false;
    if (voie.unique) {
      const touchesP = grepSynthetique(repo, voie.synth, ['-w'], aiguilles, null);
      const contenus = touchesP ? lireObjets(repo, [...touchesP]) : null;
      if (touchesP && contenus) {
        const parBlob = new Map();
        for (const oid of touchesP) {
          const o = contenus.get(oid);
          const texte = o ? o.contenu.toString('utf8') : '';
          parBlob.set(oid, aiguilles.filter((a) => litteralProduit(a).test(sansAbris(texte, a))));
        }
        const occ = occurrencesDe(voie.inv, touchesP);
        for (const rev of revs) for (const [rel, oid] of occ(rev)) {
          // Déjà dit par C5 sur l'arbre courant : ne pas compter deux fois le même fichier.
          if (suivis.includes(rel) && findings.some((f) => f.regle === 'C5' && f.where.startsWith(rel + ':'))) continue;
          for (const a of parBlob.get(oid)) {
            const borne = borneDAiguille.get(a) || null;
            const dOcc = dateDeRev.get(rev) || null;
            const sev = sevHisto(borne, dOcc);
            findings.push({
              sev, regle: 'C5',
              msg: `nom de produit interdit « ${a} » dans le CONTENU d'un fichier de l'historique`
                + (sev === 'anteriorite' ? ditAnteriorite(borne, dOcc) : ''),
              where: `${rev.slice(0, 12)}:${rel}`,
            });
          }
        }
        parBlobs = true;
      } else voieC5 = "C5 (contenu de l'historique) jouée par révision : `git grep` ou `git cat-file` n'a pas jugé l'arbre synthétique";
    }
    if (!parBlobs) {
    const eGroupe = [];
    for (const a of aiguilles) eGroupe.push('-e', a);
    for (const lot of lots(revs, 150)) {
      // `-z` (TF-1448) : sans lui, un chemin non ASCII revient cité en style C, et le couple se perd.
      const r = git(repo, 'grep', '-l', '-z', '-I', '-F', '-w', ...eGroupe, ...lot);
      for (const ligne of (r.stdout || '').split('\0').filter(Boolean)) {
        const [rev, ...reste] = ligne.split(':');
        const rel = reste.join(':');
        // Déjà dit par C5 sur l'arbre courant : ne pas compter deux fois le même fichier.
        if (suivis.includes(rel) && findings.some((f) => f.regle === 'C5' && f.where.startsWith(rel + ':'))) continue;
        // QUELLE aiguille ? Le blob est relu UNE fois, ici seulement — sur un couple qui a
        // deja morde. Le constat nomme l'aiguille, comme tous les autres constats C5.
        const blob = git(repo, 'show', `${rev}:${rel}`).stdout || '';
        for (const a of aiguilles) {
          if (!litteralProduit(a).test(sansAbris(blob, a))) continue;
          const borne = borneDAiguille.get(a) || null;
          const dOcc = dateDeRev.get(rev) || null;
          const sev = sevHisto(borne, dOcc);
          findings.push({
            sev, regle: 'C5',
            msg: `nom de produit interdit « ${a} » dans le CONTENU d'un fichier de l'historique`
              + (sev === 'anteriorite' ? ditAnteriorite(borne, dOcc) : ''),
            where: `${rev.slice(0, 12)}:${rel}`,
          });
        }
      }
    }
    }
  }
} finally { nettoyer(); }

// LA PISTE RETENUE SE NOMME, TOUJOURS (TF-0887). Depuis que la porte sait chercher toute seule
// dans le canal confidentiel, un lecteur ne peut plus déduire du seul verdict QUELLE table a été
// lue — la table du canal, un ancien fichier libre, ou celle d'un banc jetable. Une porte qui
// mesure sans dire sur quoi rend un verdict qu'on ne peut ni reproduire ni contester.
const nj = NON_JUGE.concat(['table lue (référentiel des noms interdits) : ' + refPath + ' (' + T.length + ' terme(s))']);
// TF-1555 — une histoire restreinte se DIT, avec ce qu'elle laisse : le passé déjà publié.
if (REVS !== null) nj.push('HISTOIRE RESTREINTE (--revs, TF-1555) : ' + revCount + ' révision(s) jugée(s) en C3, C4 et C5 d’histoire — '
  + 'celles que l’envoi ajoute (' + REVS.join(' ').slice(0, 300) + '). Le passé déjà publié n’est PAS rejugé : un terme '
  + 'inscrit depuis sa publication s’y cherche par un run de la porte sans --revs, jamais par le hameçon. L’arbre des '
  + 'révisions envoyées (C1, C2) reste jugé entier. Les références distantes locales datent du dernier `git fetch` : plus vieilles, elles '
  + 'font juger PLUS de révisions, jamais moins.');
// TF-1953 — L'ARBRE JUGÉ SE DIT, avec ce qu'il ne regarde pas : une porte qui juge le disque et une porte
// qui juge l'envoi ne répondent pas à la même question, et le verdict ne les distinguait pas.
nj.push(arbreInfo.source === 'revisions'
  ? 'ARBRE JUGÉ (TF-1953) : celui des ' + arbreInfo.tetes.length + ' révision(s) envoyée(s) (' + arbreInfo.tetes.map((t) => t.slice(0, 12)).join(', ')
    + '), ' + arbreInfo.fichiers + ' chemin(s), lu dans les objets de git — le DISQUE n’est PAS lu : une modification non enregistrée '
    + 'n’est pas jugée (elle ne part pas), et un nom enregistré puis effacé du disque seulement l’est encore'
    + (arbreInfo.illisibles ? ' · ' + arbreInfo.illisibles + ' objet(s) ILLISIBLE(S), non jugé(s)' : '')
  : 'ARBRE JUGÉ (TF-1953) : le DISQUE (`git ls-files` puis lecture des fichiers), ' + arbreInfo.fichiers + ' chemin(s) — hors `--revs`, une '
    + 'modification non enregistrée est jugée comme si elle partait ; sous `--revs` (le pre-push) l’arbre jugé est celui des révisions envoyées'
    + (arbreInfo.illisibles ? ' · ' + arbreInfo.illisibles + ' fichier(s) ILLISIBLE(S), non jugé(s)' : ''));
// C5 parle TOUJOURS : jouée, elle dit sur quoi ; non jouée, elle dit pourquoi. Un angle muet se lit
// comme un angle vert, et c'est précisément l'état dans lequel la porte a laissé passer trois
// mentions d'un nom de produit le 05/09.
// LE COÛT DE C4 SE DÉCLARE, CHIFFRÉ (TF-0958, 08/09/2026). Un gate bloquant qui coûte deux à
// quatre minutes se contourne au premier `--no-verify`, et cette option est documentée dans le
// hameçon lui-même : la lenteur d'une porte est un défaut de sécurité, pas d'ergonomie. Le coût
// se surveille donc au verdict, pas dans la mémoire de qui l'a mesuré une fois.
// MESURE DU 08/09 SUR LE PLUS GROS DÉPÔT DU PARC — le dépôt du pilot, 909 révisions et 1 371
// fichiers suivis, avec les tables RÉELLES du canal (10 termes clients, 65 clés de produits),
// protocole séquentiel, deux passes : 330,9 s puis 295,5 s AVANT le groupage de C4 (70
// invocations `git grep`), à comparer aux 21 que le groupage laisse. Un jeu d'essai de 4 termes
// rendait 81 s et 99 s sur le même dépôt : le temps croît avec la TABLE, et c'est la table qui
// grossit.
// TF-1448 — LA VOIE JOUÉE SE DIT, et son coût avec elle : par blobs uniques, combien de blobs pour
// combien de révisions ; par révision, pourquoi (un attribut `diff`, un objet manquant, un échec).
// La phrase de TF-0958 reste la même dans les deux voies : c'est elle que surveille la recette.
const parBlobsUniques = voie && voie.unique;
nj.push('coût de C4 sur cet artefact : ' + passesC4 + ' passe(s) `git grep` groupée(s) pour '
  + T.length + ' terme(s) du référentiel (' + affinagesC4 + " relecture(s) d'identification fine "
  + (parBlobsUniques ? 'sur les seuls blobs qui ont mordu' : 'sur les seuls couples révision/fichier qui ont mordu')
  + ') — une passe par TERME et par lot en aurait coûté ' + (T.length * lotsC4) + '. '
  + (parBlobsUniques
    ? 'Joué par la voie par blobs uniques (TF-1448) : ' + voie.blobs + ' blob(s) unique(s) jugé(s) une '
      + 'fois chacun, sur un arbre synthétique, pour ' + revCount + ' révision(s) et ' + voie.chemins
      + ' chemin(s) de l’histoire ; chaque blob porteur est rapporté à chaque révision et à chaque '
      + 'chemin où il vit, sous la borne de date de cette révision ; aucun attribut `diff` ne touche '
      + 'un chemin de l’histoire, le verdict de `git grep -I` n’y dépend donc que du contenu'
      + (voieC5 ? ' ; ' + voieC5 : '') + '. '
    : (voie ? 'Joué par la ' + voie.motif + '. ' : ''))
  + 'Temps mesuré le 08/09 sur le plus gros dépôt du parc (909 révisions, 1 371 fichiers suivis, '
  + 'tables réelles) : 330,9 s et 295,5 s AVANT ce groupage ; le 28/09, sur un clone du même dépôt '
  + '(1 080 révisions, tables jetables de même taille) : 438,9 s par révision, 23,2 s par blobs uniques');
nj.push(prodMotif || ('table lue (pseudonymes de produits) : ' + prodPath
  + ' — table des produits employée (' + P.length
  + ' nom(s) de produit jugé(s) par C5, ' + prodIgnorees + ' clé(s) de CHEMIN ignorée(s) — un chemin '
  + "de disque n'est pas un nom)"));
// TF-3539 — LA LISTE DES NOMS PUBLICS SE DIT, TOUJOURS : sa source, son compte, et chaque terme qu'elle abrite avec les noms publics qui le contiennent.
// Un angle réduit en silence se lirait comme vert (même doctrine que l'exemption TF-2340 ci-dessous).
if (P.length) nj.push('NOMS PUBLICS DÉCLARÉS (TF-3539) : ' + PUBLICS.length + ' nom(s) lu(s) — ' + publicsSource + '. '
  + (prodAbrites.length
    ? 'C5 : exemption TF-3539 — ' + prodAbrites.map((p) => '« ' + p.cle + ' » n’est pas cherché à l’intérieur de ' + p.abris.map((a) => '« ' + a.nom + ' »').join(', ')).join(' ; ')
      + '. Partout ailleurs, y compris sur la même ligne, ces termes restent refusés.'
    : 'Aucun terme de la table n’est contenu dans un nom public déclaré : C5 cherche chaque terme partout.'));
if (prodExemptes.length && P.length) nj.push('C5 : exemption TF-2340 — « ' + prodExemptes.join(' », « ')
  + " » est le nom du dépôt jugé : ce terme de la table n'est pas cherché dans les fichiers, les noms "
  + "de fichiers et les messages de ce dépôt (il reste jugé dans tout autre dépôt)");
// TF-0825 (05/09, garde-fou n° 1) — LA PORTÉE « FICHIERS SUIVIS PAR GIT » EST UNE PROPRIÉTÉ,
// PAS UNE LIMITE SUBIE, et elle se DÉCLARE comme telle. Elle était déjà tenue et déjà au
// non_juge, mais énoncée comme un manque. Pour les termes COURTS elle devient ce qui rend
// l'angle exploitable : mesure du 05/09 sur une forge — la même séquence de trois lettres rend
// 3 occurrences sur les fichiers suivis (la mesure exacte) et 212 sur l'arbre de travail, dont
// 209 dans `.venv/` où ces lettres sont un acronyme d'informatique. La portée absorbe donc seule
// tout le bruit — MAIS c'est une propriété du DÉPÔT, pas de la règle : un `vendor/` SUIVI
// suffirait à faire rendre des dizaines de constats faux, et c'est là que les FORMES BORNÉES
// (voir `formesDeclarees`) prennent le relais. Le dire est ce qui permet de le vérifier.
if (P.length) nj.push('PORTÉE ASSUMÉE de C5 sur l’arbre courant : les fichiers SUIVIS par git, '
  + 'et eux seuls (`git ls-files`). Ce n’est pas une limite subie : pour un nom de produit COURT '
  + '— souvent trois majuscules, motif fréquent dans du code tiers — c’est la propriété qui rend '
  + 'l’angle exploitable. Mesure du 05/09 : 3 occurrences sur les fichiers suivis contre 212 sur '
  + 'l’arbre de travail, dont 209 dans des paquets installés. ATTENTION : c’est une propriété du '
  + 'DÉPÔT, pas de la règle — un `vendor/` SUIVI ramènerait le bruit. Le remède est alors la '
  + 'FORME BORNÉE déclarée dans la table (`"formes": ["<nom>-FR", "<nom>.FR"]`), qui remplace la '
  + 'sous-chaîne nue, jamais le retrait du terme, qui éteindrait l’angle.');
if (P.length) nj.push('C5 balaie les QUATRE angles depuis le 08/09 (TF-0828) : contenus et noms '
  + 'des fichiers SUIVIS de l’arbre courant, messages de commit de tout l’historique, et — c’est '
  + "l'angle ajouté — CONTENUS et NOMS des fichiers de tout l'historique, y compris ceux RETIRÉS "
  + "de l'arbre. LIMITE QUI SUBSISTE, et elle est bornée : dans l'HISTORIQUE, seules la graphie "
  + 'LITTÉRALE de la clé (ou ses `formes` déclarées) sont cherchées, par `git grep -l -I -F -w` ; '
  + 'les VARIANTES de graphie ne le sont pas. Motif : le lookbehind `(?<![A-Za-z0-9])` de la '
  + "graphie littérale n'est pas exprimable en ERE, et le traduire à la main serait la copie "
  + "maison d'une frontière de mot que la règle R3 interdit (l'outil qui fait foi, jamais une "
  + 'copie maison) — c’est le défaut de cohérence entre angles déjà payé le 27/08 sur `-w` et '
  + '`-I`. Un nom de produit vivant dans un blob ancien SOUS UNE VARIANTE DE GRAPHIE seulement '
  + "n'est donc pas vu : limite mesurée et déclarée, pas un oubli.");
// TF-0982 — LA BORNE DE DATE SE DÉCLARE, ET LE PASSIF SE COMPTE.
//
// Trois choses doivent tenir dans le verdict, sinon la borne devient une amnistie silencieuse :
// COMBIEN de termes portent une date (une table à moitié datée juge à moitié sans borne),
// COMBIEN d'occurrences ont été déclarées antériorités (le passif, qui doit rester visible même
// quand il ne bloque plus), et SUR QUELS termes (un passif anonyme ne se traite pas).
const bloquants = findings.filter((f) => f.sev === 'bloquant');
const anteriorites = findings.filter((f) => f.sev === 'anteriorite');
const bornesT = T.filter((t) => t.depuis).length;
const bornesP = P.filter((p) => p.depuis).length;
nj.push('BORNE DE DATE (TF-0982) : une occurrence de l’HISTOIRE antérieure à la date d’inscription '
  + 'de son terme est déclarée ANTÉRIORITÉ — nommée, comptée, NON bloquante. L’ARBRE COURANT et les '
  + 'MESSAGES DE COMMIT sont jugés SANS borne : ils se corrigent par une édition. Un terme SANS date '
  + 'au bloc `depuis` est jugé SANS borne — l’absence de date ne vaut jamais exemption. Termes datés : '
  + bornesT + '/' + T.length + ' au référentiel des clients'
  + (P.length ? ', ' + bornesP + '/' + P.length + ' à la table des produits' : '')
  + '. La date d’une occurrence est celle d’AUTEUR de sa révision (une réécriture d’historique remet '
  + 'les dates de validation à zéro, et borner sur elles rendrait tout postérieur).');
if (anteriorites.length) {
  const parTerme = new Map();
  for (const f of anteriorites) {
    const m = (f.msg.match(/« (.+?) »/) || [])[1] || '(terme non nommé)';
    parTerme.set(m, (parTerme.get(m) || 0) + 1);
  }
  const detail = [...parTerme.entries()].sort((a, b) => b[1] - a[1])
    .map(([m, n]) => `« ${m} » ×${n}`).join(' · ');
  nj.push('PASSIF D’ANTÉRIORITÉ : ' + anteriorites.length + ' occurrence(s) de l’historique '
    + 'antérieure(s) à l’inscription de leur terme — non bloquantes, et comptées ICI pour qu’un '
    + 'passif qui grossit reste visible au lieu de disparaître. Par terme : ' + detail
    + '. Ce passif ne se solde que par une réécriture d’historique — geste humain, jamais un hameçon.');
} else nj.push('PASSIF D’ANTÉRIORITÉ : aucune occurrence de l’historique n’a été déclarée antérieure '
  + 'à l’inscription de son terme.');

if (bloquants.length) {
  // Une sortie qui déroulerait 648 occurrences ne se lit pas : on borne, ET ON DIT qu'on borne —
  // un plafond silencieux se lit comme « tout est là », ce qui est le contraire d'un contrôle.
  const montres = bloquants.slice(0, PLAFOND);
  if (bloquants.length > montres.length) nj.push(`${bloquants.length} constat(s) BLOQUANT(S) au total, ${montres.length} listés ici — sortie bornée, le reste existe (champs total/rendus/bornee ; FORGE_PORTE_PLAFOND=tout pour tout lister)`);
  // Les antériorités suivent les bloquants, bornées à leur tour : elles ne doivent ni noyer les
  // constats qui refusent la publication, ni disparaître de la sortie.
  const anterMontrees = anteriorites.slice(0, PLAFOND_ANTERIORITES);
  if (anteriorites.length > anterMontrees.length) nj.push(`${anteriorites.length} antériorité(s) au total, ${anterMontrees.length} listée(s) ici — sortie bornée, le reste existe`);
  out('FAIL', montres.concat(anterMontrees), nj, 1, cible, {
    total: bloquants.length + anteriorites.length,
    detail: { bloquants: { total: bloquants.length, rendus: montres.length },
              anteriorites: { total: anteriorites.length, rendus: anterMontrees.length } } });
}
out('PASS', [{ sev: 'info', regle: P.length ? 'C1-C5' : 'C1-C4',
  msg: `aucun des ${T.length} terme(s) du référentiel`
    + (P.length ? `, ni des ${P.length} nom(s) de produit de la table,` : ' (C5 non jouée)')
    + ' dans les contenus, les noms de fichiers ni les messages de commit'
    + (anteriorites.length ? ` — hors ${anteriorites.length} antériorité(s) de l'historique, déclarée(s) et non bloquante(s)` : ''),
  where: path.basename(cible) }].concat(anteriorites.slice(0, PLAFOND_ANTERIORITES)), nj, 0, cible, {
  total: 1 + anteriorites.length,
  detail: { bloquants: { total: 0, rendus: 0 },
            anteriorites: { total: anteriorites.length, rendus: Math.min(anteriorites.length, PLAFOND_ANTERIORITES) } } });

// NOTE, ET ELLE EST LA MEILLEURE PREUVE QUE CET ORACLE JUGE : sa PREMIÈRE exécution sur le dépôt
// qui le porte a rendu FAIL — sur CE fichier, ligne 94, où un commentaire illustrait la règle de
// casse avec un VRAI nom de client. L'auteur du contrôle avait réintroduit la fuite dans le
// contrôle lui-même, en une phrase, sans y penser. Les exemples de ce fichier sont donc tous
// inventés, et c'est une règle, pas une préférence.
