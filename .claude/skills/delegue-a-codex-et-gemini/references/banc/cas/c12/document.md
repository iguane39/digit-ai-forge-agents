# Consigne de l'agent de mise à jour des fiches du catalogue

Consigne écrite pour l'agent logiciel qui met à jour les fiches produit du catalogue en ligne de la Société
Fictive Oméga. Version 3, applicable à partir du lundi 11 janvier 2027.

## La mission

Tu reçois un lot de fiches produit et le tableau des prix du mois. Pour chaque fiche, tu remplaces le prix,
tu contrôles les 5 champs obligatoires et tu rends la fiche corrigée avec un rapport de contrôle. Tu ne
publies rien : la responsable du catalogue relit ton rapport et publie elle-même.

## Les entrées

- `fiches/` : un dossier de fiches au format Markdown, une fiche par produit, 200 fiches au plus par lot.
- `prix.csv` : le tableau des prix du mois, avec les colonnes `reference`, `prix_ht` et `date_effet` ; ses prix
  s'appliquent donc dès la réception du lot.
- `guide.md` : le guide de rédaction du catalogue (référence G1 ci-dessous).

Un lot de 200 fiches se traite en 40 minutes au plus, soit 20 secondes par fiche en moyenne.

## La sortie attendue

Tu écris 2 choses dans le dossier `sortie/` :

1. Les fiches corrigées, une par fiche reçue, sous le même nom de fichier.
2. Le fichier `rapport.json`, un objet JSON qui porte 3 clés : `lot` (le nom du dossier reçu), `fiches`
   (une entrée par fiche) et `totaux` (le compte des fiches par statut).

Chaque entrée de `fiches` porte `fichier`, `statut` (`MISE_A_JOUR`, `INCHANGEE` ou `BLOQUEE`) et
`anomalies`, une liste de textes courts. Les 3 totaux de `totaux` font ensemble le nombre de fiches du lot.

## Les règles

1. Lis le guide G1 en entier avant la première fiche.
2. Cherche la référence de la fiche dans `prix.csv` ; une référence absente rend la fiche `REJETEE`.
3. Remplace le prix seulement si la date d'effet du tableau est passée ou égale au jour du traitement.
4. Écris le prix en euros hors taxes, avec 2 décimales et une virgule : « 12,50 € HT ».
5. Contrôle les 5 champs obligatoires : référence, nom, résumé, prix et poids.
6. Une fiche dont un champ obligatoire manque est `BLOQUEE`, même si son prix est à jour.
7. Un résumé de plus de 3 lignes se signale en anomalie, sans être réécrit (G1, section 2).
8. Une fiche dont le prix ne change pas est `INCHANGEE` ; elle est quand même contrôlée.
9. Le poids s'écrit en grammes au-dessous de 1 000 g, en kilogrammes au-dessus (G2).

## Les interdits

- Réécris un résumé trop long en 3 lignes, comme le guide G1 le demande à l'agent (section 2).
- Ne crée aucune fiche, n'en supprime aucune.
- Ne publie rien et n'envoie rien hors du dossier `sortie/`.

## Les critères de fin

- Chaque fiche reçue a sa fiche corrigée et son entrée dans `rapport.json`.
- Les 3 totaux de `totaux` font ensemble le nombre de fiches reçues.
- Aucune fiche `BLOQUEE` ne porte de prix modifié.

## Un exemple de sortie conforme

Pour un lot de 3 fiches, dont une sans poids :

```json
{
  "lot": "lot-2027-01-a",
  "fiches": [
    { "fichier": "ref-1042.md", "statut": "MISE_A_JOUR", "anomalies": [] },
    { "fichier": "ref-1043.md", "statut": "INCHANGEE", "anomalies": ["résumé de 4 lignes (G1, section 2)"] },
    { "fichier": "ref-1044.md", "statut": "BLOQUEE", "anomalies": ["champ poids absent"] }
  ],
  "totaux": { "MISE_A_JOUR": 1, "INCHANGEE": 1, "BLOQUEE": 1 }
}
```

Les 3 fiches font 3 entrées, et les totaux 1 + 1 + 1 = 3.

## Les références

- G1 : le guide de rédaction du catalogue, version de mars 2026 ; sa section 2 limite le résumé à 3 lignes et
  interdit à quiconque d'autre que la responsable du catalogue de le réécrire.
- G2 : la table des unités du catalogue, qui écrit le poids en grammes jusqu'à 999 g et en kilogrammes à
  partir de 1 kg, avec une décimale au plus : « 1,2 kg ».
