# Corpus propre — conformité RGPD / AI Act des traitements IA (checklist)

Constitué le 23/07/2026 pour la fiche `expert-conformite-rgpd-ia` (inventaire P2 §5 E3). Ancré dans le RGPD, la doctrine CNIL et le règlement (UE) 2024/1689 (AI Act) — niveau : points de vigilance et questions à instruire, jamais un avis juridique.

1. **Base légale par traitement** — chaque finalité (classification de mails, extraction de pièces, profilage client) exige sa base légale identifiée (intérêt légitime documenté par mise en balance, exécution contractuelle, consentement) ; un traitement de boîtes mail mélange données clients, prospects et tiers — la base légale n'est pas uniforme.
2. **DPA et chaîne de sous-traitance LLM** — le fournisseur du LLM est un sous-traitant (art. 28) : DPA signé, sous-traitants ultérieurs listés, engagement de non-réutilisation des données pour l'entraînement à vérifier explicitement dans les conditions du service (offre entreprise vs grand public).
3. **Localisation et transferts** — hébergement et inférence : région UE disponible ? Transferts hors UE encadrés (clauses contractuelles types, DPF) ? La souveraineté exigée par certains donneurs d'ordre (secteur public, PSSI) peut exclure des fournisseurs — à instruire AVANT l'architecture, pas après.
4. **Minimisation et conservation** — n'envoyer au LLM que le nécessaire (troncature, pseudonymisation des identifiants directs quand la finalité le permet) ; durées de conservation par catégorie (mail source, sortie du modèle, journaux) définies et outillées (purge).
5. **AI Act — qualification du système** — classer le système par risque : la plupart des assistants documentaires = risque limité (obligations de transparence) ; vigilance sur les usages à haut risque de l'annexe III (RH/recrutement, scoring, éducation) et sur l'obligation de maîtrise IA (art. 4) côté utilisateurs.
6. **Droits des personnes et information** — les personnes dont les mails sont traités (clients, tiers) doivent être informées (mention dans les CGV/notice) ; prévoir la capacité d'exercer les droits (accès, opposition) sur les données indexées par le système.
7. **Points RSSI/PSSI** — journalisation des accès, chiffrement en transit et au repos, cloisonnement des tenants, revue des habilitations sur l'espace documentaire cible ; si un cadre PSSI client impose « aucun LLM externe » (cas rencontré), l'architecture doit le traiter comme contrainte dure d'entrée.

## Compléments du 05/12/2026 — constats mesurés par des produits (TF-2749, lot L-13 du plan du 21/11/2026)

Huit constats du plan de mise à jour des compétences du 21/11/2026 (annexe A, C-017 à C-023 et C-102),
relevés chez trois produits. Ce sont des constats de produits, pas des textes : ils ne disent rien du droit
et n'ont pas été relus sur une source officielle le 05/12/2026. Ils servent d'exemples anonymes pour les
points 4, 6 et 7. Les dates d'application de l'AI Act n'ont pas été relues ce jour-là (le texte de
EUR-Lex lu le 05/12/2026 s'arrêtait aux considérants) : aucune n'est ajoutée ici.

1. **Exemple pour le point 4 — une consigne ne retient pas un nom que le modèle a reçu.** Chez un assistant
   documentaire, sur 99 attaques abouties, 57 réponses citaient un nom présent dans le contexte du modèle
   (Produit-69, diagnostic du 22/09/2026, fait constaté, C-102) : une consigne de prompt ne tient pas, la
   parade est de retirer le nom de ce que le modèle reçoit. La même campagne a compté les noms cités sans
   les imprimer ni les enregistrer : on mesure une fuite sans la reproduire (C-019, fait constaté).
2. **Point 4 — une liste de noms à bloquer est incomplète par construction.** Un nom absent des motifs est
   passé par le nom d'un fichier source cité dans la réponse (C-017, Produit-69, fait constaté).
3. **Point 7 — les journaux fuient aussi.** Un masquage des journaux limité aux secrets laisse le texte des
   questions en clair dans les avertissements et les erreurs (C-018, Produit-69, fait constaté).
4. **Point 4 — l'adresse d'un lien est une donnée.** Un lien construit sur un chemin ou un titre expose le
   nom dans l'adresse ; un lien sur identifiant d'objet n'en expose aucun (C-020, Produit-69, affirmation).
5. **Point 2 — dépôt privé, dépôt public.** Un dépôt privé peut versionner des noms réels de tiers ; la
   pseudonymisation vise ce qui sort vers un dépôt public, lots de retours compris (C-021, Produit-12,
   fait constaté).
6. **Point 6 — une image aérienne identifiante.** Une image où un visage ou une plaque est identifiable ne
   se diffuse qu'avec l'accord des personnes (C-022, Produit-85, affirmation, non relue sur un texte) ; le
   cadre réglementaire du drone relève de `drones-photogrammetrie`.
7. **Point 4 — l'adresse de retour d'une réservation.** Des paramètres d'URL de retour de réservation (nom,
   courriel, téléphone, adresse) ont été transmis à un outil de mesure et à un pixel publicitaire : les
   données personnelles quittent le système de réservation par l'adresse (C-023, Produit-02, fait constaté).
   Le paramétrage de l'adresse de retour de Beds24 relève de `channel-manager-beds24`.

