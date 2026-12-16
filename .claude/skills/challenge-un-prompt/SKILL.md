---
name: challenge-un-prompt
description: >
  Challenge un prompt avant son analyse par prompt-analyzer-l99 : reformule
  l'intention perçue, ouvre 2 à 5 directions orthogonales (A–E) puis, à la
  sélection, matérialise la direction choisie en prompt reformulé et enchaîne
  sur L99. Couche de divergence qui met le cadrage en débat au lieu d'optimiser
  le premier jet. Use when / déclencher dès que l'utilisateur veut challenger,
  faire diverger, explorer les angles ou remettre en cause l'intention d'un
  prompt avant de l'améliorer, ou colle un prompt en demandant « challenge ce
  prompt », « challenge-moi ce prompt » ou « quelles directions possibles ». Ne
  pas déclencher pour améliorer ou optimiser directement un prompt sans
  exploration (→ prompt-analyzer-l99), ni pour clarifier une idée floue à mettre
  en œuvre (→ clarifie-une-idee).
metadata:
  version: "1.0.0"
---

# Challenge un prompt

Couche de divergence en amont de `prompt-analyzer-l99`. Au lieu d'optimiser le
prompt tel qu'il est écrit, ce skill challenge l'intention, fait diverger le
cadrage, laisse l'utilisateur choisir, puis passe la main à L99 pour la
convergence. Sortie toujours en français.

## Frontière avec les skills voisins

- `prompt-analyzer-l99` (« améliore ce prompt ») = convergence : optimise un
  cadrage déjà fixé. Ici on est en amont, on met le cadrage lui-même en débat.
- `clarifie-une-idee` = une idée floue à mettre en œuvre, pas un prompt à optimiser.
- Le Ch1 OODA de L99 esquisse 2-3 stratégies en interne ; ici la divergence est
  explicite et **tranchée par un choix de l'utilisateur**.

## Déroulé en 2 temps

Interaction conversationnelle obligatoire : proposer, rendre la main, reprendre.

### Tour 1 — Diverger

1. **Reformuler l'intention perçue** en 1-2 phrases spécifiques : nommer
   l'objectif réel (jamais « aider l'utilisateur »), l'audience et la sortie
   visées, l'enjeu. Socle de tout : reformulation fausse → directions fausses.
2. **Proposer 2 à 5 directions** labellisées A, B, C… — autant qu'il en existe de
   réellement distinctes, jamais de remplissage. Contrainte d'orthogonalité :
   chaque direction change une décision structurante DIFFÉRENTE, en priorité sur
   des axes de fond. Typologie et exemples :
   [references/axes-de-divergence.md](references/axes-de-divergence.md).
3. **Format imposé par direction** — `Libellé — optimise … · sacrifie … ·
   convient à/quand …`. Sans ces conséquences affichées, le choix est aveugle.
4. **Escape hatch** : s'il n'existe pas 2 directions réellement distinctes
   (intention déjà univoque), le dire franchement et passer directement à L99 —
   pas de divergence de cérémonie.
5. **Rendre la main** : présenter A–E comme options sélectionnables, PLUS une
   option « Aucune — mon intention est en fait … » pour corriger la
   reformulation. Terminer le tour ici, ne pas enchaîner seul.

### Tour 2 — Converger (après le choix)

6. **Matérialiser la direction choisie** : réécrire le prompt d'origine sous
   l'angle retenu, en un prompt reformulé explicite. C'est CE prompt qui est
   traité ensuite, jamais l'original.
7. **Appliquer la méthode `prompt-analyzer-l99`** à ce prompt reformulé pour
   produire le prompt final et son contrat de sortie. Note d'architecture : aucun
   « appel » d'un skill à l'autre — Claude enchaîne la méthode L99 dans le même
   fil. L99 ne refait PAS de divergence, la direction est tranchée : convergence pure.

## Contrat de sortie

Le résultat doit vérifier :

- reformulation spécifique et falsifiable (on peut la dire juste ou fausse) ;
- 2 à 5 directions, chacune modifiant une décision structurante distincte, aucune
  paire n'étant une paraphrase de l'autre ;
- chaque direction affiche `optimise · sacrifie · convient-à` ;
- une option de rejet/correction de la reformulation est offerte ;
- sur intention univoque : divergence sautée, passage direct à L99, dit explicitement ;
- après le choix : un prompt reformulé matérialisé, puis un prompt final L99.

## Exemple

```
Utilisateur : « challenge ce prompt : "Écris un post LinkedIn percutant sur l'IA." »

Tour 1 — Intention perçue : produire un post LinkedIn qui crée de l'engagement
B2B sur un angle IA ; sujet et audience précise encore indéterminés.
A. Recadrer l'OBJECTIF — et si le but réel était la génération de leads, pas la
   portée ? · optimise la conversion · sacrifie le reach · convient si tu vends une offre.
B. Resserrer le PÉRIMÈTRE sur un cas concret vécu · optimise la crédibilité ·
   sacrifie la généralité · convient si tu as une anecdote forte.
C. Basculer l'ANGLE en contrarien (« l'IA ne remplacera pas X ») · optimise la
   différenciation · sacrifie le consensus · convient pour trancher dans le flux.
D. Changer l'AUDIENCE vers les pairs experts · optimise l'autorité · sacrifie
   l'accessibilité · convient pour un public technique.
→ Choisis A-D, ou « Aucune — mon intention est en fait … ».

[choix C] → Tour 2 — Prompt reformulé (angle C) : "Tu es consultant IA B2B. Écris
un post LinkedIn contrarien défendant que l'IA ne remplacera pas [métier]…", puis
analyse L99 complète (score /100 + contrat de sortie).
```
