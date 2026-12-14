// lib/arguments — LA VALEUR D'UNE OPTION N'EST JAMAIS PRISE POUR LE FICHIER (TF-3183, 14/12/2026).
//
// LE FAIT. `oracle-nommage.mjs --profil digit-ai <fichier>` rendait SKIP « fichier absent » alors que
// `oracle-nommage.mjs <fichier> --profil digit-ai` rendait PASS : `args.find(a => !a.startsWith('--'))`
// prend le premier argument sans tiret, donc la valeur de `--profil` quand l'option vient en premier.
// Le même motif se trouvait dans 11 oracles du dossier. Le pilot avait corrigé le même défaut dans
// `oracle-boite-entree.mjs` (TF-1830) en écartant la valeur du drapeau par sa POSITION.
//
// LA RÈGLE (décision du 14/12/2026, R-58). La valeur d'une option se lit par la déclaration de l'oracle,
// jamais par sa position : un oracle déclare ses options à valeur et ses drapeaux, et les arguments qui
// restent sont ses positionnels, dans l'ordre où l'on veut. Une option inconnue, ou une option à valeur
// sans valeur, est un refus d'usage : message sur la sortie d'erreur, exit 2, rien n'est jugé.
// `--nom=valeur` est admis pour une option à valeur. Un argument qui ne commence pas par `--` est
// positionnel ; `--` seul ferme les options (le reste est positionnel).

/** Lit `args` selon la déclaration. Rend { positionnels, options, drapeaux, erreur } ; `erreur` est un texte ou null. */
export function lireArguments(args, { valeurs = [], drapeaux = [] } = {}) {
  const positionnels = [], options = {}, presents = new Set();
  const connues = [...valeurs, ...drapeaux].join(' ') || 'aucune';
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--') { positionnels.push(...args.slice(i + 1)); break; }
    if (!a.startsWith('--')) { positionnels.push(a); continue; }
    const egal = a.indexOf('=');
    const nom = egal < 0 ? a : a.slice(0, egal);
    if (valeurs.includes(nom)) {
      if (egal >= 0) { options[nom] = a.slice(egal + 1); continue; }
      const suivant = args[i + 1];
      if (suivant === undefined || suivant.startsWith('--')) return { positionnels, options, drapeaux: presents, erreur: `l'option ${nom} attend une valeur (options connues : ${connues})` };
      options[nom] = suivant; i += 1;
    } else if (drapeaux.includes(nom) && egal < 0) {
      presents.add(nom);
    } else {
      return { positionnels, options, drapeaux: presents, erreur: `option inconnue ou mal formée : ${a} (options connues : ${connues})` };
    }
  }
  return { positionnels, options, drapeaux: presents, erreur: null };
}

/**
 * Comme lireArguments, mais un refus d'usage s'arrête ici : message sur stderr, exit 2.
 * Rend { positionnels, valeur(nom) -> texte ou null, drapeau(nom) -> booléen }.
 */
export function argumentsOuRefus(args, declaration, usage) {
  const lu = lireArguments(args, declaration);
  if (lu.erreur) {
    process.stderr.write(`refus d'usage : ${lu.erreur}\n${usage ? 'usage : ' + usage + '\n' : ''}`);
    process.exit(2);
  }
  return {
    positionnels: lu.positionnels,
    valeur: (nom) => (Object.prototype.hasOwnProperty.call(lu.options, nom) ? lu.options[nom] : null),
    drapeau: (nom) => lu.drapeaux.has(nom),
  };
}
