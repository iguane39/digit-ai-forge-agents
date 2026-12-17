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
  version: "1.17.0"
---

# delegue-a-codex-et-gemini — un second modèle pour relire, concevoir, dessiner et transcrire

Claude reste le pilote : Codex et Gemini exécutent un geste borné, Claude juge leur résultat avant tout usage (D-240 (b),
23/11/2026). Options et verdicts en détail : [references/lanceur.md](references/lanceur.md). Origine de chaque règle :
[references/historique.md](references/historique.md).

## Avant tout geste : seulement les agents configurés

Consigne du porteur du 23/11/2026 : « Ne faire travailler les autres LLMs que s'ils sont configurés sur le poste. Si aucun
autre LLM n'est configuré, ne pas remonter d'erreurs, travailler uniquement avec Claude. »

```
node {skilldir}/scripts/agent-tiers.mjs etat [--verifier]
```

- **`PRET`** : seuls les agents de `disponibles` reçoivent un geste ; Claude fait la part d'un absent.
- **`CLAUDE_SEUL`** : Claude fait tout le geste seul. Ce n'est pas une erreur : rien ne se signale comme défaut, risque ou
  reste, ni dans la restitution ni dans un retour au pilot.
- **`annonce`** non nulle : la recopier une fois, telle quelle, dans la réponse du tour.
- **`--verifier`** : une sonde réelle, 60 s au plus par agent ; une session expirée ou une clé d'API rend l'agent indisponible,
  motif dit.
- **« procédure Codex et Gemini »** : rendre [references/installer-codex-et-gemini.md](references/installer-codex-et-gemini.md).

## Le Trio : Claude, Gemini et Codex sur une même demande

Consigne du porteur du 05/12/2026 : « lorsque je parle du Trio, j'évoque l'utilisation de Claude, Gemini & Codex pour
travailler ensemble sur mes demandes ». Chacun travaille de son côté ; Claude confronte les apports à l'aveugle, puis juge le
résultat par l'oracle du domaine.

| La demande porte sur | Part de Claude | Part de Codex et de Gemini |
|---|---|---|
| un design, une maquette, une direction | sa variante | `concevoir`, une variante chacun, les 3 présentées sous A, B, C |
| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine ; sous un mandat de lecture seule ou de constats seuls, les constats et les corrections proposées, sans écriture | `relire` à charge ; un défaut vu par un seul se recompte à la source |
| une question, un choix, une étude | sa réponse, écrite avant de lire les autres | `relire` avec la question pour consigne, puis les accords et désaccords |
| une image | aucune : Claude ne génère pas d'image | `image`, une chacun |
| un enregistrement audio | le compte rendu tiré du transcript | `transcrire`, Gemini seul |
| du code | le code et ses commits | `relire` du diff copié dans le dossier jetable, en lecture seule |

**La voie par défaut d'une demande au Trio est `trio.mjs` (T13)** : sonde, copie, agents en parallèle, une relance (délai,
preuve de lecture absente, aveu), reprise (`--reprendre`, `--relancer <agent>`), livrables ressortis. Le Trio compte pour 3
concepteurs ; la restitution dit qui fait quoi.

```
node {skilldir}/scripts/trio.mjs relire --entree <dossier> --consigne <f.md> --json --travail <dossier hors dépôt>
node {skilldir}/scripts/trio.mjs concevoir --entree <dossier> --consigne <brief.md> --livrables maquette.html,DIRECTION.md
```

**L'annexe `projet/` (TF-3253).** Pour relire du code, un skill ou une étude, au pilot, dans une forge ou chez un produit,
`relire` prend `--annexe <dépôt> [--commit <sha>] --reponse-claude <f>` : le commit figé, à consulter, sous les 2 contrôles.
Jamais pour une image, une transcription ou une note courte.

**Arbitrer à l'aveugle (T8).** Le 23/11/2026, Gemini a vu Claude noter seul Claude face aux 2 autres.

