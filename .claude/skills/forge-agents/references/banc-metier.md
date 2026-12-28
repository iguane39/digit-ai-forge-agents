---
lecteur: la session Claude Code qui joue le banc, et la personne qui prépare le jeu de cas d'un produit
---

# Le banc d'évaluation métier

Le banc répond à une question : sur les cas d'un métier, une configuration fait-elle mieux, pareil ou moins bien qu'une autre, et à quel coût ? Une configuration est un modèle avec son effort, sa consigne, ses outils et le contexte métier qu'on lui fournit.

Il rejoue le même jeu de cas figé sur chaque configuration, plusieurs fois, et rend l'écart. Le contrôle voisin `oracle-agent-evals.mjs` juge chaque réponse : le juge n'est jamais l'exécutant.

Origine : sujet TF-3507 du pilot, décision D-345 (a) du 28/12/2026, étude « Banc d'évaluation métier » du même jour.

## Les 3 verbes

```bash
node scripts/banc-metier.mjs verifier <dossier-jeu>
node scripts/banc-metier.mjs jouer <dossier-jeu> --configurations <fichier.json> --passage <dossier> --plafond <appels> [--rejeux 3] [--parallele 1]
node scripts/banc-metier.mjs bilan <dossier-passage>
```

Chaque verbe rend du JSON et un code de sortie : 0 pour PASS, 1 pour FAIL, 2 pour SKIP ou un refus motivé.

`jouer` reprend un passage interrompu : une exécution déjà jugée n'est pas rejouée. Une exécution sans réponse se relance par la même commande.

## Le jeu de cas

Un dossier porte `jeu.json` et `matiere/`, la copie figée des sources du métier.

```json
{
 "schema": 1, "id": "boutique", "role": "conseiller de vente", "fige_le": "2026-12-28",
 "format_reponse": "Termine par une ligne « REPONSE : <nombre> ».",
 "cas": [
  { "id": "c1", "question": "Quel est le délai de rétractation, en jours ?",
    "source": { "fichier": "regles-de-vente.md", "origine": "règles de vente du client, version du 01/12/2026" },
    "criteres": ["REGEX:^REPONSE : 14\\s*$"] }
 ]
}
```

Un critère préfixé `EXISTS:`, `CONTAINS:` ou `REGEX:` se juge par code. Tout autre critère part au juge par modèle du contrôle voisin, et compte pour 1 appel.

L'empreinte du jeu couvre `jeu.json` et chaque fichier de `matiere/`. Elle s'écrit à l'ouverture du passage et se relit à chaque reprise.

## Les configurations

```json
{
 "seuil_ecart": 0.1,
 "autorisation": { "modeles": ["haiku", "sonnet"], "par": "responsable du produit", "le": "2026-12-28" },
 "configurations": [
  { "id": "en-place", "modele": "sonnet", "effort": "medium", "contexte": true, "outils": ["Read", "Grep", "Glob"], "consigne": "…" },
  { "id": "moins-cher", "modele": "haiku", "contexte": true, "outils": ["Read", "Grep", "Glob"], "consigne": "…" },
  { "id": "sans-contexte", "modele": "sonnet", "effort": "medium", "contexte": false, "outils": [], "temoin": true }
 ]
}
```

`contexte: true` copie `matiere/` dans le dossier de travail de l'exécutant. `contexte: false` lui donne un dossier vide.

L'exécutant est `claude -p` du poste, sur l'abonnement, lancé avec `--safe-mode` : ni réglages, ni hooks, ni skills du poste n'entrent dans la mesure. Aucun shell ne lui est donné par défaut : la liste `outils` dit ce qu'il reçoit.

Un outil qui demande une autorisation, comme le shell, se déclare 2 fois : dans `outils`, et dans `autorises` avec la commande permise. Exemple : `"outils": ["Read", "Bash"], "autorises": ["Bash(node *)"]`. L'exécutant travaille dans un dossier jetable, mais ce dossier n'est pas un bac à sable : la commande permise tourne avec les droits du poste. Ne donner que la commande dont les cas ont besoin, sur une matière que l'on a écrite ou relue.

