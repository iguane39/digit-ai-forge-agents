# Rubrique de la page de sélection : 6 lignes notées de 0 à 5, total sur 30

Lecteur : Claude, quand il note la page de base et chaque variante d'une exécution (C.4 et C.8 du skill). La
rubrique est fixe : aucune exécution ne la réécrit. Chaque niveau porte un repère que l'on constate sur la page
ouverte, sans interprétation. Une ligne se note au plus haut niveau dont **tous** les repères sont constatés.

La note d'une page est la somme de ses 6 lignes. Une variante ne remplace la page de base que si elle passe
tous les oracles de page et si sa note dépasse celle de la base d'**au moins 2 points sur 30**
(`scripts/garde-page.mjs`, `ECART_MINIMAL`). Claude note toutes les pages avant de lire la phrase de direction
de chaque agent.

## I1 — voir en 2 minutes où en est chaque rôle

| Niveau | Repère observable |
|---|---|
| 0 | Aucune note de rôle n'est visible sans défiler au-delà du 3ᵉ écran à 1920 px. |
| 1 | Les notes existent, mais seulement dans le chapitre de chaque rôle. |
| 2 | Un tableau donne la note retenue de chaque rôle, sans les notes par modèle. |
| 3 | Le tableau des notes donne la note retenue, les notes par modèle et les modèles qui ont noté. |
| 4 | Niveau 3, et le tableau tient dans le premier écran sous l'en-tête, ou le sommaire y mène en 1 clic. |
| 5 | Niveau 4, et chaque rôle porte à côté de sa note son nombre de défauts graves et majeurs. |

## I2 — comprendre chaque défaut et sa preuve

| Niveau | Repère observable |
|---|---|
| 0 | Un défaut n'a pas de preuve affichée. |
| 1 | Chaque défaut affiche `fichier:ligne`, sans l'extrait. |
| 2 | Chaque défaut affiche `fichier:ligne` et l'extrait cité. |
| 3 | Niveau 2, et la gravité se lit par un libellé, pas seulement par une couleur. |
| 4 | Niveau 3, et les défauts graves sont réunis avant les sujets, dans un chapitre à eux. |
| 5 | Niveau 4, et chaque défaut nomme les sujets qui le corrigent, ou la coche le montre sans quitter la ligne. |

## I3 — choisir des sujets, à partir des défauts ou directement

| Niveau | Repère observable |
|---|---|
| 0 | Une case manque à un défaut ou à un sujet. |
| 1 | Chaque défaut et chaque sujet portent une case, sans Tous ni Aucun. |
| 2 | Niveau 1, et chaque tableau de défauts ou de sujets porte sa paire Tous et Aucun. |
| 3 | Niveau 2, et la page porte en tête une paire Tous et Aucun pour tous les défauts et une pour tous les sujets. |
| 4 | Niveau 3, et le nombre de sujets choisis se lit en permanence, ou en tête de page. |
| 5 | Niveau 4, et les groupes recommandés se cochent d'un geste chacun. |

## I4 — obtenir un prompt exact et le coller dans une nouvelle session

| Niveau | Repère observable |
|---|---|
| 0 | Aucun prompt n'est rendu. |
| 1 | Le prompt existe, mais ne suit pas les coches. |
| 2 | Le prompt suit les coches ; la sélection vide n'est pas dite. |
| 3 | Niveau 2, la sélection vide est dite et « Copier » est désactivé sans sujet. |
| 4 | Niveau 3, et « Copier » annonce « Copié » ou l'échec dans une zone `aria-live`. |
| 5 | Niveau 4, et le prompt s'atteint en 1 clic depuis tout point de la page (lien ou panneau toujours visible). |

## Lisibilité

| Niveau | Repère observable |
|---|---|
| 0 | `render_page.py` rend un bloquant à une des 7 largeurs, en clair ou en sombre. |
| 1 | Aucun bloquant ; un tableau se lit en défilement horizontal à 1920 px. |
| 2 | Aucun défilement horizontal à 1920 px ; un tableau déborde ou défile à 390 px. |
| 3 | Les tableaux se replient en cartes sous 900 px, sans défilement horizontal à 390 px. |
| 4 | Niveau 3, et un sommaire reste visible au défilement à 1920, 1024 et 390 px. |
| 5 | Niveau 4, et chaque chapitre ouvre sur une phrase qui dit ce qu'il contient. |

## Accessibilité

| Niveau | Repère observable |
|---|---|
| 0 | Une case sans nom accessible, ou un contraste sous AA mesuré par `render_page.py`. |
| 1 | Toutes les cases ont un nom ; une commande n'est pas atteignable au clavier. |
| 2 | Tout est atteignable au clavier ; l'anneau de focus manque sur une commande. |
| 3 | Anneau de focus partout ; une valeur de couleur (gravité, priorité) n'a pas de légende visible. |
| 4 | Niveau 3, et chaque valeur de couleur renvoie à sa légende visible par `aria-describedby`. |
| 5 | Niveau 4, et le thème sombre passe `render_page.py` aux 7 largeurs. |
