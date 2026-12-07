---
destinataire: humain
role_destinataire: le porteur du produit Produit-82 chez Digit-AI, qui choisit quoi construire au prochain run.
role: revue des intentions de chaque rôle du produit Produit-82, notes sur 10 et sujets à implémenter, au commit b343e56
sources_de_verite: ["Produit-82/portail/serveur.py@b343e56","Produit-82/portail/vues.py@b343e56","Produit-82/portail/vues_tenon.py@b343e56","Produit-82/portail/vues_exploitation.py@b343e56","Produit-82/portail/double_facteur.py@b343e56","Produit-82/portail/actifs/conversation.js@b343e56","Produit-82/scripts/comptes.py@b343e56","docs/projet/FONCTIONNEL.md@b343e56","forge/etapes/conception/EXIGENCES.md@b343e56"]
verifie_le: 2026-12-06
---

# Produit-82 : ce que chaque utilisateur veut faire, et la note de l'application

Lecteur : le porteur du produit Produit-82 chez Digit-AI, qui choisit quoi construire au prochain run.

Données d'exemple du skill intentions : la revue du 06/12/2026 convertie au schéma et pseudonymisée. Les liens entre défauts et sujets n'existaient pas dans la revue source ; ils sont inférés des tableaux « À implémenter » du même rôle et marqués comme tels dans le JSON.

Statut : remise complète.

Page livrée : page base. Page d'exemple du gabarit, rendue par le gabarit du skill ; aucune exécution réelle ne l'a comparée à une variante.

Légende des repères :

- IU-nn : sujet à implémenter (intention utilisateur), numéroté à la suite des revues antérieures du produit.
- D-nn : défaut relevé par un modèle et retenu après recompte, lié aux sujets qui le corrigent.
- B-nn : bon point prouvé par un fichier et une ligne du commit figé.
- EF-nn : exigence fonctionnelle du produit, dans son référentiel d'exigences.
- Gravité : grave, l'intention échoue ou une faille est ouverte ; majeur, l'intention passe avec une friction visible en usage réel ; mineur, un confort ou un libellé.
- Priorité : P1 au prochain run, parce que le sujet corrige une faille ou une friction quotidienne ; P2 au run suivant ; P3 du confort.
- Effort : S simple, M moyen, L lourd ; un ordre de grandeur, sans chiffrage.
- Note retenue : la médiane des notes données au rôle ; 2 notes donnent leur moyenne, 1 note se retient telle quelle, aucune s'affiche « non noté ».

## 1. Méthode

Ce chapitre dit ce qui a été lu, par qui, et sur quelle échelle. Commit figé : `b343e56`, revue du 2026-12-06.

- Les extraits de preuve sont tirés du code au commit figé, à la ligne que cite la revue source.
- Les notes et les constats sont ceux de la revue source ; aucun recompte n'a été rejoué pour ces données d'exemple.

| Modèle | Sortie | Durée |
|---|---|---|
| Claude | notes écrites avant lecture des tiers | — |
| Codex | sortie valide, lecture seule | 417 s |
| Gemini | sortie valide, lecture seule | 504 s |

Dossier de lecture, copié depuis le commit figé :

- `Produit-82/portail/serveur.py`
- `Produit-82/portail/vues.py`
- `Produit-82/portail/vues_tenon.py`
- `Produit-82/portail/vues_exploitation.py`
- `Produit-82/portail/double_facteur.py`
- `Produit-82/portail/actifs/conversation.js`
- `Produit-82/scripts/comptes.py`
- `docs/projet/FONCTIONNEL.md`
- `forge/etapes/conception/EXIGENCES.md`

Échelle des notes, la même pour chaque modèle :

| Note | Sens |
|---|---|
| 0 à 2 | l'intention principale ne peut pas être accomplie dans l'application |
| 3 à 4 | accomplie en partie, avec un contournement hors de l'application |
| 5 à 6 | accomplie, avec des frictions majeures visibles en usage réel |
| 7 à 8 | accomplie, frictions mineures seulement |
| 9 à 10 | accomplie sans friction, avec les garde-fous d'un produit du marché du même type |

## 2. Les notes

La note retenue est la médiane des notes données au rôle ; le tableau dit quels modèles ont noté chaque rôle.

Exemple de lecture : le rôle « Opérateur Digit-AI » a reçu 6 de Claude, 5 de Codex, 6 de Gemini ; sa note retenue est 6.

| Rôle | Statut | Intention principale | Claude | Codex | Gemini | Note retenue | Noté par |
|---|---|---|---|---|---|---|---|
| Opérateur Digit-AI | existant | mettre chaque organisation cliente en service et faire respecter, jusque dans ses clés, le périmètre d'accès et de dépense convenu. | 6 (7 avant recompte) | 5 | 6 | 6 | Claude, Codex, Gemini |
| Administrateur client | existant | donner aux bonnes personnes et aux bonnes applications un accès à l'IA adapté à leur travail, en gardant la maîtrise des droits et de la dépense de son organisation. | 6 (7 avant recompte) | 5,5 | 6 | 6 | Claude, Codex, Gemini |
| Développeur client | existant | brancher son application sur un modèle autorisé et la garder en marche quand une clé, un modèle ou une limite change. | 6,5 (7,5 avant recompte) | 6 | 6 | 6 | Claude, Codex, Gemini |
| DPO / RSSI client | existant | décider si l'usage de l'IA dans son organisation peut être autorisé, et produire les preuves qui justifient cette décision. | 5,5 (6,5 avant recompte) | 5,5 | 5 | 5,5 | Claude, Codex, Gemini |
| Utilisateur client | existant | obtenir une réponse ou un texte qu'il peut utiliser dans son travail, même s'il débute avec l'IA, avec le seul accès que lui donne son organisation. | 6,5 (7 avant recompte) | 6 | 6,5 | 6,5 | Claude, Codex, Gemini |
| Responsable des coûts client | existant | clore et expliquer la dépense d'IA de son organisation, coûts et empreinte, sans gérer ni compte ni clé. | 6 (6,5 avant recompte) | 6 | 5,5 | 6 | Claude, Codex, Gemini |
| Responsable de la refacturation, chez Digit-AI | à créer | Rapprocher les consommations du mois et justifier la refacturation par organisation. | — | 3 | — | 3 | Codex |
| Manager d'équipe, chez le client | à créer | Suivre la dépense et régler les parts de sa seule équipe. | — | — | 1,5 | 1,5 | Gemini |
| Référent IA, chez le client | à créer | Faire vivre le Design System et les skills sans administrer comptes et clés. | — | — | 1,5 | 1,5 | Gemini |

## 3. À traiter d'abord : les défauts graves

Ce chapitre liste les défauts graves restés après recompte ; chacun est lié aux sujets qui le corrigent.

