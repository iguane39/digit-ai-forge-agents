# Brief du geste concevoir : améliorer la page de sélection d'une revue des intentions

Ce brief part tel quel vers Codex et Gemini, avec la page de base `page-base.html` dans le dossier.

## Le lecteur et ce qu'il veut faire, dans cet ordre

La page sert le porteur d'un produit logiciel. Il lit une revue : chaque rôle d'utilisateur, sa note sur 10, les
défauts prouvés et les sujets à implémenter. Il choisit quoi construire, puis colle un prompt dans une nouvelle
session de travail. Ses 4 intentions, à servir dans cet ordre :

1. I1 : voir en 2 minutes où en est chaque rôle.
2. I2 : comprendre chaque défaut et sa preuve.
3. I3 : choisir des sujets, à partir des défauts ou directement.
4. I4 : obtenir un prompt exact et le coller dans une nouvelle session.

## Ce que tu rends

- `variante.html` : ta version de la page, un fichier unique.
- `DIRECTION.md` : une seule phrase qui nomme ta direction.

## Ce qui ne bouge pas

- Le contenu : chaque information de la page de base reste dans la tienne, dans le même ordre de chapitres.
  Tu ne retires ni ne résumes aucune ligne de tableau, aucun constat, aucune preuve.
- Le bloc de données `<script type="application/json" id="donnees-revue">` reste tel quel : la propagation des
  coches et le prompt en dépendent.
- La règle des coches : un sujet est coché si son choix manuel est « coché », ou si son choix n'est pas « décoché »
  et qu'au moins un défaut coché le liste. Cocher un défaut efface un choix manuel « décoché » de ses sujets.
  Toutes les cases d'un même sujet, ou d'un même défaut, montrent le même état.
- Les commandes Tous et Aucun de chaque tableau et de la page, le prompt recalculé à chaque coche, le bouton
  « Copier » avec son repli et sa zone `aria-live`, les filtres et la recherche des tableaux.
- Les attributs `class="coche-defaut"`, `class="coche-sujet"`, `data-defaut`, `data-sujet`, `data-action`,
  `data-cible`, `data-table`, et les identifiants `prompt-texte`, `prompt-copier`, `prompt-etat`, `prompt-vide` :
  l'oracle de la page les lit.
- Fichier autonome : styles et scripts dans le fichier, aucun appel réseau, aucune police distante.
- Thème clair par défaut, bascule sombre câblée ; couleurs en variables `:root` ; contraste AA ; chaque case
  étiquetée et atteignable au clavier ; page conçue à 1920 px et sans débordement de 390 à 3840 px.

## Ce que tu peux changer

La hiérarchie visuelle, la mise en page, le sommaire, la façon de montrer une note, un défaut et sa preuve,
la place et la forme du panneau du prompt, tout ce qui sert mieux I1 à I4.
