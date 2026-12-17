#!/usr/bin/env node
/**
 * mesurer-fidelite.mjs — mesure la FIDÉLITÉ d'un transcript à une référence annotée à l'écoute (T30, revue du Trio du 15/12/2026).
 *
 * Le contrôle de transcription du lanceur (agent-tiers.mjs, geste transcrire) et celui de l'assemblage (assembler.py) jugent la STRUCTURE :
 * tours, horodatages, couverture. Aucun ne juge si le texte dit ce qui a été dit. Ce script le mesure, contre une référence qu'un humain
 * a annotée en écoutant l'enregistrement (format : references/corpus-transcription/README.md). Le corpus réel n'est pas constitué :
 * il demande des enregistrements autorisés et une annotation à l'écoute. Un corpus synthétique, lu par les voix de Windows et donc exact
 * sans écoute, a servi le 16/12/2026 à comparer les efforts high et medium (même README) ; la recette exerce ce script sur des textes fictifs.
 *
 * Usage :
 *   node mesurer-fidelite.mjs --hypothese <transcript.json | transcript.md> --reference <reference.json> [--fenetre-frontiere-s 15] [--sortie <res.json>]
 *   --hypothese : le JSON du geste transcrire ({"tours":[{"t","locuteur","texte"}]}) ou le Markdown assemblé par assembler.py
 *     (lignes « **[HH:MM:SS] Locuteur** — texte »). Les repères d'un JSON de tranche partent du début de la tranche : la référence doit
 *     être celle de la même tranche ; ceux du Markdown partent du début de l'enregistrement.
 *   --reference : {"tours":[{"t","locuteur","texte"}], "silences":[{"debut","fin"}], "frontieres":["MM:SS"]}, repères de l'interface 8
 *     (M:SS, MM:SS, H:MM:SS, fraction ignorée).
 * Mesures (aucun seuil n'est posé : c'est une mesure, pas un verdict) :
 *   mots       taux d'erreur de mots (distance de Levenshtein par mots sur tout le texte, minuscules, sans ponctuation) : substitutions,
 *              omissions (mots de la référence absents), insertions (mots ajoutés), wer = (S + O + I) / mots de la référence.
 *   mots_hors_nombres  le même taux, chiffres et mots de nombre retirés des deux côtés : « dix-sept mai » et « 17 mai » ne diffèrent plus.
 *   valeurs    (T17, revue 20261217a) fidélité des montants, dates, pourcentages, durées et nombres : chiffres et lettres sont ramenés à une forme
 *              canonique (« 5000 eur », « 17 mai », « 5 % »), puis les deux suites sont comparées comme des mots : substitutions, omissions, insertions,
 *              erreurs, taux (erreurs / valeurs de la référence), le détail par catégorie et la liste des écarts. « 5 000 euros » contre « 50 000 euros »
 *              compte 1 erreur ici et aucune dans mots_hors_nombres. Rendue à côté des deux taux de mots, qu'elle ne modifie pas.
 *   tours      tours de la référence alignés à un tour du transcript (ordre conservé, similarité de mots d'au moins 0,3), tours omis
 *              (sans équivalent) et tours inventés (du transcript sans équivalent).
 *   locuteurs  erreurs de locuteur sur les tours alignés. Les étiquettes « Locuteur N » ne valent que dans une tranche : chaque étiquette du
 *              transcript est donc rapprochée de l'étiquette de la référence qu'elle rencontre le plus souvent ; le taux est un MINORANT
 *              de l'erreur réelle (le rapprochement est celui qui l'arrange).
 *   reperes    écart de repère, en secondes, sur les tours alignés : moyen, médian, maximal, nombre au-delà de 5 s.
 *   silences   tours du transcript qui COMMENCENT dans un silence annoté de la référence (parole inventée sur un silence).
 *   frontieres tours de la référence qui commencent à moins de --fenetre-frontiere-s d'une frontière de tranche annotée : combien, et
 *              combien sont omis (la parole coupée à la frontière).
 * Limites dites : un tour scindé ou fusionné par le transcripteur compte une omission et une insertion ; l'alignement lit les mots, non
 *   le son ; une référence trop longue (plus de 50 millions de cellules de calcul) se découpe en passages.
 * Sortie : JSON {verdict "MESURE", mots, tours, locuteurs, reperes, silences, frontieres, limites}. Exit : 0 mesuré · 2 usage ou format.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const OPTIONS = ["--hypothese", "--reference", "--fenetre-frontiere-s", "--sortie"];
const valeur = (n) => { const i = args.indexOf(n); return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const sortieJson = valeur("--sortie");
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste: "mesurer-fidelite", ...corps }, null, 1) + "\n";
  if (sortieJson) writeFileSync(sortieJson, s);
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message) => fin("REFUS", { message }, 2);
for (let i = 0; i < args.length; i++) {
  if (!OPTIONS.includes(args[i])) refus(args[i].startsWith("--") ? `option inconnue : ${args[i]}` : `argument isolé n° ${i + 1} : aucune option ne l'attend`);
  if (i + 1 >= args.length || args[i + 1].startsWith("--")) refus(`${args[i]} attend une valeur`);
  i++;
}
const fichierH = valeur("--hypothese"), fichierR = valeur("--reference");
if (!fichierH || !existsSync(fichierH)) refus("--hypothese attendu : le transcript à mesurer (JSON du geste ou Markdown assemblé)");
if (!fichierR || !existsSync(fichierR)) refus("--reference attendu : la référence annotée (JSON, format de references/corpus-transcription/README.md)");
const fenetre = valeur("--fenetre-frontiere-s") === null ? 15 : Number(valeur("--fenetre-frontiere-s"));
if (!(fenetre >= 0 && fenetre <= 120)) refus("--fenetre-frontiere-s : entre 0 et 120 secondes (défaut 15)");

// Les repères : l'interface 8 (M:SS, MM:SS, H:MM:SS, fraction .mmm ou ,mmm ignorée, plage a-b dont seul le début compte).
const REPERE = /^(?:(\d{1,2}):([0-5]\d):([0-5]\d)|(\d{1,2}):([0-5]\d))(?:[.,]\d{3})?$/;
function secondes(t) {
  if (typeof t !== "string") return null;
  const morceaux = t.trim().split(/\s*[-–]\s*/);
  if (morceaux.length > 2) return null;
  const lus = morceaux.map((m) => REPERE.exec(m));
  if (lus.some((m) => !m)) return null;
  const m = lus[0];
  return m[1] !== undefined ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[4] * 60 + +m[5];
}
const tourValide = (x) => x && typeof x === "object" && typeof x.texte === "string" && x.texte.trim() !== "" && typeof x.locuteur === "string" && x.locuteur.trim() !== "";