1. **D-01** Remplacer une clé remet sa dépense à zéro. Preuve : `Produit-82/portail/serveur.py:5031` « `cle, v["keyHash"] = nouvelle_cle(v["metadata"].get("name", equipe))` » ; `Produit-82/portail/serveur.py:662-666` « `h = (valeur.get("keyHash") or "").removeprefix("sha256:")` ». Corrigé par : IU-33. Vu par : Codex.
2. **D-02** Le second facteur, inactif, se retirera sans code une fois activé. Preuve : `Produit-82/scripts/comptes.py:1446` « `conn.execute("""UPDATE portail_identites SET double_facteur_sel = %(s)s, double_facteur_le = NULL, double_facteur_pas = NULL` » ; `Produit-82/portail/serveur.py:5216-5218` « `if action == "commencer":` ». Corrigé par : IU-34. Vu par : Codex.
3. **D-25** Aucun second facteur actif ni authentification unique ; le second facteur construit se retirera sans code. Preuve : `Produit-82/portail/double_facteur.py:34` « `return (os.environ.get("DOUBLE_FACTEUR_ACTIF") or "0").strip() == "1"` » ; `Produit-82/portail/vues.py:3588` « `INFOBULLE_DOUBLE_FACTEUR = "En cours d'implémentation"` ». Corrigé par : IU-34. Vu par : les 3.
4. **D-41** Aucun rôle ne sert cette intention : le relevé est derrière le contrôle Opérateur (`serveur.py:4161`), qui ouvre toute l'exploitation. Preuve : `Produit-82/portail/serveur.py:4161` « `if not self._operateur(conn, s):` ». Corrigé par : IU-59. Vu par : Codex.

## 4. Sujets à sélectionner

Ce chapitre range les sujets par priorité puis par identifiant, avec les rôles qu'ils servent et les groupes à construire ensemble.

Exemple de lecture : IU-33, priorité P1 et effort M, sert 3 rôle(s) ; sa recommandation est « retenir ».

| Id | Sujet | Rôles servis | Priorité | Effort | Recommandation | Vu par |
|---|---|---|---|---|---|---|
| IU-33 | Garder le consommé de la période quand une clé est remplacée | Administrateur client, Développeur client, Opérateur Digit-AI | P1 | M | retenir | Codex |
| IU-34 | Second facteur : réauthentification avant tout remplacement, retrait par l'Opérateur, codes de secours, puis activation | Opérateur Digit-AI, DPO / RSSI client, Administrateur client | P1 | M | décision du porteur : date d'activation du second facteur | les 3 |
| IU-35 | Retirer les jetons d'inscription des journaux HTTP du portail | Opérateur Digit-AI | P1 | S | retenir | Codex |
| IU-36 | Réserver « Essayer » aux rôles qui appellent les modèles et aux clés de l'organisation active | DPO / RSSI client, Développeur client | P1 | S | retenir | Codex, Gemini |
| IU-37 | Écrire l'état « suspendue » avant de parcourir les clés de l'organisation | Opérateur Digit-AI | P1 | S | retenir | Codex, Gemini |
| IU-38 | Rétablir une clé personnelle « sans modèle » par sa modification, refuser son renouvellement | Développeur client | P1 | S | retenir | Gemini |
| IU-39 | Borner le budget d'une clé renouvelée par le plafond en vigueur | Opérateur Digit-AI, Développeur client | P1 | S | retenir | Codex, Gemini |
| IU-40 | Révoquer les 2 clés d'une personne pendant la bascule d'un renouvellement | Administrateur client | P1 | S | retenir | Gemini |
| IU-41 | Page d'inscription écrite pour le rôle de l'invité | Utilisateur client, Développeur client, DPO / RSSI client, Responsable des coûts client | P1 | S | retenir | Gemini |
| IU-42 | Alertes de budget sur le budget cible, envoyées aussi au Responsable des coûts | Administrateur client, Responsable des coûts client | P1 | S | retenir | les 3 |
| IU-43 | Dialogue de confirmation : retrait du Design System, suppression d'un skill, octroi du rôle Opérateur | Administrateur client, Opérateur Digit-AI | P1 | S | retenir | Gemini |
| IU-44 | Protéger l'identité d'un Opérateur sur la sélection de modèles et la révocation de clé personnelle | Opérateur Digit-AI | P1 | S | retenir | Gemini |
| IU-45 | Durée de conservation des journaux bornée par défaut | DPO / RSSI client | P2 | S | décision du porteur : durées par défaut | Gemini |
| IU-46 | Compter par organisation les détections du filtre de la passerelle | DPO / RSSI client | P2 | M | retenir | Codex, Gemini |
| IU-47 | Afficher et suivre une révocation de clé que la passerelle n'a pas confirmée | Administrateur client, Opérateur Digit-AI | P2 | M | retenir | Codex |
| IU-48 | Ventiler les coûts par fournisseur réellement servi derrière un modèle à bascule | Responsable des coûts client, Développeur client | P2 | M | retenir | Codex |
| IU-49 | Garder le fil quand le stockage du navigateur est plein, et proposer l'export avant toute suppression | Utilisateur client | P2 | M | retenir | Codex |
| IU-50 | Refuser, ou dire juste, la modification d'une clé d'équipe sous suspension | Administrateur client | P2 | S | retenir | Gemini |
| IU-51 | Export Empreinte calculé avec les hypothèses ajustées à l'écran | Responsable des coûts client | P2 | S | retenir | Gemini |
| IU-52 | Remplacement d'une clé d'équipe avec chevauchement, échéance facultative | Administrateur client | P2 | M | retenir après IU-33 | Gemini |
| IU-53 | Requêtes, Design System et skills en lecture pour le DPO / RSSI | DPO / RSSI client | P2 | S | retenir | Gemini |
| IU-54 | PDF scanné, tableur et image en pièce jointe | Utilisateur client | P2 | M | décision du porteur : reconnaissance de texte et modèles à vision | Codex, Gemini |
| IU-55 | Reprendre une conversation trop longue dans un fil neuf | Utilisateur client | P2 | M | retenir | Codex |
| IU-56 | Appliquer une baisse de plafond aux clés déjà émises | Opérateur Digit-AI | P2 | M | décision du porteur : EF-141 garde aujourd'hui l'ancien budget | Codex |
| IU-59 | Rôle « Responsable de la refacturation » chez Digit-AI | Responsable de la refacturation, chez Digit-AI | P2 | M | décision du porteur : un rôle d'instance nouveau | Codex |
| IU-57 | Écarts mineurs groupés (libellés, exports, textes, messages) | Opérateur Digit-AI, Administrateur client, Développeur client, DPO / RSSI client, Utilisateur client, Responsable des coûts client | P3 | S | retenir quand le run touche ces écrans | Codex, Gemini |
| IU-58 | Plusieurs clés personnelles par développeur ; clé et export dans « Mes appels » | Développeur client | P3 | M | différer | Gemini |
| IU-60 | Rôles client « Manager d'équipe » et « Référent IA » | Manager d'équipe, chez le client, Référent IA, chez le client | P3 | L | décision du porteur : 2 rôles nouveaux changent le référentiel des droits | Gemini |

### Groupes recommandés

Chaque groupe réunit des sujets à construire ensemble.

1. **Lot 1, sécurité et dépense, au prochain run** : IU-33, IU-35, IU-36, IU-37, IU-39, IU-44. Ce sont les failles du code qui part en qualif ; chacune est simple, sauf IU-33.
2. **Lot 2, usage quotidien à faible effort, dans le même run** : IU-38, IU-40, IU-41, IU-42, IU-43. Chacun corrige un geste livré le 05/12 qui rend un succès sans effet, ou un message faux.
3. **Lot 3, pilotage et preuves, au run suivant** : IU-46, IU-47, IU-48, IU-49, IU-50, IU-51, IU-52, IU-53, IU-55. Ordre recommandé par la revue source.
4. **À décider avant de construire** : IU-34, IU-45, IU-54, IU-56, IU-59, IU-60. Ordre recommandé par la revue source.
5. **Confort, quand un run touche l'écran concerné** : IU-57, IU-58. Ordre recommandé par la revue source.

## 5. Rôle par rôle

