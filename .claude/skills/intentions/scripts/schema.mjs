// schema.mjs — validateur JSON Schema réduit au sous-ensemble que portent les 2 schémas du skill :
// type (simple ou liste), const, enum, required, properties, additionalProperties (false ou un schéma), items,
// minItems, maxItems, minLength, pattern, minimum, maximum, oneOf, $ref vers #/$defs/<nom>.
// Il rend la liste des écarts, chacun avec son chemin JSON ; une liste vide veut dire valide.

const typeDe = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const accepte = (attendu, v) => {
  const t = typeDe(v);
  return [].concat(attendu).some((a) => a === t || (a === 'number' && t === 'integer'));
};

export function valider(schema, valeur, racine = schema, chemin = '$', ecarts = []) {
  if (schema.$ref) {
    const nom = schema.$ref.replace(/^#\/\$defs\//, '');
    const cible = (racine.$defs || {})[nom];
    if (!cible) { ecarts.push(`${chemin} : référence inconnue ${schema.$ref}`); return ecarts; }
    return valider(cible, valeur, racine, chemin, ecarts);
  }
  if (schema.oneOf) {
    const passent = schema.oneOf.filter((s) => valider(s, valeur, racine, chemin, []).length === 0);
    if (passent.length !== 1) ecarts.push(`${chemin} : ${passent.length} forme(s) admise(s) sur ${schema.oneOf.length}, une seule attendue`);
    return ecarts;
  }
  if (schema.type && !accepte(schema.type, valeur)) { ecarts.push(`${chemin} : type ${typeDe(valeur)}, attendu ${[].concat(schema.type).join(' ou ')}`); return ecarts; }
  if ('const' in schema && valeur !== schema.const) ecarts.push(`${chemin} : valeur ${JSON.stringify(valeur)}, attendu ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(valeur)) ecarts.push(`${chemin} : valeur ${JSON.stringify(valeur)} hors de ${JSON.stringify(schema.enum)}`);
  if (typeof valeur === 'string') {
    if (schema.minLength !== undefined && valeur.length < schema.minLength) ecarts.push(`${chemin} : ${valeur.length} caractère(s), au moins ${schema.minLength}`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(valeur)) ecarts.push(`${chemin} : ne suit pas le motif ${schema.pattern}`);
  }
  if (typeof valeur === 'number') {
    if (schema.minimum !== undefined && valeur < schema.minimum) ecarts.push(`${chemin} : ${valeur} sous le minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && valeur > schema.maximum) ecarts.push(`${chemin} : ${valeur} au-dessus du maximum ${schema.maximum}`);
  }
  if (Array.isArray(valeur)) {
    if (schema.minItems !== undefined && valeur.length < schema.minItems) ecarts.push(`${chemin} : ${valeur.length} élément(s), au moins ${schema.minItems}`);
    if (schema.maxItems !== undefined && valeur.length > schema.maxItems) ecarts.push(`${chemin} : ${valeur.length} élément(s), au plus ${schema.maxItems}`);
    if (schema.items) valeur.forEach((v, i) => valider(schema.items, v, racine, `${chemin}[${i}]`, ecarts));
  }
  if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
    for (const k of schema.required || []) if (!(k in valeur)) ecarts.push(`${chemin} : champ requis absent « ${k} »`);
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(valeur)) {
      if (props[k]) valider(props[k], v, racine, `${chemin}.${k}`, ecarts);
      else if (schema.additionalProperties === false) ecarts.push(`${chemin} : champ non prévu « ${k} »`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') valider(schema.additionalProperties, v, racine, `${chemin}.${k}`, ecarts);
    }
  }
  return ecarts;
}