function lireJson(f, role) {
  try { return JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, "")); } catch { return refus(`${role} : le fichier n'est pas un JSON lisible`); }
}
/** Les tours d'un transcript : JSON du geste ou Markdown assemblé. Un tour sans texte ou sans locuteur n'est pas compté ; on dit combien. */
function lireTranscript(f) {
  if (/\.md$/i.test(f)) {
    const tours = [];
    for (const ligne of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = /^\*\*\[(\d{1,2}:\d{2}:\d{2})\] (.+?)\*\* — (.*)$/.exec(ligne);
      if (m) tours.push({ t: m[1], locuteur: m[2], texte: m[3] });
    }
    return { tours, ecartes: 0 };
  }
  const j = lireJson(f, "--hypothese");
  if (!j || !Array.isArray(j.tours)) refus("--hypothese : un JSON {\"tours\":[...]} ou un Markdown assemblé était attendu");
  const tours = j.tours.filter(tourValide);
  return { tours, ecartes: j.tours.length - tours.length };
}

const jr = lireJson(fichierR, "--reference");
if (!jr || !Array.isArray(jr.tours) || !jr.tours.length) refus("--reference : un JSON {\"tours\":[...]} non vide était attendu");
const ref = jr.tours.filter(tourValide).map((x) => ({ ...x, s: secondes(x.t) }));
if (ref.length !== jr.tours.length || ref.some((x) => x.s === null)) refus("--reference : chaque tour porte un texte, un locuteur et un repère lisible (M:SS, MM:SS ou H:MM:SS)");
const lu = lireTranscript(fichierH);
const hyp = lu.tours.map((x) => ({ ...x, s: secondes(x.t) }));
const plage = (liste, role) => liste.map((p) => { const a = secondes(p && p.debut), b = secondes(p && p.fin); if (a === null || b === null || b < a) refus(`--reference : ${role} illisible`); return [a, b]; });
const silences = plage(jr.silences || [], "un silence (debut, fin)");
const frontieres = (jr.frontieres || []).map((f) => { const s = secondes(f); if (s === null) refus("--reference : une frontière est illisible"); return s; });