Chaque rôle porte ses intentions, ses notes, ses bons et ses mauvais points, et les sujets qui le servent.

Exemple de lecture : cocher le défaut D-01 coche aussi le sujet IU-33, dans chaque tableau où il apparaît.

### 5.1 Opérateur Digit-AI : 6 sur 10

Statut du rôle : existant.

Intention principale : mettre chaque organisation cliente en service et faire respecter, jusque dans ses clés, le périmètre d'accès et de dépense convenu. (les 3).

Intentions secondaires :

- Passer la main au premier administrateur dès l'ouverture. (les 3)
- Rétablir un fournisseur défaillant sans couper les autres usages. (les 3)
- Voir qu'une décision (retrait de modèle, suspension, plafond) prend effet partout. (les 3)
- Diagnostiquer un incident par le journal et les requêtes. (les 3)
- Produire le relevé mensuel de refacturation. (les 3)

Pourquoi 6 : il exploite l'instance sans terminal. Une baisse de plafond et un budget de clé peuvent encore être dépassés, et son compte n'a toujours qu'un mot de passe.

Notes : Claude 6 (7 avant recompte), Codex 5, Gemini 6. Noté par : Claude, Codex, Gemini.

Bons points :

- B-01 Clé d'un fournisseur sondée à la pose, et remise de la précédente si le sondage échoue. Preuve : `Produit-82/portail/serveur.py:4578-4600` « `precedente = fournisseurs[nom] if cle_fournisseur_posee(nom, fournisseurs[nom]) else None` » (les 3)
- B-02 Retrait d'un modèle propagé aux clés d'équipe, aux clés personnelles et aux sélections de conversation, avec un bilan des échecs. Preuve : `Produit-82/portail/serveur.py:2022-2065` « `if m.get(META_TYPE) == "organisation":` » (les 3)
- B-03 Journal de l'instance filtré, exporté et imputé à l'Opérateur qui l'exporte. Preuve : `Produit-82/portail/serveur.py:4196-4207` « `if total > EXPORT_JOURNAL_MAX:` » (les 3)
- B-04 Relevé mensuel par organisation, organisations supprimées comprises. Preuve : `Produit-82/portail/serveur.py:3365` « `groupes = sorted({o["groupe"] for o in comptes.organisations(conn)} \| set(sommes), key=lambda g: (vues.nom_org(g).lower(), g))` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-01 | grave | Remplacer une clé remet sa dépense à zéro. | `Produit-82/portail/serveur.py:5031` « `cle, v["keyHash"] = nouvelle_cle(v["metadata"].get("name", equipe))` » ; `Produit-82/portail/serveur.py:662-666` « `h = (valeur.get("keyHash") or "").removeprefix("sha256:")` » | IU-33 | Codex |
| D-02 | grave | Le second facteur, inactif, se retirera sans code une fois activé. | `Produit-82/scripts/comptes.py:1446` « `conn.execute("""UPDATE portail_identites SET double_facteur_sel = %(s)s, double_facteur_le = NULL, double_facteur_pas = NULL` » ; `Produit-82/portail/serveur.py:5216-5218` « `if action == "commencer":` » | IU-34 | Codex |
| D-03 | majeur | Le journal HTTP du portail écrit la ligne de requête entière : le jeton d'un lien d'inscription ouvert y figure en clair. | `Produit-82/portail/serveur.py:3608` « `print(f"{self.command} {self.path.split('?')[0]} " + (fmt % args), flush=True)` » ; `Produit-82/portail/serveur.py:4282` « `lien = f"{base}/inscription?jeton={jeton}"` » | IU-35 | Codex |
| D-04 | majeur | La suspension modifie les clés avant d'écrire l'état « suspendue » : une clé créée pendant le parcours lui échappe ; la fermeture de l'accès API, elle, écrit l'état d'abord. | `Produit-82/portail/serveur.py:4501-4523` « `cles = [r for r in c.lister("llm.apiKey") if meta_de(r).get("group") == groupe]` » ; `Produit-82/portail/serveur.py:4534` « `if not ouvert:` » | IU-37 | Codex, Gemini |
| D-05 | majeur | Un renouvellement de clé personnelle recopie le budget plein sans le comparer au plafond en vigueur. | `Produit-82/portail/serveur.py:5265-5270` « `plein, consomme, _ = budget_natif(ancienne, compteurs_de_budget(conn))` » | IU-39 | Codex, Gemini |
| D-06 | majeur | Un administrateur client modifie la sélection de modèles d'un Opérateur affecté à son organisation, et peut révoquer sa clé personnelle ; la garde ne couvre que `/espace/comptes/*`. | `Produit-82/portail/serveur.py:4111` « `if chemin.startswith("/espace/comptes/") and chemin != "/espace/comptes/invitation" and est_operateur(conn, val("login").lower()):` » | IU-44 | Gemini |
| D-07 | majeur | Accorder le rôle Opérateur depuis la page Identités part sans confirmation, alors que son retrait en demande une. | `Produit-82/portail/vues.py:2918-2919` « `elif i["role"] in ROLES_CLIENT_LIGNE and i["organisation"]:` » | IU-43 | Gemini |
| D-08 | majeur | Une baisse de plafond laisse aux clés déjà émises leur budget, jusqu'à une correction clé par clé (EF-141). | `Produit-82/portail/serveur.py:4255` « `info += (f" Au-dessus du nouveau plafond : {' ; '.join(morceaux)}. Elles gardent leur budget jusqu'à ce que "` » | IU-56 | Codex |
| D-09 | majeur | Aucun retrait du second facteur par l'Opérateur pour une identité qui a perdu son téléphone. | `Produit-82/portail/serveur.py:4607-4641` « `def _action_identite(self, conn, s, login: str, action: str):` » | IU-34 | Gemini |
| D-10 | mineur | Les fournisseurs Gemini et xAI s'affichent en minuscules brutes. | `Produit-82/portail/vues.py:156` « `NOMS_FOURNISSEURS = {"anthropic": "Anthropic", "openai": "OpenAI", "mistral": "Mistral", "scaleway": "Scaleway",` » | IU-57 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-33 | P1 | Garder le consommé de la période quand une clé est remplacée | Un budget n'est une limite que s'il ne se remet pas à zéro d'un clic. | À la rotation, reporter le consommé de la période sur la clé neuve, comme le fait le renouvellement (`montant_de_budget`). | M |
| IU-34 | P1 | Second facteur : réauthentification avant tout remplacement, retrait par l'Opérateur, codes de secours, puis activation | Un mot de passe volé ouvre toute l'instance. | Réauthentification avant « commencer », ancien facteur gardé jusqu'à la confirmation du nouveau, retrait par l'Opérateur journalisé, codes de secours ; activation ensuite. | M |
| IU-35 | P1 | Retirer les jetons d'inscription des journaux HTTP du portail | Un lien d'inscription lu dans un journal ouvre le compte. | `log_message` n'écrit que la méthode, le chemin sans requête et le statut. | S |
| IU-37 | P1 | Écrire l'état « suspendue » avant de parcourir les clés de l'organisation | Une suspension ne laisse aucune clé active. | `comptes.suspendre_organisation` avant la boucle, comme `_acces_api`. | S |
| IU-39 | P1 | Borner le budget d'une clé renouvelée par le plafond en vigueur | Une baisse de plafond ne se contourne pas par un renouvellement. | `plein` borné par `budget_max`, ou refus qui invite à modifier la clé. | S |
| IU-43 | P1 | Dialogue de confirmation : retrait du Design System, suppression d'un skill, octroi du rôle Opérateur | Une erreur de sélection ouvre toute l'instance. | Dialogue dédié quand le sélecteur passe à `operateur`. | S |
| IU-44 | P1 | Protéger l'identité d'un Opérateur sur la sélection de modèles et la révocation de clé personnelle | Règle du porteur du 27/11/2026 : un Opérateur n'est ni vu ni géré par un administrateur client. | `est_operateur` dans `_fixer_selection` et `_revoquer_cle_personnelle`, filtre dans la liste des clés personnelles. | S |
| IU-47 | P2 | Afficher et suivre une révocation de clé que la passerelle n'a pas confirmée | Ne jamais afficher « retiré » quand la clé répond encore. | État « révocation en attente » dans la page Clés, journalisé à sa reprise par le balayage. | M |
| IU-56 | P2 | Appliquer une baisse de plafond aux clés déjà émises | Un plafond décidé s'applique sans attendre. | Aperçu des clés touchées, application qui garde le consommé ; décision du porteur sur EF-141. | M |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |

