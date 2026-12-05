# Pipeline détaillé — GitHub Repo Analyzer

Spécification complète des étapes 1 à 6 : commandes de collecte, lecture ciblée, grille de
notation en 8 dimensions, règles de synthèse, et templates complets des livrables MD et HTML.

### Étape 1 — Récupération du repo

```bash
cd /home/claude
mkdir -p repos
cd repos
# Si le dossier existe déjà, le supprimer pour repartir propre
rm -rf {owner}-{repo}
git clone --depth=50 https://github.com/{owner}/{repo}.git {owner}-{repo}
cd {owner}-{repo}
```

**Gestion des gros repos** : si `du -sh .` > 200 Mo ou si le nombre
de fichiers > 10 000, basculer en mode échantillonnage :

- Inventaire complet des dossiers de premier niveau
- Lecture exhaustive de : `README*`, `LICENSE*`, `package.json`,
  `requirements*.txt`, `pyproject.toml`, `Cargo.toml`, `go.mod`,
  `pom.xml`, `Dockerfile*`, `.github/workflows/*`, `CHANGELOG*`,
  `CONTRIBUTING*`
- Échantillonnage des dossiers prioritaires : `src/`, `lib/`, `app/`,
  `core/`, `api/`
- Mentionner explicitement le mode échantillonnage dans le rapport

### Étape 2 — Collecte des métadonnées

Exécuter et capturer la sortie :

```bash
# Inventaire général
git log --oneline -50
git log --since="90 days ago" --oneline | wc -l    # commits 90j
git shortlog -sn --since="90 days ago" | head -20  # top contributeurs 90j
git log -1 --format=%ai                            # dernier commit
git tag --sort=-creatordate | head -10             # dernières tags

# Volumétrie
find . -type f -not -path './.git/*' | wc -l       # nb fichiers
du -sh . --exclude=.git                            # taille hors git

# Langages (LOC par extension)
find . -type f -not -path './.git/*' \
  -not -path './node_modules/*' -not -path './venv/*' \
  | awk -F. '{print $NF}' | sort | uniq -c | sort -rn | head -20

# Fichiers volumineux
find . -type f -not -path './.git/*' -size +500c -exec wc -l {} \; \
  2>/dev/null | sort -rn | head -20

# TODO / FIXME / HACK
grep -rEn 'TODO|FIXME|HACK|XXX' --include='*.py' --include='*.js' \
  --include='*.ts' --include='*.java' --include='*.go' \
  --include='*.rs' --include='*.rb' . 2>/dev/null | wc -l

# Recherche de secrets (patterns évidents)
grep -rEn '(api[_-]?key|secret[_-]?key|password|token)\s*[:=]\s*["'\'']\w{12,}' \
  --include='*.py' --include='*.js' --include='*.ts' --include='*.env*' \
  --include='*.yml' --include='*.yaml' . 2>/dev/null | head -20

# Tests
find . -type f \( -name '*test*' -o -name '*spec*' \) \
  -not -path './.git/*' -not -path './node_modules/*' | wc -l

# CI/CD
ls -la .github/workflows/ 2>/dev/null
ls -la .gitlab-ci.yml .circleci/ Jenkinsfile 2>/dev/null
```

### Étape 3 — Lecture ciblée

Lire systématiquement (si présents) :

1. `README.md` (intégralement)
2. `LICENSE` (identification de la licence)
3. Fichiers de dépendances (`package.json`, `requirements.txt`,
   `pyproject.toml`, `Cargo.toml`, `go.mod`, `Gemfile`, `composer.json`)
4. `Dockerfile*` et `docker-compose*.yml`
5. Workflows CI/CD (`.github/workflows/*.yml`)
6. `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md`
7. Point d'entrée principal détecté (`main.py`, `index.js`, `app.py`,
   `cmd/main.go`, etc.)
8. Configuration linter/formatter (`.eslintrc*`, `.flake8`, `ruff.toml`,
   `pyproject.toml`, `.prettierrc*`)

### Étape 4 — Notation sur la grille canonique

8 dimensions, chacune notée de 0 à 5 (entier), avec :