// Les mots : minuscules, lettres et chiffres seulement (l'apostrophe sépare : « l'équipe » = « l » « équipe », des deux côtés).
const mots = (texte) => (texte.toLowerCase().normalize("NFC").match(/[\p{L}\p{N}]+/gu) || []);
for (const x of [...ref, ...hyp]) x.mots = mots(x.texte);

/** Distance de Levenshtein par mots, décomposée en substitutions, omissions (mots de a absents de b) et insertions, par retour arrière.
 *  `avecOps` (T17) y ajoute la liste ordonnée des opérations, avec les rangs de a et de b : les compteurs rendus ne changent pas. */
function levenshtein(a, b, avecOps = false) {
  const n = a.length, m = b.length;
  if (n * m > 50_000_000) refus("--reference : plus de 50 millions de cellules de calcul ; la découper en passages");
  const largeur = m + 1;
  const trace = new Uint8Array((n + 1) * largeur);   // 1 correspondance ou substitution, 2 omission, 3 insertion
  let precedent = new Uint32Array(largeur), courant = new Uint32Array(largeur);
  for (let j = 1; j <= m; j++) { precedent[j] = j; trace[j] = 3; }
  for (let i = 1; i <= n; i++) {
    courant[0] = i; trace[i * largeur] = 2;
    for (let j = 1; j <= m; j++) {
      const sub = precedent[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), omis = precedent[j] + 1, ins = courant[j - 1] + 1;
      if (sub <= omis && sub <= ins) { courant[j] = sub; trace[i * largeur + j] = 1; }
      else if (omis <= ins) { courant[j] = omis; trace[i * largeur + j] = 2; }
      else { courant[j] = ins; trace[i * largeur + j] = 3; }
    }
    [precedent, courant] = [courant, precedent];
  }
  let i = n, j = m, substitutions = 0, omissions = 0, insertions = 0;
  const ops = [];
  while (i > 0 || j > 0) {
    const pas = trace[i * largeur + j];
    if (pas === 1) { if (a[i - 1] !== b[j - 1]) { substitutions++; ops.push({ type: "substitution", i: i - 1, j: j - 1 }); } i--; j--; }
    else if (pas === 2) { omissions++; ops.push({ type: "omission", i: i - 1 }); i--; }
    else { insertions++; ops.push({ type: "insertion", j: j - 1 }); j--; }
  }
  return { substitutions, omissions, insertions, ...(avecOps ? { ops: ops.reverse() } : {}) };
}