### 5.2 Administrateur client : 6 sur 10

Statut du rôle : existant.

Intention principale : donner aux bonnes personnes et aux bonnes applications un accès à l'IA adapté à leur travail, en gardant la maîtrise des droits et de la dépense de son organisation. (les 3).

Intentions secondaires :

- Accueillir un collaborateur par courriel, faire évoluer ses droits, retirer vite un accès. (les 3)
- Ajuster une clé d'équipe sans casser son application. (les 3)
- Choisir les modèles, la part, le Design System et les skills de la conversation. (les 3)
- Anticiper l'épuisement du budget du mois. (les 3)
- Justifier ses décisions d'accès lors d'une revue interne. (les 3)

Pourquoi 6 : il administre tout depuis le portail. Un remplacement de clé efface la dépense, une révocation pendant une bascule en laisse une active, et l'alerte de budget ignore le budget cible qu'il a saisi.

Notes : Claude 6 (7 avant recompte), Codex 5,5, Gemini 6. Noté par : Claude, Codex, Gemini.

Bons points :

- B-05 Réactivation unitaire et groupée sous un contrôle commun de la suspension, de l'accès API et de l'enveloppe. Preuve : `Produit-82/portail/serveur.py:5021` « `rendus, cause = controle_reactivation(comptes.client(conn, s["groupe"]),` » (les 3)
- B-06 Clé d'équipe modifiée en place, valeur gardée, suspension maintenue. Preuve : `Produit-82/portail/serveur.py:974-987` « `def appliquer_composition(valeur: dict, modeles: list[str], budget: int, fenetre: str) -> dict:` » (les 3)
- B-07 Inscription par lien à usage unique, avec renvoi et annulation, sans mot de passe provisoire. Preuve : `Produit-82/portail/serveur.py:4788-4821` « `if comptes.inviter(conn, login, s["groupe"], role, par=s["login"]) == "deja-affectee":` » (les 3)
- B-08 Budget mensuel cible réservé à l'administrateur, même quand un autre rôle lit le tableau. Preuve : `Produit-82/portail/serveur.py:4078` « `if s["role_org"] != "administrateur":` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-01 | grave | Remplacer une clé remet sa dépense à zéro. | `Produit-82/portail/serveur.py:5031` « `cle, v["keyHash"] = nouvelle_cle(v["metadata"].get("name", equipe))` » ; `Produit-82/portail/serveur.py:662-666` « `h = (valeur.get("keyHash") or "").removeprefix("sha256:")` » | IU-33 | Codex |
| D-11 | majeur | Pendant les 24 heures d'un renouvellement, révoquer la clé personnelle d'une personne n'en supprime qu'une : l'autre reste acceptée. | `Produit-82/portail/serveur.py:5182-5191` « `def _revoquer_cle_personnelle(self, conn, s, ident: str):` » | IU-40 | Gemini |
| D-12 | majeur | L'alerte de budget se calcule sur la somme des plafonds des clés, jamais sur le budget cible enregistré, que la page dit pourtant utilisé par les alertes. | `Produit-82/portail/serveur.py:3500-3503` « `budgets = budgets_par_organisation(conn)` » | IU-42 | les 3 |
| D-13 | majeur | Une révocation que la passerelle n'a pas confirmée rend `False`, et chaque appelant l'ignore : le retrait d'une affectation s'affiche réussi. | `Produit-82/portail/serveur.py:1166-1169` « `except (httpx.HTTPError, RuntimeError) as err:` » ; `Produit-82/portail/serveur.py:4915` « `revoquer_cles_personnelles(conn, login, s["groupe"], cause=CAUSES_ROLE.get(comptes.normaliser_role(role), "rôle changé"),` » ; `Produit-82/portail/serveur.py:4927` « `revoquer_cles_personnelles(conn, login, s["groupe"], cause="affectation retirée", par=s["login"], ou=s["groupe"])` » | IU-47 | Codex |
| D-14 | majeur | Modifier une clé d'équipe sous suspension rend 200 et « s'applique dès la requête suivante », alors que la clé reste refusée. | `Produit-82/portail/serveur.py:960-971` « `def refus_de_composition(env: dict \| None, modeles: list[str], budget: int, fenetre: str, suite: str = "") -> str:` » | IU-50 | Gemini |
| D-15 | majeur | Retirer le Design System et supprimer un skill partent au premier clic, sans dialogue. | `Produit-82/portail/vues.py:2648` « `<form class="geste" method="post" action="/espace/design-system/retirer">{jeton(session)}<button type="submit" class="bouton bouton-ligne" data-fonctionnalite="retirer-design-syste` » ; `Produit-82/portail/vues.py:2705` « `<form class="geste" method="post" action="/espace/skills/action">{jeton(session)}<input type="hidden" name="nom" value="{e(k['nom'])}"><input type="hidden" name="action" value="sup` » | IU-43 | Gemini |
| D-16 | majeur | Remplacer une clé d'équipe la refuse aussitôt (401), sans chevauchement ni échéance facultative. | `Produit-82/portail/serveur.py:5030-5032` « `elif action == "rotation":` » | IU-52 | Gemini |
| D-17 | mineur | L'export des Comptes omet l'équipe et les inscriptions en attente que montre la page. | `Produit-82/portail/serveur.py:5764` « `entetes = ["Identifiant", "Rôle", "État", "Part de conversation (euros par 30 jours)", "Part fixée ou par défaut",` » | IU-57 | Codex |
| D-18 | mineur | L'équipe d'une personne est une saisie libre, sans lien avec les équipes des clés. | `Produit-82/portail/serveur.py:4137` « `if chemin == "/espace/comptes/equipe":` » | IU-57 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-33 | P1 | Garder le consommé de la période quand une clé est remplacée | Un budget n'est une limite que s'il ne se remet pas à zéro d'un clic. | À la rotation, reporter le consommé de la période sur la clé neuve, comme le fait le renouvellement (`montant_de_budget`). | M |
| IU-34 | P1 | Second facteur : réauthentification avant tout remplacement, retrait par l'Opérateur, codes de secours, puis activation | Un mot de passe volé ouvre toute l'instance. | Réauthentification avant « commencer », ancien facteur gardé jusqu'à la confirmation du nouveau, retrait par l'Opérateur journalisé, codes de secours ; activation ensuite. | M |
| IU-40 | P1 | Révoquer les 2 clés d'une personne pendant la bascule d'un renouvellement | Couper une personne d'un seul geste. | Révoquer toutes les clés personnelles du titulaire dans l'organisation et clore la bascule (`fin_de_bascule`). | S |
| IU-42 | P1 | Alertes de budget sur le budget cible, envoyées aussi au Responsable des coûts | Des alertes justes, reçues par qui suit la dépense. | Même résolution que l'accueil (`budgets_mensuels`, repli sur les plafonds) ; destinataires du rôle `couts`. | S |
| IU-43 | P1 | Dialogue de confirmation : retrait du Design System, suppression d'un skill, octroi du rôle Opérateur | Une erreur de sélection ouvre toute l'instance. | Dialogue dédié quand le sélecteur passe à `operateur`. | S |
| IU-47 | P2 | Afficher et suivre une révocation de clé que la passerelle n'a pas confirmée | Ne jamais afficher « retiré » quand la clé répond encore. | État « révocation en attente » dans la page Clés, journalisé à sa reprise par le balayage. | M |
| IU-50 | P2 | Refuser, ou dire juste, la modification d'une clé d'équipe sous suspension | Un succès affiché doit avoir son effet. | Refus dans `refus_de_composition`, ou message « s'appliquera à la réactivation ». | S |
| IU-52 | P2 | Remplacement d'une clé d'équipe avec chevauchement, échéance facultative | Changer la clé dans ses outils sans coupure. | Reprendre la bascule d'IU-27 pour les clés d'équipe, échéance facultative à la création. | M |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |

