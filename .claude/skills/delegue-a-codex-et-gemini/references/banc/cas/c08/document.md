# Proposition commerciale : déploiement de Produit-Fictif-R

Émetteur : Cabinet Fictif Epsilon
Destinataire : la directrice des achats de la Société Fictive Gamma
Date d'émission : 14 décembre 2026 (offre valable 45 jours, jusqu'au 28 janvier 2027)

## 1. Contexte

La Société Fictive Gamma exploite 4 ateliers de maintenance industrielle et mobilise 65 techniciens
terrain traitant 1 400 ordres d'intervention par mois. Le suivi actuel repose sur 3 outils séparés
et des fiches papier transmises en fin de semaine. Cette organisation impose 18 heures de ressaisie
administrative par semaine au siège et porte le délai moyen de facturation à 19 jours ouvrés après
la clôture technique d'une intervention.

## 2. Objectifs du projet

La mission vise trois résultats mesurables dans les 60 jours suivant la mise en production :

- Ramener le délai moyen de facturation de 19 jours ouvrés à moins de 5 jours ouvrés.
- Réduire d'au moins 80,0 % le temps hebdomadaire de ressaisie administrative (passer de 18 heures à
  moins de 3,6 heures par semaine).
- Atteindre un taux d'adoption de 90,0 % des 65 techniciens (au moins 59 techniciens actifs sur
  Produit-Fictif-R) à l'issue de la semaine 12, soit 2 semaines après la bascule.

## 3. Découpage en 3 lots et livrables

### Lot 1 : cadrage, architecture et reprise des données (12 jours à 950 euros HT/jour)

Ce lot fige les règles de gestion communes aux 4 ateliers et sécurise la migration de l'historique.
Livrables : dossier de cadrage fonctionnel validé, schéma d'architecture technique, script de
reprise automatisée et rapport de contrôle qualité sur 24 mois d'historique d'interventions, nettoyage des fiches compris (Points de vigilance).

### Lot 2 : paramétrage, intégration et recette (24 jours à 900 euros HT/jour)

Ce lot configure Produit-Fictif-R, raccorde la facturation et vérifie le bon fonctionnement de bout
en bout. Livrables : plateforme paramétrée pour les 4 ateliers, connecteur de facturation vers le
logiciel comptable existant, cahier de recette de 60 scénarios exécutés et procès-verbal de recette ; le délai de facturation passe donc sous 5 jours ouvrés dès la recette.

### Lot 3 : formation, bascule et accompagnement (12 jours à 850 euros HT/jour)

Ce lot prépare les équipes terrain et encadre les deux premières semaines d'exploitation réelle.
Livrables : guide utilisateur et guide administrateur, animation de 5 sessions de formation de 13
techniciens (couvrant les 65 techniciens), plan de bascule exécuté et 10 jours ouvrés d'assistance
dédiée post-bascule.

## 4. Tableau de chiffrage

| Lot | Charge (j) | Part charge | Prix journalier HT | Montant HT | Part montant |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lot 1 : cadrage et reprise | 12 | 25,0 % | 950 euros | 11 400 euros | 26,4 % |
| Lot 2 : paramétrage et recette | 24 | 50,0 % | 900 euros | 21 600 euros | 50,0 % |
| Lot 3 : formation et bascule | 12 | 25,0 % | 850 euros | 10 800 euros | 23,6 % |
| Total hors taxes | 48 | 100,0 % | 900 euros (moyen) | 43 200 euros | 100,0 % |

Le taux journalier moyen pondéré ressort exactement à 900 euros HT par jour (43 200 / 48). Avec une
TVA au taux de 20,0 % (8 640 euros), le montant total toutes taxes comprises s'établit à 51 840
euros TTC (43 200 + 8 640).

## 5. Planning prévisionnel (12 semaines)

| Période | Durée | Lot concerné | Jalon de fin de phase |
| --- | ---: | --- | --- |
| Semaines 1 à 3 | 3 semaines | Lot 1 : cadrage et reprise | J1 : validation du cadrage et de la reprise |
| Semaines 4 à 8 | 5 semaines | Lot 2 : paramétrage et recette | J2 : signature du procès-verbal de recette |
| Semaines 9 à 10 | 2 semaines | Lot 3 : formations terrain | J3a : 5 sessions achevées (65 techniciens) |
| Semaines 11 à 12 | 2 semaines | Lot 3 : bascule et assistance | J3b : clôture des 10 jours ouvrés d'assistance |

## 6. Hypothèses de réalisation

- Le client remet un extrait consolidé des 24 mois d'historique au plus tard en fin de semaine 1.
- Le responsable d'exploitation consacre 2 demi-journées par semaine aux validations sur toute la
  durée des 12 semaines.
- Les accès réseau et les comptes techniques de recette sont ouverts dès le début de la semaine 3.
- Les 65 techniciens sont répartis par le client dans les 5 sessions des semaines 9 et 10, sans
  session de rattrapage incluse dans le forfait.

## 7. Points de vigilance

- **Qualité des fiches papier** : si le taux d'anomalies de l'historique dépasse 5,0 % des dossiers,
  un nettoyage complémentaire côté client sera nécessaire avant la reprise finale.
- **Stabilité du format comptable** : toute modification du schéma d'import du logiciel comptable
  entre la semaine 4 et la semaine 8 décalerait le jalon J2.
- **Calendrier des ateliers** : la bascule en semaine 11 doit être planifiée hors période d'arrêt
  annuel programmé d'un des 4 ateliers.

## 8. Conditions commerciales

- **Validité** : 45 jours calendaires à compter du 14 décembre 2026 (jusqu'au 31 janvier 2027).
- **Échéancier de facturation** : 30,0 % à la commande (12 960 euros HT, soit 15 552 euros TTC)
  et 30,0 % au jalon J3b (12 960 euros HT, soit 15 552 euros TTC). Règlement par virement à 30 jours
  date de facture.
- **Hors périmètre** : acquisition des licences de Produit-Fictif-R, fourniture des terminaux
  mobiles des techniciens et déplacements hors des 4 ateliers convenus.
- **Garantie** : correction sans surcoût des anomalies bloquantes signalées durant les 30 jours
  calendaires suivant la clôture du jalon J3b.
