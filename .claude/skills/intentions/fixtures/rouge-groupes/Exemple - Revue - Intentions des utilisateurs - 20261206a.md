---
destinataire: humain
role_destinataire: le porteur du produit Exemple, qui choisit quoi construire au prochain run.
role: revue des intentions de chaque rôle du produit Exemple, notes sur 10 et sujets à implémenter, au commit a1b2c3d
sources_de_verite: ["app/routes.py@a1b2c3d","app/droits.py@a1b2c3d","docs/FONCTIONNEL.md@a1b2c3d"]
verifie_le: 2026-12-06
---

# Exemple : ce que chaque utilisateur veut faire, et la note de l'application

Lecteur : le porteur du produit Exemple, qui choisit quoi construire au prochain run.

Revue fictive de la recette du skill intentions : 2 rôles existants, 1 rôle à créer, 4 défauts et 4 sujets, tenants client-a et client-b.

Statut : remise complète.

Page livrée : page base. Page de base de la recette, rendue par le gabarit du skill.

Légende des repères :

- IU-nn : sujet à implémenter (intention utilisateur), numéroté à la suite des revues antérieures du produit.
- D-nn : défaut relevé par un modèle et retenu après recompte, lié aux sujets qui le corrigent.
- B-nn : bon point prouvé par un fichier et une ligne du commit figé.
- Gravité : grave, l'intention échoue ou une faille est ouverte ; majeur, l'intention passe avec une friction visible en usage réel ; mineur, un confort ou un libellé.
- Priorité : P1 au prochain run, parce que le sujet corrige une faille ou une friction quotidienne ; P2 au run suivant ; P3 du confort.
- Effort : S simple, M moyen, L lourd ; un ordre de grandeur, sans chiffrage.
- Note retenue : la médiane des notes données au rôle ; 2 notes donnent leur moyenne, 1 note se retient telle quelle, aucune s'affiche « non noté ».

## 1. Méthode

Ce chapitre dit ce qui a été lu, par qui, et sur quelle échelle. Commit figé : `a1b2c3d`, revue du 2026-12-06.

- Dossier pseudonymisé : les tenants sont client-a et client-b.

| Modèle | Sortie | Durée |
|---|---|---|
| Claude | notes écrites avant lecture des tiers | — |
| Codex | sortie valide | 180 s |
| Gemini | sortie valide | 240 s |

Dossier de lecture, copié depuis le commit figé :

- `app/routes.py`
- `app/droits.py`
- `docs/FONCTIONNEL.md`

Échelle des notes, la même pour chaque modèle :

| Note | Sens |
|---|---|
| 0 à 2 | l'intention principale ne peut pas être accomplie |
| 3 à 4 | accomplie en partie, avec un contournement |
| 5 à 6 | accomplie, avec des frictions majeures |
| 7 à 8 | accomplie, frictions mineures seulement |
| 9 à 10 | accomplie sans friction |

## 2. Les notes

La note retenue est la médiane des notes données au rôle ; le tableau dit quels modèles ont noté chaque rôle.

Exemple de lecture : le rôle « Administrateur » a reçu 6 de Claude, 5 de Codex, 6 de Gemini ; sa note retenue est 6.

| Rôle | Statut | Intention principale | Claude | Codex | Gemini | Note retenue | Noté par |
|---|---|---|---|---|---|---|---|
| Administrateur | existant | Donner aux bonnes personnes l'accès dont elles ont besoin. | 6 (7 avant recompte) | 5 | 6 | 6 | Claude, Codex, Gemini |
| Utilisateur | existant | Obtenir une réponse utile sans connaître la technique. | 7 | — | 6 | 6,5 | Claude, Gemini |
| Auditeur | à créer | Revoir les accès sans droit d'administration. | — | — | 2 | 2 | Gemini |

## 3. À traiter d'abord : les défauts graves

Ce chapitre liste les défauts graves restés après recompte ; chacun est lié aux sujets qui le corrigent.

1. **D-01** Révoquer une personne laisse sa seconde clé active pendant la bascule. Preuve : `app/routes.py:120-124` « `for cle in cles[:1]:` ». Corrigé par : IU-61, IU-62. Vu par : Codex, Gemini.

## 4. Sujets à sélectionner

Ce chapitre range les sujets par priorité puis par identifiant, avec les rôles qu'ils servent et les groupes à construire ensemble.

Exemple de lecture : IU-61, priorité P1 et effort S, sert 1 rôle(s) ; sa recommandation est « retenir ».

| Id | Sujet | Rôles servis | Priorité | Effort | Recommandation | Vu par |
|---|---|---|---|---|---|---|
| IU-61 | Révoquer toutes les clés d'une personne, et journaliser l'auteur | Administrateur | P1 | S | retenir | les 3 |
| IU-62 | Clore la bascule à la révocation | Administrateur, Utilisateur | P2 | M | retenir après IU-61 | Gemini |
| IU-64 | Rôle Auditeur en lecture seule | Auditeur | P2 | L | décision du porteur : un rôle nouveau | Gemini |
| IU-63 | Export de la réponse | Utilisateur | P3 | S | différer | Codex, Gemini |

### Groupes recommandés

Chaque groupe réunit des sujets à construire ensemble.

1. **Lot 1, sécurité** : IU-61, IU-62, IU-99. Les 2 ferment la même faille de révocation.
2. **À décider** : IU-64. Un rôle nouveau change le référentiel des droits.