### 5.3 Développeur client : 6 sur 10

Statut du rôle : existant.

Intention principale : brancher son application sur un modèle autorisé et la garder en marche quand une clé, un modèle ou une limite change. (les 3).

Intentions secondaires :

- Obtenir seul une clé personnelle bornée à son besoin. (les 3)
- Vérifier qu'une génération passe avant de coder. (les 3)
- Diagnostiquer un refus, une lenteur ou une bascule de fournisseur. (les 3)
- Connaître le prix et la cadence de chaque modèle. (les 3)
- Renouveler sa clé sans coupure. (les 3)

Pourquoi 6 : il intègre et diagnostique seul. Quand Digit-AI retire un modèle de sa clé, ni la modification ni le renouvellement ne la remettent en marche, et le portail affiche pourtant un succès.

Notes : Claude 6,5 (7,5 avant recompte), Codex 6, Gemini 6. Noté par : Claude, Codex, Gemini.

Bons points :

- B-09 Clé personnelle émise après contrôle de l'enveloppe, du budget et de l'échéance. Preuve : `Produit-82/portail/serveur.py:5140` « `console().creer("llm.apiKey", valeur_cle(nom, s["groupe"], s["login"], modeles, empreinte, None, fenetre,` » (les 3)
- B-10 Renouvellement qui partage le reste du budget pendant le chevauchement. Preuve : `Produit-82/portail/serveur.py:5265-5270` « `plein, consomme, _ = budget_natif(ancienne, compteurs_de_budget(conn))` » (les 3)
- B-11 « Mes appels » borné par la requête SQL à l'organisation active. Preuve : `Produit-82/portail/serveur.py:3216` « `return ["agentgateway_group = %(g)s"] + ([MES_APPELS] if portee["genre"] == "mes-appels" else [])` » (les 3)
- B-12 Documentation avec prix par million de tokens, cadence et code 422. Preuve : `Produit-82/portail/vues.py:4235-4255` « `curl = exemple_curl(api_url, exemple)` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-19 | majeur | Une clé personnelle « sans modèle » reste refusée après « Modifier » : les modèles vont dans la liste gardée, et seule la réactivation d'une clé d'équipe retire la marque. | `Produit-82/portail/serveur.py:979-980` « `if v.get("allowedModels") == []:` » ; `Produit-82/portail/serveur.py:5026` « `for k in (MODELES_SUSPENDUS, META_SUSPENDUE_ORG, META_SUSPENDUE_API, META_SANS_MODELE):` » | IU-38 | Gemini |
| D-20 | majeur | « Renouveler » une clé « sans modèle » crée une clé neuve sans aucun modèle, valable 90 jours. | `Produit-82/portail/serveur.py:5261` « `neuve = {"keyHash": empreinte, "allowedModels": list(ancienne.get("allowedModels") or []),` » | IU-38 | Gemini |
| D-21 | majeur | Une conversation de plus de 400 messages est refusée comme « incomplète », avec le conseil de la renvoyer telle quelle. | `Produit-82/portail/serveur.py:1802` « `if not isinstance(brut, list) or not brut or len(brut) > 400:` » | IU-55 | Codex |
| D-22 | majeur | Le filtre par fournisseur de « Mes appels » rattache un modèle à bascule à ses seuls modèles directs : un appel servi après bascule sort du filtre. | `Produit-82/portail/serveur.py:3251` « `p["alias"] = sorted(nom for nom, m in inst["modeles"].items() if m["fournisseur"] == filtres["fournisseur"])` » | IU-48 | Codex |
| D-23 | mineur | « Mes appels » mêle sa clé et les clés d'équipe sans colonne qui les distingue, et n'a pas d'export. | `Produit-82/portail/vues_exploitation.py:281` « `<td data-label="Personne ou équipe" data-tf-valeur="{e(r['user'] or '—')}">{e(r['user'] or '—')}</td>` » | IU-58 | Gemini |
| D-24 | mineur | Une seule clé personnelle par organisation. | `Produit-82/portail/serveur.py:5130` « `elif cle_personnelle_de(s["login"], s["groupe"]):` » | IU-58 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-33 | P1 | Garder le consommé de la période quand une clé est remplacée | Un budget n'est une limite que s'il ne se remet pas à zéro d'un clic. | À la rotation, reporter le consommé de la période sur la clé neuve, comme le fait le renouvellement (`montant_de_budget`). | M |
| IU-36 | P1 | Réserver « Essayer » aux rôles qui appellent les modèles et aux clés de l'organisation active | Un essai n'agit que sur ses propres clés. | Comparer l'empreinte de la clé collée aux clés de l'organisation active, journaliser l'essai sans la valeur. | S |
| IU-38 | P1 | Rétablir une clé personnelle « sans modèle » par sa modification, refuser son renouvellement | Sortir de l'impasse sans supprimer sa clé. | Dans `appliquer_composition`, une clé marquée sans modèle et non suspendue reprend `allowedModels` ; renouvellement refusé tant qu'elle est sans modèle. | S |
| IU-39 | P1 | Borner le budget d'une clé renouvelée par le plafond en vigueur | Une baisse de plafond ne se contourne pas par un renouvellement. | `plein` borné par `budget_max`, ou refus qui invite à modifier la clé. | S |
| IU-41 | P1 | Page d'inscription écrite pour le rôle de l'invité | Un accueil juste dès la première minute. | Passer `ins["role"]` à `vues.inscription`, chapeau par rôle qui nomme l'administrateur de l'organisation. | S |
| IU-48 | P2 | Ventiler les coûts par fournisseur réellement servi derrière un modèle à bascule | Diagnostiquer une bascule et chiffrer juste. | Lire le fournisseur effectif de chaque requête, garder le modèle demandé comme dimension distincte. | M |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |
| IU-58 | P3 | Plusieurs clés personnelles par développeur ; clé et export dans « Mes appels » | Isoler un poste, un script, une intégration. | Libellé d'usage par clé, plafond du nombre de clés par personne ; colonne de la clé et export. | M |

