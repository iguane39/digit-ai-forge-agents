# Consigne des relecteurs : la revue des intentions d'un produit

Ce texte part tel quel vers Codex et Gemini par le geste `relire`, après le remplacement des 3 champs entre
chevrons doubles par Claude. Claude écrit ses propres notes à la même consigne, avant de lire les leurs.

---

Tu relis, en lecture seule, le dossier d'un produit logiciel nommé «PRODUIT», figé au commit «COMMIT». Le
dossier porte la vue fonctionnelle, les exigences, la fiche produit et le code qui sert les rôles : routes,
contrôles d'accès, matrice des droits, écrans et leurs scripts, scripts d'administration des comptes et des clés.
La liste des fichiers est dans `LISTE-DOSSIER.txt`.

Les noms de ce dossier sont des noms d'emprunt : un client s'appelle `client-a`, une personne `personne-a`, et
le produit porte lui aussi un nom d'emprunt. Un chemin sous un nom d'emprunt ne se juge pas par son existence :
un fichier que tu ne trouves pas sous un nom réel n'est jamais un défaut et ne plafonne jamais une note.

Rôles relevés dans la matrice des droits : «ROLES». Tu peux en proposer d'autres : une personne qui a une
intention envers le produit et aucun rôle pour la servir se déclare avec le statut « à créer ».

## Ce que tu rends : un JSON seul, au schéma ci-dessous

Pour chaque rôle :

- `role`, `statut` (« existant » ou « à créer ») ;
- `intention_principale` : une phrase, ce que ce rôle veut accomplir avant tout ;
- `intentions_secondaires` : 3 à 6 phrases ;
- `note` sur 10, selon l'échelle fixe : 0 à 2 impossible ; 3 à 4 en partie, avec un contournement ; 5 à 6
  frictions majeures ; 7 à 8 frictions mineures ; 9 à 10 sans friction ;
- `pourquoi_note` : ce qui fonde la note, en 1 à 3 phrases ;
- `bons_points` : `{texte, preuves}` ;
- `mauvais_points` : `{gravite, texte, preuves}`, gravité « grave » (l'intention échoue ou une faille est
  ouverte), « majeur » (friction visible en usage réel) ou « mineur » (confort, libellé) ;
- `a_implementer` : `{quoi, pourquoi, comment, priorite, effort, defauts}`, priorité P1 à P3, effort S, M ou L,
  `defauts` donnant les rangs (à partir de 1) des mauvais points du même rôle que l'élément corrige ;
- `sans_defaut` : vrai seulement si le rôle, examiné, ne porte aucun mauvais point.

Une preuve est l'une de ces 2 formes :

- `{"fichier": "<chemin dans le dossier>", "ligne": "<n ou n-m>", "extrait": "<le texte exact de cette ligne>"}` ;
  l'extrait se recopie mot pour mot depuis le fichier, et il doit soutenir le constat ;
- `{"type": "absence", "perimetre": ["<chemins cherchés>"], "motif": "<le mot ou le motif cherché>"}` pour un
  constat d'absence : tu donnes le périmètre et le motif, tu ne lances aucune commande pour le prouver ; Claude
  rejoue lui-même la recherche au commit figé.

Forme du JSON :

```json
{"modele": "<ton nom>", "roles": [{"role": "...", "statut": "existant", "intention_principale": "...",
 "intentions_secondaires": ["...", "...", "..."], "note": 6, "pourquoi_note": "...",
 "bons_points": [{"texte": "...", "preuves": [{"fichier": "...", "ligne": "12", "extrait": "..."}]}],
 "mauvais_points": [{"gravite": "majeur", "texte": "...", "preuves": [{"type": "absence", "perimetre": ["..."], "motif": "..."}]}],
 "a_implementer": [{"quoi": "...", "pourquoi": "...", "comment": "...", "priorite": "P1", "effort": "S", "defauts": [1]}],
 "sans_defaut": false}]}
```

## Ce qui écarte ta sortie ou un constat

- Une sortie qui ne suit pas le schéma est écartée entière.
- Un constat dont l'extrait ne se lit pas à la ligne citée, à 2 lignes près, n'entre pas dans la revue, quelle
  que soit sa gravité.
- Tu ne vois ni l'analyse des autres relecteurs ni une revue antérieure du produit : juge ce que le dossier montre.
