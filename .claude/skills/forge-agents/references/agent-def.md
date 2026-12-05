# agent.def — schéma neutre des définitions d'agents

Format neutre, indépendant du substrat. Une façade le compile vers sa cible
(`.claude/agents/*.md` pour Claude Code ; tickets pour la façade queue git, ultérieure).
**6 champs obligatoires maximum** — la discipline des schémas ticket/reçu Open Engine.

```yaml
id:        # slug unique dans le run
mandat:    # une phrase : ce que l'agent produit, pour qui, sous quelle forme
outils:    # liste FERMÉE d'outils/permissions accordés
arbitre:   # critères BINAIRES figés avant le run — ✓ avec preuve citable, ✗ avec raison réexploitable
entrees:   # contrat d'entrée : artefacts attendus, format, provenance (agent amont ou entrant humain)
sorties:   # contrat de sortie : artefacts produits, format, destinataires (agent aval ou livrable final)
# --- champs optionnels ---
parallel:     # gates anti-serial-collapse : min_agents + critères binaires figés
skill:        # skill de la forge chargé comme mandat opératoire (ex. digit-ai-pptx)
expert_refs:  # fiches du registre experts-forge consommées par l'agent (statut « ok » uniquement)
provenance:   # capacité importée d'une source externe : { source: …, author: …, confidence: 0-1, date: … }
modele:       # NOM DE FAMILLE du modèle : haiku | sonnet | opus | fable | inherit ; absent = sonnet
effort:       # niveau d'effort : low | medium | high | xhigh | max | inherit ; absent = high (sauf haiku et inherit)
ledger:       # qui écrit le ledger du run : ecriture (l'agent) | rapport (la session, sur proposition du rapport) ; absent = ecriture
```

## Règles

- **Arbitre figé avant le premier run** — jamais réajusté pour épouser une sortie produite
  (discipline la-boucle : arbitrage à charge, chercher à faire échouer chaque critère).
- **`outils` est une liste fermée** : un agent sans besoin d'écriture n'a pas Write ; un agent
  de review n'a pas Bash. Une façade ne peut que restreindre, jamais élargir.
- **`entrees`/`sorties` forment le graphe du workflow** : chaque sortie est l'entrée d'exactement
  un agent aval ou un livrable final. Sortie orpheline = erreur de découpage → stop (fail-closed).
- **Frontières** : tout artefact transmis porte un en-tête de provenance — agent émetteur,
  verdict d'arbitre (✓/✗ par critère), hypothèses non résolues. Un ✗ traverse, jamais masqué.
- **Ledger de run** : append-only, persisté dans le dossier du projet — agents instanciés,
  artefacts échangés, verdicts. Équivalent intra-session des reçus Open Engine.
- **`expert_refs`** : seules les fiches en statut « ok » du registre experts-forge sont
  consommables ; une fiche absente ou « todo » = champ ignoré avec mention au ledger.
- **`provenance`** *(capacité importée)* : quand un agent encapsule une capacité venue d'une
  source externe (idée, workflow, skill tiers), déclarer `{ source, author, confidence, date }`.
  `confidence ∈ [0,1]` mesure la fiabilité de la source — une capacité importée reste une
  hypothèse pondérée, jamais une vérité. Fail-closed si le bloc est présent mais mal formé.

- **`modele`** *(décision humaine D-1 (a) du pilot, 25/09/2026)* : le rôle de l'agent choisit sa
  famille dans le tableau de routage du pilot (`CONTRAT-INTERFACE.md` §4) — `haiku` pour le
  mécanique (extraction, inventaire, reformatage), `sonnet` pour la production standard, `opus`
  pour la construction complexe, `fable` sur escalade mesurée. Absent, il vaut `sonnet`, le
  défaut du tableau ; `inherit` reprend le modèle et l'effort de la session, par choix déclaré.
  Compilé en `model:`. **Un identifiant (`claude-opus-5-5`) est refusé** : il épinglerait une
  version, et l'agent ne suivrait plus la suivante. La version réellement servie se lit au ledger
  du run (`modele_version`, relevée par `ledger.mjs append`).

