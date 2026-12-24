# Consigne de relecture du relevé mensuel de prêts

## Mission

Pour la Régie Fictive Zêta, vérifie que le relevé mensuel présente le bon nombre
de prêts et le bon total de frais par salle. La gestionnaire de flotte utilise
ton rapport pour corriger le relevé avant sa diffusion.

## Entrées

- Un fichier `journal.csv` en texte, avec l’en-tête `id,date,salle,frais_centimes` dans cet ordre.
  La virgule sépare les colonnes. Chaque ligne de données décrit un prêt.
- Un fichier `releve.md` dont la ligne 1 indique le mois au format AAAA-MM, la ligne 2 est vide, puis un tableau
  avec les colonnes `Salle`, `Prêts`, `Frais (centimes)`. La dernière ligne est libellée `Total`.

Les 3 salles admises ont pour codes `A1`, `B2` et `C3`. Chaque code figure une fois dans
le tableau, même si le nombre de prêts est 0. Une date du journal suit le format AAAA-MM-JJ.
Le journal peut contenir des prêts de plusieurs mois. Un relevé couvre 1 mois civil entier.
Un relevé de juillet admet 31 dates distinctes ; un relevé de février 2027 en admet 28.

## Règles de contrôle

1. Lis les 2 entrées. Signale chaque fichier absent ou illisible sur sa ligne de rapport.
2. Vérifie les en-têtes et le mois. Refuse un mois impossible, par exemple `2026-13`.
3. Numérote les lignes physiques des fichiers à partir de 1, lignes vides comprises.
4. Vérifie chaque ligne de données du journal. Exige 4 champs, un identifiant renseigné,
   une date valide, un code salle admis et des frais exprimés en entier supérieur ou égal à 0.
5. Vérifie l’unicité des identifiants dans tout le journal. Pointe chaque occurrence en double
   à partir de la deuxième et localise la première occurrence dans le constat.
6. Les entrées étant exploitables dès que leurs en-têtes sont justes, sélectionne les dates du mois indiqué et compte les
   lignes retenues par salle. Additionne leurs frais en centimes, avec 0 pour une salle vide.
7. Vérifie que le tableau contient 5 lignes de données, soit 1 ligne pour chaque salle et 1 ligne
   de total placée en dernier. Les 2 cellules chiffrées de chaque ligne doivent contenir des entiers
   supérieurs ou égaux à 0. Une ligne de séparation Markdown ne compte pas comme donnée.
8. Compare les 2 cellules de chaque salle aux valeurs recalculées depuis le journal.
   Signale 1 constat par cellule erronée.
9. Recalcule la ligne de total à partir des 3 agrégats du journal. Compare chaque cellule
   à la valeur recalculée, même si tous les sous-totaux affichés paraissent cohérents entre eux.
10. Poursuis le contrôle de structure sur les entrées lisibles. Si une anomalie des règles
    1, 2, 4, 5 ou 7 rend les agrégats ou leur comparaison incertains, omets les comparaisons
    des règles 8 et 9 et utilise le statut `INCOMPLET`.

## Interdits

- Travaille sur les 2 entrées fournies et conserve leur contenu intact.
- Laisse les champs vides en l’état dans tes preuves. Une cellule vide est une anomalie
  de structure, que la règle 6 permet de remplacer par 0.
- Garde les identifiants de prêts hors du rapport. Les numéros de ligne suffisent à localiser un doublon.

## Sortie et format exact

Produis un seul fichier en UTF-8, terminé par un saut de ligne.
Écris les lignes suivantes dans l’ordre indiqué.

1. `Statut = VALEUR`, avec `INCOMPLET` si la comparaison est impossible, `ÉCARTS` si elle est complète
   et relève une divergence, `CONFORME` si elle est complète et ne relève aucune divergence.
2. `Constats = N`, avec N égal au nombre de lignes de données du tableau de sortie.
3. Une ligne vide.
4. `| Fichier | Ligne | Constat |`
5. `| --- | ---: | --- |`
6. Une ligne de tableau par constat, triée par nom de fichier puis par numéro de ligne.
   À fichier et ligne égaux, trie par intitulé de colonne du relevé, puis par texte du constat.

Pour un fichier entier, une ligne absente ou un fichier illisible, inscris 0 dans la colonne `Ligne`.
Si aucun constat n’est relevé, termine le rapport à la ligne de séparation du tableau.
Dans un constat de comparaison, indique la colonne, la valeur lue et la valeur calculée.
Écris chaque constat sur une seule ligne et remplace toute barre verticale du constat par une virgule.

## Critères de fin

Le statut reflète l’exécution des règles. Le nombre annoncé correspond au nombre de lignes
du tableau hors en-tête et séparation. Chaque anomalie structurelle constatée figure dans
le rapport. Si les comparaisons étaient possibles, les 8 cellules numériques ont été contrôlées
et chaque divergence figure sur une ligne distincte.

## Exemple de sortie pour juin 2026

Dans cet exemple, les 3 salles ont respectivement 3, 5 et 4 prêts, soit 3 + 5 + 4 = 12.
Le relevé affiche 11 à la ligne de total. Les autres cellules concordent avec le journal.
Les 8 cellules sont contrôlées et une seule diverge : le rapport ne porte donc qu’1 constat.

Statut = ÉCARTS
Constats = 1

| Fichier | Ligne | Constat |
| --- | ---: | --- |
| releve.md | 9 | Prêts, valeur lue 11, valeur calculée 12 |