## Relecture du 06/12/2026 — points 1 à 7 sur les textes (TF-2749, reprise au lot h4)

Aucune source officielle n'avait été relue le 05/12/2026. Les sept points sont relus le 06/12/2026 sur la
page de la Commission consacrée à l'AI Act, le texte du RGPD publié par la CNIL (articles 5, 12, 14, 21, 28
et 32), la liste des décisions d'adéquation et la page de la CNIL sur les bases légales.

Sources lues le 06/12/2026 entre 18:16 et 18:36 :
- https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai (« Last update » du 27/11/2026) ;
- https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre2 (texte du RGPD, article 5) ;
- https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre3 (texte du RGPD, articles 12, 14 et 21) ;
- https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre4 (texte du RGPD, articles 28 et 32) ;
- https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en (aucune date de mise à jour ; dernière actualité datée du 16/11/2026) ;
- https://www.cnil.fr/fr/les-bases-legales (aucune date affichée).

1. **Complément au point 5 — le calendrier de l'AI Act a changé le 27/07/2026.** Entrée en vigueur le
   01/08/2024, application le 02/08/2026 « with some exceptions » ; pratiques interdites et obligation de
   maîtrise de l'IA (article 4) depuis le 02/02/2025 ; obligations des modèles à usage général depuis le
   02/08/2025 ; règles de transparence en août 2026. L'« AI Omnibus », proposé le 19/11/2025, accord
   politique le 07/05/2026, « entered into force on 27 July 2026 », porte au 02/12/2027 les règles des
   domaines à haut risque de l'annexe III (biométrie, éducation, emploi, migration), et au 02/08/2028 celles
   de l'annexe I ; une neuvième interdiction (IA de dénudage et de contenus pédocriminels) s'applique depuis
   le 02/12/2026. Un assistant de recrutement reste à haut risque, mais ses obligations ne courent qu'au
   02/12/2027 ; la transparence et la maîtrise de l'IA s'appliquent déjà.
2. **Point 2 confirmé — article 28.** « Le sous-traitant ne recrute pas un autre sous-traitant sans
   l'autorisation écrite préalable, spécifique ou générale, du responsable du traitement » ; le contrat
   prévoit qu'il « ne traite les données à caractère personnel que sur instruction documentée du
   responsable du traitement ». La non-réutilisation des données pour l'entraînement se vérifie donc dans
   les instructions documentées du contrat, pas dans une page commerciale.
3. **Point 3 confirmé — transferts vers les États-Unis.** La Commission range « the United States
   (commercial organisations participating in the EU-US Data Privacy Framework) » parmi les pays adéquats
   (décision du 10/07/2023, premier réexamen publié le 09/10/2024). Le transfert n'est couvert que si le
   fournisseur figure à la liste du DPF, sinon il faut des clauses contractuelles types. La page ne dit rien
   d'un recours juridictionnel : son état se vérifie avant tout avis.
4. **Point 1 confirmé — la base légale se choisit avant le traitement.** La CNIL : ce choix est « une
   opération décisive », à faire « avant tout début de mise en œuvre du traitement des données » ;
   l'intérêt légitime exige une pondération entre l'intérêt de l'organisme et les droits des personnes.
5. **Point 4 confirmé — article 5.** Les données sont « adéquates, pertinentes et limitées à ce qui est
   nécessaire au regard des finalités pour lesquelles elles sont traitées », et « conservées sous une forme
   permettant l'identification des personnes concernées pendant une durée n'excédant pas celle »
   nécessaire à ces finalités. La troncature avant l'envoi au modèle et la durée par catégorie du point 4
   sont l'application de ces deux principes.
6. **Complément au point 6 — deux délais d'un mois.** Pour des données qui ne viennent pas de la personne,
   comme un tiers nommé dans un courriel traité, l'information se donne « dans un délai raisonnable après
   avoir obtenu les données à caractère personnel, mais ne dépassant pas un mois » (article 14) ; une
   demande d'exercice des droits reçoit une réponse « dans un délai d'un mois à compter de la réception de
   la demande », prolongeable de deux mois (article 12). Un traitement fondé sur l'intérêt légitime ouvre
   le droit d'opposition de l'article 21. La capacité d'exercer les droits sur les données indexées se
   dimensionne sur ce délai d'un mois ; les exceptions à l'information de l'article 14 n'ont pas été relues.
7. **Complément au point 7 — article 32.** Les mesures sont « appropriées » au risque et comprennent
   notamment « la pseudonymisation et le chiffrement des données à caractère personnel », la
   « confidentialité, l'intégrité, la disponibilité et la résilience constantes » des systèmes, des moyens
   de « rétablir la disponibilité des données [...] dans des délais appropriés » et « une procédure visant à
   tester, à analyser et à évaluer régulièrement l'efficacité des mesures ». Le point 7 nommait
   journalisation, chiffrement, cloisonnement et habilitations ; l'article y ajoute le rétablissement après
   incident et le test régulier des mesures, à demander au cadrage.

Frontière du corpus : l'architecture data/plateforme → fiche `data-platform-cloud` (V2) et fiche `data` ; l'écosystème d'agents Microsoft → fiche `copilot-m365` (V2) ; la présente checklist porte la conformité des traitements.