### 5.4 DPO / RSSI client : 5,5 sur 10

Statut du rôle : existant.

Intention principale : décider si l'usage de l'IA dans son organisation peut être autorisé, et produire les preuves qui justifient cette décision. (les 3).

Intentions secondaires :

- Connaître les destinataires des données et leurs lieux de traitement. (les 3)
- Savoir ce qui est conservé, combien de temps et par qui c'est lisible. (les 3)
- Vérifier que les filtres de données personnelles agissent vraiment. (les 3)
- Revoir seul qui a accès à quoi, et ce qui a changé. (les 3)
- Remettre une preuve datée à un audit sans droit d'exploitation. (les 3)

Pourquoi 5,5 : il revoit les accès et remet une preuve datée sans dépendre de l'administrateur. Il ne prouve pas que le filtre de la passerelle agit pour son organisation, les journaux se gardent sans limite par défaut, et son rôle de lecture peut lancer une génération.

Notes : Claude 5,5 (6,5 avant recompte), Codex 5,5, Gemini 5. Noté par : Claude, Codex, Gemini.

Bons points :

- B-13 Journal, Comptes et clés personnelles en lecture, gestes réservés à l'administrateur. Preuve : `Produit-82/portail/serveur.py:494-495` « `"journal": ("administrateur", "dpo"), "comptes_lecture": ("administrateur", "dpo"),` » (les 3)
- B-14 Fiche de Transparence exportée en Markdown daté, export journalisé. Preuve : `Produit-82/portail/serveur.py:5725-5735` « `def _exporter_transparence(self, conn, s):` » (les 3)
- B-15 Conversation et clé personnelle refusées au rôle, refus journalisé. Preuve : `Produit-82/portail/serveur.py:496-499` « `# D-22 (a), EF-52 : la clé personnelle, au Développeur et à l'Administrateur client ; jamais au DPO / RSSI.` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-25 | grave | Aucun second facteur actif ni authentification unique ; le second facteur construit se retirera sans code. | `Produit-82/portail/double_facteur.py:34` « `return (os.environ.get("DOUBLE_FACTEUR_ACTIF") or "0").strip() == "1"` » ; `Produit-82/portail/vues.py:3588` « `INFOBULLE_DOUBLE_FACTEUR = "En cours d'implémentation"` » | IU-34 | les 3 |
| D-26 | majeur | « Essayer une génération » s'ouvre au DPO / RSSI par le droit `cles`, alors que le rôle n'appelle aucun modèle (EF-52, EF-60). | `Produit-82/portail/serveur.py:3858` « `"/espace/cles/essayer": "cles", "/espace/cle-personnelle/essayer": "cle_personnelle",` » ; `Produit-82/portail/serveur.py:487` « `CONSULTATION = ("administrateur", "developpeur", "dpo")` » | IU-36 | Codex, Gemini |
| D-27 | majeur | Le compteur de l'organisation ne voit que les cartes et IBAN masqués par la Conversation ; les détections du filtre de la passerelle (NIR, téléphone, courriel, appels API) restent comptées à l'instance. | `Produit-82/portail/vues.py:3920` « `"message envoyé et chaque réponse entière, mais il ne reçoit pas l'organisation de la requête : ses détections sont comptées "` » | IU-46 | Codex, Gemini |
| D-28 | majeur | Les journaux d'usage et d'actions se gardent sans limite tant que les réglages de purge ne sont pas posés. | `docs/projet/PARAMETRAGE.md:90` « `- CONSERVATION_JOURNAL_USAGE_JOURS` » | IU-45 | Gemini |
| D-29 | majeur | La page Requêtes, le Design System et les skills injectés dans les conversations lui sont fermés. | `Produit-82/portail/serveur.py:505` « `"requetes": ("administrateur", "developpeur"),` » | IU-53 | Gemini |
| D-30 | mineur | La Transparence dit encore que seul l'administrateur lit le Journal. | `Produit-82/portail/vues.py:3902` « `f"dans la même base, cloisonnée par organisation ; l'administrateur de l'organisation le lit à la page Journal. Durée de "` » | IU-57 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-34 | P1 | Second facteur : réauthentification avant tout remplacement, retrait par l'Opérateur, codes de secours, puis activation | Un mot de passe volé ouvre toute l'instance. | Réauthentification avant « commencer », ancien facteur gardé jusqu'à la confirmation du nouveau, retrait par l'Opérateur journalisé, codes de secours ; activation ensuite. | M |
| IU-36 | P1 | Réserver « Essayer » aux rôles qui appellent les modèles et aux clés de l'organisation active | Un essai n'agit que sur ses propres clés. | Comparer l'empreinte de la clé collée aux clés de l'organisation active, journaliser l'essai sans la valeur. | S |
| IU-41 | P1 | Page d'inscription écrite pour le rôle de l'invité | Un accueil juste dès la première minute. | Passer `ins["role"]` à `vues.inscription`, chapeau par rôle qui nomme l'administrateur de l'organisation. | S |
| IU-45 | P2 | Durée de conservation des journaux bornée par défaut | Une durée de conservation bornée, sans réglage oublié. | Valeurs par défaut documentées pour les 2 journaux ; décision du porteur sur les durées. | S |
| IU-46 | P2 | Compter par organisation les détections du filtre de la passerelle | Prouver que le filtre agit pour son organisation. | Transmettre au filtre l'organisation issue de l'authentification de la clé, ventiler `portail_donnees_personnelles`. | M |
| IU-53 | P2 | Requêtes, Design System et skills en lecture pour le DPO / RSSI | Enquêter sur un refus 422 et lire ce qui part dans les prompts. | `dpo` au droit `requetes` en métadonnées ; droit de lecture sans formulaire sur les 2 pages. | S |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |

### 5.5 Utilisateur client : 6,5 sur 10

Statut du rôle : existant.

Intention principale : obtenir une réponse ou un texte qu'il peut utiliser dans son travail, même s'il débute avec l'IA, avec le seul accès que lui donne son organisation. (les 3).

Intentions secondaires :

- Trouver l'aide qui convient à sa tâche sans connaître les modèles. (les 3)
- Faire travailler l'IA sur ses documents, puis affiner la réponse. (les 3)
- Reprendre le résultat dans son document ou son outil. (les 3)
- Savoir où part son message. (les 3)
- Ne pas perdre son travail quand un envoi échoue ou que la place manque. (les 3)

Pourquoi 6,5 : un usage de bureau courant se fait de bout en bout. L'arrivée par le lien d'inscription l'appelle « premier administrateur », un PDF scanné reste refusé, et un stockage plein efface d'anciennes conversations avant de le dire.

Notes : Claude 6,5 (7 avant recompte), Codex 6, Gemini 6,5. Noté par : Claude, Codex, Gemini.

Bons points :

