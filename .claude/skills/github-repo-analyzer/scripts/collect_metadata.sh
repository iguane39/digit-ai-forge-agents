#!/bin/bash
# Collecte des métadonnées d'un repo GitHub — à exécuter depuis la racine du repo cloné
# Usage : bash collect_metadata.sh
set +e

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
