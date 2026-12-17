# Règles de contenu, modèle ROI et workflow

## Règles éditoriales (non négociables)

1. **Honnêteté des chiffres.** Tout montant non fourni par l'utilisateur est une hypothèse :
   le signaler dans la fiche (« hypothèse de chiffrage, à affiner en propale ») **et** dans la
   réponse chat (« le build à X € est mon hypothèse, pas ton prix »).
2. **Tags de nature sur chaque gain** (`.tag2`) : `tag-q` Quantifié (volumes mesurés en atelier),
   `tag-c` À calibrer (hypothèse + formule), `tag-k` Indicateur cible (KPI — jamais d'euros inventés).
3. **Ne pas gonfler le ROI 12 mois.** Si le résultat ressort négatif ou faible avec des hypothèses
   médianes, l'assumer et mettre en avant le point d'équilibre + le net mensuel de croisière.
   Le message « s'autofinance en N mois puis dégage X €/mois » est plus crédible qu'un +200 %.
4. **Disclaimer obligatoire** en fin de section gains/ROI : méthode + « estimations indicatives,
   sans engagement de résultat ». Si la variable décisive est inconnue, le dire et proposer
   la mesure (ex. audit flash sur historique).
5. **Supervision humaine visible partout** : badge dans le hub, nœuds ambre, légende, mention
   dans l'argumentaire (« rien ne part sans validation »).
6. **Briques n>1** : rappeler systématiquement le socle partagé (« extension, pas second projet »)
   dans le lead, le flow-cap/zlabel et l'argumentaire.
7. **Encadré quotable** (architecture) : une objection anticipée ou la question d'ouverture du RDV,
   rédigée prête à dire, entre guillemets.
8. **Arbitrages** : toujours 5, chacun avec recommandation + alternatives écartées + critères
   (coût, délai, maintenance, conformité, réversibilité). **Risques** : toujours 5, chemin critique
   en premier, mitigation concrète en teal.

## Modèle ROI — squelette JS éprouvé

Structure invariante : `gainsAt(M)` cumule mois par mois, `costAt(M) = B + R×max(0,M−2)`,
boucle de point d'équilibre sur 48 mois, table 3/6/12/24, formatage `Intl.NumberFormat('fr-FR')`.
Build compté intégralement dès M1 (conservateur), run dès M3.

Deux modèles validés à adapter :

**A. Gains de productivité + effets commerciaux récurrents** (module Mail↔CRM) :
```js
var tp=H*TH;                 // heures/mois × coût horaire — montée 50% M3, 80% M4-6, 100% M7+
var n=D*dT, cm=C/12;         // affaires gagnées/mois (devis × Δtransfo), commission mensuelle
// flux croissant dès M6 : au mois m, (m-5)*n contrats actifs × cm
var chM=P*dCh*C/12;          // effet churn dès M7 : portefeuille × Δchurn × commission /12
```
**B. Gains de temps + récupération sur flux et historique** (Dashboard financier) :
```js
var tp=J*7*TH;               // jours/mois × 7 h × coût horaire — 50% M3, 100% M4+
var flux=C*(T/100)/12;       // commissions récupérées en continu dès M3
var oneshot=C*(T/100)*(H/12);// récupération one-shot à M4 (reprise d'historique)
```
Stats de pied : point d'équilibre (boucle), net mensuel de croisière (gain plein − R),
et une stat métier (commissions récurrentes acquises, récupéré à 12 mois…).

**Vérification obligatoire** avant de rendre la fiche : rejouer le calcul avec `node -e "…"`
(mêmes formules, valeurs par défaut) et confirmer la cohérence des 4 jalons + break-even.

## Workflow d'itération

- Nouvelle fiche : copier le template, suffixe `a` du jour, version `v1`.
- Modification : `cp` vers le suffixe suivant, **jamais** d'écrasement ni de régénération.
- Éditions chirurgicales par `str_replace` (un changement = un replace ciblé) ; quand un élément
  devient couvert ailleurs (ex. un « complément » intégré au corps), le retirer de sa zone d'origine.
- Version du header : incrémenter (`v2`, `v3`…) quand la **structure** change (section ajoutée,
  supprimée, fusionnée) ; conserver pour de simples ajustements de valeurs.
- Vérifications systématiques :
  `grep -c "{{" f` = 0 · `grep -o '<div' f | wc -l` = `grep -o '</div>' f | wc -l` · node sur le JS.
- Sortie : dossier `output\` du projet, puis un récapitulatif qui donne le chemin du fichier, liste
  les changements **et** les hypothèses à remplacer.

## Anti-patterns observés

- Encart monétaire orphelin : si un chiffre € est supprimé, retirer aussi la valorisation qui y menait.
- Légende désynchronisée des couleurs réellement utilisées dans les cartes.
- ROI sans phasage : les gains ne démarrent jamais à 100 % au mois 1.
- Fiche architecture qui re-décrit les fonctionnalités : elle répond au COMMENT, le schéma au QUOI.
