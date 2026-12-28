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
  version: "1.28.0"
---

# delegue-a-codex-et-gemini — un second modèle pour relire, concevoir, dessiner et transcrire

Claude reste le pilote : Codex et Gemini exécutent un geste borné, Claude juge leur résultat avant tout usage (D-240 (b)).
Contrat des commandes : [references/lanceur.md](references/lanceur.md). Origine de chaque règle : [references/historique.md](references/historique.md).

## Pourquoi le Trio

Consigne du porteur du 05/12/2026 : « lorsque je parle du Trio, j'évoque l'utilisation de Claude, Gemini & Codex pour travailler
ensemble sur mes demandes ». Intention reformulée, validée par le porteur (D-305 (a) du 20/12/2026) : un livrable meilleur que celui de Claude
seul. Cinq stratégies la servent ([references/CASCADE.json](references/CASCADE.json)), lues par `trio.mjs bilan --objet porteur [--depuis] [--jusqua] [--version]` :

- **STR-1 meilleur livrable** : des apports que Claude seul n'aurait pas eus.
- **STR-2 plus de choix** : conception et image rendent des variantes utilisables.
- **STR-3 coût proportionné** : une demande se clôt, en peu de gestes et dans un délai mesuré.
- **STR-4 jugement juste** : Claude n'écarte les constats des tiers que démentis.
- **STR-5 évolution prouvée** : chaque évolution a un effet mesuré, lu dans les revues et au banc `scripts/banc.mjs` ([détail](references/banc.md)).

Une évolution du skill nomme la stratégie qu'elle sert (STR-1 à STR-5) ; un challenge du Trio rend aussi ses retraits.

## Avant tout geste : seulement les agents configurés

Consigne du porteur du 23/11/2026 : un agent non configuré ne travaille pas, sans erreur. `node {skilldir}/scripts/agent-tiers.mjs etat [--verifier]` :
`PRET`, seuls les agents de `disponibles` reçoivent un geste ; `CLAUDE_SEUL` ou `ABSENT`, Claude fait sa part, rien ne se signale comme défaut ; `annonce` non nulle se
recopie une fois ; `--verifier` sonde pour de vrai. « procédure Codex et Gemini » : [references/installer-codex-et-gemini.md](references/installer-codex-et-gemini.md).

## Le Trio : Claude, Gemini et Codex sur une même demande

**Un livrable à produire se joue par phases (D-330 (c), STR-1, STR-4)** : `trio.mjs phases ouvrir`, puis `produire` et `consolider` par phase
(`postulat`, `cadrage`, `conception`, ou `--phases`), enfin `isto` et `clore`. Chaque phase repart de la demande d'origine et de la version
consolidée d'avant : Claude produit avant les tiers, un agent `relecteur` neuf note A, B, C, Claude consolide depuis la mieux notée. `isto` est
le test du lecteur à 3 ; les étapes 4 et 5 d'ISTO restent une passe à part.

Gardent la table : relecture d'un écrit existant, variantes en nombre, image, audio, code, demande d'une seule confrontation.
Chacun travaille de son côté ; Claude confronte les apports à l'aveugle, puis juge le résultat par l'oracle du domaine.

| La demande porte sur | Part de Claude | Part de Codex et de Gemini |
|---|---|---|
| un design, une maquette, une direction | sa variante | `concevoir`, une variante chacun, les 3 présentées sous A, B, C |
| un document, un prompt, une analyse | l'écrit, puis dans le même tour la version corrigée des défauts retenus, sous un nouvel indice, jugée par l'oracle du domaine ; sous un mandat de lecture seule ou de constats seuls, les constats et les corrections proposées, sans écriture | `relire` à charge ; un défaut vu par un seul se recompte à la source |
| une question, un choix, une étude | sa réponse, écrite avant de lire les autres | `relire` avec la question pour consigne, puis les accords et désaccords ; sur des faits à sourcer, un dossier de sources et 2 angles (`--angles`) : [references/etude-sourcee.md](references/etude-sourcee.md) |
| une image | aucune : Claude ne génère pas d'image | `image`, une chacun |
| un enregistrement audio | le compte rendu tiré du transcript | `transcrire`, Gemini seul |
| du code | le code et ses commits | `relire` du diff, en lecture seule ; `--annexe <dépôt> --reponse-claude <f>` donne un commit figé à consulter (code, skill, étude ; jamais une image, une transcription ou une note courte) |

