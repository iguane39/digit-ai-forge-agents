# Échelle des notes d'un rôle, sur 10

La même échelle pour Claude, Codex et Gemini, à chaque revue. Elle note la réponse de l'application à
l'**intention principale** du rôle, lue dans le code et la documentation du commit figé.

| Note | Sens |
|---|---|
| 0 à 2 | l'intention principale ne peut pas être accomplie dans l'application |
| 3 à 4 | accomplie en partie, avec un contournement hors de l'application |
| 5 à 6 | accomplie, avec des frictions majeures visibles en usage réel |
| 7 à 8 | accomplie, frictions mineures seulement |
| 9 à 10 | accomplie sans friction, avec les garde-fous d'un produit du marché du même type |

Gravité d'un défaut : **grave**, l'intention échoue ou une faille est ouverte ; **majeur**, l'intention passe
avec une friction visible en usage réel ; **mineur**, un confort ou un libellé.

Priorité d'un sujet : **P1** au prochain run, parce que le sujet corrige une faille ou une friction
quotidienne ; **P2** au run suivant ; **P3** du confort. Effort : **S**, **M** ou **L**, un ordre de grandeur
sans chiffrage.

Note retenue d'un rôle (A.9) : la médiane des notes données ; 2 notes donnent leur moyenne, 1 note se retient
telle quelle, aucune note s'affiche « non noté ». La note de Claude après recompte entre dans la médiane, celle
d'avant se publie entre parenthèses.