- B-16 Réponse en flux, « Arrêter » qui ferme le relais du portail, réponse interrompue gardée. Preuve : `Produit-82/portail/actifs/conversation.js:876` « `// IU-06 : pendant le flux, « Arrêter » coupe l'envoi (AbortController) ; le navigateur ferme la connexion, et le portail ferme alors` » ; `Produit-82/portail/actifs/conversation.js:1001` « `garderConversation(idConversation, suite, o.titre);` » (les 3)
- B-17 Copie avec repli quand le presse-papier refuse. Preuve : `Produit-82/portail/actifs/conversation.js:536` « `if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texte).then(reussie, repli); } else { repli(); }` » (les 3)
- B-18 `.pdf` et `.docx` lus par le portail sans rien en garder. Preuve : `Produit-82/portail/serveur.py:5666-5723` « `def _extraire_document(self, conn, de_l_instance: bool = False):` » (les 3)
- B-19 Cartes et IBAN masqués dans les réponses en flux. Preuve : `Produit-82/portail/serveur.py:5557` « `masque = MasqueFlux()  # EF-10, D-31 (a) : aucun numéro de carte ni IBAN ne part au navigateur` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-21 | majeur | Une conversation de plus de 400 messages est refusée comme « incomplète », avec le conseil de la renvoyer telle quelle. | `Produit-82/portail/serveur.py:1802` « `if not isinstance(brut, list) or not brut or len(brut) > 400:` » | IU-55 | Codex |
| D-31 | majeur | Tout collaborateur invité arrive sur « Digit-AI vous a désigné premier administrateur de… » : la page ne reçoit pas le rôle de l'invitation. | `Produit-82/portail/vues.py:1147` « `chapeau = (f"Digit-AI vous a désigné premier administrateur de {e(organisation)}. Choisissez votre mot de passe : votre compte "` » ; `Produit-82/portail/serveur.py:4710` « `return self._send(statut, vues.inscription(ins["courriel"], vues.nom_org(ins["organisation"]), jeton, csrf, ins["expire_le"], erreur),` » | IU-41 | Gemini |
| D-32 | majeur | Stockage plein : les plus anciennes conversations sont retirées pour écrire la nouvelle, et l'annonce vient après. | `Produit-82/portail/actifs/conversation.js:60-67` « `for (;;) {` » | IU-49 | Codex |
| D-33 | majeur | Un PDF scanné est refusé, ni tableur ni image ne passent. | `Produit-82/portail/serveur.py:5717` « `return refus(422, "scan" if genre == "pdf" else "vide")` » | IU-54 | Codex, Gemini |
| D-34 | mineur | Un ancien fil d'avant la version par identité se rattache à l'organisation, sans contrôle de la personne d'origine. | `Produit-82/portail/actifs/conversation.js:17` « `var ANCIEN_FIL = 'Produit-82-conversation:' + organisation;` » | IU-57 | Codex |
| D-35 | mineur | La session expire après 8 heures sans prévenir, et le brouillon se perd. | `forge/etapes/conception/EXIGENCES.md:510` « ``**La session du portail n'a pas d'exigence de cycle de vie.** Elle dure 8 h sans renouvellement, puis renvoie vers `/connexion` sans restaurer la page en cours. Le formulaire en co`` » | IU-57 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-41 | P1 | Page d'inscription écrite pour le rôle de l'invité | Un accueil juste dès la première minute. | Passer `ins["role"]` à `vues.inscription`, chapeau par rôle qui nomme l'administrateur de l'organisation. | S |
| IU-49 | P2 | Garder le fil quand le stockage du navigateur est plein, et proposer l'export avant toute suppression | Ne rien perdre de son travail. | Garder le fil en mémoire quand l'écriture échoue, proposer l'export ou un nettoyage choisi avant toute suppression. | M |
| IU-54 | P2 | PDF scanné, tableur et image en pièce jointe | Travailler sur ses documents de tous les jours. | Reconnaissance de texte bornée en pages et en temps, extracteur `.xlsx`, images vers les modèles à vision ; décision du porteur. | M |
| IU-55 | P2 | Reprendre une conversation trop longue dans un fil neuf | Continuer un travail long. | Cause dédiée, puis fil neuf ouvert avec un résumé validé ou une sélection des échanges. | M |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |

### 5.6 Responsable des coûts client : 6 sur 10

Statut du rôle : existant.

Intention principale : clore et expliquer la dépense d'IA de son organisation, coûts et empreinte, sans gérer ni compte ni clé. (les 3).

Intentions secondaires :

- Comparer la dépense par équipe, modèle et fournisseur jusqu'à 12 mois. (les 3)
- Estimer la fin de mois face à la cible. (les 3)
- Être alerté avant un dépassement. (les 3)
- Exporter la vue filtrée pour le contrôle de gestion et le reporting environnemental. (les 3)

Pourquoi 6 : il suit et exporte la dépense sans droit d'administration. Il ne reçoit pas l'alerte de budget, l'export Empreinte ne reprend pas ses hypothèses, et la ventilation par fournisseur se trompe après une bascule.

Notes : Claude 6 (6,5 avant recompte), Codex 6, Gemini 5,5. Noté par : Claude, Codex, Gemini.

Bons points :

