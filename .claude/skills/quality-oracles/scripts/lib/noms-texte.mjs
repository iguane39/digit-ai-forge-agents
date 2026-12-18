// lib/noms-texte — un TEXTE jugé par la porte des noms (10/11/2026, TF-2351, TF-2370, TF-2361).
//
// La porte des noms (oracle-nom-client-publie.mjs) fait foi pour les noms interdits : ses graphies, ses
// variantes, ses formes déclarées (TF-2130) ne se recopient pas (R3). Elle juge un dépôt git ; un oracle
// qui veut faire juger un texte qu'il a extrait (d'un PDF, des paragraphes ajoutés d'un document Word,
// d'un dossier anonymisé) le dépose dans un dépôt JETABLE, l'indexe, et lui transmet ses tables.
// Rend { juge, constats: [message], motif } ; `juge: false` quand la porte n'a pas pu juger (motif dit).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORTE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'oracle-nom-client-publie.mjs');

// TF-3107 (lot Produit-68 RETOURS 20261207c, 07/12/2026) — LA FORMULE « DÉCISION DE <PRÉNOM> » SE REFUSE.
// Le 07/12/2026, un prénom de personne réelle écrit dans des commentaires de code (« décision de <prénom> », 6 fichiers,
// 10 occurrences) a passé l'anonymiseur du pilot, la liste des noms du produit et cette porte, puis atteint Codex et Gemini
// par le geste « relire » : aucune table ne le connaissait, et la porte ne cherche que des noms CONNUS. La règle ajoutée ne
// dépend d'aucune table : après « décision de », « demande de », « avis de », « accord de » ou « retour de » (singulier ou
// pluriel, avec l'élision « d' »), un mot qui commence par une majuscule suivie d'au moins deux minuscules est refusé, sans
// égard à la liste des noms. Ce qui reste permis : un mot en minuscules (« décision de la Factory »), un identifiant
// (« décision de D-86 », « avis de R-58 ») et un sigle (« accord de CGU »). Un nom de produit ou d'entreprise capitalisé
// y est refusé aussi (« décision de Digit-AI ») : le refus est voulu, la reformulation le lève (« la décision du pilot »).
// Le refus ne reproduit PAS le mot : le constat va dans un journal, et y recopier un prénom serait le faire entrer dans un
// second fichier. Il dit où : « <fichier>:<ligne> ».
// Revue ISTO du Trio, boucle 2 (18/12/2026) : « l'avis de Codex », écrit dans le SKILL.md de contre-expertise, a fait refuser
// l'envoi d'une relecture du Trio aux 2 tiers. Codex, Gemini et Antigravity nomment des outils, jamais une personne : ils
// passent. « Claude » reste refusé, c'est aussi un prénom ; « l'avis du modèle Claude » ou « l'avis de Claude » au pilot
// se reformulent.
const OUTILS_NON_PERSONNES = new Set(['Codex', 'Gemini', 'Antigravity']);
const RE_FORMULE_NOMMEE = /(?:[Dd][ée]cisions?|[Dd]emandes?|[Aa]vis|[Aa]ccords?|[Rr]etours?)(?:\s+de\s+|\s+d['’])([A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’-]{2,})/gu;

/** @param {{ nom: string, texte: string }[]} sources  un texte par fichier : le refus dit « fichier:ligne ». */
export function refusFormulesDeNommage(sources) {
  const refus = [];
  for (const { nom, texte } of sources) {
    const t = String(texte || '');
    for (const m of t.matchAll(RE_FORMULE_NOMMEE)) {
      if (OUTILS_NON_PERSONNES.has(m[1])) continue;
      const debutMot = m.index + m[0].length - m[1].length;
      const ligne = t.slice(0, debutMot).split('\n').length;
      const formule = m[0].slice(0, m[0].length - m[1].length).replace(/\s+/g, ' ').trim();
      refus.push(`${nom}:${ligne} — « ${formule} … » suivi d'un mot capitalisé de ${m[1].length} lettres : nom de personne probable (mot non reproduit ; reformuler sans nommer, ou retirer)`);
    }
  }
  return refus;
}

export function jugerNoms(texte, { referentiel = null, produits = null, fichier = 'texte', sources = null } = {}) {
  const formules = refusFormulesDeNommage(sources || [{ nom: fichier, texte }]);
  const jugement = jugerNomsConnus(texte, { referentiel, produits });
  if (!jugement.juge) return { ...jugement, constats: formules };
  return { ...jugement, constats: [...jugement.constats, ...formules] };
}

function jugerNomsConnus(texte, { referentiel = null, produits = null } = {}) {
  const jetable = fs.mkdtempSync(path.join(os.tmpdir(), 'noms-texte-'));
  try {
    const env = { ...process.env };
    for (const k of ['GIT_INDEX_FILE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR']) delete env[k];
    spawnSync('git', ['init', '-q', jetable], { encoding: 'utf8', env });
    fs.writeFileSync(path.join(jetable, 'texte.txt'), String(texte || ''), 'utf8');
    spawnSync('git', ['-C', jetable, 'add', 'texte.txt'], { encoding: 'utf8', env });
    const passe = [referentiel ? `--referentiel=${referentiel}` : null, produits ? `--produits=${produits}` : null].filter(Boolean);
    const r = spawnSync(process.execPath, [PORTE, jetable, ...passe], { encoding: 'utf8', timeout: 180000, env, maxBuffer: 64e6 });
    let j = null; try { j = JSON.parse(String(r.stdout || '').trim()); } catch { /* sortie illisible, dite ci-dessous */ }
    if (!j) return { juge: false, constats: [], motif: 'la porte des noms n\'a pas rendu de verdict lisible (' + String(r.stderr || r.error || '').trim().slice(0, 160) + ')' };
    if (j.verdict === 'SKIP') return { juge: false, constats: [], motif: j.motif || (j.non_juge || [])[0] || 'porte des noms en SKIP' };
    // Un même nom revient une fois par occurrence, il se dit une fois.
    const constats = [...new Set((j.findings || []).filter(x => x.sev === 'bloquant').map(x => x.msg.replace(/ dans le contenu d'un fichier suivi/, '')))];
    return { juge: true, constats, motif: null };
  } finally { try { fs.rmSync(jetable, { recursive: true, force: true }); } catch { /* zone temporaire */ } }
}