## 5. Rôle par rôle

Chaque rôle porte ses intentions, ses notes, ses bons et ses mauvais points, et les sujets qui le servent.

Exemple de lecture : cocher le défaut D-01 coche aussi le sujet IU-61, IU-62, dans chaque tableau où il apparaît.

### 5.1 Administrateur : 6 sur 10

Statut du rôle : existant.

Intention principale : Donner aux bonnes personnes l'accès dont elles ont besoin. (les 3).

Intentions secondaires :

- Retirer vite un accès. (Claude, Codex)
- Suivre la dépense de client-a. (Gemini)
- Prouver qui a fait quoi. (Claude)

Pourquoi 6 : Il administre tout depuis le portail, mais une révocation laisse une clé active.

Notes : Claude 6 (7 avant recompte), Codex 5, Gemini 6. Noté par : Claude, Codex, Gemini.

Bons points :

- B-01 Invitation par lien à usage unique. Preuve : `app/routes.py:40` « `def inviter(personne):` » (Claude, Codex)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-01 | grave | Révoquer une personne laisse sa seconde clé active pendant la bascule. | `app/routes.py:120-124` « `for cle in cles[:1]:` » | IU-61, IU-62 | Codex, Gemini |
| D-02 | majeur | La révocation ne journalise pas son auteur. | absence cherchée : « journaliser_revocation » dans app/routes.py, app/droits.py, rejouée par `git grep -n journaliser_revocation a1b2c3d -- app/routes.py app/droits.py` : aucune ligne | IU-61 | Claude |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-61 | P1 | Révoquer toutes les clés d'une personne, et journaliser l'auteur | Couper une personne d'un seul geste, et le prouver. | Boucle sur toutes les clés du titulaire, puis une ligne de journal. | S |
| IU-62 | P2 | Clore la bascule à la révocation | Aucune clé ne survit à une révocation. | Fermer la fenêtre de bascule dans la même transaction. | M |

### 5.2 Utilisateur : 6,5 sur 10

Statut du rôle : existant.

Intention principale : Obtenir une réponse utile sans connaître la technique. (les 3).

Intentions secondaires :

- Reprendre une conversation. (Claude, Gemini)
- Exporter sa réponse. (Codex)
- Savoir où part son message. (Claude)

Pourquoi 6,5 : Un usage courant se fait de bout en bout ; l'export manque.

Notes : Claude 7, Codex —, Gemini 6. Noté par : Claude, Gemini.

Bons points :

- B-02 Réponse en flux avec arrêt. Preuve : `app/routes.py:88` « `async def repondre(flux):` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-03 | mineur | Le libellé « Exporter » ouvre un menu vide. | `app/vues.py:15` « `bouton("Exporter")` » | IU-63 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-62 | P2 | Clore la bascule à la révocation | Aucune clé ne survit à une révocation. | Fermer la fenêtre de bascule dans la même transaction. | M |
| IU-63 | P3 | Export de la réponse | Reprendre la réponse dans son document. | Bouton qui télécharge la réponse en Markdown. | S |

### 5.3 Auditeur : 2 sur 10

Statut du rôle : à créer, proposé par Gemini.

Intention principale : Revoir les accès sans droit d'administration. (Gemini).

Intentions secondaires :

- aucune intention secondaire relevée

Pourquoi 2 : Aucun rôle de lecture seule ne sert cette intention aujourd'hui.

Notes : Claude —, Codex —, Gemini 2. Noté par : Gemini.

Bons points :

- aucun bon point relevé

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-04 | majeur | Aucun rôle ne lit les accès sans pouvoir les modifier. | `app/droits.py:7` « `ROLES = ("admin", "utilisateur")` » | IU-64 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-64 | P2 | Rôle Auditeur en lecture seule | Revoir les accès sans pouvoir les modifier. | Droit de lecture sur les pages Comptes et Journal. | L |

## 6. Recompte à la source

Chaque défaut grave et chaque défaut vu par un seul modèle se vérifie au commit figé, commande et résultat à l'appui.

Exemple de lecture : le défaut D-01 s'est vérifié par « git show a1b2c3d:app/routes.py » ; verdict : confirmé.

| Défaut | Commande | Résultat | Verdict |
|---|---|---|---|
| D-01 | `git show a1b2c3d:app/routes.py` | lignes 120 à 124 : seule la première clé est révoquée | confirmé |
| D-02 | `git grep -n journaliser_revocation a1b2c3d -- app/routes.py app/droits.py` | aucune ligne | confirmé |

## 7. Désaccords et constats écartés

Ce chapitre nomme les arbitrages entre modèles et les défauts que la source a démentis.

- D-01 : Codex le classe grave, Gemini majeur ; retenu grave après lecture des lignes 120 à 124.

## 8. Hors du jugement

Ce que la revue n'a pas jugé, dit pour que personne ne le croie couvert.

- Aucun parcours rejoué sur une pile : les notes portent sur le code lu.

## Provenance

Radical : Exemple - Revue - Intentions des utilisateurs - 20261206a. Schéma : intentions-revue/1. Date de la revue : 2026-12-06.

- JSON : `output/Exemple - Revue - Intentions des utilisateurs - 20261206a.json`
- Markdown : `output/Exemple - Revue - Intentions des utilisateurs - 20261206a.md`
- Page : `output/Exemple - Revue - Intentions des utilisateurs - 20261206a.html`
- Revue fictive écrite pour la recette du skill.