**La voie par défaut d'une demande au Trio est `trio.mjs`** : sonde, copie, agents en parallèle, une relance, reprise (`--reprendre`,
`--relancer <agent>`). Le Trio compte pour 3 concepteurs ; la restitution dit qui fait quoi.

```
node {skilldir}/scripts/trio.mjs relire --objet porteur --entree <dossier> --consigne <f.md> --json --travail <hors dépôt> --reponse-claude <f.json>
node {skilldir}/scripts/trio.mjs clore --travail <dossier>
node {skilldir}/scripts/trio.mjs livrer --travail <dossier> --appliques <n,n> --oracle <nom> --verdict PASS
node {skilldir}/scripts/trio.mjs concevoir --objet porteur --entree <dossier> --consigne <brief.md> --livrables maquette.html,DIRECTION.md --rubrique <rubrique.json> [--variantes <N>]
```

`--objet` est obligatoire : `porteur` pour votre travail, `challenge`, `banc` ou `recette` sinon. Un seul tiers passe aussi par `trio.mjs`
(`--agent codex|antigravity`) ; le bilan signale tout geste hors de ce parcours.

**Arbitrer à l'aveugle, en 3 temps (STR-3, STR-4).**

1. Claude écrit et scelle sa réponse en JSON de constats, puis lance `trio.mjs relire … --reponse-claude <f>`, qui n'affiche aucun
   constat et enchaîne `confronter.mjs` : constats regroupés sous A, B, C tirées au hasard. `arbitrer` donne le tableau, le
   détail et le fichier d'arbitrage, ou `arbitrer.motif` d'un échec.
2. Un groupe grave ou majeur appelle l'arbitre neuf : la session lance un agent `relecteur` sur `arbitrer.arbitre.phrase`, enregistre sa
   réponse telle quelle dans `arbitre.avis`, puis Claude arbitre. Retenir comme écarter un grave ou un majeur exige une `preuve` relue à la
   source, contredire l'avis un `desaccord` ; `rejoint: <n>` fond un même défaut vu sous 2 titres. Un constat ne s'écarte que démenti par
   la source ou hors consigne (`motif`) : contester sa portée ne le dément pas, il se retient sous `reserve`.
   Rien ne se retient sur un extrait introuvable, et un défaut grave écarté par Claude remonte au porteur (`remonte`).
3. `trio.mjs clore --travail <dossier>` contrôle l'avis à la source, écrit la ligne du journal d'arbitrage et rend la révélation ; sans avis,
   `--sans-arbitre "<motif>"` le dit. Après la correction et l'oracle du domaine, `trio.mjs livrer` déclare les groupes appliqués (STR-1).
   Une relecture du porteur se clôt ou s'abandonne à motif fermé (`abandonner`) ; restée ouverte, elle bloque 7 jours les demandes neuves du porteur (STR-3).

En conception, `confronter.mjs --variantes` présente les variantes sous A, B, C, notées sur la rubrique
scellée par `concevoir --rubrique` avant le premier agent ([gabarit](references/rubrique-conception.json)) ; `livrer --notes` classe sur ses critères.

## Avant le premier fichier : compter les livrables

Une demande qui nomme Codex, Gemini ou « chaque LLM » comme concepteur d'un livrable charge ce skill avant toute construction. Avant le premier fichier, écris le compte
attendu : types de livrable × concepteurs ×
variantes par concepteur = total. Exemple : 2 tableaux de bord × 3 concepteurs × 3 maquettes chacun = 18
maquettes. Chaque facteur se cite de la demande, un facteur ambigu se lit au plus large ; le compte se rejoue à la livraison.