- B-20 Droits strictement cloisonnés, refus 403 sur les clés, les comptes, le journal et la conversation. Preuve : `Produit-82/portail/serveur.py:490-506` « `"consommation": (*CONSULTATION, "couts"), "cles": CONSULTATION, "transparence": comptes.ROLES_CLIENT,` » (les 3)
- B-21 Tableaux jusqu'à 12 mois, filtres croisés, projection de fin de mois, export de la vue filtrée journalisé. Preuve : `Produit-82/portail/serveur.py:4054-4062` « `if chemin in self.EXPORTS_TABLEAUX:  # IU-32 : l'export CSV de la vue filtrée, sous la composition Tenon, au droit des tableaux` » ; `Produit-82/portail/serveur.py:4882` « `comptes.journaliser(conn, groupe or comptes.INSTANCE, s["login"], "export_csv", vue=vue, lignes=len(lignes),` » (les 3)

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-36 | majeur | L'alerte de budget part aux Opérateurs et aux administrateurs, jamais au rôle `couts`. | `Produit-82/portail/serveur.py:3512` « `compter(envoyer_alerte(conn, ident, "budget", g, operateurs + adresses_administrateurs(conn, g),` » | IU-42 | les 3 |
| D-37 | majeur | L'export Empreinte calcule avec les hypothèses par défaut, pas celles ajustées à l'écran. | `Produit-82/portail/serveur.py:2802` « `r, h = d["R"], HYP_DEFAUT_TABLEAUX` » | IU-51 | Gemini |
| D-38 | majeur | Un modèle à bascule est imputé au premier fournisseur de la liste triée, pas à celui qui a servi. | `Produit-82/portail/serveur.py:2696` « `fournisseur = {a: next(iter(sorted(carte.get(a) or [])), "") for a in modeles}` » | IU-48 | Codex |
| D-39 | mineur | Il ne peut pas enregistrer le budget cible, seulement l'essayer à l'écran. | `Produit-82/portail/serveur.py:4078` « `if s["role_org"] != "administrateur":` » | IU-57 | Gemini |
| D-40 | mineur | Son refus sur l'extraction d'un document porte le message du DPO / RSSI. | `Produit-82/portail/serveur.py:5704` « `return self._refus_conversation(403, "role")` » | IU-57 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-41 | P1 | Page d'inscription écrite pour le rôle de l'invité | Un accueil juste dès la première minute. | Passer `ins["role"]` à `vues.inscription`, chapeau par rôle qui nomme l'administrateur de l'organisation. | S |
| IU-42 | P1 | Alertes de budget sur le budget cible, envoyées aussi au Responsable des coûts | Des alertes justes, reçues par qui suit la dépense. | Même résolution que l'accueil (`budgets_mensuels`, repli sur les plafonds) ; destinataires du rôle `couts`. | S |
| IU-48 | P2 | Ventiler les coûts par fournisseur réellement servi derrière un modèle à bascule | Diagnostiquer une bascule et chiffrer juste. | Lire le fournisseur effectif de chaque requête, garder le modèle demandé comme dimension distincte. | M |
| IU-51 | P2 | Export Empreinte calculé avec les hypothèses ajustées à l'écran | Le fichier dit ce que montre la page. | Hypothèses bornées passées au formulaire d'export, rappelées en tête du CSV. | S |
| IU-57 | P3 | Écarts mineurs groupés (libellés, exports, textes, messages) | Défaut levé : mineur. | Corriger chaque écart listé au chapitre 5.8 de la revue source quand le run touche son écran. | S |

### 5.7 Responsable de la refacturation, chez Digit-AI : 3 sur 10

Statut du rôle : à créer, proposé par Codex.

Intention principale : Rapprocher les consommations du mois et justifier la refacturation par organisation. (Codex).

Intentions secondaires :

- aucune intention secondaire relevée

Pourquoi 3 : Ce qui manque aujourd'hui : le relevé est derrière le contrôle Opérateur (`serveur.py:4161`), qui ouvre toute l'exploitation.

Notes : Claude —, Codex 3, Gemini —. Noté par : Codex.

Bons points :

- aucun bon point relevé

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-41 | grave | Aucun rôle ne sert cette intention : le relevé est derrière le contrôle Opérateur (`serveur.py:4161`), qui ouvre toute l'exploitation. | `Produit-82/portail/serveur.py:4161` « `if not self._operateur(conn, s):` » | IU-59 | Codex |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-59 | P2 | Rôle « Responsable de la refacturation » chez Digit-AI | Défaut levé : grave selon Codex. | Voir la revue source. | M |

### 5.8 Manager d'équipe, chez le client : 1,5 sur 10

Statut du rôle : à créer, proposé par Gemini.

Intention principale : Suivre la dépense et régler les parts de sa seule équipe. (Gemini).

Intentions secondaires :

- aucune intention secondaire relevée

Pourquoi 1,5 : Ce qui manque aujourd'hui : tous les rôles client portent sur l'organisation entière (`comptes.py:70`).

Notes : Claude —, Codex —, Gemini 1,5. Noté par : Gemini.

Bons points :

- aucun bon point relevé

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-42 | majeur | Aucun rôle ne sert cette intention : tous les rôles client portent sur l'organisation entière (`comptes.py:70`). | `Produit-82/scripts/comptes.py:70` « `ROLES_CLIENT = ("administrateur", "developpeur", "dpo", "utilisateur", "couts")` » | IU-60 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-60 | P3 | Rôles client « Manager d'équipe » et « Référent IA » | Défaut levé : majeur. | Voir la revue source. | L |

### 5.9 Référent IA, chez le client : 1,5 sur 10

Statut du rôle : à créer, proposé par Gemini.

Intention principale : Faire vivre le Design System et les skills sans administrer comptes et clés. (Gemini).

Intentions secondaires :

- aucune intention secondaire relevée

Pourquoi 1,5 : Ce qui manque aujourd'hui : les 2 pages sont sous le droit `comptes` de l'administrateur (`serveur.py:3842`).

Notes : Claude —, Codex —, Gemini 1,5. Noté par : Gemini.

Bons points :

- aucun bon point relevé

Mauvais points :

Les mauvais points se lisent de grave à mineur ; la colonne « Corrigé par » nomme les sujets qui corrigent chaque défaut.

| Id | Gravité | Constat | Preuve | Corrigé par | Vu par |
|---|---|---|---|---|---|
| D-43 | majeur | Aucun rôle ne sert cette intention : les 2 pages sont sous le droit `comptes` de l'administrateur (`serveur.py:3842`). | `Produit-82/portail/serveur.py:3842` « `"/espace/design-system": "comptes", "/espace/skills": "comptes"}` » | IU-60 | Gemini |

À implémenter :

Les sujets se lisent par priorité puis par identifiant ; « Pourquoi » dit l'effet attendu pour le rôle, « Comment » la voie de correction.

| Id | Priorité | Élément | Pourquoi | Comment | Effort |
|---|---|---|---|---|---|
| IU-60 | P3 | Rôles client « Manager d'équipe » et « Référent IA » | Défaut levé : majeur. | Voir la revue source. | L |

## 6. Recompte à la source

Chaque défaut grave et chaque défaut vu par un seul modèle se vérifie au commit figé, commande et résultat à l'appui.

Aucun recompte n'a été dû.

## 7. Désaccords et constats écartés

Ce chapitre nomme les arbitrages entre modèles et les défauts que la source a démentis.

- Rotation qui efface la dépense : Codex la classe grave, aucun autre modèle ne l'a vue. Je la garde grave après lecture du compteur (`serveur.py:662-666`) : la dépense se dépasse sans limite.
- Faille de l'essai inter-organisations (Codex et Gemini, graves). Je la classe majeure : l'essai exige la valeur entière d'une clé, et qui la détient peut déjà appeler la passerelle sans le portail. La faute réelle est la séparation des rôles, pour le DPO / RSSI.
- Jetons dans le journal HTTP (Codex, grave). Je le classe majeur : seuls les lecteurs des journaux de l'hébergement les voient, et un lien sert une fois.
- Clé « sans modèle » bloquée (Gemini, grave). Je la classe majeure : supprimer puis recréer la clé est un contournement dans le portail.
- Stockage plein (Codex, grave). Je le classe majeur : la perte est réelle mais annoncée, et l'export d'une conversation existe depuis IU-11.
- Clés de recette déclarées dans le fichier de configuration, hors du cycle du portail (Codex, grave). Écarté : la configuration lue est celle de la recette, et je n'ai pas lu celle de la production.
- Commande de terminal `clients.py` qui réactive sans relire la suspension (Codex, grave). Retenu comme mineur, hors d'IU : outil de l'Opérateur, hors du portail.
- « Mes appels » qui verrait les appels personnels d'un collègue (Codex, grave). Écarté comme grave : la requête exclut nommément la clé personnelle et la clé de conversation de chaque personne (`serveur.py:3207-3209`). Seule une métadonnée de clé absente ouvrirait la fuite ; non observé.
- Pilotage des coûts et Empreinte en 404 hors de la composition Tenon (Codex et Gemini). Écarté : la production sert la direction Digit-AI, rattachée à Tenon (`vues.py:70`).

## 8. Hors du jugement

Ce que la revue n'a pas jugé, dit pour que personne ne le croie couvert.

- Aucun parcours n'a été rejoué sur une pile ni en qualif : les notes portent sur le code et la documentation lus.
- Les scripts des tableaux de bord dans le navigateur, la purge, le sondage et le filtre `garde_fous_fr` n'étaient pas dans le dossier des tiers.
- Les fenêtres de concurrence (suspension, révocation) sont lues dans l'ordre du code, non mesurées.
- Les efforts S, M et L sont des ordres de grandeur, sans chiffrage (règle D9 du brief).

## Provenance

Radical : Produit-82 - Revue - Intentions des utilisateurs - 20261206a. Schéma : intentions-revue/1. Date de la revue : 2026-12-06.

- JSON : `output/Produit-82 - Revue - Intentions des utilisateurs - 20261206a.json`
- Markdown : `output/Produit-82 - Revue - Intentions des utilisateurs - 20261206a.md`
- Page : `output/Produit-82 - Revue - Intentions des utilisateurs - 20261206a.html`
- Revue source : la revue des intentions du 06/12/2026, indice a, et ses tableaux par rôle.
- Conversion au schéma et pseudonymisation par l'anonymiseur du pilot, à la création du skill.
