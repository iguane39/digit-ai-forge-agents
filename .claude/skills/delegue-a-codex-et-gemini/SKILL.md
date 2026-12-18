---
name: delegue-a-codex-et-gemini
description: >
  Confie à Codex (GPT) et à Gemini (par Antigravity) l'un des 4 gestes que la Factory leur ouvre, sur
  l'abonnement du porteur et sans API : relire à charge un prompt ou un document de Claude, concevoir
  une variante de design, générer une image, transcrire un audio. Use when / déclencher dès qu'une
  relecture aveugle d'un autre modèle est voulue (boucle L99, contre-expertise), qu'un
  design, une maquette ou une direction artistique est demandé, qu'une demande nomme Codex, Gemini ou
  un autre modèle comme concepteur d'un livrable (« pour chaque LLM, Claude, Codex et Gemini »),
  qu'elle nomme le Trio (Claude, Gemini et Codex ensemble), qu'une image est à produire ou un audio à transcrire, et pour la
  procédure d'installation de Codex ou de Gemini. Agent absent : Claude travaille seul,
  sans erreur. Ne pas déclencher pour du code ou des commits hors d'une relecture demandée au Trio, pour
  juger un livrable par oracle (→ quality-oracles), ni pour une API d'OpenAI ou de Gemini dans un
  produit (→ integre-openai-gemini).
metadata:
  version: "1.20.0"
---

# delegue-a-codex-et-gemini — un second modèle pour relire, concevoir, dessiner et transcrire

Claude reste le pilote : Codex et Gemini exécutent un geste borné, Claude juge leur résultat avant tout usage. Options et
verdicts en détail : [references/lanceur.md](references/lanceur.md). Origine de chaque règle : [references/historique.md](references/historique.md).

## Pourquoi le Trio

Consigne du porteur du 05/12/2026 : « lorsque je parle du Trio, j'évoque l'utilisation de Claude, Gemini & Codex pour travailler
ensemble sur mes demandes ». L'intention : un livrable meilleur que celui de Claude seul. Cinq stratégies la servent
([references/CASCADE.json](references/CASCADE.json)), lues par `trio.mjs bilan [--objet porteur] [--depuis AAAA-MM-JJ]` :

- **STR-1 meilleur livrable** : des apports que Claude seul n'aurait pas eus (`apport_propre`, `apport_livre`).
- **STR-2 plus de choix** : conception et image rendent des variantes utilisables (`conception_aboutie`, `image_aboutie`).
- **STR-3 coût proportionné** : une demande se clôt, en peu de gestes et dans un délai mesuré (`cloture`, `duree_mediane_s`).
- **STR-4 jugement juste** : Claude n'écarte pas sans preuve les constats des tiers (`ecart_tiers`, `graves_ecartes`).
- **STR-5 évolution prouvée** : chaque évolution a un effet mesuré, lu dans les revues (`non_mesure`).

Une évolution du skill nomme la stratégie qu'elle sert (STR-1 à STR-5) ; un challenge du Trio rend aussi ses retraits.

## Avant tout geste : seulement les agents configurés

Consigne du porteur du 23/11/2026 : « Ne faire travailler les autres LLMs que s'ils sont configurés sur le poste. Si aucun
autre LLM n'est configuré, ne pas remonter d'erreurs, travailler uniquement avec Claude. »

```
node {skilldir}/scripts/agent-tiers.mjs etat [--verifier]
```

- **`PRET`** : seuls les agents de `disponibles` reçoivent un geste ; Claude fait la part d'un absent.
- **`CLAUDE_SEUL`** : Claude fait tout le geste seul ; ce n'est pas une erreur, rien ne se signale comme défaut, risque ou reste.
- **`annonce`** non nulle : la recopier une fois, telle quelle, dans la réponse du tour.
- **`--verifier`** : une sonde réelle, 60 s au plus par agent ; session expirée ou clé d'API : agent indisponible, motif dit.
- **« procédure Codex et Gemini »** : rendre [references/installer-codex-et-gemini.md](references/installer-codex-et-gemini.md).

## Le Trio : Claude, Gemini et Codex sur une même demande

Chacun travaille de son côté ; Claude confronte les apports à l'aveugle, puis juge le résultat par l'oracle du domaine.

