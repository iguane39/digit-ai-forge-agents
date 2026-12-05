# Index local des analyses

Maintenir un fichier `/home/claude/repos-analyzed.json` (créer s'il
n'existe pas) avec une entrée par analyse :

```json
{
  "analyses": [
    {
      "date": "2026-05-27",
      "url": "https://github.com/owner/repo",
      "owner": "owner",
      "repo": "repo",
      "note_globale": 3.4,
      "verdict": "...",
      "fichier_md": "Digit-AI - Audit Repo - owner-repo - 20260527.md",
      "fichier_html": "Digit-AI - Audit Repo - owner-repo - 20260527.html"
    }
  ]
}
```

Lire le fichier existant, ajouter l'entrée, réécrire.

---

