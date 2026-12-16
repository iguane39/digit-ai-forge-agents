# Gabarit canonique du brief d'exécution — 8 sections obligatoires

Chaque section est obligatoire. Une section sans objet s'écrit « Sans objet : {raison} » —
jamais omise (l'absence doit être un choix visible, pas un oubli).

## 1. En-tête

- Nommage : `Digit-AI - Brief {Contexte} - {Chantier} - {AAAAMMJJ}{a,b,c…}.md`
  (date réelle du jour, suffixe alphabétique par itération du même jour).
- **Exécutant cible** : un seul (Claude Code, Codex, humain…). Multi-exécutants = plusieurs briefs.
- **Documents de référence** : liste avec l'**itération exacte** retenue (suffixe le plus élevé)
  et la mention explicite des itérations antérieures exclues.
  Ex. : « Cadrage 20260721c (les 20260719a → 20260721b sont remplacées et exclues). »
- Si révision : « Remplace la {AAAAMMJJ}{x} » + ce qui change en une ligne.

## 2. Contexte & objectif

2 à 5 lignes : le pourquoi du chantier et le résultat attendu. Jamais le déroulé (c'est le §5),
jamais l'historique de la conversation.

## 3. Décisions actées

Tableau. Chaque ligne : décision + **source** (document + §, ou échange daté « tranché le
JJ/MM/AAAA »). Une décision sans source est marquée **« à arbitrer »** et bloque les phases qui
en dépendent — elle n'est jamais comblée par une hypothèse de l'exécutant.

## 4. Prérequis

Installations, versions, accès, fichiers attendus — chacun **vérifiable avant de commencer**
(commande de vérification ou critère observable). L'exécutant s'arrête si un prérequis manque.

## 5. Plan phasé

Une ligne par phase : contenu + **critère de sortie binaire** (testable oui/non, si possible par
oracle exécuté). Dépendances entre phases explicites ; phases parallélisables signalées.
Interdits : « faire au mieux », « si possible », critères d'appréciation.

## 6. Gates de validation

Oracles, runners et fixtures à exécuter, par phase ou en final : `run-oracles` (profil),
runner write-a-skill si un skill est produit, self-tests, paires de fixtures rouge/verte.
Un gate en échec **bloque** la phase — jamais de verdict simulé, un outil absent = SKIP motivé.

## 7. Écarts

- **Zones interdites de modification** (anti-drive-by) : fichiers, sections ou comportements que
  l'exécutant ne touche pas, même « pour bien faire ».
- **Écarts autorisés** : marges laissées à l'exécutant, avec obligation de les documenter.
- **Découvertes hors périmètre** (bugs, incohérences, vrais positifs) : à **lister et remonter**
  dans la restitution — jamais corriger dans ce chantier.

## 8. Restitution

Livrables attendus (nommage conforme), preuves d'exécution des gates (sorties de run-oracles,
runners, self-tests), liste des écarts documentés et des découvertes remontées, et le cas
échéant les points nécessitant un arbitrage retour.

---

## Squelette prêt à copier

```md
# Brief d'exécution — {Chantier}

**Date** : {JJ/MM/AAAA} · **Exécutant** : {un seul} · **Remplace** : {version ou « aucune »}
**Références** : {doc à l'itération exacte} (itérations antérieures exclues : {liste})

## 1. Contexte & objectif
{2–5 lignes}

## 2. Décisions actées
| # | Décision | Source |
|---|---|---|

## 3. Prérequis
- {prérequis} — vérification : {commande ou critère}

## 4. Plan phasé
| Phase | Contenu | Critère de sortie (binaire) |
|---|---|---|

## 5. Gates de validation
{oracles/runners par phase ou en final}

## 6. Écarts
Interdits : … · Autorisés (à documenter) : … · Hors périmètre : lister et remonter, ne pas corriger.

## 7. Restitution
{livrables + preuves + remontées}
```

Note : le squelette fusionne l'en-tête (§1) et le contexte (§2) du gabarit en tête de document ;
les 8 sections du gabarit restent toutes couvertes — l'auto-contrôle de sortie vérifie la
couverture, pas la numérotation.
