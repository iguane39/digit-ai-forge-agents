---
name: forge-brief
description: Produit des briefs d'exécution au format canonique en 8 sections pour remettre un chantier à un exécutant (Claude Code ou autre agent) — documents de référence à l'itération exacte, décisions sourcées, prérequis vérifiables, plan phasé à critères de sortie binaires, gates de validation, écarts anti-drive-by, restitution avec preuves. Use when / déclencher dès que l'utilisateur demande un brief d'exécution, un plan d'implémentation à remettre à Claude Code, un handoff de chantier, un cahier de consignes d'exécution, ou veut transformer des décisions tranchées en consignes exécutables pour un agent. Ne pas déclencher pour cadrer une idée encore floue (→ clarifie-une-idee), construire un skill (→ write-a-skill), ni auditer un livrable existant (→ quality-oracles).
metadata:
  version: 1.0.0
---

# forge-brief — briefs d'exécution canoniques

Un brief d'exécution est l'artefact de handoff entre des décisions tranchées et un exécutant.
Il contient **tout** ce que l'exécutant doit savoir — jamais « voir la conversation ».

## Quick start

1. Vérifier le prérequis d'entrée : **les décisions sont tranchées**. S'il reste des arbitrages
   ouverts, les présenter en liste indicée (a, b, c…) et s'arrêter — un brief ne se rédige pas
   sur du flou (frontière clarifie-une-idee).
2. Collecter les sources : documents de référence (retenir **la dernière itération** de chaque —
   suffixe de nommage le plus élevé — et exclure explicitement les antérieures), décisions et
   leurs origines (document + §, ou échange daté).
3. Remplir le gabarit 8 sections : [references/gabarit-brief.md](references/gabarit-brief.md).
4. Passer les gates de sortie (§ ci-dessous), livrer sous le nommage
   `Digit-AI - Brief {Contexte} - {Chantier} - {AAAAMMJJ}{a,b,c…}.md`.
   Une révision **remplace** la précédente et le dit dans son en-tête.

## Règles dures

- **Décision sans source = « à arbitrer »** — jamais inventée, jamais comblée par une hypothèse.
- **Critères de sortie binaires** pour chaque phase — aucun « faire au mieux », aucun critère
  d'appréciation. Un critère non binarisable se reformule ou remonte en arbitrage.
- **Aucun chiffre non tracé** : montants, TJM, volumes sans source → placeholder.
- **Un brief = un exécutant + un périmètre.** Chantiers multiples : une section par chantier,
  dépendances explicites entre eux.
- **Anti-drive-by des deux côtés** : le brief liste les zones interdites de modification ; il
  impose à l'exécutant de **lister et remonter** les découvertes hors périmètre, jamais de les
  corriger.
- **Date réelle du jour** vérifiée pour l'en-tête — jamais d'année supposée.

## Gates de sortie (avant toute remise)

1. Auto-contrôle : les 8 sections du gabarit sont présentes et non vides ; chaque décision du §3
   porte une source ; chaque phase du §5 porte un critère binaire.
2. `run-oracles` (skill quality-oracles) exécuté sur le fichier — verdict CONFORME exigé ;
   un FAIL se corrige, ne se contourne pas.

## Frontières

- **clarifie-une-idee** : amont (idée → cadrage). forge-brief : aval (décisions → handoff).
- **write-a-skill** : construit des skills. forge-brief peut produire un brief *demandant* d'en
  construire un — le brief référence alors write-a-skill dans ses prérequis.
- **quality-oracles** : consommé comme gate ; la structure du gabarit est conçue pour un futur
  `oracle-brief` (write-an-oracle, règle §4).
- **pilote-de-mission** (à venir) : le gabarit et les règles vivent dans `references/` pour être
  absorbables comme module de handoff sans réécriture.

## Exemple minimal

Demande : « prépare le brief pour que Claude Code implémente les phases P1 à P3 du cadrage X ».
→ Vérifier que les arbitrages du cadrage X sont tranchés ; sinon liste indicée et stop.
→ Références : cadrage X à sa dernière itération (les précédentes exclues nominativement).
→ Décisions : tableau sourcé (« D6 — §2 du cadrage X, tranché le JJ/MM/AAAA »).
→ Phases P1–P3 recopiées avec leurs critères binaires ; gates par phase ; écarts ; restitution.
→ run-oracles CONFORME, puis remise.

Extrait attendu au §3 du brief produit :

```md
| # | Décision | Source |
|---|---|---|
| D6 | Nom du skill : forge-agents | Cadrage X §2, tranché le 21/07/2026 |
| D8 | Emplacement du registre | À arbitrer — bloque P2 |
```
