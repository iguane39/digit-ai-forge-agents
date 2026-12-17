# Corpus de fidélité de la transcription — format

Ce dossier décrit le format d'un corpus annoté qui permettrait de mesurer la fidélité des transcripts du geste `transcrire`. Il ne contient aucun corpus. Aucun corpus réel n'existe à ce jour. Le constituer demande des enregistrements dont le porteur a le droit de se servir, et une annotation faite à l'écoute, que ni Claude, ni Codex, ni Gemini ne peuvent faire à sa place. Un corpus synthétique en tient lieu depuis le 16/12/2026 : ses réunions fictives sont lues par les voix de Windows, donc leur texte exact est connu sans écoute (section « Corpus synthétique »). Sa recette (`scripts/recette-chaine-audio.mjs`) exerce `scripts/mesurer-fidelite.mjs` sur des textes fictifs.

## Pourquoi un corpus

Le lanceur et l'assemblage jugent la structure d'un transcript : tours non vides, horodatages lisibles et croissants, couverture de la durée, contextes identiques. Aucun contrôle ne juge si le texte dit ce qui a été dit. Le 05/12/2026, le transcript d'une tranche de 18 min 45 s a été comparé une fois à un texte venu d'une API (88,1 % des mots de l'API retrouvés, relevé dans le commentaire de `controlerTranscript`). Une comparaison unique à une référence qui n'est pas une écoute ne dit rien de la fin silencieuse ni des paroles coupées à la frontière de deux tranches. Un corpus annoté à l'écoute le permet.

## Où il vit

Hors du dépôt. Un enregistrement de réunion et sa transcription mot à mot sont des données de client : le skill est versionné dans une forge publique, et ni l'audio ni la référence n'y entrent jamais. Seul ce README y vit. Les cas réels restent sous le dossier de travail du porteur, hors de tout dépôt git, ou sont des enregistrements fictifs joués pour l'occasion.

## Un cas

Un dossier par cas, nommé par un identifiant sans nom de client :

| Fichier | Contenu |
|---|---|
| `audio.mp3` | l'enregistrement, MP3, d'au plus 20 minutes si le cas se joue sur une seule tranche |
| `reference.json` | l'annotation faite à l'écoute, format ci-dessous |
| `notes.md` | qui a annoté, le jour, ce qui est douteux à l'écoute, l'autorisation d'usage de l'enregistrement |

Un cas plus long qu'une tranche se joue par la chaîne complète (`transcrire-reunion.mjs`) ; sa référence porte alors des repères mesurés depuis le début de l'enregistrement, comparés au Markdown assemblé.

## Format de `reference.json`

```json
{
  "cas": "atelier-fictif-01",
  "duree_s": 600,
  "tours": [
    { "t": "00:05", "locuteur": "Alice", "texte": "Bonjour, on ouvre l'atelier." },
    { "t": "00:21", "locuteur": "Bob", "texte": "Merci. Je commence par la feuille de route." }
  ],
  "silences": [
    { "debut": "09:20", "fin": "10:00" }
  ],
  "frontieres": ["09:22"]
}
```

- `tours` : la transcription mot à mot, un tour par changement de locuteur, `t` au début du tour, au format de l'interface 8 (`M:SS`, `MM:SS` ou `H:MM:SS`, fraction `.mmm` ignorée). `locuteur` est le prénom entendu, ou « Locuteur 1 », « Locuteur 2 » comme le fait le transcripteur ; le script rapproche chaque étiquette du transcript de celle qu'elle rencontre le plus, donc les deux nommages se comparent. `texte` est verbatim : sans résumé, sans reformulation, `[inaudible]` pour un passage qu'on n'entend pas.
- `silences` : les plages où personne ne parle, de dix secondes ou plus. Un tour du transcript qui commence dans l'une d'elles est de la parole inventée sur un silence ; c'est le défaut de la fin silencieuse.
- `frontieres` : les instants où la chaîne coupe l'enregistrement en tranches, relevés dans `index.json` du dossier de travail (`debut_s` de chaque tranche après la première). Les tours de référence qui commencent à moins de `--fenetre-frontiere-s` (15 s par défaut) d'une frontière sont comptés à part, avec ceux qui manquent au transcript : c'est la parole coupée à la frontière.

## Ce que le corpus doit contenir

Les cas qui ont déjà fait défaut, ou que la revue du 15/12/2026 a nommés :

1. une fin silencieuse d'au moins une minute (le transcripteur y invente du texte) ;
2. de la parole continue de part et d'autre d'une frontière de tranche, avec et sans `--chevauchement-s` ;
3. deux locuteurs qui se coupent la parole ;
4. des noms propres, des sigles et des chiffres dits à voix haute ;
5. un enregistrement de mauvaise qualité (salle, appel téléphonique) ;
6. un locuteur qui parle seul plus de cinq minutes.

Le nombre de cas et leur durée ne sont pas fixés : aucune mesure n'établit ce qu'il faut pour trancher. Le premier corpus se constitue petit, et ses mesures disent s'il faut l'étendre.

## Mesurer

```
node scripts/mesurer-fidelite.mjs --hypothese <transcript.json|transcript.md> --reference <reference.json> [--fenetre-frontiere-s 15] [--sortie <res.json>]
```

`--hypothese` est le JSON du geste (`{"tours":[…]}`, repères depuis le début de la tranche) ou le Markdown assemblé (repères depuis le début de l'enregistrement). La sortie donne :

- `mots` : le taux d'erreur de mots (`wer`, distance de Levenshtein par mots) avec ses substitutions, omissions et insertions ;
- `mots_hors_nombres` : le même taux, chiffres et mots de nombre retirés des deux côtés ;
- `valeurs` : la fidélité des montants, dates, pourcentages, durées et nombres, lus en chiffres comme en lettres et comparés à côté des deux taux de mots (« 5 000 euros » contre « 50 000 euros » : 0 erreur hors nombres, 1 erreur de valeur) ; elle rend les erreurs, leur taux, le détail par catégorie et la liste des écarts ;
- `tours` : les tours de la référence alignés, omis, et les tours du transcript inventés ;
- `locuteurs` : les erreurs de locuteur sur les tours alignés ;
- `reperes` : l'écart de repère, moyen, médian et maximal ;
- `silences` et `frontieres` : les deux défauts nommés plus haut.

Aucun seuil n'est posé : le script mesure, il ne juge pas. Les seuils se décideront sur les premières mesures réelles, et s'écriront à ce moment-là, avec la date et le corpus qui les fondent.

## Corpus synthétique

Le 16/12/2026, la question « l'effort `medium` suffit-il à la transcription ? » attendait un enregistrement autorisé. Elle a été tranchée sans lui : une réunion fictive, écrite pour l'occasion, est lue réplique par réplique par 3 voix françaises hors ligne de Windows (Hortense, Paul, Julie). Le texte de la référence est celui que la voix lit, et chaque repère se mesure sur les échantillons : la référence est exacte par construction, sans écoute.

Le dossier `synthetique/` porte de quoi reconstruire les cas ; l'audio, 6 Mo par cas, n'est pas versionné :

| Fichier | Rôle |
|---|---|
| `scenario-long.json` | la réunion de 13 min 25 s : 44 répliques, 3 interruptions, un monologue de 4 minutes, 75 s de silence final |
| `scenario-01.json` | sa première partie, dont les 300 premières secondes font le cas téléphonique |
| `construire.py` | lit un scénario, fait lire chaque réplique, assemble l'audio, écrit `audio.mp3`, `reference.json` et `reperes-exacts.json` ; `--telephone 300` garde 300 s, coupe la bande à 300-3 400 Hz et ajoute un bruit de salle |
| `tts-onecore.ps1` | la lecture par les voix OneCore de Windows (WinRT), hors ligne et sans clé |

```
python -I construire.py scenario-long.json <dossier hors dépôt>
python -I construire.py scenario-01.json <dossier hors dépôt> --telephone 300
```

`construire.py` demande `numpy` et `imageio-ffmpeg` (l'encodeur MP3). La référence fait un tour par réplique ; le transcripteur en fait un par changement de locuteur. Pour la mesure des tours, les répliques consécutives d'un même locuteur se fusionnent ; la mesure des frontières garde la référence par réplique.

Mesures du 16/12/2026, 5 paires high et medium jouées en même temps sur l'abonnement :

| Cas | Effort | Durée | Taux d'erreur brut | Hors nombres | Tours, locuteurs, silence |
|---|---|---|---|---|---|
| réunion, 1 tranche, essai 1 | high / medium | 101 s / 96 s | 8,97 % / 8,54 % | 1,07 % / 1,07 % | identiques, 0 erreur |
| réunion, 1 tranche, essai 2 | high / medium | 106 s / 81 s | 8,92 % / 9,07 % | 1,18 % / 1,18 % | identiques, 0 erreur |
| téléphone, essai 1 | high / medium | 109 s / 75 s | 12,02 % / 11,46 % | 3,01 % / 3,01 % | identiques, 0 erreur |
| téléphone, essai 2 | high / medium | 119 s / 87 s | 12,02 % / 12,25 % | 3,01 % / 3,01 % | identiques, 0 erreur |
| réunion, 3 tranches de 268 s | high / medium | 151 s / 79 s | 9,51 % / 9,99 % | 1,23 % / 1,55 % | identiques : 3 erreurs de locuteur, 1 tour omis aux frontières |

Le taux brut compte « 17 mai » contre « dix-sept mai » comme 3 erreurs : les nombres y pèsent 8 points sur 9, d'où le taux hors nombres de `mesurer-fidelite.mjs`. Aucun tour n'a été inventé dans le silence final. Les défauts de frontière sont ceux de la chaîne sans chevauchement, aux 2 efforts. Le porteur a tranché le 16/12/2026 (D-301 (b)) : `transcrire` reste à `high` au référentiel `references/modeles-tiers.json`, et la bascule à `medium`, 29 % de temps en moins, attend une mesure sur une réunion réelle.

Ce que ce corpus ne dit pas : des voix humaines, une salle réelle, des accents, deux personnes qui parlent fort en même temps. Le corpus réel décrit plus haut reste à constituer.

## Ce qui reste à faire, et à qui

| Action | Qui |
|---|---|
| Choisir ou faire jouer des enregistrements dont l'usage est autorisé | utilisateur |
| Annoter chaque cas à l'écoute (`reference.json`, `notes.md`) | utilisateur |
| Jouer la chaîne sur chaque cas et lancer la mesure | IA |
| Fixer les seuils d'acceptation d'après les premières mesures | décision humaine |
