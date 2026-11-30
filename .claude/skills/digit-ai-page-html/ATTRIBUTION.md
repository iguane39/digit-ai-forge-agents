# Attribution — Modern Web Guidance (Google Chrome)

Une partie des règles de ce skill, les contrôles K de `scripts/check_html.py` et les amendements de
`references/bonnes-pratiques.md` signalés « Modern Web Guidance », est **adaptée** de Modern Web Guidance,
le recueil de guides de développement web publié par l'équipe Google Chrome.

## Source

| Champ | Valeur |
|---|---|
| Œuvre | Modern Web Guidance, Google Chrome |
| Adresse | https://github.com/GoogleChrome/modern-web-guidance |
| Version lue | commit `9eb7c28` (`9eb7c2884b645e85d6da1731fcaa96f5146f01a6`), 30/11/2026 ; version de guides `2026_11_26-0b45137d` |
| Licence des guides | Creative Commons Attribution 4.0 International (**CC-BY 4.0**), https://creativecommons.org/licenses/by/4.0/ — dossier `guides/`, d'après la section « License » du `README.md` du dépôt |
| Licence du code de l'éditeur | Apache License 2.0. **Rien de ce code n'est repris ici** : ni script, ni outil en ligne de commande |
| Mention « adapté » | **Oui, ce travail est adapté, non copié.** Les prescriptions retenues sont reformulées en français, regroupées en grappes (K2 à K18, numérotation de l'étude 20261130h), et transformées en règles lisibles sur un fichier HTML statique. Les guides ne sont pas copiés dans le dépôt |
| Aval | Google Chrome n'a ni relu, ni approuvé, ni cautionné cette adaptation. Une erreur de transcription est la nôtre, pas la sienne |

Les guides ne sont pas installés : le skill de l'éditeur (`npx modern-web-guidance`) n'est pas utilisé, ses requêtes de
recherche partent chez l'éditeur et son déclencheur impose le thème sombre (étude 20261130h, option O1, réfutée).

## Ce qui a été versé, et où

| Grappe | Prescription adaptée | Où | Nature |
|---|---|---|---|
| K2 | un champ de saisie a un libellé, jamais le seul `placeholder` | `check_html.py` K2 | avertissement |
| K4 | un seul `main` ; des `nav` multiples nommées ; rien de focalisable sous `aria-hidden` | `check_html.py` K4a, K4b, K4c | avertissement |
| K5 | le zoom n'est pas bloqué ; pas de hauteur fixe sur du texte | `check_html.py` K5a, K5b | avertissement |
| K6 | pas de `tabindex` positif ; pas de `tabindex="0"` sur un élément déjà focalisable | `check_html.py` K6a, K6b | avertissement |
| K7 | un bloc de code qui défile se prend au clavier | `check_html.py` K7 | avertissement |
| K8 | une image déclare ses dimensions ou son rapport | `check_html.py` K8 | avertissement |
| K12 | le texte porteur de sens reste dans le DOM, hors de `content:` | `check_html.py` K12 | avertissement |
| K13 | un SVG qui informe a un nom ; un graphique a sa description longue | `check_html.py` K13a, K13b | avertissement |
| K18 | pas de `user-select: none` sur du texte de contenu | `check_html.py` K18 | avertissement |
| K9 | recouvrements natifs : `dialog`, `popover`, fermeture visible, nom | `references/bonnes-pratiques.md` § 4 | règle écrite |
| K10 | `details` et `summary` natifs | `references/bonnes-pratiques.md` § 2 | règle écrite |
| K14 | mode contraste forcé | `references/bonnes-pratiques.md` § 4 | règle écrite |
| K15 | pause du mouvement, pas de clignotement | `references/bonnes-pratiques.md` § 5 | règle écrite |
| K16 | lien d'évitement | `references/bonnes-pratiques.md` § 4 | règle écrite |

Les seuils des contrôles K13b (douze formes) et K18 (quarante caractères) sont des propositions de ce socle, pas de l'amont.

## Ce qui n'a PAS été repris

- **Les 11 prescriptions que l'étude 20261130h classe en contradiction avec des décisions du socle** (5 décisions) : le thème sombre
  imposé par `color-scheme: light dark` et `prefers-color-scheme` (le socle reste en thème clair, règles G1 et L38 : un livrable
  s'ouvre identique chez tous ses lecteurs), l'infobulle par `title`, la taille de police en `px`, le plafond de 80 caractères
  posé sur le paragraphe, le sujet de la page en tête du `<title>` (le titre porte la marque d'abord, A4).
- Les 549 prescriptions hors périmètre du socle (JavaScript, sécurité, performance, vie privée, formulaires qui envoient des données).
- K1 et K3 (se mesurent au rendu), K11 (`content-visibility`, un essai à mesurer avec l'export PDF), K19 (revue de 4 composants).

## Suivi

La comparaison avec l'amont se rejoue à chaque nouvelle version de guides ; aucune mise à jour n'est automatique. Revue prévue
le 31/01/2027 : combien de grappes sont devenues des contrôles joués, et l'amont a-t-il changé de licence, de télémétrie ou de version.