1. Claude écrit sa réponse en JSON de constats et la scelle avant de lire les tiers : `trio.mjs` n'affiche aucun constat.
2. `confronter.mjs`, dont la commande exacte est dans le champ `consigne` du Trio, regroupe les constats, les étiquette A, B, C
   au hasard, écarte une source en échec et passe la réponse de Claude à `verifier-extraits` ; `--details <f.md>`
   détaille chaque étiquette. L'aveugle tient entre Codex et Gemini : Claude reconnaît ses propres titres.
3. Claude remplit le tableau d'arbitrage des défauts graves et majeurs (constat, source, retenu ou écarté, preuve), puis lit
   `revelation` dans `--sortie`. Ce tableau entre dans toute restitution du Trio.
4. Un défaut grave écarté par Claude remonte au porteur, avec sa preuve. Aucun constat posé sur un extrait introuvable n'est
   retenu, que l'extrait vienne de Claude ou d'un tiers.
5. En conception, `confronter.mjs --variantes` présente les variantes sous A, B, C, tirées au hasard (captures à 375 et
   1280 px), notées sur une rubrique figée avant de les voir ; les auteurs se révèlent après la notation.

## Avant le premier fichier : compter les livrables

Une demande qui nomme Codex, Gemini ou « chaque LLM » comme concepteur d'un livrable charge ce skill avant toute construction
(TF-2907 : 3 pages livrées pour 18 attendues). Avant d'écrire le premier fichier, écris en une ligne le compte attendu : types de livrable × concepteurs ×
variantes par concepteur = total. Exemple : 2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18
maquettes. Chaque facteur se cite de la demande ; un facteur ambigu se lit au plus large ou se pose à l'utilisateur. Le compte
porte sur ce que la demande nomme, pas sur ce qui est installé ; il se rejoue à la livraison, ou l'écart est dit.

## Les 4 gestes

| Geste | Quand | Bac à sable | Usage par Claude |
|---|---|---|---|
| `relire` | boucle L99, contre-expertise, note ou étude à relire | lecture seule : Codex `-s read-only`, Antigravity `--mode plan` | recompte chaque grave à la source ; un tiers ne remplace pas l'oracle |
| `concevoir` | un design, une maquette, une direction | chacun écrit dans son dossier | juge par `critique-le-design` ou la rubrique de `studio-de-direction` |
| `image` | une image ou une illustration | génération native, PNG au nom demandé | regarde le fichier avant de l'employer |
| `transcrire` | un audio à mettre en texte | Gemini seul, `transcript.json` par locuteur | lit le `controle`, relit les attributions douteuses |

Un agent seul se lance par `agent-tiers.mjs <geste> --agent codex|antigravity --dossier <jetable>` :
un dossier jetable par agent, hors de tout dépôt git. La consigne d'un relecteur nomme le lecteur
et les classes de défaut, exige une citation exacte avec fichier et ligne et un JSON seul. Le
relecteur tiers ne voit ni l'analyse, ni les passes précédentes, ni l'auteur ; dans une boucle L99, il tient l'une des 2 places
(`relecteur.type` : `codex` ou `antigravity`).

## Lire le verdict

