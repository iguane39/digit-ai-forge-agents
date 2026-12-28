---
name: forge-agents
description: Skill méta multi-agents — découpe un workflow en étapes, dérive les agents spécialisés justifiés (outils, arbitre ou parallélisme distincts), produit leurs définitions au format agent.def et les compile en subagents Claude Code ; référentiel d'exigences A0 en amont, recette C2 à oracles exécutés en aval, ledger de run persisté. Exécution : run parallèle sous Claude Code, ou run-sequentiel dégradé assumé dans claude.ai (artefacts et oracles réels, isolation comportementale, limites consignées au ledger). Use when / déclencher dès que l'utilisateur veut agentifier un workflow, créer des agents spécialisés pour un chantier, découper une mission en agents, orchestrer plusieurs agents sur des livrables, ou qu'un skill pair escalade une tâche justifiant plusieurs agents. Ne pas déclencher pour une boucle mono-agent auto-arbitrée (→ la-boucle) ni pour le brief de handoff d'un chantier (→ forge-brief).
metadata:
  version: 1.14.0
---

# forge-agents — skill méta multi-agents

> **Statut : DORMANCE ASSUMÉE (décision TF-0025, 11/08/2026).** Dernier run réel : T-0100
> (workflow jouet, 24/07) — aucun chantier n'a réclamé de compilation d'agents depuis :
> l'orchestration réelle passe par l'Agent tool et les campagnes mandatées, qui suffisent
> aux besoins constatés. Le skill reste installé, testé par le self-test du poste et
> réactivable tel quel ; toute reprise commence par rejouer un run jouet (mode `run`,
> gates G1-G3) avant un chantier réel. Ni maintenance active, ni évolutions planifiées.

Le nombre d'agents n'est jamais fixé a priori : il sort du découpage. Une étape ne devient un
agent que si elle le mérite (critère à 3 conditions) ; sinon elle reste dans l'orchestrateur.

## Quick start

1. Identifier le mode : `decoupage` (défaut), `definitions`, `run` (Claude Code, parallèle),
   `run-sequentiel` (claude.ai, dégradé assumé — [references/run-sequentiel.md](references/run-sequentiel.md)).
   Ne **jamais** prétendre à un run Claude Code hors de ce substrat.
2. Dérouler les phases P0 → A0 → A → B → C → C2, dans l'ordre — seule P0 est sautable, par
   bypass explicite (workflow déjà fourni) ; les cinq suivantes jamais —
   détail : [references/phases.md](references/phases.md) :
   **P0** imagination du workflow : 2-5 candidats orthogonaux, divergence déléguée au module
   axes-de-divergence.md de challenge-un-prompt, main rendue avant découpage ·
   **A0** référentiel d'exigences du livrable final (binaires/mesurables, figé, validé par
   l'humain) · **A** découpage : critère « mérite un agent » par étape, validation humaine en un
   tour · **B** génération des `agent.def` ([references/agent-def.md](references/agent-def.md)) ·
   **C** orchestration + ledger · **C2** recette contre A0, oracles exécutés.
3. Sous Claude Code, compiler les définitions en subagents :

