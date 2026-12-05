---
name: github-repo-analyzer
description: >
  Analyse fine et structurée de repositories GitHub avec production
  automatique de deux livrables (Markdown + HTML charté). Déclencher
  dès que l'utilisateur envoie une URL github.com (avec ou sans
  contexte), ou mentionne "analyse repo", "audit repo", "due diligence
  technique", "audit code source", "santé d'un repo", "état d'un
  projet GitHub", "analyse de code", ou colle un lien GitHub en
  demandant un diagnostic. Le skill clone le repo, applique une grille
  canonique en 8 dimensions notées /5 (activité, architecture,
  qualité, sécurité, documentation, dépendances, dette technique,
  exploitabilité business), produit une note synthétique avec verdict,
  et génère les fichiers MD et HTML sans question de cadrage.
metadata:
  version: "1.2.0"
---

# GitHub Repo Analyzer

Analyse fine de repositories GitHub. **Zéro question de cadrage** : dès qu'une URL GitHub est
fournie, le pipeline complet s'exécute et deux livrables (MD + HTML chartés Digit-AI) sont
produits automatiquement. Toujours répondre et livrer en **français**.

## Convention de nommage des livrables

Deux fichiers créés dans `/home/claude/`, présentés via `present_files` (MD en premier) :
- `Digit-AI - Audit Repo - {owner}-{repo} - {YYYYMMDD}.md`
- `Digit-AI - Audit Repo - {owner}-{repo} - {YYYYMMDD}.html`

## Pipeline d'exécution

**Charger `references/pipeline-detail.md` avant d'exécuter** — il contient les commandes
complètes, la grille de notation et les templates des deux livrables.

```
1. Récupération    — git clone --depth=50 ; mode échantillonnage si > 200 Mo ou > 10 000 fichiers
2. Collecte        — bash scripts/collect_metadata.sh (activité, volumétrie, langages, TODO, secrets, tests, CI)
3. Lecture ciblée  — README, LICENSE, dépendances, Dockerfile, workflows CI, point d'entrée, linters
4. Notation        — 8 dimensions /5 : activité, architecture, qualité, sécurité, documentation,
                     dépendances, dette technique, exploitabilité business
5. Synthèse        — note globale (moyenne /0.1), verdict 1 phrase, 3 quick wins, 3 red flags
6. Livrables       — MD + HTML charte Digit-AI (templates dans pipeline-detail.md)
7. Présentation    — present_files + résumé 4-5 lignes (note, verdict, 2 forces, 2 vigilances)
```

Après chaque analyse : mettre à jour l'index local `/home/claude/repos-analyzed.json`
(format dans `references/index-local.md`).

## Règles de comportement

- **Une URL = une analyse complète** : pas de mode rapide, pas de négociation de scope.
- **Plusieurs URLs** : pipeline séquentiel pour chacune, paires MD+HTML pour chacune.
- **Notation factuelle** : chaque note justifiée par des chiffres de l'étape 2, jamais par impression.
- **Pas de hallucination** : métrique non collectée (repo privé, commande échouée) = le dire
  explicitement dans la dimension concernée et baisser la note de fiabilité.
- **Branche** : branche par défaut ; si l'URL pointe vers `/tree/{branche}`, cloner cette branche.
- **Repo privé / 404** : l'indiquer clairement, proposer un token. Ne pas inventer d'analyse.
- **Lisibilité par puces** : sections "Présentation fonctionnelle" et "Recommandations" en puces
  courtes (1-2 lignes max), sauf l'encadré "Retenir en 30s" et la "Synthèse générale".
- **Présentation fonctionnelle obligatoire** : toujours remplir À quoi ça sert / Comment ça
  marche / Stack & architecture — c'est ce qui rend le rapport utile à un décideur non-technique.

## Anti-patterns

- Lire uniquement le README et extrapoler
- Donner des notes sans justification chiffrée
- Produire uniquement le Markdown sans le HTML (ou inversement)
- Demander à l'utilisateur quel mode il préfère
- Suggérer d'autres skills sauf demande explicite
- Éléments hors charte (police Syne, fond sombre), oubli de la convention de nommage
- Présenter les fichiers sans appel à `present_files`

## Fichiers fournis

| Fichier | Contenu |
|---|---|
| `references/pipeline-detail.md` | **Étapes 1-6 complètes : commandes, grille 8 dimensions, templates MD/HTML** |
| `references/index-local.md` | Format JSON de l'index local des analyses |
| `scripts/collect_metadata.sh` | Script de collecte des métadonnées (étape 2), prêt à exécuter |
| `scripts/self-test.mjs` | Garde des gabarits : aucun effort chiffré en jours, aucun émoji en tête de puce (`node scripts/self-test.mjs`) |

## Exemple d'invocation

```
User : https://github.com/anthropics/anthropic-cookbook
→ Clone, exécute scripts/collect_metadata.sh, lit les fichiers ciblés
→ Note les 8 dimensions, génère les deux livrables chartés
→ present_files + résumé : note 4.2/5, verdict, 2 forces, 2 points d'attention
```