// Alignement des tours : monotone, à poids (F1 des sacs de mots), un tour de la référence pour un tour du transcript au plus.
function similarite(a, b) {
  if (!a.length || !b.length) return 0;
  const compte = new Map();
  for (const w of a) compte.set(w, (compte.get(w) || 0) + 1);
  let communs = 0;
  for (const w of b) { const c = compte.get(w) || 0; if (c > 0) { communs++; compte.set(w, c - 1); } }
  return communs === 0 ? 0 : (2 * communs) / (a.length + b.length);
}
const SEUIL = 0.3;
function aligner(r, h) {
  const n = r.length, m = h.length, largeur = m + 1;
  const poids = new Float32Array((n + 1) * largeur), chemin = new Uint8Array((n + 1) * largeur);   // 1 apparier, 2 sauter la référence, 3 sauter le transcript
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const w = similarite(r[i - 1].mots, h[j - 1].mots);
      let meilleur = poids[(i - 1) * largeur + j], pas = 2;
      if (poids[i * largeur + j - 1] > meilleur) { meilleur = poids[i * largeur + j - 1]; pas = 3; }
      if (w >= SEUIL && poids[(i - 1) * largeur + j - 1] + w > meilleur) { meilleur = poids[(i - 1) * largeur + j - 1] + w; pas = 1; }
      poids[i * largeur + j] = meilleur; chemin[i * largeur + j] = pas;
    }
  }
  const paires = [];
  for (let i = n, j = m; i > 0 && j > 0;) {
    const pas = chemin[i * largeur + j];
    if (pas === 1) { paires.push([i - 1, j - 1]); i--; j--; } else if (pas === 2) i--; else j--;
  }
  return paires.reverse();
}

const tauxArrondi = (x) => Math.round(x * 10000) / 10000;
const motsRef = ref.flatMap((x) => x.mots), motsHyp = hyp.flatMap((x) => x.mots);
const lev = levenshtein(motsRef, motsHyp);
// Banc A1 du 16/12/2026 : la voix dit « dix-sept mai », le transcripteur écrit « 17 mai » ; le taux brut compte cette graphie comme
// 3 erreurs, et les nombres y pesaient 8 points sur 9. Le taux hors nombres retire des deux côtés les mots qui portent un chiffre et les
// mots de nombre (« un » et « une » restent : ce sont aussi des articles), puis refait la distance. Reste compté : « pour » de « pour cent »
// écrit « % », « euros » écrit « € ».
const MOTS_NOMBRE = new Set("zéro deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt vingts trente quarante cinquante soixante cent cents mille million millions milliard milliards virgule".split(" "));
const horsNombres = (liste) => liste.filter((w) => !/\p{N}/u.test(w) && !MOTS_NOMBRE.has(w));
const refHN = horsNombres(motsRef), hypHN = horsNombres(motsHyp);
const levHN = levenshtein(refHN, hypHN);