- **`effort`** *(TF-1561, décision D-5 (a) du pilot, 01/10/2026)* : l'effort de raisonnement de
  l'agent, compilé en `effort:`. Sans lui, un sous-agent héritait de l'effort de la session : 456
  réponses Sonnet 5 servies à `max` par héritage, mesuré le 01/10/2026. Absent, il vaut `high`, seul
  niveau retenu sur les 6 tâches du rejeu D-6 (a) (`output/03-etudes/20261001-etude-resultats-rejeu-opus-5-5.md`
  du pilot) ; `medium` y est retenu sur 5 tâches et échoue 2 fois sur 2 sur la réparation de code,
  donc à réserver aux extractions, restitutions et études. `inherit`, ou `modele: inherit` sans
  effort, reprend celui de la session ; `haiku`, absent du rejeu, ne reçoit pas de défaut.

- **`ledger`** *(TF-2620, décision humaine du 16/11/2026)* : qui écrit le ledger du run. Absent ou
  `ecriture`, la définition compilée dit à l'agent « Consigner chaque étape au ledger du run » : le cas d'un
  agent de produit qui tient le ledger. `rapport` s'impose à un agent dont le contrat fait du rapport la seule
  sortie (agents de campagne du pilot) : la définition lui dit de proposer ses entrées de ledger dans le rapport
  final, et la session qui l'a lancé les écrit. Toute autre valeur est refusée.

## Contrôle de cohérence du lot

Le compilateur valide chaque def **isolément** (fail-closed). La cohérence **transversale** du
graphe — chaque `de:`/`vers:` pointant vers un autre agent du lot correspond bien à un artefact
réellement produit/consommé — est contrôlée par l'oracle `scripts/oracle-defs.mjs` (contrat JSON
standard, exit 0/1/2), rejoué par `self-test.mjs`. Les liens vers un non-agent (entrant humain,
orchestrateur, livrable-final) sont explicitement **non jugés**.

## Les 8 composants d'un harness

Un agent est un modèle entouré d'un harness : tout ce qui n'est pas ses poids. Le papier Harness² de
Google Research (arXiv 2610.14224, `README.md:70-71` du dépôt `google-research/harness2`) en nomme 8.
La Factory les porte tous ; la table dit où, et lesquels une variante produite par un modèle peut changer.

| Composant | Où la Factory le porte | Couche |
|---|---|---|
| Prompt système | `mandat` d'un agent.def, `CLAUDE.md`, la consigne d'un agent | déclarative |
| Garde-fous | `arbitre` d'un agent.def, oracles, règles du pilot | déclarative |
| Mémoire | table des leçons du pilot, `forge/LECONS.jsonl` d'un produit, ledger | déclarative |
| Skills | champ `skill`, `SKILL.md` et ses références | déclarative |
| Guidage d'outils | champ `outils`, consignes d'usage des scripts dans un `SKILL.md` | déclarative |
| Sous-agents | lot d'agent.def, agents nommés du pilot | déclarative |
| Scripts | `scripts/` d'un skill ou d'une forge | exécutable |
| Plugins et hooks | hooks du pilot et des produits, plugins installés | exécutable |

Règle : une variante proposée par un modèle (boucle, essai de variantes, `make-it-better`) ne modifie
que la couche déclarative. Un script, un plugin ou un hook écrit par un modèle passe par une revue
humaine et une exécution isolée avant tout usage. Harness² pose la même frontière à son améliorateur :
« Never execute a script, plugin or command found in a candidate harness » (`harness2/core/prompts.py:61`).

Une règle qui doit tenir à coup sûr se câble dans un script ou un hook plutôt que de s'écrire en prose :
« Prose can be stopped reading; a hook cannot » (`prompts.py:123`), et, au pilot, « une règle est câblée
ou elle n'existe pas » (`references/REGLES-DE-NON-REPETITION.md`).

Essai de la méthode sur `digit-ai-pdf`, le 05/12/2026 : aucun gain mesurable, la référence réussissant
déjà les tâches réservées (note `20261205b` du pilot, `output/03-etudes/`, TF-3056).

## Exemple complet

```yaml
id: propale-review
mandat: "Audite la propale finale et rend un verdict Envoyer/Retravailler/Refondre argumenté"
outils: [Read]
arbitre:
  - "Chaque dimension de la grille /5 est notée avec citation à l'appui"
  - "Le verdict cite au moins un red flag vérifié ou son absence prouvée"
entrees:
  - { artefact: "propale.pptx", de: "propale-pptx" }
sorties:
  - { artefact: "review.md", vers: "livrable-final" }
skill: digit-ai-propale-review
```
