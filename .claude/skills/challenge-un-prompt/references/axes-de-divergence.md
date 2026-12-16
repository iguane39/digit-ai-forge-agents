# Axes de divergence

Ce fichier répond à une seule question : **comment générer 2 à 5 directions qui
sont de vraies alternatives, et pas 5 reformulations de la même chose ?** C'est le
point qui fait la différence entre un outil de cadrage et une cérémonie.

## La règle d'or : une décision structurante par direction

Deux directions ne divergent vraiment que si **choisir l'une ferme une porte que
l'autre laisse ouverte**. Le test de falsifiabilité : pour chaque direction, on
doit pouvoir nommer *ce qu'elle exclut*. Si deux directions excluent la même
chose, elles sont la même direction habillée deux fois — fusionner.

Deux directions peuvent partager un axe **seulement** si elles tranchent la
décision de façon opposée (ex. sur l'axe Angle : « défensif » vs « offensif »).
Sinon, une direction = un axe.

## Priorité au fond, pas à la surface

La divergence porte sur **ce que le prompt cherche vraiment**, pas sur l'habillage
de la sortie. Ordre de préférence des axes, du plus structurant au moins :

### 1. Objectif réel (le plus puissant)

Remettre en cause le *but* derrière la demande. « Tu demandes X, mais est-ce que
le vrai besoin ne serait pas Y ? » C'est l'axe qui rattrape les prompts qui
optimisent la mauvaise cible.
Exemple — prompt « résume-moi cet article » → directions : (a) *extraire les
décisions actionnables* (but = agir), (b) *vérifier si l'article dit du neuf*
(but = filtrer), (c) *préparer une objection argumentée* (but = contredire).

### 2. Périmètre

Resserrer sur un cas unique et concret, ou au contraire élargir à la catégorie.
Un prompt trop large produit du générique ; trop étroit, il rate le sujet.
Exemple — « conseils pour recruter » → (a) *un seul poste, un seul canal*, (b)
*le processus de bout en bout*, (c) *uniquement l'étape qui coince (l'onboarding)*.

### 3. Angle / parti-pris

Le même contenu, une posture différente : défensif ⇄ offensif, exhaustif ⇄
opinionné, consensuel ⇄ contrarien, descriptif ⇄ prescriptif.
Exemple — « présente les LLM en entreprise » → (a) *catalogue neutre des usages*,
(b) *plaidoyer « commencez petit »*, (c) *contrarien « la plupart des projets IA
échouent, voici pourquoi »*.

### 4. Audience / niveau

Pour qui, et à quel niveau d'expertise. Change le vocabulaire, la profondeur, les
implicites admis.
Exemple — « explique le RAG » → (a) *dirigeant non-technique (enjeu business)*,
(b) *développeur qui va l'implémenter*, (c) *pair expert (débat d'archi)*.

### 5. Livrable / format (le moins structurant — en dernier recours)

Changer la *nature* de la sortie, pas juste sa mise en forme : note ⇄ tableau de
décision ⇄ script ⇄ argumentaire ⇄ checklist. À n'utiliser comme axe de divergence
que si le format change réellement l'usage — sinon c'est de la cosmétique.

## Combien de directions

- **Minimum 2.** En dessous, il n'y a pas de choix : appliquer l'escape hatch et
  passer directement à L99.
- **Maximum 5** (A–E). Au-delà, la charge de choix dépasse le gain.
- **Jamais de remplissage.** S'il n'existe que 3 directions réellement distinctes,
  en proposer 3. Padder jusqu'à 5 recrée exactement le défaut que ce skill combat.

## Anti-patterns

1. **Cinq nuances de la même intention** (« ton plus pro », « ton plus direct »,
   « ton plus court »…) — c'est un seul axe (registre) décliné, pas cinq directions.
2. **Diverger sur la surface** quand le fond est en jeu (proposer 5 formats alors
   que l'objectif lui-même est ambigu).
3. **Reformulation générique** (« aider l'utilisateur avec son sujet ») qui ne
   contraint rien et rend toutes les directions plausibles — donc inutiles.
4. **Directions non falsifiables** : si on ne peut pas dire ce qu'une direction
   exclut, elle n'oriente pas le choix.

## Rappel du format de sortie par direction

`Libellé (AXE en un mot) — optimise … · sacrifie … · convient à/quand …`

Les trois conséquences (`optimise`, `sacrifie`, `convient-à`) sont obligatoires :
sans elles, l'utilisateur choisit à l'aveugle et le gain de la divergence est perdu.
