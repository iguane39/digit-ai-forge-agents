# Corpus propre — écosystème d'agents Microsoft 365 (checklist)

Constitué le 23/07/2026 pour la fiche `expert-copilot-m365` (inventaire P2 §5 E5). Ancré dans trois chantiers réels : un pilote 330 E3 / ~50 Copilot (cadre « aucun LLM externe »), un agent Teams retail, une plateforme M365.

1. **Licences : la première contrainte d'architecture** — E3 seul ne donne pas M365 Copilot ; les agents Copilot Studio ont leur propre modèle (capacité par messages ou par utilisateur). Le dispositif du pilote doit dire QUI a besoin de quelle licence et ce que font les non-licenciés — le différentiel de coût structure le déploiement.
2. **Copilot Studio : topics, connecteurs, publication** — un agent = topics + sources de connaissances + connecteurs (SharePoint, Dataverse…) + canal de publication (Teams). Instruire dès le cadrage : où vivent les documents sources, qui les gouverne, quel connecteur y accède, qui publie l'agent et dans quel environnement.
3. **Gouvernance tenant : environnements et DLP** — les agents vivent dans des environnements Power Platform ; sans environnement dédié + stratégies DLP (quels connecteurs autorisés), le pilote crée un précédent de shadow IT. Le pilote DOIT inclure la création de l'environnement et de la stratégie DLP, pas seulement l'agent.
4. **« Aucun LLM externe » : traduire la contrainte** — vérifier ce que le cadre PSSI qualifie d'« externe » : Copilot/Azure OpenAI dans la frontière de service Microsoft 365 vs API tierces ; documenter la frontière de données (le tenant ne sort pas) et la faire valider par le RSSI AVANT le développement.
5. **Périmètre d'accès de l'agent = périmètre de fuite potentielle** — un agent RH qui indexe un SharePoint mal permissionné exposera aux collaborateurs ce que les permissions laissent passer ; revue des permissions sources obligatoire avant l'ouverture au panel.
6. **Limites vs LLM externes** — contexte et personnalisation plus contraints qu'une intégration API directe ; certains besoins (traitement de gros volumes, formats exotiques) sortent du cadre Copilot — les identifier au cadrage pour ne pas les promettre.

## Relecture du 05/12/2026 — sources datées (TF-2749, lot L-17 du plan du 21/11/2026)

Le corpus du 23/07/2026 ne citait aucune source. Les points 1, 4 et 5 sont relus le 05/12/2026 sur deux
pages de Microsoft Learn ; les points 2, 3 et 6 n'ont pas été relus et restent datés du 23/07/2026. Les
phrases entre guillemets sont des citations des pages, en anglais comme elles sont publiées. Microsoft a
renommé le produit « Microsoft Copilot » dans ces pages.

Sources lues le 05/12/2026 entre 16:27 et 16:30 :
- https://learn.microsoft.com/en-us/copilot/plan/copilot-license-options (« What you need to use Microsoft
  Copilot », `updated_at` 2026-12-04) ;
- https://learn.microsoft.com/en-us/copilot/plan/microsoft-365-copilot-privacy (« Data, Privacy, and
  Security for Microsoft Copilot », `ms.date` 2026-07-09, `updated_at` 2026-11-04).

1. **Complément au point 1 — E3 seul ne donne toujours pas Copilot, E7 le donne.** « Microsoft Copilot is
   available with Microsoft 365 E7 or as an add-on for eligible commercial, US Government, and education
   Microsoft 365 subscription plans » ; « You can also purchase Microsoft 365 Copilot without a qualifying
   Microsoft 365 subscription ». La page renvoie aux conditions de produit avant tout achat : « Licensing
   availability and product terms can change ».
2. **Révision du point 4 — « aucun LLM externe » se joue aussi DANS Copilot.** La page dit : « Microsoft
   offers third-party AI models in Microsoft Copilot, such as Anthropic and OpenAI models. As an admin, you
   can decide whether to use these models », et « Models provided by Anthropic as a subprocessor are
   currently excluded from the EU Data Boundary ». Pour les utilisateurs de l'UE, « EU traffic stays within
   the EU Data Boundary ». Les invites et réponses « aren't used to train foundation LLMs ». Conséquence :
   la frontière de données à faire valider par le RSSI nomme le réglage d'administration des modèles tiers,
   pas seulement l'opposition entre Copilot et une API tierce.
3. **Complément au point 5 — la permission fait la fuite.** « Microsoft Copilot only surfaces
   organizational data to which individual users have at least view permissions » ; la page demande
   d'utiliser les modèles de permission de SharePoint, partages externes compris (« shared channels in
   Microsoft Teams »). Un contenu chiffré par étiquette de confidentialité n'est servi que dans les droits
   d'usage de l'utilisateur.

### Historique

- Point 4, énoncé remplacé le 05/12/2026 : « Copilot/Azure OpenAI dans la frontière de service Microsoft 365
  vs API tierces ». Remplacé par le complément 2 : des modèles tiers peuvent servir Copilot sur décision de
  l'administrateur, et ceux d'Anthropic sortent de la frontière de données de l'UE (page lue le 05/12/2026).

Frontière du corpus : les canaux d'échange inter-systèmes → fiche `interop-archi` ; la conformité RGPD/AI Act des traitements → fiche `conformite-rgpd-ia` ; la plateforme data sous-jacente → fiche `data-platform-cloud`.