Chaque réponse est bornée à 8 000 jetons. Sans outil, un modèle peut dérouler de faux appels d'outils : 128 505 jetons et 350 secondes sur un appel, mesurés le 28/12/2026. Une réponse coupée n'a pas sa ligne finale, et le cas échoue.

## Les 12 règles

| Règle | Refus du banc, avant tout appel sauf mention |
|---|---|
| BM-1 | un jeu illisible ou incomplet : id, rôle, date de gel, format de réponse, cas avec question et critères |
| BM-2 | un jeu sans `matiere/` |
| BM-3 | un cas sans source, ou dont la source n'est pas dans `matiere/` |
| BM-4 | des configurations mal formées, moins de 2 configurations, un seuil d'écart non déclaré |
| BM-5 | un modèle hors des familles Claude : refus motivé, jamais un appel |
| BM-6 | une autorisation absente, ou un modèle qu'elle ne nomme pas |
| BM-7 | l'absence de témoin : une configuration `temoin: true` et `contexte: false`, une seule |
| BM-8 | un plafond d'appels absent, ou plus bas que le passage prévu ; en cours de jeu, l'appel qui le dépasserait |
| BM-9 | moins de 2 rejeux |
| BM-10 | un exécutant introuvable : jamais simulé |
| BM-11 | à la reprise, un jeu, des configurations ou un nombre de rejeux qui ont changé |
| BM-12 | un shell entier : `Bash` ou `PowerShell` dans `autorises` sans commande nommée |

## Le bilan

`bilan.md` et `bilan.json` s'écrivent dans le dossier du passage. Le bilan nomme, par configuration, le modèle et la version servie, l'effort, le taux de réussite de chaque rejeu, la durée, les jetons et le prix de liste. Il donne la date du passage, le nombre de rejeux, l'empreinte du jeu et les appels consommés.

Sous l'abonnement, le prix de liste n'est pas facturé. Le quota consommé ne se lit pas dans le bilan : le relever avant et après le passage, dans l'événement `rate_limit_event` d'un appel `--output-format stream-json --verbose`.

Le verdict d'une comparaison tient pour tout couple de rejeux :

| Verdict | Condition, avec les taux par rejeu de A et de B |
|---|---|
| A devant | le plus bas de A dépasse le plus haut de B d'au moins le seuil |
| A derrière | l'inverse |
| à égalité | aucun couple de rejeux ne s'écarte du seuil |
| non départagé | les rejeux se chevauchent : 2 rejeux pourraient rendre 2 verdicts opposés |

Le verdict du banc porte sur le jeu, pas sur les modèles :

- PASS : le témoin privé de contexte perd contre chaque configuration complète. Les écarts se lisent.
- FAIL : le témoin ne perd pas. Le jeu ne discrimine pas, ses écarts ne se lisent pas.
- SKIP : une exécution au moins n'a pas de réponse jugée. Aucun verdict de comparaison n'est rendu.

Le résultat est un écart mesuré sur un jeu, pour un rôle, à une date. Ce n'est pas un classement général de modèles.

## La recette

`scripts/self-test.mjs` joue 11 cas sur `fixtures/banc-metier/`, sans appeler de modèle. La variable `BANC_METIER_SIMULATEUR` y remplace l'exécutant par `fixtures/banc-metier/simulateur.mjs`. Un passage joué ainsi est marqué « simulation », et son bilan le dit en première ligne.

Le test à double sens : le simulateur honnête cherche la réponse dans la matière et le témoin perd, le banc rend PASS. Le simulateur devin répond juste sans matière, le témoin ne perd plus, le banc rend FAIL.

## Hors de cette version

- Les modèles hors Claude : ouverts, spécialisés, hébergés chez un client. La voie se rouvre par une décision de doctrine du pilot, avec l'autorisation et la clé du client.
- Un shell entier donné à l'exécutant. Depuis la 1.15.0, une commande nommée peut lui être permise ; un rôle qui reçoit tout le shell en service reste mesuré sur cette seule commande, et le rapport le dit.
- Le plafond d'appels du banc est le sien. Il reprend le principe du gate G0 sans passer par la file des tickets.