```bash
node scripts/compile-agent-def.mjs defs/*.yaml --out .claude/agents/
node scripts/ledger.mjs verify <dossier-projet>/ledger.jsonl
node scripts/ledger.mjs consigner <dossier-projet>/ledger.jsonl -- node <lanceur> <cible>  # une entrée oracles_verdict PAR oracle (TF-1319)
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"run_close","statut":"pret_client",…}'  # joue R-61 bis du pilot avant d'écrire, refuse sur FAIL (TF-2152)
node scripts/ledger.mjs append <dossier-projet>/forge/hors-run.jsonl '{"type":"retour",…}'  # sans run ouvert : retour, question_humain, reponse_humain, demande_humain, rectification_retour, rectification (TF-2245) ; tout autre type est refusé hors du vocabulaire du pilot
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"anteriorite_ledger","avant":"<date ISO>","cause":"<≥ 20 caractères>"}'  # le remède que prescrit R-42 du pilot : couvre en [ANTÉRIORITÉ] un saut de seq en avant, une collision de seq ou un recul d'horodatage antérieurs à la date (TF-2494, TF-2540) ; l'autre voie, une rectification_horodatage qui nomme le seq qui suit la lacune
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"lot_remis","lot":"<nom du lot>","sas":"<dossier du sas>","verdict":"PASS"}'  # la REMISE d'un lot de retours au sas du pilot (TF-2652, TF-2686) : un type, pas un `retour` (le hook de fin de tour du pilot lirait un retour orphelin) ; refusé au journal hors run. `append` refuse aussi, avant d'écrire et quel que soit le schéma, une clé « champ » et un `oracles_verdict` sans `oracle` ou sans `verdict` (TF-2686, comme `ledger.py`)
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"decision_retiree","decision":"D-12","cause":"<≥ 20 caractères>"}'  # une décision posée et retirée sans réponse : lib-decisions du pilot cesse de la rappeler ; `decision`, `decisions` ou `decisions_retirees` au format D-N, chaîne ou liste (TF-2527)
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"rectification_retour","seq_vise":12,"champ":"verdict","valeur":"FAIL","cause":"…"}'  # corrige par ajout une valeur d'une entrée `retour` déjà écrite (TF-2913) : refusée sans `seq_vise` numérique (le seq de l'entrée rectifiée) ou sans `champ` ; mêmes noms de champs que `gabarits/ledger.py` du pilot
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"rectification","corrige_seq":12,"champ":"heure","valeur":"10:15","cause":"<≥ 20 caractères>"}'  # corrige par ajout le champ faux d'une entrée de N'IMPORT QUEL type (TF-3009) : refusée avant d'écrire sans `corrige_seq` numérique qui vise une entrée du MÊME journal, sans `champ` (ni `seq`, `ts`, `type`, `rectifie` : l'identité de l'entrée), sans `valeur` ou à cause courte ; admise au journal hors run. Chaque entrée écrite porte `session` et `session_source` (TF-2822 : `FORGE_SESSION_ID`, puis `CLAUDE_CODE_SESSION_ID` héritée, sinon `inconnue`), comme `ledger.py`
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"question_humain","decisions_posees":{"D-12":"<la question ?>"}}'  # refusée avant d'écrire (TF-3080, parité avec TF-3078 de `ledger.py`) quand elle nomme un D-N que le ledger du run, le journal hors run ou le registre commun du poste (pour une AUTRE question) portent déjà ; le numéro se réserve par `reserver-decision.mjs` du pilot
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"oracles_verdict","etape":"x"}' --essai  # MODE D'ESSAI (TF-2549) : joue tous les contrôles et montre l'entrée (sortie standard : l'entrée seule, en JSON ; l'annonce « [ESSAI] » sur l'erreur standard, comme `ledger.py`, TF-2575), n'écrit rien (ni journal, ni verrou) ; vaut aussi pour `consigner` ; un agent en lecture seule teste l'écrivain par `--essai`, jamais sans
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"rectification_doublon","entrees":[{"seq":<copie>,"doublon_de":<source>,"cause":"…"}]}'  # désigne un doublon déjà écrit, par ajout, vérifié identique à sa source ; `append` refuse désormais une entrée identique (hors seq et ts) à une autre du même run (TF-2424)
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"rectification_horodatage","entrees":[{"seq":3,"ts_consigne":"<ts de l entrée visée, tel qu écrit>","ts_reel_estime":"2026-01-01T12:30:00Z","cause":"…"}]}'  # déclare un écart d'horodatage, de collision ou de saut de seq ; `append` refuse avant écriture une rectification sans `entrees`, sans l'un des quatre champs, au `seq` non entier ou < 1, ou dont `ts_reel_estime` n'est pas un instant (date ET heure ISO 8601) — `verify` et R-42 du pilot la tiendraient pour sans effet (TF-2586, TF-2587)
node scripts/ledger.mjs append <dossier-projet>/forge/ledger.jsonl '{"type":"etape_close","resume":"11 demandes recomptées par requête"}'  # un chiffre écrit sans provenance ni « non mesuré » est RAPPELÉ [RAPPEL S90] (l'entrée est écrite) : un compte se relève à la source (TF-2425)
node scripts/retablir-pseudonymes.mjs --table <table.json> [--fichier <réponse>]  # pseudonymes rétablis PAR MOTIF, crochets perdus admis (TF-2163)
node scripts/self-test.mjs   # fixtures verte/rouges — à rejouer après toute modification
node scripts/otlp-project.mjs <dossier-projet>/ledger.jsonl --out spans.json  # TF-0106 (1)
bash scripts/self-test-gate-budget.sh   # gate G0 budget, TF-0106 (2) — isolé, QUEUE_DIR temporaire
node scripts/banc-metier.mjs jouer <dossier-jeu> --configurations <fichier.json> --passage <dossier> --plafond <appels>  # rejoue un jeu de cas figé sur plusieurs configurations et rend l'écart (TF-3507 du pilot)
```