| La demande porte sur | Part de Claude | Part de Codex et de Gemini |
|---|---|---|
| un design, une maquette, une direction | sa variante | `concevoir`, une variante chacun, les 3 présentées sous A, B, C |
| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine ; sous mandat de lecture seule ou de constats seuls, les constats et corrections proposées, sans écriture | `relire` à charge ; un défaut vu par un seul se recompte à la source |
| une question, un choix, une étude | sa réponse, écrite avant de lire les autres | `relire` avec la question pour consigne, puis les accords et désaccords |
| une image | aucune : Claude ne génère pas d'image | `image`, une chacun |
| un enregistrement audio | le compte rendu tiré du transcript | `transcrire`, Gemini seul |
| du code | le code et ses commits | `relire` du diff copié, en lecture seule |

**La voie par défaut d'une demande au Trio est `trio.mjs` (T13)** : sonde, copie, agents en parallèle, une relance, reprise
(`--reprendre`, `--relancer <agent>`). Le Trio compte pour 3 concepteurs ; la restitution dit qui fait quoi.

```
node {skilldir}/scripts/trio.mjs relire --entree <dossier> --consigne <f.md> --json --travail <hors dépôt> --reponse-claude <f.json>
node {skilldir}/scripts/trio.mjs clore --travail <dossier>
node {skilldir}/scripts/trio.mjs concevoir --entree <dossier> --consigne <brief.md> --livrables maquette.html,DIRECTION.md
```

`--objet challenge|banc|recette` hors du travail du porteur (défaut `porteur`) : le bilan les sépare.

