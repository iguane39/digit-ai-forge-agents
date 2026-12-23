---
lecteur: une session Claude Code qui met une réunion enregistrée en texte par transcrire-reunion.mjs ; le développeur qui maintient le skill
---

# La chaîne audio : transcrire une réunion (version 1.21.0)

La transcription d'une réunion n'est pas un geste du Trio : un seul tiers y travaille, Gemini par Antigravity, sans confrontation ni arbitrage. Elle sert la
contrainte C-1 de `CASCADE.json` (l'abonnement du porteur plutôt qu'une clé d'API) et aucune tactique du Trio ; la cascade la range en non-objectif N-3.
`lanceur.md` garde le contrat du geste `transcrire` d'`agent-tiers.mjs` (une tranche d'audio) ; ce fichier décrit la chaîne qui découpe, transcrit et assemble
une réunion entière. L'origine de chaque règle est dans `historique.md`.

Une réunion entière passe par la chaîne du skill, jamais par une copie chez le produit :

```
node {skilldir}/scripts/transcrire-reunion.mjs --audio <f.mp3> --travail <hors dépôt> --transcript <cr.md> --contexte "<qui, quel client, quoi>" --objet porteur --titre "<titre>" --date AAAA-MM-JJ
```

`--objet` (`porteur`, `challenge`, `banc` ou `recette`) est obligatoire depuis Trio-25 (C1) : sans lui, la chaîne refuse en code 2, sans rien découper. Chaque tranche le passe au lanceur,
dont le journal des gestes le recopie avec le parcours `transcrire-reunion.mjs` (C3) : une transcription lancée par la chaîne n'est pas comptée « hors parcours ».

Usage complet : `--audio --travail --transcript --contexte|--fichier-contexte --objet --titre --date [--debut HH:MM] [--participants "A ; B"] [--source] [--tranche-s 1125]
[--refaire | --refaire-tranches 2,5] [--parallele 1-3] [--chevauchement-s 0-15] [--delai] [--modele] [--effort] [--sortie]`, et `--aide`. Une option inconnue, sans valeur
ou un mot isolé refuse en code 2, sans rien découper.

## Contexte et porte des noms

- Le contexte est obligatoire (`--contexte` ou `--fichier-contexte`). Il passe la porte des noms avec chaque tranche, de 20 minutes au plus (`--tranche-s`, 1 125 s par défaut) ;
  des contextes divergents arrêtent l'assemblage (code 1, tranches nommées, remède `--refaire-tranches`), et `--refaire-tranches 2,3` retranscrit les tranches nommées.
- `--fichier-contexte <f>` du geste `transcrire` : texte UTF-8, marque d'ordre et fins de ligne CRLF retirées, exclusif de `--contexte` ; un fichier absent ou vide refuse en code 2,
  et les messages ne citent ni le chemin ni le texte.
- Chaque essai travaille dans `tNN.essai-K`, qui ne porte que la tranche audio, son `contexte.txt` et la consigne du lanceur ; le contexte passe au lanceur par `--fichier-contexte`,
  jamais en ligne de commande.

## Découpe, essais, reprise

- Avant toute découpe, la chaîne joue `etat --verifier --agent antigravity` et juge Antigravity. Installé et connecté mais en échec : FAIL en code 1 (`motif_code: sonde_en_echec`, `sonde.motif`),
  sans rien découper ni écrire. Non installé, non connecté ou sonde illisible : elle continue et `sonde` le dit. Codex n'est ni détecté ni sondé (TF-3285).
- Un dossier de travail déjà découpé (`index.json`) attend le plan des tranches : sans tranche à transcrire, aucun agent n'est appelé et la sonde n'est pas jouée
  (`sonde.jouee: false`, `motif` qui le dit) ; avec une tranche à transcrire, elle se joue avant la première, et son échec rend FAIL (`sonde_en_echec`) sans qu'aucune
  tranche soit lancée ni le transcript réécrit.
