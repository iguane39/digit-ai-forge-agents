---
name: digit-ai-fiches-html
description: Génère des fiches HTML chartées Digit-AI en deux gabarits — schéma fonctionnel & ROI (flux source→moteur IA→destinations, familles de fonctionnalités, estimation des gains, simulateur ROI paramétrable en JS) et fiche architecture (principe directeur, schéma en zones, arbitrages structurants, tableau de décisions, risques, argumentaire dirigeant). Hérite de la charte et des tokens du socle digit-ai-page-html (polices, couleurs, thème clair), applique la convention de nommage et le versioning par itérations. Déclencher dès qu'une fiche HTML, un schéma fonctionnel, une fiche architecture ou une page de gains/ROI est demandée pour un client ou prospect Digit-AI, ou pour modifier une fiche existante de ce type. Use when the user asks for a Digit-AI HTML fiche, functional schema, architecture page, or gains/ROI page for a client or prospect, or to iterate on an existing one. Ne pas déclencher pour les présentations PowerPoint (digit-ai-pptx) ni les diagnostics de prospection (digit-ai-prospection).
metadata:
  version: "1.1.0"
---

# Fiches HTML Digit-AI — fonctionnalités & architectures

Deux gabarits autoportants (HTML/CSS/JS en un fichier), print-friendly, validés sur un dossier client :

| Gabarit | Quand | Template |
|---|---|---|
| **Schéma fonctionnel & ROI** | Décrire QUOI : flux, fonctionnalités, gains, ROI | `templates/schema-fonctionnel-roi.html` |
| **Architecture** | Décrire COMMENT : zones techniques, arbitrages, risques | `templates/architecture.html` |

Ce skill n'ajoute que ses gabarits au socle `digit-ai-page-html` : charte, tokens, accessibilité,
responsive et audit de conformité se lisent là-bas, jamais ici.

## Quick start (nouvelle fiche)

1. Identifier : gabarit, client, scope, n° de brique éventuel.
2. Copier le template vers le dossier `output\` du projet avec le nom conventionnel, puis vérifier :

```bash
D=$(date +%Y%m%d)
F="output/Digit-AI - Schéma Fonctionnel & ROI {Client} - {Scope} - ${D}a.html"
cp templates/schema-fonctionnel-roi.html "$F"
# … remplissage des placeholders …
grep -c "{{" "$F"                                   # doit retourner 0
echo "$(grep -o '<div' "$F" | wc -l) / $(grep -o '</div>' "$F" | wc -l)"  # doit être égal
```

3. Remplacer **tous** les `{{PLACEHOLDERS}}` et suivre les commentaires `<!-- DUPLIQUER ... -->`.
4. Adapter le contenu selon `references/contenu.md` (honnêteté des chiffres, tags
   Quantifié / À calibrer / Indicateur cible, modèle ROI `gainsAt()`).
5. Vérifier : équilibre des `<div>` (`grep -o '<div' | wc -l` = `grep -o '</div>' | wc -l`)
   et calculs ROI rejoués avec `node` (modèle dans `references/contenu.md`).
6. Annoncer le chemin du fichier écrit dans `output\` et les hypothèses posées (build, taux…)
   comme **à remplacer**.

## Itérations (fiche existante)

Jamais de régénération de zéro. Toujours :
1. `cp` du fichier vers le **suffixe suivant** (a→b→c… ; nouveau jour = nouvelle date, suffixe `a`).
2. Éditions **chirurgicales** par remplacement ciblé (discipline karpathy-coding-discipline).
3. Incrémenter la version du header meta (`v1` → `v2`) si la structure change ; la laisser
   pour de simples ajustements de valeurs.
4. Re-vérifier divs + JS, puis annoncer le chemin du nouveau fichier.

## Convention de nommage — noms par défaut

| Gabarit | Nom de sortie par défaut |
|---|---|
| Schéma fonctionnel & ROI | `Digit-AI - Schéma Fonctionnel & ROI {Client} - {Scope} - {YYYYMMDD}a.html` |
| Architecture | `Digit-AI - Architecture {Client} - {Scope} - {YYYYMMDD}a.html` |

Exemples : `Digit-AI - Schéma Fonctionnel & ROI Client-A - Module IA Mail-CRM - 20260610a.html` ·
`Digit-AI - Architecture Client-A - Dashboard Financier - 20260610a.html`.
Règles : TypeDoc **figés** (`Schéma Fonctionnel & ROI` / `Architecture`) ; le couple des deux fiches d'une même
brique partage un `{Scope}` **strictement identique** (les deux fiches restent voisines au tri) ;
espaces et tirets simples, jamais d'underscore ; le suffixe alphabétique incrémente à chaque
itération du même jour **pour le même scope**.

## Codes couleur sémantiques (constants d'une fiche à l'autre)

| Couleur | Signification |
|---|---|
| Ambre (`--amber`) | Validation / arbitrage **humain** — rien ne part sans relecture |
| Bleu plein (`--blue`) | Moteur **IA** |
| Teal (`--teal`) | Boucle d'apprentissage, restitutions, mitigations |
| Vert pointillé (`--green` + `dashed`) | **Phase 2** / extensions |

## Charte : celle du socle

Polices, valeurs des tokens `:root`, thème et contrastes viennent du socle `digit-ai-page-html`
(`references/charte-et-tokens.md` : principes C1 à C8 et bloc de tokens). Ce skill ne répète aucune
valeur de charte : une évolution du socle s'applique aux fiches sans retoucher ce fichier.
Il ne garde que les tokens propres aux fiches, dans `references/charte.md`.

## Règles d'or du contenu

- Chiffres honnêtes : hypothèses de chiffrage **signalées comme à remplacer**, simulateur ROI
  à champs éditables, disclaimer « sans engagement de résultat » obligatoire.
- Montrer le point d'équilibre et le rythme de croisière plutôt que de gonfler le ROI 12 mois.
- Toute fiche d'une brique n>1 rappelle le **socle partagé** (extension, pas second projet).
- Détail complet : [references/contenu.md](references/contenu.md).

## Références

- [references/charte.md](references/charte.md) — renvoi au socle, tokens propres aux fiches, catalogue de composants, SVG flèches.
- [references/contenu.md](references/contenu.md) — règles éditoriales, modèle ROI JS, vérifications.
- Fiches canoniques : un dossier client validé (Schéma + Architecture × Mail-CRM + Dashboard Financier), non versionné ici.

## Provenance

Skill Digit-AI repris des skills synchronisés du compte le 17/12/2026 (TF-3264), jusque-là absent
de toute forge. Retiré à la reprise : le nom du client réel des exemples, le chemin et l'outil propres
à l'interface web de claude.ai, les valeurs de charte dupliquées du socle.

**1.1.0 (18/12/2026, TF-3277).** Les deux gabarits passent sur la charte et les tokens du socle : plus de lien Google Fonts
(règle A1), familles `--head` / `--sans` du socle, largeur libre (L2), `--amber`, `--teal`, `--muted` et `--faint` aux valeurs du socle,
couleurs en variables, SVG nommés (K13a), sommaire et chapeaux de chapitre (L25, L7), tableaux repliés en cartes sous 900 px.
`check_html.py` du socle rend PASS sur les deux gabarits (exemptions A4 et L11 déclarées par nom de fichier) et `render_page.py` rend PASS.
Les 6 captures de `templates/` sont refaites.
