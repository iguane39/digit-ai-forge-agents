# Trace du Trio sur le gabarit de la page, à la création du skill (C.1 à C.5)

Lecteur : le porteur qui décide d'une évolution du gabarit, et la session qui exécute le skill. Cette trace dit
d'où vient chaque amélioration du gabarit livré, qui l'a proposée, et pourquoi elle a été retenue ou écartée.

## Le geste

- Données : la revue des intentions du 06/12/2026, indice a, convertie au schéma et pseudonymisée
  (`assets/exemple/revue-exemple.json`) ; 9 rôles, 43 défauts, 28 sujets ; 45 liens défaut-sujet inférés des
  tableaux « À implémenter » du même rôle, dont 6 revus à la main et 2 fusions de constats identiques.
- v1 : construite par Claude sur ces données (`gabarit-intentions.html` avant la passe 2).
- Variantes : `concevoir`, brief `references/brief-concevoir.md`, le 06/12/2026 à 17:48, en parallèle.
  Codex : PASS en 628 s. Gemini (Antigravity) : PARTIEL en 630 s, délai atteint avec ses 2 livrables écrits.
  Chaque paquet a passé le contrôle d'envoi avant de partir : recherche des noms PASS, oracle des secrets PASS,
  empreinte inscrite au journal des envois de la création.
- Les 2 variantes passent `oracle-intentions.mjs` : contenu, propagation, cases, séquence des coches, Tous et Aucun.
- Claude a noté les 3 pages par `references/rubrique-page.md` avant de lire la phrase de direction des agents.

## Notes par critère, sur 5

| Page | I1 | I2 | I3 | I4 | Lisibilité | Accessibilité | Total sur 30 |
|---|---|---|---|---|---|---|---|
| v1 de Claude | 4 | 4 | 4 | 5 | 5 | 5 | 27 |
| Variante de Codex | 4 | 5 | 4 | 4 | 0 | 4 | 21 |
| Variante de Gemini | 4 | 5 | 5 | 4 | 0 | 4 | 22 |
| Gabarit livré (v1 et passe 2) | 4 | 5 | 5 | 5 | 5 | 5 | 29 |

Repères qui fondent les écarts. Codex : `render_page.py` en clair rend 1 à 2 bloquants à chacune des 7 largeurs
(états indiscernables de 3840 à 390 px, sommaire perdu au défilement de 1024 à 390 px) ; son thème sombre n'a
pas été rendu, son accessibilité reste donc à 4. Gemini : `render_page.py`
rend 1 à 4 bloquants de 1440 à 3840 px, en clair comme en sombre (prose étroite, conteneur bridé), et rien ne
reste visible au défilement à 390 px.

## Améliorations

| Amélioration | Auteur | Sort | Raison |
|---|---|---|---|
| Chaque défaut nomme les sujets qui le corrigent (colonne « Corrigé par », et dans la liste des graves) | Codex, Gemini | retenue | I2 passe de 4 à 5 ; le lien vient du JSON, la page n'invente rien |
| Chaque groupe recommandé se coche et se décoche d'un geste | Gemini | retenue | I3 passe de 4 à 5 ; les boutons agissent comme des coches à la main |
| Panneau du prompt collant à droite, en 3 colonnes | Gemini | écartée | la variante rend des bloquants de `render_page.py` ; le sommaire collant de v1 mène déjà au prompt en 1 clic |
| Vue « les rôles en un coup d'œil » en tête de page | Codex | écartée | I1 reste à 4 : la vue ne donne ni les notes par modèle ni le compte des défauts ; à reprendre avec ce compte |
| En-tête plein en bleu nuit | Codex | écartée | décor sans gain de rubrique ; le socle veut un thème clair par défaut |
| Lien « aller au prompt » dans chaque tableau | Codex | écartée | redondant avec l'entrée « Prompt » du sommaire collant |
| Légende en grille de 3 colonnes | Gemini | écartée | aucun gain de rubrique |

Corrections de Claude dans la même passe, sans auteur tiers : bordure latérale de 3 px des extraits remplacée
par un cadre de 1 px (`oracle-slop`, S1), espacements ramenés à l'échelle de 4 px (`oracle-tokens`, T3), mode
d'emploi avant chaque tableau d'un rôle (`check_markdown.py`, M10).

## Écart CAP-1, fermé le 06/12/2026 par le relais

La page d'exemple dépassait 50 000 px de haut : 64 880 px à 768 px et 87 702 px à 390 px. `render_page.py` n'y
tentait aucune capture (CAP-1 de `run-oracles-design.mjs`). Le chapitre 5 se lit désormais par onglets, un par
rôle, au composant `tabs.js` du socle ; l'onglet porte le nom du rôle et sa note retenue. La page mesure
29 017 px à 768 px et 38 648 px à 390 px, et `render_page.py` la capture aux 7 largeurs, en clair et en sombre.

Les cases, Tous et Aucun de la page, la propagation et le prompt agissent sur toutes les cases du document,
panneaux masqués compris. Le banc des coches ouvre l'onglet d'une case masquée avant de la cocher, comme le
lecteur, et note à chaque pas de la séquence combien de cases du sujet étaient masquées. Sur la page d'exemple,
la séquence joue IU-34, dont 2 cases sur 4 dorment dans un onglet fermé. À l'impression, tous les panneaux se lisent.

Ce que les oracles ne voient pas : `render_page.py` et `run-oracles-design.mjs` jugent l'onglet ouvert au
chargement, le plus long ; les 8 autres panneaux, de même gabarit, ne se rendent que par
`render_page.py --sections "[role=tabpanel]"`.

## La revue réelle de Produit-82, le même jour

Sur 39 défauts et 32 sujets, la page de base mesurait encore 55 814 px à 390 px, et 2 cartes débordaient
de 66 et 74 px : une commande longue élargissait la colonne de valeur. Cette colonne devient rétractable, et
les cartes se resserrent sous 640 px (corps à 14 px, étiquette sur 28 % de la carte). La page mesure alors
47 835 px à 390 px, et l'exemple 31 793 px. La marge reste mince : une revue plus longue peut repasser le
seuil à 390 px, et le remède sera de découper les chapitres 4 et 5 en vues. Le chapitre « Recompte » a reçu
son exemple de lecture, que `check_html.py` exige dès 8 lignes (L10) et que l'exemple, sans recompte, ne
montrait pas.
