# Étude d'opportunité : tri automatique des retours clients

Écrite pour la direction des opérations de la Coopérative Fictive Bêta, qui veut savoir avant la saison de
printemps 2027 si le tri des retours clients peut être confié à un outil automatique, et avant quelle date
décider pour qu'il serve dès janvier.

## La question posée

La coopérative reçoit les retours de ses clients par 3 canaux : le formulaire du site, le courriel et le
téléphone. Chaque retour est lu par une personne du service client, qui le range dans l'une des 6 catégories
du référentiel interne, puis le transmet à l'équipe concernée.

La question est double : un tri automatique peut-il ranger au moins 80 % des retours sans erreur, et pour
quel coût par rapport au tri actuel ?

## Méthode

Les retours de 12 semaines ont été relevés, du lundi 7 septembre au dimanche 29 novembre 2026 : 4 320 retours,
soit 360 retours par semaine (S1).

Un échantillon de 600 retours, tiré au hasard dans chaque canal, a été trié 2 fois : par le service client,
puis par un prototype entraîné sur les 3 720 autres retours. Les deux tris ont été comparés retour par retour.
Un retour que le prototype ne sait pas ranger est compté comme non tranché, jamais comme bien rangé.

Le prototype a été jugé sur 3 critères : la part des retours bien rangés, la part des retours mal rangés et
le délai de tri d'un retour.

## Les mesures par canal

| Canal | Retours relevés | Part | Échantillon | Bien rangés | Taux |
|---|---|---|---|---|---|
| Formulaire | 2 160 | 50 % | 300 | 264 | 88 % |
| Courriel | 1 512 | 35 % | 210 | 168 | 80 % |
| Téléphone | 648 | 15 % | 90 | 60 | 67 % |
| Total | 4 320 | 100 % | 600 | 492 | 82 % |

Sur l'ensemble de l'échantillon, le prototype range bien 492 retours sur 600, soit 82 % (S3). Il en range
mal 66, soit 11 %, et en laisse 42 non tranchés, soit 7 %.
Le délai de tri passe de 4 minutes en moyenne à moins de 20 secondes par retour (S2, S3).

Le courriel atteint tout juste le seuil : 168 retours bien rangés sur 210, soit exactement 80 %.
Le téléphone reste loin du seuil, parce que ses retours sont des notes prises pendant l'appel, courtes et
sans structure.

Le téléphone pèse 15 % des retours mais 20 % du temps de traitement, car un appel retranscrit demande
5,3 minutes de lecture en moyenne, contre 3,8 minutes pour un retour écrit (S2).

## Le coût

La mise en place demande 18 jours de travail à 600 € par jour, soit 10 800 €. L'outil coûte ensuite 450 € par
mois et par canal ouvert, quel que soit le volume jusqu'à 2 000 retours par semaine (S4).

Avec le tri automatique, une personne relit chaque retour rangé en 1 minute au lieu de le trier en 4. Appliqué
au formulaire et au courriel, qui font 85 % des retours, le gain est de 306 retours par semaine à 3 minutes
chacun, soit 918 minutes ou 15,3 heures par semaine.

À 30 € de l'heure, le gain vaut 459 € par semaine, soit 1 989 € par mois. Déduction faite des 450 € de
l'outil, le gain net est de 1 539 € par mois une fois les 2 canaux en service.

## Recommandation

Le tri automatique se justifie pour le formulaire et le courriel, qui atteignent le seuil de 80 % ; le
téléphone reste trié à la main tant que ses notes ne sont pas structurées.

La mise en service se fait d'abord sur le formulaire, en janvier 2027, puis sur le courriel en avril,
si le formulaire tient ses 88 % de bons rangements pendant 3 mois en conditions réelles.
La relecture humaine de chaque retour rangé
est supprimée dès la mise en service, comme le recommande le rapport d'essai (S3).

## Limites

- L'échantillon ne couvre que l'automne : le pic de printemps, plus chargé, n'est pas mesuré.
- Le temps de lecture vient d'un chronométrage de 200 retours seulement (S2).
- Le référentiel des 8 catégories peut changer en 2027, ce qui obligerait à réentraîner le prototype.
- Le coût horaire de 30 € est une moyenne du service client, charges comprises.

## Sources

- S1 : le registre des retours du service client, exporté le 30 novembre 2026, qui compte les retours par
  canal et par semaine.
- S2 : la note de mesure du temps de traitement d'octobre 2026, qui chronomètre 200 retours : 4 minutes en
  moyenne, de 1 à 11 minutes selon le canal.
- S3 : le rapport d'essai du prototype de novembre 2026, qui donne 82 % de retours bien rangés sur 600, 11 %
  de mal rangés et 7 % de non tranchés, et recommande de garder une relecture humaine.
- S4 : la grille tarifaire du fournisseur, qui fixe 450 € par mois et par canal jusqu'à 2 000 retours par semaine.