// T17 (revue 20261217a) : le taux hors nombres retire les nombres des deux côtés, donc « 5 000 euros » et « 50 000 euros » y sont identiques, alors que
// c'est l'erreur qui coûte le plus dans un compte rendu de réunion. Cette mesure LIT les valeurs (montants, dates, pourcentages, durées, nombres), chiffres
// ou lettres, les ramène à une forme canonique (« 5000 eur », « 17 mai », « 5 % ») et compare les deux suites ; elle se rend à côté des deux taux de mots,
// qu'elle ne modifie pas. Un nombre en lettres se lit par règles (dix-sept, quatre-vingt-dix-sept, deux cent quarante-sept mille, deux virgule cinq millions) ;
// « un » et « une » ne comptent que devant une unité ou une échelle (« un an », « un million »). Un nombre sans unité reste un nombre.
const ATOMES = new Map(Object.entries({ "zéro": 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, octante: 80, huitante: 80, nonante: 90 }));
const ECHELLES = new Map(Object.entries({ mille: 1e3, million: 1e6, millions: 1e6, milliard: 1e9, milliards: 1e9 }));
const MOIS = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" ");
const UNITES = new Map();
const unite = (cle, categorie, formes) => { for (const f of formes.split(" ")) UNITES.set(f, [cle, categorie]); };
unite("eur", "montants", "euro euros € eur"); unite("usd", "montants", "dollar dollars $ usd"); unite("gbp", "montants", "livre livres £");
unite("%", "pourcentages", "%");
unite("jour", "durees", "jour jours"); unite("semaine", "durees", "semaine semaines"); unite("mois", "durees", "mois"); unite("an", "durees", "an ans année années");
unite("heure", "durees", "heure heures"); unite("minute", "durees", "minute minutes"); unite("seconde", "durees", "seconde secondes");
unite("personne", "nombres", "personne personnes"); unite("utilisateur", "nombres", "utilisateur utilisateurs"); unite("licence", "nombres", "licence licences");
unite("site", "nombres", "site sites"); unite("poste", "nombres", "poste postes"); unite("ko", "nombres", "ko"); unite("mo", "nombres", "mo"); unite("go", "nombres", "go");
unite("km", "nombres", "km"); unite("kg", "nombres", "kg");
for (const m of MOIS) UNITES.set(m, [m, "dates"]);
const CATEGORIES = ["montants", "pourcentages", "dates", "durees", "nombres"];
// Un jeton : un nombre en chiffres (« 5 000 », « 1 500,50 », « 5.000 », « 2,5 », « 2026 »), un mot, un signe d'unité, ou une ponctuation qui coupe un nombre.
const JETON = /\d{1,3}(?:[   .]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|\p{L}+|[%€$£.,;:!?()]/gu;
const nombreChiffres = (s) => {
  const nu = s.replace(/[   ]/g, "");
  return Number((/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(nu) ? nu.replace(/\./g, "") : nu).replace(",", "."));
};
/** Ajoute le mot `v` à la partie `courant` d'un nombre en lettres si le français le permet (quatre-vingt, dix-sept, soixante et onze) ; sinon null. */
function ajouterAtome(courant, v) {
  const r = courant % 100;
  if (v === 0) return null;
  if (v === 20 && r === 4 && courant < 10) return courant + 76;
  if (v < 10) return r === 0 || (r >= 10 && r % 10 === 0) ? courant + v : null;
  if (v <= 16) return r === 0 || r === 60 || r === 80 ? courant + v : null;
  return r === 0 ? courant + v : null;
}
/** Lit un nombre en lettres à partir du jeton i : { valeur, suivant }, ou null. `sansEchelle` : s'arrête avant mille, million, milliard (partie décimale). */
function nombreLettres(jetons, i, sansEchelle = false) {
  let total = 0, courant = 0, echelle = Infinity, fin = i, pris = 0;
  for (let j = i; j < jetons.length; j++) {
    const w = jetons[j];
    if (w === "et" && pris && ATOMES.has(jetons[j + 1])) continue;
    if (ATOMES.has(w)) {
      const n = ajouterAtome(courant, ATOMES.get(w));
      if (n === null) break;
      courant = n;
    } else if (w === "cent" || w === "cents") {
      if (courant >= 10) break;
      courant = (courant || 1) * 100;
    } else if (ECHELLES.has(w) && !sansEchelle) {
      const m = ECHELLES.get(w);
      if (m >= echelle) break;
      total += (courant || 1) * m; courant = 0; echelle = m;
    } else break;
    fin = j + 1; pris++;
  }
  return pris ? { valeur: total + courant, suivant: fin } : null;
}
const nombreCanonique = (x) => String(Number(x.toPrecision(12)));
/** Les valeurs d'un texte, dans l'ordre : [{ categorie, cle }] (« 5000 eur » montants, « 17 mai » dates, « 5 % » pourcentages, « 3 jour » durées, « 12 » nombres). */
function valeursDe(texte) {
  const t = texte.toLowerCase().normalize("NFC")
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?!\d)/g, (m, j, mo, a) => (+j >= 1 && +j <= 31 && +mo >= 1 && +mo <= 12 ? `${+j} ${MOIS[+mo - 1]}${a ? ` ${a}` : ""}` : m))
    .replace(/\bpour ?cents?\b/g, " % ");
  const jetons = t.match(JETON) || [];
  const valeurs = [];
  for (let i = 0; i < jetons.length;) {
    const w = jetons[i];
    let valeur = null, suivant = i + 1, avecEchelleApres = false;
    if (/^\d/.test(w)) { valeur = nombreChiffres(w); avecEchelleApres = true; }
    else if (w === "zéro" || ATOMES.has(w) || w === "cent" || w === "cents" || ECHELLES.has(w)) {
      if ((w === "un" || w === "une") && !(ECHELLES.has(jetons[i + 1]) || (UNITES.has(jetons[i + 1]) && UNITES.get(jetons[i + 1])[1] !== "dates"))) { i++; continue; }
      const lu = w === "zéro" ? { valeur: 0, suivant: i + 1 } : nombreLettres(jetons, i);
      if (!lu) { i++; continue; }
      valeur = lu.valeur; suivant = lu.suivant;
      if (jetons[suivant] === "virgule") {   // « deux virgule cinq » : la partie décimale se lit sans échelle, l'échelle suit
        let k = suivant + 1, zeros = 0;
        while (jetons[k] === "zéro") { zeros++; k++; }
        const dec = nombreLettres(jetons, k, true);
        if (dec || zeros) { valeur = Number(`${valeur}.${"0".repeat(zeros)}${dec ? dec.valeur : ""}`); suivant = dec ? dec.suivant : k; avecEchelleApres = true; }
      }
    } else if (MOIS.includes(w)) { valeurs.push({ categorie: "dates", cle: w }); i++; continue; }   // un mois seul (« en mai »)
    else { i++; continue; }
    if (avecEchelleApres && ECHELLES.has(jetons[suivant])) { valeur = Number((valeur * ECHELLES.get(jetons[suivant])).toPrecision(12)); suivant++; }
    if (/^(er|ère|e|ème|eme)$/.test(jetons[suivant] || "") && /^\d/.test(w)) suivant++;   // « 1er mai »
    if (jetons[suivant] === "k" && ["€", "euro", "euros", "$"].includes(jetons[suivant + 1])) { valeur *= 1000; suivant++; }
    if ((jetons[suivant] === "de" || jetons[suivant] === "d") && UNITES.has(jetons[suivant + 1])) suivant++;   // « 2 millions d'euros »
    const u = UNITES.get(jetons[suivant]);
    if (u) { valeurs.push({ categorie: u[1], cle: `${nombreCanonique(valeur)} ${u[0]}` }); suivant++; }
    else valeurs.push({ categorie: "nombres", cle: nombreCanonique(valeur) });
    i = suivant;
  }
  return valeurs;
}
const valRef = ref.flatMap((x) => valeursDe(x.texte)), valHyp = hyp.flatMap((x) => valeursDe(x.texte));
const levV = levenshtein(valRef.map((v) => v.cle), valHyp.map((v) => v.cle), true);
const erreursValeurs = levV.substitutions + levV.omissions + levV.insertions;
const parCategorie = Object.fromEntries(CATEGORIES.map((c) => [c, { reference: valRef.filter((v) => v.categorie === c).length, erreurs: 0 }]));
const ecartsValeurs = levV.ops.map((o) => {
  const categorie = (o.i !== undefined ? valRef[o.i] : valHyp[o.j]).categorie;
  parCategorie[categorie].erreurs++;
  return { categorie, type: o.type, ...(o.i !== undefined ? { reference: valRef[o.i].cle } : {}), ...(o.j !== undefined ? { hypothese: valHyp[o.j].cle } : {}) };
});
const paires = aligner(ref, hyp);
const alignesRef = new Set(paires.map((p) => p[0])), alignesHyp = new Set(paires.map((p) => p[1]));