- 2-3 phrases de justification factuelle (chiffres tirés de l'étape 2)
- 1 quick win actionnable

| # | Dimension | Critères |
|---|-----------|----------|
| 1 | **Activité & maturité** | Commits 90j, contributeurs actifs, dernière release, fréquence des merges, âge du projet, dernier commit |
| 2 | **Architecture & langages** | Top 3 langages, structure des dossiers, mono/multi-module, présence d'une séparation claire, point d'entrée identifiable |
| 3 | **Qualité du code** | Ratio fichiers de test / fichiers source, linters configurés, CI/CD actif, conventions visibles, formatage |
| 4 | **Sécurité** | Secrets exposés (patterns détectés), `.env` commités, dépendances avec CVE connues notoires, fichiers sensibles |
| 5 | **Documentation** | README qualité (longueur, exemples, schémas), CONTRIBUTING, docs/, commentaires inline, onboarding développeur estimé en heures |
| 6 | **Dépendances & licences** | Nombre de dépendances directes, licence du projet, compatibilité commerciale, dépendances obsolètes ou abandonnées visibles |
| 7 | **Dette technique** | Fichiers > 500 lignes, duplication apparente, TODO/FIXME/HACK count, dossiers fourre-tout (`utils/`, `misc/`), complexité visible |
| 8 | **Exploitabilité business** | Réutilisabilité pour un POC, valeur pédagogique, base de prospection, potentiel de rachat, estimation de l'effort de reprise en complexité (simple, moyen, complexe, très complexe) × durée (court, moyen, long, très long) |

### Étape 5 — Synthèse

Calculer :

- **Note globale** = moyenne arithmétique des 8 notes, arrondie à 0.1
- **Verdict** = 1 phrase tranchante (ex : "POC prometteur, reprise
  de complexité moyenne et de durée moyenne avant industrialisation", "Projet abandonné,
  ne pas réutiliser tel quel", "Code de production mature, base saine
  pour un fork")
- **3 quick wins prioritaires** (les plus impactants extraits des 8
  dimensions)
- **3 red flags** s'il y en a (sécurité, abandon, licence
  incompatible…)

### Étape 6 — Génération des deux livrables

**6a. Fichier Markdown** — `/home/claude/Digit-AI - Audit Repo - {owner}-{repo} - {YYYYMMDD}.md`

Structure :

```markdown
# Audit GitHub — {owner}/{repo}

**URL** : https://github.com/{owner}/{repo}
**Date d'analyse** : {DD/MM/YYYY}
**Analyste** : Digit-AI
**Mode** : {complet | échantillonnage}

---

## Synthèse exécutive

**Note globale : {X.X}/5**

**Verdict** : {verdict en 1 phrase}

### Top 3 quick wins
1. …
2. …
3. …

### Red flags
- Bloquant : …

---

## Carte d'identité du projet

| Champ | Valeur |
|---|---|
| Langage principal | … |
| Licence | … |
| Premier commit | … |
| Dernier commit | … |
| Commits sur 90j | … |
| Contributeurs actifs (90j) | … |
| Stars / Forks | (si récupérables) |
| Volume | X fichiers, Y Mo |

---

## Présentation fonctionnelle & technique

### À quoi sert ce projet ?

- **Problème adressé** : … (1 puce factuelle, ce que le projet résout dans la vraie vie)
- **Cas d'usage cibles** : … (1-3 puces décrivant les utilisateurs/scénarios visés)
- **Proposition de valeur** : … (1 puce, ce qui différencie ce projet)
- **Public visé** : … (développeurs, ops, end-users, etc.)

### Comment ça marche ? (vue fonctionnelle)

- **Entrée** : … (ce que l'utilisateur fournit ou déclenche)
- **Traitement principal** : … (2-4 puces sur les étapes ou modules métier clés)
- **Sortie** : … (ce que l'utilisateur récupère)
- **Mode de consommation** : CLI / plugin / SDK / API / SaaS / extension IDE …

### Stack & architecture technique

- **Langages dominants** : … (avec % approximatifs)
- **Frameworks / runtimes** : … (Node, Python, Rust, Go, etc.)
- **Dépendances clés** : … (3-5 dépendances structurantes, ou "zero-dep" si applicable)
- **Pattern architectural** : monolithe / monorepo / multi-modules / plugin / library / agent / …
- **Points d'entrée identifiés** : … (fichiers ou commandes)
- **Persistance / état** : … (DB, FS, in-memory, stateless)
- **Intégrations externes** : … (API tierces, services, autres plugins)
- **Empreinte de déploiement** : … (Docker, binaire, npm package, plugin marketplace, etc.)

### Ce qu'il faut retenir en 30 secondes

> 1 paragraphe de 3-4 lignes qui synthétise les sections ci-dessus pour
> quelqu'un qui n'ouvrira pas le repo.

---

## Grille d'analyse en 8 dimensions

### 1. Activité & maturité — {note}/5
{2-3 phrases factuelles avec chiffres}
**Quick win** : …

### 2. Architecture & langages — {note}/5
…

[etc. pour les 8 dimensions]

---

## Recommandations Digit-AI

### Synthèse générale

{Paragraphe de 4-6 lignes positionnant ce repo dans une logique d'usage
Digit-AI : réutilisation, formation, prospection, base de fork, etc.}

### Pistes d'exploitation concrètes

- **Mission client** : … (un cas où ce repo nourrit une mission Digit-AI existante ou future, le client désigné par son pseudonyme)
- **Réutilisation interne** : … (skill, template, script, méthodo à intégrer dans l'outillage Digit-AI)
- **Capital pédagogique** : … (support de formation, cas d'étude pour AugmentedFreelance.me)
- **Levier commercial** : … (signal de maturité dans une propale, citation dans un diagnostic)
- **À éviter** : … (1 puce de garde-fou — fork tel quel, dépendance bloquante, ton inadapté, etc.)

### Points de vigilance avant réutilisation

- **Licence & conformité** : … (compatibilité commerciale, attribution requise, AGPL/GPL viral, etc.)
- **Maintenance** : … (mono-mainteneur, bus factor, dernière release, risque d'abandon)
- **Sécurité** : … (CVE connues, secrets exposés, surface d'attaque)
- **Dépendance technologique** : … (vendor lock-in, runtime spécifique, version pinning)

### Estimation effort

Jamais en jours : chaque ligne porte une complexité (simple | moyen | complexe | très complexe)
et une durée (court | moyen | long | très long), TF-0408.

- **Réutilisation directe** (installation, plug-and-play) : complexité {…} · durée {…}
- **Adaptation au contexte Digit-AI** (charte, conventions, intégration) : complexité {…} · durée {…}
- **Industrialisation client** (CI, hardening, doc) : complexité {…} · durée {…}

---

*Document généré automatiquement par le skill github-repo-analyzer
de Digit-AI — {YYYY-MM-DD}*
```

**6b. Fichier HTML** — `/home/claude/Digit-AI - Audit Repo - {owner}-{repo} - {YYYYMMDD}.html`

Charte visuelle obligatoire (alignée sur les préférences utilisateur) :

- **Police** : Roboto (titres 700/800), DM Sans pour le corps
- **Thème** : clair (fond `#FAFBFF`)
- **Couleur primaire** : `#2563EB`
- **Année** : 2026 dans le footer
- **Pas de Syne**

Structure HTML autoportante (CSS inline dans `<style>`) avec :

1. Header avec logo textuel "Digit-AI" + titre du repo
2. Bandeau synthèse : note globale en gros (cercle ou badge), verdict
3. Carte d'identité : tableau stylé
4. **Section "Présentation fonctionnelle & technique"** : 3-4 cartes ou colonnes claires
   - Carte "À quoi ça sert ?" : puces (problème, cas d'usage, valeur, public)
   - Carte "Comment ça marche ?" : puces (entrée, traitement, sortie, mode de consommation)
   - Carte "Stack & architecture" : puces (langages, frameworks, dépendances, pattern, intégrations, déploiement)
   - Encadré "Retenir en 30s" : citation/blockquote stylée
5. **8 cartes** pour les 8 dimensions, chacune avec :
   - Titre + note sous forme de jauge horizontale ou de cercle
   - Justification
   - Quick win en encadré bleu
6. Section "Quick wins prioritaires" : 3 cards
7. Section "Red flags" : encadrés rouges
8. **Section "Recommandations Digit-AI"** structurée en 4 blocs :
   - Synthèse générale (paragraphe)
   - Pistes d'exploitation concrètes (puces : mission client / réutilisation interne / capital pédagogique / levier commercial / à éviter)
   - Points de vigilance (puces : licence, maintenance, sécurité, dépendance techno)
   - Estimation effort (3 lignes : réutilisation directe / adaptation Digit-AI / industrialisation client, chacune en complexité × durée)
9. Footer : "Digit-AI · {date} · github-repo-analyzer v1.2 · 2026"

Le HTML doit être directement présentable en réunion client (impression
ou écran) sans dépendance externe (pas de CDN, polices via Google Fonts
via `<link>` autorisé).