- Chaque tranche lance le lanceur avec `AGENT_TIERS_DEMANDE` (un identifiant de 12 hexadécimaux par réunion, gardé dans `demande.json` du dossier de travail et rendu à
  `reunion.demande`) et `AGENT_TIERS_ESSAI` (le rang de l'essai de la tranche) : le journal des gestes relie tous les essais d'une réunion.
- `--parallele <n>` (défaut 1, au plus 3) : tranches en parallèle borné, ordre conservé. Le gain sur le quota réel n'est pas mesuré : le défaut reste 1 tant qu'un essai sur 2 tranches ne
  l'a pas établi.
- À la reprise, `decouper.py` réutilise les tranches intactes (empreinte par tranche dans l'index) au lieu de tout réécrire ; il rend une seule tranche quand la durée tient dans `--tranche-s`.
- `provenance.json` par tranche : empreintes de la tranche et du contexte, modèle demandé, `effort_demande`, `modele_effectif` (lu par un lancement `--a-blanc` du lanceur, environ 3 s, ou
  `--modele`), version du contrat (3). Un autre modèle effectif, un autre effort, un autre contrat ou une tranche altérée refont la tranche ; un contexte différent arrête tout (code 1,
  tranches nommées, remède `--refaire-tranches`). Un dossier de travail transcrit sous un contrat plus ancien voit toutes ses tranches refaites. Un dossier sans provenance mais au même
  `contexte.txt` se reprend sans relance.
- Un essai PASS ou PARTIEL bascule par renommage de dossier : `tNN` devient `tNN.acquis`, l'essai devient `tNN`, puis `tNN.acquis` s'efface. Une coupure entre les 2 renommages se lit et
  se répare à l'ouverture suivante (`bascules_reparees`) : jamais un état mêlé de 2 essais. Une relance en FAIL garde l'acquis (`transcript-fail.json`, PARTIEL, `acquis_conserve`).
  `tNN/resultat.json` porte le résultat du lanceur (`resultats/tNN.json` en repli), `resultats/tNN.essai-K.json` le détail de chaque essai. `reunion.json` passe par
  `reunion.candidate.json`, promu après la garde.

## Assemblage

- L'assemblage ne lit que les tours valides (texte et locuteur non vides, repère `M:SS`, `MM:SS` ou `H:MM:SS`, fraction de 3 chiffres ignorée, plage dont seul le début compte) et ne recale
  jamais une tranche sur un repère illisible ou supérieur à 3 fois sa durée. `tours_ecartes` et `reperes_ecartes` sont comptés, PARTIEL s'il y en a.
- `--chevauchement-s <s>` (défaut 0, au plus 15, au plus la moitié d'une tranche) : l'assemblage ne retire un tour de la zone recouverte que si la tranche voisine porte un tour équivalent
  (repère à 5 s au plus, texte ressemblant à 0,8 au moins), et le garde une fois, du côté le plus loin de la coupe ; une voisine manquante ne retire rien, un tour à repère illisible n'est
  jamais retiré. Deux tours qui se contredisent par une négation (« ne … pas », « non », « jamais », « rien »…) dite d'un côté seulement, ou par un nombre (« 5 000 » contre « 50 000 »),
  ne sont jamais équivalents : les deux sont gardés. Dans le doute, le doublon se garde.
- Les sorties ne recopient ni titre, ni participants, ni contexte : `contexte_empreinte` (12 caractères) et numéros de tranche. Le motif libre du lanceur n'y entre pas : `motif_code`
  (liste fermée), `motif_codes`, les comptes (`controle`) et `detail`, le chemin du résultat complet sur disque. Les prénoms entendus (`controle.locuteurs`) y restent.

## Mesurer la fidélité

`mesurer-fidelite.mjs` mesure erreurs de mots, omissions, insertions, erreurs de locuteur et écarts de repère contre une référence annotée ; `references/corpus-transcription/README.md` décrit
le format. Le corpus n'est pas constitué : il demande des enregistrements autorisés et une annotation à l'écoute. Sa clé `valeurs` mesure à part les montants, dates, pourcentages, durées et
nombres, en chiffres ou en lettres : « 5 000 euros » contre « 50 000 euros » compte 1 erreur de valeur et aucune dans `mots_hors_nombres`. La bascule de la transcription à l'effort `medium`
attend une mesure réelle de cette fidélité (décision du porteur du 16/12/2026) ; `recette-chaine-audio.mjs` rejoue la chaîne contre un faux Antigravity (`AGENT_TIERS_AGY_JS`).

## Clé d'API et dépense

Le lanceur n'emploie jamais de clé d'API (C-1). Seule exception, la transcription : après un FAIL mesuré du geste `transcrire` et l'accord du porteur sur la dépense. Cet accord s'écrit sur la
commande, `FORGE_DEPENSE_GO="<mots du porteur>"` (10 caractères au moins). Sans lui, la garde de commande du pilote (`oracles/hook-gardes-commande.mjs`) refuse toute clé d'API fournie à
`agent-tiers.mjs`, et `FORGE_POSTE_GO` y garde de même un téléchargement d'exécutable ou un exécutable lancé depuis un dossier temporaire. La voie par abonnement passe sans GO.