**L'annexe `projet/` (TF-3253).** Pour relire du code, un skill ou une étude, `relire` prend `--annexe <dépôt> [--commit <sha>]
--reponse-claude <f>` : le commit figé, à consulter, sous les 2 contrôles ; jamais pour une image, un audio ou une note courte.

**Arbitrer à l'aveugle, en 3 temps (T8, STR-3, STR-4).**

1. Claude écrit et scelle sa réponse en JSON de constats, puis lance `trio.mjs relire … --reponse-claude <f>`, qui n'affiche aucun
   constat et enchaîne `confronter.mjs` : constats regroupés sous A, B, C tirées au hasard. `arbitrer` donne le
   tableau d'arbitrage, le détail et le fichier d'arbitrage ; un échec se dit dans `arbitrer.motif`, `consigne` le rejoue.
2. Claude arbitre chaque défaut grave et majeur, preuve relue à la source. Rien ne se retient sur un extrait introuvable ; un
   défaut grave écarté par Claude remonte au porteur, avec sa preuve. L'arbitrage peut dire sa `livraison` (constats appliqués,
   oracle, verdict) ; le tableau entre dans toute restitution.
3. `trio.mjs clore --travail <dossier>` écrit la ligne du journal d'arbitrage et rend la révélation.

En conception, `confronter.mjs --variantes` présente les variantes sous A, B, C (captures à 375 et 1280 px), notées sur une
rubrique figée avant de les voir. L'aveugle tient entre Codex et Gemini : Claude reconnaît ses titres.

## Avant le premier fichier : compter les livrables

Avant le premier fichier, écris le compte attendu : types de livrable × concepteurs × variantes par concepteur = total
(2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18). Chaque facteur se cite de la demande ; un facteur ambigu se lit
au plus large ou se pose. Le compte porte sur ce que la demande nomme, pas sur ce qui est installé, et se rejoue à la livraison.

## Les 4 gestes

| Geste | Quand | Bac à sable | Usage par Claude |
|---|---|---|---|
| `relire` | boucle L99, contre-expertise, note ou étude à relire | lecture seule : Codex `-s read-only`, Antigravity `--mode plan` | recompte chaque grave à la source ; un tiers ne remplace pas l'oracle |
| `concevoir` | un design, une maquette, une direction | chacun écrit dans son dossier | juge par `critique-le-design` ou la rubrique de `studio-de-direction` |
| `image` | une image ou une illustration | génération native, PNG au nom demandé | regarde le fichier avant de l'employer |
| `transcrire` | un audio à mettre en texte | Gemini seul, `transcript.json` par locuteur | lit le `controle`, relit les attributions douteuses |

Un agent seul : `agent-tiers.mjs <geste> --agent codex|antigravity --dossier <jetable hors dépôt>`. La consigne d'un relecteur
nomme le lecteur et les classes de défaut, exige un JSON de citations exactes ; il ne voit ni l'analyse ni l'auteur (L99 : `relecteur.type`).

## Lire le verdict

| Verdict | Cause | Geste de Claude |
|---|---|---|
| `ABSENT` | agent non configuré | fait sa part, sans le signaler |
| `REFUS` | un nom de la table des noms dans le dossier ou la consigne | relance avec `--pseudonymes <table>`, remède par défaut |
| `REFUS` | option inconnue ou sans valeur, dossier sous un dépôt git, `--modele` contre `--effort` | corrige l'appel |
| `REFUS` | un secret (`controle_secrets`) | le retire, `--exclure`, ou `--secrets-acceptes` (valeur factice) |
| `NON_VERIFIE` | sonde `etat --verifier` en échec (session expirée, clé d'API), ou porte des noms sans table : rien n'est envoyé | fait sa part, dit le motif |
| `FAIL` | délai atteint (`delai_atteint`) | `trio.mjs` relance une fois à délai doublé, sinon fait seul |
| `PARTIEL`, `FAIL` | relecture sans preuve de lecture (aucun extrait vérifié), aveu d'erreur (`aveu_erreur`) | relance une fois (`trio.mjs` le fait), sinon relit seul |
| `PARTIEL` | plus de 20 % d'extraits introuvables ou non vérifiables, ou 3 introuvables | recompte chaque constat à la source, écarte ceux d'un extrait faux |
| `FAIL` | un fichier d'entrée modifié pendant la relecture | jette la relecture, relance sur une copie neuve |
| `FAIL` | JSON ou enveloppe illisible, permission refusée | relance une fois tel quel, sans contournement, sinon fait le geste seul |
| `PARTIEL` | `concevoir` : délai atteint, gabarit non rempli, erreur au chargement, oracle de design en FAIL | juge chaque livrable nommé, sans refaire le geste |
| `FAIL` | livrable déclaré manquant (PARTIEL si d'autres servent), image absente ou non PNG | refait une fois, ou fait sans |
| `PARTIEL` | `transcrire` : horodatages, couverture, tours invalides | juge le transcript, recale les repères sur l'audio |

## Concevoir : les règles jugées voyagent avec le brief

Le brief est le même pour les 3 ; pour une page HTML, le lanceur y joint [references/regles-jugees-concevoir.md](references/regles-jugees-concevoir.md).
Au retour, il joue lui-même `render_page.py` et `run-oracles-design.mjs` sur chaque page (un FAIL rend PARTIEL, `oracles_design`),
et Claude juge chaque page avant de la présenter. Le choix revient au skill appelant, sinon à la rubrique.

## Transcrire : l'abonnement, jamais une clé

Une réunion entière passe par la chaîne du skill, jamais par une copie chez le produit :

```
node {skilldir}/scripts/transcrire-reunion.mjs --audio <f.mp3> --travail <hors dépôt> --transcript <cr.md> --contexte "<qui, quel client, quoi>" --titre "<titre>" --date AAAA-MM-JJ
```

Le contexte est obligatoire (`--contexte` ou `--fichier-contexte`) et passe la porte des noms avec chaque tranche de 20 minutes
au plus ; des contextes divergents arrêtent l'assemblage, et `--refaire-tranches 2,3` retranscrit les tranches nommées. La
recette simule Gemini par `AGENT_TIERS_AGY_JS`.

Le lanceur n'emploie jamais de clé d'API (T29, comme la procédure d'installation). Seule exception : la transcription, après un
FAIL mesuré de `transcrire` et l'accord du porteur sur la dépense, écrit sur la commande par `FORGE_DEPENSE_GO` (D-298 (b)).

## Hors du champ et sécurité

- Ni code, commit, restitution, décision ni publication : un agent tiers n'a aucun hook de la Factory ; aucun quota garanti.
- Codex : `workspace-write` dans son dossier, jamais `.git`, `%TEMP%` retiré de ses droits.
- Antigravity : les commandes pour `concevoir` seul ; le confinement de l'écriture par `--sandbox` reste non prouvé
  (`banc-bac-a-sable.mjs`, 2 essais du 15/12, ni témoin hors du dossier ni tentative dite).
- Jamais `--dangerously-*`, `danger-full-access` ni contournement de permission ; les recettes le vérifient.