// Locuteurs : chaque étiquette du transcript est rapprochée de l'étiquette de la référence qu'elle rencontre le plus.
const rencontres = new Map();
for (const [i, j] of paires) {
  const e = hyp[j].locuteur.trim(), r = ref[i].locuteur.trim();
  if (!rencontres.has(e)) rencontres.set(e, new Map());
  rencontres.get(e).set(r, (rencontres.get(e).get(r) || 0) + 1);
}
const correspondance = {};
for (const [e, vus] of rencontres) correspondance[e] = [...vus.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
const erreursLocuteur = paires.filter(([i, j]) => correspondance[hyp[j].locuteur.trim()] !== ref[i].locuteur.trim()).length;

// Repères : l'écart des tours alignés, quand le transcript porte un repère lisible.
const ecarts = paires.filter(([, j]) => hyp[j].s !== null).map(([i, j]) => Math.abs(hyp[j].s - ref[i].s)).sort((a, b) => a - b);
const mediane = ecarts.length ? (ecarts.length % 2 ? ecarts[(ecarts.length - 1) / 2] : (ecarts[ecarts.length / 2 - 1] + ecarts[ecarts.length / 2]) / 2) : null;

// Silences et frontières.
const dansSilence = hyp.filter((x) => x.s !== null && silences.some(([a, b]) => x.s >= a && x.s <= b));
const prochesFrontiere = ref.map((x, i) => [x, i]).filter(([x]) => frontieres.some((f) => Math.abs(x.s - f) <= fenetre));

fin("MESURE", {
  hypothese: { tours: hyp.length, tours_ecartes: lu.ecartes },
  mots: { reference: motsRef.length, hypothese: motsHyp.length, ...lev, wer: motsRef.length ? tauxArrondi((lev.substitutions + lev.omissions + lev.insertions) / motsRef.length) : null },
  mots_hors_nombres: { reference: refHN.length, hypothese: hypHN.length, ...levHN, wer: refHN.length ? tauxArrondi((levHN.substitutions + levHN.omissions + levHN.insertions) / refHN.length) : null },
  valeurs: { reference: valRef.length, hypothese: valHyp.length, substitutions: levV.substitutions, omissions: levV.omissions, insertions: levV.insertions, erreurs: erreursValeurs,
    taux: valRef.length ? tauxArrondi(erreursValeurs / valRef.length) : null, par_categorie: parCategorie, ecarts: ecartsValeurs },
  tours: { reference: ref.length, hypothese: hyp.length, alignes: paires.length, omis: ref.length - alignesRef.size, inventes: hyp.length - alignesHyp.size,
    omis_numeros: ref.map((_, i) => i + 1).filter((n) => !alignesRef.has(n - 1)) },
  locuteurs: { evalues: paires.length, erreurs: erreursLocuteur, taux: paires.length ? tauxArrondi(erreursLocuteur / paires.length) : null, correspondance },
  reperes: { alignes: ecarts.length, ecart_moyen_s: ecarts.length ? tauxArrondi(ecarts.reduce((s, x) => s + x, 0) / ecarts.length) : null, ecart_median_s: mediane,
    ecart_max_s: ecarts.length ? ecarts[ecarts.length - 1] : null, au_dela_de_5_s: ecarts.filter((e) => e > 5).length },
  silences: { annotes: silences.length, tours_du_transcript_dans_un_silence: dansSilence.length },
  frontieres: { annotees: frontieres.length, fenetre_s: fenetre, tours_reference_proches: prochesFrontiere.length,
    omis: prochesFrontiere.filter(([, i]) => !alignesRef.has(i)).length },
  limites: "Mesure sur du texte : elle ne dit rien du son. Le rapprochement des locuteurs est le plus favorable au transcript. Un tour scindé ou fusionné compte une omission et une insertion. Aucun seuil n'est posé. Les valeurs sont lues par règles (chiffres, nombres en lettres, unités et mois usuels) : un nombre sans unité reste un nombre, une unité hors liste n'est pas lue.",
}, 0);
