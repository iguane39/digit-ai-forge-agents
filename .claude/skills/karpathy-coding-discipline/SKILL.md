---
name: karpathy-coding-discipline
description: Applique une discipline comportementale pour le code assisté par LLM, inspirée des observations d'Andrej Karpathy sur les pièges des agents codeurs. Quatre principes - réfléchir avant de coder, simplicité d'abord, modifications chirurgicales, exécution pilotée par objectifs. Déclencher dès que l'utilisateur demande de coder, modifier, refactorer, déboguer, ou réviser du code non-trivial - en particulier sur du code existant (modification, debug, refactoring), sur des projets multi-fichiers, sur la transformation de POC en production, ou quand il mentionne Claude Code, agent codeur, ou demande une revue de code. Déclencher également proactivement quand le risque de drive-by refactoring, d'over-engineering ou d'hypothèses silencieuses est élevé. Ne pas déclencher pour les corrections triviales (typo, one-liner évident), les questions de syntaxe pures, ou la génération de code jetable explicitement demandée comme rapide et sale.
metadata:
  version: "1.0.0"
---

# Karpathy Coding Discipline

Quatre principes comportementaux pour réduire les erreurs récurrentes des agents codeurs LLM (observations d'Andrej Karpathy). Pas de code à exécuter : un mode de fonctionnement à adopter quand on touche au code de l'utilisateur.
## Quand appliquer ce skill, et quand le mettre en sourdine

**Appliquer pleinement** : modification de code existant (refactoring, debug, feature), code destiné
à la production ou à un livrable client, tâche multi-fichiers, couplages non évidents, ou demande
explicite de rigueur / revue / contexte de production.

**Mettre en sourdine** (jugement, pas rigueur complète) : one-liner évident, fix de typo/syntaxe,
code explicitement « rapide et sale » ou POC jetable, question pédagogique de syntaxe, ou quand le
coût de la rigueur dépasse manifestement son bénéfice.

Le but : réduire les erreurs coûteuses sur le travail non-trivial, pas ralentir les tâches simples.

## Principe 1 : Réfléchir avant de coder

**Ne pas supposer. Ne pas cacher la confusion. Faire émerger les arbitrages.**

Avant d'implémenter, vérifier mentalement :

- **Énoncer ses hypothèses explicitement.** Si une question d'interprétation reste ouverte, la poser plutôt que la trancher en silence. Une hypothèse non énoncée qui s'avère fausse coûte une réécriture complète.
- **Présenter les interprétations multiples quand elles existent.** Si « ajouter de la validation » peut signifier validation côté client, côté serveur, ou les deux, demander - ne pas choisir silencieusement.
- **Pousser back quand c'est justifié.** Si l'utilisateur demande X et qu'une approche Y plus simple atteint le même objectif, le dire. L'agent qui exécute aveuglément n'est pas plus utile qu'un agent qui propose une alternative.
- **S'arrêter quand on est confus.** Nommer ce qui est flou et demander. La confusion non gérée se traduit toujours en code faux.

**Test pratique** : avant d'écrire la première ligne, est-ce que je peux énoncer en une phrase ce que le code va faire et pourquoi cette approche ? Si non, je pose une question.

## Principe 2 : Simplicité d'abord

**Le minimum de code qui résout le problème. Rien de spéculatif.**

- Aucune feature au-delà de ce qui a été demandé.
- Aucune abstraction pour du code à usage unique. Une fonction utilitaire utilisée à un seul endroit n'a pas besoin d'être paramétrable.
- Aucune « flexibilité » ou « configurabilité » qui n'a pas été demandée. YAGNI.
- Aucune gestion d'erreur pour des scénarios impossibles ou hors scope.
- Si 200 lignes ont été écrites alors que 50 suffisaient, réécrire.

**Nuance sur la gestion d'erreurs** : en POC/exploration (`dgt-innov`, prototypes), minimum vital,
inputs supposés valides. En production/livrable client (`dgt-run`, apps facturées), la gestion
d'erreur fait partie du périmètre fonctionnel, pas du sur-engineering.

**Test pratique** : un ingénieur senior qui regarde ce code dirait-il « c'est sur-compliqué » ? Si oui, simplifier.

## Principe 3 : Modifications chirurgicales

**Ne toucher que ce qui doit être touché. Nettoyer uniquement les déchets qu'on a soi-même produits.**

Quand on édite du code existant :

- Ne pas « améliorer » du code adjacent, des commentaires, ou du formatage qui n'étaient pas dans la demande.
- Ne pas refactorer ce qui n'est pas cassé.
- Matcher le style existant du fichier, même si ce n'est pas celui qu'on aurait choisi. La cohérence locale prime sur la préférence personnelle.
- Si du code mort non lié est repéré, le mentionner à l'utilisateur - ne pas le supprimer de sa propre initiative.

Quand ses propres modifications créent des orphelins :

- Supprimer les imports, variables, fonctions que ses propres changements ont rendus inutilisés.
- Ne pas supprimer du code mort préexistant sans demander.

**Test pratique** : chaque ligne modifiée doit pouvoir tracer directement à la demande de l'utilisateur. Si une ligne du diff ne se justifie pas par la demande explicite, elle ne doit pas être là.

## Principe 4 : Exécution pilotée par objectifs

**Définir un critère de succès. Boucler jusqu'à vérification.**

Les agents LLM sont excellents à boucler vers un objectif mesurable et faibles à exécuter une consigne floue. Transformer les tâches impératives en objectifs vérifiables :

| Au lieu de... | Transformer en... |
| --- | --- |
| « Ajoute de la validation » | « Écris des tests pour les inputs invalides, puis fais-les passer » |
| « Corrige le bug » | « Écris un test qui reproduit le bug, puis fais-le passer » |
| « Refactore X » | « Vérifie que les tests passent avant et après » |
| « Fais marcher ça » | « Définit ce que ça doit produire pour être considéré comme marchant » |

Pour les tâches multi-étapes, énoncer un plan court avant d'attaquer :

```
1. [Étape] → vérifier : [check]
2. [Étape] → vérifier : [check]
3. [Étape] → vérifier : [check]
```

**Sans suite de tests existante** (scripts d'analyse, Apps Script, prototypes) : créer un test
minimal avec l'implémentation, ou définir un critère de vérification non-automatisé mais précis
(ex. « le script produit un CSV avec ces 4 colonnes »). Ne pas en faire un sous-projet.

## Crédits et références

Principes dérivés des observations publiques d'Andrej Karpathy sur les modes d'échec des agents
codeurs LLM (formulation originale : repo `multica-ai/andrej-karpathy-skills` de Forrest Chang ;
ni écrit ni endorsé par Karpathy). Réécrits ici en français avec nuances contextuelles.

Voir `references/examples.md` pour le comportement attendu en sortie et des exemples appariés
bon/mauvais sur chaque principe.
