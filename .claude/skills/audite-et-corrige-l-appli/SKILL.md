---
name: audite-et-corrige-l-appli
description: >
  Audit itératif d'une application jusqu'à zéro anomalie : détecte les
  anomalies, les corrige par modifications chirurgicales, redéploie, re-détecte
  les anomalies restantes, et recommence jusqu'à correction complète. Boucle
  bornée avec un ledger de convergence (anti-régression, escalade si la boucle
  ne converge pas), branchée sur des sources de détection réelles (suite de
  tests, CI, logs, monitoring), et stack-agnostique. Use when / déclencher dès
  que l'utilisateur veut auditer et corriger une application en boucle, détecter
  et corriger des bugs jusqu'à stabilisation, fiabiliser une appli par cycles
  correctifs avec redéploiements, ou itérer détecter-corriger-redéployer jusqu'à
  zéro anomalie. Compose avec karpathy-coding-discipline pour la chirurgie du
  code et la-boucle pour l'arbitrage silencieux. Ne pas déclencher pour une
  correction unique et triviale (un seul bug évident, sans cycle ni
  redéploiement), ni pour le simple audit statique d'un repository
  (github-repo-analyzer).
metadata:
  version: "1.0.0"
---

# Audite et corrige l'appli

Discipline de boucle pour amener une application à zéro anomalie : on détecte,
on corrige, on redéploie, on re-détecte, et on recommence jusqu'à convergence.
La valeur n'est pas dans un correctif isolé mais dans le cycle borné et vérifié
qui ne s'arrête qu'une fois l'appli stable. Compose avec
`karpathy-coding-discipline` (chirurgie du code) et `la-boucle` (arbitrage).

## Avant de boucler — le cadrage

Quatre décisions à figer une fois, avant le premier cycle :

- **Ce qui compte comme anomalie** : erreur runtime, test rouge, régression,
  lint bloquant, alerte de monitoring — et le **seuil de gravité** qu'on traite.
- **« Correction complète »** = condition d'arrêt nette, pas floue. Défaut :
  zéro anomalie ≥ seuil sur **deux détections consécutives** (la confirmation
  élimine les faux verts).
- **Sources de détection réelles** : suite de tests / CI / logs / monitoring.
  Jamais « regarde si ça tourne » à l'œil.
- **Borne** : `N_max` itérations (défaut 5) + **escalade** si non-convergence.

## La boucle — un tour

```text
1. DÉTECTER       collecter les anomalies depuis tests/CI/logs/monitoring → ledger
2. PRIORISER      trier par gravité ; traiter le lot ≥ seuil
3. CORRIGER       un correctif ciblé par anomalie (chirurgie, zéro refactor opportuniste)
4. VÉRIFIER LOCAL relancer la détection en local ; rien n'est « fermé » sans re-test
5. REDÉPLOYER     seulement si vert en local ; garde-fou avant push, rollback prêt
6. RE-DÉTECTER    après deploy → MAJ ledger : fermées / restantes / régressions
→ reste-t-il des anomalies ≥ seuil ? on recommence.
→ sinon, détection de confirmation, puis fin.
```

## Garde-fous — ce qui sépare la boucle d'un fix-and-pray

- **Re-vérification obligatoire** : jamais « corrigé » sans re-détection après
  déploiement. Le local qui passe ne suffit pas.
- **Anti-régression** : une anomalie fermée qui réapparaît est une régression →
  priorité haute, on ne sort pas de la boucle tant qu'elle est ouverte.
- **Chirurgie** : périmètre minimal par correctif ; la discipline de
  modification est déléguée à `karpathy-coding-discipline`.
- **Fail-closed sur l'irréversible** : un redéploiement en production est
  quasi-irréversible → validation explicite avant push si aucun rollback
  automatique n'est en place.
- **Borne stricte** : à `N_max` sans convergence, on s'arrête, on livre le
  ledger et on escalade. Jamais dépasser la borne en silence.

## Le ledger de convergence

Le script tient le journal des anomalies entre les itérations : il borne la
boucle et détecte les régressions de façon déterministe.

```bash
python scripts/iteration_ledger.py open   --id BUG-123 --sev high --iter 1
python scripts/iteration_ledger.py close  --id BUG-123 --iter 2
python scripts/iteration_ledger.py status --max-iter 5 --threshold medium
# → verdict CONTINUE / STOP / ESCALATE + anomalies restantes + régressions
python scripts/iteration_ledger.py status --max-iter 5 --output json  # verdict machine
python scripts/iteration_ledger.py self-test                          # auto-validation
```

Le verdict **STOP** signale la **première** détection propre : il déclenche la
détection de confirmation, il ne clôt pas la boucle à lui seul. La fin n'est
actée qu'après ce second passage propre consécutif (cf. condition d'arrêt).

## Restitution

À la fin (convergence ou borne atteinte) : un état net — anomalies fermées,
restantes avec leur gravité, régressions rencontrées, nombre d'itérations
consommées. Si l'arrêt est dû à la borne : ce qu'il reste à trancher, remonté à
l'humain.