4. Invocation par un skill pair (dont l'escalade la-boucle) :
   [references/contrat-invocation.md](references/contrat-invocation.md).
5. Observabilité et gouvernance de coût (TF-0106, V0) : projection OTLP GenAI du ledger
   ([references/otlp-genai.md](references/otlp-genai.md)), gate de budget G0
   ([references/gate-budget.md](references/gate-budget.md)), oracle de régression des sorties
   d'agents `scripts/oracle-agent-evals.mjs` (fixtures `fixtures/agent-evals/`).
6. Banc d'évaluation métier (1.14.0, TF-3507 du pilot) : le même jeu de cas figé rejoué sur plusieurs
   configurations, un témoin privé de contexte qui doit perdre, l'écart et le coût au bilan ; modèles
   Claude seuls, sur l'abonnement — [references/banc-metier.md](references/banc-metier.md).

## Critère « mérite un agent » (porte d'entrée unique)

Une étape devient un agent **si et seulement si** au moins une condition est vraie :
1. **outils/permissions distincts** du reste du workflow ;
2. **arbitre distinct** — son « fini » est testable indépendamment ;
3. **parallélisable** sans dépendance d'entrée.

Sans condition : étape d'orchestrateur. Chaque agent proposé en phase A affiche sa condition —
garde-fou contre la spécialisation fantôme.

## Règles dures

- `agent.def` : **6 champs obligatoires maximum** ; optionnels : `parallel`, `skill`, `expert_refs`,
  `provenance`, `modele`, `effort`, `ledger` ; champ inconnu = refus (fail-closed, appliqué par le compilateur).
- `modele` porte un **nom de famille** (`haiku` | `sonnet` | `opus` | `fable` | `inherit`), choisi
  par le rôle selon le routage du pilot ; absent, il vaut `sonnet`. Un identifiant de version est
  refusé : le nom de famille suit la dernière version (D-1 (a) du pilot, 25/09/2026).
- `effort` (`low` | `medium` | `high` | `xhigh` | `max` | `inherit`) se déclare par agent ; absent,
  il vaut `high`, retenu sur les 6 tâches du rejeu D-6 (a) du pilot (TF-1561).
- `ledger` (`ecriture` | `rapport`) dit qui écrit le ledger du run ; `rapport` pour un agent dont le rapport
  est la seule sortie (la session écrit le ledger) ; absent, `ecriture` (TF-2620).
- Arbitres **figés avant le premier run**, arbitrage à charge : ✓ seulement avec preuve citable.
- Tout ce qui traverse une frontière entre agents est un **artefact nommé** avec en-tête de
  provenance — jamais un état conversationnel implicite. Un ✗ traverse, jamais masqué.
- Une façade ne peut que **restreindre** les permissions d'un agent, jamais les élargir.
- Ledger **append-only persisté dans le dossier du projet** ; `ledger.mjs verify` avant restitution.
- Proportionnalité : workflow simple à livrable unique → A0 ≤ 5 exigences, C2 en une passe.
- Fail-closed sur toute ambiguïté du graphe (sortie orpheline, dépendance circulaire → stop).

## Frontières

- **la-boucle** : mono-agent ; escalade vers forge-agents une seule fois, au cadrage — les agents
  instanciés n'héritent jamais de la clause d'escalade (anti-circularité, sens unique).
- **forge-brief** : handoff d'un chantier ; consommable en entrée de A0, jamais l'inverse en run.
- **quality-oracles** : consommé par la recette C2 (oracles par type de livrable).
- **experts-forge** : consommé via `expert_refs` (fiches en statut « ok » uniquement).
