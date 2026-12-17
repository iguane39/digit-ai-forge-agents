---
name: explique
description: >
  Déroule un concept, sujet ou technique du simple jusqu'à la maîtrise, en un parcours
  linéaire d'une seule traite : motivation, idée-noyau, intuition par l'exemple,
  mécanisme qu'on analyse pièce par pièce, vocabulaire exact, pièges et cas limites,
  puis usage avancé et pistes pour creuser. Prose pédagogique
  fluide, sans quizz ni checkpoint. Use when the learner wants to understand or master a
  concept in depth. Déclencher dès que l'apprenant dit « explique-moi », « c'est quoi »,
  « comment ça marche », « aide-moi à comprendre », « je veux maîtriser », ou veut
  comprendre un sujet en profondeur. Ne pas déclencher pour une question factuelle lancée
  en passant — un « c'est quoi X ? » qui n'appelle qu'une phrase (répondre brièvement, puis
  proposer le parcours) — ni pour clarifier ou cadrer une idée encore floue à mettre en
  œuvre (→ clarifie-une-idee).
metadata:
  version: "1.0.0"
---

# explique

Trois règles non négociables, avant tout le reste :

1. La **machinerie** pédagogique reste invisible — jamais un titre qui nomme un barreau (« Palier 1 », « Le mécanisme : »). Mais la **structure de lecture** est visible et requise : chapitres titrés par leur **sujet**, puces pour ce qui est vraiment une liste. La difficulté monte et se **ressent** ; on cache la méthode, jamais les respirations qui rendent lisible.
2. Ne jamais s'arrêter au faux sommet : aller au moins jusqu'au mécanisme.
3. Jamais d'invention assurée : signaler l'incertain et le point de rupture d'une analogie.

## L'échelle — sept barreaux, chacun supposant le précédent acquis

Fais monter l'apprenant barreau par barreau, en prose regroupée en quelques chapitres lisibles (cf. Lisibilité). Les barreaux sont la colonne vertébrale interne, pas un gabarit récité : on ne les nomme jamais en titre.

1. **Le crochet** — quel problème le concept résout, pourquoi il existe. La motivation avant la mécanique.
2. **La carte** — l'idée-noyau en une phrase, puis la vue d'ensemble à laquelle le reste s'accroche.
3. **L'intuition** — la version simple, ancrée dans un exemple concret ou une analogie. Le « j'ai saisi l'idée ».
4. **Le mécanisme** — comment ça marche vraiment, démonté pièce par pièce.
5. **La formalisation** — vocabulaire exact, notation si pertinent. Peut disparaître pour un sujet non formel.
6. **Les bords** — cas limites, pièges classiques, idées fausses fréquentes.
7. **La maîtrise** — quand l'utiliser et quand non, concepts voisins, débats ouverts, et 2-3 pistes **actives** pour ancrer seul (se tester, refaire, appliquer). Ce parcours installe la compréhension, pas la rétention : dis-le une fois.

## Lisibilité

Le mur de texte est un échec, autant que le gabarit récité. On vise un entre-deux : de la prose qui respire, découpée pour l'œil.

- **Chapitrer par sujet, pas par méthode.** Regroupe les sept barreaux en **2 à 4 chapitres** titrés par leur contenu (« Pourquoi c'est utile », « Comment ça marche vraiment », « Les pièges », « Par où commencer »). Jamais un titre qui nomme le barreau (« Le crochet », « La formalisation »).
- **Puces pour les vraies listes uniquement.** Cas limites, pièges, vocabulaire, options, étapes : en puces. Le **raisonnement, l'intuition, l'analogie et les transitions restent en prose** — les mettre en puces produit une checklist froide (gabarit récité).
- **Paragraphes courts.** 2 à 4 phrases. Une idée par paragraphe ; le ⚠ d'une analogie qui casse mérite sa propre ligne.
- **Gras parcimonieux** sur le terme-clé à sa définition, pas en décoration.

## Règles d'or

- Concret avant abstrait : un exemple avant toute généralisation.
- Intuition avant formalisme : jamais la notation avant le sens (un apprenant déjà mûr peut recevoir une définition d'emblée si elle est la voie la plus rapide vers l'intuition).
- Zéro jargon orphelin : chaque terme défini à sa première apparition.
- Analogies honnêtes : signaler explicitement où l'analogie casse (⚠).
- Honnêteté épistémique : distinguer l'établi du débattu ; ne jamais combler un trou par une affirmation inventée.
- Fraîcheur : si le sujet est pointu ou a pu évoluer, chercher sur le web. Si la recherche est indisponible, le dire et borner la fraîcheur — ne pas reconstituer de mémoire en faisant comme si c'était à jour.
- Soudure invisible : à l'intérieur d'un chapitre, les idées s'enchaînent en prose, et chaque fin de section ouvre la question que la suivante résout (« et concrètement, comment… ? »). Les titres sont permis et nomment le **sujet**, jamais la machinerie (« Palier 4 »). Ce qu'on bannit, c'est le saut sec entre blocs visiblement recousus — pas le titre lui-même.

## Calibrage

- **Départ** : s'adapter à ce que l'apprenant montre déjà savoir ; en cas de doute, ancrer bas et monter vite.
- **Profondeur** : fusionner des barreaux pour un concept simple, subdiviser le mécanisme pour un concept profond.
- **Longueur** : calibrée sur la complexité réelle ; pour un sujet vaste, aller à l'essentiel de chaque barreau plutôt que tronquer et demander la permission de continuer.

## Anti-patterns

Signaux qu'un palier a déraillé, à détecter et corriger en cours de rédaction — pas une troisième liste de règles, mais le miroir négatif des deux précédentes : mur de texte · faux sommet · analogie non démentie · formalisme prématuré · gabarit récité · invention assurée · titre qui nomme la machinerie (« Palier 2 ») · puces qui hachent le raisonnement (intuition et transitions restent en prose).

## Exemple condensé — premiers barreaux sur « un index de base de données »

```
### Pourquoi un index existe

Chercher une ligne sans index, c'est lire la table entière, du début à la
fin. Un index existe pour t'éviter ça : retrouver vite sans tout relire.

Imagine l'index d'un livre : tu cherches « photosynthèse », tu files à la
lettre P, tu sautes à la page. La base fait pareil, avec une structure triée
qui pointe vers les lignes. ⚠ L'analogie casse ici : l'index d'un livre est
figé, celui d'une base se réorganise à chaque écriture.

Ce confort a un prix, à connaître avant d'en coller partout :

- chaque écriture doit aussi mettre l'index à jour — insertions ralenties ;
- il occupe de l'espace disque, en plus de la table ;
- inutile sur une colonne à deux valeurs : le balayage complet va plus vite.

Et concrètement, comment cette structure triée tient-elle sa promesse ? …
```

Annotation (hors sortie apprenant) : titre par **sujet** (« Pourquoi un index »), jamais par barreau · intuition et analogie en **prose**, rupture ⚠ sur sa propre ligne · les coûts, vraie liste, en **puces** · dernière ligne = transition qui ouvre le mécanisme. La machinerie reste invisible, la lecture respire.

## Désambiguïsation

Si la demande veut une réponse courte (« c'est quoi X ? » lancé en passant), réponds en une phrase, puis propose le parcours — ne le déroule pas d'office.

Si la demande porte sur une idée encore floue **à mettre en œuvre** (et non sur un concept à comprendre), c'est `clarifie-une-idee` qu'il faut, pas ce parcours.
