---
lecteur: une session Claude Code qui répond à une question, un choix ou une étude avec le Trio ; le développeur qui maintient le skill
---

# Une question, un choix, une étude : le dossier de sources (levier L7, STR-1)

En relecture, Codex et Gemini n'ont ni commande ni accès au web. Sur une question sans dossier, ils répondent de mémoire et leur accord ne prouve rien. L'ouverture du web aux tiers
est écartée : une requête écrite par un tiers est une sortie que la porte des noms ne voit pas. La voie retenue le 22/12/2026 est celle du levier L7 (étude 20261222c du pilot).
Claude cherche et monte un dossier de sources daté. Un tiers vérifie les affirmations décisives, l'autre cherche les contre-exemples.

## Quand l'employer

Quand la réponse repose sur des faits qui changent ou qu'un tiers n'a pas sous la main. Exemples : l'état d'un produit, d'un tarif, d'une règle, d'un outil, d'un texte officiel.
Une réponse de pur raisonnement, sans fait à citer, reste une relecture ordinaire (`SKILL.md`, ligne « une question, un choix, une étude »). Un document, un prompt ou du code à relire n'ont pas besoin de dossier de sources.

## Le dossier que Claude monte

Un dossier hors dépôt, qui devient `--entree` : une question en tête, un fichier par source, un fichier des affirmations.

- `sources/NN-<nom court>.md`, un fichier par source. Il porte la date de consultation, relevée à l'horloge de la session (`date`) et jamais devinée, puis l'adresse ou le chemin de la source.
  Viennent ensuite les extraits cités mot pour mot, chacun avec sa position (section, ligne, minute). Un extrait n'est jamais reformulé : une paraphrase n'est pas une citation.
- Une source que Claude n'a pas rouverte pendant l'étude porte la mention « de mémoire, à vérifier » à la place de la date, et aucun extrait. Les tiers la lisent comme une affirmation sans appui.
- `affirmations.md` liste les affirmations décisives, celles dont la réponse dépend : une par ligne, avec le numéro de la source qui l'appuie, ou « de mémoire ». Les conclusions de Claude n'y figurent pas : elles
  restent dans la réponse scellée (`--reponse-claude`), hors du dossier.
- Le dossier passe la porte des noms comme tout dossier envoyé. Un extrait qui nomme un client ou un produit privé fait refuser l'envoi : le remède est `--pseudonymes` (table « nom réel => nom d'emprunt »),
  sur un `--travail` neuf. Une source qu'aucun nom d'emprunt ne sauve ne part pas, et l'index de Claude la note « retirée : porte des noms ».

## Les 2 angles types

`--angles` reçoit un fichier de 2 sections, une par tiers, tirées au sort entre eux (`lanceur.md`). Le fichier prêt à l'emploi :

```
## verifier — vérifier les affirmations décisives
Pour chaque affirmation de affirmations.md, dis si l'extrait cité de sa source la soutient, ne la soutient pas ou la contredit. Une affirmation « de mémoire » ou sans source est non soutenue. Cite le fichier et la ligne.

## contre-exemples — chercher les contre-exemples
Cherche ce qui contredit la conclusion que les sources semblent porter, et ce que le dossier ne couvre pas. Un contre-exemple tiré de ta mémoire se marque « de mémoire, à vérifier ».
```

## Les retours des tiers

La confrontation et l'arbitrage suivent le parcours habituel (`clore`, puis `livrer`). 3 règles s'y ajoutent.

- Une affirmation que le tiers juge non soutenue : Claude rouvre la source. Il corrige l'affirmation, la marque « de mémoire » dans la réponse remise, ou la retire. Elle ne passe pas pour un fait.
- Un contre-exemple : Claude le vérifie dans une source rouverte avant de le retenir. Un tiers n'a pas le web, son contre-exemple vient donc souvent de sa mémoire ; écarté, il l'est avec sa preuve.
- Un manque du dossier : Claude cherche, ajoute une source datée au dossier, ou nomme la limite dans la réponse. Les tiers ne cherchent jamais.

La réponse remise au porteur cite ses sources avec leur date de consultation. L'attribution des angles se lit après l'arbitrage (`revelation`), pour dire quel angle a produit quel constat retenu.
