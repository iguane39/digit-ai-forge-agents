---
name: todo
description: >
  Traite en boucle tous les retours et les TODOs d'un projet de la Factory Digit-AI, jusqu'à ce qu'une mesure
  exécutée dise qu'il ne reste rien pour la session. Au pilot : accueille et ingère les lots du sas, trie chaque
  candidat sous R-58, corrige les sujets « travail de la session » par vagues d'agents avec recette rejouée,
  confie au produit ce qui est à lui, pose au porteur ce qui lui revient, publie, re-mesure et recommence. Chez un
  produit : compile en lot les retours de son journal, remet les lots en attente, enregistre les demandes et
  travaux reçus. Ne porte aucune doctrine : il lit celle du pilot. Use when / déclencher dès que l'utilisateur
  écrit « TODO » ou « TODOs » en tête de message, « traite les retours et les TODOs », « tous les TODOs et
  retours », « vide la boîte des retours » ou « avance le registre ». Ne pas déclencher pour inscrire un seul
  sujet (→ todo/journaliser.mjs), pour la revue hebdomadaire (→ todo/revue-hebdo.mjs), ni pour une liste de
  tâches de code sans rapport avec la Factory.
metadata:
  version: "1.0.2"
---

# TODO — traiter les retours et le registre jusqu'à la file vide

Né de la consigne du porteur du 05/12/2026 : « Crée un skill TODO qui itère pour traiter tous les retours et les TODOs du projet ». Le 03/12/2026, une première passe s'était arrêtée sur 11 sujets encore dus, et la décision D-266 (a) a dû la relancer. Ici la boucle s'arrête sur la sortie d'un script, jamais sur l'impression d'avoir assez fait.

## 1. Mesurer, au début de chaque tour

```
node <skill>/scripts/etat-file.mjs           # depuis la racine du projet ouvert
node <skill>/scripts/etat-file.mjs --json    # tout, en une ligne JSON
```

`<skill>` est le dossier de ce fichier. Le script trouve le pilot (`$FORGE_ROOT`, parent du projet, `c:\dev\digit-ai-factory`, `~/.digit-ai-forge/`) et n'écrit rien. Au pilot, `reste` additionne les lots du sas d'arrivée (TF-3137), les défauts d'`oracle-boite-entree`, les sujets « travail de la session » et les candidats sans `ressort`. Chez un produit, il additionne les retours du journal sans lot, les lots `a_remettre` et les demandes reçues non enregistrées. Exit 0 : la boucle s'arrête. Exit 1 : un tour de plus. Exit 2 : le dire, avec les chemins essayés, et s'arrêter.

## 2. Avant le premier tour

- [ ] `git fetch` sur le pilot et sur chaque forge que la file vise ; un distant en avance se reprend avant toute écriture au registre.
- [ ] `ListAgents` : une autre session du même projet traite déjà la file ? Se la partager par identifiant (« je prends TF-a à TF-b »), annoncé par `SendMessage`, avant de toucher au sas ou au registre.
- [ ] Lire `references/TODO-FORGE.md` du pilot (écriture au registre, R12, R16) et la section R-58 de `REGLES-PROJET.md`.

## 3. Un tour au pilot

1. **Boîte** : `node todo/accueillir-lot.mjs`, puis `node todo/ingerer-lot.mjs <sidecar>` pour chaque sidecar. Un lot refusé pour sa forme s'annote et entre par `--derogation` (D-241 (a)) ; la cause remonte au producteur.
2. **Trier les candidats** sous R-58, du score le plus haut au plus bas. Ressort humain (dépense, publication, irréversible, doctrine, arbitrage, produit) : `fiche_decision` complète, le sujet reste candidat. Sinon : `decide`, avec le décideur « R-58, demande « <mots du porteur> » du JJ/MM/AAAA ».
3. **Router** chaque sujet « travail de la session » : correction au pilot ou dans une forge, travail confié au produit, attente déclarée, ou décision réservée. Table et formats : [references/routes.md](references/routes.md).
4. **Corriger par vagues** : sujets indépendants confiés en parallèle à des agents `campagne` (Sonnet), `constructeur` (Opus) sur complexité manifeste, sous `gabarits/AGENT-CAMPAGNE.md`. Cinq agents par vague au plus ; deux sujets qui touchent un même fichier vont au même agent.
5. **Clore sur preuve** : la session rejoue elle-même la recette que l'agent annonce. Clôture par `node todo/journaliser.mjs --fichier <evenements.json>`, avec `descente` (R12), puis `oracle-todo` PASS et vues régénérées.
6. **Publier** : forges et pilot sous mandat permanent (R-38 §6). `git commit --only -- <chemins>`, push sans filtre de sortie, envoi vérifié par `git rev-list @{u}..HEAD` à 0. Un skill modifié se propage par `node <pilot>/bootstrap.mjs --pull`.
7. **Retirer les arbres de la vague**, une fois la publication vérifiée : `node <pilot>/scripts/retirer-arbres-campagne.mjs --retirer --age-min 0 --arbre <copie>` pour chaque arbre `_wt-*` créé par la vague (D-281 (a) du 14/12/2026, R-29 point 6). L'outil garde, en le nommant, un arbre qui porte une modification, un commit non publié ou l'occupation d'une autre session vivante.
8. **Re-mesurer** (§1).

## 4. Un tour chez un produit

1. Retours du journal sans lot : compiler le lot au gabarit `gabarits/RETOURS-FORGES.md` du pilot dans `forge\retours\`, le juger par `gabarits/oracle-lot-retours.mjs`, le remettre au sas `<pilot>\input\00-retours\_arrivee\`.
2. Lots `a_remettre` : les remettre ; déjà parvenus, passer leur ligne de statut à `remis le <date>`.
3. Demandes reçues : entrée `demande_recue` au journal, puis traiter ou écarter. Lots `pilot - TRAVAUX` : retenus au carnet `docs\projet\TODO-PRODUIT.md` ou écartés aux « Écarts assumés ».
4. Re-mesurer (§1).

## 5. S'arrêter et rendre

- La boucle ne s'arrête que sur exit 0. Un sujet qui résiste à deux vagues ne l'arrête pas : il prend une attente déclarée avec son motif (décision réservée, dépendance, échéance, produit), ce qui le sort de `reste`, et il est nommé au bloc 5.
- Une limite de contexte ou de quota n'arrête pas la boucle : l'état est au registre, le tour suivant reprend par §1.
- Avant la synthèse : relecture d'intention, `node <pilot>/scripts/relecture-intention.mjs --preparer fin-de-tour`.
- Synthèse « Synthese Mandat - Retours et TODOs du JJ-MM » dans `output/04-plans/`, au gabarit `gabarits/RESTITUTION.md`, jugée par `oracle-synthese`. Son « Mesuré sur » cite la sortie d'`etat-file.mjs` et l'heure relevée par `date`.

## Ce que ce skill ne fait pas

- Il ne tranche aucune décision qui revient au porteur.
- Depuis le pilot, il n'écrit chez un produit que dans sa boîte `input\00-travaux\`, par `todo/emettre-travaux.mjs`.
- Il ne recode rien : chaque geste est un script du pilot, `etat-file.mjs` compris, qui ne fait que les lire.
