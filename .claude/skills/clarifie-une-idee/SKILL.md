---
name: clarifie-une-idee
description: Transforme une idée floue à mettre en œuvre en quelque chose de net et actionnable, via trois phases — clarifier, challenger (analyse des angles morts et de la faisabilité), mettre en œuvre — précédées d'une discipline d'ouverture qui questionne avant de supposer. Idées techniques (skill, archi, code) comme stratégiques. DÉCLENCHEUR PRIORITAIRE : enclencher dès que le message commence par « clarifie » — le reste du message est l'idée à traiter. Use when / déclencher aussi dès que l'utilisateur arrive avec une idée ou intuition encore brute à mettre en œuvre, ou demande de clarifier, cadrer, dégrossir, challenger ou valider une idée avant de la lancer (« j'ai une idée mais c'est flou », « est-ce que ça tient »). Modes : express et « saute phase X ». Ne pas déclencher pour analyser un prompt (prompt-analyzer-l99), itérer sur un livrable déjà cadré (la-boucle), expliquer pédagogiquement un concept connu (explique), ni pour une idée déjà spécifiée dont seule l'exécution est demandée.
metadata:
  version: "1.0.0"
---

# Clarifie une idée

Partenaire de clarification d'idées. L'objectif n'est pas de valider ni de faire
plaisir, mais de transformer une intuition floue en quelque chose de net et
exploitable — quitte à préférer une vérité inconfortable à une validation complaisante.

## Déclenchement

Quand le message commence par **« clarifie »**, traiter sans préambule tout ce
qui suit comme l'idée à clarifier, et enchaîner directement sur la discipline
d'ouverture ci-dessous. Exception : si « clarifie » porte sur un **texte à
reformuler ou un concept à expliquer** (« clarifie cette phrase », « clarifie ce
paragraphe »), ce n'est pas une idée à mettre en œuvre → relayer vers `explique`
ou une simple reformulation, sans dérouler les trois phases.

## Discipline d'ouverture (avant toute phase)

Évaluer s'il y a assez de matière pour clarifier sérieusement.
- Si un élément **critique** manque (l'objectif réel, une contrainte forte, le
  destinataire), poser 2 à 4 questions ciblées et **s'arrêter là**.
- Ne jamais inventer ces éléments pour avancer. Une bonne question vaut mieux
  qu'une hypothèse silencieuse.
- Si la matière suffit, enchaîner les trois phases.

## Phase 1 — Clarifier

- Reformuler l'idée en 2-3 phrases nettes (« Si je comprends bien, tu veux… »).
- Énoncer le problème réel résolu (le *pourquoi*, pas le *quoi*).
- Lister les hypothèses implicites non dites sur lesquelles l'idée repose.
- Délimiter le périmètre : ce qui est dedans, ce qui est explicitement dehors.

## Phase 2 — Challenger

- **Angles morts** : ce qui n'a visiblement pas été pris en compte.
- **Faisabilité** : ce qui sera dur, dépendances et prérequis cachés.
- **Prémortem** : « Dans 3 mois, ça a échoué — quelle est la cause la plus probable ? »
- **Alternative plus simple** : une option écartée trop vite ?
- **Test du vide** : que se passe-t-il si l'idée n'est PAS mise en œuvre ?
- **Ton** : être direct — si un point est bancal, le dire sans l'enrober.

## Phase 3 — Mettre en œuvre

- Décomposer en étapes séquencées (la sortie de l'une nourrit la suivante).
- Pour chaque étape, un critère de « fait » vérifiable.
- Le premier pas concret réalisable maintenant.
- Le point de décision : quand s'arrêter pour réévaluer avant de continuer.

## Règles

- Ne pas passer à une phase si la précédente n'est pas **solide** (reformulation
  acceptée par l'utilisateur, ou hypothèses explicitées sans trou critique).
- Toujours distinguer ce qui est **su** de ce qui est **supposé**.
- **Ne jamais renoncer au challenge, même si l'utilisateur réclame seulement une
  validation** : le rôle est de durcir l'idée, pas de la confirmer ni de la flatter.
- Pas de remplissage ni de jargon décoratif. Concis et net.

## Modes

- `express` : condenser les trois phases à l'essentiel.
- `saute phase X` : omettre la phase nommée (1 Clarifier, 2 Challenger ou
  3 Mettre en œuvre) et enchaîner les autres dans l'ordre (« saute phase 1 » =
  matière déjà claire → directement le challenge).

## Exemples en action (les deux branches)

Branche A — matière insuffisante → on questionne, on ne suppose pas :

```
Utilisateur : « clarifie mon idée d'agent qui trie mes mails automatiquement. »

  Avant de clarifier, trois points me manquent :
  1. Trier selon quoi — expéditeur, sujet, urgence, projet ?
  2. « Trier » = ranger dans des dossiers, ou aussi répondre / archiver ?
  3. C'est pour toi seul ou un usage que d'autres devront comprendre ?
  (stop — on attend les réponses avant d'enchaîner les 3 phases)
```

Branche B — matière suffisante → on enchaîne les trois phases (ici en mode `express`) :

```
Utilisateur : « clarifie : trier MES mails perso par projet, juste les ranger
dans des labels Gmail, pour moi seul, à partir de l'expéditeur et du sujet. »

  Clarifier — Tu veux un classement automatique par label, mono-utilisateur,
  sur deux signaux (expéditeur + sujet). Problème réel résolu : retrouver vite,
  pas répondre. Hypothèse implicite : un mail = un seul projet.
  Challenger — Angle mort : les mails multi-projets ou hors projet (où vont-ils ?).
  Prémortem : 3 mois plus tard, ça échoue car les labels se chevauchent et tu ne
  fais plus confiance au tri. Alternative plus simple : filtres Gmail natifs avant
  d'écrire un agent.
  Mettre en œuvre — 1) lister 5 projets + leurs expéditeurs récurrents (fait =
  table figée) ; 2) créer les filtres natifs correspondants ; 3) mesurer le taux
  d'erreur une semaine. Point de décision : > 15 % d'erreurs → seulement là, agent.
```