## Les 4 gestes

| Geste | Bac à sable | Usage par Claude |
|---|---|---|
| `relire` | lecture seule : Codex `-s read-only`, Antigravity `--mode plan` | recompte chaque grave à la source ; un tiers ne remplace pas l'oracle |
| `concevoir` | chacun écrit dans son dossier ; le lanceur joint [les règles jugées](references/regles-jugees-concevoir.md) et joue lui-même `render_page.py` et `run-oracles-design.mjs` | juge chaque page par `critique-le-design` ou `studio-de-direction` |
| `image` | génération native, PNG au nom demandé | regarde le fichier avant de l'employer |
| `transcrire` | Gemini seul, `transcript.json` par locuteur | lit le `controle`, relit les attributions douteuses |

La consigne d'un relecteur nomme le lecteur et les classes de défaut et exige une citation exacte avec fichier et ligne ; il ne voit ni
l'analyse, ni les passes précédentes, ni l'auteur.

## Lire le verdict

| Verdict | Cause | Geste de Claude |
|---|---|---|
| `REFUS` | un nom de la table des noms dans le dossier ou la consigne | relance avec `--pseudonymes <table>`, remède par défaut |
| `REFUS` | option inconnue ou sans valeur, dossier sous un dépôt git, `--modele` contre `--effort` | corrige l'appel |
| `REFUS` | un secret (`controle_secrets`) | le retire, `--exclure`, ou `--secrets-acceptes` (valeur factice) |
| `NON_VERIFIE` | sonde `etat --verifier` en échec | fait sa part, dit le motif |
| `FAIL` | délai atteint (`delai_atteint`) | `trio.mjs` relance une fois à délai doublé, sinon fait seul |
| `PARTIEL` ou `FAIL` | relecture sans preuve de lecture (aucun extrait vérifié) ; aveu d'erreur (`aveu_erreur`) | relance une fois (`trio.mjs` le fait), sinon relit seul |
| `PARTIEL` | plus de 20 % d'extraits introuvables ou non vérifiables, ou 3 introuvables | recompte chaque constat à la source, écarte ceux d'un extrait faux |
| `FAIL` | un fichier d'entrée modifié pendant la relecture | jette la relecture, relance sur une copie neuve |
| `FAIL` | JSON ou enveloppe illisible, permission refusée | relance une fois tel quel, sans contournement, sinon fait seul |
| `PARTIEL` | `concevoir` : délai, gabarit non rempli, erreur au chargement, oracle de design en FAIL, ou non joué (absent, sauté, coupé : jamais PASS) | juge chaque livrable nommé avant usage |
| `FAIL` | livrable déclaré manquant (PARTIEL si d'autres servent), image absente ou non PNG | refait une fois, ou fait sans |
| `PARTIEL` | `transcrire` : horodatages, couverture, tours invalides | juge le transcript, recale les repères sur l'audio |

## Transcrire une réunion : hors du Trio

Une réunion entière passe par `transcrire-reunion.mjs` (contexte obligatoire) :
[references/transcription.md](references/transcription.md).

## Hors du champ et sécurité

- Ni code, commit, restitution, décision ni publication : un agent tiers n'a aucun hook de la Factory.
- Le lanceur n'emploie jamais de clé d'API ; seule exception, la transcription après un FAIL mesuré et l'accord du porteur sur la dépense
  (`FORGE_DEPENSE_GO`, D-298 (b), [references/transcription.md](references/transcription.md)).
- Codex écrit dans son dossier (`workspace-write`), jamais dans `.git`, sans `%TEMP%`. Antigravity : les commandes pour `concevoir` seul, ni pour `image` ni pour
  `transcrire` ; le confinement de l'écriture par `--sandbox` : non prouvé (`historique.md`).
- Jamais `--dangerously-*`, `danger-full-access` ni contournement de permission ; les recettes le vérifient, sans appel réel.
