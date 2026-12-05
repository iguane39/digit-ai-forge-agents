# Routes d'un sujet et formats d'écriture

Détail du §3 de `SKILL.md`. La doctrine vit au pilot : `references/TODO-FORGE.md` (registre, R12, R16), `REGLES-PROJET.md` §AM (R-58), `CONTRAT-INTERFACE.md` §4 (routage des agents). Ce fichier dit seulement quel geste suit quel constat, et la forme que le registre accepte. Tout événement s'écrit sans `ts` : `todo/journaliser.mjs` le stampe, et refuse un événement qui en porte un.

## Table des routes

| Constat sur le sujet | Geste | Écriture au registre |
|---|---|---|
| Candidat sans ressort humain | décider sous R-58, puis traiter dans le même passage | `statut: decide`, `decideur`, `date_decision`, `decision`, `attente: session` |
| Candidat avec ressort humain | fiche de décision complète ; la revue hebdomadaire la pose, ou la synthèse la réserve en D-N | `fiche_decision` avec `ressort {humain: true, motif}` ; le statut reste `candidat` |
| Correction au pilot ou dans une forge | agent `campagne`, ou `constructeur` sur complexité manifeste ; recette rejouée par la session | `en_cours`, `attente: session`, puis `corrige` avec `descente` |
| Geste qui ne se fait que chez le produit | `node todo/emettre-travaux.mjs --produit <nom>` (essai d'abord avec `--essai`) | `en_cours`, `attente: produit`, `destinataire_produit` |
| Produit absent du poste | rien à déposer ; le dire | `attente: produit_absent` |
| Travail d'une autre session, ou de l'autre poste | ne pas le refaire ; le citer | `attente: autre_poste` |
| Rien à faire avant une date | relire à la date | `attente: echeance`, `attente_jusqu_au: AAAA-MM-JJ` |
| Suite d'un autre sujet | traiter l'autre d'abord | `attente: dependance`, `attente_de: TF-####` |
| Ressort humain découvert en route | `node scripts/reserver-decision.mjs --question "<la question ?>"` | `attente: decision_humaine` et la D-N en note |
| Geste du porteur sans choix à trancher (rotation d'un identifiant) | le décrire, pas le faire | `attente: geste_humain` |
| Doublon ou sujet devenu sans objet | écarter, la preuve citée | `statut: ecarte`, `motif_ecart`, `doublon_de` s'il y a lieu |

## Formats, copiés du registre

Décision sous R-58 (événement réel du 09/11/2026, raccourci) :

```json
{"ev":"maj","id":"TF-2298","statut":"decide",
 "decideur":"R-58, demande « Traite les TODOs et retours » du 09/11/2026 — correctif hors du ressort humain (ni dépense, ni publication, ni irréversible, ni doctrine, ni arbitrage, ni produit)",
 "date_decision":"2026-11-09","decision":"forge-tests : _cible_existe tient pour câblé un déclencheur cron-ci…","attente":"session"}
```

Fiche de décision d'un candidat qui revient au porteur : les huit champs que lit `todo/revue-hebdo.mjs`, `question`, `de_quoi`, `probleme`, `pourquoi_vous`, `options` (`a`, `b`, `c`, chacune avec `libelle`, `effet`, `cout`, `retour`), `recommandation`, `source`, `ressort`. Exemple réel : TF-2985 au registre.

Clôture (TF-2349, 03/12/2026, raccourci) :

```json
{"ev":"maj","id":"TF-2349","statut":"corrige","date_correction":"2026-12-03",
 "forges_cibles_reelles":["digit-ai-factory"],"version_forge_corrigee":"pilot e1f46bda puis effeba23",
 "descente":{"regle":"gabarits/RESTITUTION.md : …","oracle":"S178 d'oracle-synthese"},
 "corrections_realisees":"…","gains_constates":"mesure sur 32 ledgers de produits : …"}
```

`descente` porte au moins une clé parmi `regle`, `oracle`, `digest`, `non_mecanisable` ; sans elle, R12 refuse et `journaliser.mjs` annule l'écriture.

## Après chaque écriture au registre

```
node todo/oracle-todo.mjs
node todo/generer-vue.mjs && node todo/generer-page.mjs && node todo/generer-recidives.mjs
node todo/generer-archive.mjs && node scripts/generer-avancement.mjs
```

## Pièges déjà payés

- S'arrêter sur la file « travail de la session » vide en laissant les candidats sans tri : le 03/12/2026, 138 candidats n'avaient jamais été triés, dont 77 vieux de 7 à 30 jours.
- Refaire le travail d'une autre session : `git fetch` et `ListAgents` avant de prendre un sujet ; un sujet clos ailleurs se cite, il ne se refait pas.
- Clore sur la parole d'un agent : la recette se rejoue dans la session, sa sortie citée dans `gains_constates`.
- Écrire un fichier d'événements par heredoc ou par `node -e` : les antislash et les apostrophes s'y perdent. Écrire le fichier avec l'outil d'écriture, puis `journaliser.mjs --fichier`.
- Déposer la synthèse sous `output/` avant le dernier verdict : elle reste au brouillon jusqu'au PASS d'`oracle-synthese`.