| Verdict | Cause | Geste de Claude |
|---|---|---|
| `ABSENT` | agent non configuré | fait sa part, sans le signaler |
| `REFUS` | un nom de la table des noms dans le dossier ou la consigne | relance avec `--pseudonymes <table>`, remède par défaut |
| `REFUS` | option inconnue ou sans valeur, dossier sous un dépôt git, `--modele` contre `--effort` | corrige l'appel |
| `REFUS` | un secret (`controle_secrets`) | le retire, `--exclure`, ou `--secrets-acceptes` (valeur factice) |
| `NON_VERIFIE` | sonde `etat --verifier` en échec (session expirée, clé d'API) | fait sa part, dit le motif |
| `FAIL` | délai atteint (`delai_atteint`) | `trio.mjs` relance une fois à délai doublé, sinon fait seul |
| `PARTIEL` | relecture sans preuve de lecture : aucun extrait vérifié | relance une fois (`trio.mjs` le fait), sinon relit seul |
| `FAIL` | aveu d'erreur (`aveu_erreur`) | relance une fois (`trio.mjs` le fait), sinon relit seul |
| `PARTIEL` | plus de 20 % d'extraits introuvables ou non vérifiables, ou 3 introuvables | recompte chaque constat à la source, écarte ceux d'un extrait faux |
| `FAIL` | un fichier d'entrée modifié pendant la relecture | jette la relecture, relance sur une copie neuve |
| `FAIL` | JSON ou enveloppe illisible, permission refusée | relance une fois tel quel, sans contournement, sinon fait le geste seul |
| `PARTIEL` | `concevoir` : délai atteint, gabarit non rempli, erreur au chargement, oracle de design en FAIL | juge chaque livrable nommé avant usage, sans refaire le geste |
| `FAIL` | livrable déclaré manquant (PARTIEL si d'autres servent), image absente ou non PNG | refait une fois, ou fait sans |
| `PARTIEL` | `transcrire` : horodatages, couverture, tours invalides | juge le transcript, recale les repères sur l'audio |

Chaque geste ajoute une ligne sans chemin, contenu ni nom à `~/.digit-ai/agents-tiers-journal.jsonl` (T14) ;
`AGENT_TIERS_JOURNAL=0` la coupe.

## Concevoir : les règles jugées voyagent avec le brief

Le brief est le même pour les 3. Quand une page HTML est attendue, le lanceur y joint
[references/regles-jugees-concevoir.md](references/regles-jugees-concevoir.md).
Au retour, il joue lui-même `render_page.py` et `run-oracles-design.mjs` sur chaque page : un FAIL ou un oracle planté rend PARTIEL avec `oracles_design`, un oracle absent
se dit dans `controle`, et Claude juge chaque page avant de la présenter. `verifier-regles-jugees.mjs` rend FAIL quand une
règle bloquante n'a ni consigne ni exclusion motivée. Le choix revient au skill appelant, sinon à la rubrique.

## Transcrire : l'abonnement, jamais une clé

Une réunion entière passe par la chaîne du skill, jamais par une copie chez le produit :

```
node {skilldir}/scripts/transcrire-reunion.mjs --audio <f.mp3> --travail <hors dépôt> --transcript <cr.md> --contexte "<qui, quel client, quoi>" --titre "<titre>" --date AAAA-MM-JJ
```

Le contexte est obligatoire (`--contexte` ou `--fichier-contexte`) et passe la porte des noms avec chaque tranche de 20 minutes
au plus ; des contextes divergents arrêtent l'assemblage, et `--refaire-tranches 2,3` retranscrit les tranches nommées. La
recette simule Gemini par `AGENT_TIERS_AGY_JS`.

Règle de l'API payante, la même que dans la procédure d'installation (T29) : le lanceur n'emploie jamais de clé d'API. Seule
exception : la transcription, après un FAIL mesuré du geste `transcrire` et l'accord du porteur sur la dépense. Depuis D-298 (b)
du 16/12/2026, cet accord s'écrit sur la commande : `FORGE_DEPENSE_GO="<mots du porteur>"` (10 caractères au moins). Sans lui,
la garde de commande du pilot (`oracles/hook-gardes-commande.mjs`) refuse toute clé d'API fournie à `agent-tiers.mjs`, et
`FORGE_POSTE_GO` y garde de même un téléchargement d'exécutable ou un exécutable lancé depuis un dossier temporaire.

## Hors du champ et sécurité

- Ni code, commit, restitution, décision ni publication : un agent tiers n'a aucun hook de la Factory ; aucun quota garanti.
- Codex : `workspace-write` dans son dossier, jamais `.git`, `%TEMP%` retiré de ses droits.
- Antigravity : les commandes pour `concevoir` seul, ni pour `image` ni pour `transcrire` ; le confinement de l'écriture par
  `--sandbox` : non prouvé (`banc-bac-a-sable.mjs`, 2 essais du 15/12 : ni témoin hors du dossier, ni tentative dite).
- Jamais `--dangerously-*`, `danger-full-access` ni contournement de permission ; les recettes le vérifient, sans appel réel.
