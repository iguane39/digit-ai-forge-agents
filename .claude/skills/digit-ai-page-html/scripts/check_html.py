#!/usr/bin/env python3
"""
check_html.py — Contrôle de conformité d'une page HTML au socle Digit-AI.

Deux familles de contrôles, déterministes, sans dépendance externe ni appel LLM :

  · CHARTE  — obligatoires de charte, d'accessibilité et d'export print ;
              inclut A1, l'autonomie réseau (D-10 organization) : un livrable
              sortant n'émet aucune requête au chargement. Inclut G1, la bascule
              thème sombre câblée (R-30, TF-0134) : un bouton .theme-toggle qui ne
              pose jamais data-theme est une affordance sans effet (loi transverse
              n°1) — FAIL. L'absence totale de bouton n'est qu'un avertissement :
              un rendu figé (export print/PDF) n'a légitimement aucune bascule.
  · L1-L17  — lisibilité (references/lisibilite.md) : texte tronqué, largeur de
              lecture, valeur sans barème, liste longue non filtrable, surlignage
              qui casse les mots, sommaire muet ou à ancre morte, chapitre sans
              chapeau (ou chapeau répété/de remplissage), lien interne sans
              destination, détail vide, table de données sans mode d'emploi ;
              L15 glyphe CSS hors liste blanche (avertissement), L16 onglets
              accessibles, L17 lignes de tableau dépliables.
  · K       — grappes de Modern Web Guidance (Google Chrome, CC-BY 4.0, adaptées : ATTRIBUTION.md),
              en AVERTISSEMENT seul : K2 champ sans libellé, K4a-c repères et `aria-hidden`, K5a-b zoom
              et hauteur fixe, K6a-b tabulation, K7 bloc de code défilant, K8 image sans dimensions,
              K12 texte produit par `content`, K13a-b SVG nommé et décrit, K18 `user-select: none`.

Ce qui suppose de LIRE (clarté, pertinence, justesse d'un chapeau) n'est pas ici :
c'est la revue de lecture, déclarée comme telle dans references/lisibilite.md.

Usage :
    python check_html.py page.html
    python check_html.py page.html --regles L        # lisibilité seule
    python check_html.py page.html --regles charte   # charte seule
    python check_html.py page.html --regles K        # grappes de Modern Web Guidance (avertissements, ATTRIBUTION.md)
    python check_html.py page.html --output json
    python check_html.py                             # échantillon intégré

Sortie : liste de FAIL (bloquants) et WARN (à traiter selon contexte).
Code de sortie : 0 si aucun FAIL, 1 sinon.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import unicodedata

# Windows : forcer stdout/stderr en UTF-8 pour ne pas planter (cp1252) à l'impression
# de caractères hors Latin-1 (✅, ①-⑤, tirets cadratins…). Garde-fou si non supporté.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except Exception:
        pass

from html.parser import HTMLParser
from pathlib import Path

# ---------------------------------------------------------------------------
# Le JARGON À GLOSER (TF-0932) — une DONNÉE, pas du code (loi transverse n° 4).
#
# `references/jargon-a-gloser.json` est daté, sourcé, et grossit par les retours humains :
# chaque terme qu'un lecteur a dû faire expliquer y entre. Le mettre en dur ici obligerait à
# publier une version de l'oracle pour ajouter un mot. Le fichier absent n'éteint pas L30 (chapitre) en
# silence : sa moitié « ce que le chapitre contient » continue de juger, et l'absence est dite.
_JARGON_CACHE = None


def jargon_a_gloser():
    """Les termes du référentiel, en minuscules. Liste vide si le fichier manque."""
    global _JARGON_CACHE  # noqa: PLW0603 — chargement unique, lecture seule ensuite
    if _JARGON_CACHE is not None:
        return _JARGON_CACHE
    chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                          os.pardir, "references", "jargon-a-gloser.json")
    termes = []
    try:
        with open(chemin, encoding="utf-8") as fh:
            donnees = json.load(fh)
        for entree in donnees.get("termes", []):
            t = (entree.get("terme") or "").strip()
            if t:
                termes.append(t)
    except (OSError, ValueError):
        termes = []
    _JARGON_CACHE = termes
    return termes


# ---------------------------------------------------------------------------
# Échantillon intégré (conforme) — permet de lancer le script sans fichier.
# ---------------------------------------------------------------------------
SAMPLE = """<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Digit-AI — Exemple de page conforme · Socle — 20260817a</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ctext x='32' y='46' font-size='40' text-anchor='middle' fill='%232563EB'%3ED%3C/text%3E%3C/svg%3E">
<style>:root{--head:"Montserrat","Roboto",system-ui,sans-serif;--sans:"Inter","DM Sans",system-ui,sans-serif;}
@media (max-width:640px){body{font-size:15px;}}
@media print{body{background:#fff;}}</style></head>
<body><main><h1>Titre</h1><h2>Section</h2><p>Contenu</p></main></body></html>"""

VIDES = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
         "meta", "param", "source", "track", "wbr"}

# TF-1884 — l'attribut `lang` de <html>. Étiquette BCP 47 BIEN FORMÉE (RFC 5646), jugée en
# minuscules (la casse n'est pas significative) : langue de 2 à 3 lettres (+ jusqu'à trois extlangs), 4 lettres réservées
# ou 5 à 8 lettres, puis écriture, région (2 lettres ou 3 chiffres), variantes, extensions, usage
# privé. La forme est jugée, pas l'existence de la langue dans le registre IANA (publié au non
# jugé : un sous-étiquette inventée mais bien formée passe).
RE_BCP47 = re.compile(
    r"^(?:[a-z]{2,3}(?:-[a-z]{3}){0,3}|[a-z]{4}|[a-z]{5,8})"
    r"(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?(?:-(?:[a-z0-9]{5,8}|\d[a-z0-9]{3}))*"
    r"(?:-[0-9a-wy-z](?:-[a-z0-9]{2,8})+)*(?:-x(?:-[a-z0-9]{1,8})+)?$")
RE_BALISE_HTML = re.compile(r"<html\b([^>]*)>", re.I)
RE_ATTR_LANG = re.compile(r"""(?<![\w:-])lang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))""", re.I)


def langue_declaree(html: str) -> str:
    """Valeur de `lang` sur la balise <html>, casse d'origine, « » si absente ou vide.
    `xml:lang` n'est pas `lang` : HTML ne lit que le second (lecture d'écran, WCAG 3.1.1)."""
    m_html = RE_BALISE_HTML.search(html)
    if not m_html:
        return ""
    m = RE_ATTR_LANG.search(m_html.group(1))
    if not m:
        return ""
    return next((g for g in m.groups() if g is not None), "").strip()
# L7 (TF-0423) : lexique FERMÉ du remplissage — la phrase qui paraphrase le titre au lieu de
# dire ce que le chapitre apprend ; et plafond de mots au-delà duquel c'est un paragraphe.
RE_CHAPEAU_REMPLISSAGE = re.compile(
    r"ce chapitre (apporte|présente|presente|détaille|detaille|regroupe|contient|expose) "
    r"(les éléments|les elements|les données|les donnees|les informations|le contenu|ce qui est) "
    r"(annonc|attendu|li[ée]|relatif|indiqu)", re.I)
SEUIL_MOTS_CHAPEAU = 60
# L8 (TF-0434) : un libellé-identifiant du document — H5, E2, 1.5, ADR 0022, RD-12.
RE_IDENTIFIANT = re.compile(r"^(?:[A-Z]{1,4}[ -]?\d{1,4}(?:[.\-]\d{1,4})?|\d{1,3}(?:\.\d{1,3})+)$")
# L15 (TF-0435) : glyphes employés en content: CSS — liste blanche de ce qui est réputé présent
# dans toute pile de repli ; tout le reste est signalé (jamais un échec).
RE_CONTENT_CSS = re.compile(r"""content\s*:\s*(["'])((?:\\.|(?!\1).)*)\1""")
# TF-0490 (22/08/2026) — la liste porte AUSSI les lettres latines etendues (oe, ae et leurs
# capitales). Ce ne sont pas des ornements : ce sont des lettres du francais, presentes dans
# toute police qui pretend l'ecrire. Les exclure aurait fait signaler « coeur » et « oeuvre ».
GLYPHES_SURS = set("–—‘’“”•…‹›«»·×→←↑↓↔✓✔✗✘©®°±≥≤≠∞€  ​œŒæÆ")
# L16 / L17 : réaffichage à l'impression (composants tabs.js et table-detail.js).
RE_PRINT_TABPANEL = re.compile(r"@media\s+print[^{]*\{[\s\S]*?tabpanel", re.I)
RE_PRINT_DETAIL = re.compile(r"@media\s+print[^{]*\{[\s\S]*?data-detail", re.I)
# TF-3236 (15/12/2026) — DEUX RÈGLES DU SOCLE SE CONTREDISAIENT, ET SEULE L'IMPRESSION LE MONTRAIT. L23 exige la garde
# `[hidden] { display: none !important; }` sur toute page qui emploie `hidden` ; L16 et L17 prescrivaient de réafficher
# les panneaux d'onglets et les lignes de détail sous `@media print` par une déclaration NORMALE. Une déclaration
# normale ne bat jamais une déclaration `!important`, quelle que soit sa spécificité : mesuré dans Chromium sous media
# print, le panneau masqué reste `display: none`, et la page imprimée perd tous ses onglets sauf le premier. Les lignes
# dépliables ont été réparées en 1.68.0 (TF-3228) ; les messages de L16 et L17 prescrivaient encore la forme perdante.
# Le contrôle lit les règles d'impression qui nomment le composant et exige `!important` quand la garde est posée.
def reaffichages_imprimes(styles, motif: str) -> list:
    """Les règles sous `@media print` dont le sélecteur nomme `motif` et qui posent un `display` autre que `none` :
    [(sélecteur, valeur)], la valeur telle qu'écrite (minuscules), `!important` compris."""
    out = []
    for sel, decl, ctx in regles_css(styles, avec_contexte=True):
        if "print" not in ctx or motif not in sel:
            continue
        val = (decl.get("display") or "").strip()
        if val and val.split()[0] != "none":
            out.append((sel, val))
    return out


def garde_hidden_posee(css) -> bool:
    """La garde de L23, `[hidden] { display: none !important; }`, dans les règles (sélecteur, déclarations)."""
    for sel, d in css:
        valeur = (d.get("display") or "") if isinstance(d, dict) else str(d)
        if "[hidden]" in sel and "none" in valeur and "!important" in valeur:
            return True
    return False

# Classes qui désignent une valeur mise en avant.
# TF-0433 (lot Produit-05 20260820b) : « note » est AMBIGU — note chiffrée ou remarque (« card note »).
# Il n'entre ici que combiné à un chiffre dans le contenu (voir est_score) ; `.card.note` est
# la classe d'encadré du socle, et le message de L3 nomme désormais ce qui l'a déclenché.
CL_SCORE = {"sc", "score", "jauge"}                  # → barème lié obligatoire
CL_SCORE_AMBIGUE = {"note"}                           # score seulement si un chiffre suit
CL_VALEUR = {"kpi", "badge", "pastille", "pv", "chip-val", "stat"}  # → légende

RE_NM = re.compile(r"^\s*\d+(?:[.,]\d+)?\s*/\s*\d+\s*$")
# TF-1904 : une date « JJ/MM » en cellule n'est pas une note « N/M » (voir `date_jjmm`, règle L3).
RE_JJMM = re.compile(r"^\s*(\d{1,2})\s*/\s*(\d{1,2})\s*$")
RE_ENTETE_DATE = re.compile(
    r"\b(dates?|semaines?|sem|jours?|periodes?|echeances?|debut|fin|livraison|week|day|period)\b")
RE_ENTETE_DATE_ENTIER = re.compile(r"^\W*(du|au|from|to)\W*$")
RE_ENTETE_NOTE = re.compile(r"\b(notes?|scores?|sur|indice|taux|rang|classement|niveau|maturite)\b")
RE_COUPE = re.compile(r"[\wÀ-ɏ](?:…|\.\.\.)$")
RE_MOT = re.compile(r"[\wÀ-ɏ]")

# TF-1609 — L3 bis étendue aux recopies hors du voisinage (cible d'un lien interne, légende de la
# page). Bloquante ou avertissement selon la mesure de bruit sur le parc (méthode de TF-0954).
# MESURE DU 12/10/2026, avant de poser la règle : ancienne et nouvelle version jouées sur les
# 1 979 pages HTML des dépôts produits de C:\dev (hors forges, pilote, sauvegardes, node_modules,
# old/, .claude/worktrees), en lecture seule. 351 éléments sur 10 pages de 4 dépôts. Inspectés :
# 278 pastilles dont le title recopie la légende (6 pages, vrais défauts) ; 20 codes dont le title
# recopie leur entrée de légende (1 page) ; 53 liens de SOMMAIRE dont le title montre le chapeau de
# la section visée (3 pages) — un aperçu avant de sauter, discutable. Le bruit n'est pas démontré
# nul : la règle entre en AVERTISSEMENT. La page qui a fondé l'item (hors parc mesuré, dossier
# old/) en porte 155. Le volet L8 (title qui recopie la cible d'un lien court) : 0 constat neuf
# sur les mêmes 1 979 pages, il est bloquant.
RECOPIE_BLOQUANTE = False

# L11 — littéraux d'absence d'un langage, rendus tels quels dans du texte destiné
# à un lecteur. « null » n'est pas un mot français : c'est une valeur non
# renseignée que le producteur a laissé fuiter au lieu de la traiter.
RE_LITTERAL = re.compile(
    r"(?:^|[\s(\[«:;,>—–-])"
    r"(null|NULL|None|NONE|undefined|NaN|nil|\[object Object\]|"
    r"\{\{[^}\n]{0,40}\}\}|\$\{[^}\n]{0,40}\})"
    r"(?=$|[\s)\]».;,:!?<—–-])")

# L18 (TF-0517) — les RENVOIS CODÉS du vocabulaire d'un livrable. Motif fermé et volontairement
# étroit : ce sont les familles réellement employées par les livrables de la maison. Un jeton hors
# de cette liste n'est pas détecté, et c'est le prix du zéro faux positif — `E2` est un renvoi,
# `A4` est un format de papier, et seule la liste les sépare.
# `TF-nnnn` est VOLONTAIREMENT hors du motif : un identifiant de notre registre dans un texte
# rendu est de la plomberie interne, donc le domaine de L14 — l'y remettre ferait crier deux
# règles pour un seul défaut, et L18 signalerait les pages qui PARLENT du registre.
#
# ET `H1`, `C1`, `E1` N'Y SONT PAS NON PLUS, pour une raison mesurée : `H1` désigne un TITRE HTML
# bien plus souvent qu'une question numérotée. Le premier jet les devinait, et la règle a
# immédiatement fait échouer la page du registre du pilot sur la phrase « le premier replace ne
# matche rien … LE TITRE RESTE » — où `H1` est l'élément de titre. Un contrôle qui crie sur le
# vocabulaire du langage qu'il juge n'est pas tenable.
#
# Les familles GUESSABLES sont donc celles qui n'ont pas d'homonyme : `Q-…`, `RA-…`, `RD-…`,
# `ADR nnnn`. Les familles AMBIGUËS se DÉCLARENT, par `data-codes="E,C,H"` sur n'importe quel
# ancêtre — la page qui emploie un vocabulaire de renvois sait lequel, et le déclarer coûte un
# attribut. C'est la loi n° 4 : un référentiel qui dépend du document est une donnée du document.
#
# TF-1969 (RT-18, lot Produit-84 20261019e, 19/10/2026) — LE CODE DE RÈGLE ÉCRIT EN LETTRES PUIS
# CHIFFRES, SANS ESPACE (`ADR0501`, `OSP0901`, `GDE0202-R05`). Une page citait 22 codes de cette forme
# dans sa prose et ses cellules, sans une infobulle : `check_html` rendait PASS, parce que ni L18 (qui
# ne connaissait que `ADR nnnn` AVEC espace) ni L3 (d) (qui ne lit que des feuilles de texte en
# minuscules, jamais une phrase) ne reconnaissaient la forme — alors que l'humain avait répété la
# consigne quatre fois chez un autre produit. La forme est deux à cinq majuscules, trois à cinq
# chiffres, et un suffixe `-R05` facultatif. Les préfixes de NORMES et de FORMATS que le monde nomme
# ainsi (ISO27001, SHA256, HTTP404…) en sont exclus : ce ne sont pas des codes de règle du livrable.
# Un autre préfixe de ce genre se déclare par `data-code-glose` sur l'élément ou un ancêtre, comme
# pour toute occurrence que la page glose à sa façon.
#
# AVERTISSEMENT ET NON ÉCHEC, parce que la forme n'a pas d'homonyme exclu par construction : mesuré le
# 29/10/2026 sur 2 405 pages HTML de C:\dev (hors fixtures), 397 pages nouvellement accusées dont 310 de
# vrais codes de règle (ADR…, GDE…, OSP…) et 87 qui n'en citent aucun — un sentier de randonnée
# (`GR223`), des noms de fichier joints (`WRD0000`, `ATT00759`), une référence de courriel (`DEV20418`),
# des valeurs d'exemple (`AB1234`). Un échec bloquant sur ces pages obligerait à glosser un nom de
# sentier. Les trois formes historiques restent bloquantes.
PREFIXES_NORMES = ("ISO", "IEC", "RFC", "SHA", "TLS", "SSL", "SQL", "AES", "RSA", "HTTP", "UTF", "USB",
                   "WCAG", "IEEE", "DIN", "CVE", "CWE", "PCI", "HTML", "ECMA", "COVID", "ARIA", "NIST",
                   "HTTPS", "IPV", "DDR", "SATA", "PDF", "PNG", "JPEG", "JSON", "YAML", "EAN", "SIRET")
# TF-2920 (RA-3, lot Produit-86 20261127a, 28/11/2026) — QUATRE FORMES DE PLUS, qui n'ont pas d'homonyme dans
# un rapport de sécurité : l'identifiant à tiret (`EL-02`, `MO-01` : deux ou trois majuscules, un tiret, deux ou
# trois chiffres), le code CWE (`CWE-798`), le code OWASP Top 10 (`A07:2021`) et celui de l'OWASP API
# (`API2:2023`). Une page de rapport de pentest en citait 41 sans lien ni infobulle : `check_html` rendait PASS,
# parce que le motif fermé ne connaissait ni le tiret derrière deux lettres, ni le deux-points d'une
# année. L'identifiant à tiret exclut les préfixes de NORMES et de FORMATS de trois lettres au plus
# (`SHA-256`, `UTF-16`, `AES-256` : PREFIXES_NORMES), et seul `CWE-n` reste visé parmi eux. `T4` (une lettre
# et un chiffre) reste une famille AMBIGUË : elle se déclare par `data-codes="T"`, comme `E`, `C` et `H`.
PREFIXES_TIRET_NORMES = tuple(p for p in PREFIXES_NORMES if len(p) <= 3)
RE_RENVOI = re.compile(
    r"\b(?:Q-[A-Z]{1,3}\d{0,3}|R[AD]-\d{1,3}|ADR\s\d{4}"
    r"|(?!(?:" + "|".join(PREFIXES_TIRET_NORMES) + r")-)[A-Z]{2,3}-\d{2,3}"
    r"|CWE-\d{1,5}|A\d{2}:\d{4}|API\d{1,2}:\d{4})\b")
RE_CODE_REGLE = re.compile(
    r"\b(?!(?:" + "|".join(PREFIXES_NORMES) + r")\d)(?!(?:HS|RS|ES|PS)(?:256|384|512)\b)"
    r"[A-Z]{2,5}\d{3,5}(?:-[A-Z]{1,2}\d{1,3})?\b")

# L14 — la PLOMBERIE affichée : une convention de balisage interne qui traverse le rendu.
#
# Né d'un défaut livré (Produit-10, 14/08) : un rapport diffusé portait 71 occurrences de
# marqueurs `[c:ec-sources]` en clair dans ses phrases — « 85 [c:ec-sources] sources Veltis ».
# Il était PASS à check_html, PASS à render_page sur cinq largeurs, PASS à 24 contrôles
# d'interactions maison. Aucun oracle ne LISAIT le texte rendu ; l'humain l'a vu au premier
# coup d'œil, capture à l'appui.
#
# L11 couvrait déjà deux des sept motifs cités par le retour (`{{…}}`, `${…}`) — la preuve
# que l'axe était juste et le filet troué. L14 prend les autres, et ne redit pas L11.
#
# Deux niveaux, et la distinction n'est pas cosmétique :
#   FAIL — ce qui n'a JAMAIS de raison d'être lu : marqueur crocheté à préfixe court
#          (`[c:…]`, `[ref:…]`), substitution printf (`%s`, `%(nom)s`), « lorem ipsum » ;
#   WARN — `TODO` / `FIXME` / `XXX` / `HACK` : une page PEUT légitimement parler de tâches
#          (le registre TODO du pilot en est une). En faire un échec forcerait une exemption
#          sur une page honnête, et une exemption de routine ne se lit plus.
RE_GABARIT = re.compile(
    r"(?:^|[\s(«:;,>—–-])"
    r"(\[[a-zA-Z]{1,6}:[^\]\n]{1,48}\]|%\([\w-]{1,24}\)[sdifr]|%[sdifr]\b|lorem ipsum)",
    re.IGNORECASE)
RE_MARQUEUR_TRAVAIL = re.compile(
    r"(?:^|[\s(«:;,>])(TODO|FIXME|XXX|HACK)(?=$|[\s)»:;,.!?—–-])")

# En-têtes de colonne qui annoncent une valeur CALCULÉE : sans formule publiée, le
# lecteur doit croire sur parole la colonne qui classe tout le reste.
RE_TH_SCORE = re.compile(
    r"^\s*(score|note|indice|priorit[ée]|pond[ée]ration|classement|"
    r"criticit[ée]|s[ée]v[ée]rit[ée])\b", re.I)
# TF-1743 — l'indice de version d'un livrable : huit chiffres de date, une ou deux lettres de rang.
RE_INDICE_VERSION = re.compile(r"^\s*\d{8}[a-z]{1,2}\s*$")

# Valeurs opaques : empreinte hexadécimale, ou jeton codé en kebab-case à trois
# segments ou plus (`ia-assistee-validation-humaine`). Ni l'une ni l'autre ne se
# lit sans légende.
RE_EMPREINTE = re.compile(r"^[0-9a-f]{8,64}$")
RE_JETON = re.compile(r"^[a-z][a-z0-9]*(?:[-_][a-z0-9]+){2,}$")
# TF-0934 (08/09) — l'IDENTIFIANT TECHNIQUE D'UN OBJET DE SYSTEME SOURCE : un nom de table, de
# schéma ou de colonne, avec ou sans qualification par un point. Plus large que RE_JETON, qui
# exige trois segments en minuscules : `LOC.FAI_LOT_MOIS`, `DIM_BATIMENT`,
# `Base_Tenancy_Schedule.unit_key` n'en sont aucun, et ce sont eux qu'un lecteur ne peut pas
# deviner. Deux formes admises : qualifiée par un point, ou portant un séparateur `_`.
RE_OBJET_TECHNIQUE = re.compile(
    r"^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$"
    r"|^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+$")

# Classes de texte réservé au LECTEUR D'ÉCRAN (L3 bis étendue, RT-118) : ce texte n'est pas vu,
# donc une infobulle qui le répète n'est pas une redite de la page.
CL_LECTEUR_ECRAN_SEUL = {"sr", "sr-only", "visually-hidden", "visuallyhidden",
                         "screen-reader-text", "screen-reader-only", "assistive-text",
                         "visuellement-cache", "visuellement-masque", "masque-visuel",
                         "cache-visuel", "lecteur-ecran", "hors-ecran"}

# Mots qui ne désignent rien : un <summary> qui n'en contient QUE ceux-là promet une
# information sans dire laquelle. Les mots-outils sont ignorés avant le test — c'est
# le mot plein qui décide. « Afficher la dette » passe (« dette » désigne) ;
# « voir plus » échoue.
STOP_FR = {"le", "la", "les", "un", "une", "des", "de", "du", "d", "l", "au", "aux",
           "en", "et", "ou", "ce", "ces", "cet", "cette", "the", "a", "of", "to"}
MOTS_CREUX = {"détail", "détails", "detail", "details", "plus", "info", "infos",
              "information", "informations", "voir", "savoir", "ouvrir", "afficher",
              "développer", "developper", "déplier", "deplier", "suite", "more",
              "show", "expand", "ici", "cliquer", "clic", "here", "read", "lire",
              "complément", "complements", "compléments", "autres", "etc"}

# L12 — une énumération de données déguisée en phrase. « Informations — pages 7,
# étendue en mots 386-567 ; Inclus — pages 7, … » : trois segments « clé — valeur »
# séparés par des points-virgules ne sont plus de la prose, c'est un tableau qu'on
# refuse d'assumer. Le lecteur ne peut ni comparer, ni trier, ni repérer la valeur
# aberrante — et il ne sait pas ce qu'il devrait en conclure.
RE_SEGMENT = re.compile(r"^[^;]{3,}?\s[—–]\s[^;]{3,}$")

# L12 (virgules, TF-1621) — un élément d'énumération est un groupe NOMINAL court : quatre mots
# au plus, quarante caractères au plus. Le premier élément vit à la fin du premier segment
# (« Les domaines couverts sont la finance ») ; le dernier peut être lié par « et » ou « ou ».
SEUIL_ENUM_VIRGULES = 4
RE_FIN_PHRASE_L12 = re.compile(r"(?<=[.!?;:])\s+")
RE_DERNIER_LIE = re.compile(r"^\S+(?:\s+\S+){0,3}\s+(?:et|ou)\s+\S+(?:\s+\S+){0,3}$", re.I)

# L12 (cellules, TF-1665) — une cellule de tableau qui enchaîne DEUX faits ou plus par des
# points-virgules (« aucun contrôle ; et 9 commits servis en production ne sont jamais passés par
# env/dev »). Le seuil de la prose courante (plus de trois segments « clé — valeur ») ne voit pas
# une cellule : elle en a rarement trois, et ses faits ne sont pas des paires. Un segment compte
# s'il porte au moins deux mots ; une cellule chiffrée ou de code n'est pas une colonne de texte.
RE_SEGMENT_CELLULE = re.compile(r"[^\W\d_]{2,}.*\s+\S{2,}", re.S)

# L37 (TF-1664) — UN ÉCART DIT SON REMÈDE, LIGNE À LIGNE. Les valeurs de statut que le socle lit
# comme DÉFAVORABLES (texte de la cellule, accents et casse ignorés), et le vocabulaire d'un
# en-tête de colonne d'ACTION. Une page déclare d'autres valeurs défavorables par
# `data-statut-defavorable="Valeur A|Valeur B"` sur le tableau, ou marque une cellule par
# `data-statut-defavorable`.
STATUTS_DEFAVORABLES = ("ecart", "en ecart", "partiel", "partielle", "non conforme",
                        "non-conforme", "ko", "fail", "echec", "non tenu", "non tenue")
RE_TH_ACTION = re.compile(
    r"\b(actions?|r[ée]m[ée]diations?|rem[èe]des?|correctifs?|corrections?|[àa] faire|"
    r"prochaines? [ée]tapes?|plan d.action|recommandations?|lev[ée]e|mesures? correctives?)\b",
    re.I)


# L35 (TF-1384) — les points de coupure INTERDITS par la typographie française. L'espace jugée est
# l'espace ORDINAIRE (U+0020) : une insécable (U+00A0) ou une fine insécable (U+202F) tient la ligne.
BLOCS_TYPO = ("p", "li", "dd", "dt", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6",
              "figcaption", "caption", "blockquote", "summary", "label", "button")
RE_TYPO_FR = {
    "ponctuation": re.compile(r"(?<=[^\s\u00a0\u202f]) (?=[:;!?](?:[\s\u00a0\u202f]|$))"),
    "guillemets": re.compile(r"« | »"),
    "numero": re.compile(r"\b(?:chapitres?|points?|étapes?|lots?|phases?|parties?|annexes?|"
                         r"sections?|versions?|articles?|pages?|tomes?|niveaux?|paliers?|"
                         r"vagues?|sprints?|semaines?) \d+\b", re.I),
    "mois": re.compile(r"\b(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|"
                       r"septembre|octobre|novembre|décembre|decembre) \d{4}\b", re.I),
}
LIBELLES_TYPO_FR = {
    "ponctuation": "devant une ponctuation haute",
    "guillemets": "à l'intérieur de guillemets",
    "numero": "entre un nom et son numéro",
    "mois": "entre un mois et son année",
}

# L36 (TF-1283) — les marqueurs d'un sujet EN COURS DE GOUVERNANCE, lus sur le texte visible. Ils
# disent l'ÉTAT d'un arbitrage (ce qui n'est pas encore décidé), jamais la DESTINATION d'une
# escalade : « faire trancher par la Design Authority » n'en est pas un.
RE_CONTENU_AUTEUR = re.compile(
    r"en cours d['’]arbitrage|(?:pas|non) (?:encore )?tranch[ée]e?s?\b|s[ée]ances? (?:à|a) planifier|"
    r"verdicts? non vers[ée]s?|non arr[êe]t[ée]e?s?\b|propos[ée]e?s?,? (?:mais )?pas (?:encore )?arr[êe]t[ée]e?s?|"
    r"candidate? (?:à|a) l['’][ée]l[ée]vation|en cours de versement|relev[ée]e?s?,? non d[ée]cid[ée]e?s?",
    re.I)


def _langue_francaise(a) -> bool:
    """La page se déclare en français (`lang` absent : le socle est en français)."""
    for n in a.racine.descendants():
        if n.tag == "html":
            return (n.att("lang") or "fr").strip().lower().startswith("fr")
    return True


def _element_court(seg: str) -> bool:
    s = seg.strip().rstrip(".!?;:")
    return bool(s) and len(s) <= 40 and len(s.split()) <= 4


def _enumeration_virgules(phrase: str) -> int:
    """Le plus grand nombre d'éléments d'une énumération par virgules dans une phrase."""
    segs = re.split(r"(?<!\d),|,(?!\d)", phrase)   # « 9,7 » est un nombre décimal, pas une virgule d'énumération
    meilleur = 0
    for i in range(len(segs) - 1):
        n, j = 1, i + 1                     # segs[i] porte le premier élément à sa fin
        while j < len(segs):
            if RE_DERNIER_LIE.match(segs[j].strip().rstrip(".!?;:")):
                n += 2                      # « c et d » : deux éléments, et la fin de l'énumération
                break
            if not _element_court(segs[j]):
                break
            n += 1
            j += 1
        meilleur = max(meilleur, n)
    return meilleur


# L12 (codes, TF-3219, RA-242, lot digit-ai-marketing 20261214e, 14/12/2026) — UNE SUITE DE CODES EN PROSE.
#
# LE FAIT. Une phrase d'un guide énumérait douze codes d'exercice à la suite (« vos 12 exercices : G4, G17,
# G6, G18, G19, G1, G11, G13, G21, G22, G15 et G20 »), dans cinq onglets. Le porteur : « Comment est-ce qu'on
# peut imaginer qu'une énumération de codes successifs peut être considérée comme lisible ? Et pourquoi ce
# n'est pas en liste ? ». Les deux volets de L12 qui jugent la prose ne la voyaient pas : « virgules » ne lit
# que `p`, `li` et `dd` (une phrase dans un `div` ou un `span` lui échappait) et ne dit pas le remède d'une
# suite de codes (« une liste à puces » : un code seul ne dit rien, il lui faut son titre) ; « cellules » ne lit
# que les cellules.
#
# CE QU'EST UN CODE. La définition de L18 (`RE_CODE_REGLE`) exige trois chiffres au moins : `G4` lui échappe.
# Ici, un code est un groupe de une à cinq majuscules et de un à cinq chiffres (`G4`, `G17`, `ADR0501`), le
# tiret facultatif (`EL-02`), un suffixe `-R05` facultatif — la forme que le retour décrit, « lettres puis
# chiffres ». Les préfixes de NORMES et de FORMATS de L18 en sont exclus (`SHA256`, `ISO27001`, `HTTP404`).
# Une suite se lit entre codes séparés par une virgule, un point-virgule, « et » ou « ou ».
#
# SEUIL : quatre codes à la suite, celui du retour (« 4 codes ou plus ») ; AVERTISSEMENT, comme les autres
# volets de L12 (D-70 (b) : règle neuve, bruit mesuré avant toute bascule). Une suite de numéros qui se
# suivent d'un même préfixe (`Q1, Q2, Q3 et Q4`) est un intervalle, que « de Q1 à Q4 » dit mieux : elle n'est
# pas une énumération de choses distinctes, et n'est pas accusée. Une cellule de tableau reste jugée par
# L12 (cellules) ; une zone citée (`data-cite`), un bloc `pre` ou une balise de citation seule ne sont pas jugés.
SEUIL_SUITE_CODES = 4
_CODE_EN_SUITE = (r"(?<![\w-])(?!(?:" + "|".join(PREFIXES_NORMES) + r")-?\d)"
                  r"[A-Z]{1,5}-?\d{1,5}(?:-[A-Z]{1,2}\d{1,3})?(?![\w-])")
_SEPARATEUR_DE_CODES = r"(?:\s*[,;]\s*(?:(?:et|ou)\s+)?|\s+(?:et|ou)\s+)"
RE_CODE_EN_SUITE = re.compile(_CODE_EN_SUITE)
RE_SUITE_DE_CODES = re.compile(_CODE_EN_SUITE + r"(?:" + _SEPARATEUR_DE_CODES + _CODE_EN_SUITE + r")+")
RE_CODE_SIMPLE = re.compile(r"^([A-Z]{1,5}-?)(\d{1,5})$")
# Les éléments qui ouvrent un flux de texte propre : le texte d'un bloc ne se lit pas à travers un autre bloc.
BLOCS_DE_FLUX = {"p", "li", "dd", "dt", "div", "td", "th", "tr", "table", "thead", "tbody", "tfoot", "caption",
                 "ul", "ol", "dl", "section", "article", "aside", "header", "footer", "nav", "main",
                 "blockquote", "figure", "figcaption", "details", "summary", "form", "fieldset", "pre",
                 "h1", "h2", "h3", "h4", "h5", "h6", "body", "html", "address", "hr", "br", "[racine]"}


def _intervalle_de_numeros(codes) -> bool:
    """Vrai quand les codes sont un même préfixe suivi de numéros qui se suivent (`Q1, Q2, Q3, Q4`)."""
    lus = [RE_CODE_SIMPLE.match(c) for c in codes]
    if not all(lus) or len({m.group(1) for m in lus}) != 1:
        return False
    nombres = [int(m.group(2)) for m in lus]
    return all(b - a == 1 for a, b in zip(nombres, nombres[1:]))


def _suites_de_codes(texte: str) -> list:
    """Les suites d'au moins `SEUIL_SUITE_CODES` codes d'un texte, en couples (nombre de codes, extrait),
    intervalles de numéros exceptés."""
    out = []
    for m in RE_SUITE_DE_CODES.finditer(texte):
        codes = RE_CODE_EN_SUITE.findall(m.group(0))
        if len(codes) >= SEUIL_SUITE_CODES and not _intervalle_de_numeros(codes):
            out.append((len(codes), m.group(0)))
    return out


def _texte_du_flux(n) -> str:
    """Le texte propre d'un bloc, sans celui des blocs qu'il contient : un bloc voisin coupe la lecture."""
    out = []
    for e in n.enfants:
        if isinstance(e, str):
            out.append(e)
        elif e.tag in ("script", "style", "template"):
            continue
        elif e.tag in BLOCS_DE_FLUX:
            out.append(" | ")
        else:
            out.append(_texte_du_flux(e))
    return re.sub(r"\s+", " ", "".join(out)).strip()


# L41 (TF-3218, RA-241, lot digit-ai-marketing 20261214e, 14/12/2026) — UN LIEN PORTE UNE INFOBULLE.
#
# LE FAIT. Un guide de 265 liens `<a href>` n'en portait aucun avec un attribut `title`, et le composant
# `infobulle.js` du socle n'était pas posé : check_html, render_page et 17 oracles de design rendaient PASS.
# Le porteur : « Pourquoi est-ce qu'il n'y a pas de tooltip sur les liens ? ça aussi ça a déjà été remonté
# plein de fois ». Le socle jugeait l'infobulle quand elle existe (L3, L3 bis : lisible, complémentaire) et
# l'ancre interne muette (L8), jamais l'absence d'infobulle sur un lien.
#
# CE QUI COMPTE COMME INFOBULLE. Un `title` non vide, ou un `aria-describedby` qui désigne un élément de la
# page portant du texte (une description qui ne résout pas n'est pas une trace, comme L24). Le composant ne
# pose aucun marqueur par lien : il LIT le `title` de la cible et le rend en puces (`assets/infobulle.js`),
# retire le `title` le temps de l'affichage et le restitue ; il pose `data-ib-ready` sur la seule racine
# qu'il écoute. Sa présence dans la page n'est donc pas une infobulle, et le message dit si le composant est
# posé (`DigitAIInfobulle` dans la page) sans en faire une dispense.
#
# CE QUI N'EST PAS COMPTÉ (« à considérer », la consigne). (1) Les liens d'un `nav`, d'une barre d'onglets
# ou d'un menu (`role` navigation, tablist, tab, menu, menubar) : leur libellé est la destination, et L25,
# L6 et L8 les jugent. (2) Les liens d'évitement (`skip`, « aller au contenu »). (3) Un lien dont le texte
# est l'adresse elle-même (`https://exemple.fr/a` affiché `exemple.fr/a`, `mailto:` et `tel:` compris) : une
# infobulle ne pourrait que la répéter, ce que L3 bis refuse. (4) `href` vide ou `#` (L8 les juge), un lien
# `aria-hidden`, le contenu d'un `template`. Les ancres internes HORS navigation SONT comptées : un renvoi
# vers un exercice ou une section est le cas où l'infobulle porte le titre de la cible, et le message dit
# combien de ces liens sont des ancres.
#
# SÉVÉRITÉ : AVERTISSEMENT, comme les règles neuves de L12 et de L35 (D-70 (b)). Une règle bloquante qui
# compte tout lien rougirait d'un coup toute page du parc qui porte un lien sans `title` — le gabarit, les
# exemples et la plupart des fixtures du socle en portent — et la recette du socle y verrait des centaines
# de rouges sans rapport avec leur objet. Le bruit est mesuré au rapport de TF-3218 ; la bascule en échec est
# une décision à prendre sur cette mesure, pas ici.
ROLES_DE_NAVIGATION = {"navigation", "tablist", "tab", "menu", "menubar", "menuitem"}
RE_LIEN_D_EVITEMENT = re.compile(r"\b(?:skip|evitement|[ée]vitement)\b|^(?:aller|passer|acc[ée]der)\s.*\bcontenu\b", re.I)


def _adresse_nue(s: str) -> str:
    """Une adresse sans schéma, sans `mailto:`, `tel:` ni `www.`, sans barre finale, en minuscules."""
    s = re.sub(r"^(?:https?:)?//", "", s.strip().lower())
    s = re.sub(r"^(?:mailto:|tel:)", "", s)
    return re.sub(r"^www\.", "", s).rstrip("/")


def _lien_hors_l41(lien, href: str) -> bool:
    """Vrai quand L41 ne juge pas ce lien (voir plus haut les quatre familles)."""
    if (lien.att("aria-hidden") or "").strip().lower() == "true" or lien.att("data-nav") is not None:
        return True
    for n in [lien, *lien.ancetres()]:
        if n.tag in ("nav", "template") or (n.att("role") or "").strip().lower() in ROLES_DE_NAVIGATION:
            return True
    texte = lien.texte_propre()
    if href.startswith("#") and (RE_LIEN_D_EVITEMENT.search(texte)
                                 or any(RE_LIEN_D_EVITEMENT.search(c) for c in lien.classes())):
        return True
    return bool(texte) and _adresse_nue(texte) == _adresse_nue(href)


# L9(c) — volume minimal qu'un dépliant doit cacher pour mériter un clic.
SEUIL_DEPLIANT = 200


def _depliant_de_controles(det):
    """TF-2903 — vrai quand le `details` porte un groupe de contrôles de formulaire : un `fieldset`, ou au
    moins deux `input` de type checkbox ou radio. Un seul contrôle isolé ne fait pas un groupe."""
    cases = 0
    for n in det.descendants():
        if n.tag == "fieldset":
            return True
        if n.tag == "input" and (n.att("type") or "").strip().lower() in ("checkbox", "radio"):
            cases += 1
    return cases >= 2


# ---------------------------------------------------------------------------
# Arbre léger. La conformité de lisibilité se décide sur la structure, pas sur
# des expressions régulières appliquées au texte brut : une ancre morte ou un
# tooltip vide ne se voient pas autrement.
# ---------------------------------------------------------------------------
class Noeud:
    __slots__ = ("tag", "attrs", "enfants", "parent")

    def __init__(self, tag, attrs=None, parent=None):
        self.tag = tag
        self.attrs = attrs or {}
        self.enfants = []      # str (texte) ou Noeud
        self.parent = parent

    # -- accès -------------------------------------------------------------
    def att(self, nom):
        return self.attrs.get(nom)

    def classes(self):
        return set((self.attrs.get("class") or "").split())

    def texte(self):
        out = []
        for e in self.enfants:
            if isinstance(e, str):
                out.append(e)
            elif e.tag not in ("script", "style"):
                out.append(e.texte())
        return "".join(out)

    def texte_propre(self):
        return re.sub(r"\s+", " ", self.texte()).strip()

    def descendants(self):
        for e in self.enfants:
            if isinstance(e, Noeud):
                yield e
                yield from e.descendants()

    def ancetres(self):
        n = self.parent
        while n is not None:
            yield n
            n = n.parent

    def chemin(self):
        """Repère lisible pour le message d'échec."""
        bits = []
        n = self
        while n is not None and n.tag != "[racine]":
            b = n.tag
            if n.attrs.get("id"):
                b += "#" + n.attrs["id"]
            elif n.classes():
                b += "." + sorted(n.classes())[0]
            bits.append(b)
            n = n.parent
        # Les 4 premiers en partant de l'ELEMENT, pas de la racine : `html > body >
        # main > p` ne situe rien, `section#synthese > p > span.bl-n` situe.
        return " > ".join(reversed(bits[:4]))


class Arbre(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.racine = Noeud("[racine]")
        self.courant = self.racine
        self.textes = []        # (texte, noeud porteur)
        self.styles = []

    def handle_starttag(self, tag, attrs):
        n = Noeud(tag, {k: (v if v is not None else "") for k, v in attrs}, self.courant)
        self.courant.enfants.append(n)
        if tag not in VIDES:
            self.courant = n

    def handle_startendtag(self, tag, attrs):
        n = Noeud(tag, {k: (v if v is not None else "") for k, v in attrs}, self.courant)
        self.courant.enfants.append(n)

    def handle_endtag(self, tag):
        n = self.courant
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.courant = n.parent

    def handle_data(self, data):
        self.courant.enfants.append(data)
        if self.courant.tag == "style":
            self.styles.append(data)
        elif self.courant.tag != "script":
            self.textes.append((data, self.courant))


def construire(html: str) -> Arbre:
    a = Arbre()
    a.feed(html)
    a.close()
    return a


def index_ids(a: Arbre) -> dict:
    return {n.attrs["id"]: n for n in a.racine.descendants() if n.attrs.get("id")}


# TF-1371 (24/09/2026, lot Produit-68 20260924a, RG-10) — LE CONTENEUR PRINCIPAL SE REPÈRE PAR SA
# POSITION, JAMAIS PAR SON NOM. Un conteneur nommé `.app`, plafonné à 1 280 px, occupait 67 % d'une
# fenêtre de 1 920 px et 33 % d'une fenêtre de 3 840 — sous le plancher de 75 % de la règle E4 — et
# L2 rendait PASS : sa liste de six sélecteurs nommés (`body`, `main`, `.wrap`, `.container`,
# `.page`, `#page`) ne le voyait pas. Un prochain renommage aurait reproduit le même trou.
HORS_FLUX_PRINCIPAL = ("script", "style", "noscript", "link", "meta", "header", "nav", "footer", "aside")


def conteneur_principal(a: Arbre):
    """Le conteneur principal d'une page, repéré par sa POSITION dans l'arbre — jamais par un nom
    de balise ou de classe convenu d'avance.

    Priorité à la balise sémantique `<main>` si la page en porte une. Sinon, parmi les enfants
    ÉLÉMENTS directs de `<body>` hors landmarks et plomberie (`HORS_FLUX_PRINCIPAL`), le plus
    grand bloc du flux vertical — celui qui porte le plus de descendants, approximation de « ce
    que la page contient réellement » quand rien ne le nomme. Rend `None` sur un fragment sans
    `<body>` ni enfant retenu : L2 reste alors muet sur ce point précis plutôt que de deviner.
    """
    body = next((n for n in a.racine.descendants() if n.tag == "body"), None)
    if body is None:
        return None
    main = next((n for n in body.descendants() if n.tag == "main"), None)
    if main is not None:
        return main
    candidats = [e for e in body.enfants if isinstance(e, Noeud) and e.tag not in HORS_FLUX_PRINCIPAL]
    if not candidats:
        return None
    return max(candidats, key=lambda n: sum(1 for _ in n.descendants()))


# ---------------------------------------------------------------------------
# CSS — découpage en (sélecteur, déclarations). Suffisant pour L2 et L5 : on ne
# cherche pas à comprendre la cascade, seulement à trouver une déclaration
# fautive là où elle est écrite.
# ---------------------------------------------------------------------------
def regles_css(styles, avec_contexte=False):
    """Aplatit la feuille en couples (selecteur, declarations).

    LE CONTEXTE D'AT-RULE ETAIT PERDU, ET CA A COUTE DOUZE FAUX BLOQUANTS (TF-0554, 24/08). Cette
    fonction jetait toute at-rule : un selecteur ecrit DANS un `@media` se retrouvait juge comme
    s'il s'appliquait partout. Mesure : huit livrables PASS le 19/08 rendaient douze FAIL le 24/08
    sans qu'un octet ait bouge, tous sur des cellules de tableau stylees UNIQUEMENT sous la media
    query du repli en cartes — c'est-a-dire la ou le socle lui-meme l'EXIGE. Un oracle qui juge un
    selecteur sans savoir sous quelle condition il vit condamne ce que la charte prescrit.

    `avec_contexte=True` rend des triplets (selecteur, declarations, contexte), le contexte etant le
    texte des at-rules englobantes ou une chaine vide. La forme a deux elements reste le defaut : les
    autres regles n'en ont pas besoin, et changer leur contrat pour une seule aurait ete un risque
    sans gain.
    """
    css = "\n".join(styles)
    css = re.sub(r"/\*.*?\*/", " ", css, flags=re.S)
    out = []
    pile = []          # at-rules ouvertes, tenues par comptage d'accolades
    i = 0
    while True:
        j = css.find("{", i)
        if j < 0:
            break
        tete = css[i:j].strip()
        if tete.startswith("@"):
            # At-rule A BLOCS : ses enfants sont des regles. On empile son texte et on entre dedans.
            pile.append(tete)
            i = j + 1
            continue
        k = css.find("}", j)
        if k < 0:
            break
        d = {}
        for morceau in css[j + 1:k].split(";"):
            if ":" in morceau:
                cle, val = morceau.split(":", 1)
                d[cle.strip().lower()] = val.strip().lower()
        if tete:
            contexte = " ".join(pile).lower()
            out.append((tete.lower(), d, contexte) if avec_contexte else (tete.lower(), d))
        i = k + 1
        # Une accolade fermante qui suit sans selecteur ferme l'at-rule la plus recente.
        while pile:
            m = re.match(r"\s*\}", css[i:])
            if not m:
                break
            pile.pop()
            i += m.end()
    return out


def _px(v):
    m = re.match(r"^(-?\d+(?:\.\d+)?)px$", (v or "").strip())
    return float(m.group(1)) if m else None


def _horizontaux(shorthand):
    """Composantes gauche/droite d'un raccourci padding/margin."""
    lots = (shorthand or "").split()
    if not lots:
        return []
    if len(lots) == 1:
        return [lots[0]]
    if len(lots) in (2, 3):
        return [lots[1]]
    return [lots[1], lots[3]]


def _non_nul(v):
    v = (v or "").strip()
    if not v or v in ("0", "auto", "inherit", "initial", "unset"):
        return False
    return not re.match(r"^0(?:px|em|rem|%|ch)?$", v)


# ---------------------------------------------------------------------------
# A4 — le titre porte marque, objet et indice de version (BEST-PRACTICES A4, motif
# « {Marque} — {Objet} · {Client} — {version} », repère F2 « Client-A — … — V20260715a »).
#
# Né d'un défaut livré (lot Produit-01, 17/08) : un rapport d'audit remis à un client
# s'intitulait, à la forme près, « Écarts Cartavia V1 » — ni marque, ni indice DATÉ. Le nom du
# produit est INVENTÉ ici, comme dans toutes les fixtures : ce qui se rejoue est la FORME du
# titre fautif, jamais le nom d'un client. Le titre est la seule
# métadonnée qui suit le fichier partout (onglet, favori, pied d'impression, pièce jointe
# d'un courriel) : sans marque le lecteur ne sait pas d'où vient le document, sans date
# deux révisions du même jour portent le même nom à l'écran.
#
# Deux conditions mesurables, dans cet ordre de lecture :
#   · la forme SEGMENTÉE du motif (au moins un séparateur entouré d'espaces) — c'est ce
#     qui sépare la marque de l'objet ; la marque elle-même ne se vérifie pas sans
#     registre de marques, et un tel registre serait une fausse précision (écart assumé) ;
#   · un indice de version DATÉ, au nommage du socle (`{YYYYMMDD}{a,b,c…}`), en ISO ou en
#     date longue française. « V1 » n'en est pas un : c'est précisément ce que portait le
#     livrable fautif.
RE_A4_SEGMENTS = re.compile(r"\s[—–·|-]\s")
RE_A4_VERSION = re.compile(
    r"\bv?\d{8}[a-z]?\b"                                  # 20260817a · V20260715a
    r"|\b\d{4}-\d{2}-\d{2}\b"                             # 2026-08-17
    r"|\b\d{1,2}\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|"
    r"septembre|octobre|novembre|d[ée]cembre)\s+\d{4}\b",  # 17 août 2026
    re.I)

# A2/G2 — favicon SVG en `data:` URI (BEST-PRACTICES A2, systématisé G2 le 13/08 au titre
# de la loi transverse n°3). Zéro requête, net en PDF, et un onglet identifiable parmi
# vingt. Le `rel` se lit par JETONS : « apple-touch-icon » contient le mot « icon » sans
# être le favicon du document.
RE_A2_LINK = re.compile(r"<link\b[^>]*>", re.I)
RE_A2_REL = re.compile(r'\brel\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', re.I)
RE_A2_HREF = re.compile(r'\bhref\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))', re.I)


def _val(m):
    """Valeur d'attribut, quel que soit le guillemetage (ou son absence)."""
    return next((g for g in m.groups() if g is not None), "") if m else ""


RE_COMMENTAIRE_HTML = re.compile(r"<!--.*?-->", re.S)
RE_COMMENTAIRE_CSS = re.compile(r"/\*.*?\*/", re.S)


def _sans_commentaires(html: str) -> str:
    """HTML privé de ses commentaires — un commentaire n'est ni du balisage ni du CSS.

    Pas une précaution de principe : les trois règles ajoutées le 17/08 se sont chacune
    trompée sur un commentaire au premier essai, et toujours sur un texte du socle qui
    DOCUMENTE la règle. Le gabarit écrit « initialisation AVANT le <style> » : l'extraction
    naïve des blocs `<style>` ouvrait son bloc dans le commentaire et y lisait le mot
    « prefers-color-scheme » que le socle cite pour dire qu'il est RETIRÉ. La fixture rouge
    du fragment écrit « le service fournit <html>, … et <body> » : A1 la croyait complète.
    La fixture A2 écrit « la présence d'un <link rel="icon"> ne suffit pas » : A2 y voyait
    un favicon. Un contrôle qui accuse — ou innocente — sur un commentaire condamne le
    socle à ne plus expliquer ses propres règles.
    """
    return RE_COMMENTAIRE_HTML.sub(" ", html)


# ---------------------------------------------------------------------------
# TF-2791 (factory-digit-ai-fr, 16/11/2026) — UN <h1> QUI N'EST PAS AFFICHÉ NE COMPTE PAS.
#
# LE FAIT. Une maquette à deux écrans dans un seul fichier porte un <h1> par écran, et un seul écran est affiché à la fois : l'autre
# est masqué (`hidden`, `display: none`). A3 comptait les balises du fichier et refusait « 2 balises <h1> » sur une page dont le
# rendu en montre une : deux refus résiduels sur une maquette conforme au rendu, le 16/11/2026. Le contrôle jugeait la forme du
# fichier, pas ce que le lecteur voit — le défaut que TF-0174 avait déjà corrigé pour les <h1> des gabarits JS.
#
# CE QUI SE LIT SANS NAVIGATEUR, et rien de plus : un <h1> est écarté quand lui ou un ancêtre porte `hidden`, un `style` en
# ligne `display: none`, ou qu'il est dans un <template> ou un <dialog> sans `open` ; ou quand une règle de la feuille (hors at-rule)
# à sélecteur SIMPLE (balise, classes, identifiant, attributs, sans combinateur ni pseudo-classe) le met en `display: none`, sans
# qu'une règle d'affichage de spécificité au moins égale le rende. Un sélecteur qu'on ne sait pas évaluer ne masque rien : la
# page garde alors le compte d'avant. Le compte ne baisse jamais en dessous de ce que le fichier contient quand rien n'est masqué.
RE_SEL_SIMPLE = re.compile(r"^(?:[a-z][\w-]*)?(?:\.[\w-]+|#[\w-]+|\[[^\]]+\])*$", re.I)
RE_SEL_ATTR = re.compile(r"\[\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(\"[^\"]*\"|'[^']*'|[^\]\s]+))?\s*\]")


def _selecteur_simple_matche(n, sel):
    """Vrai/Faux si le noeud `n` correspond au sélecteur SIMPLE `sel` ; None si `sel` n'est pas évaluable ici."""
    sel = sel.strip()
    if not sel or not RE_SEL_SIMPLE.match(sel):
        return None
    sans_attr = RE_SEL_ATTR.sub("", sel)
    mt = re.match(r"^([a-zA-Z][\w-]*)", sans_attr)
    if mt and n.tag != mt.group(1).lower():
        return False
    if any(c not in n.classes() for c in re.findall(r"\.([\w-]+)", sans_attr)):
        return False
    if any(n.attrs.get("id") != i for i in re.findall(r"#([\w-]+)", sans_attr)):
        return False
    for m in RE_SEL_ATTR.finditer(sel):
        brut = n.attrs.get(m.group(1).lower())
        if brut is None:
            return False
        op, val = m.group(2), (m.group(3) or "").strip("\"'")
        if op is None:
            continue
        ok = {"=": brut == val, "~=": val in brut.split(), "|=": brut == val or brut.startswith(val + "-"),
              "^=": bool(val) and brut.startswith(val), "$=": bool(val) and brut.endswith(val),
              "*=": bool(val) and val in brut}.get(op, False)
        if not ok:
            return False
    return True


def _specificite_simple(sel):
    sans_attr = RE_SEL_ATTR.sub("", sel)
    return (len(re.findall(r"#[\w-]+", sans_attr)),
            len(re.findall(r"\.[\w-]+", sans_attr)) + len(RE_SEL_ATTR.findall(sel)),
            1 if re.match(r"^[a-zA-Z]", sel.strip()) else 0)


def _masque_a_la_lecture(n, regles):
    """Le noeud `n` est-il masqué, lui ou un ancêtre, de façon que la lecture du fichier établit ? `regles` : (sélecteur, déclarations)
    hors at-rule, issues de `regles_css`."""
    for x in [n, *n.ancetres()]:
        if x.tag in ("template",) or (x.tag == "dialog" and "open" not in x.attrs):
            return True
        if "hidden" in x.attrs:
            return True
        inline = (x.attrs.get("style") or "").lower()
        m = re.search(r"display\s*:\s*([\w-]+)", inline)
        if m:
            if m.group(1) == "none":
                return True
            continue                      # un `display` en ligne l'emporte sur toute règle de la feuille
        masquants, affichants = [], []
        for sel, decl in regles:
            for morceau in sel.split(","):
                d = decl.get("display")
                if d is None or _selecteur_simple_matche(x, morceau) is not True:
                    continue
                (masquants if d.split()[0] == "none" else affichants).append(_specificite_simple(morceau.strip()))
        if masquants and not any(a >= min(masquants) for a in affichants):
            return True
    return False


def h1_affiches(html: str):
    """(total, affichés) : les <h1> du balisage hors scripts, et ceux qu'aucun masquage lisible dans le fichier ne retire (TF-2791)."""
    arbre = construire(html)
    regles = [(s, d) for s, d, ctx in regles_css(arbre.styles, avec_contexte=True) if not ctx]
    h1 = [x for x in arbre.racine.descendants() if x.tag == "h1" and not any(a.tag == "script" for a in x.ancetres())]
    return len(h1), sum(1 for x in h1 if not _masque_a_la_lecture(x, regles))


# ---------------------------------------------------------------------------
# CHARTE — contrôles historiques, inchangés dans leur sévérité.
# ---------------------------------------------------------------------------
def check_charte(html: str):
    fails, warns = [], []
    low = html.lower()
    # Vue « balisage réel » (commentaires retirés) : les contrôles de PRÉSENCE d'une balise
    # s'y jugent, sinon un commentaire qui cite la balise attendue innocente la page.
    low_net = _sans_commentaires(html).lower()
    net = _sans_commentaires(html)

    if "<!doctype html>" not in low:
        fails.append("A1 DOCTYPE html manquant.")

    # A1 (suite) — TF-0303 (lot Produit-01, 17/08) : un HTML écrit pour une publication
    # HÉBERGÉE n'est pas auto-portant. L'hôte fournit <html>, <head> et <body> AU MOMENT
    # de la publication ; le fichier écrit sur disque, celui qui part en pièce jointe et
    # qui reste dans les dossiers, n'en a AUCUN. Constaté sur pièces : un rapport d'audit
    # remis à un client, sans doctype ni head — donc sans langue déclarée, sans encodage
    # et sans viewport d'un seul coup. A1 est la règle qui PORTE les trois autres : les
    # contrôles A3 ne peuvent même pas s'appliquer à un fragment.
    for balise in ("html", "head", "body"):
        if not re.search(rf"<{balise}[\s>]", low_net):
            fails.append(
                f"A1 <{balise}> absent — ce fichier est un FRAGMENT, pas un livrable "
                "auto-portant : si un service d'hébergement fournit le squelette à la "
                "publication, le fichier livré, lui, ne l'a pas (A1, cas Produit-01 du "
                "17/08).")

    # TF-0241 (15/08) : un livrable non francophone ASSUMÉ déclare sa langue — le mur
    # « lang="fr" ou rien » bloquait les kits bilingues (constaté sur AuditCore en).
    # fr reste le défaut Digit-AI : toute autre langue passe en avertissement, jamais
    # en silence ; l'absence de déclaration reste un échec.
    # TF-1884 (19/10/2026) : la langue déclarée se lit sous ses trois écritures HTML (guillemets
    # doubles, apostrophes, valeur nue) et se juge BIEN FORMÉE (BCP 47) au lieu d'être limitée à
    # deux lettres entre guillemets doubles : « fil », « es-419 » ou `lang='es'` étaient refusés
    # comme « absents » sur une page qui déclarait sa langue.
    lang_declaree = langue_declaree(_sans_commentaires(html))
    if not lang_declaree:
        fails.append('A3 attribut lang absent ou vide sur <html> (défaut Digit-AI : lang="fr" ; '
                     'une page rédigée dans une autre langue déclare la sienne, par exemple '
                     'lang="es" — jamais "fr" pour la faire passer, la lecture d\'écran '
                     'prononcerait le texte dans la mauvaise langue, WCAG 3.1.1).')
    elif not RE_BCP47.match(lang_declaree.lower()):
        fails.append(f'A3 attribut lang="{lang_declaree}" invalide sur <html> : ce n\'est pas une '
                     'étiquette de langue BCP 47 bien formée (exemples : "fr", "fr-FR", "es", '
                     '"pt-BR", "zh-Hans", "es-419").')
    elif lang_declaree.lower() != "fr" and not lang_declaree.lower().startswith("fr-"):
        warns.append(f'lang="{lang_declaree}" déclaré — accepté (TF-0241, livrable non '
                     'francophone assumé) ; le défaut Digit-AI reste "fr".')

    m_charset = re.search(r'<meta[^>]*charset', low)
    m_title = re.search(r"<title[ >]", low)
    if not m_charset:
        fails.append("A3 <meta charset> absent.")
    elif m_title and m_charset.start() > m_title.start():
        fails.append("A3 <meta charset> doit précéder <title> (priorité d'encodage).")

    # A3 (suite) — TF-0303 : la déclaration d'encodage doit tomber dans les 1024 PREMIERS
    # OCTETS, seuil de la spécification HTML : au-delà, l'analyseur a déjà commencé à
    # deviner. Sur un rapport rédigé en français, deviner signifie « é » rendu « Ã© » —
    # et le lecteur croit à un document abîmé. La mesure est en octets de l'encodage
    # réel, pas en caractères : un long commentaire accentué consomme deux fois plus vite.
    # Le gabarit du socle lui-même tombait à 1613 (le commentaire S-G1 et son script
    # d'initialisation passaient AVANT le charset) — la règle a trouvé son premier défaut
    # dans sa propre référence.
    if m_charset:
        m_charset_h = re.search(r"<meta[^>]*charset", html, re.I)
        debut = m_charset_h.start() if m_charset_h else m_charset.start()
        octets = len(html[:debut].encode("utf-8"))
        if octets >= 1024:
            fails.append(
                f"A3 <meta charset> déclaré au {octets}e octet — la spécification exige "
                "les 1024 premiers : au-delà, le navigateur a déjà commencé à deviner "
                "l'encodage. Placer charset PUIS viewport en toute première position du "
                "<head>, avant tout commentaire et tout script d'initialisation.")

    if not re.search(r'<meta[^>]*name\s*=\s*"viewport"', low):
        fails.append("A3 <meta viewport> absent.")

    # TF-0174 (13/08) : les <h1> des GABARITS JS (template literals dans <script>) ne sont
    # jamais au DOM — le navigateur lit un script comme du texte brut. Les blocs script
    # sont retirés avant comptage (lecture navigateur, même technique qu'A1-bis) ; faux
    # positif constaté : 7 h1 comptés sur une maquette SPA qui n'en affiche qu'un.
    hors_scripts = re.sub(r"<script\b[^>]*>.*?</script", "", low, flags=re.S)
    h1_count = len(re.findall(r"<h1[ >]", hors_scripts))
    # TF-2791 : un <h1> d'un écran masqué (`hidden`, `display: none`, <template>…) ne compte pas, comme celui d'un gabarit JS (TF-0174).
    # Le compte du fichier ne baisse que de ce que la lecture établit comme masqué ; sans masquage lisible, il reste celui d'avant.
    h1_masques = 0
    if h1_count > 1:
        h1_total_arbre, h1_affiches_arbre = h1_affiches(html)
        h1_masques = h1_total_arbre - h1_affiches_arbre
    h1_visibles = h1_count - h1_masques
    if h1_count == 0:
        fails.append("Aucun <h1> (un titre principal unique est requis).")
    elif h1_visibles > 1:
        if h1_masques:
            fails.append(f"{h1_visibles} balises <h1> affichées ({h1_masques} autre(s) masquée(s) ne comptent pas) — il en faut exactement une."
                         " Une maquette à plusieurs écrans masque les écrans inactifs par l'attribut `hidden`.")
        else:
            fails.append(f"{h1_count} balises <h1> — il en faut exactement une. Une maquette à plusieurs écrans dans un seul fichier "
                         "masque les écrans inactifs par l'attribut `hidden` : le <h1> d'un écran masqué ne compte pas (TF-2791).")

    if ":root" not in low:
        fails.append(":root absent (tokens CSS centralisés requis).")

    title_txt = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
    if not title_txt or not title_txt.group(1).strip():
        fails.append("<title> vide ou absent.")
    else:
        # A4 (TF-0303) — le titre PORTE le document hors de son dossier. Jugé sur les deux
        # composantes vérifiables du motif : la segmentation (marque séparée de l'objet) et
        # l'indice de version daté. Les deux messages sont distincts : « sans marque » et
        # « sans version » ne se corrigent pas du même geste.
        titre = re.sub(r"\s+", " ", title_txt.group(1)).strip()
        if not RE_A4_SEGMENTS.search(titre):
            fails.append(
                f"A4 titre sans marque : « {titre[:70]} » — motif attendu "
                "« {Marque} — {Objet} · {Client} — {version} » : un titre d'un seul bloc "
                "ne dit pas d'où vient le document (cas Produit-01 : « Écarts Cartavia V1 »).")
        if not RE_A4_VERSION.search(titre):
            fails.append(
                f"A4 titre sans indice de version daté : « {titre[:70]} » — reprendre "
                "l'indice du nommage socle ({YYYYMMDD}{a,b,c…}), une date ISO ou une date "
                "longue française ; « V1 » ne distingue pas deux révisions du même jour.")

    # A2/G2 (TF-0303) — favicon SVG en `data:` URI. Absent, l'onglet porte l'icône
    # générique du navigateur et le document se perd parmi vingt autres ; posé en fichier
    # externe, il devient une requête (A1) ou une icône morte dès que le fichier voyage
    # seul. Le gabarit du socle l'embarque : remplacer {L} par l'initiale du client.
    liens_icone = []
    for m in RE_A2_LINK.finditer(net):
        rels = set(_val(RE_A2_REL.search(m.group(0))).lower().split())
        if rels & {"icon", "shortcut"}:
            liens_icone.append(m.group(0))
    if not liens_icone:
        fails.append(
            "A2 favicon absent — tout HTML créé porte son favicon-lettre en `data:` URI "
            "(<link rel=\"icon\" type=\"image/svg+xml\" href=\"data:image/svg+xml,…\">), "
            "initiale du client ou du projet : zéro requête, net en PDF, onglet "
            "identifiable (A2/G2, loi transverse n°3).")
    elif not any(re.match(r"\s*data:", _val(RE_A2_HREF.search(t)), re.I)
                 for t in liens_icone):
        fails.append(
            "A2 favicon non embarqué : le <link rel=\"icon\"> pointe un FICHIER "
            f"({_val(RE_A2_HREF.search(liens_icone[0]))[:60]!r}) — un livrable qui voyage "
            "seul perd son icône ; embarquer le SVG en `data:` URI.")

    if not re.search(r"@media\s+print", low):
        fails.append("@media print absent (robustesse export PDF).")

    if police_syne_declaree(html):
        fails.append("Police Syne détectée — interdite par la charte.")

    # TF-2353 — un bloc @font-face nomme une famille embarquée (règle A1) : un repli n'y a pas de sens,
    # et la règle d'usage qui consomme la famille porte le sien. Seules les règles d'usage sont jugées.
    hors_font_face = re.sub(r"@font-face\s*\{[^}]*\}", "", low)
    for decl in re.findall(r"font-family\s*:\s*([^;}{]+)", hors_font_face):
        if '"' in decl or "'" in decl:
            if not re.search(r"(system-ui|sans-serif|-apple-system|monospace|serif)", decl):
                warns.append(f"font-family sans repli système : {decl.strip()[:60]}")

    levels = [int(x) for x in re.findall(r"<h([1-6])[ >]", low)]
    for a, b in zip(levels, levels[1:]):
        if b > a + 1:
            warns.append(f"Saut de hiérarchie de titre : h{a} suivi de h{b}.")
            break

    # TF-0228 (lot Produit-10, 14/08) — cet avertissement frappait le script que le pattern S-G1
    # du MÊME socle EXIGE en <head>, avant <style>, pour poser data-theme avant la première
    # peinture. `defer` produirait exactement le flash que le pattern évite : la page était
    # donc sommée de violer sa propre charte. Conséquence mesurée : les 4 livrables HTML d'un
    # projet portaient cet avertissement à CHAQUE exécution depuis le 13/08 — et c'est dans ce
    # bruit permanent que TF-0227 (71 marqueurs affichés) est passé inaperçu. Un avertissement
    # inévitable cesse d'être lu, puis couvre les autres.
    #
    # RECONSTAT RA-11 / TF-0368 (lot Produit-10 20260818a, 18/08) — et il INFIRME à moitié ce qui
    # précède. Le 14/08, cet avertissement était dénoncé comme un faux positif permanent, et
    # l'exemption ci-dessous a été posée pour ça. Mesure du 18/08 : après avoir placé `charset`
    # et `viewport` en TOUTE PREMIÈRE position du <head> (correctif A3), l'avertissement a
    # DISPARU des cinq livrables d'un projet réel. Le bruit n'était donc pas inévitable — il
    # signalait un vrai défaut d'ORDRE dans le <head>, que personne ne lisait dans le message
    # parce que le message ne parlait que de `defer`.
    #
    # L'exemption S-G1 reste juste et n'est pas retirée : le script de thème doit bien s'exécuter
    # avant la première peinture. Ce qui change est le MESSAGE — il dit maintenant ce qui doit
    # précéder le script. Un avertissement qui ne nomme pas la cause corrigeable se lit comme
    # une fatalité, et une fatalité, on l'exempte au lieu de la corriger.
    #
    # Reconnaissance par ce que le script FAIT (il pose data-theme), pas par une étiquette :
    # les pages déjà générées n'en portent aucune et un label rétroactif ne serait jamais posé.
    # L'attribut déclaratif `data-theme-init` est accepté aussi, pour les pages à venir. Toute
    # AUTRE balise <script> bloquante en <head> reste signalée — le périmètre bouge, pas la
    # sévérité.
    head = re.search(r"<head[^>]*>(.*?)</head>", html, re.S | re.I)
    if head:
        dedans = head.group(1)
        bloquants = 0
        for m in re.finditer(r"<script([^>]*)>(.*?)</script>", dedans, re.S | re.I):
            attrs, corps = m.group(1), m.group(2)
            if re.search(r"\b(defer|async)\b", attrs, re.I):
                continue
            if "data-theme-init" in attrs.lower() or RE_G1_CABLAGE.search(corps):
                continue
            bloquants += 1
        if bloquants:
            warns.append(
                f"{bloquants} script(s) bloquant(s) dans <head> (utiliser defer ou placer en "
                "fin de body) — l'initialisation de thème S-G1 est exemptée : elle DOIT "
                "s'exécuter avant la première peinture. **Et l'ordre du <head> compte** : "
                "`charset` PUIS `viewport` avant TOUT script et TOUT commentaire (A3) — un "
                "script placé avant eux repousse la déclaration d'encodage hors des 1024 "
                "premiers octets.")

    if "<main" not in low:
        warns.append("Aucun <main> (repère sémantique principal recommandé).")

    imgs = re.findall(r"<img\b[^>]*>", low)
    no_alt = [t for t in imgs if "alt=" not in t]
    if no_alt:
        warns.append(f"{len(no_alt)} balise(s) <img> sans attribut alt.")

    if not re.search(r"@media[^{]*max-width", low):
        warns.append("Aucun @media max-width (responsive écran recommandé).")

    return fails, warns


# ---------------------------------------------------------------------------
# L1-L10 — lisibilité.
# ---------------------------------------------------------------------------
def _lignes_tbody(table: Noeud) -> int:
    corps = [n for n in table.descendants() if n.tag == "tbody"]
    cible = corps[0] if corps else table
    return sum(1 for n in cible.descendants() if n.tag == "tr")


def _valeurs_de_colonne(th: Noeud) -> list:
    """Les textes des cellules de corps de tableau au rang de ce `<th>` (lignes sans colspan)."""
    if th.parent is None:
        return []
    rang = [x for x in th.parent.enfants if isinstance(x, Noeud) and x.tag in ("th", "td")]
    if th not in rang:
        return []
    idx = rang.index(th)
    table = next((x for x in th.ancetres() if x.tag == "table"), None)
    if table is None:
        return []
    out = []
    for tr in (n for n in table.descendants() if n.tag == "tr"):
        if any(x.tag == "thead" for x in tr.ancetres()):
            continue
        cells = [x for x in tr.enfants if isinstance(x, Noeud) and x.tag in ("th", "td")]
        if th in cells or len(cells) <= idx:
            continue
        out.append(cells[idx].texte_propre())
    return out


def _sommaires(a: Arbre):
    """TOUS les navs candidats au titre de sommaire, dans l'ordre du document (TF-1145).

    LE FAIT PAYÉ, 16/09/2026 (lot Produit-64 20260916a, retour RD-5). Le destinataire humain
    demande, mot pour mot : « Les textes dans le menu ne sont pas nécessaires, cela laissera plus
    d'espace entre les titres ». Le menu passe en titres seuls ; `check_html.py` refuse aussitôt
    ONZE fois — « L6 entrée sans annonce ». Le sommaire jugé était choisi par un `return` sur LE
    PREMIER nav du document, et `render_page.py` faisait le MÊME choix, avec le MÊME sélecteur,
    pour sa famille `sommaire_perdu` — à laquelle il demande, lui, de rester dans la fenêtre aux
    60 % de la page.

    LES DEUX EXIGENCES NE TIENNENT PAS ENSEMBLE sur un document long. Une barre COLLANTE peut
    rester visible, mais onze annonces de douze caractères y tiennent la place que le lecteur a
    explicitement demandé de rendre ; un sommaire EN CARTES, où l'annonce se lit, ne peut pas
    être collant — c'est une grille. La page livrée portait donc TROIS navigations (barre
    collante de onze vues en titres seuls, menu latéral collant des chapitres, sommaire en cartes
    avec ses onze annonces), et chaque oracle n'en regardait QU'UNE, en rendant son verdict comme
    si elle était seule. Mesure du repli réel, prise au navigateur : le bandeau à onze entrées est
    `position: sticky`, haut 0 / bas 194 px, et reste dans la fenêtre après 20 000 px de
    défilement, script actif comme script coupé. Aucun lecteur ne perdait la navigation ;
    `sommaire_perdu` rendait pourtant BLOQUANT aux six largeurs, en désignant les cartes.

    LA SORTIE, ET ELLE RENFORCE. Les deux contrôles collectent désormais TOUS les candidats.
    L6 juge les ancres de CHACUN — une ancre morte est un défaut sur n'importe quelle
    navigation, et ce contrôle-là s'élargit — et n'exige les annonces que du sommaire QUI LES
    PORTE ; une page qui n'en porte nulle part échoue comme avant. `sommaire_perdu` passe dès
    qu'UNE des navigations reste atteignable. Une page qui offre les deux passe les deux ; rien
    n'est désactivé.
    """
    return [n for n in a.racine.descendants()
            if n.tag == "nav" and ("toc" in n.classes()
                                   or (n.att("aria-label") or "").lower().startswith("sommaire"))]


def _barres_onglets(a: Arbre):
    """Les barres d'onglets qui NAVIGUENT : un `role="tablist"` portant au moins deux `role="tab"`.

    TF-1626 (RA-6, 13/10/2026). Retour humain, mot pour mot : « Un menu vertical en plus des
    onglets n'a aucun intérêt, redondance ». L25 et L6 n'acceptaient qu'un `<nav>` de liens
    annotés ; une page à onglets échouait L25, et la session avait AJOUTÉ un menu latéral pour
    passer — la règle fabriquait la redondance que le lecteur refuse. Une barre d'onglets est une
    navigation : chaque onglet ouvre le panneau qu'il contrôle (`aria-controls`) ou l'ancre qu'il
    vise (`href="#id"`), et les chapitres de ce panneau sont atteints par lui. Sa permanence au
    défilement se mesure au rendu (`sommaire_perdu`, qui la compte parmi les navigations)."""
    barres = []
    for n in a.racine.descendants():
        if (n.att("role") or "").strip().lower() != "tablist":
            continue
        onglets = [o for o in n.descendants() if (o.att("role") or "").strip().lower() == "tab"]
        if len(onglets) >= 2:
            barres.append((n, onglets))
    return barres


def _cibles_onglets(barres) -> set:
    """Les id que les onglets ouvrent : panneaux contrôlés et ancres visées."""
    cibles = set()
    for _, onglets in barres:
        for o in onglets:
            for c in (o.att("aria-controls") or "").split():
                cibles.add(c)
            href = (o.att("href") or "").strip()
            if href.startswith("#") and len(href) > 1:
                cibles.add(href[1:])
    return cibles


# L42 (TF-3220, RA-243, lot digit-ai-marketing 20261214f, 14/12/2026) — UN LIEN MÈNE D'ABORD À LA CIBLE DE SON PROPRE ONGLET.
#
# LE FAIT. Un guide à onglets (`tabs.js`) portait un tableau de choix : la ligne P2 renvoyait vers des fiches de
# l'onglet P1, la ligne P5 vers P1, P2 et P3, et la fiche G21 de l'onglet P4 vers `#p1-g19`, alors que CHAQUE onglet
# portait sa propre fiche G19. Le lecteur cliquait et changeait d'onglet au lieu de lire la fiche de son parcours.
# check_html, render_page et 17 oracles de design rendaient PASS ; une relectrice humaine l'a vu.
#
# CE QUE `tabs.js` MARQUE, ET CE QU'IL NE MARQUE PAS. Un panneau est un élément `role="tabpanel"` que son onglet
# (`role="tab"`, `aria-controls`) contrôle ; un `#hash` qui vise un élément à l'INTÉRIEUR d'un panneau ouvre cet onglet
# (`ouvrirDepuisHash`). Le composant ne préfixe AUCUN identifiant : le préfixe d'un onglet (`p1-g19`, `p2-g19`) est une
# convention de l'auteur de la page, que le socle ne voit que dans les `id` eux-mêmes. « Même suffixe » se définit donc
# sur les `id`, sans nommer aucun préfixe d'avance : deux `id` ont le même suffixe quand ils ne diffèrent que par leur
# TÊTE, c'est-à-dire que leurs jetons (séparés par `-` ou `_`) finissent par la même suite d'au moins un jeton et que
# les deux têtes restantes sont non vides et différentes (`p1-g19` et `p2-g19` : tête `p1` et `p2`, suffixe `g19`).
# Une tête n'est un préfixe d'onglet que si elle sert au moins deux `id` de son panneau : une rencontre de hasard
# (`faq-1` dans un onglet, `notes-1` dans l'autre) n'en est pas une.
#
# QUI PORTE LE LIEN. Le panneau qui contient le lien, SAUF quand le lien est dans une ligne de tableau (`tr`) qui nomme
# son parcours : le tableau de choix du fait n'est pas dans l'onglet P2, il en a une ligne. Une ligne nomme un onglet
# quand sa PREMIÈRE CELLULE (l'en-tête de ligne) contient, comme mot entier, le code de son libellé (`P2` de « P2 — Parcours
# Admin », casse comprise) ou son libellé (avec ou sans le code), et qu'un seul onglet du groupe est nommé : une ligne qui
# en nomme deux ou aucun ne dit pas qui la porte, et le panneau contenant décide. La ligne entière ne sert pas : mesuré le
# 14/12/2026 sur le guide du fait, une ligne de planning (« 9:45-10:30 … une idée différente de celle de P5 ») cite un autre
# parcours en prose, et la lire comme « la ligne de P5 » accusait ses liens vers la fiche de son propre onglet.
#
# CE QUI N'EST PAS ACCUSÉ. (1) Un lien vers une cible qui n'a pas de jumelle dans l'onglet qui le porte : changer
# d'onglet y est le seul chemin. (2) Un lien qui NOMME l'onglet visé dans son texte, son `title` ou son `aria-label`
# (« G19 du parcours P1 ») : le renvoi est annoncé, donc voulu. (3) Un lien vers un onglet ou un panneau lui-même (le
# sommaire de la page), un lien d'un groupe d'onglets à un autre, un panneau qui en contient un autre.
#
# SÉVÉRITÉ : AVERTISSEMENT (règle neuve, D-70 (b)) : le porteur d'un lien est INFÉRÉ par le nom de sa ligne, et un renvoi
# voulu vers la même fiche d'un autre parcours existe sans que le texte du lien le dise. Le bruit est mesuré au rapport
# de TF-3220 ; la bascule en échec est une décision à prendre sur cette mesure.
LIEU_L42 = {"ligne": "dans la ligne qui nomme", "panneau": "dans l'onglet"}
RE_CODE_ONGLET = re.compile(r"^[A-Za-zÀ-ÿ]{1,4}\d{1,3}(?![\w])")


def _jetons_id(identifiant: str) -> list:
    return [j for j in re.split(r"[-_]", identifiant) if j]


def _meme_suffixe(x: str, y: str):
    """`(tête de x, tête de y, suffixe)` quand les id x et y ne diffèrent que par leur tête, sinon None."""
    tx, ty = _jetons_id(x), _jetons_id(y)
    k = 0
    while k < len(tx) and k < len(ty) and tx[-1 - k] == ty[-1 - k]:
        k += 1
    if k == 0 or k >= len(tx) or k >= len(ty):
        return None
    tete_x, tete_y = "-".join(tx[:-k]), "-".join(ty[:-k])
    return None if tete_x == tete_y else (tete_x, tete_y, "-".join(tx[-k:]))


def _tete_sert_deux_id(tete: str, identifiants) -> bool:
    return sum(1 for i in identifiants if i.startswith(tete + "-") or i.startswith(tete + "_")) >= 2


def _noms_d_onglet(onglet) -> tuple:
    """`(code, libellé, libellé sans le code)` d'un onglet ; chaque entrée est une chaîne ou ''."""
    libelle = onglet.texte_propre()
    m = RE_CODE_ONGLET.match(libelle)
    code = m.group(0) if m else ""
    reste = re.sub(r"^[\s\-–—:·.]+", "", libelle[len(code):]) if code else ""
    return code, libelle, reste


def _onglet_nomme(texte: str, noms: tuple) -> bool:
    code, libelle, reste = noms
    if code and re.search(r"(?<![\w])" + re.escape(code) + r"(?![\w])", texte):
        return True
    bas = texte.casefold()
    return any(len(n) >= 4 and n.casefold() in bas for n in (libelle, reste) if n)


def liens_vers_un_autre_onglet(a: Arbre, ids: dict) -> list:
    """Les liens internes que L42 accuse : chacun mène à un autre onglet alors que l'onglet qui le porte a un
    élément de même suffixe. Voir le bloc de commentaires de L42 pour les définitions."""
    groupes = []     # par barre d'onglets : liste de (onglet, panneau)
    groupe_de = {}   # id(panneau) -> numéro de groupe
    for _, onglets in _barres_onglets(a):
        paires = []
        for o in onglets:
            p = ids.get((o.att("aria-controls") or "").strip())
            if p is not None and (p.att("role") or "").strip().lower() == "tabpanel" and id(p) not in groupe_de:
                paires.append((o, p))
        if len(paires) >= 2:
            for _, p in paires:
                groupe_de[id(p)] = len(groupes)
            groupes.append(paires)
    if not groupes:
        return []
    contenu = {}     # id(panneau) -> {id: noeud} des éléments à identifiant qu'il contient
    for paires in groupes:
        for _, p in paires:
            contenu[id(p)] = {n.attrs["id"]: n for n in p.descendants() if n.attrs.get("id")}
    noms = {id(p): _noms_d_onglet(o) for paires in groupes for o, p in paires}
    onglet_de = {id(p): o for paires in groupes for o, p in paires}
    # Les id d'un panneau rangés par dernier jeton : seuls ceux-là peuvent avoir le même suffixe qu'une cible.
    par_fin = {}
    for cle, identifiants in contenu.items():
        rangement = {}
        for i in identifiants:
            jt = _jetons_id(i)
            if jt:
                rangement.setdefault(jt[-1], []).append(i)
        par_fin[cle] = rangement
    comptes = {}     # (panneau, tête) -> la tête sert-elle deux id du panneau ?

    def _tete_sert(tete, panneau):
        cle = (id(panneau), tete)
        if cle not in comptes:
            comptes[cle] = _tete_sert_deux_id(tete, contenu[id(panneau)])
        return comptes[cle]

    def panneau_contenant(noeud, g):
        for anc in noeud.ancetres():
            if groupe_de.get(id(anc)) == g:
                return anc
        return None

    accusations = []
    for lien in [n for n in a.racine.descendants() if n.tag == "a"]:
        href = (lien.att("href") or "").strip()
        cible = ids.get(href[1:]) if href.startswith("#") and len(href) > 1 else None
        if cible is None or id(cible) in groupe_de:
            continue
        cote = None
        for anc in cible.ancetres():
            if id(anc) in groupe_de:
                cote = anc
                break
        if cote is None:
            continue
        g = groupe_de[id(cote)]
        # Le porteur du lien : la ligne qui nomme UN onglet du groupe, sinon le panneau qui contient le lien.
        porteur, via = None, "panneau"
        ligne = next((anc for anc in [lien, *lien.ancetres()] if anc.tag == "tr"), None)
        if ligne is not None:
            cellules = [c for c in ligne.enfants if isinstance(c, Noeud) and c.tag in ("td", "th")]
            nommes = [p for _, p in groupes[g] if cellules and _onglet_nomme(cellules[0].texte_propre(), noms[id(p)])]
            if len(nommes) == 1:
                porteur, via = nommes[0], "ligne"
        if porteur is None:
            porteur = panneau_contenant(lien, g)
        if porteur is None or porteur is cote:
            continue
        if any(x is porteur for x in cote.ancetres()) or any(x is cote for x in porteur.ancetres()):
            continue
        annonce = " ".join([lien.texte_propre(), lien.att("title") or "", lien.att("aria-label") or ""])
        # Annoncé : le lien nomme l'onglet visé SANS nommer celui qui le porte. Une infobulle qui liste tous les
        # parcours de la fiche (« parcours : P1, P2, P3 ») nomme aussi l'onglet porteur : elle ne dit pas où le lien mène.
        if _onglet_nomme(annonce, noms[id(cote)]) and not _onglet_nomme(annonce, noms[id(porteur)]):
            continue
        jetons = _jetons_id(href[1:])
        candidats = par_fin[id(porteur)].get(jetons[-1], []) if jetons else []
        jumelle = next(((j, m) for j in candidats
                        for m in [_meme_suffixe(href[1:], j)]
                        if m and _tete_sert(m[0], cote) and _tete_sert(m[1], porteur)), None)
        if jumelle is None:
            continue
        accusations.append({"lien": lien, "href": href, "jumelle": jumelle[0], "suffixe": jumelle[1][2], "via": via,
                            "onglet_porteur": onglet_de[id(porteur)].texte_propre(),
                            "onglet_vise": onglet_de[id(cote)].texte_propre()})
    return accusations


def _sommaire(a: Arbre):
    """Le premier nav candidat — conservé pour les règles qui désignent UN sommaire (L7, L10)."""
    tous = _sommaires(a)
    return tous[0] if tous else None


# TF-0771/0777/0778/0783 (02/09) — LA PAGE DE DONNEES SE DECLARE.
#
# Une console de donnees a ete livree dans une colonne de lecture de 1 180 px, tableaux rognes
# (V1 mesure a 1 301 px pour 1 136 disponibles), et la revue a classe le debordement
# « acceptable » parce qu'un conteneur defilait. Retour humain : « les pages doivent profiter de
# toute la largeur de l'ecran ». La cause n'est pas un reglage : c'est que le socle portait DEUX
# regles de largeur contradictoires — mesure de lecture pour la prose, pleine largeur pour les
# donnees — sans dire laquelle s'applique ni ou. Une page dit donc desormais ce qu'elle est,
# `data-page="donnees"` sur `<html>`, `<body>` ou son conteneur principal, et les regles L26 a
# L28 ne jugent QUE ces pages : une note de synthese en prose n'a rien a y voir.
VALEURS_PAGE_DONNEES = {"donnees", "données", "data", "console"}

# L28 — le vocabulaire d'une dimension temporelle dans un en-tete de colonne.
RE_TH_TEMPS = re.compile(
    r"\b(mois|date|dates|p[ée]riode|periode|fen[êe]tre|fenetre|trimestre|semestre|"
    r"ann[ée]e|annee|[ée]ch[ée]ance|echeance|jour|semaine|calendrier|horizon)\b", re.I)
# Une valeur qui porte son ordre en clair : ISO date, mois ISO, ou horodatage.
RE_VALEUR_ISO = re.compile(r"^\d{4}-\d{2}(?:-\d{2})?(?:[T ].*)?$")
# TF-1677 (lot 20261001b, seq 209) — une cellule qui a l'AIR d'une valeur de temps : un mois en
# toutes lettres ou abrégé, une année, une date chiffrée, un trimestre, un semestre, une semaine,
# un jour relatif. L'en-tête seul ne suffit pas à faire une colonne temporelle : « Ce qui date
# l'entrée » (date est un verbe) et « Date du fichier lue dans » (libellés de sources) portaient
# le mot sans porter une seule date, et L28 les accusait.
RE_CELLULE_TEMPS = re.compile(
    # Un mois ou un jour EN TOUTES LETTRES, ou un mot de période.
    r"\b(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|"
    r"d[ée]cembre|january|february|march|april|june|july|august|september|october|november|"
    r"december|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine|trimestre|semestre)\b"
    # Une abréviation de mois ne compte que précédée d'un quantième (« 14 déc. ») : seule, « mar »,
    # « dec » ou « oct » sont aussi des codes et des mots (revue forge-design du 14/10/2026).
    r"|\b\d{1,2}\s+(?:janv|f[ée]vr|avr|juil|sept|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|"
    r"aug|sep|dec)\b"
    # Une année, une date chiffrée COMPLÈTE (« 1.2 » ou « 3.5 » sont un décimal ou une version),
    # un jour relatif signé (J-7, M+3). Un code T1-T4, S1-S4, Q1-Q4 seul n'est pas du temps : il
    # le devient avec son année, que l'alternative de l'année lit déjà.
    r"|\b(?:19|20)\d{2}\b|\b\d{1,2}([/.])\d{1,2}\1\d{2,4}\b|\b[JM][+-]\d+\b",
    re.I)

BALISES_CITATION = ("code", "pre", "kbd", "samp")


def _page_de_donnees(a: Arbre) -> bool:
    """La page se DECLARE page de donnees (`data-page="donnees"`), elle ne se devine pas.

    Deviner ferait juger une note de synthese avec les regles d'une console, et l'inverse. La
    declaration est le seul moyen de tenir les DEUX doctrines de largeur sans qu'elles se
    contredisent (TF-0778)."""
    for n in a.racine.descendants():
        if (n.att("data-page") or "").strip().lower() in VALEURS_PAGE_DONNEES:
            return True
    return False


# TF-3217 (RA-240, lot digit-ai-marketing 20261214e, 14/12/2026) — UNE PAGE À TABLEAUX QUI NE SE DÉCLARE PAS.
#
# LE FAIT. Un guide de 9 tableaux portait `max-width: 900px` et un `data-colonne-ok` sur son conteneur de
# contenu, recopiés d'un guide de référence ; à 2 462 px de fenêtre, le texte tenait sur 858 px. check_html,
# render_page et 17 oracles de design rendaient PASS. Déclarée `data-page="donnees"`, la même page sortait
# FAIL à L26 : l'arbitre de L26 est la déclaration, et la page ne l'avait pas faite. Le porteur l'a vu à l'œil.
#
# LE CHOIX, entre deux voies que le retour proposait. (1) Présumer page de données au-delà de 3 tableaux :
# la présomption ferait juger L27 (chaque `<th>` définit unité et source, bloquant) et L28 (colonne temporelle
# ordonnable, bloquant) sur toute page à quatre tableaux, soit des règles de définition de colonne que la
# page n'a pas choisies, quand le défaut vu est une LARGEUR. (2) Mesurer la colonne de contenu effective : le
# conteneur bridé qui porte les tableaux. C'est (2) qui est retenu, parce qu'elle juge ce que le porteur a vu
# et rien de plus : L26 seule, sur le conteneur bridé qui tient les tableaux de la page, déclaration ou non.
# La déclaration `data-page="donnees"` reste l'unique porte de L27 et de L28 — `_page_de_donnees` ne devine
# toujours rien.
#
# LA COLONNE DE CONTENU EFFECTIVE est un conteneur bridé qui porte (a) au moins quatre tableaux, seuil du
# retour (« au-delà de 3 »), et (b) au moins la MOITIÉ de ceux de la page. Le (b) est né de la mesure du bruit
# sur le parc : sans lui, le gabarit de rapport de pentest du pilot (16 tableaux répartis en onze chapitres de
# lecture `.chap.lire` de 1 080 px, dont un en tient 5) était accusé pour un chapitre, alors que la page est
# un document de lecture ; le guide du fait tenait ses 9 tableaux sur 9 dans un seul conteneur. Une bride dans
# une boîte de dialogue (`dialog`, `role="dialog"`, `aria-modal`) ou un élément `hidden` n'est pas la colonne de
# la page. Une bride qui ne vit que sous `@media print` ou `@media (max-width: …)` n'est pas celle d'un écran
# de bureau : elle n'est pas jugée. `data-colonne-ok` ne dispense pas : il déclare une colonne de PROSE voulue,
# pas la colonne qui porte les tableaux.
#
# LIMITE DITE : des tableaux répartis dans plusieurs colonnes bridées qui en tiennent chacune moins de la moitié
# ne sont pas vus ici ; la mesure au rendu (V17, V23 de `render_page.py`) les compare à la fenêtre.
SEUIL_TABLEAUX_PAGE_A_TABLEAUX = 4
RE_CONTEXTE_PETIT_ECRAN = re.compile(r"print|max-width|max-height|prefers-")
RE_DECLARATION_LARGEUR = re.compile(r"(?:^|;)\s*(max-width|width)\s*:\s*([^;]+)", re.I)


def _bride_de_largeur(prop: str, val: str):
    """La bride de largeur que dit `prop: val`, en clair — ou None. Une mesure de lecture en `ch`, ou un
    plafond de moins de 1 280 px (le seuil de L26 depuis TF-0771)."""
    if "ch" in val and re.search(r"\d\s*ch", val):
        return f"{prop}:{val} (mesure de lecture en ch)"
    px = re.search(r"(\d+(?:\.\d+)?)px", val)
    if px and float(px.group(1)) < 1280:
        return f"{prop}:{val}"
    return None


def _nombre_de_tableaux(n: Noeud) -> int:
    return sum(1 for x in n.descendants() if x.tag == "table")


def _colonnes_bridees_a_tableaux(a: Arbre, css_contexte) -> list:
    """Les conteneurs bridés qui portent à eux seuls au moins `SEUIL_TABLEAUX_PAGE_A_TABLEAUX` tableaux et la
    moitié de ceux de la page, en couples (repère, bride, dispense `data-colonne-ok` posée ou non). Bride lue
    dans la feuille hors contexte d'impression ou de petit écran, et dans l'attribut `style`."""
    trouvees, vus = [], set()
    total = _nombre_de_tableaux(a.racine)

    def noter(n, bride, repere):
        porte = _nombre_de_tableaux(n)
        if id(n) in vus or porte < SEUIL_TABLEAUX_PAGE_A_TABLEAUX or porte * 2 < total:
            return
        if any(x.tag == "dialog" or x.att("hidden") is not None or x.att("aria-modal") is not None
               or (x.att("role") or "").strip().lower() in ("dialog", "alertdialog")
               for x in [n, *n.ancetres()]):
            return
        vus.add(id(n))
        trouvees.append((repere, bride, n.att("data-colonne-ok") is not None))

    for sel, d, contexte in css_contexte:
        if RE_CONTEXTE_PETIT_ECRAN.search(contexte):
            continue
        for prop in ("max-width", "width"):
            bride = _bride_de_largeur(prop, d[prop]) if d.get(prop) else None
            if not bride:
                continue
            for n in _noeuds_du_selecteur(a, sel):
                noter(n, bride, f"`{sel.strip()}`")
    for n in a.racine.descendants():
        style = n.att("style")
        if not style:
            continue
        for prop, val in RE_DECLARATION_LARGEUR.findall(style):
            bride = _bride_de_largeur(prop.lower(), val.strip().lower())
            if bride:
                noter(n, bride, f"`{n.chemin()}` (attribut style)")
    return trouvees


def _sujet_du_selecteur(sel: str):
    """(tag, classes, id) du DERNIER composant d'un selecteur — son SUJET (meme lecture que L1).

    `.wrap .chapo` style le `.chapo`, pas le `.wrap` : juger le premier composant accuserait le
    mauvais element, defaut deja paye par L1 (TF-0472)."""
    sel = sel.split(",")[0].strip()
    sel = re.sub(r"::?[a-z-]+(\([^)]*\))?", "", sel)          # pseudo-classes et elements
    dernier = re.split(r"[\s>+~]+", sel.strip())[-1] if sel.strip() else ""
    if not dernier:
        return None
    tag = re.match(r"^[a-zA-Z][\w-]*", dernier)
    return (tag.group(0).lower() if tag else None,
            set(re.findall(r"\.([\w-]+)", dernier)),
            (re.findall(r"#([\w-]+)", dernier) or [None])[0])


def _noeuds_du_selecteur(a: Arbre, sel: str):
    """Les noeuds vises par le SUJET d'un selecteur. Approximation assumee et bornee : on ne
    resout ni la cascade ni les combinateurs — seulement « quel element ce selecteur habille »,
    ce qui suffit a dire si une bride de largeur tombe sur un conteneur de tableau."""
    sujet = _sujet_du_selecteur(sel)
    if not sujet:
        return []
    tag, classes, ident = sujet
    out = []
    for n in a.racine.descendants():
        if tag and tag != "*" and n.tag != tag:
            continue
        if classes and not classes <= n.classes():
            continue
        if ident and n.att("id") != ident:
            continue
        if not tag and not classes and not ident:
            continue
        out.append(n)
    return out


def _cite(porteur) -> bool:
    """Le texte est-il DANS une balise de citation ? Alors il est montre, pas fuite.

    Distinction tranchee chez forge-data le 14/08 (TF-0160) et verifiee sur 213 chiffres :
    un marqueur place dans un span de code est une MENTION. La reprendre ici evite qu une
    page qui DOCUMENTE une convention soit accusee de la laisser fuiter — cas reel : la
    carte TF-0227 du registre TODO, qui cite les marqueurs pour decrire le defaut.
    """
    return any(n.tag in BALISES_CITATION for n in [porteur, *porteur.ancetres()])


def _contenu_cite(porteur) -> bool:
    """Le texte vient-il d'une zone déclarée CITÉE (`data-cite`) ?

    Même doctrine que TF-0436 côté oracle-slop (21/08) : un oracle de FORME ne juge pas un
    texte que le livrable n'a pas écrit. Cas réel du 22/08 : la page du registre TODO rend le
    `contenu` des candidatures — écrit par leurs émetteurs, souvent en énumérations — et L12
    l'accusait de « données en prose ». Corriger reviendrait à réécrire le registre, qui est
    append-only. La zone se DÉCLARE (`data-cite`), elle ne se devine pas : c'est une
    convention exigible, pas une exemption tacite, et elle ne couvre que L12 — tout le reste
    (troncature, contraste, largeur, liens) continue de juger le rendu, cité ou non.
    """
    return any("data-cite" in n.attrs for n in [porteur, *porteur.ancetres()])


# --- L32 / L33 · identifiants SVG (TF-1147, lot Produit-64 20260916a, retour RD-7) -----------
#
# Éléments SVG dont l'unique raison d'être est d'être RÉFÉRENCÉS par un `url(#…)`. Deux d'entre
# eux portant le MÊME identifiant dans un même document, le second n'est jamais servi.
SVG_DEFS_REFERENCABLES = {"marker", "lineargradient", "radialgradient", "clippath",
                          "filter", "pattern", "mask", "symbol"}
RE_SVG_JALON = re.compile(r"<(/?)svg\b[^>]*?(/?)>", re.I)
RE_BALISE_AVEC_ATTRS = re.compile(r"<(\w+)\b([^>]*)>", re.S)
RE_ID_VAL = re.compile(r"\bid\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))", re.I)
RE_URL_FRAGMENT = re.compile(r"url\(\s*(?:\"|')?#([^)\"'\s]+)(?:\"|')?\s*\)")
RE_DEFS_PARTAGEES = re.compile(r"\bdata-defs-partagees\b", re.I)


def _svg_spans(html: str):
    """Les portions `<svg>…</svg>` de PREMIER niveau, en couples (début, fin) dans `html`.

    Segmentation TEXTUELLE, et non par l'arbre : un `<circle>` laissé non refermé fait dériver
    le parseur permissif, et une règle de marquage qui se tromperait de `<svg>` porteur serait
    pire que pas de règle du tout. Un `<svg>` jamais refermé porte jusqu'à la fin du document.
    """
    spans, profondeur, debut = [], 0, None
    for m in RE_SVG_JALON.finditer(html):
        if m.group(1):                       # </svg>
            profondeur = max(0, profondeur - 1)
            if profondeur == 0 and debut is not None:
                spans.append((debut, m.end()))
                debut = None
        elif not m.group(2):                 # <svg …>, et non <svg …/>
            if profondeur == 0:
                debut = m.start()
            profondeur += 1
    if debut is not None:
        spans.append((debut, len(html)))
    return spans


def check_svg_identifiants(html: str):
    """L32 / L33 — la référence SVG juste DANS LE FICHIER et morte DANS L'INSTANCE SERVIE.

    LE FAIT PAYÉ, ET IL EST MESURÉ. Un générateur a produit huit schémas SVG dans un même
    document ; chacun définissait sa pointe de flèche sous le MÊME identifiant —
    `<defs><marker id="pointe">` et `<line marker-end="url(#pointe)">`. Dans un document
    unique, `url(#pointe)` résout vers le PREMIER élément portant cet identifiant, celui du
    schéma de la vue d'entrée. Les onze vues du guide étant peintes une à la fois
    (`display: none` sur les dix autres), dès qu'une autre vue s'affiche le marqueur référencé
    vit dans un sous-arbre masqué : les flèches deviennent des traits nus. Mesure sur les
    captures : pointes présentes sur le schéma de la vue peinte au chargement, ABSENTES sur les
    sept autres — sur un fichier que check_html.py et render_page.py déclaraient PASS.

    POURQUOI AUCUN CONTRÔLE NE POUVAIT LE VOIR. Le balisage est syntaxiquement correct et
    l'identifiant existe : toute lecture du fichier innocente. Rien ne déborde, rien ne se
    recouvre, rien ne manque de contraste : toute sonde de rendu innocente aussi. Le défaut
    n'apparaît qu'en REGARDANT la capture de la vue concernée.

    DEUX RÈGLES DE MARQUAGE PUR, à zéro faux positif par construction :
      · L32 — dans un document portant plusieurs `<svg>`, un identifiant porté par un élément
        RÉFÉRENÇABLE (marker, gradient, clipPath, filter, pattern, mask, symbol) est unique ;
      · L33 — un `url(#id)` écrit dans un `<svg>` résout vers un élément du MÊME `<svg>`.
    Le magasin de définitions partagé se DÉCLARE : un `<svg data-defs-partagees>` est un dépôt
    de pièces, et L33 admet qu'on y renvoie. Une exemption se déclare, elle ne se devine pas.

    BRUIT MESURÉ AVANT DE POSER LES RÈGLES, sur les dépôts qui CONSOMMENT le socle : 467 pages
    HTML de onze dépôts du parc (dont les 208 du skill lui-même) — ZÉRO fichier touché. Les
    règles ne rougissent aucun livrable existant ; elles ferment une porte pour ceux à venir.
    """
    fails, warns = [], []
    html = _sans_commentaires(html)
    spans = _svg_spans(html)
    if not spans:
        return fails, warns

    partagees = set()
    for i, (d, _f) in enumerate(spans):
        fin_ouvrant = html.find(">", d)
        if fin_ouvrant != -1 and RE_DEFS_PARTAGEES.search(html[d:fin_ouvrant + 1]):
            partagees.add(i)

    def _svg_de(pos):
        for i, (d, f) in enumerate(spans):
            if d <= pos < f:
                return i
        return None

    ids_par_svg = [set() for _ in spans]
    defs_par_id: dict = {}
    for mb in RE_BALISE_AVEC_ATTRS.finditer(html):
        mi = RE_ID_VAL.search(mb.group(2))
        if not mi:
            continue
        ident = next(g for g in mi.groups() if g is not None).strip()
        if not ident:
            continue
        i = _svg_de(mb.start())
        if i is None:
            continue
        ids_par_svg[i].add(ident)
        balise = mb.group(1).lower()
        if balise in SVG_DEFS_REFERENCABLES:
            defs_par_id.setdefault(ident, []).append((i, balise))

    if len(spans) >= 2:
        for ident, porteurs in sorted(defs_par_id.items()):
            svgs = sorted({i for i, _ in porteurs})
            if len(svgs) < 2:
                continue
            balises = ", ".join(sorted({t for _, t in porteurs}))
            fails.append(
                f"L32 identifiant SVG référençable dupliqué : « #{ident} » est défini par "
                f"{len(porteurs)} élément(s) <{balises}> répartis dans {len(svgs)} des "
                f"{len(spans)} <svg> de la page. Un `url(#…)` y résout vers le PREMIER : un seul "
                "schéma est servi complet, les autres perdent la pièce dès que le premier est "
                "masqué (une vue à la fois). Invisible à la lecture du fichier — le balisage est "
                "correct — et invisible aux sondes de rendu : rien ne déborde, rien ne manque de "
                f"contraste. Préfixer l'identifiant par celui de son schéma (`{ident}-<schéma>`) "
                "et reporter le préfixe dans ses `url(#…)` (lisibilite.md L32).")

    for i, (d, f) in enumerate(spans):
        deja = set()
        for mu in RE_URL_FRAGMENT.finditer(html[d:f]):
            ident = mu.group(1)
            if ident in deja or ident in ids_par_svg[i]:
                continue
            deja.add(ident)
            ailleurs = sorted(j for j, s in enumerate(ids_par_svg) if ident in s)
            if ailleurs and all(j in partagees for j in ailleurs):
                continue                     # magasin de définitions DÉCLARÉ
            if ailleurs:
                fails.append(
                    f"L33 `url(#{ident})` écrit dans le <svg> n° {i + 1} résout vers un élément "
                    f"défini dans le <svg> n° {ailleurs[0] + 1} : la pièce vit HORS du schéma qui "
                    "l'emploie. Dès que ce schéma-là est masqué — une vue à la fois, "
                    "`display: none` sur les autres — la référence n'est plus servie et le trait "
                    "perd sa pointe. Définir la pièce dans le <svg> qui s'en sert, ou déclarer le "
                    "dépôt partagé (`data-defs-partagees` sur le <svg> qui porte les définitions) "
                    "(lisibilite.md L33).")
            else:
                fails.append(
                    f"L33 `url(#{ident})` écrit dans le <svg> n° {i + 1} ne résout vers AUCUN "
                    "identifiant de ce document : la référence est morte et l'attribut qui la "
                    "porte est sans effet — le trait se peint nu, sans que rien ne le signale "
                    "(lisibilite.md L33).")

    return fails, warns


# --- L39 : les mesures de forme (TF-1857) ------------------------------------------------------
# Une rangée de chiffres clés et un graphique en barres sont des FORMES que le socle couvre par un
# composant (tuiles-indicateurs, barres-empilees). La mesure lit la structure, pas un nom : une
# rangée est un groupe d'au moins trois frères portant une classe de chiffre clé, un graphique est
# un <svg> qui porte au moins quatre rectangles de même épaisseur, régulièrement espacés, alignés
# sur une même arête et de longueurs variables — la signature d'une série de barres, qu'aucune
# boîte d'un schéma ne reproduit (essai sur 176 pages : sans la régularité, 14 schémas accusés).
RE_CHIFFRE_CLE = re.compile(
    r"^(?:kpi(?:[-_](?:card|carte|item|box|tile|block|cell))?|tuile|chiffre(?:[-_]cle)?|indicateur"
    r"|metrics?|metric[-_]card|key[-_]?figure|stat[-_](?:card|tile|box|item))$", re.I)
L39_MOTIF_MIN = 8   # caractères : un motif dit pourquoi, `="1"` ou `="ok"` ne le dit pas


# --- L40 : le budget de mots d'une section de contenu (TF-2813) ---------------------------------
# LE FAIT. Revue L99 du 14/11/2026 (run forge-digit-ai-fr, ledger seq 177) : aucun budget de mots ne bornait
# le texte hors de la présentation ; la page publiée faisait lire 1 910 mots à son visiteur, dont une phrase
# qui définissait un mot du commanditaire. Récidive de TF-1142, TF-1283, TF-1751 et TF-2346. Le skill
# prompt-analyzer-l99 prescrit désormais le budget au prompt ; L40 le MESURE sur la page produite.
# LA DÉCLARATION. Le budget est un contrat que la page ou son gabarit signe : `data-budget-mots="N"` sur
# `<html>`, `<body>`, `<main>` ou tout élément qui n'est pas une section (mots par section), `data-budget-mots`
# SANS valeur (ou `defaut`) pour le budget par défaut, `data-budget-mots-total="N"` pour le texte de toute la
# page. Sans déclaration, la page n'est pas jugée (le gabarit boilerplate la porte, donc toute page née de lui
# l'est) : ajouter la règle ne fait rougir aucune page existante.
# LA VALEUR PAR DÉFAUT : 250 mots par section. Source : le 06/12/2026, lot h2, 300 sections de niveau 2 des
# gabarits de documents du pilot (`gabarits/documents/*/GABARIT.md` et `SQUELETTE.md`, 33 fichiers dont les
# commentaires HTML et les blocs de code sont retirés ; mots comptés comme `wc -w`) : médiane 95, 75e centile
# 193, 90e centile 248, maximum 1 274. 250 est le 90e centile arrondi : 9 sections de gabarit sur 10 le tiennent.
# CE QUI SE COMPTE : le texte lu dans la section elle-même (une sous-section se compte à part), hors script,
# style, template, svg, table, pre et nav. Les mots d'un tableau, d'un bloc de code ou d'un schéma ne sont pas
# comptés : le budget borne la prose, que le visiteur lit d'un trait.
# L'EXEMPTION. Une section qui relève SON budget au-delà de celui de la page porte `data-budget-mots="N"` ET
# `data-budget-mots-motif="<raison, 8 caractères au moins>"` : l'écart voulu se dit, il ne se tait pas.
BUDGET_MOTS_DEFAUT = 250
L40_MOTIF_MIN = 8
BALISES_HORS_COMPTE_MOTS = ("script", "style", "template", "svg", "table", "pre", "nav", "noscript")


def _budget_mots(valeur):
    """Le budget lu dans la valeur d'un `data-budget-mots` : (nombre, None), ou (None, motif de refus)."""
    v = (valeur or "").strip().lower()
    if v in ("", "defaut", "défaut"):
        return BUDGET_MOTS_DEFAUT, None
    if v.isdigit() and int(v) >= 1:
        return int(v), None
    return None, f"valeur illisible « {valeur[:20]} » (un entier d'au moins 1, ou vide pour le défaut de {BUDGET_MOTS_DEFAUT})"


def _mots_lus(n, sans_sections=True):
    """Les mots que le visiteur lit dans `n`, comptés comme `wc -w`, hors balises non comptées ;
    avec `sans_sections`, le texte d'une sous-section n'est pas celui de son parent."""
    total = 0
    for e in n.enfants:
        if isinstance(e, str):
            total += len(e.split())
        elif e.tag in BALISES_HORS_COMPTE_MOTS or (sans_sections and e.tag == "section"):
            continue
        else:
            total += _mots_lus(e, sans_sections)
    return total


def _l39_nombre(v):
    m = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*(?:px)?\s*", v or "")
    return float(m.group(1)) if m else None


def _l39_decalage(n, svg):
    """Cumul des `translate()` des groupes entre le rectangle et son <svg> (seule transformation lue)."""
    dx = dy = 0.0
    for anc in n.ancetres():
        if anc is svg:
            break
        m = re.search(r"translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)", anc.att("transform") or "")
        if m:
            dx += float(m.group(1))
            dy += float(m.group(2) or 0)
    return dx, dy


def _l39_serie_reguliere(groupe, i_pos, i_ep, i_long):
    """>= 4 rectangles de même épaisseur (± 2), à pas régulier (± 15 %), de >= 3 longueurs distinctes."""
    meilleure = []
    restants = sorted(groupe, key=lambda r: r[i_ep])
    amas = []
    for r in restants:
        if amas and r[i_ep] - amas[-1][0][i_ep] <= 2:
            amas[-1].append(r)
        else:
            amas.append([r])
    for g in amas:
        g = sorted(g, key=lambda r: r[i_pos])
        if len(g) < 4:
            continue
        pas = sorted(g[i + 1][i_pos] - g[i][i_pos] for i in range(len(g) - 1))
        m = pas[len(pas) // 2]
        if m <= 0:
            continue
        chaine = [g[0]]
        for r in g[1:]:
            if abs((r[i_pos] - chaine[-1][i_pos]) - m) <= max(2.0, 0.15 * m):
                chaine.append(r)
        if len(chaine) >= 4 and len({round(r[i_long]) for r in chaine}) >= 3 and len(chaine) > len(meilleure):
            meilleure = chaine
    return meilleure


def _l39_barres(svg):
    """('vertical' | 'horizontal', nombre de barres) si le <svg> trace une série de barres à la main."""
    rects = []
    for r in svg.descendants():
        if r.tag != "rect":
            continue
        w, h = _l39_nombre(r.att("width")), _l39_nombre(r.att("height"))
        x = _l39_nombre(r.att("x")) if r.att("x") is not None else 0.0
        y = _l39_nombre(r.att("y")) if r.att("y") is not None else 0.0
        if None in (w, h, x, y) or w < 2 or h < 2:
            continue
        dx, dy = _l39_decalage(r, svg)
        rects.append((x + dx, y + dy, w, h))
    par_base, par_gauche = {}, {}
    for r in rects:
        par_base.setdefault(round(r[1] + r[3]), []).append(r)
        par_gauche.setdefault(round(r[0]), []).append(r)
    for g in par_base.values():
        b = _l39_serie_reguliere(g, 0, 2, 3)
        if b:
            return "vertical", len(b)
    for g in par_gauche.values():
        b = _l39_serie_reguliere(g, 1, 3, 2)
        if b:
            return "horizontal", len(b)
    return None


def _l39_motif(noeuds):
    """Le motif d'exemption `data-hors-composant` posé sur l'un des noeuds ou leurs ancêtres, ou None."""
    for n in noeuds:
        for x in [n, *n.ancetres()]:
            v = (x.att("data-hors-composant") or "").strip()
            if v:
                return v
    return None


def _glose_de_renvoi(porteur, ids_page) -> bool:
    """L18 (jeton) — le renvoi RÉSOUT-il ? title, aria-label, aria-describedby vers une cible présente, lien interne
    vers une ancre présente, ou `data-code-glose`, sur l'élément porteur ou un de ses ancêtres."""
    for n in [porteur, *porteur.ancetres()]:
        if (n.att("title") or "").strip() or (n.att("aria-label") or "").strip():
            return True
        cible = (n.att("aria-describedby") or "").strip()
        if cible and any(c in ids_page for c in cible.split()):
            return True
        href = (n.att("href") or "").strip()
        if href.startswith("#") and href[1:] in ids_page:
            return True
        if (n.att("data-code-glose") or "").strip():
            return True
    return False


def check_lisibilite(html: str, a: Arbre):
    fails, warns = [], []
    ids = index_ids(a)
    css = regles_css(a.styles)
    toc = _sommaire(a)

    # --- L1 : zéro texte tronqué -----------------------------------------
    coupes = []
    for txt, porteur in a.textes:
        t = txt.rstrip()
        if not RE_COUPE.search(t):
            continue
        if any("data-ellipse-ok" in n.attrs
               for n in [porteur, *porteur.ancetres()]):
            continue
        coupes.append((t.strip()[-48:], porteur.chemin()))
    for extrait, ou in coupes[:6]:
        fails.append(f'L1 texte tronqué : « …{extrait} » ({ou}).')
    if len(coupes) > 6:
        fails.append(f"L1 texte tronqué : {len(coupes) - 6} autre(s) occurrence(s).")

    # --- L1 (suite) : aucune ligne n'ouvre sur une ponctuation -------------
    # Signature d'un assemblage cassé : un producteur insère un élément AU MILIEU
    # d'une phrase, l'élément est stylé en bloc, et la ponctuation qui suivait se
    # retrouve seule en tête de ligne. Constaté en production : « Le blocage
    # principal — », puis le titre du nœud, puis « . La fusion à opérer… ». Le
    # point est orphelin, la phrase coupée en deux, et rien ne le signalait.
    # TF-0488 (22/08/2026) — LE SUJET D'UN SÉLECTEUR EST SON DERNIER COMPOSANT, PAS LE PREMIER.
    # La collecte lisait `re.match(r"^([a-z]...)", sélecteur)` et ramassait TOUTES les classes du
    # sélecteur. Sur `a.kpi .kpi-label { display: flex }` elle capturait donc « a » et « .kpi »,
    # alors que le display s'applique à `.kpi-label` — le descendant. Conséquence : `a` entrait
    # dans l'ensemble des blocs, et TOUTE ponctuation suivant un lien devenait une faute.
    #
    # MESURÉ chez un produit : six échecs bloquants d'un coup sur des phrases parfaitement formées
    # du type « … voir la <a>matrice 7.2</a>. ». Et le message ne pouvait pas mettre sur la voie :
    # il désignait la PHRASE, jamais le sélecteur qui l'avait rendue fautive. Contournement subi :
    # réécrire huit sélecteurs pour qu'ils commencent par une classe — c'est-à-dire déformer la
    # feuille de style pour plaire au contrôle.
    #
    # On découpe donc sur les combinateurs (espace, `>`, `+`, `~`), on garde le DERNIER compound,
    # et on retient AUSSI quel sélecteur a fait entrer chaque jeton : le message le nomme.
    # LA CONTRAINTE D'ANCÊTRE SE RÉSOUT, ELLE NE SE JETTE PAS (TF-0683, mesure du 26/08/2026).
    #
    # Le correctif précédent (TF-0488) avait raison de retenir le DERNIER compound d'un sélecteur :
    # dans `.kpi-label a`, c'est bien `a` qui reçoit le display. Mais il jetait tout ce qui
    # précédait — et un jeton `a` mis dans un ensemble plat rend BLOC TOUT `<a>` DU DOCUMENT.
    #
    # MESURE SUR PIÈCE : un livrable recevait six constats L1 attribués au sélecteur `.toc a`, sur
    # des liens dont AUCUN n'est descendant du `<nav class="toc">` — celui-ci fermant à l'octet
    # 35102 quand les liens incriminés commencent à 35661. Dans un navigateur, la règle ne
    # s'applique à aucun d'eux.
    #
    # CE QUE COÛTAIT LE FAUX POSITIF, et c'est pire que le bruit : les deux seuls gestes qui
    # rendaient le livrable vert étaient de RETIRER des liens d'une prose où ils ont un sens, ou de
    # RENOMMER une classe de sommaire pour tromper le contrôle. Les deux dégradent le document —
    # or L1 existe précisément pour protéger la prose. Un contrôle dont la seule issue est la
    # dégradation de ce qu'il juge travaille contre son propre objet.
    #
    # LE RISQUE INVERSE EST NOMMÉ ET TRAITÉ : un matcher trop strict laisserait passer une vraie
    # coupure. Les sélecteurs qu'on ne sait pas évaluer — pseudo-classes, attributs, combinateurs
    # de fratrie — restent donc PERMISSIFS (le sujet seul suffit à déclarer le bloc), mais ils ne
    # sont plus NOMMÉS comme cause : dès qu'un contrôle dit POURQUOI, il en répond, et accuser la
    # mauvaise pièce envoie corriger au mauvais endroit avec l'autorité d'un constat mesuré.
    BLOCS_PAR_DEFAUT = {"p", "div", "section", "li", "dd", "dt", "h1", "h2", "h3", "h4",
                        "ul", "ol", "dl", "table", "details", "summary", "nav", "header",
                        "footer", "main", "article", "aside", "blockquote", "figure"}

    def _decouper(sel):
        """`.toc > ul a` -> (['.toc', 'ul', 'a'], ['>', ' ']). Combinateurs conservés."""
        parties, comb, tampon, i = [], [], "", 0
        while i < len(sel):
            c = sel[i]
            if c in ">+~":
                if tampon.strip():
                    parties.append(tampon.strip())
                    comb.append(c)
                tampon, i = "", i + 1
            elif c.isspace():
                j = i
                while j < len(sel) and sel[j].isspace():
                    j += 1
                if j < len(sel) and sel[j] in ">+~":
                    i = j
                    continue
                if tampon.strip():
                    parties.append(tampon.strip())
                    comb.append(" ")
                tampon, i = "", j
            else:
                tampon, i = tampon + c, i + 1
        if tampon.strip():
            parties.append(tampon.strip())
        return parties, comb

    # TF-1144 (16/09/2026, lot Produit-64 20260916a, retour RD-4) — LA RÈGLE QUE L16 PRESCRIT
    # DANS SON MESSAGE DE REFUS FAISAIT ÉCHOUER L1 SUR SIX PASSAGES DE PROSE INTACTS.
    #
    # LE FAIT. Une fenêtre modale à deux onglets déclare le motif ARIA attendu. L16 refuse la page
    # tant que la feuille ne porte pas la règle qu'il nomme lui-même : `[role="tabpanel"][hidden]
    # { display: block }` sous `@media print`. La règle a été posée MOT POUR MOT. Au contrôle
    # suivant : SIX échecs bloquants L1 « ponctuation orpheline », tous sur de la prose intacte,
    # chacun nommant ce même sélecteur « retenu SANS vérification de sa contrainte d'ancêtre ».
    #
    # LE MÉCANISME. Un compound portant `[ ] : ( ) *` était déclaré NON ÉVALUABLE, donc traité en
    # PERMISSIF, et `_compound_matche` décidait seul. Sur `[role="tabpanel"][hidden]` cette
    # fonction ne trouvait NI balise NI classe NI identifiant à vérifier et renvoyait VRAI POUR
    # TOUT ÉLÉMENT du document : chaque <a>, <strong> et <code> devenait un bloc, et L1 accusait
    # la prose qui les entourait. Le contournement subi a été de préfixer le sélecteur d'une
    # classe — un geste écrit NULLE PART, trouvé en lisant la source de l'oracle, pas son message.
    #
    # LE REMÈDE, ET IL RENFORCE. Un sélecteur d'attribut n'est pas un état inconnu : l'arbre porte
    # les attributs. On les ÉVALUE donc, au lieu de renoncer — la chaîne d'ancêtres redevient
    # vérifiée sur ces sélecteurs-là, et le contrôle devient plus précis, pas plus indulgent. Ce
    # qui reste hors de portée (pseudo-classes, `*`, forme d'attribut non reconnue) garde la voie
    # permissive, mais celle-ci n'a plus le droit de retenir TOUT : un compound sans le moindre
    # point d'ancrage vérifiable ne retient plus rien (G-2 : c'est le choix sûr, l'inverse de
    # l'ancien).
    RE_ATTR_SEL = re.compile(
        r"\[\s*([\w:.-]+)\s*(?:([~|^$*]?=)\s*(\"[^\"]*\"|'[^']*'|[^\]\s]+)\s*)?"
        r"(?:[iIsS]\s*)?\]")

    def _contraintes_attr(compound):
        """Les contraintes d'attribut d'un compound, ou None si l'une n'est pas lisible."""
        if "[" not in compound and "]" not in compound:
            return []
        if RE_ATTR_SEL.sub("", compound).count("[") or RE_ATTR_SEL.sub("", compound).count("]"):
            return None                      # forme non reconnue : on ne devine pas
        out = []
        for m in RE_ATTR_SEL.finditer(compound):
            val = m.group(3) or ""
            if val[:1] in ("\"", "'") and val[-1:] == val[:1]:
                val = val[1:-1]
            out.append((m.group(1).lower(), m.group(2), val))
        return out

    def _attr_matche(n, nom, op, val):
        brut = n.attrs.get(nom)
        if brut is None:
            return False
        if op is None:
            return True                      # [hidden] : la présence suffit
        if op == "=":
            return brut == val
        if op == "^=":
            return bool(val) and brut.startswith(val)
        if op == "$=":
            return bool(val) and brut.endswith(val)
        if op == "*=":
            return bool(val) and val in brut
        if op == "~=":
            return bool(val) and val in brut.split()
        if op == "|=":
            return brut == val or brut.startswith(val + "-")
        return False

    def _compound_matche(n, compound):
        mt = re.match(r"^([a-zA-Z][\w-]*)", compound)
        if mt and n.tag != mt.group(1).lower():
            return False
        for cl in re.findall(r"\.([A-Za-z_][\w-]*)", compound):
            if cl not in n.classes():
                return False
        for idv in re.findall(r"#([A-Za-z_][\w-]*)", compound):
            if n.att("id") != idv:
                return False
        for nom, op, val in (_contraintes_attr(compound) or []):
            if not _attr_matche(n, nom, op, val):
                return False
        return True

    # Un compound est évaluable s'il ne porte que tag, classes, id et sélecteurs d'attribut
    # LISIBLES. Une pseudo-classe ou `*` dépend d'un état que ce contrôle ne connaît pas.
    def _evaluable(compound):
        if re.search(r"[:()*]", compound):
            return False
        return _contraintes_attr(compound) is not None

    def _ancre_quelque_chose(compound):
        """Le compound porte-t-il de quoi retenir un élément PLUTÔT QUE TOUS ? (TF-1144)"""
        if re.match(r"^[a-zA-Z][\w-]*", compound):
            return True
        if re.search(r"[.#][A-Za-z_][\w-]*", compound):
            return True
        return bool(_contraintes_attr(compound))

    regles = []          # (parties, combinateurs, sélecteur source, vérifiable)
    for sel, d in css:
        if d.get("display") in ("block", "flex", "grid", "table", "list-item"):
            for morceau in sel.split(","):
                m = morceau.strip()
                if not m:
                    continue
                parties, comb = _decouper(m)
                if not parties:
                    continue
                verifiable = all(_evaluable(p) for p in parties) and all(c in (" ", ">") for c in comb)
                regles.append((parties, comb, m, verifiable))

    def _chaine_matche(n, parties, comb):
        if not _compound_matche(n, parties[-1]):
            return False
        courant = n
        for k in range(len(parties) - 2, -1, -1):
            if comb[k] == ">":
                courant = courant.parent
                if courant is None or not _compound_matche(courant, parties[k]):
                    return False
            else:
                courant = courant.parent
                while courant is not None and not _compound_matche(courant, parties[k]):
                    courant = courant.parent
                if courant is None:
                    return False
        return True

    def _regle_qui_applique(n):
        """La règle VÉRIFIÉE qui met `n` en bloc, sinon la règle PERMISSIVE, sinon None."""
        for parties, comb, source, verifiable in regles:
            if verifiable and _chaine_matche(n, parties, comb):
                return source, True
        for parties, comb, source, verifiable in regles:
            # TF-1144 — la voie permissive n'a plus le droit de retenir TOUT. Un compound sans le
            # moindre point d'ancrage vérifiable (ni balise, ni classe, ni identifiant, ni
            # contrainte d'attribut lisible) ne retient plus aucun élément : six échecs bloquants
            # L1 sur de la prose intacte ont été payés pour l'inverse.
            if not verifiable and _ancre_quelque_chose(parties[-1]) \
                    and _compound_matche(n, parties[-1]):
                return source, False
        return None, False

    def est_bloc(n):
        if n.tag in BLOCS_PAR_DEFAUT:
            return True
        return _regle_qui_applique(n)[0] is not None

    # Le sélecteur fautif, pour que le message mette sur la voie (TF-0488). Une règle qui désigne
    # la phrase oblige à deviner ; une règle qui nomme le sélecteur se corrige en une lecture.
    # Depuis TF-0683, elle ne nomme QUE ce qu'elle a vérifié.
    def pourquoi_bloc(n):
        source, verifie = _regle_qui_applique(n)
        if source and verifie:
            return f" (mis en bloc par le sélecteur « {source} »)"
        if source:
            return (f" (sélecteur « {source} » retenu SANS vérification de sa contrainte "
                    "d'ancêtre : il porte une pseudo-classe, un attribut ou un combinateur "
                    "de fratrie)")
        return " (élément de bloc par défaut du langage)"

    orphelines = []
    for parent in [a.racine, *a.racine.descendants()]:
        if parent.tag in ("script", "style"):
            continue
        prec = None
        for e in parent.enfants:
            if isinstance(e, Noeud):
                prec = e
                continue
            t = e.lstrip()
            if t and t[0] in ".,;:!?…" and prec is not None and est_bloc(prec):
                orphelines.append((t[:44], prec.chemin(), pourquoi_bloc(prec)))
            if e.strip():
                prec = None
    for extrait, ou, cause in orphelines[:6]:
        fails.append(f"L1 ponctuation orpheline : une ligne s'ouvre sur « {extrait} » "
                     f"après l'élément de bloc {ou}{cause} — la phrase a été coupée par "
                     "l'insertion d'un élément en son milieu.")

    # --- L11 : aucun littéral de langage dans le texte visible ------------
    # `null` n'est pas un mot français. Quand il apparaît, une valeur non
    # renseignée a traversé le producteur sans être traitée : le lecteur reçoit
    # l'aveu d'un trou, formulé dans un langage qui n'est pas le sien.
    # TF-1590 (lot Produit-02 20261001b, RT-116) — « None » EST AUSSI UN MOT ANGLAIS. Une page
    # en anglais écrivait « No. None of the restaurants we have tested is on the Mont itself. » :
    # L11 la jugeait fuite de la valeur Python, et le producteur a réécrit une phrase correcte
    # pour obtenir un vert. Exemption ÉTROITE : la page déclare lang="en…", le jeton est « None »
    # (pas « NONE », pas « null ») et il est SUIVI d'un mot en minuscule — il ouvre une phrase
    # (« None of… », « None is… »). Une cellule `<td>None</td>` ou « Valeur : None » reste jugée.
    html_lang = next((n.att("lang") or "" for n in a.racine.descendants() if n.tag == "html"), "")
    page_en = html_lang.strip().lower().startswith("en")
    fuites = []
    for txt, porteur in a.textes:
        for m in RE_LITTERAL.finditer(txt):
            if page_en and m.group(1) == "None" and re.match(r"\s+[a-z]", txt[m.end(1):]):
                continue
            # L'exemption « code » vaut pour le porteur ET ses ancetres : un litteral dans
            # <pre><span>…</span></pre> est cite, pas fuite (l exemption ne regardait que le
            # porteur direct — trouve le 15/08 en instruisant TF-0227).
            if _cite(porteur):
                continue
            if any("data-litteral-ok" in n.attrs
                   for n in [porteur, *porteur.ancetres()]):
                continue
            fuites.append((m.group(1), porteur.chemin()))
    vus_f = {}
    for jeton, ou in fuites:
        vus_f.setdefault(jeton, [0, ou])
        vus_f[jeton][0] += 1
    for jeton, (n, ou) in list(vus_f.items())[:6]:
        # RA-3 (13/08) : un littéral porté par body/html nu est le symptôme classique d'un
        # <script> fermé prématurément (son code devient du texte) — dire où chercher évite
        # l'aller-retour de diagnostic constaté sur le livrable Produit-10.
        indice = (" Porteur « body/html » : symptôme classique d'un <script> fermé "
                  "prématurément (séquence </script> non échappée — voir A1-bis)."
                  if ou.replace("html > ", "").startswith("body") else "")
        fails.append(f"L11 littéral de langage dans le texte visible : « {jeton} » "
                     f"× {n} ({ou}) — une valeur non renseignée doit être traitée "
                     f"par le producteur, pas rendue telle quelle.{indice}")

    # --- L2 : largeur de lecture ------------------------------------------
    # TF-1371 — `porteurs` n'est plus une liste de six noms convenus : `body`/`html` restent
    # toujours valides (la bride peut s'écrire directement dessus), et le conteneur principal RÉEL
    # de CETTE page s'y ajoute, repéré par sa position (`conteneur_principal`), quel que soit son
    # nom de balise, d'id ou de classe.
    porteurs = {"body", "html"}
    principal = conteneur_principal(a)
    if principal is not None:
        porteurs.add(principal.tag)
        if principal.att("id"):
            porteurs.add("#" + principal.att("id"))
        porteurs.update("." + c for c in principal.classes())
    for sel, d in css:
        if not any(p in sel for p in porteurs):
            continue
        # Un plafond px NU est un échec quel que soit sa valeur : il tombe sous 75 %
        # de la fenêtre sur un écran assez grand (règle 75-100 %, décision 13/08).
        v = _px(d.get("max-width"))
        if v is not None:
            fails.append(
                f"L2 largeur de lecture bridée : `{sel} {{ max-width:{int(v)}px }}` — "
                "le conteneur occupe 75-100 % de la fenêtre : utiliser "
                "clamp(75vw,1680px,92vw). Une colonne de lecture plus étroite passe par l'UNE des "
                "trois sorties que render_page.py accepte (TF-3102) : la colonne centrée "
                "(.chap.lire, margin-inline:auto) ou un voisin utile à sa droite ; la page de "
                "données (data-page=\"donnees\" sur sa racine, bride retirée) ; la colonne étroite "
                "à dessein (data-colonne-ok=\"<raison>\" sur le conteneur brideur lui-même, jamais "
                "sur <main> qui occupe la largeur). Ne borne ni la prose en ch ni le conteneur à une "
                "largeur fixe en px : render_page.py l'accuse.")

    # --- L3 : toute valeur porte sa légende -------------------------------
    def legende_visible(n):
        for e in n.descendants():
            if e.tag == "small" or e.classes() & {"legende", "kpi-d", "val-d"}:
                if len(e.texte_propre()) >= 12:
                    return True
        return False

    def decrit_par(n):
        cible = ids.get((n.att("aria-describedby") or "").split()[0]
                        if n.att("aria-describedby") else "")
        return cible is not None and len(cible.texte_propre()) >= 20

    def couvert_par_descendant(n):
        # TF-0233 (15/08) : un conteneur-valeur dont un DESCENDANT porte la légende est
        # couvert — le lecteur atteint la légende par le chiffre que le conteneur
        # contient ; exiger une seconde légende sur le conteneur forçait la duplication
        # (deux échecs L3 pour un seul chiffre, dont un insatisfiable sans redite).
        # Arbitrage : la légende est atteignable depuis N'IMPORTE QUEL descendant.
        for e in n.descendants():
            if e is n:
                continue
            if (e.att("title") or "").strip() or (e.att("aria-label") or "").strip() \
                    or decrit_par(e):
                return True
        return False

    def bareme_de_colonne(n):
        """RA-4 (retour Produit-10, 13/08) : quand toute une COLONNE partage le même barème
        (86 cellules N/M sur un mapping), le déclarer une fois sur le <th> suffit — l'exiger
        sur chaque cellule alourdit la page sans rien apprendre de plus au lecteur."""
        td = n if n.tag == "td" else next((a for a in n.ancetres() if a.tag == "td"), None)
        if td is None or td.parent is None:
            return False
        rang = [e for e in td.parent.enfants
                if isinstance(e, Noeud) and e.tag in ("td", "th")]
        idx = rang.index(td)
        table = next((a for a in td.ancetres() if a.tag == "table"), None)
        if table is None:
            return False
        for th in (e for e in table.descendants() if e.tag == "th"):
            freres = [x for x in th.parent.enfants
                      if isinstance(x, Noeud) and x.tag in ("th", "td")]
            if freres.index(th) == idx and decrit_par(th):
                return True
        return False

    def bareme_de_groupe(n):
        """TF-0231 (reconstat de TF-0170, lot Produit-10 du 14/08) — ARBITRAGE.

        La question posée : L3 vaut-elle pour tout `N / M` de la page, ou pour les seules
        cellules de tableau ? Elle s'est posée parce que la règle a exigé un barème sur deux
        valeurs d'INDICATEUR (`9 / 85`, `8 / 12`), pas sur des cellules.

        Décision : **la portée ne se réduit pas**. Un KPI est le chiffre le plus lu d'une
        page — souvent le seul — et c'est là qu'une valeur sans échelle trompe le plus. La
        restreindre aux `td` exempterait précisément les valeurs de première lecture. Le
        contournement retenu par le run (un barème dédié) « a d'ailleurs amélioré le
        document » : la règle avait raison sur le fond.

        Ce qui manquait n'était pas de la portée mais de l'ERGONOMIE : une colonne peut
        déclarer son barème une fois sur le `<th>` (RA-4), un groupe d'indicateurs n'avait
        aucun équivalent et devait le répéter sur chacun. Un barème porté par le conteneur du
        groupe vaut donc pour les valeurs qu'il contient — même raisonnement que la colonne,
        même exigence de fond, un seul endroit où l'écrire.
        """
        return any(decrit_par(anc) for anc in n.ancetres())

    def entete_de_colonne(td):
        """Les textes des `<th>` d'en-tête qui titrent la colonne de cette cellule (TF-1904)."""
        if td.parent is None:
            return []
        rang = [e for e in td.parent.enfants
                if isinstance(e, Noeud) and e.tag in ("td", "th")]
        table = next((x for x in td.ancetres() if x.tag == "table"), None)
        if td not in rang or table is None:
            return []
        idx = rang.index(td)
        premiere = next((t for t in table.descendants() if t.tag == "tr"), None)
        out = []
        for th in (e for e in table.descendants() if e.tag == "th"):
            if th.parent is None or th.parent is td.parent:
                continue
            if not (th.parent is premiere or any(x.tag == "thead" for x in th.ancetres())):
                continue
            freres = [x for x in th.parent.enfants
                      if isinstance(x, Noeud) and x.tag in ("th", "td")]
            if th in freres and freres.index(th) == idx:
                out.append(th.texte_propre())
        return out

    def date_jjmm(n):
        """TF-1904 (RA-15, lot Produit-79 20261018a) — une DATE « JJ/MM » n'est pas une note « N/M ».

        LE FAIT. Un rapport HTML portait des dates de semaine (`12/10`, `19/10`) en cellule : 16
        échecs L3 bloquants, lus comme des notes `12 sur 10`. Levés en ajoutant une légende de
        colonne qui n'apprenait rien au lecteur — qui lisait des dates.

        LA MESURE. Deux preuves, jamais la forme seule (`5/10` est aussi une note) :
          · `<time datetime="…">` sur la valeur, un de ses ancêtres ou un de ses descendants : la
            page DIT que c'est une date, quelle que soit la colonne ;
          · à défaut, la valeur est un JJ/MM plausible (jour 1-31, mois 1-12) ET l'en-tête de sa
            colonne nomme une date (date, semaine, jour, période, échéance, début, fin…) sans
            nommer une note (note, score, sur, indice, taux, rang…). « du » et « au » ne valent
            qu'en en-tête entier (« Note du jury » nomme une note, pas une date).
        """
        if any(x.tag == "time" and (x.att("datetime") or "").strip()
               for x in [n, *n.ancetres(), *n.descendants()]):
            return True
        m = RE_JJMM.match(n.texte_propre() or "")
        if not m or not (1 <= int(m.group(1)) <= 31 and 1 <= int(m.group(2)) <= 12):
            return False
        td = n if n.tag == "td" else next((x for x in n.ancetres() if x.tag == "td"), None)
        if td is None:
            return False
        for libelle in entete_de_colonne(td):
            t = unicodedata.normalize("NFD", libelle or "")
            t = "".join(c for c in t if unicodedata.category(c) != "Mn").lower()
            if RE_ENTETE_NOTE.search(t):
                continue
            if RE_ENTETE_DATE.search(t) or RE_ENTETE_DATE_ENTIER.match(t):
                return True
        return False

    def declencheur_valeur(cl):
        """TF-1962 (RT-11, lot Produit-84 20261019c) — NOMMER la classe réservée qui déclenche L3.

        LE FAIT PAYÉ. Une page de données portait des cellules `class="pv"` (une classe de mise en
        page) : 95 échecs « valeur sans légende », aucun ne disait que c'était la CLASSE qui
        déclenchait le contrôle. `pv` figure dans CL_VALEUR (ligne 151 de ce script) ; l'auteur a dû
        lire le code de l'oracle pour le savoir. Un contrôle qui échoue sur un marqueur réservé le
        nomme, avec la liste des marqueurs réservés (références/lisibilite.md, § L3).
        """
        trouvees = sorted(cl & CL_VALEUR)
        return (f" Déclenché par la classe réservée « {trouvees[0] if trouvees else ''} » (classes de valeur "
                f"réservées : {', '.join(sorted(CL_VALEUR))}). Si elle ne désigne ici que de la mise en "
                "page, la renommer : une classe hors de cette liste n'est pas jugée ; sinon légender "
                "la valeur.")

    def declencheur_score(n, cl):
        """TF-1962 — ce qui a fait lire cet élément comme un SCORE (classe réservée, ou forme « N/M »)."""
        if cl & CL_SCORE:
            return (f" Déclenché par la classe réservée « {sorted(cl & CL_SCORE)[0]} » (classes de score "
                    f"réservées : {', '.join(sorted(CL_SCORE))}, et « note » suivie d'un chiffre n/m). "
                    "Si elle ne désigne ici que de la mise en page, la renommer.")
        if cl & CL_SCORE_AMBIGUE:
            return (" Déclenché par la classe « note » portée par un texte de la forme « n/m » "
                    "(un encadré de remarque s'écrit .card.note ou .card.encadre).")
        return (f" Déclenché par la FORME « n/m » du texte (balise {n.tag}), qui se lit comme une note "
                "sur un barème.")

    vus = set()
    for n in a.racine.descendants():
        cl = n.classes()
        est_score = bool(cl & CL_SCORE) or (
            bool(cl & CL_SCORE_AMBIGUE) and bool(RE_NM.match(n.texte_propre() or ""))) or (
            RE_NM.match(n.texte_propre() or "") and n.tag in ("span", "b", "strong", "td", "em"))
        est_valeur = bool(cl & CL_VALEUR)
        # TF-2825 (factory-digit-ai-fr, 15/11/2026) — UN MARQUEUR DECORATIF N'EST PAS UNE VALEUR. Une pastille de couleur posee a cote du
        # texte qui dit le statut (`<span class="pastille" aria-hidden="true"></span>`) a ete renommee `station-statut` pour passer L3 : le
        # mot « pastille » est reserve, mais un element declare decoratif (aria-hidden="true", lui-meme ou un ancetre) ET sans aucun
        # texte visible ne porte aucune valeur a legender. Une pastille qui montre un texte (« 12 »), ou qui n'est pas declaree
        # decorative (une couleur seule est une valeur sans legende), reste jugee.
        if est_valeur and not (n.texte_propre() or "").strip() and any(
                (x.att("aria-hidden") or "").strip().lower() == "true" for x in [n, *n.ancetres()]):
            est_valeur = False
        if not (est_score or est_valeur):
            continue
        if id(n) in vus:
            continue
        vus.add(id(n))
        # TF-1904 : une date n'est pas un score — sauf si la page l'a déclarée score par classe.
        if est_score and not est_valeur and not (cl & (CL_SCORE | CL_SCORE_AMBIGUE)) \
                and date_jjmm(n):
            continue
        libelle = (n.texte_propre() or n.tag)[:40]
        if est_score:
            # Un barème n'est pas un tooltip : il doit exister DANS la page, donc
            # survivre au PDF, et être atteignable par aria-describedby — porté par la
            # cellule, OU une fois par le th d'une colonne homogène (RA-4), OU une fois
            # par le conteneur d'un groupe d'indicateurs (TF-0231).
            if not decrit_par(n) and not bareme_de_colonne(n) and not bareme_de_groupe(n):
                if n.att("aria-describedby"):
                    fails.append(f'L3 barème introuvable ou trop court pour « {libelle} » '
                                 f'(aria-describedby="{n.att("aria-describedby")}").'
                                 + declencheur_score(n, cl))
                else:
                    fails.append(f'L3 valeur sans barème lié : « {libelle} » — '
                                 f'aria-describedby vers la légende attendu ({n.chemin()}). '
                                 'Si c\'est une DATE « JJ/MM » : <time datetime="AAAA-MM-JJ"> '
                                 "sur la valeur, ou un en-tête de colonne qui nomme la date."
                                 + declencheur_score(n, cl))
        else:
            t, al = n.att("title"), n.att("aria-label")
            if (t is not None and not t.strip()) or (al is not None and not al.strip()):
                fails.append(f'L3 légende VIDE sur « {libelle} » — un title="" annonce une '
                             f"explication et n'en donne aucune ({n.chemin()})."
                             + declencheur_valeur(cl))
            # TF-0231 : la légende de groupe vaut pour les valeurs du groupe, comme le
            # barème de groupe ci-dessus. Sans ce parallèle, l'ergonomie annoncée ne
            # marcherait pour AUCUN indicateur — un KPI est toujours une « valeur », et il
            # aurait fallu répéter la même phrase sur chacun.
            elif not (t and t.strip()) and not (al and al.strip()) \
                    and not decrit_par(n) and not legende_visible(n) \
                    and not bareme_de_groupe(n) and not couvert_par_descendant(n):
                # RT-118 (Produit-02, 03/10) : le message nommait `title` en premier, et la voie la
                # plus courte devenait la règle — des infobulles posées pour passer L3, qui
                # répétaient la page. Le porteur recommandé est nommé d'abord.
                fails.append(f'L3 valeur sans légende : « {libelle} » — porteur recommandé : '
                             "aria-describedby vers une légende VISIBLE de la page (elle survit "
                             "au PDF et s'atteint au doigt) ; à défaut légende visible, aria-label "
                             "ou title — et une infobulle porte un complément, jamais une redite "
                             f"de la page (L3 bis) ({n.chemin()})." + declencheur_valeur(cl))

    # --- L3 (suite) : une colonne CALCULÉE publie sa formule ---------------
    # Un score classe tout le reste. Sans sa formule, le lecteur doit croire sur
    # parole la seule colonne qui décide de l'ordre. Le barème d'un score calculé,
    # c'est son mode de calcul — pas la description de ses crans.
    for th in [n for n in a.racine.descendants() if n.tag == "th"]:
        libelle = th.texte_propre()
        if not RE_TH_SCORE.match(libelle):
            continue
        # TF-1743 (lot Produit-03 20260908a, RA-42) — « Indice » est AUSSI, dans la maison, le
        # numéro de version d'un livrable (AAAAMMJJ suivi d'une lettre de rang, règles 4 et 5 du
        # projet). Une colonne dont TOUTES les valeurs ont cette forme n'est pas calculée : elle
        # n'a pas de formule à publier. Le même mot sur des valeurs calculées reste accusé.
        valeurs = [v for v in _valeurs_de_colonne(th) if v]
        if valeurs and all(RE_INDICE_VERSION.match(v) for v in valeurs):
            continue
        if not decrit_par(th):
            fails.append(f'L3 colonne calculée sans formule : « {libelle} » — la colonne '
                         "qui ordonne le tableau doit publier son calcul et y renvoyer "
                         "par aria-describedby.")

    # --- L3 (suite) : valeurs opaques -------------------------------------
    # Une empreinte (`3d0af44aae9a`) et un jeton codé (`ia-assistee-validation-
    # humaine`) sont écrits pour une machine. Affichés nus, ils demandent au
    # lecteur de deviner ce qu'ils désignent.
    opaques = []
    for n in a.racine.descendants():
        if n.tag not in ("dd", "td", "li", "span", "b", "code"):
            continue
        if any(isinstance(e, Noeud) for e in n.enfants):
            continue                       # feuille de texte seulement
        v = n.texte_propre()
        if not v or " " in v:
            continue
        genre = ("empreinte" if RE_EMPREINTE.match(v)
                 else "jeton codé" if RE_JETON.match(v) else None)
        if not genre:
            continue
        if n.tag == "code" or any("data-opaque-ok" in x.attrs
                                  for x in [n, *n.ancetres()]):
            continue
        aide = (n.att("title") or n.att("aria-label") or "").strip()
        if len(aide) >= 12 or decrit_par(n) or legende_visible(n):
            continue
        # Défini SUR PLACE : le jeton est immédiatement suivi de sa définition dans
        # le même élément parent — c'est exactement ce qu'est un bloc de barème.
        # Sans cette sortie, la règle condamnerait la légende qu'elle réclame.
        if n.parent is not None:
            reste = n.parent.texte_propre().replace(v, "", 1).strip(" —–-:·,;")
            if len(reste) >= 20:
                continue
        opaques.append((genre, v, n.chemin()))
    vus_o = {}
    for genre, v, ou in opaques:
        vus_o.setdefault(v, [genre, 0, ou])
        vus_o[v][1] += 1
    for v, (genre, n, ou) in list(vus_o.items())[:6]:
        fails.append(f"L3 {genre} sans légende : « {v} » × {n} ({ou}) — title, "
                     "aria-label ou barème lié attendus : cette valeur est écrite "
                     "pour une machine, pas pour un lecteur. (Déclenché par une classe "
                     "de score — sc, score, jauge, ou « note » suivie d'un chiffre — ou "
                     "par un motif chiffré « n/m » ; un encadré de remarque s'écrit "
                     ".card.note ou .card.encadre.)")

    # --- L3 bis : une infobulle qui RECOPIE sa cellule (TF-0928, 08/09) ---------------
    #
    # LE FAIT. Sur un livrable servi, 900 cellules portaient
    # `title="table et champ du rapport … : Base_Tenancy_Schedule.unit_key"` sur la cellule
    # `Base_Tenancy_Schedule.unit_key`. L3 rendait PASS sur chacune : la légende EXISTE, elle
    # fait plus de 20 caractères, elle est atteignable. Retour humain : « les tooltips doivent
    # expliquer le champ, pas recopier la cellule ». Une légende tautologique passe le contrôle
    # et n'apprend rien — c'est exactement la conformité mécanique que L7 refuse aux chapeaux,
    # et que L3 acceptait aux infobulles.
    #
    # LA MESURE. On retire de l'infobulle le libellé de sa colonne et la ponctuation ; ce qui
    # reste, comparé au texte de la cellule normalisé de la même façon, ne doit pas être le
    # même texte. La sortie est déclarative comme partout ailleurs : `data-legende-ok` sur la
    # cellule, sa colonne ou un ancêtre, pour le cas — rare mais réel — où répéter la valeur
    # est l'explication (une graphie normalisée, une transcription).
    def _th_de_colonne(td):
        """Le <th> qui titre la colonne de cette cellule, ou None."""
        if td.parent is None:
            return None
        rang = [e for e in td.parent.enfants
                if isinstance(e, Noeud) and e.tag in ("td", "th")]
        if td not in rang:
            return None
        idx = rang.index(td)
        table = next((x for x in td.ancetres() if x.tag == "table"), None)
        if table is None:
            return None
        for th in (e for e in table.descendants() if e.tag == "th"):
            if th.parent is None:
                continue
            freres = [x for x in th.parent.enfants
                      if isinstance(x, Noeud) and x.tag in ("th", "td")]
            if th in freres and freres.index(th) == idx:
                return th
        return None

    def _norme_legende(txt):
        """Minuscules, ponctuation et espaces retirés — ce qui reste est le PROPOS."""
        return re.sub(r"[^0-9a-z]+", "", (txt or "").lower())

    tautologiques = []
    for td in [n for n in a.racine.descendants() if n.tag == "td"]:
        # `data-definition` COMPTE COMME PORTEUR (TF-0954, 08/09). La regle ne lisait que les deux
        # attributs natifs ; or `data-definition` est le porteur DOCUMENTE d'une explication dans
        # ce socle (G9, L27 (colonne), references/dictionnaire-de-colonnes.md). Une page qui explique par
        # `data-definition` echappait a la regle sans rien changer au defaut : la meme tautologie,
        # sous un autre attribut. Mesure du 08/09 sur les 350 pages suivies de huit depots du parc :
        # ZERO nouveau constat — la porte s'elargit sans bruiter.
        aide = (td.att("title") or td.att("aria-label") or td.att("data-definition") or "").strip()
        cellule = td.texte_propre()
        if not aide or not cellule:
            continue
        if any("data-legende-ok" in x.attrs for x in [td, *td.ancetres()]):
            continue
        th = _th_de_colonne(td)
        if th is not None and "data-legende-ok" in th.attrs:
            continue
        reste = aide
        if th is not None:
            entete = th.texte_propre()
            if entete:
                reste = re.sub(re.escape(entete), " ", reste, flags=re.I)
        if _norme_legende(reste) == _norme_legende(cellule):
            tautologiques.append((cellule[:40], aide[:60], td.chemin()))

    # --- L3 bis (étendue) : une infobulle HORS CELLULE qui répète ce que la page montre déjà
    #     (RT-118 du lot Produit-02 20261003b, D-55 (a) du 03/10/2026)
    #
    # LE FAIT. L3 bis ne jugeait que les `<td>`. Sur une page servie le 03/10, un entonnoir
    # affichait « 54 visites engagées » et son infobulle répétait « 54 visites engagées » ; les
    # `<title>` des barres SVG répétaient le montant écrit au-dessus de chaque barre. Retour
    # humain, troisième occurrence (TF-0954 le 08/09, sur un autre produit) : « des tooltips qui
    # affichent ce qu'on a par ailleurs sur la page, ça n'a pas d'intérêt ; les tooltips doivent
    # fournir des informations complémentaires ». Cause amont : L3 exigeait « title, aria-label,
    # aria-describedby ou légende visible », et le `title` est la voie la plus courte — la session
    # a posé « Statut de S1 » sur des pastilles pour passer L3. L3 nomme désormais
    # `aria-describedby` vers une légende visible comme porteur recommandé.
    #
    # LA RÈGLE. Porteurs jugés : le `<title>` enfant d'un élément SVG, et les attributs `title`,
    # `data-tip`, `data-definition` de tout élément autre qu'une cellule (`td`/`th`
    # restent jugés plus haut, au même seuil). Comparaison avec le texte visible de la CIBLE (la
    # marque qui porte le `<title>`, l'élément qui porte l'attribut), de chacun de ses FRÈRES
    # directs, de leur PARENT pris en entier, et du `<text>` déclaré étiquette de la marque
    # (`data-etiquette-de`, `aria-labelledby`). Seuil : celui de L3 bis — égalité une fois casse,
    # ponctuation et espaces retirés. Sortie déclarative inchangée : `data-legende-ok`.
    #
    # LA MESURE DE BRUIT (03/10/2026, AVANT de poser la règle — D-55 (a)). Ancienne et nouvelle
    # version jouées sur les 3 267 pages HTML de 29 dépôts produits de C:\dev (hors node_modules,
    # old/, .claude/worktrees), en lecture seule. Cinq passes (les quatre premières sur 3 311 pages,
    # dossiers `Old/` compris), chaque faux positif corrigé :
    #   · `aria-label` RETIRÉ des porteurs : 144 constats, TOUS des noms accessibles égaux au
    #     libellé visible d'un lien, d'un bouton, d'un champ ou d'un `role="img"` — ce que WCAG
    #     2.5.3 (« label in name ») RECOMMANDE. Un `aria-label` ne s'affiche pas au survol : ce
    #     n'est pas une infobulle. (L3 bis des cellules le garde, inchangé.)
    #   · texte réservé au LECTEUR D'ÉCRAN exclu du texte visible (`.sr`, `.visually-hidden`,
    #     `.visuellement-cache`…, et toute classe que la feuille masque par clip / boîte de 1 px /
    #     text-indent / police nulle) : 2 015 constats sur des pastilles `▩▩▩▩▢` doublées d'un
    #     `.sr` — leur title est la SEULE explication vue ;
    #   · ÉLÉMENT D'ICÔNE (classe `icon`, `*-icon`, `fa`…) : 220 constats sur des icônes d'export
    #     tiers dont le texte est masqué par une feuille externe ;
    #   · texte TRONQUÉ (ellipse, line-clamp) : 2 constats, le title y montre ce que la boîte cache.
    # Résultat final : 142 éléments sur 23 pages de 2 dépôts (dont Produit-02), TOUS inspectés,
    # TOUS de vrais défauts — glose (`title` = la définition écrite juste à côté), jeton défini
    # sur place, tuile d'indicateur dont le title recopie la tuile, champ de formulaire dont le
    # title recopie son aide visible. ZÉRO faux positif : la règle est BLOQUANTE.
    #
    # LA VARIANTE « CONTIENT SANS RIEN AJOUTER » (l'infobulle est incluse dans un texte voisin),
    # écartée le 08/09 faute de mesure (TF-0954), a été mesurée le même jour : 527 constats sur 56
    # pages de 5 dépôts, en majorité vrais, mais avec des faux positifs avérés — un bouton de
    # fermeture sans texte dont le panneau voisin contient un AUTRE « Fermer » ; un gabarit Jinja
    # dont le code `c.etat` contient le mot « État » du title. Le bruit n'est pas nul : elle
    # N'EST PAS POSÉE. La rouvrir demande un voisinage plus étroit que le parent, et une mesure.
    # Classes que la feuille de la page MASQUE au lecteur voyant (motif « lecteur d'écran seul » :
    # clip, clip-path, boîte de 1 px, text-indent rejeté, police nulle) et classes qui TRONQUENT
    # leur texte (ellipse, line-clamp) — le `title` d'un texte tronqué montre ce que la boîte cache.
    cl_masquees, cl_tronquees = set(CL_LECTEUR_ECRAN_SEUL), {"truncate", "text-ellipsis",
                                                              "ellipsis", "tronque"}
    for sel, d in css:
        # TF-1682 : un « sélecteur » qui finit par une virgule (feuille lue de travers par une
        # accolade dans une valeur, A5) n'a pas de dernier composé : il ne désigne rien.
        dernier = sel.split(",")[-1].split()
        sujet = re.findall(r"\.([\w-]+)", dernier[-1]) if dernier else []
        if not sujet:
            continue
        decl = " ".join(f"{k}:{v}" for k, v in d.items())
        if re.search(r"clip\s*:\s*rect\(|clip-path\s*:\s*inset\(\s*50%|text-indent\s*:\s*-\d{3,}"
                     r"|font-size\s*:\s*0(?:px)?(?:\s|;|$)", decl) \
                or (d.get("position") == "absolute" and d.get("width", "").startswith("1px")):
            cl_masquees.update(sujet)
        if "ellipsis" in d.get("text-overflow", "") or "-webkit-line-clamp" in d:
            cl_tronquees.update(sujet)

    def _icone(e):
        """Un élément d'ICÔNE ne montre pas son texte en mots (police d'icônes, feuille externe)."""
        return any(re.search(r"(?:^|-)icon(?:-|$)|^(?:fa|glyphicon|material-icons\S*)$", c)
                   for c in e.classes())

    def _masque(e):
        """Texte que le lecteur VOYANT ne lit pas : lecteur d'écran seul, masqué, ou icône."""
        if e.classes() & cl_masquees or "hidden" in e.attrs or _icone(e):
            return True
        return bool(re.search(r"display\s*:\s*none", e.att("style") or "", re.I))

    def _tronque(e):
        return bool(e.classes() & cl_tronquees) or bool(
            re.search(r"text-overflow\s*:\s*ellipsis|line-clamp", e.att("style") or "", re.I))

    def _texte_vu(n):
        """Texte VISIBLE : sans <title>/<desc> SVG, sans script ni style, sans le texte réservé
        au lecteur d'écran. Une pastille `▩▩▩▩▢` doublée d'un `.sr` « gain 4 sur 5 » ne MONTRE
        pas « gain 4 sur 5 » : son `title` est la seule explication visible, pas une redite."""
        out = []
        for e in n.enfants:
            if isinstance(e, str):
                out.append(e)
            elif e.tag not in ("script", "style", "title", "desc") and not _masque(e):
                out.append(_texte_vu(e))
        return "".join(out)

    def _voisinage(cible, porteur):
        """Les textes visibles auxquels une infobulle de `cible` se compare. Le `porteur` (le
        <title> lui-même) n'est jamais son propre voisin : un <svg aria-labelledby> qui pointe
        son propre <title> ne « répète » rien."""
        textes = [] if _masque(cible) else [_texte_vu(cible)]
        parent = cible.parent
        if parent is not None and parent.tag not in ("[racine]", "body", "html"):
            for f in parent.enfants:
                if isinstance(f, Noeud) and f is not cible and not _masque(f) \
                        and f.tag not in ("script", "style", "title", "desc"):
                    textes.append(_texte_vu(f))
            if not _masque(parent):
                textes.append(_texte_vu(parent))
        ident = cible.att("id")
        if ident:
            textes += [_texte_vu(e) for e in etiquettes_de.get(ident, ())]
        for ref in (cible.att("aria-labelledby") or "").split():
            if ref in ids and ids[ref] is not porteur:
                textes.append(_texte_vu(ids[ref]))
        return [x for x in textes if _norme_legende(x)]

    etiquettes_de = {}
    for e in a.racine.descendants():
        for ref in (e.att("data-etiquette-de") or "").split():
            etiquettes_de.setdefault(ref, []).append(e)

    def _dans_svg(n):
        return any(x.tag == "svg" for x in n.ancetres())

    # --- L3 bis (suite) : une infobulle qui recopie un texte affiché AILLEURS (TF-1609, 12/10) ---
    #
    # LE FAIT (lot Produit-64 20261012a, RT-32). Une page verte aux quatre familles d'oracles
    # portait 135 infobulles redondantes : 73 liens de code `a.ref` (href `#r-<code>`) dont le
    # title était mot pour mot le `dd` de l'entrée de glossaire visée ; 62 pastilles `span.st`
    # dont le title était leur définition, déjà publiée dans la légende du chapitre 2 ; 5 liens
    # `#mod-nn` qui recopiaient la cellule de la ligne visée. Retour du porteur, troisième
    # occurrence après TF-0954 et TF-1593 : « des tooltips qui ne font que reprendre du texte déjà
    # présent ailleurs n'ont aucun intérêt ». L3 bis ne regardait que le voisinage immédiat.
    #
    # DEUX FORMES, au seuil de L3 bis (égalité une fois casse, ponctuation et espaces retirés) :
    #   · la CIBLE D'UN LIEN INTERNE — le title d'un `a[href^="#"]` égal au texte de l'élément
    #     visé, à celui d'un de ses blocs (cellule, définition, paragraphe), ou au `dd` qui suit la
    #     cible quand elle est un `dt` ;
    #   · la LÉGENDE de sa classe ou de sa valeur — le title égal à la définition qu'une légende de
    #     la page donne à un AUTRE élément de mêmes balise, classes et texte (le texte qui
    #     l'accompagne dans son parent, ou le `dd` qui le suit), ou au `dd` d'un `dt` qui porte
    #     le même texte que l'élément.
    # La paraphrase n'est pas mesurable ici : elle relève de la revue de lecture
    # (gabarit-revue-de-lecture.md).
    BLOCS_DEFINITION = ("dd", "dt", "td", "th", "p", "li", "figcaption", "caption", "blockquote")

    def _dd_apres(dt):
        """Les `dd` qui suivent un `dt` jusqu'au `dt` suivant."""
        out, vu = [], False
        if dt.parent is None:
            return out
        for f in dt.parent.enfants:
            if f is dt:
                vu = True
                continue
            if vu and isinstance(f, Noeud):
                if f.tag == "dt":
                    break
                if f.tag == "dd":
                    out.append(f)
        return out

    instances = {}
    termes = {}
    for e in a.racine.descendants():
        if e.tag in ("[racine]", "html", "head", "body", "script", "style"):
            continue
        if not e.classes() and e.tag != "dt":
            continue
        cle = _norme_legende(_texte_vu(e))
        if not cle:
            continue
        if e.classes():
            instances.setdefault((e.tag, frozenset(e.classes()), cle), []).append(e)
        if e.tag == "dt":
            termes.setdefault(cle, []).append(e)

    def _recopie_ailleurs(cible, na):
        """La forme de recopie trouvée (texte du message), ou None."""
        href = (cible.att("href") or "").strip() if cible.tag == "a" else ""
        if href.startswith("#") and len(href) > 1 and href[1:] in ids:
            visee = ids[href[1:]]
            textes = [visee] + [d for d in visee.descendants() if d.tag in BLOCS_DEFINITION]
            if visee.tag == "dt":
                textes += _dd_apres(visee)
            if na in {_norme_legende(_texte_vu(t)) for t in textes if not _masque(t)}:
                return f"le texte de la cible du lien {href}"
        cle = _norme_legende(_texte_vu(cible))
        if not cle:
            return None
        definitions = []
        for autre in instances.get((cible.tag, frozenset(cible.classes()), cle), ()):
            if autre is cible or cible in autre.ancetres() or autre in cible.ancetres():
                continue
            if autre.tag == "dt":
                definitions += [_texte_vu(d) for d in _dd_apres(autre)]
            elif autre.parent is not None and autre.parent.tag == "dt":
                definitions += [_texte_vu(d) for d in _dd_apres(autre.parent)]
            elif autre.parent is not None:
                definitions.append(_texte_vu(autre.parent).replace(_texte_vu(autre), "", 1))
        for dt in termes.get(cle, ()):
            if dt is not cible:
                definitions += [_texte_vu(d) for d in _dd_apres(dt)]
        if na in {_norme_legende(t) for t in definitions}:
            return "la définition que la légende de la page donne à cette valeur"
        return None

    redondantes = []
    recopies = []
    for n in a.racine.descendants():
        porteurs = []
        if n.tag == "title" and _dans_svg(n) and n.parent is not None:
            porteurs.append(("<title>", n.texte_propre(), n.parent))
        elif n.tag not in ("td", "th", "title", "[racine]", "html", "head", "body"):
            for att in ("title", "data-tip", "data-definition"):
                v = (n.att(att) or "").strip()
                if v:
                    porteurs.append((att, v, n))
        for att, aide, cible in porteurs:
            na = _norme_legende(aide)
            if not na:
                continue
            if any("data-legende-ok" in x.attrs for x in [n, cible, *cible.ancetres()]):
                continue
            if _tronque(cible):
                continue                  # le title d'un texte tronqué montre ce que la boîte cache
            voisins = _voisinage(cible, n)
            ou = cible.chemin()
            if na in [_norme_legende(v) for v in voisins]:
                redondantes.append((att, aide[:60], ou))
            elif att in ("title", "data-tip"):
                forme = _recopie_ailleurs(cible, na)
                if forme:
                    recopies.append((att, aide[:60], ou, forme))

    # --- L3 bis (suite) : une infobulle qui RECOPIE SA CARTE ou SA LIGNE (TF-1763, 15/10) -------
    #
    # LE FAIT (lot Produit-64 20261015g, RT-68, quatrième retour humain : 08/09, 03/10, 12/10,
    # 15/10). Sur une page, 27 titres SVG de groupe sur 54 recopiaient le texte de leur carte —
    # `<title>C1 — texte</title>`, carte « C1 · N2 » puis le même texte coupé sur trois `<text>` —
    # et 12 infobulles de code sur 58 recopiaient leur ligne de tableau. L3 bis compare à
    # l'ÉGALITÉ : le préfixe de code et l'étiquette de niveau suffisaient à passer.
    # LA MESURE. La variante par inclusion, écartée le 08/09 sur le voisinage du PARENT (faux
    # positifs mesurés), se rouvre ici sur un voisinage ÉTROIT, celui que le commentaire de
    # RT-118 demandait : le groupe SVG qui porte le `<title>`, la ligne `<tr>` qui porte l'élément
    # à title. Le title se juge LIGNE PAR LIGNE, préfixe de code retiré (« C1 — », « RA-41 : ») ;
    # une ligne de moins de six signes utiles est une étiquette, elle n'est pas jugée. Si TOUTES
    # les lignes jugées se lisent déjà dans le texte visible du groupe ou de la ligne, l'infobulle
    # n'apprend rien. Une seule ligne neuve suffit à passer. Avertissement (règle neuve, D-70 (b)),
    # sortie déclarative inchangée : `data-legende-ok`.
    deja_vus = {r[2] for r in redondantes} | {r[2] for r in recopies}
    RE_PREFIXE_CODE = re.compile(
        r"^[\s·—–:|-]*[A-Z]{1,6}-?\d{1,5}[a-z]?(?:\.\d{1,3})?(?=[\s·—–:|-]|$)[\s·—–:|-]*")

    def _lignes_jugees(aide):
        lignes = []
        for brute in re.split(r"[\r\n]+", aide):
            ligne = brute
            for _ in range(3):
                plus_court = RE_PREFIXE_CODE.sub("", ligne, count=1)
                if plus_court == ligne:
                    break
                ligne = plus_court
            nl = _norme_legende(ligne)
            if len(nl) >= 6:
                lignes.append(nl)
        return lignes

    recopies_groupe = []
    for n in a.racine.descendants():
        porteurs = []
        if n.tag == "title" and _dans_svg(n) and n.parent is not None:
            p = n.parent
            groupe = p if p.tag == "g" else next((x for x in p.ancetres() if x.tag == "g"), None)
            if groupe is not None:
                porteurs.append(("<title>", n.texte(), p, groupe, "sa carte"))
        elif n.tag not in ("td", "th", "tr", "title", "[racine]", "html", "head", "body"):
            ligne_tr = next((x for x in n.ancetres() if x.tag == "tr"), None)
            if ligne_tr is not None:
                for att in ("title", "data-tip"):
                    v = (n.att(att) or "").strip()
                    if v:
                        porteurs.append((att, v, n, ligne_tr, "sa ligne de tableau"))
        for att, aide, cible, portee, quoi in porteurs:
            ou = cible.chemin()
            if ou in deja_vus or _tronque(cible):
                continue
            if any("data-legende-ok" in x.attrs for x in [n, cible, *cible.ancetres()]):
                continue
            lignes = _lignes_jugees(aide)
            vu = _norme_legende(_texte_vu(portee))
            if lignes and vu and all(l in vu for l in lignes):
                recopies_groupe.append((att, re.sub(r"\s+", " ", aide).strip()[:60], ou, quoi))
                deja_vus.add(ou)

    # --- L3 bis (suite) : une DEFINITION DE COLONNE qui recopie son en-tete (TF-0954, 08/09)
    #
    # LE FAIT. La loi posee par L3 bis est « une explication qui recopie son porteur n'est pas une
    # explication ». Elle n'etait appliquee qu'aux CELLULES. Un cran plus haut, la meme tautologie
    # passait : G9 et L27 (colonne) exigent qu'un `<th>` d'une page de donnees porte sa definition — ils
    # verifient qu'elle EXISTE, jamais qu'elle APPREND quelque chose. Un
    # `<th data-definition="Provenance">Provenance</th>` tient les deux regles et n'informe
    # personne, et c'est le geste que produit mecaniquement un generateur qui remplit le champ
    # « definition » avec le libelle qu'il a sous la main.
    #
    # LE SEUIL EST CELUI DE L3 BIS, sans invention : une fois la ponctuation et la casse retirees,
    # l'explication ne doit pas etre EXACTEMENT le texte de son porteur. Au moins un fait nouveau —
    # une unite, une source, une regle, un ordre — la separe de son en-tete.
    #
    # MESURE DE BRUIT AVANT DE POSER LA REGLE (lecon du 08/09 sur L3 quater, propagee a un depot
    # consommateur qui n'avait pas ete mesure) : 350 pages HTML suivies de HUIT depots du parc,
    # 101 `<th>` portant un `data-definition` — ZERO tautologie. La regle ne rougit aucun
    # consommateur connu ; elle ferme une porte, elle n'en ouvre pas.
    definitions_tautologiques = []
    for th in [n for n in a.racine.descendants() if n.tag == "th"]:
        aide = (th.att("data-definition") or th.att("title") or th.att("aria-label") or "").strip()
        entete = th.texte_propre()
        if not aide or not entete:
            continue
        if any("data-legende-ok" in x.attrs for x in [th, *th.ancetres()]):
            continue
        if _norme_legende(aide) == _norme_legende(entete):
            definitions_tautologiques.append((entete[:40], aide[:60], th.chemin()))

    # --- L3 ter : un OBJET de systeme source qui n'est explique nulle part (TF-0934, 08/09)
    #
    # LE FAIT. La version corrigee de la veille (L3 bis pose) portait des colonnes « Source
    # heritee » dont les cellules nomment les objets d'un entrepot CITE mais jamais joint —
    # `LOC.FAI_LOT_MOIS`, `DIM_BATIMENT`. Aucun catalogue ne les commente, alors le generateur
    # a fait retomber l'infobulle sur la DEFINITION DE LA COLONNE : la meme phrase sur toutes
    # les cellules d'une colonne, qui se lit « pas d'explication ». L3 bis ne le voit pas —
    # l'infobulle ne recopie pas la cellule, elle recopie l'en-tete. L27 (colonne) non plus : la colonne
    # a bien sa definition. Le trou est entre les deux : un objet NOMME sans etre EXPLIQUE.
    #
    # LA MESURE. Une cellule dont le texte est un identifiant technique d'objet et dont
    # l'infobulle egale la definition de sa colonne n'explique pas cet objet. La sortie est le
    # geste demande : un DICTIONNAIRE d'objets pour le systeme cite — lu dans le catalogue s'il
    # est joint, ecrit et source sinon. Il se declare `data-dictionnaire-objets` sur la page ou
    # sur la table, et l'infobulle en derive.
    objets_muets = []
    for td in [n for n in a.racine.descendants() if n.tag == "td"]:
        cellule = td.texte_propre()
        if not cellule or not RE_OBJET_TECHNIQUE.match(cellule):
            continue
        if any("data-legende-ok" in x.attrs or "data-dictionnaire-objets" in x.attrs
               for x in [td, *td.ancetres()]):
            continue
        aide = (td.att("title") or td.att("aria-label") or "").strip()
        if not aide:
            continue                      # absence de legende : c'est L3 (b), deja jugee
        th = _th_de_colonne(td)
        if th is None:
            continue
        definition = (th.att("data-definition") or th.att("title") or "").strip()
        if not definition:
            continue
        if _norme_legende(aide) == _norme_legende(definition):
            objets_muets.append((cellule[:40], td.chemin()))
    if objets_muets:
        libelle, ou = objets_muets[0]
        fails.append(
            f"L3 objet NON EXPLIQUE sur {len(objets_muets)} cellule(s) — « {libelle} » nomme "
            f"un objet d'un systeme source, et son infobulle recopie la definition de sa "
            f"colonne ({ou}). Une definition de colonne dit ce que la COLONNE porte ; elle ne "
            "dit pas ce qu'est CET objet — son grain, sa famille, son volume. Toute page qui "
            "nomme les objets d'un systeme source declare un dictionnaire d'objets : lu dans "
            "le catalogue si le systeme est joint, ecrit et source sinon. Declarer "
            "`data-dictionnaire-objets` sur la page ou sur la table une fois le dictionnaire "
            "en place, et faire deriver les infobulles de ses entrees.")

    # --- L3 quater : une legende ILLISIBLE (TF-0935, 08/09) ---------------------------
    #
    # LE FAIT. Mesure sur le livrable servi : 3 153 cellules a `title`, 2 527 en portant
    # PLUSIEURS objets, la plus longue SEPT objets en 700 caracteres d'un seul bloc. Conforme a
    # L3 sous toutes ses formes — la legende existe, elle explique, elle ne recopie rien — et
    # illisible. Retour humain : « formatte tous les tooltips, puces et sous-puces ». Le socle ne
    # connaissait que l'attribut `title` natif et ne jugeait nulle part sa LISIBILITE.
    #
    # LA MESURE. Une legende SANS STRUCTURE (aucun saut de ligne) qui depasse 200 caracteres, ou
    # qui enchaine plus de deux objets separes par `;` ou `·`, est un constat. Le geste est le
    # composant du socle (assets/infobulle.js + .css) : une ligne par objet, une sous-precision
    # par ligne indentee. Le `title` reste la SEULE source — le composant le lit et le rend en
    # liste, il ne demande aucun balisage double.
    LEGENDE_MAX_PLAT = 200
    LEGENDE_MAX_OBJETS = 2
    illisibles = []
    vus_illisibles = set()
    for n in a.racine.descendants():
        aide = (n.att("title") or n.att("aria-label") or "").strip()
        if not aide or "\n" in aide:
            continue                       # structuree : le composant la rendra en liste
        if any("data-legende-ok" in x.attrs for x in [n, *n.ancetres()]):
            continue
        objets = [x for x in re.split(r"\s[;·•]\s", aide) if x.strip()]
        if len(aide) <= LEGENDE_MAX_PLAT and len(objets) <= LEGENDE_MAX_OBJETS:
            continue
        cle = aide[:80]
        if cle in vus_illisibles:
            continue
        vus_illisibles.add(cle)
        illisibles.append((len(aide), len(objets), aide[:60], n.chemin()))
    if illisibles:
        taille, nb, extrait, ou = max(illisibles)
        fails.append(
            f"L3 legende ILLISIBLE sur {len(illisibles)} element(s) — la plus longue fait "
            f"{taille} caracteres et {nb} objet(s) en un seul bloc : « {extrait}… » ({ou}). "
            f"Au-dela de {LEGENDE_MAX_PLAT} caracteres ou de {LEGENDE_MAX_OBJETS} objets, une "
            "infobulle est une LISTE, pas un paragraphe : une ligne par objet, une "
            "sous-precision par ligne indentee dans le `title` lui-meme. Le composant du socle "
            "(assets/infobulle.js + assets/infobulle.css) le rend en puces sans balisage "
            "double — le `title` reste la seule source. Bloc voulu -> `data-legende-ok`.")

    if definitions_tautologiques:
        libelle, aide, ou = definitions_tautologiques[0]
        fails.append(
            f"L3 définition de colonne TAUTOLOGIQUE sur {len(definitions_tautologiques)} "
            f"en-tête(s) — « {libelle} » a pour définition « {aide}… », qui répète son propre "
            f"libellé sans rien y ajouter ({ou}). G9 et L27 (colonne) exigent qu'une définition EXISTE ; "
            "elle doit aussi APPRENDRE quelque chose — au moins un fait nouveau : l'unité, la "
            "source, la règle de calcul, l'ordre. Le dictionnaire de colonnes "
            "(references/dictionnaire-de-colonnes.md) en donne la forme : définition + unité + "
            "source. Répétition VOULUE → `data-legende-ok` sur l'en-tête ou un ancêtre.")

    if tautologiques:
        libelle, aide, ou = tautologiques[0]
        fails.append(
            f"L3 légende TAUTOLOGIQUE sur {len(tautologiques)} cellule(s) — « {libelle} » a "
            f"pour infobulle « {aide}… », qui recopie la cellule une fois son libellé de "
            f"colonne retiré ({ou}). Une infobulle EXPLIQUE la valeur : d'où elle vient, ce "
            "qu'elle mesure, ce qu'elle vaut. Le dictionnaire de colonnes (L27 (colonne)) porte la "
            "définition du champ ; si un catalogue commenté existe, l'infobulle se génère "
            "depuis ses commentaires. Répétition VOULUE (graphie normalisée, "
            "transcription) → `data-legende-ok`, déclaré sur la cellule ou sa colonne.")

    if redondantes:
        att, aide, ou = redondantes[0]
        fails.append(
            f"L3 infobulle REDONDANTE sur {len(redondantes)} élément(s) — le {att} « {aide}… » "
            f"répète le texte déjà visible de sa cible ou de son voisinage immédiat ({ou}). Une "
            "infobulle qui affiche ce que la page montre déjà n'apprend rien (retour humain, "
            "troisième occurrence) : elle porte un COMPLÉMENT — d'où vient la valeur, ce qu'elle "
            "mesure, à quoi la comparer — ou elle disparaît. La légende d'une valeur se lie par "
            "`aria-describedby` vers un texte visible (L3) ; elle n'a pas besoin d'être recopiée "
            "dans un title. Répétition VOULUE → `data-legende-ok` sur l'élément ou un ancêtre.")

    if recopies:
        att, aide, ou, forme = recopies[0]
        message = (
            f"L3 infobulle qui RECOPIE la page sur {len(recopies)} élément(s) — le {att} "
            f"« {aide}… » répète {forme} ({ou}). Le lecteur trouve déjà ce texte en suivant le "
            "lien ou en lisant la légende : l'infobulle n'apprend rien (TF-1609, retour humain, "
            "troisième occurrence). Elle porte ce que la page n'écrit pas — le niveau, la condition "
            "concrète, la conséquence, le coût de ne pas faire — ou elle disparaît ; un lien court "
            "se nomme par `aria-label`. Répétition VOULUE → `data-legende-ok` sur l'élément ou un "
            "ancêtre.")
        (fails if RECOPIE_BLOQUANTE else warns).append(message)

    if recopies_groupe:
        att, aide, ou, quoi = recopies_groupe[0]
        cartes = sum(1 for r in recopies_groupe if r[3] == "sa carte")
        warns.append(
            f"L3 infobulle qui RECOPIE sa carte ou sa ligne (avertissement) : "
            f"{len(recopies_groupe)} élément(s), dont {cartes} groupe(s) SVG — le {att} « {aide}… » "
            f"ne dit rien que {quoi} n'affiche déjà, une fois son préfixe de code retiré ({ou}). "
            "Jugé ligne par ligne contre le texte visible du groupe ou de la ligne (TF-1763, "
            "quatrième retour humain) : une infobulle porte au moins une ligne que la carte "
            "n'écrit pas — qui, quand, ce qui en dépend, le coût de ne pas faire — ou elle "
            "disparaît. Répétition VOULUE → `data-legende-ok` sur l'élément ou un ancêtre.")

    # --- L4 : liste longue filtrable --------------------------------------
    for t in [n for n in a.racine.descendants() if n.tag == "table"]:
        nb = _lignes_tbody(t)
        if nb < 8:
            continue
        etat = t.att("data-filterable")
        nom = t.att("id") or t.chemin()
        if etat is None:
            fails.append(f"L4 table « {nom} » : {nb} lignes sans data-filterable "
                         "(filtre, tri et recherche obligatoires dès 8 lignes).")
        elif etat == "off" and not (t.att("data-filterable-reason") or "").strip():
            fails.append(f"L4 table « {nom} » exemptée sans data-filterable-reason — "
                         "sans motif, ce n'est pas une exemption.")
        # TF-0782 (02/09) — MEME DOCTRINE, UN CRAN PLUS BAS. Depuis que CHAQUE colonne reçoit sa
        # facette (la cardinalité ne décide que de la forme du panneau, G7), la seule sortie est
        # une exemption DÉCLARÉE par colonne. Une exemption muette est exactement ce qui a coûté
        # la facette de la colonne clé : la décision était prise par une heuristique, personne ne
        # l'écrivait, et personne ne pouvait la contester.
        for th in [x for x in t.descendants() if x.tag == "th"]:
            if th.att("data-filter-col") != "off":
                continue
            if (th.att("data-filter-reason") or "").strip():
                continue
            fails.append(
                f"L4 colonne « {th.texte_propre()[:24] or '(vide)'} » de la table « {nom} » "
                "exemptée de facette sans data-filter-reason — sans motif, ce n'est pas une "
                "exemption (G7 : la cardinalité décide de la FORME du panneau, jamais de son "
                "existence).")

    # --- L13 : page à listes = recherche + KPI câblés (standard H, delta n°6 — 14/08) -----
    # Une page qui montre au moins une table de ≥ 8 lignes se PARCOURT : un champ de
    # recherche statique doit exister dans le balisage (les recherches injectées au runtime
    # par un composant ne comptent pas — la page doit l'offrir d'elle-même). Et des KPI
    # (.kpi/.tuile) posés au-dessus d'une telle liste sont des affordances de filtre (H3) :
    # non cliquables, ils sont signalés — la distinction consultation/livrable interactif
    # restant à trancher, c'est un AVERTISSEMENT, pas un FAIL (écart déclaré vs delta n°6).
    tables_longues = [t for t in a.racine.descendants()
                      if t.tag == "table" and _lignes_tbody(t) >= 8
                      and t.att("data-filterable") != "off"]
    if tables_longues:
        a_recherche = any(
            n.tag == "input" and (n.att("type") or "").lower() == "search"
            for n in a.racine.descendants()
        )
        if not a_recherche:
            fails.append(
                f"L13 {len(tables_longues)} table(s) de ≥ 8 lignes sans AUCUN champ de "
                "recherche statique (input[type=search]) dans la page — une liste longue se "
                "cherche (standard H2) ; l'outillage du socle (barre recherche + "
                "réinitialisation + compteur) est le modèle.")
        # TF-0229 (lot Produit-10, 14/08) — le message PROMETTAIT une porte que le code n'ouvrait
        # pas : « un KPI d'éléments hors page LE DIT », alors que seul `data-kpi-filtre` était
        # testé. Aucun moyen déclaratif de « le dire » n'existait. Six indicateurs d'un rapport
        # réel portaient chacun une légende nommant le chapitre où vivent leurs éléments — les
        # six étaient signalés quand même. Une règle dont le message décrit une échappatoire
        # inexistante est pire qu'une règle sans échappatoire : elle apprend au lecteur que les
        # messages du socle ne sont pas fiables.
        #
        # Deux façons de le dire, aucune n'étant un blanc-seing : l'attribut explicite avec son
        # motif, ou la légende du composant KPI du socle (`.kpi-d` / `.kpi-hint`) si elle porte
        # vraiment un texte. Une légende vide ne déclare rien et ne vaut pas exemption.
        #
        # TF-1905 (RA-16, lot Produit-79 20261018a) — L'EXEMPTION DU CONTENEUR VAUT POUR SES TUILES.
        # `data-kpi-hors-page` posé sur la RANGÉE était sans effet : seule la tuile était lue, et un
        # rapport a dû répéter l'attribut sur chacune de ses quatre tuiles. Même logique que
        # TF-0231 pour L3 (`bareme_de_groupe` : un barème porté par le conteneur d'un groupe vaut
        # pour les valeurs qu'il contient) : un motif posé une fois, au niveau où il est vrai, vaut
        # pour tout ce qu'il contient. Le motif reste exigé non vide à tout niveau.
        def _declare_hors_page(n) -> bool:
            if any((x.att("data-kpi-hors-page") or "").strip() for x in [n, *n.ancetres()]):
                return True
            return any((d.classes() & {"kpi-d", "kpi-hint"}) and d.texte_propre()
                       for d in n.descendants())

        kpis_morts = [n for n in a.racine.descendants()
                      if (n.classes() & {"kpi", "tuile"}) and n.tag != "button"
                      and n.att("data-kpi-filtre") is None
                      and not _declare_hors_page(n)]
        if kpis_morts:
            warns.append(
                f"L13 {len(kpis_morts)} KPI (.kpi/.tuile) non cliquable(s) au-dessus d'une "
                "liste de ≥ 8 lignes — un KPI qui compte des éléments affichés les filtre "
                "(H3, composant kpi-filter.js) ; un KPI d'éléments hors page le dit, par "
                'data-kpi-hors-page="<motif>" ou une légende .kpi-d/.kpi-hint non vide.')

    # --- L14 : plomberie affichée (TF-0227, lot Produit-10 du 14/08) ----------
    # Le texte est déjà extrait hors `<script>` et `<style>` par le parseur : le coût est
    # d'une expression par motif, comme le retour l'avait estimé.
    def _exempte(porteur):
        for n in [porteur, *porteur.ancetres()]:
            if (n.att("data-motif-ok") or "").strip():
                return True
        return False

    gabarits, marqueurs = [], []
    for txt, porteur in a.textes:
        t = txt.strip()
        if not t or _cite(porteur) or _exempte(porteur):
            continue
        for m in RE_GABARIT.finditer(t):
            gabarits.append((m.group(1), porteur.chemin()))
        for m in RE_MARQUEUR_TRAVAIL.finditer(t):
            marqueurs.append((m.group(1), porteur.chemin()))
    for motif, ou in gabarits[:6]:
        fails.append(
            f"L14 plomberie affichée : « {motif} » rendu en clair dans le texte ({ou}) — "
            "convention de balisage interne qui n'aurait pas dû traverser l'émetteur ; "
            'exemption possible par data-motif-ok="<raison>".')
    if len(gabarits) > 6:
        fails.append(f"L14 plomberie affichée : {len(gabarits) - 6} autre(s) occurrence(s).")
    if marqueurs:
        distincts = sorted({m for m, _ in marqueurs})
        warns.append(
            f"L14 {len(marqueurs)} marqueur(s) de travail dans le texte visible "
            f"({', '.join(distincts)}) — légitime si la page PARLE de tâches, à retirer "
            "sinon ; jamais un échec, une page honnête ne doit pas s'exempter.")

    # --- L18 : un IDENTIFIANT porte son sens (TF-0517, 22/08/2026) ---------
    # Retour DIRECT du client, en cours de session : « je ne sais pas ce qu'est E2 ». Sa consigne
    # tient en une phrase — garder les codes, ils servent la traçabilité, mais les accompagner de
    # leur SENS à chaque emploi.
    #
    # La référence couvrait deux cas VOISINS et laissait celui-ci entre les deux : L3 exige qu'une
    # VALEUR mise en avant porte sa légende (« Maturité 1/5 sans barème n'informe pas »), L14
    # interdit que la PLOMBERIE interne s'affiche. Un identifiant qui appartient légitimement au
    # vocabulaire du livrable — E2, C1, H3, Q-M8, ADR 0009 — n'est ni l'un ni l'autre : c'est un
    # RENVOI MUET, et rien ne le voyait.
    #
    # LE PLUS INSTRUCTIF, et c'est ce qui rend la règle mécanisable sans invention : le rapport HTML
    # du même projet FAISAIT DÉJÀ LA CHOSE CORRECTEMENT — chaque renvoi portait une infobulle
    # « Question ouverte H3 : … » et un lien vers sa définition. La bonne pratique existait dans le
    # produit ; comme elle n'était écrite nulle part, ELLE S'ARRÊTAIT À LA FRONTIÈRE DU HTML et ne
    # passait ni dans les livrables Markdown ni dans la restitution.
    #
    # CE QUI EST JUGÉ : la PREMIÈRE occurrence de chaque jeton dans la page doit RÉSOUDRE — un
    # `title` non vide, un `aria-label`, un `aria-describedby` qui pointe une cible existante, ou un
    # lien interne vers une ancre présente. Les occurrences suivantes ne sont pas exigées : imposer
    # la glose à chaque ligne produirait du bruit, et le client demandait de comprendre, pas de
    # répéter. Les zones CITÉES (`<code>`, `<pre>`, `<blockquote>`) sont hors jugement, comme
    # ailleurs : une citation ne se glose pas sans falsifier sa source.
    ids_page = {n.attrs["id"] for n in a.racine.descendants() if n.attrs.get("id")}
    # Les familles déclarées par la page s'ajoutent au motif : `data-codes="E,C,H"`.
    familles = set()
    for n in [a.racine, *a.racine.descendants()]:
        for lettre in (n.att("data-codes") or "").replace(" ", "").split(","):
            if lettre and len(lettre) <= 2 and lettre.isalpha():
                familles.add(lettre.upper())
    motif = RE_RENVOI if not familles else re.compile(
        RE_RENVOI.pattern[:-3] + "|(?:" + "|".join(sorted(familles)) + r")\d{1,3})\b")
    vus = set()
    muets = []
    muets_code = []
    # DEUX BORNES, trouvées en jouant la règle sur les fixtures existantes — trois faux positifs
    # d'un coup, tous légitimes :
    #   · le `<head>` n'est PAS de la prose lue. Un `<title>` qui cite un identifiant décrit la
    #     page, il ne renvoie à rien ; exiger une glose dans un titre de document est absurde ;
    #   · un TITRE qui porte un `id` EST la définition du jeton. `<h2 id="q-h5">Question H5 …</h2>`
    #     n'a pas à renvoyer vers lui-même — c'est la cible des autres renvois. Une règle qui
    #     demande à une définition de se gloser tourne en rond.
    lignee = lambda n: [n, *n.ancetres()]
    dans_tete = lambda n: any(x.tag == "head" for x in lignee(n))
    est_definition = lambda n: any(x.tag in ("h1", "h2", "h3", "h4", "h5", "h6", "dt")
                                   and (x.attrs.get("id") or "").strip() for x in lignee(n))
    for txt, porteur in a.textes:
        t = txt.strip()
        # `data-cite` compte AUSSI (TF-0436, même doctrine que L12) : un renvoi dans un texte que
        # le livrable N'A PAS ÉCRIT n'est pas son défaut. Cas réel du 22/08 : la page du registre
        # rend le `contenu` des candidatures — écrit par leurs émetteurs, qui y citent leurs
        # propres codes (`RD-14`). Exiger la glose reviendrait à réécrire un registre append-only.
        if not t or _cite(porteur) or _contenu_cite(porteur) or dans_tete(porteur) or est_definition(porteur):
            continue
        for m in motif.finditer(t):
            jeton = m.group(0)
            if jeton in vus:
                continue
            vus.add(jeton)
            if not _glose_de_renvoi(porteur, ids_page):
                muets.append((jeton, porteur.chemin()))
        # TF-1969 : la forme lettres + chiffres sans espace, en AVERTISSEMENT (voir RE_CODE_REGLE).
        for m in RE_CODE_REGLE.finditer(t):
            jeton = m.group(0)
            if jeton in vus:
                continue
            vus.add(jeton)
            if not _glose_de_renvoi(porteur, ids_page):
                muets_code.append((jeton, porteur.chemin()))
    for jeton, ou in muets[:6]:
        fails.append(
            f"L18 (jeton) identifiant muet : « {jeton} » employé sans son sens ({ou}) — première "
            "occurrence dans la page. Un code sert la traçabilité, il ne se lit pas : joindre "
            "un `title` qui le développe, un `aria-describedby` vers sa définition, ou un lien "
            "interne vers son ancre. Retour client du 22/08 : « je ne sais pas ce qu'est E2 ».")
    if len(muets) > 6:
        fails.append(f"L18 (jeton) identifiant muet : {len(muets) - 6} autre(s) jeton(s) sans glose.")
    if muets_code:
        exemples = " · ".join(f"« {j} » ({ou})" for j, ou in muets_code[:3])
        warns.append(
            f"L18 (jeton) code de règle sans glose (avertissement) : {len(muets_code)} code(s) en lettres et chiffres "
            f"cité(s) nu(s) — {exemples}{' …' if len(muets_code) > 3 else ''}. Un code de règle sert la "
            "traçabilité, il ne se lit pas : joindre un `title` qui dit ce qu'il impose, un `aria-describedby` "
            "vers sa définition, un lien interne vers son ancre, ou `data-code-glose=\"<raison>\"` (un nom de "
            "sentier, de fichier ou de norme n'est pas un code de règle : le déclarer ainsi).")

    # --- L18 bis : un SYSTEME d'identifiants s'explique UNE FOIS, avant son premier tableau
    #     (TF-0954bis — item TF-0944, 08/09/2026)
    #
    # LE FAIT PAYE, ET IL EST INSTRUCTIF PARCE QUE L18 ETAIT VERT. Une page servie portait des
    # reperes S1 a S12 et G1 a G9, chacun glose par une infobulle de cellule : L18 satisfait,
    # ligne a ligne. Le lecteur a quand meme demande « a quoi servent les reperes S1, S2, G5 ?
    # ce n'est pas explique ». Une infobulle de CELLULE dit ce que vaut CE jeton-la ; elle ne dit
    # ni ce qu'EST un repere de cette famille, ni combien il y en a, ni ou ils vivent aussi
    # (fichier de definition, chapitre des objets, listing). Gloser chaque occurrence et
    # expliquer le SYSTEME sont deux gestes differents, et L18 ne connaissait que le premier.
    #
    # LE SEUIL EST CELUI DE L'ITEM, littéralement : PLUS DE TROIS lignes de tableau portant un
    # meme prefixe. En dessous, une famille n'est pas un systeme — trois renvois se lisent un par
    # un, et exiger une legende produirait le bruit que L18 evite deja en ne glosant que la
    # premiere occurrence.
    #
    # LA LEGENDE SE DECLARE, elle ne se devine pas — meme doctrine que `data-codes` deux regles
    # plus haut, et que `data-legende-ok` pour L3 : `data-legende-codes="S,G"` sur le bloc qui
    # explique le systeme. Un oracle qui tenterait de reconnaitre une legende a sa forme
    # accepterait n'importe quel tableau place au bon endroit ; declarer coute un attribut et
    # rend le contrat lisible par l'auteur comme par l'oracle.
    #
    # LA POSITION COMPTE : la legende doit venir AVANT le premier tableau qui emploie la famille.
    # Une legende placee apres explique ce que le lecteur a deja renonce a comprendre.
    #
    # MESURE DE BRUIT AVANT DE POSER LA REGLE, sur les CONSOMMATEURS et pas seulement ici :
    # 357 pages HTML suivies de HUIT depots du parc — ZERO page touchee. La regle ne juge que les
    # familles CONNUES (le motif ferme des renvois) ou DECLAREES par la page (`data-codes`), et
    # aucune page du parc n'en emploie une sur plus de trois lignes. Elle ferme une porte pour les
    # pages a venir ; elle n'en rougit aucune aujourd'hui.
    ordre = {}
    for i, n in enumerate(a.racine.descendants()):
        ordre[id(n)] = i
    prefixe = lambda j: re.match(r"[A-Za-z-]+", j).group(0)
    # Ou chaque famille est LEGENDEE (position du premier bloc qui la declare).
    legende_de = {}
    for n in a.racine.descendants():
        for p in (n.att("data-legende-codes") or "").replace(" ", "").split(","):
            if not p:
                continue
            p = p.upper()
            legende_de[p] = min(legende_de.get(p, 10 ** 9), ordre.get(id(n), 10 ** 9))
    # Combien de LIGNES portent chaque famille, et ou son premier tableau commence.
    # LE COMPTE SE FAIT SUR LES NOEUDS DE TEXTE, PAS SUR `texte_propre()` D'UNE LIGNE, et ce
    # n'est pas un detail de style : `texte_propre()` colle les cellules bout a bout, si bien
    # qu'un repere en fin de cellule se retrouve soude au premier mot de la suivante
    # (« S1table des baux ») et perd la frontiere de mot que le motif exige. La regle comptait
    # alors ZERO ligne sur une page qui en porte huit — un oracle muet, pas un oracle indulgent.
    # C'est la source que L18 lit deja deux paragraphes plus haut ; les deux regles voient donc
    # exactement le meme texte.
    lignes_par_famille = {}
    premier_tableau = {}
    lignes_vues = set()
    for txt_l, porteur in a.textes:
        t = (txt_l or "").strip()
        if not t or _cite(porteur) or _contenu_cite(porteur) or dans_tete(porteur):
            continue
        lignee_p = [porteur, *porteur.ancetres()]
        tr = next((x for x in lignee_p if x.tag == "tr"), None)
        table = next((x for x in lignee_p if x.tag == "table"), None)
        if tr is None or table is None:
            continue
        for m in motif.finditer(t):
            p = prefixe(m.group(0)).upper()
            if (id(tr), p) in lignes_vues:
                continue
            lignes_vues.add((id(tr), p))
            lignes_par_famille[p] = lignes_par_famille.get(p, 0) + 1
            premier_tableau[p] = min(premier_tableau.get(p, 10 ** 9),
                                     ordre.get(id(table), 10 ** 9))
    L18_BIS_MIN_LIGNES = 3
    for p, n_lignes in sorted(lignes_par_famille.items()):
        if n_lignes <= L18_BIS_MIN_LIGNES:
            continue
        pos_leg = legende_de.get(p)
        if pos_leg is not None and pos_leg < premier_tableau[p]:
            continue
        ou = "après le tableau" if pos_leg is not None else "absente"
        fails.append(
            f"L18 bis système d'identifiants non expliqué : le préfixe « {p} » est employé sur "
            f"{n_lignes} lignes de tableau, et la légende du système est {ou}. Une infobulle de "
            "cellule dit ce que vaut CE jeton ; elle ne dit ni ce qu'EST un repère de cette "
            "famille, ni combien il y en a, ni où ils vivent aussi. Poser, AVANT le premier "
            f'tableau qui les emploie, un bloc `data-legende-codes="{p}"` — repère, objet, '
            "action, pourquoi. Retour humain du 08/09 : « à quoi servent les repères S1, S2, "
            "G5 ? ce n'est pas expliqué », sur une page où L18 était vert ligne à ligne.")

    # --- L19 : la coupure de mot au rendu (TF-0492, 22/08/2026) ------------
    # Trois occurrences signalées par le client sur deux versions successives : « Utilisabl/e »,
    # « Plateform/e », « 231 occurrenc/es ». Cause : `overflow-wrap: anywhere`, nécessaire sur les
    # identifiants techniques et les chemins, RAVAGEUR sur du texte courant en colonne étroite.
    #
    # Aucun oracle ne le voyait : le texte n'est ni tronqué (L1), ni en débordement (V1), ni en
    # contraste insuffisant (V2) — il est simplement ILLISIBLE, et c'est la première chose que voit
    # un lecteur. Le contrôle du RENDU (deux fragments sur deux lignes sans césure) demande un
    # navigateur et vit dans `render_page.py` ; ici, le complément STATIQUE, qui suffit à empêcher
    # la cause : `anywhere` posé sur un sélecteur de PROSE.
    #
    # Ce qui reste légitime, et n'est donc pas jugé : `anywhere` sur `code`, `pre`, `kbd`, `samp`,
    # `a[href]`, ou toute classe dont le nom dit l'usage technique (`.chemin`, `.jeton`, `.id`,
    # `.code`, `.uri`, `.url`, `.sha`, `.hash`, `.mono`). L'exemption explicite reste
    # `data-coupure-ok="<raison>"` côté élément, sur le modèle de L14.
    PROSE = {"p", "li", "td", "th", "dd", "dt", "body", "div", "span", "section", "article",
             "main", "blockquote", "figcaption", "caption", "h1", "h2", "h3", "h4", "h5", "h6"}
    TECHNIQUE = re.compile(r"(code|pre|kbd|samp|chemin|jeton|\bid\b|uri|url|sha|hash|mono|"
                           r"path|token|ident|slug|a\[href\]|tabular)", re.I)
    coupeurs = []
    # LE REPLI EN CARTES EST PRESCRIT PAR LE SOCLE, ET L19 LE CONDAMNAIT (TF-0554, 24/08).
    # `composants.md` §6 impose un « palier intermediaire OBLIGATOIRE entre le seuil de repli et la
    # largeur ou le tableau tient a l'aise : overflow-wrap: anywhere sur les cellules ». L19 traitait
    # `td` comme de la prose et rendait FAIL bloquant — l'un obligeait ce que l'autre interdisait.
    # Mesure : huit livrables PASS le 19/08, douze FAIL le 24/08, sans qu'un octet ait bouge.
    #
    # DEUX CONDITIONS CUMULATIVES pour l'exemption, parce qu'une seule ouvrirait une porte trop
    # large : le selecteur vit sous une MEDIA QUERY (donc il ne s'applique pas au rendu courant de
    # la prose), ET ses declarations portent la SIGNATURE du repli en cartes (`display: block` sur
    # une cellule, ou une cellule sous un conteneur de tableau). Un `anywhere` pose sur un `p` sous
    # media query reste donc jugé, et c'est voulu.
    SIGNATURE_CARTES = re.compile(r"(table|cellule|card|carte|repli)", re.I)
    for sel, d, contexte in regles_css(a.styles, avec_contexte=True):
        valeurs = " ".join([(d.get("overflow-wrap") or ""), (d.get("word-break") or ""),
                            (d.get("word-wrap") or "")]).lower()
        if "anywhere" not in valeurs and "break-all" not in valeurs:
            continue
        sous_media = "@media" in (contexte or "")
        cellule = re.search(r"\b(td|th)\b", sel) is not None
        if sous_media and cellule and ((d.get("display") == "block") or SIGNATURE_CARTES.search(sel)):
            continue
        for morceau in sel.split(","):
            m = morceau.strip()
            if not m or TECHNIQUE.search(m):
                continue
            sujet = re.split(r"[\s>+~]+", m)[-1]
            nom = (re.match(r"^([a-z][a-z0-9]*)", sujet) or [None, None])[1]
            classes = re.findall(r"\.([A-Za-z_][\w-]*)", sujet)
            # Un sélecteur de prose : un nom d'élément de prose SANS classe qui le restreigne,
            # ou une classe dont le nom ne dit aucun usage technique.
            if (nom in PROSE and not classes) or (classes and not nom):
                # TF-1627 (lot Produit-79 20261007f, RA-7) — LE MESSAGE PROMETTAIT UNE EXEMPTION
                # QUE LA RÈGLE NE LISAIT PAS. `data-coupure-ok` posé sur le `dd` habillé par la
                # règle CSS laissait L19 bloquant : la règle juge un sélecteur, jamais un élément.
                # Elle honore désormais la déclaration quand CHAQUE élément que le sujet du
                # sélecteur habille la porte, avec une raison, sur lui-même ou un ancêtre. Un seul
                # élément non déclaré suffit à garder le constat (fixture l19-coupure-declaree-
                # partielle.html).
                habilles = _noeuds_du_selecteur(a, m)
                # TF-2987 (Produit-82, RT-91, 01/12/2026) — UN SELECTEUR QUI N'HABILLE AUCUN ELEMENT DE LA PAGE N'EST PAS UNE
                # COUPURE DE MOT AU RENDU. Les 18 maquettes d'un portail portaient la feuille commune du portail, dont un
                # `p, li, td { overflow-wrap: anywhere }` ne touchait aucun element de la maquette (aucun `p`, `li` ni `td`) :
                # 18 refus sans defaut propre, a trier a la main. La regle juge ce que la page rend : un sujet de selecteur
                # lu (_sujet_du_selecteur) que le document ne porte nulle part n'est pas juge. Un selecteur dont le sujet ne se
                # lit pas reste juge comme avant, et `anywhere` sur une prose presente reste refuse.
                if _sujet_du_selecteur(m) and not habilles:
                    continue
                if habilles and all(
                        any((x.att("data-coupure-ok") or "").strip() for x in [h, *h.ancetres()])
                        for h in habilles):
                    continue
                coupeurs.append((m, valeurs.strip()))
    for sel, val in coupeurs[:6]:
        fails.append(
            f"L19 coupure de mot en prose : « {sel} » porte « {val} » — nécessaire sur un "
            "identifiant technique, ravageur sur du texte courant : un mot se casse en deux au "
            "milieu d'une ligne (« Utilisabl/e », « 231 occurrenc/es »), sans césure ni trait "
            "d'union. Réserver `anywhere` à `code`, `pre`, `a[href]` et aux cellules "
            'd\'identifiants ; exemption possible par data-coupure-ok="<raison>" sur chaque '
            "élément que ce sélecteur habille, ou sur un de ses ancêtres.")
    if len(coupeurs) > 6:
        fails.append(f"L19 coupure de mot en prose : {len(coupeurs) - 6} autre(s) sélecteur(s).")

    # --- L20 : un bloc préformaté LOURD offre une alternative de lecture (TF-0495) ----------
    #
    # LE FAIT. Le client a demandé que les documents sources soient inclus dans le livrable
    # autoportant. Ils l'ont été — en blocs de texte brut, dont un de 67 Ko contenant une
    # trentaine de tableaux Markdown. TOUS LES ORACLES PASSAIENT : le contenu est là, la page est
    # conforme, rien ne déborde. Il a fallu que le client écrive « il faut pouvoir formater les
    # MDs, sinon c'est illisible », PUIS le redemande une seconde fois, pour qu'un lecteur à deux
    # vues soit produit.
    #
    # C'est la frontière entre « le contenu est PRÉSENT » et « le contenu est EXPLOITABLE », et
    # aucune règle ne la tenait. Le principe existait pourtant à côté : L10 impose un mode d'emploi
    # aux chapitres de données. Il ne couvrait pas le contenu EMBARQUÉ.
    #
    # CE QUI EST EXIGÉ : au-delà du seuil, un `<pre>` offre une alternative de lecture — une vue
    # mise en forme, un sommaire, ou un repli par sections — OU déclare pourquoi le texte brut fait
    # foi (`data-brut-fait-foi="<raison>"`). Même logique que `data-filterable="off"` avec motif :
    # CE QUI EST DÉLIBÉRÉ SE DÉCLARE, CE QUI EST SUBI SE CORRIGE.
    #
    # L'alternative est reconnue par ce qui la CÂBLE, jamais par une intention : un bouton ou une
    # case qui bascule la vue (`aria-controls` vers le bloc ou son conteneur), ou un sommaire de
    # liens internes dans le même conteneur. Une phrase promettant une vue ne compte pas.
    SEUIL_PRE_OCTETS = 4096
    SEUIL_PRE_LIGNES = 80
    lourds = []
    for n in a.racine.descendants():
        if n.tag != "pre":
            continue
        texte_pre = " ".join(t for t, porteur in a.textes if porteur is n or n in porteur.ancetres())
        lignes_pre = texte_pre.count(chr(10)) + 1
        octets = len(texte_pre.encode("utf-8"))
        if octets < SEUIL_PRE_OCTETS and lignes_pre < SEUIL_PRE_LIGNES:
            continue
        lignee = [n, *n.ancetres()]
        if any((x.att("data-brut-fait-foi") or "").strip() for x in lignee):
            continue
        # Une bascule câblée, ou un sommaire de liens internes : on cherche dans les ANCÊTRES,
        # parce que la commande vit à côté du bloc, pas dedans.
        cible_ids = {x.attrs.get("id") for x in lignee if x.attrs.get("id")}
        alternative = False
        for m in a.racine.descendants():
            controle = (m.att("aria-controls") or "").strip()
            if controle and cible_ids & set(controle.split()):
                alternative = True
                break
        if not alternative:
            for x in lignee:
                liens = [d for d in x.descendants()
                         if d.tag == "a" and (d.att("href") or "").startswith("#")]
                if len(liens) >= 3:
                    alternative = True
                    break
        if not alternative:
            lourds.append((n.chemin(), octets, lignes_pre))
    for ou, octets, nl_ in lourds[:6]:
        fails.append(
            f"L20 bloc préformaté sans alternative de lecture : {ou} porte "
            f"{octets // 1024} Ko / {nl_} ligne(s) de texte brut — au-delà de "
            f"{SEUIL_PRE_OCTETS // 1024} Ko ou {SEUIL_PRE_LIGNES} lignes, « le contenu est là » ne "
            "veut pas dire « le contenu est lisible ». Offrir une vue mise en forme, un sommaire ou "
            'un repli par sections (bascule câblée par aria-controls), ou déclarer '
            'data-brut-fait-foi="<raison>" si le texte brut fait foi.')
    if len(lourds) > 6:
        fails.append(f"L20 bloc préformaté sans alternative : {len(lourds) - 6} autre(s) occurrence(s).")

    # --- L21 : un composant DÉCLARÉ sans style est invisible aux DEUX oracles (TF-0521) ------
    #
    # LE FAIT, mesuré le 23/08. Deux squelettes de la bibliothèque portaient `<nav class="toc">` et
    # des entrées correctement annotées : L6 était satisfaite AU SENS MÉCANIQUE, `check_html` rendait
    # PASS, et le rendu aussi puisqu'il n'y avait ni chevauchement ni troncature. Mais AUCUNE règle
    # CSS ne visait `.toc` : le sommaire se rendait en liste numérotée nue, ce qu'aucun livrable du
    # parc ne fait. Le défaut n'a été vu qu'en comparant à un livrable RÉEL du même produit.
    #
    # C'est une CLASSE ENTIÈRE de défauts que ni l'un ni l'autre oracle ne peut voir : un oracle de
    # MARQUAGE trouve la classe et s'arrête là ; un oracle de RENDU ne voit rien tant que rien ne
    # déborde. Entre les deux, un composant peut être annoncé et n'exister pas.
    #
    # La liste est FERMÉE et connue — ce sont les composants de la charte, ceux dont l'absence de
    # style se voit. Un nom de classe hors liste n'est pas jugé : inventer des composants pour avoir
    # quelque chose à exiger serait pire que ne rien exiger.
    COMPOSANTS_CHARTE = ("toc", "toc-t", "toc-d", "ch-apprend", "table-hote", "repli-cartes",
                         "diagram-wrap")
    # Les sélecteurs présents dans la feuille, tous compounds confondus : c'est la présence d'une
    # règle qui compte, pas où elle vise.
    styles = set()
    for sel, _d in css:
        for cl in re.findall(r"\.([A-Za-z_][\w-]*)", sel):
            styles.add(cl)
    declarees = set()
    for n in a.racine.descendants():
        for c in n.classes():
            if c in COMPOSANTS_CHARTE:
                declarees.add(c)
    orphelins = sorted(declarees - styles)
    for cl in orphelins[:6]:
        fails.append(
            f"L21 composant déclaré sans style : la classe « {cl} » est employée dans le marquage et "
            "AUCUNE règle CSS ne la vise — le composant est annoncé et n'existe pas. Un oracle de "
            "marquage le trouve et s'arrête là ; un oracle de rendu ne voit rien tant que rien ne "
            "déborde. Ajouter le bloc de style du composant, ou retirer la classe.")
    if len(orphelins) > 6:
        fails.append(f"L21 composant déclaré sans style : {len(orphelins) - 6} autre(s) classe(s).")

    # --- L23 : l'attribut `hidden` reste SOUVERAIN face au CSS (TF-0733, 31/08) --------------
    #
    # LE FAIT, mesuré chez un produit avec SEIZE oracles au vert. Un panneau modal masqué par
    # `hidden` était stylé par un `display: flex` explicite : la règle CSS l'emporte sur le
    # `display: none` que l'attribut tient de la feuille de l'agent utilisateur, et un rectangle
    # TRANSPARENT couvrait l'écran entier en interceptant chaque clic — bouton de connexion
    # compris. Invisible en capture (transparent), invisible à la lecture (syntaxiquement
    # correct), trouvé par `document.elementFromPoint` sur le centre du bouton.
    #
    # CE QUE LA RÈGLE JUGE, et sa borne : une page qui EMPLOIE l'attribut `hidden` doit porter
    # la garde `[hidden] { display: none !important }` (boilerplate du socle depuis le 01/09).
    # Une page sans `hidden` n'a rien à garder — l'exiger partout ferait crier sur tout
    # l'existant pour un mécanisme qu'il n'emploie pas. NON JUGÉ, et c'est déclaré : le
    # recouvrement ACCIDENTEL (deux éléments visibles superposés) ne se voit qu'au rendu —
    # c'est la moitié exécutable de TF-0733 (elementFromPoint), qui appartient à render_page.
    porteurs_hidden = [n for n in a.racine.descendants() if "hidden" in n.attrs]
    if porteurs_hidden:
        garde_ok = False
        for sel, d in css:
            valeur = (d.get("display") or "") if isinstance(d, dict) else str(d)
            if "[hidden]" in sel and "none" in valeur and "!important" in valeur:
                garde_ok = True
                break
        if not garde_ok:
            premier = porteurs_hidden[0]
            fails.append(
                f"L23 attribut `hidden` sans garde : {len(porteurs_hidden)} élément(s) masqué(s) par "
                "l'attribut et AUCUNE règle `[hidden] { display: none !important; }` dans la feuille — "
                "tout `display` explicite posé par une classe l'emportera sur le masquage, et le "
                "composant deviendra un voile transparent qui intercepte les clics (mesuré : page "
                "entière inutilisable, seize oracles au vert). Ajouter la garde du boilerplate (TF-0733).")

    # --- L24 : un BADGE DE STATUT ENGAGEANT est RÉSOLVANT (TF-0719, 31/08/2026) --------------
    #
    # LE FAIT, et il a été payé par un client. Le socle fournit un vocabulaire de statut juste —
    # `acte`, `propose`, `hypothese`, `information` — et les livrables en publient la légende :
    # « acté = décision en vigueur ». Un `<span class="badge acte">`, de titre « Décision prise le
    # 22 août 2026 par la direction… » et de libellé « décidé le 22 août 2026 », a été posé sur
    # une décision QUI N'A JAMAIS ÉTÉ PRISE, dont la source n'est PAS un ADR — sur CINQ
    # emplacements d'un livrable diffusé. Et il est passé, comme le badge d'onglet de la même
    # classe : L3 exige qu'un badge porte une LÉGENDE, et celle-ci était là. Le vocabulaire était
    # bon, la discipline absente.
    #
    # POURQUOI CELUI-LÀ ET PAS UN AUTRE. Un badge de statut est une AFFIRMATION DE RANG, et la
    # plus visible de la page : c'est le seul élément qu'un dirigeant lit avant le texte.
    # Aujourd'hui il coûte trois mots à écrire et n'engage à rien. Même doctrine que les renvois
    # d'identifiant de RD-22 : ce qui affirme se RÉSOUT.
    #
    # CE QUI EST EXIGÉ : un badge de statut engageant porte un LIEN ou un `aria-describedby` vers
    # LA TRACE de la décision, et la cible doit SE DÉCLARER décision. Trois formes acceptées :
    #   · l'élément est un `<a href>` ou en contient un (ancre interne résolue, ou lien externe) ;
    #   · `aria-describedby` résout vers un élément de la page qui se déclare décision ;
    #   · `data-decision` porte une référence non vide (ADR, délibération) — la trace vit alors
    #     hors de la page, et on ne juge que la DÉCLARATION, pas son existence.
    #
    # LA RÈGLE DE DÉGRADATION, écrite et à sens unique : sans cible, le badge se dégrade en
    # `propose` (« recommandation, non tranchée »), JAMAIS L'INVERSE. C'est le seul sens sûr —
    # dégrader coûte une nuance, promouvoir coûte un mensonge de rang.
    #
    # LA BORNE, délibérée et étroite : la règle ne mord QUE sur un statut ENGAGEANT de la liste
    # fermée, ET porté par une classe de badge. `.badge.propose`, `.badge.hypothese`,
    # `.badge.information` ne sont jamais jugés — ils n'affirment aucun rang. Un contrôle qui
    # déborde de son domaine se fait désactiver.
    CL_STATUT_ENGAGEANT = {"acte", "actee", "actée", "acté", "decide", "décide", "decidee",
                           "décidée", "decidée", "tranche", "tranché", "tranchee", "tranchée"}
    CL_BADGE = {"badge", "pastille", "statut", "status", "chip-val", "etiquette-statut"}
    # TF-1333 (report du 28/09/2026 de la variante du 24/09) — LA FRONTIÈRE DE GAUCHE. Celle de
    # droite, rétablie le 26/09, empêche « adr » de se lire dans « cadre » ; elle laisse « impacte »,
    # « exacte », « contacte » et « retranche » déclarer une décision, des mots courants de
    # livrable. Les quatre jetons courts portent donc une frontière de chaque côté ; les jetons
    # longs gardent leur lecture en préfixe (« délibér » vaut « délibération »). Fixture rouge :
    # l24-trace-mot-voisin.html (deux badges, L24 doit mordre deux fois).
    RE_TRACE = re.compile(r"(décision|decision|décidé|decide|décide|\badr\b|arbitrage|arbitré|"
                          r"\barbitre\b|délibér|deliber|tranché|\btranche\b|acté|\bacte\b)", re.I)

    def _trace_declaree(n):
        """La cible se DÉCLARE-t-elle décision ? Un texte de trace, ou `data-decision`."""
        if n is None:
            return False
        if (n.att("data-decision") or "").strip():
            return True
        t = n.texte_propre()
        return len(t) >= 20 and bool(RE_TRACE.search(t))

    def _lien_resolu(n):
        """Un `href` porté par le badge ou l'un de ses descendants, et qui mène quelque part.

        Une ancre interne doit EXISTER et sa cible se déclarer décision — sinon on aurait
        remplacé un badge muet par un badge qui pointe dans le vide. Un lien externe ou
        documentaire est accepté sur DÉCLARATION : la page ne peut pas ouvrir un ADR du dépôt
        pour le lire, et cette limite est écrite plutôt que devinée.
        """
        porteurs = [n] + [e for e in n.descendants()]
        for e in porteurs:
            href = (e.att("href") or "").strip()
            if not href or href == "#":
                continue
            if href.startswith("#"):
                if _trace_declaree(ids.get(href[1:])):
                    return True
                continue
            return True
        # Le badge peut aussi être ENVELOPPÉ par le lien : `<a href="…"><span class="badge acte">`.
        for anc in n.ancetres():
            if anc.tag == "a":
                href = (anc.att("href") or "").strip()
                if href.startswith("#"):
                    if _trace_declaree(ids.get(href[1:])):
                        return True
                elif href and href != "#":
                    return True
        return False

    badges_muets = []
    for n in a.racine.descendants():
        cls = {c.lower() for c in n.classes()}
        if not (cls & CL_BADGE) or not (cls & CL_STATUT_ENGAGEANT):
            continue
        if (n.att("data-decision") or "").strip():
            continue
        if _lien_resolu(n):
            continue
        if _trace_declaree(ids.get((n.att("aria-describedby") or "").split()[0]
                                   if n.att("aria-describedby") else "")):
            continue
        badges_muets.append(n)
    for n in badges_muets[:6]:
        statut = sorted(cls_e for cls_e in {c.lower() for c in n.classes()}
                        if cls_e in CL_STATUT_ENGAGEANT)
        fails.append(
            f"L24 badge de statut non résolvant : « {n.texte_propre()[:40] or n.tag} » porte le "
            f"statut engageant `{'/'.join(statut)}` ({n.chemin()}) et AUCUNE trace résolue — ni "
            "lien vers la décision, ni `aria-describedby` vers un élément qui se déclare décision, "
            "ni `data-decision`. Un badge de statut est l'affirmation de rang la plus visible de la "
            "page : sans sa trace il coûte trois mots et n'engage à rien (mesuré : posé à tort sur "
            "CINQ emplacements d'un livrable client, vert à check_html et render_page, corrigé "
            "après intervention du client). Sortie par défaut : le dégrader en `propose` "
            "(« recommandation, non tranchée ») — jamais l'inverse.")
    if len(badges_muets) > 6:
        fails.append(f"L24 badge de statut non résolvant : {len(badges_muets) - 6} autre(s).")

    # --- L22 : une PROMESSE écrite en commentaire est vérifiée (23/08/2026, choix humain) ----
    #
    # LE FAIT, et il a coûté deux fois. Dans les schémas de la bibliothèque, un commentaire
    # annonçait mot pour mot « un <title> par forme, aucun script ». Aucune forme ne le portait :
    # l'infobulle promise n'existait pas, ET les nœuds non identifiés produisaient QUATRE
    # chevauchements bloquants au contrôle de rendu. Le commentaire a survécu des jours parce que
    # rien ne lit un commentaire — un oracle de marquage lit le marquage, un oracle de rendu lit des
    # pixels, et entre les deux une promesse de prose vaut preuve.
    #
    # CE QUI EST JUGÉ : un commentaire qui NOMME une balise alors que le bloc qui le contient n'en
    # porte aucune. Le bloc est l'élément englobant le plus proche parmi ceux qui font sens
    # (schéma, figure, section, table, détails…), à défaut le document entier.
    #
    # TROIS GARDES, sans quoi la règle serait une nuisance :
    #   · la NÉGATION est respectée — « aucun script », « ne pas mettre de <title> ici », « sans
    #     <caption> » documentent un choix, ils ne promettent rien ;
    #   · l'échappatoire déclarative `promesse-ok`, pour un commentaire qui parle d'ailleurs — une
    #     convention générale, un exemple d'anti-patron ;
    #   · la lecture se fait sur le HTML BRUT. Le premier jet bouclait sur une liste de
    #     commentaires que l'analyseur n'expose pas : la règle aurait été MORTE EN CROYANT VIVRE,
    #     et c'est la classe de défaut que cette journée a payée trois fois.
    #
    # UNE PROMESSE QUANTIFIÉE SE COMPTE (« un <title> par forme ») : c'est la seule forme qui
    # attrape le défaut fondateur, puisque le schéma portait bien UN titre. Le vocabulaire du
    # quantificateur est fermé — forme, groupe, nœud, ligne, colonne, section, figure — et une
    # promesse formulée autrement retombe sur la simple présence. Cette limite est assumée : mieux
    # vaut un contrôle étroit et juste qu'un contrôle large qui devine.
    PROMETTABLES = ("title", "figcaption", "caption", "summary", "legend", "label")
    NEGATIONS = ("aucun", "aucune", "pas de", "ne pas", "jamais", "sans ", "retirer", "supprim",
                 "au lieu de", "plutot que", "plutôt que", "interdit", "non ", "eviter", "éviter")
    ENGLOBANTS = ("svg", "figure", "section", "details", "table", "article", "aside", "nav")

    def _etendue_du_bloc(texte: str, position: int) -> tuple[str, str]:
        """(nom du bloc, son texte) pour le bloc englobant le plus proche de `position`."""
        meilleur = ("document", texte)
        for tag in ENGLOBANTS:
            # La dernière ouverture avant la position, dont la fermeture vient après : c'est
            # l'englobant. Un compteur de profondeur évite de prendre la fermeture d'un frère
            # imbriqué du même nom.
            for m in re.finditer(r"<" + tag + r"[\s>]", texte[:position], re.I):
                depart = m.start()
                prof, i = 0, depart
                fin_bloc = None
                for mm in re.finditer(r"<\s*(/?)" + tag + r"[\s>]", texte[depart:], re.I):
                    prof += -1 if mm.group(1) else 1
                    if prof == 0:
                        fin_bloc = depart + mm.end()
                        break
                if fin_bloc is None or fin_bloc <= position:
                    continue
                # Le bloc le plus PROCHE, donc celui qui commence le plus tard.
                if meilleur[0] == "document" or depart > texte.find(meilleur[1]):
                    meilleur = (tag, texte[depart:fin_bloc])
        return meilleur

    for mc in re.finditer(r"<!--(.*?)-->", html, re.S):
        commentaire = mc.group(1)
        if "promesse-ok" in commentaire:
            continue
        bas = commentaire.lower()
        for tag in PROMETTABLES:
            trouve = None
            for m in re.finditer(r"<\s*" + tag + r"\b", bas):
                avant = bas[max(0, m.start() - 60):m.start()]
                if any(neg in avant for neg in NEGATIONS):
                    continue
                trouve = m
                break
            if trouve is None:
                continue
            nom_bloc, texte_bloc = _etendue_du_bloc(html, mc.start())
            net_bloc = _sans_commentaires(texte_bloc)
            poses = len(re.findall(r"<\s*" + tag + r"\b", net_bloc, re.I))
            # UNE PROMESSE QUANTIFIÉE SE COMPTE. Le commentaire fondateur disait « un <title> par
            # forme » : le schéma portait UN titre — celui du diagramme entier — et aucun sur ses
            # groupes. Une règle de simple présence passait donc, en donnant l'impression de
            # couvrir son cas fondateur. Le vocabulaire du quantificateur est fermé et court :
            # ce qui n'y figure pas retombe sur la présence, et la limite est déclarée.
            # LE PORTEUR D'UN SCHÉMA EST LE GROUPE, comme la doctrine du socle le dit depuis
            # TF-0424 : un `<g>` titré est UN nœud, et les primitives qu'il contient n'en sont pas.
            # Compter les primitives accusait les gabarits (6 formes pour 3 titres, alors que chaque
            # nœud portait le sien) ; compter des TOTAUX laissait passer un groupe sans titre dès
            # que le diagramme entier en avait un. On vérifie donc CHAQUE porteur, ce qui est ce que
            # la promesse dit.
            PORTEURS = {"forme": "g", "groupe": "g", "noeud": "g", "nœud": "g",
                        "ligne": "tr", "colonne": "th", "section": "section", "figure": "figure"}
            quant = re.search(r"\bpar\s+(" + "|".join(PORTEURS) + r")s?\b", bas)
            if quant:
                nom_porteur = PORTEURS[quant.group(1)]
                # L'étendue de chaque porteur, par compteur de profondeur : un groupe imbriqué ne
                # doit pas voler le titre de son parent.
                sans = 0
                total = 0
                for mp in re.finditer(r"<" + nom_porteur + r"[\s>]", net_bloc, re.I):
                    depart = mp.start()
                    prof, fin_p = 0, None
                    for mm in re.finditer(r"<\s*(/?)" + nom_porteur + r"[\s>]", net_bloc[depart:], re.I):
                        prof += -1 if mm.group(1) else 1
                        if prof == 0:
                            fin_p = depart + mm.end()
                            break
                    etendue = net_bloc[depart:fin_p] if fin_p else net_bloc[depart:]
                    total += 1
                    if not re.search(r"<\s*" + tag + r"\b", etendue, re.I):
                        sans += 1
                if not total:
                    continue                     # rien à porter : la promesse est sans objet ici
                if not sans:
                    continue                     # chaque porteur porte l'élément promis
                fails.append(
                    f"L22 promesse en commentaire non tenue : un commentaire annonce « <{tag}> par "
                    f"{quant.group(1)} » et {sans} {quant.group(1)}(s) sur {total} n'en portent "
                    f"aucun, dans le bloc « {nom_bloc} ». C'est le défaut fondateur de cette règle : "
                    "un schéma portait UN titre — celui du diagramme entier — et aucun sur ses "
                    "nœuds, ce qui a coûté l'infobulle promise ET quatre chevauchements bloquants. "
                    "Poser l'élément sur chaque porteur, écrire la négation si le choix est de ne "
                    "pas le faire, ou déclarer par « promesse-ok ».")
                break
            if poses:
                continue
            fails.append(
                f"L22 promesse en commentaire non tenue : un commentaire annonce « <{tag}> » et le "
                f"bloc « {nom_bloc} » qui le contient n'en porte AUCUN. Une promesse de prose vaut "
                "preuve tant que rien ne la lit : c'est ce qui a laissé un schéma sans ses "
                "infobulles, et quatre chevauchements bloquants avec. Poser l'élément, écrire la "
                "négation si le choix est de ne pas le mettre, ou déclarer par « promesse-ok ».")
            break

    # --- L5 : surlignage inline -------------------------------------------
    # Le piege n'est pas seulement une regle `mark { … }` fautive : c'est la
    # COLLISION DE NOM. Un conteneur de recherche `.find` et un surlignage
    # `<mark class="find">` partagent la classe ; `display:flex` destine au
    # conteneur transforme le surlignage en boite de bloc et coupe le mot en deux.
    # Constate en production : « clics » rendu « clic » puis « s » a la ligne.
    cl_marks = set()
    for n in a.racine.descendants():
        if n.tag == "mark":
            cl_marks |= n.classes()
    for sel, d in css:
        # TF-2987 : `\bmark\b` lisait `.brand-mark` (le tiret est une frontiere de mot) comme un surlignage : un logo de marque
        # en `display:flex` etait refuse. Le jeton `mark` est l'element `<mark>` ou la classe `.mark`, jamais un morceau de nom compose.
        vise_mark = bool(re.search(r"(?<![\w-])\.?mark(?![\w-])", sel)) or any(
            re.search(r"(^|[\s,>+~])\." + re.escape(c) + r"(?![\w-])", sel)
            for c in cl_marks
        )
        if not vise_mark:
            continue
        for prop in ("padding", "margin"):
            for v in _horizontaux(d.get(prop)):
                if _non_nul(v):
                    fails.append(f"L5 surlignage : `{sel} {{ {prop}:{d.get(prop)} }}` — "
                                 "un espacement horizontal détache la partie surlignée "
                                 "du reste du mot.")
            for cote in ("left", "right"):
                if _non_nul(d.get(f"{prop}-{cote}")):
                    fails.append(f"L5 surlignage : `{sel} {{ {prop}-{cote} }}` non nul.")
        disp = d.get("display")
        if disp and disp not in ("inline", "contents"):
            fails.append(f"L5 surlignage : `{sel} {{ display:{disp} }}` — le surlignage "
                         "doit rester inline pour ne pas casser le flux du mot.")

    # --- L6 : sommaire ----------------------------------------------------
    # TF-1145 — L6 ne lit plus LE PREMIER nav du document, mais TOUS. Les ancres se jugent sur
    # chacun : une ancre morte est un défaut sur n'importe quelle navigation, et ce contrôle-là
    # s'élargit. Les ANNONCES ne sont exigées que du sommaire QUI LES PORTE — une page qui offre
    # une barre collante en titres seuls ET un sommaire en cartes annoté satisfait les deux
    # doctrines, et onze échecs sur un menu que le destinataire a explicitement demandé sans
    # annonces disparaissent. Une page qui n'en porte nulle part échoue exactement comme avant.
    tocs = _sommaires(a)
    onglets = _barres_onglets(a)       # TF-1626 : une barre d'onglets navigue, elle aussi
    if not tocs:
        if not onglets:
            warns.append("L6 aucun sommaire détecté (nav.toc, aria-label=\"Sommaire\" ou barre "
                         "role=\"tablist\").")
    else:
        def _annonces_de(nav):
            return [e for lien in nav.descendants() if lien.tag == "a"
                    for e in lien.descendants() if "toc-d" in e.classes()]

        porteur = next((n for n in tocs
                        if any(len(e.texte_propre()) >= 12 for e in _annonces_de(n))), None)
        cible_annonces = porteur or tocs[0]
        if len(tocs) > 1 and porteur is not None:
            warns.append(
                f"L6 {len(tocs)} navigations candidates au titre de sommaire sur cette page — les "
                "annonces (.toc-d) sont exigées de CELLE QUI LES PORTE, les ancres sont jugées "
                "sur toutes. Une barre permanente en titres seuls et un sommaire annoté ne "
                "s'excluent pas (TF-1145).")
        for nav in tocs:
            liens = [n for n in nav.descendants() if n.tag == "a"]
            if not liens:
                fails.append("L6 sommaire sans aucune entrée.")
            for lien in liens:
                href = (lien.att("href") or "").strip()
                if not href.startswith("#") or len(href) < 2:
                    fails.append(f"L6 entrée de sommaire sans ancre exploitable : "
                                 f"« {lien.texte_propre()[:40]} » (href={href!r}).")
                    continue
                if href[1:] not in ids:
                    fails.append(f"L6 ancre morte : {href} ne résout vers aucun id "
                                 f"(entrée « {lien.texte_propre()[:40]} »).")
                if nav is not cible_annonces:
                    continue
                annonce = [e for e in lien.descendants() if "toc-d" in e.classes()]
                if not annonce or max(len(e.texte_propre()) for e in annonce) < 12:
                    fails.append(f"L6 entrée sans annonce : « {lien.texte_propre()[:40]} » — "
                                 "un élément .toc-d d'au moins 12 caractères est attendu.")

    # --- L7 / L10 : chapitres --------------------------------------------
    # TF-3231 (lot digit-ai-marketing 20261215a, RA-245) — LA CIBLE DU SOMMAIRE PEUT ÊTRE UN TITRE. Un sommaire
    # visait les titres h2 (`#t-bref`) : L7 cherchait le chapeau SOUS le titre, où il ne peut pas vivre, et rendait
    # 4 échecs « sans chapeau » alors que chaque section portait un `.ch-apprend` de plus de 40 caractères sous son
    # titre ; l'id posé sur la section les a levés. Quand la cible est un titre h1-h6, le chapitre est la section
    # qu'il ouvre : l'ancêtre `section` ou `article` le plus proche dont ce titre est le premier titre. Sans une
    # telle section (titres à plat), le chapitre reste le titre visé, et le message de L7 dit où il a cherché.
    # La résolution est faite une fois, ici : L7, L10 et L30 (chapitre) lisent le même chapitre.
    def _chapitre_vise(cible):
        if not re.match(r"^h[1-6]$", cible.tag):
            return cible
        section = next((x for x in cible.ancetres() if x.tag in ("section", "article")), None)
        if section is None:
            return cible
        premier = next((d for d in section.descendants() if re.match(r"^h[1-6]$", d.tag)), None)
        return section if premier is cible else cible

    cibles = []
    vise_par_le_sommaire = {}
    if toc is not None:
        for lien in [n for n in toc.descendants() if n.tag == "a"]:
            href = (lien.att("href") or "")
            if href.startswith("#") and href[1:] in ids:
                cibles.append((href[1:], _chapitre_vise(ids[href[1:]])))
                vise_par_le_sommaire[href[1:]] = ids[href[1:]]

    def _lieu_du_chapitre(ident, sec):
        """TF-3231 : où L7 a cherché, dit dans son message."""
        vise = vise_par_le_sommaire.get(ident, sec)
        if vise is not sec:
            return f"cherché dans la section qu'ouvre le titre #{ident} visé par le sommaire ({sec.chemin()})"
        if re.match(r"^h[1-6]$", sec.tag):
            return (f"cherché sous le titre #{ident} lui-même ({sec.chemin()}), qui n'ouvre aucune section : un "
                    "titre ne contient pas son chapeau — poser l'id du sommaire sur la section du chapitre, ou "
                    "envelopper le chapitre dans une <section> dont ce titre est le premier")
        return f"cherché dans l'élément visé par le sommaire ({sec.chemin()})"

    # TF-0423 (lot Produit-05 20260820a) : L7 et L10 se satisfaisaient d'une conformité MÉCANIQUE —
    # 12 chapeaux identiques au mot près posés par un script d'optimisation d'oracle, un
    # « Mode d'emploi » en double. Un chapeau est une phrase ÉCRITE, jamais générée : identique
    # dans deux chapitres, tiré du lexique de remplissage, ou plus long qu'un paragraphe, il
    # échoue. Un exemple de lecture répété mot pour mot dans un même chapitre aussi.
    # TF-0931 / TF-0933 (lot Produit-10 20260908b et 20260908c, deux retours humains sur le
    # MEME menu en une journee) : L7 refusait TOUTE forme de sommaire à deux niveaux, et le
    # coût était payé par la page. Deux causes, aucune voulue.
    #   · les chapeaux étaient collectés sur TOUS les descendants : une cible qui enveloppe un
    #     sous-chapitre lui-même ciblé héritait de son chapeau, donc « chapeau IDENTIQUE dans
    #     #parent et #enfant » — le parent était accusé de répéter son propre enfant ;
    #   · le dédoublonnage se faisait par TEXTE : le même élément, vu deux fois (une fois comme
    #     descendant du parent, une fois comme descendant de l'enfant), se dénonçait lui-même.
    # Résultat mesuré chez le produit : aucun sommaire à deux niveaux ne passait, et la seule
    # forme conforme remplaçait les liens de sous-chapitre par des BOUTONS — une régression
    # sémantique imposée par l'oracle. On juge désormais les descendants DIRECTS (ce qui vit
    # sous une AUTRE cible appartient à cette cible), et on dédoublonne par ÉLÉMENT.
    elements_cibles = {id(sec) for _, sec in cibles}

    def _propres_a_la_cible(sec, retenir):
        """Éléments de CETTE cible : ce qui vit sous une cible imbriquée appartient à celle-ci.

        Le même partage vaut pour le chapeau (L7) et pour le bloc de contenu (L30 (chapitre)) : sans lui,
        un chapitre qui enveloppe un sous-chapitre hérite de ce que le sous-chapitre a écrit,
        et se croit en règle — ou s'accuse lui-même de répéter son propre enfant."""
        out = []
        for e in sec.descendants():
            if not retenir(e):
                continue
            porteur = e.parent
            imbrique = False
            while porteur is not None and porteur is not sec:
                if id(porteur) in elements_cibles:
                    imbrique = True
                    break
                porteur = porteur.parent
            if not imbrique:
                out.append(e)
        return out

    chapeaux_vus: dict = {}
    elements_vus: set = set()
    for ident, sec in cibles:
        chapeaux = _propres_a_la_cible(sec, lambda e: bool(e.classes() & {"ch-apprend", "ch-st"}))
        if not chapeaux or max(len(e.texte_propre()) for e in chapeaux) < 40:
            fails.append(f"L7 chapitre #{ident} sans chapeau d'ouverture — un élément "
                         ".ch-apprend d'au moins 40 caractères (« ce que ce chapitre "
                         f"vous apprend ») est attendu ; {_lieu_du_chapitre(ident, sec)}.")
        for e in chapeaux:
            txt = " ".join(e.texte_propre().split())
            cle = txt.lower().rstrip(" .…")
            if len(cle) < 40:
                continue
            # Dédoublonnage par ÉLÉMENT : un même chapeau atteint par deux chemins n'est pas
            # deux chapeaux, et n'a jamais été un doublon (TF-0931).
            if id(e) in elements_vus:
                continue
            elements_vus.add(id(e))
            if cle in chapeaux_vus and chapeaux_vus[cle] != ident:
                fails.append(f"L7 chapeau IDENTIQUE dans #{chapeaux_vus[cle]} et #{ident} : "
                             f"« {txt[:60]}… » — un chapeau dit ce que CE chapitre apprend ; "
                             "répété, il n'apprend rien (remplissage généré).")
            chapeaux_vus.setdefault(cle, ident)
            if RE_CHAPEAU_REMPLISSAGE.search(cle):
                fails.append(f"L7 chapeau de remplissage dans #{ident} : « {txt[:60]}… » — "
                             "« ce chapitre présente/apporte les éléments annoncés par son "
                             "titre » paraphrase le titre ; écrire ce que le lecteur apprend.")
            if len(txt.split()) > SEUIL_MOTS_CHAPEAU:
                fails.append(f"L7 chapeau de {len(txt.split())} mots dans #{ident} — au-delà de "
                             f"{SEUIL_MOTS_CHAPEAU}, c'est un paragraphe reclassé en chapeau, "
                             "pas une phrase d'ouverture.")
        grosses = [t for t in sec.descendants()
                   if t.tag == "table" and _lignes_tbody(t) >= 8]
        if grosses:
            ex = [e for e in sec.descendants()
                  if "exemple-lecture" in e.classes() or "data-exemple-lecture" in e.attrs]
            if not ex or max(len(e.texte_propre()) for e in ex) < 30:
                fails.append(f"L10 chapitre de données #{ident} sans exemple de lecture — "
                             "un élément .exemple-lecture d'au moins 30 caractères est "
                             "attendu pour une table de ≥ 8 lignes.")
            textes_ex = [" ".join(e.texte_propre().split()).lower() for e in ex]
            doublons = {t for t in textes_ex if textes_ex.count(t) > 1}
            for t in sorted(doublons):
                fails.append(f"L10 exemple de lecture en DOUBLE dans #{ident} : « {t[:60]}… » — "
                             "le second est du remplissage ; un exemple par tableau, "
                             "chacun disant ce qu'il faut voir dans LE sien.")

    # --- L30 (chapitre) : un chapitre dit CE QU'IL CONTIENT, et glose son jargon (TF-0932, 08/09) ---
    #
    # LE FAIT. Retour humain sur une page servie : « explique chaque chapitre, avec ce qu'il
    # contient ou decrit, et si un terme technique est utilise, comme DAX, explique-le en debut
    # de chapitre » ; « le chapitre Mapping doit expliquer sa difference avec le chapitre
    # suivant ». Treize chapitres ont ete reecrits en tete apres coup. L7 porte sur « ce que ce
    # chapitre APPREND » — la promesse ; personne n'exigeait « ce que ce chapitre CONTIENT » —
    # l'inventaire, qui est ce qu'un lecteur entre par le sommaire vient chercher. Et le jargon
    # n'etait juge NULLE PART en HTML, alors que le pilot tient JARGON-A-GLOSER.json et S23
    # pour ses syntheses : meme lecteur, meme dette.
    #
    # LA MESURE, en deux moities.
    #   (a) chaque cible du sommaire porte un `.contenu` d'au moins 40 caracteres, AVANT son
    #       premier tableau ou sa premiere liste — apres, ce n'est plus une entree en matiere ;
    #   (b) un terme du referentiel employe dans le texte du chapitre porte sa glose DANS CE
    #       chapitre : un <dfn> qui le nomme, ou une entree de glossaire (.termes, .glossaire).
    #       Une fois par chapitre ou le terme sert, pas une fois pour la page — un lecteur qui
    #       entre par le sommaire n'a pas lu le chapitre precedent.
    #
    # D-288 (a) du 15/12/2026 (TF-3221, retour RA-244 du lot digit-ai-marketing 20261214f).
    # Une relectrice a juge sans apport les 13 phrases « Ce chapitre contient » d'un guide, a
    # cote de son sommaire et de son lexique ; retirees, L30 avertissait 13 fois. Le porteur a
    # tranche : le lecteur entre par le sommaire y lit deja ce que le chapitre porte, ou le lit
    # dans le chapeau en tete. La premiere moitie est donc satisfaite par l'un des trois :
    #   · un `.contenu` d'au moins 40 caracteres, comme avant ;
    #   · une annonce `.toc-d` d'au moins 12 caracteres (le seuil de L6) sur un lien de N'IMPORTE
    #     QUEL sommaire qui mene a ce chapitre — une barre en titres seuls et un sommaire en
    #     cartes annote se partagent le role depuis TF-1145 ;
    #   · un chapeau (.ch-apprend, .ch-st) d'au moins 40 caracteres, AVANT le premier tableau ou
    #     la premiere liste. Que ce chapeau NOMME le contenu plutot qu'une promesse n'est pas juge :
    #     c'est un sens, la relecture en juge.
    # La seconde moitie (le jargon) ne bouge pas.
    L30_MIN_CONTENU = 40
    L30_MIN_ANNONCE_SOMMAIRE = 12
    annonce_sommaire: dict = {}
    for nav in _sommaires(a):
        for lien in [n for n in nav.descendants() if n.tag == "a"]:
            href = lien.att("href") or ""
            if not href.startswith("#"):
                continue
            longueur = max((len(e.texte_propre()) for e in lien.descendants()
                            if "toc-d" in e.classes()), default=0)
            annonce_sommaire[href[1:]] = max(annonce_sommaire.get(href[1:], 0), longueur)
    termes_jargon = jargon_a_gloser()
    for ident, sec in cibles:
        contenus = _propres_a_la_cible(sec, lambda e: "contenu" in e.classes())
        # AVANT le premier tableau ou la premiere liste : on compare les positions dans le
        # parcours du chapitre, seule mesure d'ordre dont dispose ce modele d'arbre.
        ordre = list(sec.descendants())
        i_bloc = next((k for k, e in enumerate(ordre)
                       if e.tag in ("table", "ul", "ol", "dl")), len(ordre))
        avant = [e for e in contenus
                 if ordre.index(e) < i_bloc and len(e.texte_propre()) >= L30_MIN_CONTENU]
        decrit_au_sommaire = annonce_sommaire.get(ident, 0) >= L30_MIN_ANNONCE_SOMMAIRE
        chapeau_en_tete = any(
            ordre.index(e) < i_bloc and len(e.texte_propre()) >= L30_MIN_CONTENU
            for e in _propres_a_la_cible(sec, lambda e: bool(e.classes() & {"ch-apprend", "ch-st"})))
        if not avant and not decrit_au_sommaire and not chapeau_en_tete:
            tardif = any(len(e.texte_propre()) >= L30_MIN_CONTENU for e in contenus)
            # AVERTISSEMENT et non echec : mesure du 08/09 sur les pages GENEREES du pilot,
            # tenues pour conformes — 40 constats sur todo/TODO.html, 47 sur TODO-ARCHIVE.html,
            # tous sur cette moitie. `.contenu` est une obligation redactionnelle NEUVE : la
            # rendre bloquante d'un commit ferait rougir tout le parc sans migration, et c'est
            # exactement le cout qu'un oracle ne doit pas imposer (voir TF-0933, ou une regle a
            # force le produit a troquer ses liens contre des boutons). L'avertissement PROPOSE
            # le geste d'office — loi transverse n° 3 — et se decline explicitement en l'ecrivant.
            # La seconde moitie (le jargon), elle, reste bloquante : liste fermee, zero faux
            # positif par construction.
            warns.append(
                f"L30 (chapitre) #{ident} ne dit pas CE QU'IL CONTIENT — ni annonce .toc-d d'au "
                f"moins {L30_MIN_ANNONCE_SOMMAIRE} caracteres au sommaire, ni chapeau ou element "
                f".contenu d'au moins {L30_MIN_CONTENU} caracteres"
                + (" AVANT son premier tableau ou sa premiere liste : place apres, ce n'est "
                   "plus une entree en matiere." if tardif else
                   " en tete du chapitre. Un seul des trois suffit (D-288 (a)) : l'annonce du "
                   "sommaire, un chapeau qui nomme ce que le chapitre porte, ou un .contenu."))
        if not termes_jargon:
            continue
        # TF-0436, doctrine de L12 : un oracle de forme ne juge pas un texte que la page n'a
        # PAS ECRIT. Mesure du 08/09 : todo/TODO.html rend le contenu de 324 candidatures en
        # zones `data-cite`, dont celles qui parlent de « DAX » et de « sidecar » — le jargon
        # y est celui de l'auteur de la candidature, pas celui de la page.
        texte_chapitre = " ".join(
            t for e in [sec, *sec.descendants()]
            if not _contenu_cite(e)
            for t in e.enfants if isinstance(t, str))
        gloses = " ".join(e.texte_propre() for e in sec.descendants()
                          if e.tag == "dfn" or (e.classes() & {"termes", "glossaire"}))
        for terme in termes_jargon:
            # TF-0969 (08/09) — frontiere de mot Unicode, comme la porte de publication
            # (TF-0880) et les gardes lexicales (TF-0799, TF-0805) : en sous-chaine, « gate »
            # etait trouve dans `aggregate_type` et le chapitre accuse d'un terme absent. `\w`
            # couvre le souligne : un identifiant technique (snake_case) ne compte jamais.
            if not re.search(r"(?<!\w)" + re.escape(terme) + r"(?!\w)", texte_chapitre,
                             re.I):
                continue
            if terme.lower() in gloses.lower():
                continue
            fails.append(
                f"L30 (chapitre) terme technique non glose dans #{ident} : « {terme} » — un terme du "
                "referentiel employe dans un chapitre y porte sa glose : un <dfn> qui le "
                "nomme, ou une entree de glossaire (.termes, .glossaire) dans CE chapitre. "
                "Un lecteur entre par le sommaire : il n'a pas lu le chapitre precedent. "
                "Referentiel : references/jargon-a-gloser.json (date, source, il grossit par "
                "les retours).")

    # --- L8 : liens internes ---------------------------------------------
    dans_toc = set(id(n) for n in toc.descendants()) if toc is not None else set()
    # TF-0174 (13/08) : un lien de ROUTAGE SPA (data-nav) navigue par hash via JS — il n'a
    # pas d'ancre statique et n'en aura jamais. Il est exempt de L8 si ET SEULEMENT SI un
    # script de la page référence data-nav (routage câblé) ; des data-nav sans script sont
    # des liens morts, jugés comme les autres (fixture double sens l8-spa-*).
    routage_cable = any(
        "data-nav" in "".join(t for t in n.enfants if isinstance(t, str))
        for n in a.racine.descendants() if n.tag == "script"
    )
    for lien in [n for n in a.racine.descendants() if n.tag == "a"]:
        href = (lien.att("href") or "").strip()
        if not href.startswith("#"):
            continue
        if id(lien) in dans_toc:
            continue
        if lien.att("data-nav") is not None and routage_cable:
            continue
        if href == "#":
            fails.append(f"L8 ancre vide href=\"#\" : « {lien.texte_propre()[:40]} » "
                         "ne mène nulle part.")
            continue
        libelle = lien.texte_propre()
        # TF-1609 (RT-32) — L8 POUSSAIT À LA RECOPIE. Un title d'au moins 12 caractères
        # « décrivant la cible » était satisfait en recopiant la cible : 73 liens de code sur 73
        # d'une page portaient le `dd` de l'entrée qu'ils visaient. L8 accepte désormais un
        # `aria-label`, ou un title qui DIFFÈRE du texte de la cible (et du `dd` d'une cible `dt`).
        aide = (lien.att("aria-label") or "").strip()
        titre_lien = (lien.att("title") or "").strip()
        recopie_cible = False
        if titre_lien and href[1:] in ids:
            visee = ids[href[1:]]
            vues = [visee] + (_dd_apres(visee) if visee.tag == "dt" else [])
            recopie_cible = _norme_legende(titre_lien) in {_norme_legende(_texte_vu(v))
                                                           for v in vues}
        if len(aide) < 12 and not recopie_cible:
            aide = titre_lien or aide
        if len(libelle) < 8 and len(aide) < 12 and recopie_cible:
            fails.append(f"L8 lien interne muet : « {libelle or '(sans texte)'} » → {href} — son "
                         "title recopie le texte de la cible, que le lecteur lit déjà en suivant "
                         "le lien : nommer le lien par un aria-label, ou écrire un title qui "
                         "DIFFÈRE du texte de la cible (au moins 12 caractères).")
        elif len(libelle) < 8 and len(aide) < 12:
            # TF-0434 (lot Produit-05 20260820b) : un libellé qui est un IDENTIFIANT du document
            # (H5, E2, 1.5, ADR 0022) n'est pas muet pour son lecteur — il est elliptique pour
            # un lecteur d'écran. La sortie la plus simple se dit en premier : un title court.
            if RE_IDENTIFIANT.match(libelle.strip()):
                fails.append(f"L8 lien interne elliptique : « {libelle} » → {href} — le libellé "
                             "est un identifiant du document, il peut rester court : ajoutez "
                             "un aria-label, ou un title qui DIFFÈRE du texte de la cible, d'au "
                             "moins 12 caractères, ex. aria-label=\"Question H5 — délais de "
                             "livraison\".")
            else:
                fails.append(f"L8 lien interne muet : « {libelle or '(sans texte)'} » → {href} — "
                             "ajoutez un aria-label, ou un title qui DIFFÈRE du texte de la "
                             "cible (au moins 12 caractères) : "
                             "le libellé visible peut rester court ; sinon, un libellé d'au "
                             "moins 8 caractères nommant la cible.")
        elif href[1:] not in ids:
            fails.append(f"L8 lien interne vers une ancre inexistante : {href} "
                         f"(« {libelle[:40]} »).")

    # --- L41 : un lien porte une infobulle (TF-3218, RA-241) -----------------------------------
    # Voir `ROLES_DE_NAVIGATION` pour le fait, les exemptions et la sévérité. AVERTISSEMENT.
    liens_juges, sans_infobulle = [], []
    for lien in [n for n in a.racine.descendants() if n.tag == "a"]:
        href = (lien.att("href") or "").strip()
        if not href or href == "#" or _lien_hors_l41(lien, href):
            continue
        liens_juges.append(lien)
        if (lien.att("title") or "").strip():
            continue
        if any(ids.get(r) is not None and ids[r].texte_propre()
               for r in (lien.att("aria-describedby") or "").split()):
            continue
        sans_infobulle.append(lien)
    if sans_infobulle:
        internes = sum(1 for lien in sans_infobulle if (lien.att("href") or "").strip().startswith("#"))
        exemples = " ; ".join(f"« {(lien.texte_propre() or '(sans texte)')[:30]} » → "
                              f"{(lien.att('href') or '').strip()[:40]}" for lien in sans_infobulle[:3])
        pose = ("le composant est posé, mais il lit le `title` : sans `title`, il n'a rien à afficher"
                if "DigitAIInfobulle" in html else "le composant n'est pas posé dans la page")
        warns.append(
            f"L41 liens sans infobulle (avertissement) : {len(sans_infobulle)} lien(s) sur "
            f"{len(liens_juges)} n'ont ni `title` ni `aria-describedby` résolu "
            f"(dont {internes} ancre(s) interne(s)) — {exemples}"
            f"{' …' if len(sans_infobulle) > 3 else ''}. Une infobulle dit où le lien mène ou ce qu'on y "
            "trouve : un complément du libellé, jamais le libellé recopié (L3 bis). Poser un `title` sur "
            "chaque lien (une ligne par objet, une sous-précision par ligne indentée) et le composant du "
            "socle qui le rend en puces : `assets/infobulle.js` et `assets/infobulle.css`, posés par "
            "`embarquer-composants.mjs --poser <page.html> --composants infobulle.js,infobulle.css`, puis "
            f"`window.DigitAIInfobulle.init(document)` (references/composants.md § 13) ; {pose}. "
            "Ne sont pas comptés : les liens d'un `nav` ou d'une barre d'onglets, les liens d'évitement et "
            "les liens dont le texte est l'adresse elle-même.")

    # --- L9 : détails dépliables -----------------------------------------
    for det in [n for n in a.racine.descendants() if n.tag == "details"]:
        # TF-2903 (lots Produit-82 des 26 et 27/11/2026) — UN DEPLIANT DE FILTRE N'EST PAS UNE EXPLICATION.
        # Un `details` qui porte un groupe de controles (au moins 2 cases ou boutons radio, ou un
        # `fieldset`) cache un FORMULAIRE : ses libelles sont courts par nature, une case peut ne porter
        # que son `aria-label`, et L9 le jugeait « detail vide » ou « cache trop peu » comme un depliant
        # d'explication. Il sort de L9.
        if _depliant_de_controles(det):
            continue
        sums = [e for e in det.enfants if isinstance(e, Noeud) and e.tag == "summary"]
        corps = "".join(
            e if isinstance(e, str) else ("" if e.tag == "summary" else e.texte())
            for e in det.enfants
        ).strip()
        if not corps:
            fails.append("L9 détail vide : un <details> sans contenu déplié promet une "
                         f"explication absente ({det.chemin()}).")
        for s in sums:
            libelle = s.texte_propre()
            if len(libelle) < 3:
                fails.append(f"L9 <summary> illisible : « {libelle} » "
                             f"({det.chemin()}).")
                continue
            # Un dépliant annonce ce qu'il ouvre ET à quoi ça sert. « Détails »,
            # « plus d'infos », « voir plus » ne disent ni l'un ni l'autre : le
            # lecteur n'ouvre pas, ou ouvre et juge inutile ce qu'il trouve.
            mots = [m for m in re.findall(r"[\w’'À-ɏ]+", libelle.lower())
                    if m not in STOP_FR and len(m) > 1]
            if mots and len(mots) <= 3 and all(m in MOTS_CREUX for m in mots):
                fails.append(f"L9 dépliant qui n'annonce rien : « {libelle} » — un "
                             "<summary> dit ce qu'il ouvre et à quoi ça sert "
                             f"({det.chemin()}).")
        # Un dépliant coûte un clic et une décision. Sous ~200 caractères cachés,
        # le contenu tient à l'écran : le replier fabrique un obstacle et donne au
        # lecteur l'impression d'avoir été trompé quand il l'ouvre.
        util = re.sub(r"\s+", " ", corps).strip()
        if 0 < len(util) < SEUIL_DEPLIANT and "data-repli-ok" not in det.attrs:
            fails.append(f"L9 dépliant qui cache trop peu : {len(util)} caractères "
                         f"derrière « {sums[0].texte_propre()[:40] if sums else '?'} » "
                         f"— sous {SEUIL_DEPLIANT}, afficher en place ({det.chemin()}).")

    # --- L12 : une énumération de données n'est pas une phrase ------------
    enums = []
    for txt, porteur in a.textes:
        t = " ".join(txt.split())
        if t.count(";") < 2 or len(t) < 60:
            continue
        if porteur.tag in ("code", "pre", "script", "style"):
            continue
        if _contenu_cite(porteur):     # zone déclarée citée (data-cite) — texte non écrit par la page
            continue
        segments = [s.strip() for s in t.split(";") if s.strip()]
        couples = [s for s in segments if RE_SEGMENT.match(s)]
        if len(couples) >= 3:
            enums.append((len(couples), t[:60], porteur.chemin()))
    for n, extrait, ou in enums[:6]:
        fails.append(f"L12 (données) énumération de données en prose : {n} segments "
                     f"« clé — valeur » enchaînés par des points-virgules "
                     f"(« {extrait}… », {ou}) — au-delà de 3, c'est un tableau ou "
                     "une liste, avec une ligne qui dit ce qu'il faut y voir.")

    # --- L12 (virgules) : une énumération de QUATRE noms ou plus dans une phrase (TF-1621) ---
    # RA-2, retour humain du 13/10/2026 : « Pourquoi les éléments qui sont listés ne sont pas sous
    # forme de liste ? » — huit domaines énumérés par des virgules dans un paragraphe d'une fiche.
    # La règle E-11 d'ECRITURE.md (« une liste énumère ») n'était jugée ici que sur les segments
    # « clé — valeur » ; la page fautive passait. AVERTISSEMENT : règle neuve opposable à tous les
    # produits, son bruit est mesuré sur le parc avant toute bascule (D-70 (b)).
    vus_l12 = 0
    for p in [n for n in a.racine.descendants() if n.tag in ("p", "li", "dd")]:
        if vus_l12 >= 6:
            break
        if _contenu_cite(p) or any(x.tag in ("p", "li", "dd") for x in p.descendants()):
            continue
        n_max, extrait = 0, ""
        en_cellule = any(x.tag in ("td", "th") for x in p.ancetres())
        for phrase in RE_FIN_PHRASE_L12.split(p.texte_propre()):
            # TF-3219 : une suite de codes a son constat, avec son remède (hors cellule, jugée à part)
            if not en_cellule and _suites_de_codes(phrase):
                continue
            n = _enumeration_virgules(phrase)
            if n > n_max:
                n_max, extrait = n, phrase.strip()
        if n_max >= SEUIL_ENUM_VIRGULES:
            vus_l12 += 1
            warns.append(f"L12 (virgules) énumération en prose (avertissement) : {n_max} éléments séparés "
                         f"par des virgules dans une phrase (« {extrait[:70]}… », {p.chemin()}) — "
                         "au-delà de trois, une liste à puces (E-11) : le lecteur compte, compare "
                         "et repère l'élément qu'il cherche.")

    # --- L12 (codes) : une suite de QUATRE codes ou plus dans une phrase (TF-3219, RA-242) ---
    # Voir `SEUIL_SUITE_CODES` pour le fait, la définition d'un code et ce qui n'est pas accusé. Tout bloc de
    # texte est lu, pas seulement `p`, `li` et `dd` : la phrase du fait tenait dans un conteneur que « virgules »
    # ne regarde pas. AVERTISSEMENT, une ligne par bloc, six au plus puis le total dit.
    suites_vues = []
    for bloc in [a.racine, *a.racine.descendants()]:
        if bloc.tag not in BLOCS_DE_FLUX or bloc.tag in ("td", "th", "pre"):
            continue
        if any(x.tag in ("pre", "script", "style", "template", "td", "th")
               for x in bloc.ancetres()) or _contenu_cite(bloc):
            continue
        for n_codes, suite in _suites_de_codes(_texte_du_flux(bloc)):
            suites_vues.append((n_codes, suite, bloc.chemin()))
    for n_codes, suite, ou in suites_vues[:6]:
        warns.append(f"L12 (codes) suite de {n_codes} codes en prose (avertissement) : « {suite[:70]}"
                     f"{'…' if len(suite) > 70 else ''} » ({ou}) — le lecteur ne sait ni ce que désigne "
                     "chaque code ni lequel le concerne, et ne peut pas les parcourir. Une liste "
                     "numérotée (`<ol>`), chaque code suivi de son titre (« G4 — titre de l'exercice »).")
    if len(suites_vues) > 6:
        warns.append(f"L12 (codes) suite de codes en prose (avertissement) : {len(suites_vues) - 6} autre(s) "
                     "suite(s), même remède.")

    # --- L12 (cellules) : plusieurs faits enchaînés par des points-virgules dans une cellule (TF-1665) ---
    # RT-33 du lot Produit-64 20261012b : 25 cellules de constat sur 52 d'un comparatif remis
    # enchaînaient deux faits ou plus par un point-virgule ; le porteur a demandé des puces. Les deux
    # branches de L12 ci-dessus ne voyaient rien : l'une ne lit que des paires « clé — valeur » et
    # seulement au-delà de trois, l'autre que des virgules. AVERTISSEMENT (D-70 (b)) : une règle
    # neuve n'entre en échec qu'après la mesure de son bruit sur le parc. Une cellule qui porte déjà
    # une liste ou des blocs, une cellule citée (data-cite) et une cellule de code ne sont pas
    # jugées.
    for t in [n for n in a.racine.descendants() if n.tag == "table"]:
        cellules_l12 = []
        for td in (n for n in t.descendants() if n.tag == "td"):
            # Une cellule déjà structurée en blocs (liste, paragraphes, dépliant) n'est pas une
            # phrase : ses points-virgules se lisent dans des blocs que le lecteur voit séparés.
            if _contenu_cite(td) or any(x.tag in ("ul", "ol", "code", "pre", "table", "p", "div",
                                                  "details", "dl", "blockquote")
                                        for x in td.descendants()):
                continue
            segments = [s.strip() for s in td.texte_propre().split(";")]
            faits = [s for s in segments if RE_SEGMENT_CELLULE.search(s)]
            if len(segments) >= 2 and len(faits) >= 2:
                cellules_l12.append(td)
        if cellules_l12:
            extrait = cellules_l12[0].texte_propre()
            warns.append(f"L12 (cellules) énumération en cellule (avertissement) : {len(cellules_l12)} "
                         f"cellule(s) enchaînent plusieurs faits par des points-virgules "
                         f"(« {extrait[:70]}… », {cellules_l12[0].chemin()}) — une liste à puces "
                         "par fait dans la cellule (`<ul>`) : le lecteur compte les faits et "
                         "lit chacun seul (E-11).")

    # --- L12 (cellules, suite) : l'énumération PAR VIRGULES dans une cellule, et la colonne dont les
    #     cellules sœurs n'ont pas la même forme (TF-1967, RT-16, lot Produit-84 20261019e) ----------
    #
    # LE FAIT. Une cellule énumérait ses éléments par des virgules à côté de cellules en listes, et
    # une colonne de trois ou quatre points s'écrivait en paragraphe : deux remarques de
    # l'utilisateur, `check_html` PASS. La branche L12 des cellules ne lit que les points-virgules, la
    # branche des virgules ne lit que `p`, `li` et `dd`.
    #
    # DEUX LECTURES, en AVERTISSEMENT (règle neuve, D-70 (b)) :
    #   (a) une cellule de texte seul qui énumère QUATRE éléments ou plus par des virgules (même
    #       seuil et même grammaire que L12 des phrases) ;
    #   (b) une colonne dont une cellule au moins est une LISTE (`<ul>`/`<ol>` de deux éléments ou
    #       plus) et une autre énumère en prose — trois éléments par virgules, ou trois phrases
    #       courtes, ou trois paragraphes : deux formes dans une même colonne.
    # Une cellule citée (`data-cite`), de code ou déjà structurée n'est pas jugée en (a). Écart voulu :
    # `data-forme-ok="<raison, 8 caractères au moins>"` sur la cellule, le tableau ou un ancêtre.
    def _liste_de_cellule(td):
        return any(x.tag in ("ul", "ol") and sum(1 for li in x.descendants() if li.tag == "li") >= 2
                   for x in td.descendants())

    def _enumere_en_prose(td, seuil_virgules):
        """La cellule énumère-t-elle en prose ? (virgules, phrases courtes ou paragraphes)"""
        if _contenu_cite(td) or _liste_de_cellule(td) \
                or any(x.tag in ("code", "pre", "table") for x in td.descendants()):
            return False
        paragraphes = [x for x in td.descendants() if x.tag == "p"]
        if seuil_virgules <= 3 and len(paragraphes) >= 3:
            return True
        texte = " ".join(td.texte_propre().split())
        if any(_enumeration_virgules(ph) >= seuil_virgules for ph in RE_FIN_PHRASE_L12.split(texte)):
            return True
        if seuil_virgules <= 3:
            phrases = [s for s in re.split(r"(?<=[.;])\s+", texte) if len(s.split()) >= 2]
            return len(phrases) >= 3
        return False

    for t in [n for n in a.racine.descendants() if n.tag == "table"]:
        if any(len((x.att("data-forme-ok") or "").strip()) >= 8 for x in [t, *t.ancetres()]):
            continue
        lignes_l = [[c for c in tr.enfants if isinstance(c, Noeud) and c.tag == "td"]
                    for tr in t.descendants()
                    if tr.tag == "tr" and not any(x.tag == "thead" for x in tr.ancetres())]
        cellules_virgules = [td for ligne in lignes_l for td in ligne
                             if not any(len((x.att("data-forme-ok") or "").strip()) >= 8
                                        for x in [td, *td.ancetres()])
                             and not any(x.tag in ("ul", "ol", "p", "div", "details", "dl", "blockquote")
                                         for x in td.descendants())
                             and _enumere_en_prose(td, SEUIL_ENUM_VIRGULES)]
        if cellules_virgules:
            warns.append(
                f"L12 (cellules, suite) énumération en cellule (virgules, avertissement) : {len(cellules_virgules)} "
                f"cellule(s) énumèrent {SEUIL_ENUM_VIRGULES} éléments ou plus par des virgules "
                f"(« {cellules_virgules[0].texte_propre()[:70]}… », {cellules_virgules[0].chemin()}) — "
                "une liste à puces dans la cellule (`<ul>`) : le lecteur compte les éléments et lit "
                "chacun seul (E-11). Écart voulu : `data-forme-ok=\"<raison>\"`.")
        largeur = max((len(ligne) for ligne in lignes_l), default=0)
        for idx in range(largeur):
            col = [ligne[idx] for ligne in lignes_l if len(ligne) > idx
                   and not any(len((x.att("data-forme-ok") or "").strip()) >= 8
                               for x in [ligne[idx], *ligne[idx].ancetres()])]
            listes = [td for td in col if _liste_de_cellule(td)]
            proses = [td for td in col if not _liste_de_cellule(td) and _enumere_en_prose(td, 3)]
            if listes and proses:
                warns.append(
                    f"L12 (cellules, suite) colonne de formes mêlées (avertissement) : dans la colonne {idx + 1}, "
                    f"{len(listes)} cellule(s) en liste et {len(proses)} qui énumèrent en prose "
                    f"(« {proses[0].texte_propre()[:60]}… », {proses[0].chemin()}) — des cellules sœurs "
                    "d'une même colonne prennent la même forme : mettre en liste celles qui "
                    "énumèrent, pour que le lecteur compare d'une ligne à l'autre. Écart voulu : "
                    "`data-forme-ok=\"<raison>\"`.")
                break

    # --- L37 : un écart dit son remède, ligne à ligne (TF-1664) ------------------------------
    # RT-58 du lot Produit-64 20261012b : un comparatif portait deux colonnes de statut, 21 lignes
    # sur 26 en « Écart » ou « Partiel », et AUCUNE ne disait quoi faire — les remèdes vivaient
    # dans un autre tableau, sans renvoi ligne à ligne. check_html, render_page et les oracles de
    # forge-design rendaient PASS ; le porteur l'a renvoyé : « pour chaque ligne de la
    # comparaison, fournis les actions de remédiation ». Aucune règle ne reliait une valeur
    # d'écart à un remède (L3 juge la légende, L10 l'exemple de lecture, L27 la définition).
    # Une ligne dont une cellule porte un statut DÉFAVORABLE porte aussi son action : une cellule
    # non vide d'une colonne d'action (Action, Remédiation, Correctif, À faire…), ou un lien
    # interne (`href="#…"`) vers l'action, hors de la cellule de statut. Entrée en avertissement
    # (D-70 (b)) ; BLOQUANTE depuis TF-1688 (décision humaine du 14/10/2026, sur 8 pages averties
    # du parc, toutes de vrais cas).
    def _norm_statut(s):
        s = unicodedata.normalize("NFD", s or "")
        s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
        return re.sub(r"^[^\w]+|[^\w]+$", "", re.sub(r"\s+", " ", s)).strip()

    for t in [n for n in a.racine.descendants() if n.tag == "table"]:
        declares = {_norm_statut(v) for v in (t.att("data-statut-defavorable") or "").split("|")
                    if v.strip()}
        defavorables = set(STATUTS_DEFAVORABLES) | declares
        entetes = [n for n in t.descendants() if n.tag == "th"
                   and n.parent is not None and n.parent.tag == "tr"
                   and any(x.tag == "thead" for x in n.ancetres())]
        idx_action = set()
        if entetes:
            freres = [c for c in entetes[0].parent.enfants
                      if isinstance(c, Noeud) and c.tag in ("th", "td")]
            idx_action = {i for i, c in enumerate(freres) if RE_TH_ACTION.search(c.texte_propre())}
        lignes = [tr for tr in t.descendants() if tr.tag == "tr"
                  and not any(x.tag == "thead" for x in tr.ancetres())]
        en_ecart, sans_remede, valeur = 0, [], ""
        for tr in lignes:
            cellules = [c for c in tr.enfants if isinstance(c, Noeud) and c.tag in ("td", "th")]
            statuts = [c for c in cellules if "data-statut-defavorable" in c.attrs
                       or (len(c.texte_propre()) <= 40
                           and _norm_statut(c.texte_propre()) in defavorables)]
            if not statuts:
                continue
            en_ecart += 1
            action = any(i in idx_action and len(re.sub(r"[\W_]+", "", c.texte_propre())) >= 3
                         for i, c in enumerate(cellules))
            lien = any(x.tag == "a" and (x.att("href") or "").startswith("#")
                       and len(x.att("href") or "") > 1
                       for c in cellules if c not in statuts for x in c.descendants())
            if not (action or lien):
                sans_remede.append(tr)
                valeur = valeur or statuts[0].texte_propre()
        if sans_remede:
            fails.append(f"L37 écart sans remède : {len(sans_remede)} ligne(s) sur "
                         f"{en_ecart} en statut défavorable (« {valeur[:24]} ») ne disent pas quoi "
                         f"faire ({t.chemin()}) — chaque ligne en écart porte son action : une "
                         "colonne Action / Remédiation renseignée, ou un lien interne (#…) vers "
                         "l'action qui la lève ; une ligne tenue dit « aucune action » et pourquoi.")

    # --- L38 : un listing porte son détail, il ne le renvoie pas à un autre chapitre (TF-1742) --
    # LE FAIT (lot Produit-03 20260908a, RA-41 ; classe page-html-liste-renvoi-sans-detail, fondée
    # le 03/09 par TF-0757, deuxième occurrence). Un listing de neuf actions dont le détail vivait
    # dans SIX chapitres : le chapitre 3 reprenait et complétait chaque ligne du tableau du
    # chapitre 2. check_html PASS (36 règles), render_page PASS en trois états, l'oracle de
    # filtres PASS ; le destinataire : « le listing affiche des informations, mais pas toutes, et
    # certaines autres sont reprises et complétées dans les chapitres suivants ».
    # LA MESURE. Une ligne de corps de tableau renvoie par une ancre interne (`href="#…"`) vers un
    # élément HORS du tableau ; la section visée (l'élément, ou le titre et ce qui le suit
    # jusqu'au titre suivant de même rang) S'OUVRE sur l'objet de la ligne (son titre commence
    # par le texte de la première cellule) et porte au moins 15 mots que la ligne n'a pas. Deux
    # lignes au moins, vers deux cibles distinctes : une référence commune à toutes les lignes
    # (une procédure de retour arrière) n'est pas le détail d'un objet. Une ligne en statut
    # défavorable est écartée : son lien vers l'action est le remède que L37 prescrit.
    # Entrée en AVERTISSEMENT (règle neuve, D-70 (b)) ; BLOQUANTE depuis TF-3228 (lot Produit-90 20261215d, RT-7,
    # 15/12/2026). Le porteur a refusé une fiche dont 15 lignes renvoyaient chacune à une fiche plus bas (L38 l'avait
    # dit, en avertissement) : « fais une liste avec accordéon pour le détail. Ce principe devrait être automatique avec
    # la Factory lorsque les listes ont des détails. » Sa demande vaut décision. Mesure du 15/12/2026 sur le parc
    # versionné du pilot et des 13 forges (1 043 pages) : 4 pages accusées, dont 1 seule passe de PASS à FAIL.
    # Sortie déclarative inchangée : `data-renvoi-ok` sur le tableau.
    # Hors mesure, et publié au périmètre de non-mesure : un objet du sujet ABSENT du listing (les
    # phases A′ et C du cas fondateur), et un complément écrit ailleurs sans lien depuis la ligne.
    def _mots(txt):
        return set(re.findall(r"[^\W\d_]{3,}", (txt or "").lower()))

    def _cle(txt):
        return re.sub(r"[^0-9a-zà-ÿ]+", "", (txt or "").lower())

    def _section_visee(cible):
        """(titre, texte) de la section qu'ouvre `cible`."""
        m = re.match(r"^h([1-6])$", cible.tag)
        if m and cible.parent is not None:
            rang, vu, morceaux = int(m.group(1)), False, []
            for f in cible.parent.enfants:
                if f is cible:
                    vu = True
                    continue
                if not vu or not isinstance(f, Noeud):
                    continue
                mf = re.match(r"^h([1-6])$", f.tag)
                if mf and int(mf.group(1)) <= rang:
                    break
                morceaux.append(f.texte_propre())
            return cible.texte_propre(), cible.texte_propre() + " " + " ".join(morceaux)
        titre = next((d for d in cible.descendants() if re.match(r"^h[1-6]$", d.tag)), None)
        texte = cible.texte_propre()
        return (titre.texte_propre() if titre is not None else texte[:120]), texte

    def _porte_identifiant(cellule, cible, titre):
        """TF-2921 : la première cellule est un IDENTIFIANT SEUL (`EL-02`, `A07:2021`, `12` : un mot, un chiffre
        au moins), et la cible le porte dans son `id` ou dans son en-tête, sans l'ouvrir : « Constat critique
        EL-02 », `id="fiche-el-02"`. Les jetons de l'identifiant se retrouvent dans l'ordre, séparés d'un
        signe au plus, sans prolongement par un chiffre ou une lettre (`el-02` n'est pas `el-020`)."""
        txt = (cellule or "").strip().lstrip("#")
        if not re.fullmatch(r"\S{2,24}", txt) or not re.search(r"\d", txt):
            return False
        jetons = re.findall(r"[0-9a-zà-ÿ]+", txt.lower())
        if not jetons:
            return False
        motif_id = re.compile(r"(?<![0-9a-zà-ÿ])" + r"[^0-9a-zà-ÿ]{0,2}".join(map(re.escape, jetons))
                              + r"(?![0-9a-zà-ÿ])")
        return any(motif_id.search(x.lower()) for x in ((cible.att("id") or ""), titre or ""))

    ids_l38 = {n.att("id"): n for n in a.racine.descendants() if n.att("id")}
    for t in [n for n in a.racine.descendants() if n.tag == "table"]:
        if any("data-renvoi-ok" in x.attrs for x in [t, *t.ancetres()]):
            continue
        dans_table = set(map(id, t.descendants()))
        renvois = {}
        for tr in (x for x in t.descendants() if x.tag == "tr"
                   and not any(y.tag == "thead" for y in x.ancetres())):
            cellules = [c for c in tr.enfants if isinstance(c, Noeud) and c.tag in ("td", "th")]
            if not cellules:
                continue
            if any(len(c.texte_propre()) <= 40 and _norm_statut(c.texte_propre())
                   in STATUTS_DEFAVORABLES for c in cellules):
                continue
            cle = _cle(cellules[0].texte_propre())
            if len(cle) < 2:
                continue
            mots_ligne = _mots(tr.texte_propre())
            for lien in (x for x in tr.descendants() if x.tag == "a"):
                href = (lien.att("href") or "").strip()
                cible = ids_l38.get(href[1:]) if href.startswith("#") and len(href) > 1 else None
                if cible is None or id(cible) in dans_table:
                    continue
                titre, texte = _section_visee(cible)
                neufs = _mots(texte) - mots_ligne
                if ((_cle(titre).startswith(cle) or _porte_identifiant(cellules[0].texte_propre(), cible, titre))
                        and len(neufs) >= 15):
                    renvois.setdefault(href, (cellules[0].texte_propre(), len(neufs)))
        if len(renvois) >= 2:
            href, (objet, nb) = next(iter(renvois.items()))
            fails.append(
                f"L38 listing qui renvoie son détail ailleurs : {len(renvois)} "
                f"ligne(s) de {t.chemin()} renvoient vers une section d'un autre chapitre qui "
                f"reprend le même objet et le complète — « {objet[:40]} » → {href}, {nb} mots que la "
                "ligne n'a pas (TF-1742, TF-3228, classe page-html-liste-renvoi-sans-detail). Le lecteur du "
                "listing n'a pas toute l'information : la porter DANS la ligne, en ligne dépliable "
                "(`tr[data-detail]`, L17), et retirer la section qui la double. Le composant se pose par "
                "`node embarquer-composants.mjs --poser <page.html> --composants table-detail.js` (scripts/ "
                "du socle), puis `DigitAITableDetail.initAll()` après le bloc posé ; exemple complet, règle "
                "d'impression comprise, dans assets/boilerplate.html (references/composants.md § 10). Un "
                "listing de renvoi voulu se déclare par `data-renvoi-ok` sur le tableau.")

    # --- L39 : une forme que le socle couvre ne se réalise pas à la main (TF-1857) ------------
    # LE FAIT (lot Produit-79 20261017c, RA-12 ; classe graphique-maison-hors-composant-du-socle).
    # Un tableau de bord de six graphiques SVG écrits à la main et d'une rangée de sept chiffres clés
    # en `div.kpi` : composants.md § 14 (tuiles d'indicateurs) et § 15 (barres empilées) les déclarent
    # obligatoires (🔴), aucun contrôle ne les exigeait. check_html PASS (47 règles), render_page
    # PASS, l'exploitant a refusé la page.
    # LA MESURE. Deux formes, deux mesures structurelles (voir les helpers `_l39_*`) :
    #   · une RANGÉE DE CHIFFRES CLÉS : au moins trois frères d'un même parent portant une classe de
    #     chiffre clé (RE_CHIFFRE_CLE, `tuile` comprise), au moins trois avec un chiffre, qui ne sont
    #     NI la structure du composant (`.tuile-valeur`, § 14) NI un chiffre qui filtre
    #     (`data-kpi-filtre`, § 8) : porter le nom de classe `tuile` sans la structure ne suffit pas
    #     (essai : 8 pages sur 11 nommées `tuile` n'avaient que `span.tv` et `span.tl` écrits à la main) ;
    #   · un GRAPHIQUE EN BARRES : un <svg> hors du composant (ni `.graphe-svg`, ni dans
    #     `[data-graphe-empile]`) qui porte au moins quatre rectangles de même épaisseur,
    #     régulièrement espacés, alignés sur une arête et de longueurs variables.
    # SORTIE DÉCLARATIVE : `data-hors-composant="<raison>"` (au moins 8 caractères) sur la rangée, le
    # <svg> ou un ancêtre — l'écart voulu se dit, il ne se tait pas.
    # AVERTISSEMENT (règle neuve). Mesure de bruit du 18/10/2026 sur les 176 pages HTML des
    # `output\` du parc (produits et pilot, hors fixtures et copies de travail) : rangée de chiffres
    # 90 pages (51 %), barres 8 pages (4,5 %), zéro faux positif relevé à la lecture des 98 accusées ;
    # la rangée accuse en majorité des pages d'avant le composant (naissance : 03/10/2026). Détail et
    # limites : references/lisibilite.md, § L39.
    def hors_composant(n):
        return any(("graphe-svg" in x.classes()) or ("data-graphe-empile" in x.attrs)
                   for x in [n, *n.ancetres()])

    accusees_kpi, accusees_barres = [], []
    def du_socle(c):
        """Un bloc du socle : la structure du composant (`.tuile-valeur`) ou un chiffre qui filtre."""
        return (c.att("data-kpi-filtre") is not None
                or any("tuile-valeur" in d.classes() for d in c.descendants()))

    for p in [a.racine, *a.racine.descendants()]:
        if p.tag in ("svg", "script", "style"):
            continue
        freres = [c for c in p.enfants if isinstance(c, Noeud) and not du_socle(c)
                  and any(RE_CHIFFRE_CLE.match(k) for k in c.classes())]
        if len(freres) >= 3 and sum(1 for c in freres if re.search(r"\d", c.texte_propre())) >= 3:
            accusees_kpi.append((p, len(freres), freres))
    for svg in [n for n in a.racine.descendants() if n.tag == "svg"]:
        if hors_composant(svg):
            continue
        forme = _l39_barres(svg)
        if forme:
            accusees_barres.append((svg, forme))

    def _motif_valide(noeuds):
        m = _l39_motif(noeuds)
        return m is not None and len(m) >= L39_MOTIF_MIN

    accusees_kpi = [x for x in accusees_kpi if not _motif_valide([x[0], *x[2]])]
    accusees_barres = [x for x in accusees_barres if not _motif_valide([x[0]])]
    if accusees_kpi:
        p, n, freres = accusees_kpi[0]
        warns.append(
            f"L39 rangée de chiffres clés réalisée hors composant (avertissement) : "
            f"{len(accusees_kpi)} rangée(s) de blocs de chiffre clé écrites à la main — la première, "
            f"{n} blocs « {freres[0].texte_propre()[:36]} »… ({p.chemin()}). Le composant tuiles "
            "d'indicateurs du socle les couvre (libellé, valeur, écart, sens, comparaison : "
            "composants.md § 14, assets/tuiles-indicateurs.css et .js ; un chiffre qui filtre une "
            "liste : § 8, kpi-filter.js). L'employer, ou déclarer l'écart voulu par "
            'data-hors-composant="<raison, 8 caractères au moins>" sur la rangée (TF-1857, classe '
            "graphique-maison-hors-composant-du-socle).")
    if accusees_barres:
        svg, (sens, nb) = accusees_barres[0]
        nom = svg.att("aria-label") or svg.att("id") or svg.chemin()
        warns.append(
            f"L39 graphique en barres réalisé hors composant (avertissement) : "
            f"{len(accusees_barres)} <svg> tracent à la main une série de barres — le premier, "
            f"« {nom[:60]} » : {nb} barres {sens}es régulièrement espacées. Le composant barres "
            "empilées du socle les couvre (1 à 6 séries, valeurs ou pourcentages, infobulle par "
            "segment, vue tableau : composants.md § 15, assets/barres-empilees.css et .js). "
            'L\'employer, ou déclarer l\'écart voulu par data-hors-composant="<raison, 8 '
            "caractères au moins>\" sur le <svg> (TF-1857, classe "
            "graphique-maison-hors-composant-du-socle).")

    # --- L40 : le budget de mots d'une section de contenu (TF-2813) ---------------------------------
    # Déclaration, valeur par défaut, comptage et exemption : voir le bloc de constantes L40 plus haut.
    def _porteur_budget(attribut):
        """Le premier élément de la page, hors section, qui déclare `attribut` (html, body, main, conteneur)."""
        for x in a.racine.descendants():
            if attribut in x.attrs and x.tag != "section":
                return x
        return None

    page_budget, refus_page = None, None
    porteur = _porteur_budget("data-budget-mots")
    if porteur is not None:
        page_budget, refus_page = _budget_mots(porteur.att("data-budget-mots"))
        if refus_page:
            fails.append(f"L40 budget de mots de la page : {refus_page} ({porteur.chemin()}).")
    sections_l40 = [x for x in a.racine.descendants() if x.tag == "section"]
    for s in sections_l40:
        propre = "data-budget-mots" in s.attrs
        budget, refus = (None, None)
        if propre:
            budget, refus = _budget_mots(s.att("data-budget-mots"))
            if refus:
                fails.append(f"L40 budget de mots de la section {s.chemin()} : {refus}.")
                continue
        elif page_budget is not None:
            budget = page_budget
        if budget is None:
            continue
        ident = f"#{s.att('id')}" if s.att("id") else s.chemin()
        if propre and page_budget is not None and budget > page_budget:
            motif = (s.att("data-budget-mots-motif") or "").strip()
            if len(motif) < L40_MOTIF_MIN:
                fails.append(
                    f"L40 section {ident} relève son budget de {page_budget} à {budget} mots sans motif — une "
                    f"exemption se dit : data-budget-mots-motif=\"<raison, {L40_MOTIF_MIN} caractères au moins>\" "
                    "sur la section, ou revenir au budget de la page (TF-2813).")
                continue
        mots = _mots_lus(s)
        if mots > budget:
            d_ou = ("déclaré sur la section" if propre
                    else f"déclaré par la page ({porteur.chemin()})")
            if not propre and (porteur.att("data-budget-mots") or "").strip().lower() in ("", "defaut", "défaut"):
                d_ou = (f"défaut du socle, 90e centile de 300 sections des gabarits de documents du pilot, mesuré "
                        f"le 06/12/2026 ; déclaré par la page ({porteur.chemin()})")
            fails.append(
                f"L40 section {ident} de {mots} mots pour un budget de {budget} ({d_ou}) — le visiteur lit la "
                "prose d'un trait : couper, scinder en deux sections, ou sortir le détail vers un tableau, un bloc "
                "de code ou une page à part. Un mot vague du commanditaire se traduit en fait vérifiable ou se "
                "retire, il ne se définit pas dans le texte publié. Relever le budget de CETTE section : "
                "data-budget-mots=\"<N>\" et data-budget-mots-motif=\"<raison>\" sur elle (TF-2813, lisibilite.md L40).")
    porteur_total = _porteur_budget("data-budget-mots-total")
    if porteur_total is not None:
        brut_total = (porteur_total.att("data-budget-mots-total") or "").strip()
        total = int(brut_total) if brut_total.isdigit() else 0
        if total < 1:
            fails.append("L40 budget de mots de la page entière : `data-budget-mots-total` demande un nombre "
                         f"entier d'au moins 1, sans valeur par défaut ({porteur_total.chemin()}).")
        else:
            corps = next((x for x in a.racine.descendants() if x.tag == "body"), a.racine)
            mots_page = _mots_lus(corps, sans_sections=False)
            if mots_page > total:
                fails.append(
                    f"L40 page de {mots_page} mots pour un budget total de {total} (data-budget-mots-total sur "
                    f"{porteur_total.chemin()}) : tout le texte lu compte, sections comprises, hors tableaux, blocs de "
                    "code, schémas et sommaires. Couper, ou déplacer le détail vers une autre page (TF-2813).")
    if (porteur is not None) and not sections_l40:
        warns.append(
            f"L40 budget de mots déclaré ({porteur.chemin()}) sans aucune <section> à mesurer : rien n'est "
            "jugé par section (le budget total, s'il est déclaré, l'est) — découper le texte en <section> "
            "pour que le budget borne quelque chose (TF-2813).")

    # --- L35 : la typographie française tient aux coupures de ligne (TF-1384) ----------
    # RG-16 (26/09/2026) : sur une présentation, des deux-points ouvraient une ligne, « (point »
    # finissait une ligne et « 4) » ouvrait la suivante, un titre se coupait entre « chapitre » et
    # « 4 » — deux remises remplacées le même jour pour la typographie seule, et aucune règle du
    # socle ne parlait de l'espace insécable. Une espace ORDINAIRE devant une ponctuation haute,
    # à l'intérieur des guillemets, entre un nom et son numéro ou entre un mois et son année est
    # un point de coupure : le navigateur peut y couper la ligne. AVERTISSEMENT (règle neuve).
    if _langue_francaise(a):
        typo = {k: [] for k in RE_TYPO_FR}
        for bloc in [n for n in a.racine.descendants() if n.tag in BLOCS_TYPO]:
            if any(x.tag in BLOCS_TYPO for x in bloc.descendants()):
                continue
            if _cite(bloc) or _contenu_cite(bloc) or any(x.tag in BALISES_CITATION for x in bloc.descendants()):
                continue
            t = re.sub(r"[ \t\r\n]+", " ", bloc.texte()).strip()
            for cle, rx in RE_TYPO_FR.items():
                for m in rx.finditer(t):
                    typo[cle].append(t[max(0, m.start() - 18):m.end() + 6].strip())
        total = sum(len(v) for v in typo.values())
        if total:
            detail = " · ".join(f"{len(v)} {LIBELLES_TYPO_FR[k]} (« {v[0]} »)" for k, v in typo.items() if v)
            warns.append(f"L35 typographie française (avertissement) : {total} espace(s) ordinaire(s) "
                         f"là où la ligne ne doit pas couper — {detail}. Remède : espace insécable "
                         "(&nbsp;, U+00A0 ; la fine U+202F est acceptée mais hors de la liste blanche des glyphes, TF-0490) devant : ; ! ? et à l'intérieur de « », entre un nom "
                         "et son numéro, entre un mois et son année.")

    # --- L36 : le contenu d'AUTEUR n'est pas livré au lecteur (TF-1283) -----------------
    # Récidive mesurée le 21/09/2026 (classe contenu-d-auteur-livre-au-lecteur, TF-1142) : le
    # porteur avait demandé le 15/09 de sortir du guide développeur l'état des arbitrages ; six
    # jours plus tard, un chapitre neuf en réintroduisait 13 emplacements (« ce qui n'est pas
    # tranché », « séance à planifier », « proposée, pas arrêtée », « en cours d'arbitrage »…),
    # dont un injecté par le GÉNÉRATEUR et absent de la source — et sept oracles rendaient PASS.
    # La règle lit le texte VISIBLE de la page rendue. Elle juge l'ÉTAT d'un sujet en cours de
    # gouvernance, pas la DESTINATION d'une escalade (« faire trancher par la Design Authority »
    # reste un geste du lecteur). AVERTISSEMENT (règle neuve) ; zone citée (data-cite) exclue.
    auteur = []
    for bloc in [n for n in a.racine.descendants() if n.tag in BLOCS_TYPO]:
        if any(x.tag in BLOCS_TYPO for x in bloc.descendants()):
            continue
        if _cite(bloc) or _contenu_cite(bloc):
            continue
        t = bloc.texte_propre()
        for m in RE_CONTENU_AUTEUR.finditer(t):
            auteur.append((m.group(0), bloc.chemin()))
    if auteur:
        exemples = " · ".join(f"« {x} » ({ou})" for x, ou in auteur[:3])
        warns.append(f"L36 contenu d'auteur livré au lecteur (avertissement) : {len(auteur)} "
                     f"marqueur(s) d'un sujet en cours de gouvernance — {exemples}"
                     f"{' …' if len(auteur) > 3 else ''}. Le lecteur reçoit ce qui est ARRÊTÉ ; "
                     "l'état des arbitrages vit dans le document d'auteur (classe "
                     "contenu-d-auteur-livre-au-lecteur).")

    # --- L15 : glyphes en content: CSS hors liste blanche (AVERTISSEMENT) ---
    # TF-0435 (lot Produit-05 20260820b) : un chevron écrit content: "\25B6" passait tous les
    # oracles et s'affichait en tofu sur mobile — la pile de repli mono n'a pas ce caractère.
    # Contrôle statique bon marché : tout caractère hors Latin-1 et hors liste blanche de
    # glyphes réputés présents est SIGNALÉ, jamais un échec : « vérifiez ce glyphe sur un
    # poste sans vos polices ». Corrigé dans le socle par la même occasion (chevrons U+203A).
    vus_glyphes = set()
    for m in RE_CONTENT_CSS.finditer(_sans_commentaires(html)):
        brut = m.group(2)
        texte_css = re.sub(r"\\([0-9a-fA-F]{1,6})\s?", lambda x: chr(int(x.group(1), 16)), brut)
        for ch in texte_css:
            o = ord(ch)
            if o < 0x0100 or ch in GLYPHES_SURS or ch in vus_glyphes:
                continue
            vus_glyphes.add(ch)
            warns.append(f"L15 glyphe « {ch} » (U+{o:04X}) en content: CSS hors liste blanche — "
                         "vérifiez son rendu sur un poste sans vos polices (pile de repli) ; "
                         "préférez › ‹ • – → ou une icône SVG dessinée.")

    # --- L16 : onglets accessibles (composant tabs.js) ------------------------
    # TF-0425 (lot Produit-05 20260820a) : tout role=tab vise un tabpanel résolu, tout tabpanel
    # est étiqueté par son onglet, et les panneaux masqués sont réaffichés à l'impression.
    tabs = [n for n in a.racine.descendants() if n.att("role") == "tab"]
    panels = [n for n in a.racine.descendants() if n.att("role") == "tabpanel"]
    for t in tabs:
        ac = (t.att("aria-controls") or "").strip()
        if not ac or ac not in ids or ids[ac].att("role") != "tabpanel":
            fails.append(f"L16 onglet « {t.texte_propre()[:30]} » sans panneau résolu — "
                         "aria-controls doit viser un élément role=\"tabpanel\" existant "
                         f"({t.chemin()}).")
    for p in panels:
        lb = (p.att("aria-labelledby") or "").strip()
        if not lb or lb not in ids or ids[lb].att("role") != "tab":
            fails.append(f"L16 panneau #{p.att('id') or '?'} sans onglet étiqueteur — "
                         "aria-labelledby doit viser son role=\"tab\".")
    panneaux_masques = panels and any("hidden" in p.attrs for p in panels)
    if panneaux_masques and not RE_PRINT_TABPANEL.search(html):
        fails.append("L16 panneaux d'onglets masqués et aucune règle @media print ne les "
                     "réaffiche — à l'impression, TOUS les panneaux se lisent "
                     "([role=\"tabpanel\"][hidden] { display: block !important; } sous @media print : sans "
                     "`!important`, la garde `[hidden]` de L23 l'emporte et le panneau ne s'imprime pas).")
    # TF-3236 — la règle d'impression existe, mais elle PERD contre la garde de L23 (voir `reaffichages_imprimes`).
    # Un panneau que le balisage n'écrit pas `hidden` le devient au chargement (tabs.js) : la garde suffit à juger.
    elif panels and garde_hidden_posee(css):
        regles_imp = reaffichages_imprimes(a.styles, "tabpanel")
        if regles_imp and not any("!important" in v for _, v in regles_imp):
            sel, val = regles_imp[0]
            fails.append(
                f"L16 règle d'impression des panneaux sans `!important` : « {sel} {{ display: {val} }} » sous "
                "@media print perd contre la garde `[hidden] { display: none !important; }` de L23 — une déclaration "
                "normale ne bat jamais une déclaration `!important`, et aucun panneau masqué ne s'imprime (mesuré "
                "dans Chromium sous media print, TF-3236). Écrire `[role=\"tabpanel\"][hidden] { display: block "
                "!important; }` sous @media print.")

    # --- L42 : un lien mène d'abord à la cible de son propre onglet (TF-3220, RA-243) -----------
    # Voir `RE_CODE_ONGLET` pour le fait, les définitions et la sévérité. AVERTISSEMENT.
    vers_autre_onglet = liens_vers_un_autre_onglet(a, ids)
    if vers_autre_onglet:
        exemples = " ; ".join(
            f"« {(x['lien'].texte_propre() or '(sans texte)')[:30]} » → {x['href']} (onglet « {x['onglet_vise'][:30]} ») "
            f"{LIEU_L42[x['via']]} « {x['onglet_porteur'][:30]} », "
            f"qui porte #{x['jumelle']}" for x in vers_autre_onglet[:3])
        warns.append(
            f"L42 lien qui change d'onglet alors que son onglet porte la même cible (avertissement) : "
            f"{len(vers_autre_onglet)} lien(s) — {exemples}{' …' if len(vers_autre_onglet) > 3 else ''}. "
            "Le lecteur clique et quitte son parcours pour lire la fiche d'un autre : un lien mène d'abord à la "
            "cible de son propre onglet. Remède : viser l'identifiant de l'onglet qui porte le lien "
            "(#<préfixe de cet onglet>-<suffixe>). Si le renvoi vers l'autre onglet est voulu, nommer cet onglet "
            "dans le texte, le `title` ou l'`aria-label` du lien (« G19 du parcours P1 ») : il n'est plus accusé. "
            "Ne sont pas accusés : un lien vers une cible sans jumelle dans son onglet, un lien d'un groupe d'onglets "
            "à un autre, un lien vers un onglet ou un panneau lui-même.")

    # --- L17 : ligne de tableau dépliable (composant table-detail.js) ---------
    # TF-0432 (lot Produit-05 20260820b) : toute ligne tr[data-detail] a un id et un bouton qui la
    # vise, sa cellule couvre toutes les colonnes, et elle s'imprime dépliée.
    details = [n for n in a.racine.descendants() if n.tag == "tr" and "data-detail" in n.attrs]
    boutons_controls = {(n.att("aria-controls") or "").strip()
                        for n in a.racine.descendants() if n.tag == "button"}
    for det in details:
        did = (det.att("id") or "").strip()
        if not did:
            fails.append(f"L17 ligne de détail sans id ({det.chemin()}) — aucun bouton ne "
                         "peut la viser.")
            continue
        if did not in boutons_controls:
            fails.append(f"L17 ligne de détail #{did} sans bouton — un <button "
                         f"aria-expanded aria-controls=\"{did}\"> est attendu dans sa ligne mère.")
        tables = [x for x in det.ancetres() if x.tag == "table"]
        if tables:
            theads = [x for x in tables[0].descendants() if x.tag == "thead"]
            n_cols = 0
            if theads:
                premiere = [x for x in theads[0].descendants() if x.tag == "tr"]
                if premiere:
                    n_cols = sum(int(c.att("colspan") or 1) for c in premiere[0].enfants
                                 if isinstance(c, Noeud) and c.tag in ("th", "td"))
            cellules = [c for c in det.enfants if isinstance(c, Noeud) and c.tag == "td"]
            couvert = sum(int(c.att("colspan") or 1) for c in cellules)
            if n_cols and couvert != n_cols:
                fails.append(f"L17 ligne de détail #{did} : colspan {couvert} pour {n_cols} "
                             "colonnes — le détail couvre toute la largeur du tableau.")
    if details and not RE_PRINT_DETAIL.search(html):
        fails.append("L17 lignes de détail présentes et aucune règle @media print ne les "
                     "déplie — à l'impression, le détail se lit "
                     "(tr[data-detail][hidden] { display: table-row !important; } sous @media print : sans "
                     "`!important`, la garde `[hidden]` de L23 l'emporte et le détail ne s'imprime pas).")
    # TF-3236 — même conflit que L16 : la règle d'impression existe et perd contre la garde de L23.
    elif details and garde_hidden_posee(css):
        regles_imp = reaffichages_imprimes(a.styles, "data-detail")
        if regles_imp and not any("!important" in v for _, v in regles_imp):
            sel, val = regles_imp[0]
            fails.append(
                f"L17 règle d'impression des lignes de détail sans `!important` : « {sel} {{ display: {val} }} » "
                "sous @media print perd contre la garde `[hidden] { display: none !important; }` de L23 — une "
                "déclaration normale ne bat jamais une déclaration `!important`, et aucun détail fermé ne s'imprime "
                "(mesuré dans Chromium sous media print, TF-3228, TF-3236). Écrire `tr[data-detail][hidden] { display: "
                "table-row !important; }` sous @media print.")

    # --- L43 : une liste en accordéon se lit en lignes empilées, jamais en grille (TF-3246, RT-67) -------------
    # Voir `grilles_de_repliables` pour le fait, les définitions et la sortie déclarée. BLOQUANTE : décision du porteur
    # du 15/12/2026 (« jamais en grille de cartes repliables ») ; mesure du parc (lisibilite.md, L43) : aucune page
    # versionnée du pilot et des 13 forges ne change de verdict. L'avertissement de L38 en 1.67.0 n'avait pas arrêté
    # une page refusée (TF-3228) : une forme que le porteur refuse ne passe pas en avertissement.
    grilles = grilles_de_repliables(a)
    if grilles:
        exemples = " ; ".join(f"{c.chemin()} : {n} repliables ({' et '.join(g)}) en {disp}" for c, n, g, disp in grilles[:3])
        fails.append(
            f"L43 liste en accordéon rendue en grille : {len(grilles)} conteneur(s) placent côte à côte des éléments "
            f"repliables — {exemples}{f' ; +{len(grilles) - 3} autre(s)' if len(grilles) > 3 else ''}. Une liste en accordéon se lit en lignes "
            "empilées pleine largeur (chevron, titre, « Tout déplier / Tout replier », impression dépliée), jamais en "
            "grille de cartes repliables (TF-3246, RT-67). Remède : le composant du socle, posé par "
            "`node embarquer-composants.mjs --poser <page.html> --composants liste-accordeon.css,liste-accordeon.js` "
            "(scripts/ du socle) ; chaque élément est un `<details class=\"acc-item\">` enfant de "
            "`<div class=\"accordeon\" data-accordeon>`, et le conteneur ne pose plus de grille. Exemple complet : "
            "assets/exemples-interactions/exemple-liste-accordeon.html (references/composants.md § 18). Une grille "
            "voulue qui n'est pas une liste se déclare sur le conteneur par `data-grille-ok=\"<raison>\"` (8 caractères "
            "au moins).")

    # --- L25 : au-delà de trois chapitres, un sommaire (TF-0772, 02/09) ----------------
    #
    # LE FAIT PAYÉ. Un livrable servi portait un onglet « Volumes » à 5 vues et un onglet
    # « Stratégie » à 6 blocs sur 4 000 px de haut : AUCUNE navigation intra-page, et aucun
    # oracle ne l'avait demandée. Retour humain, mot pour mot : « fournis un menu sur la gauche
    # pour les différents chapitres de chaque page ». L6 existait — elle ne se déclenche que si
    # un sommaire est DÉJÀ là, et se contente d'un avertissement quand il manque. Un contrôle
    # qui n'exige jamais rien ne fait pas exister ce qu'il décrit (loi n° 3 : la surface
    # implicite se propose d'office, elle ne s'oublie pas).
    #
    # SEUIL : plus de TROIS chapitres de premier niveau. En deçà, la page se parcourt d'un
    # regard et un sommaire est du bruit. La seconde moitié de la règle — « visible en
    # permanence » — se mesure au rendu (render_page, famille `sommaire_perdu`) : un sommaire
    # qui défile hors de l'écran au premier tiers de la page ne navigue plus rien.
    # DEUX EXCLUSIONS, payées le jour même sur les gabarits de la bibliothèque du pilot : le h2 qui
    # TITRE le sommaire lui-même (« Sommaire », à l'intérieur du nav) n'est pas un chapitre à
    # lister — un sommaire qui devrait se citer lui-même est un faux positif ; et un h2 marqué
    # data-toc="hors" est un chapitre de SERVICE du gabarit (en-tête à renseigner, sections
    # optionnelles, contrat de personnalisation) que le document rendu ne porte pas — le gabarit le
    # DÉCLARE, il ne l'oublie pas.
    def _dans_le_nav(h):
        return toc is not None and any(p is toc for p in h.ancetres())
    chapitres = [n for n in a.racine.descendants()
                 if n.tag == "h2" and not _dans_le_nav(n) and (n.att("data-toc") or "").strip() != "hors"]
    # TF-1626 (RA-6) : une barre d'onglets (role="tablist", deux onglets au moins) est un
    # sommaire. Un chapitre est atteint par elle quand l'onglet contrôle son panneau ou vise son
    # ancre ; un nav, s'il existe aussi, ajoute ses ancres. Exiger un menu EN PLUS des onglets
    # fabriquait la redondance refusée par le lecteur.
    onglets_l25 = _barres_onglets(a)
    cibles_onglets = _cibles_onglets(onglets_l25)
    if len(chapitres) > 3:
        if toc is None and not onglets_l25:
            fails.append(
                f"L25 page à {len(chapitres)} chapitres sans sommaire — au-delà de trois "
                "chapitres (ou deux écrans), un sommaire est VISIBLE EN PERMANENCE : "
                "<nav aria-label=\"Sommaire\"> (ou nav.toc) listant chaque h2, latéral sur "
                "bureau, bande repliable sur mobile. Le geste complet : une entrée <a href=\"#id\"> "
                "par chapitre AVEC son annonce .toc-d d'au moins 12 caractères (L6), et une "
                "position collante pour qu'il reste atteignable après défilement (render_page "
                "`sommaire_perdu`).")
        else:
            vises = set()
            for lien in ([n for n in toc.descendants() if n.tag == "a"] if toc is not None else []):
                href = (lien.att("href") or "").strip()
                if href.startswith("#"):
                    vises.add(href[1:])
            oublies = []
            for h in chapitres:
                ancres = {h.att("id")} | {p.att("id") for p in h.ancetres()
                                          if p.tag in ("section", "article", "div", "main")}
                # un onglet atteint TOUT son panneau, quel que soit l'élément qui le porte
                panneaux = {p.att("id") for p in h.ancetres() if p.att("id")}
                if not (ancres & vises) and not (panneaux & cibles_onglets):
                    oublies.append(h.texte_propre()[:40] or "(titre vide)")
            if oublies:
                fails.append(
                    f"L25 sommaire incomplet : {len(oublies)} chapitre(s) absent(s) — "
                    f"« {' » · « '.join(oublies[:3])} »"
                    f"{' …' if len(oublies) > 3 else ''}. Un sommaire partiel est pire qu'aucun : "
                    "le lecteur croit tenir le plan de la page. Chaque h2 porte un id et son "
                    "entrée dans le nav.")

    # --- L26 à L28 : les règles de la PAGE DE DONNÉES ---------------------------------
    if _page_de_donnees(a):
        tables = [n for n in a.racine.descendants() if n.tag == "table"]

        # L26 (TF-0771/0778) — une page de données occupe toute la largeur ; la colonne de
        # lecture est réservée à la PROSE. Le défaut mesuré : `.chapo { max-width: 90ch }` dans
        # une console, et des tableaux rognés à 1 301 px pour 1 136 disponibles. Les deux règles
        # du socle (mesure de lecture / pleine largeur) se contredisaient sans arbitre ; l'arbitre
        # est la déclaration de la page.
        for sel, d in css:
            brides = [(prop, d[prop]) for prop in ("max-width", "width") if d.get(prop)]
            for prop, val in brides:
                bride = _bride_de_largeur(prop, val)
                if not bride:
                    continue
                for n in _noeuds_du_selecteur(a, sel):
                    if any(x.tag == "table" for x in n.descendants()):
                        fails.append(
                            f"L26 page de données : `{sel.strip()}` bride un conteneur DE TABLEAU "
                            f"({bride}) — une page de données est PLEINE LARGEUR adaptative, et la "
                            "colonne de lecture ne vaut que pour la prose. Retirer la bride sur ce "
                            "conteneur, ou sortir le tableau de la colonne de lecture "
                            "(data-page=\"donnees\", lisibilite.md L26).")
                        break

        for t in tables:
            lignes = _lignes_tbody(t)
            if lignes < 3:
                continue
            entetes = [n for n in t.descendants() if n.tag == "th"]

            # L27 (TF-0777) — LE DICTIONNAIRE DE COLONNES. Un en-tête sans définition laisse le
            # lecteur deviner l'unité : sur le livrable fautif, une « valeur de séjour » en
            # euros PAR AN était multipliée par un nombre de séjours, et l'oracle Calculs rendait
            # SKIP faute de savoir ce que la colonne mesurait. Une colonne se définit une fois —
            # définition, unité, source, ordre — et l'en-tête, l'infobulle et le glossaire en
            # DÉRIVENT (format : references/dictionnaire-de-colonnes.md).
            muets = [th for th in entetes
                     if not (th.att("data-definition") or th.att("title")
                             or any(x.tag == "abbr" and x.att("title") for x in th.descendants())
                             or any(x.tag == "a" and (x.att("href") or "").startswith("#")
                                    for x in th.descendants()))]
            if muets:
                noms = [th.texte_propre()[:24] or "(vide)" for th in muets[:4]]
                fails.append(
                    f"L27 (colonne) page de données : {len(muets)} en-tête(s) sans définition — "
                    f"« {' » · « '.join(noms)} »"
                    f"{' …' if len(muets) > 4 else ''}. Sur une page de données, un `<th>` porte "
                    "`data-definition` (ou `title`, ou un lien vers son entrée de glossaire) : "
                    "définition, UNITÉ et source. Sans unité déclarée, une valeur « par an » se "
                    "fait multiplier par un nombre d'occurrences et personne ne le voit.")

            # L28 (TF-0783) — LE TEMPS S'AFFICHE COMME DU TEMPS. Une vue de fenêtres rendait ses
            # périodes par libellé, sans mois : le fichier de données lui-même n'en portait pas.
            # Une colonne temporelle sans valeur d'ORDRE n'est ni triable ni ordonnable en
            # facette (composant-filtres-tableau.md G8) — elle se range alphabétiquement, ce qui
            # donne « août 2025, avr. 2026, déc. 2025 ».
            tetes_ligne = [n for n in t.descendants() if n.tag == "tr"]
            for th in entetes:
                if not RE_TH_TEMPS.search(th.texte_propre()):
                    continue
                freres = [c for c in (th.parent.enfants if th.parent else [])
                          if isinstance(c, Noeud) and c.tag in ("th", "td")]
                if th not in freres:
                    continue
                idx = freres.index(th)
                cellules = []
                for tr in tetes_ligne:
                    tds = [c for c in tr.enfants if isinstance(c, Noeud) and c.tag == "td"]
                    if len(tds) > idx:
                        cellules.append(tds[idx])
                if not cellules:
                    continue
                # TF-1677 — le mot de l'en-tête ne fait pas la colonne : il faut qu'au moins une
                # cellule porte du temps (valeur d'ordre, ou libellé qui a l'air d'une date).
                # Une colonne de catégories dont l'en-tête dit « date » comme un verbe n'est pas
                # jugée ; une vraie colonne de mois en libellés seuls reste rouge.
                if not any(c.att("data-v") or c.att("data-sort")
                           or RE_VALEUR_ISO.match(c.texte_propre())
                           or RE_CELLULE_TEMPS.search(c.texte_propre())
                           or any(x.tag == "time" for x in c.descendants())
                           for c in cellules):
                    continue
                sans_ordre = [c for c in cellules
                              if not (c.att("data-v") or c.att("data-sort")
                                      or RE_VALEUR_ISO.match(c.texte_propre())
                                      or any(x.tag == "time" and x.att("datetime")
                                             for x in c.descendants()))]
                if len(sans_ordre) > len(cellules) // 2:
                    exemple = next((c.texte_propre()[:24] for c in sans_ordre if c.texte_propre()), "")
                    fails.append(
                        f"L28 colonne temporelle « {th.texte_propre()[:24]} » sans valeur "
                        f"d'ordre : {len(sans_ordre)} cellule(s) sur {len(cellules)} ne portent "
                        f"que leur libellé (« {exemple} »). Le temps s'affiche comme du temps — "
                        "poser `data-v` en ISO (`2025-08`, `2025-08-14`) sur chaque cellule, ou "
                        "une balise <time datetime>. Sans elle, tri et facette rangent les mois "
                        "par ordre alphabétique, et une vue de fenêtres ne peut pas devenir une "
                        "frise (lisibilite.md L28).")
    else:
        # L26 (page à tableaux non déclarée, TF-3217, RA-240) — la colonne de contenu effective. Seule la
        # largeur est jugée ici : L27 et L28 restent derrière la déclaration (voir plus haut le choix).
        n_tableaux = sum(1 for n in a.racine.descendants() if n.tag == "table")
        if n_tableaux >= SEUIL_TABLEAUX_PAGE_A_TABLEAUX:
            colonnes = _colonnes_bridees_a_tableaux(a, regles_css(a.styles, avec_contexte=True))
            if colonnes:
                repere, bride, _ = colonnes[0]
                autres = f" (et {len(colonnes) - 1} autre(s) conteneur(s))" if len(colonnes) > 1 else ""
                dispense = (" Le `data-colonne-ok` posé sur ce conteneur ne dispense pas L26 : il déclare "
                            "une colonne de PROSE voulue, pas la colonne qui porte les tableaux."
                            if any(d for _, _, d in colonnes) else "")
                fails.append(
                    f"L26 page à {n_tableaux} tableaux, non déclarée page de données : {repere} bride "
                    f"({bride}) un conteneur qui porte au moins {SEUIL_TABLEAUX_PAGE_A_TABLEAUX} tableaux "
                    f"et la moitié de ceux de la page{autres}. Au-delà de "
                    f"{SEUIL_TABLEAUX_PAGE_A_TABLEAUX - 1} tableaux, la page est une page de données : "
                    "PLEINE LARGEUR adaptative, la colonne de lecture ne vaut que pour la prose." + dispense +
                    " Retirer la bride sur ce conteneur, ou sortir les tableaux de la colonne de "
                    "lecture ; déclarer `data-page=\"donnees\"` sans retirer la bride ne règle rien "
                    "et soumet la page à L27 et L28 (lisibilite.md L26).")

    # --- L27 bis : un EN-TÊTE DE LIGNE se définit aussi (TF-1970, RT-19, lot Produit-84 20261019e) ---
    #
    # LE FAIT. Un tableau comparatif nommait dix-neuf composants dans sa première colonne (`<th
    # scope="row">`), sans une infobulle : l'utilisateur a demandé qu'ils soient définis, et
    # `check_html` rendait PASS. Deux raisons : L27 ne juge que les pages DÉCLARÉES de données
    # (`data-page="donnees"`), et un comparatif est le plus souvent une page de lecture ; la règle
    # d'une page de données couvre déjà les `<th>` de ligne, celle d'une page de lecture n'existait pas.
    # Ce qu'un en-tête de ligne nomme (un composant, un objet, un critère) est AUSSI ce que le
    # lecteur ne peut pas deviner.
    #
    # LA RÈGLE. Dans un tableau d'au moins trois lignes de corps, au moins trois `<th>` de ligne
    # (`scope="row"`, ou `<th>` placé dans le corps) : chacun porte sa définition — `data-definition`,
    # `title`, un `<abbr title>`, ou un lien vers son entrée de glossaire (mêmes porteurs que L27) ;
    # sur une page de données, L27 le juge déjà, bloquant. AVERTISSEMENT (règle neuve, D-70 (b)) :
    # son bruit se mesure sur le parc avant toute bascule. Écart voulu : `data-entetes-ok="<raison,
    # 8 caractères au moins>"` sur le tableau ou un ancêtre.
    if not _page_de_donnees(a):
        for t in [n for n in a.racine.descendants() if n.tag == "table"]:
            if _lignes_tbody(t) < 3:
                continue
            if any(len((x.att("data-entetes-ok") or "").strip()) >= 8 for x in [t, *t.ancetres()]):
                continue
            th_ligne = [th for th in t.descendants() if th.tag == "th"
                        and not any(x.tag == "thead" for x in th.ancetres())
                        and ((th.att("scope") or "").strip().lower() in ("row", "rowgroup")
                             or any(x.tag == "tbody" for x in th.ancetres()))
                        and th.texte_propre()]
            if len(th_ligne) < 3:
                continue
            muets_l = [th for th in th_ligne
                       if not (th.att("data-definition") or th.att("title")
                               or any(x.tag == "abbr" and x.att("title") for x in th.descendants())
                               or any(x.tag == "a" and (x.att("href") or "").startswith("#")
                                      for x in th.descendants()))]
            if muets_l:
                noms_l = [th.texte_propre()[:24] for th in muets_l[:4]]
                warns.append(
                    f"L27 bis en-têtes de ligne sans définition (avertissement) : {len(muets_l)} sur "
                    f"{len(th_ligne)} — « {' » · « '.join(noms_l)} »"
                    f"{' …' if len(muets_l) > 4 else ''} ({t.chemin()}). Ce qu'un en-tête de ligne "
                    "nomme (un composant, un objet, un critère), le lecteur ne le devine pas : un "
                    "`<th scope=\"row\">` porte `data-definition` (ou `title`, un `<abbr title>`, un "
                    "lien vers son entrée de glossaire) — ce que c'est, et à quoi il sert ici. "
                    "Écart voulu : `data-entetes-ok=\"<raison>\"` sur le tableau.")

    # --- L29 : en-tête collant CONTRE thead collant — le socle tranche (TF-0754) --------
    #
    # B1 (« header sticky », verdict adapter) et B6 (« tableau triable, thead sticky », verdict
    # adopter) se superposaient sur toute page longue à tableaux : le thead se colle au bord haut
    # DERRIÈRE l'en-tête de document et devient illisible, ou bien on lui donne un décalage et il
    # flotte au-dessus des premières lignes de son propre tableau. Aucun des deux textes ne disait
    # lequel cède, et un PRODUIT a dû trancher un arbitrage de socle (deux cycles de rendu).
    #
    # ARBITRAGE ÉCRIT : B1 l'emporte — l'en-tête de document reste collant, c'est lui qui porte
    # l'identité du livrable — et B6 reçoit son décalage sous forme de TOKEN, `--hh`, posé par le
    # gabarit à la hauteur de l'en-tête. Deux lignes de CSS, et le geste est nommé une fois pour
    # toutes (assets/boilerplate.html).
    colle_entete, colle_thead = [], []
    for sel, d in css:
        if (d.get("position") or "").strip() != "sticky":
            continue
        cible = sel.strip()
        if re.search(r"(^|[\s,>])(thead|th)\b", cible):
            colle_thead.append((cible, d))
        elif re.search(r"(^|[\s,>.#])(header|banner|hdr|topbar|barre-haute)", cible):
            colle_entete.append((cible, d))
    if colle_entete and colle_thead:
        for cible, d in colle_thead:
            haut = (d.get("top") or "").strip()
            if not haut or _px(haut) == 0 or haut in ("0", "0px"):
                fails.append(
                    f"L29 (collision) `{cible}` collant à top:{haut or '(absent)'} sous un en-tête lui-même "
                    f"collant (`{colle_entete[0][0]}`) : les deux se peignent au même endroit et "
                    "le thead passe DERRIÈRE l'en-tête. Le socle tranche — l'en-tête garde le "
                    "bord haut, le thead se décale du token `--hh` : "
                    "`thead.colle th { position: sticky; top: var(--hh); }` avec `--hh` = hauteur "
                    "de l'en-tête, posé dans :root par le gabarit (boilerplate.html, "
                    "charte-et-tokens.md).")
            elif "var(--hh)" in haut and not re.search(r"--hh\s*:", "\n".join(a.styles)):
                fails.append(
                    "L29 (collision) `top: var(--hh)` consommé sans que `--hh` soit déclaré dans :root — "
                    "un décalage qui vaut 0 par défaut ramène exactement la collision qu'il "
                    "devait éviter (loi n° 1 : une affordance est câblée ou n'existe pas).")

    # --- L29 ter : un SCRIPT qui pose `style.position` sur un `<th>` ciblé sticky (TF-0901) ---
    #
    # LE FAIT PAYÉ. Le composant de filtres du socle posait `th.style.position = 'relative'` pour
    # ancrer son panneau. Un style EN LIGNE l'emporte sur la feuille : le `sticky` déclaré par
    # `thead.colle th` était écrasé, le `top: var(--hh)` restait et devenait un décalage permanent
    # de 104 px. L29 lit les DÉCLARATIONS de la feuille et n'a rien vu ; V4 compare des frères et
    # les `th` étaient décalés PAREIL ; l'oracle de filtres juge le marquage. Trois PASS sur une
    # page dont les huit en-têtes de tableau étaient posés sur leurs lignes, vue par l'humain à
    # la première ouverture.
    #
    # CE CONTRÔLE EST UN AVERTISSEMENT, et il le reste : un script PEUT poser `position` à bon
    # droit (sur un `<th>` `static`, l'ancrage est même nécessaire). Ce qui se signale, c'est la
    # RENCONTRE des deux — une feuille qui déclare un `<th>` collant, et un script embarqué qui
    # touche `style.position`. La mesure d'exécution V15 de `render_page.py` tranche le cas ;
    # celui-ci le nomme sans navigateur, à la lecture du fichier.
    if any((d.get("position") or "").strip() == "sticky"
           and re.search(r"(^|[\s,>])(thead|th)\b", sel) for sel, d in css):
        pose_nue = None
        for corps_script in re.findall(r"<script\b[^>]*>(.*?)</script\s*>", html, re.S | re.I):
            for m in re.finditer(r"\.style\s*\.\s*position\s*=", corps_script):
                # Une pose GARDÉE n'est pas le défaut, c'est le correctif : le geste sûr lit la
                # position CALCULÉE et ne pose que sur un `static` (TF-0899). Accuser le correctif
                # ferait crier l'avertissement sur le composant même du socle — et un contrôle
                # qui accuse ce qu'il prescrit se fait éteindre.
                amont = corps_script[max(0, m.start() - 240):m.start()]
                if "getComputedStyle" in amont or "static" in amont:
                    continue
                pose_nue = (corps_script, m)
                break
            if pose_nue:
                break
        if pose_nue:
            corps_script, m = pose_nue
            extrait = " ".join(corps_script[max(0, m.start() - 40):m.end() + 40].split())
            warns.append(
                "L29 ter un script embarqué pose `style.position` alors que la feuille déclare un "
                f"`<th>` collant — « …{extrait[:80]}… ». Un style en ligne l'emporte sur la "
                "feuille : s'il tombe sur un `<th>` ciblé `sticky`, le `top` reste et devient un "
                "DÉCALAGE PERMANENT, en-tête posé sur ses propres lignes. Le geste sûr est de ne "
                "poser que si la position CALCULÉE vaut `static` (TF-0899). Vérifier au rendu : "
                "`render_page.py` mesure V15 après défilement.")

    # --- L30 (couverture) : une page de COUVERTURE affiche son DÉNOMINATEUR (TF-0909, 08/09/2026) -----
    #
    # LE FAIT PAYÉ. Une page de mapping remise le 07/09 portait 47 lignes de correspondances,
    # des cartes « chiffres clés » qui renvoyaient HORS PAGE (« voir le rapport Markdown »),
    # aucun compteur de colonnes source (342) ni de mesures (160). Verdict des trois oracles :
    # check_html 36 règles PASS, render_page PASS, oracle-filtres PASS. La recette du même soir
    # a trouvé 38 colonnes et 22 mesures ORPHELINES — le mapping était à 89 % de couverture et
    # se présentait comme complet. Retour humain : « impossible de savoir » si c'est exhaustif,
    # « manquants ? ». Aucune règle n'exigeait le dénominateur : 47 lignes affichées ne disent
    # rien tant qu'on ignore 47 SUR COMBIEN.
    #
    # POURQUOI CE MARQUAGE. Le nombre d'éléments SOURCE ne se déduit pas de la page — il vit
    # dans le système d'origine. La page le DÉCLARE donc (`data-population`), et la règle
    # confronte cette déclaration à ce qui est réellement rendu. Un tableau qui déclare 342 et
    # rend 47 lignes n'est pas une couverture, c'est un extrait — et il doit le dire.
    MOTS_COUVERTURE = ("mapping", "couverture", "correspondance", "correspondances",
                       "cartographie", "traçabilité", "tracabilite")
    RE_KPI_AILLEURS = re.compile(
        r"\bvoir\s+(?:le|la|les|l['’]|dans\s+le|dans\s+la)?\s*"
        r"(rapport|fichier|document|annexe|détail|detail|export|classeur)\b", re.I)

    ordre = list(a.racine.descendants())
    rang = {id(n): i for i, n in enumerate(ordre)}
    tables_pop = [n for n in ordre if n.tag == "table" and n.att("data-population") is not None]

    for table in tables_pop:
        brut = (table.att("data-population") or "").strip()
        chiffres = re.sub(r"[\s  ]", "", brut)
        if not chiffres.isdigit():
            fails.append(
                f"L30 (couverture) `data-population=\"{brut[:24]}\"` illisible sur le tableau "
                f"« {(table.texte_propre() or '')[:32]} » : le dénominateur d'une couverture est "
                "un nombre entier d'éléments SOURCE. Sans lui, aucune ligne affichée ne dit "
                "« sur combien » (lisibilite.md, section L30 (couverture)).")
            continue
        population = int(chiffres)
        lignes = _lignes_tbody(table)
        if lignes < population:
            fails.append(
                f"L30 (couverture) PARTIELLE présentée comme entière : le tableau déclare "
                f"`data-population=\"{population}\"` et ne rend que {lignes} ligne(s) — "
                f"{population - lignes} élément(s) source n'apparaissent nulle part. Une page de "
                "couverture porte un tableau EXHAUSTIF au grain de l'élément source, les "
                "manquants EN TÊTE ; un extrait se déclare comme extrait. Le cas fondateur "
                "affichait 47 lignes pour 342 colonnes et 160 mesures, et trois oracles "
                "rendaient PASS (lisibilite.md, section L30 (couverture)).")
        # Le dénominateur doit être LISIBLE avant le tableau : un attribut que personne ne voit
        # ne répond pas à « 47 sur combien ? ». On accepte ses écritures usuelles (« 342 »,
        # « 1 000 », « 1 000 » insécable) dans le texte qui PRÉCÈDE le tableau.
        avant = "".join(n.texte_propre() for n in ordre[:rang[id(table)]] if n.tag in
                        ("p", "li", "td", "th", "strong", "span", "h1", "h2", "h3", "h4", "dd", "dt"))
        avant_nu = re.sub(r"[\s  ]", "", avant)
        if str(population) not in avant_nu:
            fails.append(
                f"L30 (couverture) dénominateur {population} JAMAIS AFFICHÉ avant le tableau de couverture : "
                "il n'existe que dans `data-population`, donc pour personne. Le lecteur doit "
                "lire « n sur N » avant d'entrer dans le tableau — une carte de population, une "
                "phrase de chapeau, un compteur (lisibilite.md, section L30 (couverture)).")
        manquants = [n for n in ordre if n.att("data-couverture-manquants") is not None]
        if not manquants:
            fails.append(
                "L30 (couverture) aucun compte d'éléments SANS CORRESPONDANCE sur une page de couverture "
                "(`data-couverture-manquants` attendu sur l'élément qui l'affiche). « Combien "
                "manquent ? » est la première question du lecteur, et elle est restée sans "
                "réponse sur le cas fondateur : 38 colonnes et 22 mesures orphelines découvertes "
                "en recette, après trois PASS (lisibilite.md, section L30 (couverture)).")

    if not tables_pop:
        # Le `<h1>` prime sur le `<title>` : c'est ce que le lecteur a sous les yeux. À défaut,
        # le titre d'onglet fait foi — un livrable qui s'annonce ainsi s'annonce partout.
        titre = next((n.texte_propre() for n in ordre if n.tag == "h1"),
                     next((n.texte_propre() for n in ordre if n.tag == "title"), ""))
        if any(mot in titre.lower() for mot in MOTS_COUVERTURE):
            warns.append(
                f"L30 (couverture) la page s'annonce comme une couverture (« {titre[:48]} ») et aucun tableau "
                "ne déclare son dénominateur (`data-population=\"N\"` sur la table). Un tableau "
                "de correspondances sans « sur combien » se lit comme complet, quel que soit son "
                "taux réel — 89 % présenté comme 100 % sur le cas fondateur (lisibilite.md, section L30 (couverture)).")

    # --- L31 : une HIERARCHIE longue rendue en tableau se PLIE (TF-0952, 08/09/2026) ------
    #
    # LE FAIT PAYE, ET IL EST MESURE. Un livrable rendait deux hierarchies (schema > table >
    # colonne) dans des tableaux. Les lignes portaient DEJA `data-niveau` — la donnee de
    # structure etait la — et l'indentation etait faite d'espaces insecables. Mesure a
    # l'ouverture : 134 lignes visibles d'un coup sur la premiere hierarchie, 296 sur la
    # seconde. Aucun pliage, aucun compte d'enfants sur la ligne parente. Le destinataire a du
    # citer un composant EXTERNE pour se faire comprendre. Apres pliage : 16 lignes sur 134.
    #
    # CE QUE LA REGLE MESURE, et pourquoi ce seuil : au-dela de HUIT lignes portant un niveau
    # hierarchique — le meme seuil que L4 pour le filtrage, et pour la meme raison : au-dela,
    # une liste ne se parcourt plus a l'oeil — le tableau doit OFFRIR le pliage. Le socle le
    # fournit : `assets/table-arbre.js` + `assets/table-arbre.css`, marquage `data-arbre` sur la
    # table et `data-cle` / `data-parent` / `data-niveau` sur les lignes. Une page qui a
    # deliberement besoin de tout montrer le DIT (`data-arbre="ouvert"`), et une page qui n'a
    # pas de hierarchie a plier n'est pas concernee.
    #
    # BRUIT MESURE AVANT DE POSER LA REGLE, sur les depots qui CONSOMMENT le socle : 362 pages
    # HTML suivies de huit depots du parc — ZERO tableau touche. La regle ne rougit aucun
    # livrable existant ; elle ferme une porte pour ceux a venir.
    L31_MIN_LIGNES = 8
    for table in [n for n in a.racine.descendants() if n.tag == "table"]:
        # La PRESENCE de l'attribut suffit — `data-arbre` sans valeur est la forme normale du
        # marquage, et exiger une valeur ferait echouer toute page correcte.
        if "data-arbre" in table.attrs:
            continue                       # le pliage est offert (ou explicitement decline)
        niveaux = [tr for tr in table.descendants()
                   if tr.tag == "tr" and (tr.att("data-niveau") or "").strip()]
        if len(niveaux) <= L31_MIN_LIGNES:
            continue
        profondeurs = {(tr.att("data-niveau") or "").strip() for tr in niveaux}
        if len(profondeurs) < 2:
            continue                       # un seul niveau : c'est une liste plate, pas un arbre
        fails.append(
            f"L31 hiérarchie non pliable : {len(niveaux)} lignes portent `data-niveau` sur "
            f"{len(profondeurs)} niveaux, et la table n'offre pas le pliage. Le lecteur reçoit "
            "tout d'un coup — mesuré sur le cas fondateur : 296 lignes à l'ouverture, 18 après "
            "pliage. Le socle fournit le composant (`assets/table-arbre.js` + "
            "`assets/table-arbre.css`) : poser `data-arbre` sur la table, `data-cle` et "
            "`data-parent` sur les lignes. Tout montrer volontairement se DÉCLARE — "
            '`data-arbre="ouvert"` — et se lit (lisibilite.md L31).')

    # La carte, pas son enveloppe ni ses morceaux : classe EXACTE, et un porteur dont un ancêtre
    # a déjà été signalé ne l'est pas une seconde fois — trois lignes pour un seul défaut
    # feraient croire à trois cartes fautives.
    signales = []
    for n in ordre:
        if not ({"kpi", "chiffre-cle"} & n.classes()):
            continue
        if any(anc in signales for anc in n.ancetres()):
            continue
        if RE_KPI_AILLEURS.search(n.texte_propre()):
            signales.append(n)
            warns.append(
                f"L30 (couverture) carte de chiffre clé qui renvoie HORS PAGE — « "
                f"{n.texte_propre()[:56]} ». Un chiffre clé porte son chiffre : renvoyer à un "
                "autre document, c'est occuper la place de la réponse sans la donner "
                "(lisibilite.md, section L30 (couverture)).")

    # --- L34 : la SÉRIE UNIQUE quand la donnée en porte plusieurs (AVERTISSEMENT) -----------
    #     (RT-119 du lot Produit-02 20261003b, D-55 (a) du 03/10/2026)
    #
    # LE FAIT. La dépense par jour, par pays et par heure tracée en barres d'UNE couleur, le détail
    # par pays relégué à l'infobulle, alors que la demande disait « graphique argent, avec pays et
    # montants » et que la donnée portait les pays. Retour humain : « pourquoi est-ce qu'on n'est
    # pas passé à un histogramme avec plusieurs valeurs par colonne, avec différentes couleurs ? ».
    # Cause : le socle n'avait aucun composant de graphique, chaque page écrivait son SVG à la main,
    # et la voie la plus simple est la série unique.
    #
    # LA CONVENTION (fixée par le pilot, portée par le composant barres empilées du socle) : un
    # graphique déclare sur son <svg> `data-series-source="N"` — le nombre de séries de la DONNÉE —
    # et chaque marque de série porte `data-serie="<nom>"`. Si N > 1 et que le graphique trace au
    # plus UNE valeur distincte de `data-serie`, la donnée a été appauvrie au tracé.
    #
    # AVERTISSEMENT, JAMAIS BLOQUANT : agréger peut être un choix (un total demandé seul) ; le
    # constat propose le geste — empiler ou grouper les séries — et se décline en le motivant.
    #
    # LA MESURE DE BRUIT (03/10/2026) : 3 267 pages HTML de 29 dépôts produits — AUCUNE ne porte
    # encore `data-series-source` (la convention naît avec ce lot) : zéro constat nouveau. La règle
    # ne mord que les graphiques qui déclarent leur source ; un SVG muet n'est pas jugé.
    for svg in [n for n in a.racine.descendants() if n.tag == "svg"]:
        try:
            n_source = int((svg.att("data-series-source") or "").strip())
        except ValueError:
            continue
        if n_source <= 1:
            continue
        series = {(e.att("data-serie") or "").strip() for e in svg.descendants()
                  if (e.att("data-serie") or "").strip()}
        if len(series) <= 1:
            nom = svg.att("aria-label") or svg.att("id") or svg.chemin()
            trace = (f"n'en trace qu'une seule (« {next(iter(series))} »)" if series
                     else "n'en trace aucune")
            warns.append(
                f"L34 graphique à SÉRIE UNIQUE — « {nom[:60]} » déclare {n_source} séries dans sa "
                f"donnée source (data-series-source) et {trace} (data-serie). Le "
                "détail relégué à l'infobulle ne se compare pas d'un coup d'œil : empiler ou "
                "grouper les séries, une couleur par série, légende visible — le composant "
                "barres empilées du socle le fait (composants.md). Agrégat VOULU → le dire dans "
                "la légende et ramener data-series-source à 1.")

    return fails, warns


# ---------------------------------------------------------------------------
# A1 — autonomie réseau (décision D-10 d'organization, 08/08 ; contrôle exécutable
# livré le 11/08, TF-0085). Un livrable HTML sortant est entièrement autonome :
# aucun CDN, aucune police distante, aucune image externe — trois motifs, par ordre
# d'importance : confidentialité (une requête sortante signale l'ouverture du
# document), durabilité (un CDN disparu rend la page illisible dans deux ans),
# contexte de lecture (pièce jointe ouverte hors ligne, proxy d'entreprise).
# Un lien cliquable <a href> reste légitime : il ne charge rien sans geste du
# lecteur. xmlns= est un identifiant de vocabulaire, jamais résolu en requête.
# ---------------------------------------------------------------------------
RE_RESEAU = re.compile(r"^\s*(?:https?:)?//", re.I)
RE_CSS_RESEAU = re.compile(
    r"@import\s+(?:url\(\s*)?[\"']?\s*(?:https?:)?//"
    r"|url\(\s*[\"']?\s*(?:https?:)?//", re.I)
BALISES_CHARGEANTES = {"script", "img", "iframe", "video", "audio", "source",
                       "embed", "object", "track", "input"}
ATTRS_CHARGEANTS = ("src", "srcset", "poster", "data")
LINK_RELS_CHARGEANTS = {"stylesheet", "icon", "shortcut", "preload", "prefetch",
                        "preconnect", "dns-prefetch", "manifest", "modulepreload",
                        "apple-touch-icon", "mask-icon"}
RE_BALISE = re.compile(r"<(\w+)\b([^>]*)>", re.S)
RE_ATTR = re.compile(r"([\w-]+)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)")


# --- S2 · un même ensemble n'est énuméré qu'UNE fois par page (TF-1036, 11/09/2026) ----------
#
# LE FAIT. Retour humain direct : « pas de double listing qui ne sert a rien si ce n'est dupliquer
# l'information ». Mesure sur le rapport vise : 19 identifiants de constat apparaissaient CHACUN
# deux fois — en ligne du tableau filtrable du chapitre 03, et en summary d'un details du
# chapitre 04. Le squelette prescrivait les deux composants sans dire qu'ils ne se cumulent pas ;
# dix-huit domaines d'oracles joues, aucun ne l'a vu. Symetrique de « liste de renvois sans
# detail » : ici le detail existe, mais dans une seconde liste.
# LA MESURE : un identifiant (forme SIGLE-123) qui ouvre a la fois une ligne de corps de tableau
# et le summary d'un details HORS de ce tableau. Un details place DANS la ligne (ligne depliable)
# est la forme prescrite : il n'est pas compte.
RE_ID_ENTREE = re.compile(r"^\s*([A-Z][A-Z0-9]{0,7}-\d{1,5}[a-z]?)\b")


def check_double_listing(a: Arbre):
    """S2 — un identifiant énuméré à la fois en ligne de tableau et en summary hors du tableau."""
    fails, warns = [], []
    cles = {}
    for i, t in enumerate((n for n in a.racine.descendants() if n.tag == "table"), 1):
        for tr in t.descendants():
            if tr.tag != "tr" or next((x for x in tr.ancetres() if x.tag == "table"), None) is not t:
                continue
            if any(x.tag == "thead" for x in tr.ancetres()):
                continue
            cellule = next((c for c in tr.descendants() if c.tag in ("td", "th")), None)
            m = RE_ID_ENTREE.match(" ".join(cellule.texte().split())) if cellule is not None else None
            if m:
                cles.setdefault(m.group(1), i)
    doubles = []
    for s in a.racine.descendants():
        if s.tag != "summary" or any(x.tag == "table" for x in s.ancetres()):
            continue
        m = RE_ID_ENTREE.match(" ".join(s.texte().split()))
        if m and m.group(1) in cles and m.group(1) not in doubles:
            doubles.append(m.group(1))
    if doubles:
        fails.append(
            f"S2 double listing : {len(doubles)} élément(s) énuméré(s) DEUX fois — en ligne de "
            f"tableau ET en summary d'un details hors du tableau ({', '.join(doubles[:5])}"
            + (f" et {len(doubles) - 5} autre(s)" if len(doubles) > 5 else "") + "). Un même "
            "ensemble ne s'énumère qu'une fois par page : le détail vit DANS la ligne (ligne "
            "dépliable), ce qui garde le filtrage et gagne le détail (TF-1036).")
    return fails, warns


# --- S3 · une colonne RELEVÉE porte sa source, et la page cite son garde-fou (TF-1053) ---------
#
# LE FAIT. Une colonne « Issuer OIDC » etait remplie par une CONSTANTE reconstruite, pas par la
# valeur relevee de chaque ligne ; juste par accident (22 connexions, 1 emetteur). Seize controles
# verts : tous jugent la forme, aucun la PROVENANCE. Un oracle generique ne connait pas la source
# d'un produit ; il controle donc la DECLARATION : une colonne qui se dit relevee
# (`<th data-provenance="releve">`) porte `data-source` sur chacune de ses cellules, et la page
# cite le garde-fou qui l'a verifiee (`data-garde-provenance="…"` sur un element, ou
# `<meta name="garde-provenance" content="…">`). Une colonne qui ne se declare pas n'est pas jugee.
def check_provenance(a: Arbre):
    """S3 — colonne déclarée relevée : source par ligne, et garde-fou cité par la page."""
    fails, warns = [], []
    noeuds = list(a.racine.descendants())
    garde = any((n.att("data-garde-provenance") or "").strip() for n in noeuds) or any(
        n.tag == "meta" and (n.att("name") or "").strip().lower() == "garde-provenance"
        and (n.att("content") or "").strip() for n in noeuds)
    declarees = 0
    for i, t in enumerate((n for n in noeuds if n.tag == "table"), 1):
        propres = [tr for tr in t.descendants() if tr.tag == "tr"
                   and next((x for x in tr.ancetres() if x.tag == "table"), None) is t]
        entete = next((tr for tr in propres if any(x.tag == "thead" for x in tr.ancetres())), None)
        if entete is None:
            continue

        def cellules(tr):
            return [c for c in tr.descendants() if c.tag in ("td", "th")
                    and next((x for x in c.ancetres() if x.tag == "tr"), None) is tr]
        ths = cellules(entete)
        releves = [(k, th) for k, th in enumerate(ths)
                   if (th.att("data-provenance") or "").strip().lower() in ("releve", "relevé", "relevee")]
        if not releves:
            continue
        declarees += len(releves)
        corps = [tr for tr in propres if tr is not entete
                 and not any(x.tag == "thead" for x in tr.ancetres())]
        for k, th in releves:
            nues = sum(1 for tr in corps
                       if k < len(cellules(tr)) and not (cellules(tr)[k].att("data-source") or "").strip())
            if nues:
                fails.append(
                    f"S3 colonne relevée sans source : tableau {i}, colonne « "
                    f"{' '.join(th.texte().split())[:32]} » — {nues} cellule(s) sans `data-source`. "
                    "Une valeur qui se dit relevée dit d'où elle vient, ligne par ligne (TF-1053).")
    if declarees and not garde:
        fails.append(
            f"S3 garde-fou de provenance non cité : {declarees} colonne(s) se déclarent relevées et "
            "la page ne nomme pas le contrôle qui a comparé chaque cellule à sa source "
            "(`data-garde-provenance` ou `<meta name=\"garde-provenance\">`). Seize contrôles de "
            "forme verts n'ont pas vu une colonne entière reconstruite (TF-1053).")
    return fails, warns


def check_structure(a: Arbre):
    """S1 — cohérence de tableau : chaque ligne du corps porte autant de cellules que l'en-tête.

    Le fait qui la fait naître (TF-0445, 21/08/2026). Cinq lignes du tableau de mesures d'un
    livrable portaient une barre verticale NON ÉCHAPPÉE à l'intérieur d'un `<span>` de code —
    alternatives de regex (`grep -niE "deploy|webapp|acr"`) et opérateur de shell (`||`). Le
    découpage en cellules a rendu 7 à 9 cellules pour un en-tête de 4, et le rendu a produit
    UNE DEMI-PAGE BLANCHE sous la ligne concernée, visible sur la capture 1280 px que l'oracle
    produit lui-même. Sur cette même page : `check_html` PASS « aucun problème détecté » et
    `render_page` PASS, zéro bloquant aux trois breakpoints. Ni l'un ni l'autre ne comptait les
    cellules d'une ligne.

    C'est un défaut de STRUCTURE, pas de style : invisible à la relecture humaine d'un document
    long, invisible à un contrôle de rendu (la page ne déborde pas, elle se troue), et pourtant
    il rend le tableau faux — les valeurs glissent d'une colonne.

    Ce que S1 NE juge PAS, et le déclare : un tableau portant un `rowspan` n'est pas comptable
    ligne à ligne (une cellule d'une ligne occupe la suivante) ; ces tableaux sont écartés avec
    leur motif plutôt que jugés à tort. Un tableau sans en-tête n'a pas de référence : il est
    écarté de même.
    """
    fails, warns = [], []
    tables = [n for n in a.racine.descendants() if n.tag == "table"]
    if not tables:
        return fails, warns

    def _cellules(tr):
        """Largeur d'une ligne, colspan compris. `colspan` illisible compte pour 1."""
        largeur = 0
        for c in tr.descendants():
            if c.tag not in ("td", "th"):
                continue
            # Une cellule d'un tableau IMBRIQUÉ appartient à l'autre tableau, pas à celui-ci.
            parent_tr = next((x for x in c.ancetres() if x.tag == "tr"), None)
            if parent_tr is not tr:
                continue
            try:
                largeur += max(1, int(str(c.att("colspan") or "1").strip()))
            except ValueError:
                largeur += 1
        return largeur

    ecartes = []
    for i, table in enumerate(tables, 1):
        lignes = [n for n in table.descendants() if n.tag == "tr"
                  and next((x for x in n.ancetres() if x.tag == "table"), None) is table]
        if len(lignes) < 2:
            continue
        if any(c.att("rowspan") for l in lignes for c in l.descendants() if c.tag in ("td", "th")):
            ecartes.append(f"tableau {i} (rowspan : la largeur d'une ligne n'est pas comptable seule)")
            continue
        entete = next((l for l in lignes if any(c.tag == "th" for c in l.descendants())), None)
        if entete is None:
            ecartes.append(f"tableau {i} (aucun en-tête : pas de largeur de référence)")
            continue
        attendu = _cellules(entete)
        if attendu == 0:
            continue
        for j, ligne in enumerate(lignes, 1):
            if ligne is entete:
                continue
            large = _cellules(ligne)
            if large == attendu:
                continue
            # Le premier texte de la ligne situe le défaut pour l'auteur, qui ne compte pas
            # les <td> à l'œil dans un document de quarante lignes.
            repere = " ".join(ligne.texte().split())[:48]
            fails.append(
                f"S1 tableau incohérent : tableau {i}, ligne {j} porte {large} cellule(s) pour "
                f"un en-tête de {attendu} — « {repere} ». Cause la plus fréquente : un caractère "
                "`|` non échappé dans une cellule (regex, opérateur de shell) qui a été lu comme "
                "un séparateur. Le tableau rend faux — les valeurs glissent de colonne — et la "
                "page se troue sans jamais déborder, donc aucun contrôle de rendu ne le voit.")
    if ecartes:
        warns.append("S1 non jugé sur " + ", ".join(ecartes[:4])
                     + (f" et {len(ecartes) - 4} autre(s)" if len(ecartes) > 4 else "")
                     + " — un tableau non comptable se déclare, il ne se juge pas à tort.")
    # S2 (TF-1036) et S3 (TF-1053) : deux défauts de STRUCTURE de page, jugés au même appel.
    for regle in (check_double_listing, check_provenance):
        f, w = regle(a)
        fails += f
        warns += w
    return fails, warns


# --- Police Syne : une DÉCLARATION, jamais un mot du texte (TF-1049, 11/09/2026) -----------------
#
# LE FAIT. La règle cherchait « syne » dans TOUT le document : la page générée du registre du
# pilot rendait une candidature qui CITE la règle « jamais Syne », et le self-test du pilot est
# resté rouge une journée sur ce seul faux positif. Une règle qui juge une police juge ce qui
# DÉCLARE une police : les feuilles de style (commentaires retirés — y compris un jeton
# `--head: "Syne"` qu'un `var()` consommerait), les attributs `style` et `font-family` (SVG), les
# liens et `@import` de police. Le texte de la page et les scripts ne déclarent rien.
RE_SYNE = re.compile(r"(?<![a-z0-9])syne(?![a-z0-9])", re.I)


def police_syne_declaree(html: str) -> bool:
    """TF-1049 — Syne est-elle DÉCLARÉE (feuille, style, font-family, lien de police) ?"""
    feuilles = re.findall(r"<style\b[^>]*>(.*?)</style\s*>", html, re.I | re.S)
    css = re.sub(r"/\*.*?\*/", " ", " ".join(feuilles), flags=re.S)
    if RE_SYNE.search(css):
        return True
    hors_script = re.sub(r"<script\b[^>]*>.*?</script\s*>", " ", html, flags=re.I | re.S)
    attributs = re.findall(
        r"\s(?:style|font-family)\s*=\s*(\"[^\"]*\"|'[^']*')", hors_script, re.I)
    if any(RE_SYNE.search(v) for v in attributs):
        return True
    return any(RE_SYNE.search(lien) for lien in re.findall(r"<link\b[^>]*>", hors_script, re.I))


# --- A5 · la feuille de style se PARSE (TF-0896, lot Produit-10 20260907c) ------------------
#
# LE FAIT PAYÉ (mesuré le 07/09/2026). Le boilerplate citait la balise de style EN TOUTES
# LETTRES dans son commentaire S-G1, avant la vraie balise. Un générateur qui extrait le style
# « à la première occurrence » a donc embarqué la fin du commentaire, le script d'initialisation
# et le `<head>` dans le bloc de style. Résultat dans Chromium :
# `document.styleSheets[0].cssRules.length = 1` pour une feuille de 27 350 caractères — UNE règle,
# de sélecteur « · ». La page était nue, et les oracles ont mesuré des SYMPTÔMES sans lien avec
# la cause : débordement de 2 106 px, sommaire perdu, tableaux non repliés côté render_page ; un
# faux G1 côté check_html (le commentaire, avalé par la feuille, citait `prefers-color-scheme`).
# Trois passes complètes de check_html + render_page sur une page de 188 Ko avant de bissecter la
# feuille à la main dans le navigateur pour trouver une cause d'UNE LIGNE.
#
# Ce que A5 mesure, et pourquoi cette forme. Une feuille cassée ne se voit pas en lisant le CSS :
# elle se voit au RAPPORT entre ce qu'on a écrit et ce qui en est ressorti. Deux branches :
#   1. un SÉLECTEUR qui porte un résidu de balisage (`-->`, `<!--`, `<script`, `</style`) : c'est
#      la signature exacte du défaut, et elle ne se produit jamais par hasard ;
#   2. la DENSITÉ de règles : un bloc d'au moins 1 000 caractères qui rend moins d'une règle par
#      2 000 caractères n'est pas une feuille, c'est un texte. Calibrage mesuré sur les 100+
#      documents du skill : la densité la PLUS FAIBLE est celle du boilerplate lui-même,
#      3,39 règles / 1 000 caractères — soit près de sept fois le plancher. Le cas payé valait
#      0,04. Le seuil n'arbitre rien : il sépare deux ordres de grandeur.
RE_RESIDU_BALISE = re.compile(r"-->|<!--|<\s*/?\s*[a-z]", re.I)
A5_TAILLE_MINI = 1000        # caractères — sous ce seuil, la densité ne veut rien dire
A5_DENSITE_PLANCHER = 0.5    # règles pour 1 000 caractères (plus faible mesurée : 3,39)
# TF-0984 (08/09) — le DÉNOMINATEUR exclut ce que le socle impose par ailleurs. A1 exige
# l'autoportance, donc des polices embarquées en `url(data:…)` : ~320 Ko de base64 dans la
# feuille du gabarit de modèle de données, comptés comme du texte — 0,28 règle pour 1 000
# caractères, FAIL permanent sur une page conforme à A1. Tenir A1 faisait échouer A5 par
# construction. La charge utile est remplacée par `url()` avant la mesure ; la feuille
# réellement diluée par du texte reste rouge (fixture a5-polices-et-feuille-ecrasee.html).
RE_A5_URL_DATA = re.compile(
    r"url\(\s*(?:\"data:[^\"]*\"|'data:[^']*'|data:[^)]*)\s*\)", re.I)
# TF-1682 (14/10/2026) — UNE ACCOLADE DANS UNE VALEUR. Deux pages d'un produit portaient un trou
# de gabarit dans leur police embarquée (`url(data:font/woff2;base64,{{POLICE}})`). Le navigateur
# lit cette url() sans broncher ; le découpage de `regles_css`, qui coupe la feuille aux
# accolades, la lit de travers à partir de là, et `check()` levait une IndexError sur le faux
# sélecteur obtenu : la page n'était jugée par rien. Le plantage est levé ; ce constat dit que
# les contrôles qui lisent la feuille y sont partiels. AVERTISSEMENT : la page n'est pas fautive
# aux yeux du navigateur, c'est la lecture de l'oracle qui l'est.
RE_A5_ACCOLADE_VALEUR = re.compile(
    r"\{\{[^{}]*\}\}|\{%[^{}]*%\}|url\(\s*[^)]*[{}][^)]*\)", re.I)


def check_feuille_parsable(a: Arbre):
    """A5 — un bloc de style rend-il des RÈGLES ? Retourne (fails, warns)."""
    fails, warns = [], []
    for i, bloc in enumerate(a.styles, 1):
        regles = regles_css([bloc])
        # TF-2816 : la taille se compte SANS les commentaires. Une feuille de jetons documentee (13 956 caracteres dont l'essentiel
        # en commentaires, 2 regles) etait declaree « non parsable » : le commentaire n'est pas du texte qui avale des regles.
        taille = len(re.sub(r"/\*.*?\*/", " ", RE_A5_URL_DATA.sub("url()", bloc), flags=re.S))
        residu = next((sel for sel, _d in regles if RE_RESIDU_BALISE.search(sel)), None)
        if residu is not None:
            extrait = " ".join(residu.split())[:70]
            fails.append(
                f"A5 feuille de style {i} non parsable : un sélecteur porte un résidu de "
                f"balisage — « {extrait} ». Le navigateur s'arrête là et la page est rendue NUE, "
                "sans qu'aucun message ne le dise. Cause la plus fréquente : un texte qui cite la "
                "balise de style ou de script EN TOUTES LETTRES avant la vraie balise, et un "
                "extracteur qui prend la première occurrence (TF-0896 ; même famille que RA-1 "
                "pour la balise de script). Écrire « la balise de style », jamais la balise.")
        if taille >= A5_TAILLE_MINI:
            densite = len(regles) / taille * 1000
            if densite < A5_DENSITE_PLANCHER:
                fails.append(
                    f"A5 feuille de style {i} non parsable : {len(regles)} règle(s) obtenue(s) "
                    f"pour {taille} caractères, soit {densite:.2f} règle(s) par 1 000 caractères "
                    f"(plancher {A5_DENSITE_PLANCHER}). Un bloc de cette taille qui ne rend "
                    "presque aucune règle n'est pas une feuille, c'est un texte : la page est "
                    "rendue NUE et tout oracle de rendu mesurera des symptômes sans lien avec la "
                    "cause. Ouvrir le bloc et chercher ce qui précède la première accolade.")
        trou = RE_A5_ACCOLADE_VALEUR.search(re.sub(r"/\*.*?\*/", " ", bloc, flags=re.S))
        if trou:
            extrait = " ".join(trou.group(0).split())
            extrait = extrait if len(extrait) <= 70 else extrait[:40] + "…" + extrait[-25:]
            warns.append(
                f"A5 feuille de style {i} lue de travers (avertissement) : une accolade dans une "
                f"valeur — « {extrait} ». Le navigateur la lit, mais ce script découpe la feuille "
                "aux accolades : les règles qui suivent sont lues de travers, et les contrôles qui "
                "lisent la feuille (L2, L5, L3 des infobulles…) y sont partiels. Un trou de "
                "gabarit non résolu le plus souvent : juger la page ASSEMBLÉE (TF-1682).")
    return fails, warns


def check_autonomie(html: str):
    """A1 : aucune ressource chargée par le réseau. Retourne (fails, warns)."""
    constats = []

    # Vue « balisage réel » (TF-0307) : un commentaire ne charge RIEN — le navigateur ne
    # résout ni la balise ni l'`url()` qu'il contient. A1 se juge donc commentaires retirés,
    # comme les contrôles de la charte (cf. `_sans_commentaires`). Défaut latent buté trois
    # fois pendant la campagne du 17/08 sur les règles voisines : un gabarit qui écrit
    # « ne pas charger de police par url(https://…) » se faisait accuser de le faire.
    net = _sans_commentaires(html)

    for m in RE_BALISE.finditer(net):
        balise = m.group(1).lower()
        attrs = {k.lower(): v.strip("\"'") for k, v in RE_ATTR.findall(m.group(2))}
        if balise in BALISES_CHARGEANTES:
            for att in ATTRS_CHARGEANTS:
                val = attrs.get(att, "")
                # srcset : plusieurs URL séparées par des virgules
                candidats = val.split(",") if att == "srcset" else [val]
                if any(RE_RESEAU.match(c.strip()) for c in candidats if c.strip()):
                    constats.append(f"<{balise} {att}=\"{val[:70]}\">")
        elif balise == "link":
            rels = set(attrs.get("rel", "").lower().split())
            if rels & LINK_RELS_CHARGEANTS and RE_RESEAU.match(attrs.get("href", "")):
                constats.append(f"<link rel=\"{attrs.get('rel','')}\" "
                                f"href=\"{attrs.get('href','')[:70]}\">")
        # CSS inline d'un attribut style : url(https://…)
        if "style" in attrs and RE_CSS_RESEAU.search(attrs["style"]):
            constats.append(f"style=\"{attrs['style'][:70]}\" sur <{balise}>")

    for bloc in re.findall(r"<style[^>]*>(.*?)</style>", net, re.S | re.I):
        # Les commentaires CSS aussi, même raison et même geste qu'en G1 : une `url()`
        # commentée en `/* … */` est morte pour le navigateur, l'accuser interdirait au
        # socle d'expliquer en place ce qu'il vient de retirer.
        bloc_net = RE_COMMENTAIRE_CSS.sub(" ", bloc)
        for hit in RE_CSS_RESEAU.finditer(bloc_net):
            extrait = bloc_net[hit.start():hit.start() + 70].strip()
            constats.append(f"CSS : {extrait}")

    fails = []
    if constats:
        exemples = " · ".join(constats[:3])
        suite = f" (+{len(constats) - 3} autre(s))" if len(constats) > 3 else ""
        fails.append(
            f"A1 — {len(constats)} requête(s) réseau au chargement : {exemples}{suite} "
            "— un livrable sortant est autonome (D-10 : confidentialité, durabilité, "
            "lecture hors ligne) ; inliner le CSS/JS, passer les images en data: URI.")

    # A1-bis (RA-1, retour Produit-10 du 13/08) : une séquence </script> écrite en clair dans le
    # CONTENU d'un script inliné (typiquement le commentaire d'usage d'un asset) ferme la
    # balise hôte au milieu du fichier — composant tronqué, son reste devient du texte de
    # body (symptôme : littéraux L11 portés par html > body), et rien ne le dit. Le comptage
    # ne suffit PAS (un commentaire peut porter une paire équilibrée) : on lit comme le
    # navigateur — chaque bloc script s'arrête à la PREMIÈRE fermeture ; tout « </script »
    # survivant hors bloc est la fermeture réelle devenue orpheline, preuve de la troncature.
    #
    # A1-bis se juge sur le texte BRUT, contrairement à A1 ci-dessus (TF-0307) : le défaut
    # qu'il traque est précisément une séquence écrite dans un commentaire, et retirer les
    # commentaires HTML pourrait avaler la fermeture orpheline qui le prouve (une page
    # tronquée n'a plus de balisage cohérent — un `<!--` non refermé y mangerait la suite).
    hors_blocs = re.sub(r"<script\b[^>]*>.*?</script", "", html, flags=re.S | re.I)
    orphelins = len(re.findall(r"</script", hors_blocs, re.I))
    if orphelins:
        fails.append(
            f"A1-bis — script inline tronqué : {orphelins} fermeture(s) </script> orpheline(s) "
            "après lecture navigateur (un bloc script s'arrête à la PREMIÈRE fermeture). Une "
            "séquence « </script » non échappée — souvent dans le commentaire d'usage d'un "
            "asset inliné — a fermé la balise hôte : échapper en « <\\/script » dans le JS.")
    return fails, []


# ---------------------------------------------------------------------------
# G1 — bascule thème sombre câblée (pattern normatif R-30, TF-0131/TF-0134 ; vit
# dans la famille « charte », même statut que A1). Une affordance sans effet
# observable est un défaut (loi transverse n°1 du pilot) : un bouton
# .theme-toggle / [data-theme-toggle] qui n'est jamais suivi d'un script posant
# data-theme sur le document est une bascule morte — FAIL bloquant. L'absence
# totale de bouton n'est qu'un avertissement : le socle sert aussi des rendus
# figés (export print/PDF) où aucune bascule n'a de sens.
# ---------------------------------------------------------------------------
RE_G1_BOUTON = re.compile(
    r'<[a-z][a-z0-9-]*\b[^>]*(?:class\s*=\s*(["\'])[^"\']*\btheme-toggle\b[^"\']*\1'
    r'|\bdata-theme-toggle\b)[^>]*>', re.I)
RE_G1_CABLAGE = re.compile(
    r'\.setAttribute\s*\(\s*[\'"]data-theme[\'"]|\.dataset\.theme\s*=', re.I)

# G1 (suite, TF-0303) — l'AUTO-SOMBRE hérité de l'OS. Retiré le 13/08 (TF-0158) après un
# retour humain réel, contradiction levée par RV-9 le 14/08 : clair par défaut STRICT, le
# sombre est un CHOIX du lecteur (bascule + persistance). Le mécanisme est pourtant revenu
# le 17/08 dans un livrable remis à un client (lot Produit-01) — une règle écrite trois fois
# et jouée zéro fois ne s'oppose à rien (R-35).
#
# Détecté là où il AGIT, jamais là où il est CITÉ : dans le CSS (bloc <style> ou attribut
# style) et dans un appel matchMedia. Une mention en commentaire — le gabarit du socle et la
# fixture verte g1-bouton-cable en portent une, pour expliquer le retrait — reste muette :
# sans cette distinction, la règle condamnerait la documentation de son propre interdit.
RE_G1_AUTO_CSS = re.compile(r"prefers-color-scheme", re.I)
RE_G1_AUTO_JS = re.compile(
    r"matchMedia\s*\(\s*[\"'][^\"']*prefers-color-scheme", re.I)


def check_theme_toggle(html: str):
    """G1 : retourne (fails, warns)."""
    fails, warns = [], []

    # L'auto-sombre se juge AVANT la présence d'un bouton : le cas fondateur (Produit-01)
    # n'avait aucune bascule et suivait quand même l'OS — sortir tôt l'aurait innocenté.
    auto = []
    net = _sans_commentaires(html)
    for bloc in re.findall(r"<style[^>]*>(.*?)</style>", net, re.S | re.I):
        # Les commentaires CSS aussi : la fixture verte du fragment corrigé explique en
        # `/* … */` d'où elle vient (« repassé de prefers-color-scheme à data-theme »).
        if RE_G1_AUTO_CSS.search(RE_COMMENTAIRE_CSS.sub(" ", bloc)):
            auto.append("bloc <style>")
    for m in RE_BALISE.finditer(net):
        attrs = {k.lower(): v.strip("\"'") for k, v in RE_ATTR.findall(m.group(2))}
        if "style" in attrs and RE_G1_AUTO_CSS.search(attrs["style"]):
            auto.append(f"attribut style sur <{m.group(1).lower()}>")
    scripts_js = RE_COMMENTAIRE_CSS.sub(" ", "".join(
        re.findall(r"<script[^>]*>(.*?)</script>", net, re.S | re.I)))
    if RE_G1_AUTO_JS.search(scripts_js):
        auto.append("appel matchMedia")
    if auto:
        fails.append(
            f"G1 auto-sombre hérité de l'OS : prefers-color-scheme pilote le thème "
            f"({', '.join(sorted(set(auto)))}) — retiré le 13/08 (TF-0158), tranché par "
            "RV-9 le 14/08 : clair par défaut STRICT. Un livrable circule et s'ouvre "
            "identique chez tous ses lecteurs ; le sombre se choisit par la bascule "
            "S-G1 (`:root[data-theme=\"dark\"]` + localStorage), jamais par l'OS.")

    if not RE_G1_BOUTON.search(html):
        warns.append(
            "G1 aucun bouton de bascule thème sombre détecté (.theme-toggle ou "
            "[data-theme-toggle]) — avertissement R-30, pas un défaut bloquant : "
            "un rendu figé (export print/PDF) n'a légitimement aucune bascule.")
        return fails, warns
    scripts = "".join(re.findall(r"<script[^>]*>(.*?)</script>", html, re.S | re.I))
    if not RE_G1_CABLAGE.search(scripts):
        fails.append(
            "G1 bascule morte : un bouton .theme-toggle/[data-theme-toggle] existe "
            "mais aucun script ne pose data-theme sur le document — l'affordance "
            "est visible sans effet observable (loi transverse n°1, R-30).")
    return fails, warns


# ---------------------------------------------------------------------------
# EXEMPTIONS DÉCLARÉES (TF-0308) — R-30 §3 : une exemption non consignée n'existe pas.
#
# Le cas : les gabarits du skill `digit-ai-schemas` sont rouges à ce contrôle, et trois
# d'entre eux le resteront quoi qu'on fasse — ce sont des FRAGMENTS par conception, dont
# l'en-tête dit lui-même « insérer ce <svg> dans une page HTML qui utilise le squelette de
# template-multi-bandes.html ». Un fragment n'a ni <head>, ni <title>, ni favicon, ni
# :root : la page HÔTE les porte, et c'est ELLE qui se juge. Un quatrième cas est plus
# étroit : un gabarit à trous ne peut pas porter d'indice de version DATÉ, puisque la
# version appartient à l'instance produite, pas au canevas.
#
# Le geste : jamais un silence, jamais un fichier retiré du contrôle. Le fichier reste
# jugé sur TOUT le reste (réseau A1, thème G1, police Syne, lisibilité L1-L14) et les
# règles écartées sont ANNONCÉES avec leur motif, à chaque exécution.
#
# Le registre est nominatif, pas arborescent : exempter tout `digit-ai-schemas/assets/`
# aurait aussi couvert les trois PAGES du même dossier — dont la fuite Google Fonts que
# la même campagne corrige. Un gabarit ajouté demain échoue donc jusqu'à ce qu'on le
# déclare ici : une exemption se décide, elle ne se devine pas.
FAMILLE_AUTOPORTANCE = (
    "A1 DOCTYPE", "A1 <html>", "A1 <head>", "A1 <body>", "A2 ", "A3 ", "A4 ",
    "<title> vide", "Aucun <h1>", ":root absent", "@media print absent",
)
FAMILLE_A4_VERSION = ("A4 titre sans indice de version",)

# TF-0336 (18/08/2026) — l'arbitrage rendu sur les {{PLACEHOLDER}} des gabarits.
# L11 refuse un littéral de langage rendu dans du texte visible : « une valeur non renseignée
# doit être traitée par le producteur, pas rendue telle quelle ». C'est juste POUR UNE PAGE.
# Appliquée à un GABARIT, la règle refuse au canevas ce qui EST le canevas : les six fichiers
# de `digit-ai-schemas/assets/` sortaient tous FAIL sous `--regles L`, uniquement là-dessus.
# Un contrôle qui refuse par construction tout un dossier ne se joue plus : c'est le bruit de
# fond que TF-0228 a coûté cher à éteindre, et que TF-0308 a déjà tranché pour la charte.
#
# L'exemption est donc NOMINATIVE (six fichiers, jamais un dossier), ÉTROITE (L11 seule — L1
# à L14 restent jugées) et ANNONCÉE à chaque exécution. Et surtout : elle ne peut pas fuir
# vers un livrable, parce qu'elle s'apparie sur le CHEMIN. Une page produite depuis un de ces
# gabarits n'a pas ce chemin : elle est jugée par L11 en entier — ce qui est exactement le
# défaut que L11 existe pour attraper.
FAMILLE_L11_GABARIT = ("L11 ",)

# Même arbitrage, autre règle, même cause : L3 exige qu'une légende fasse au moins 20
# caractères (`decrit_par`) ou 12 (`legende_visible`). Sur un gabarit, la légende est
# `{{KPI1_LABEL}}` — 14 caractères de trou. Le seuil juge la LONGUEUR d'un texte que le
# canevas n'a pas encore. La STRUCTURE, elle, reste exigée et elle est tenue : chaque
# `.kpi-value` du gabarit porte un `aria-describedby` vers l'id de son `.kpi-label`
# (posé le 18/08). Ce qui est écarté est le seuil, jamais la présence — et l'instance
# produite, qui a un vrai libellé, est jugée par L3 en entier.
FAMILLE_L3_GABARIT = ("L3 valeur sans légende",)
_MOTIF_L3_GABARIT = ("gabarit à trous : L3 mesure la LONGUEUR d'une légende, et la légende "
                     "est ici un {{PLACEHOLDER}}. La structure est tenue (aria-describedby "
                     "de chaque valeur vers l'id de son libellé) et reste jugée ; le seuil "
                     "s'appliquera à l'instance, qui porte le vrai libellé")
_MOTIF_GABARIT = ("gabarit à trous : ses {{PLACEHOLDER}} SONT son objet. L11 reste armée "
                  "en entier sur toute page produite depuis lui — l'exemption s'apparie au "
                  "chemin du canevas, jamais au contenu")

_HOTE_SCHEMAS = ("son en-tête le déclare : à insérer dans le squelette "
                 "template-multi-bandes.html, qui porte le <head> et se juge, lui, "
                 "en page autonome")
EXEMPTIONS_DECLAREES = (
    ("digit-ai-schemas/assets/template-topologie.html", FAMILLE_AUTOPORTANCE,
     f"fragment SVG de canevas, pas une page — {_HOTE_SCHEMAS}"),
    ("digit-ai-schemas/assets/template-flux-temporel.html", FAMILLE_AUTOPORTANCE,
     f"fragment SVG de canevas, pas une page — {_HOTE_SCHEMAS}"),
    ("digit-ai-schemas/assets/template-tableau-de-bord.html", FAMILLE_AUTOPORTANCE,
     f"blocs HTML/CSS de canevas, pas une page — {_HOTE_SCHEMAS}"),
    # TF-0938 (08/09) — le canevas de SCHÉMA DIFFÉRENTIEL : même nature que le tableau de bord
    # ci-dessus, des blocs HTML/CSS à insérer, jamais une page. Déclaré le jour de sa création :
    # « un gabarit ajouté à assets/ échoue tant qu'il n'est pas soit conforme, soit déclaré ».
    ("digit-ai-schemas/assets/template-schema-differentiel.html", FAMILLE_AUTOPORTANCE,
     f"blocs HTML/CSS de canevas, pas une page — {_HOTE_SCHEMAS}"),
    ("digit-ai-schemas/assets/template-multi-bandes.html", FAMILLE_A4_VERSION,
     "gabarit à trous : le titre est « {{TITRE_PAGE}} · Digit-AI » et l'indice de version "
     "daté appartient à l'INSTANCE produite, jamais au canevas — les autres règles A "
     "(squelette, charset, favicon, réseau) sont tenues et restent jugées"),
    ("digit-ai-schemas/assets/template-tableau-de-bord.html", FAMILLE_L3_GABARIT,
     _MOTIF_L3_GABARIT),
    ("digit-ai-schemas/assets/template-flux-temporel.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-schemas/assets/template-modele-donnees.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-schemas/assets/template-multi-bandes.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-schemas/assets/template-tableau-de-bord.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-schemas/assets/template-topologie.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-schemas/assets/template-schema-differentiel.html", FAMILLE_L11_GABARIT,
     _MOTIF_GABARIT),
    # TF-1032 (b), 20/09/2026 — le gabarit de rapport d'audit de `digit-ai-propale-review`,
    # reecrit sur le boilerplate du socle. Meme nature que les canevas ci-dessus et MEME
    # arbitrage, mot pour mot : ses {{PLACEHOLDER}} sont son objet, et l'indice de version date
    # du titre appartient au rapport produit, jamais au gabarit qui l'attend. Tout le reste est
    # tenu et reste juge — squelette, charset, favicon, aucune requete reseau, sommaire, repli
    # en cartes. L'exemption s'apparie au CHEMIN : un rapport produit depuis ce gabarit ne l'a
    # pas, et se fait juger par L3, L11 et A4 en entier.
    ("digit-ai-propale-review/templates/rapport-review.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-propale-review/templates/rapport-review.html", FAMILLE_L3_GABARIT, _MOTIF_L3_GABARIT),
    ("digit-ai-propale-review/templates/rapport-review.html", FAMILLE_A4_VERSION,
     "gabarit a trous : le titre porte « {{INDICE_VERSION}} » et l'indice date appartient au "
     "rapport PRODUIT, jamais au canevas — les autres regles A (squelette, charset, favicon, "
     "aucune requete reseau) sont tenues et restent jugees"),
    # TF-3277 (18/12/2026) — les deux gabarits de `digit-ai-fiches-html`, passes sur la charte et les tokens du socle. MEME
    # arbitrage que le gabarit de rapport ci-dessus, mot pour mot : ils sont a trous, leurs {{PLACEHOLDER}} SONT leur objet, et
    # l'indice de version date du titre ({{INDICE_VERSION}}) appartient a la fiche PRODUITE. Tout le reste est tenu et reste
    # juge : squelette, charset, favicon, aucune requete reseau (A1), largeur (L2), sommaire (L25), SVG nommes (K13a), couleurs.
    # L'exemption s'apparie au CHEMIN : une fiche produite depuis un gabarit ne l'a pas, et se fait juger par L11 et A4 en entier.
    ("digit-ai-fiches-html/templates/architecture.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-fiches-html/templates/architecture.html", FAMILLE_A4_VERSION,
     "gabarit a trous : le titre porte « {{INDICE_VERSION}} » et l'indice date appartient a la fiche PRODUITE, jamais au "
     "canevas — les autres regles A (squelette, charset, favicon, aucune requete reseau) sont tenues et restent jugees"),
    ("digit-ai-fiches-html/templates/schema-fonctionnel-roi.html", FAMILLE_L11_GABARIT, _MOTIF_GABARIT),
    ("digit-ai-fiches-html/templates/schema-fonctionnel-roi.html", FAMILLE_A4_VERSION,
     "gabarit a trous : le titre porte « {{INDICE_VERSION}} » et l'indice date appartient a la fiche PRODUITE, jamais au "
     "canevas — les autres regles A (squelette, charset, favicon, aucune requete reseau) sont tenues et restent jugees"),
)


def exemption_declaree(source, hors=()):
    """(familles, motif) déclarés pour ce fichier, ou (None, None) — le cas de tous
    les livrables : sans chemin, ou hors registre, rien n'est écarté.

    TF-0336 : un même fichier peut porter PLUSIEURS lignes au registre (un fragment de
    canevas est à la fois non autoporteur et à trous). Elles se cumulent, et `hors` permet à
    l'appelant de ne retenir que celles qui concernent sa famille de contrôles — sinon
    l'exemption L11 se serait annoncée « sans effet » pendant la passe charte, et
    réciproquement, en accusant une dette qui n'existe pas.
    """
    if not source:
        return None, None
    chemin = str(source).replace("\\", "/")
    familles, motifs = [], []
    for suffixe, fam, motif in EXEMPTIONS_DECLAREES:
        if not chemin.endswith(suffixe):
            continue
        if hors and fam not in hors:
            continue
        familles += list(fam)
        if motif not in motifs:
            motifs.append(motif)
    if not familles:
        return None, None
    return tuple(familles), " · ".join(motifs)


# TF-1589 (RT-115, lot Produit-02 20261001b) — LA CLASSE D'ARTEFACT « source-machine ».
# Mesure du 22/09/2026 : cinq pages engendrées comme SOURCE pour l'assistant d'ingestion d'une
# plateforme tierce rendaient FAIL sur 9 occurrences de L7, avec 9 avertissements L30 (chapitre). Chaque
# paragraphe y est repris tel quel comme contenu du livret remis au voyageur : un chapeau
# « ce que ce chapitre vous apprend » y devient du méta-discours livré au client final. Les
# 33 autres règles étaient vertes, et utiles. La page dont le lecteur est une machine se
# DÉCLARE (`--classe=source-machine`, ou `<meta name="classe-artefact" content="source-machine">`)
# au lieu d'une exemption écrite à la main dans chaque produit. Sous cette classe, trois mesures
# écrites pour un lecteur humain qui parcourt la page sont retirées, et NOMMÉES au périmètre de
# non-mesure : L7 (chapeau), L25 (sommaire), et la moitié de L30 (chapitre) qui exige un `.contenu` par
# chapitre. Tout le reste est jugé, dont le dénominateur de couverture de L30 (couverture) et la glose du
# jargon : une donnée lue par une machine doit encore dire « sur combien ».
CLASSES_ARTEFACT = ("page-lue", "source-machine", "page-servie")
CLASSE_PAR_DEFAUT = "page-lue"
PREFIXES_HORS_SOURCE_MACHINE = ("L7 ", "L25 ", "L30 (chapitre) #")

# TF-2543 (14/11/2026) — LA CLASSE D'ARTEFACT « page-servie ». Constat de l'étape 0 du run forge-digit-ai-fr-20261114a
# (mesure 7) : l'accueil d'un produit web, rendu par son serveur local, échouait à six contrôles bloquants — « :root absent »
# (les jetons vivent dans une feuille liée), « A4 titre sans indice », « A2 favicon non embarqué », « @media print absent »,
# « L21 classe stylée par une feuille liée non lue », « L25 sommaire » — et le produit consignait une dérogation à chaque run,
# l'oracle de forme n'y jugeait plus rien. Trois de ces règles sont celles du livrable AUTONOME, un fichier qui voyage seul :
# favicon en `data:`, jetons en ligne, feuille d'impression en ligne. Une page SERVIE reçoit son icône, ses jetons et sa
# feuille d'impression de fichiers que le serveur livre avec elle. La page se DÉCLARE (`--classe=page-servie`, ou
# `<meta name="classe-artefact" content="page-servie">`), et sous cette classe : (1) les feuilles liées locales
# (`<link rel="stylesheet" href="…">`) sont LUES, leur CSS jugé comme s'il était en ligne — `:root`, L21, la police Syne… ;
# (2) trois mesures du livrable autonome ne s'appliquent pas, et sont NOMMÉES au périmètre de non-mesure : A2 « favicon non
# embarqué » (un favicon reste exigé : un lien suffit), « @media print absent », et « :root absent » quand une feuille liée n'a
# pas pu être lue (sinon `:root` reste exigé, sur le CSS lu). Tout le reste est jugé, A4 et L25 compris.
PREFIXES_HORS_PAGE_SERVIE = ("A2 favicon non embarqué", "@media print absent")
PREFIXE_ROOT_ABSENT = ":root absent"
TAILLE_MAX_FEUILLE = 2_000_000


def _lire_feuille(href: str, source=None, racine_servie=None):
    """(css, motif) — le CSS d'une feuille liée, ou (None, pourquoi elle n'a pas été lue). Jamais d'exception."""
    h = re.split(r"[?#]", href, maxsplit=1)[0].strip()
    if not h:
        return None, "href vide"
    if RE_RESEAU.match(h):
        return None, "adresse réseau, non lue (A1 la juge)"
    if re.match(r"^[A-Za-z][A-Za-z0-9+.-]*:", h):
        return None, "adresse qui n'est pas un chemin local"
    if not h.lower().endswith(".css"):
        return None, "ce n'est pas un fichier .css"
    if h.startswith("/"):
        if not racine_servie:
            return None, "chemin absolu sans --racine-servie : la racine du serveur est inconnue"
        candidat = Path(racine_servie) / h.lstrip("/")
    else:
        if not source:
            return None, "page sans chemin : un chemin relatif ne se résout pas"
        candidat = Path(source).resolve().parent / h
    try:
        if not candidat.is_file():
            return None, f"fichier introuvable ({candidat})"
        if candidat.stat().st_size > TAILLE_MAX_FEUILLE:
            return None, f"feuille de plus de {TAILLE_MAX_FEUILLE // 1_000_000} Mo, non lue"
        css = candidat.read_text(encoding="utf-8", errors="replace")
    except OSError as e:
        return None, f"illisible ({e})"
    if re.search(r"</style", css, re.I):
        return None, "contient « </style » : insérable en ligne sans fausser la page"
    return css, None


def lire_feuilles_liees(html: str, source=None, racine_servie=None):
    """(html_enrichi, lues, non_lues) — chaque feuille liée locale lue est insérée en bloc `<style>` après son `<link>`.

    Les règles voient alors le CSS de la feuille comme s'il était en ligne ; le `<link>` reste (A1 juge toujours une
    adresse réseau). `lues` : les `href` lus ; `non_lues` : des couples (`href`, motif). Un `<link>` en commentaire n'est pas lu.
    """
    commentaires = [(m.start(), m.end()) for m in re.finditer(r"<!--.*?-->", html, re.S)]
    morceaux, dernier, lues, non_lues = [], 0, [], []
    for m in RE_A2_LINK.finditer(html):
        if any(a <= m.start() < b for a, b in commentaires):
            continue
        if "stylesheet" not in set(_val(RE_A2_REL.search(m.group(0))).lower().split()):
            continue
        href = _val(RE_A2_HREF.search(m.group(0))).strip()
        css, motif = _lire_feuille(href, source, racine_servie)
        if css is None:
            non_lues.append((href, motif))
            continue
        lues.append(href)
        morceaux.append(html[dernier:m.end()])
        morceaux.append('<style data-feuille-liee="' + href.replace('"', "&quot;") + '">\n' + css + "\n</style>")
        dernier = m.end()
    morceaux.append(html[dernier:])
    return "".join(morceaux), lues, non_lues


def classe_artefact(html: str, demandee=None):
    """(classe, origine, inconnue) — la classe d'artefact sous laquelle la page est jugée.

    Ordre : la classe DEMANDÉE en ligne de commande, puis celle que la page DÉCLARE dans
    `<meta name="classe-artefact">`, puis `page-lue`. `inconnue` porte une valeur déclarée par la
    page hors de CLASSES_ARTEFACT : elle est ignorée, et signalée — une faute de frappe ne doit
    pas faire juger en silence une page sous une classe qu'elle ne croit pas avoir."""
    if demandee:
        return demandee, "ligne de commande", None
    for n in construire(html).racine.descendants():
        if n.tag == "meta" and (n.att("name") or "").strip().lower() == "classe-artefact":
            val = (n.att("content") or "").strip().lower()
            if val in CLASSES_ARTEFACT:
                return val, "déclarée par la page (meta classe-artefact)", None
            return CLASSE_PAR_DEFAUT, "défaut", val
    return CLASSE_PAR_DEFAUT, "défaut", None


# ---------------------------------------------------------------------------
# K — LES GRAPPES DE MODERN WEB GUIDANCE QUE LE SOCLE NE JUGEAIT PAS (A-1, 30/11/2026).
#
# Source : « Modern Web Guidance », Google Chrome (https://github.com/GoogleChrome/modern-web-guidance,
# commit 9eb7c28). Les guides sont sous licence CC-BY 4.0 : les contrôles ci-dessous en sont
# ADAPTÉS (chaque prescription est reformulée en règle sur un fichier statique, aucun texte du
# guide n'est repris). Attribution complète : ATTRIBUTION.md du skill. Étude de départ : « Modern
# Web Guidance pour la Factory » (20261130h), option O3, grappes K2, K4 à K8, K12, K13 et K18.
#
# TOUS EN AVERTISSEMENT, JAMAIS BLOQUANTS. Une règle neuve accuse des pages qui passaient ; la
# mesure de bruit sur le parc précède tout durcissement (méthode de TF-0954, comme le lot 1.56.0).
# Le jeu se joue avec `--regles K` (et par défaut avec `--regles tout`) ; `--regles L` et
# `--regles charte` ne le jouent pas. Sortie déclarative : `data-k-ok="K2 <raison>"` sur l'élément
# ou un ancêtre (le code, puis au moins un mot de raison) ; les règles de feuille (K12, K18) n'en
# ont pas, un avertissement n'oblige à rien.
#
# CE QUE CE JEU NE FAIT PAS, et le pourquoi : K1 (contraste non textuel) et K3 (cibles tactiles)
# se MESURENT AU RENDU, pas sur un fichier ; K5 « espacement du texte » aussi, seule la moitié
# statique (zoom bloqué, hauteur fixe déclarée) est jouée ici ; K11 est un essai à mesurer avec
# l'export PDF ; K19 est une revue de 4 composants ; K9, K10, K14, K15 et K16 sont des règles
# écrites (references/bonnes-pratiques.md). L'ensemble est publié au non-jugé.
# ---------------------------------------------------------------------------
K_TYPES_SANS_LIBELLE = ("hidden", "submit", "reset", "button", "image")
K_SEUIL_GRAPHIQUE = 12          # éléments graphiques à partir desquels un <svg> est un graphique (proposition)
K_SEUIL_TEXTE_UTILISE = 40      # caractères à partir desquels un texte est du contenu, non du chrome (proposition)
K_FORMES_SVG = ("rect", "path", "circle", "ellipse", "polygon", "polyline", "line", "text")
K_INTERACTIFS = ("button", "summary", "input", "select", "textarea", "option", "label", "a", "th", "optgroup")
K_ROLES_INTERACTIFS = ("button", "tab", "menuitem", "switch", "option", "slider", "link", "checkbox", "radio")
RE_K_LONGUEUR_FIXE = re.compile(r"^(\d+(?:\.\d+)?)(px|rem|em|pt|mm|cm|in|ch)$")
RE_K_COMPOSE = re.compile(
    r"^(\*|[a-z][a-z0-9-]*)?((?:[.#][\w-]+|\[[\w-]+(?:=(?:\"[^\"]*\"|'[^']*'|[^\]\s]+))?\])*)$")


def _k_noeuds(a: Arbre) -> list:
    """Les éléments du document hors `<template>` (un modèle n'est pas la page)."""
    out = []

    def rec(n):
        for e in n.enfants:
            if isinstance(e, Noeud):
                if e.tag == "template":
                    continue
                out.append(e)
                rec(e)

    rec(a.racine)
    return out


def _k_masque(n) -> bool:
    return any("hidden" in x.attrs or "inert" in x.attrs for x in (n, *n.ancetres()))


def _k_dispense(n, code: str) -> bool:
    """Vrai quand l'élément ou un ancêtre porte `data-k-ok="<code> <raison>"` (le code, puis au moins un mot)."""
    for x in (n, *n.ancetres()):
        v = x.attrs.get("data-k-ok")
        if v:
            mots = v.split()
            if code in mots and len(mots) >= 2:
                return True
    return False


def _k_entier(v):
    v = (v or "").strip()
    return int(v) if re.fullmatch(r"-?\d+", v) else None


def _k_focalisable(n) -> bool:
    """Un élément que le clavier atteint : natif (lien avec href, bouton, champ visible, résumé), ou `tabindex` >= 0."""
    tab = _k_entier(n.attrs.get("tabindex"))
    if tab is not None:
        return tab >= 0
    if n.tag in ("button", "select", "textarea", "input", "fieldset") and "disabled" in n.attrs:
        return False
    if n.tag in ("a", "area"):
        return "href" in n.attrs
    if n.tag == "input":
        return (n.att("type") or "text").strip().lower() != "hidden"
    if n.tag in ("button", "select", "textarea", "summary"):
        return True
    return (n.att("contenteditable") or "x").strip().lower() not in ("x", "false")


def _k_focalisable_natif(n) -> bool:
    if n.tag in ("a", "area"):
        return "href" in n.attrs
    if n.tag == "input":
        return (n.att("type") or "text").strip().lower() != "hidden"
    return n.tag in ("button", "select", "textarea", "summary")


def _k_texte_utile(n) -> str:
    """Le texte d'un élément hors <svg>, <script> et <style> : ce qu'un lecteur lit."""
    out = []

    def rec(x):
        for e in x.enfants:
            if isinstance(e, str):
                out.append(e)
            elif e.tag not in ("svg", "script", "style", "template", "canvas"):
                rec(e)

    rec(n)
    return re.sub(r"\s+", " ", "".join(out)).strip()


def _k_exemples(noeuds, n=3) -> str:
    vus = []
    for x in noeuds:
        c = x.chemin()
        if c not in vus:
            vus.append(c)
    s = " ; ".join(vus[:n])
    return s + (f" ; +{len(vus) - n}" if len(vus) > n else "")


def _k_compose(c: str):
    """(tag, ids, classes, attributs) d'un sélecteur composé simple ; None quand il porte une pseudo-classe ou une forme non lue."""
    m = RE_K_COMPOSE.match(c)
    if not m:
        return None
    tag, reste = m.group(1), m.group(2)
    ids = re.findall(r"#([\w-]+)", re.sub(r"\[[^\]]*\]", "", reste))
    classes = re.findall(r"\.([\w-]+)", re.sub(r"\[[^\]]*\]", "", reste))
    attrs = []
    for am in re.finditer(r"\[([\w-]+)(?:=(?:\"([^\"]*)\"|'([^']*)'|([^\]\s]+)))?\]", reste):
        attrs.append((am.group(1), next((g for g in am.groups()[1:] if g is not None), None)))
    return tag, ids, classes, attrs


def _k_compose_matche(n, comp) -> bool:
    tag, ids, classes, attrs = comp
    if tag and tag != "*" and n.tag != tag:
        return False
    if any(n.attrs.get("id") != i for i in ids):
        return False
    cl = n.classes()
    if any(c not in cl for c in classes):
        return False
    for nom, val in attrs:
        if nom not in n.attrs or (val is not None and n.attrs[nom] != val):
            return False
    return True


def _k_chaine(selecteur: str):
    """Le sélecteur coupé en composés et combinateurs (descendant, `>`) ; None si une partie n'est pas lisible."""
    s = re.sub(r"\s*>\s*", " > ", selecteur.strip())
    if re.search(r"[+~]|:|\(", s):
        return None
    parts = s.split()
    chaine = []
    for p in parts:
        if p == ">":
            chaine.append(">")
            continue
        comp = _k_compose(p)
        if comp is None:
            return None
        chaine.append(comp)
    if not chaine or chaine[0] == ">" or chaine[-1] == ">":
        return None
    return chaine


def _k_chaine_matche(n, chaine) -> bool:
    if not _k_compose_matche(n, chaine[-1]):
        return False
    courant = n
    i = len(chaine) - 2
    while i >= 0:
        if chaine[i] == ">":
            courant = courant.parent
            i -= 1
            if courant is None or not _k_compose_matche(courant, chaine[i]):
                return False
            i -= 1
        else:
            courant = courant.parent
            while courant is not None and not _k_compose_matche(courant, chaine[i]):
                courant = courant.parent
            if courant is None:
                return False
            i -= 1
    return True


def _k_declarations(a: Arbre, noeuds: list, props: tuple, ecran_large: bool = False) -> dict:
    """{id(élément) : {propriété : valeur}} pour les seules `props`, d'après la feuille et l'attribut `style`.

    Lecture volontairement simple : sélecteurs sans pseudo-classe, `>` et descendant, ordre de la feuille
    (aucune spécificité), at-rules d'impression et d'animation écartées. Un sélecteur que cette lecture ne
    comprend pas n'est PAS jugé : il ne produit jamais d'avertissement. `ecran_large` (L43, TF-3246) écarte aussi
    les règles sous une requête de largeur MAXIMALE : le repli d'un écran étroit ne défait pas la mise en page large."""
    out = {}
    index_tag, index_classe, index_id = {}, {}, {}
    for n in noeuds:
        index_tag.setdefault(n.tag, []).append(n)
        for c in n.classes():
            index_classe.setdefault(c, []).append(n)
        if n.attrs.get("id"):
            index_id.setdefault(n.attrs["id"], []).append(n)
    for sel, decl, ctx in regles_css(a.styles, avec_contexte=True):
        if "print" in ctx or "keyframes" in ctx or "@page" in sel:
            continue
        if ecran_large and RE_LARGEUR_MAX.search(ctx):
            continue
        retenues = {p: v.replace("!important", "").strip() for p, v in decl.items() if p in props}
        if not retenues:
            continue
        for un in sel.split(","):
            chaine = _k_chaine(un)
            if chaine is None:
                continue
            tag, ids, classes, _ = chaine[-1]
            if ids:
                candidats = index_id.get(ids[0], [])
            elif classes:
                candidats = index_classe.get(classes[0], [])
            elif tag and tag != "*":
                candidats = index_tag.get(tag, [])
            else:
                candidats = noeuds
            for n in candidats:
                if _k_chaine_matche(n, chaine):
                    out.setdefault(id(n), {}).update(retenues)
    for n in noeuds:
        st = n.attrs.get("style")
        if st:
            for morceau in st.split(";"):
                if ":" in morceau:
                    cle, val = morceau.split(":", 1)
                    cle = cle.strip().lower()
                    if cle in props:
                        out.setdefault(id(n), {})[cle] = val.replace("!important", "").strip().lower()
    return out


# ---------------------------------------------------------------------------
# L43 (TF-3246, RT-67 du lot Produit-84 20261215e, 15/12/2026) — UNE LISTE EN ACCORDÉON SE LIT EN LIGNES EMPILÉES.
#
# LE FAIT. Le porteur demande « liste et accordéons pour les détails » ; la session rend 12 `<details>` en grille de 2 à
# 4 colonnes, pour tenir L2 (conteneur centré) et V23 (75 % de la largeur) ; `check_html`, `run-oracles-design --rendu`
# (4 rendus) et `run-oracles` rendent PASS, et le porteur refuse : « ce n'est pas ça les listes en accordéon […] la
# liste accordéon n'est pas là ». Décision du 15/12/2026 au registre du pilot : une liste en accordéon se rend en lignes
# empilées pleine largeur (chevron, titre, « Tout déplier / Tout replier », impression dépliée), jamais en grille de
# cartes repliables. Le socle porte la forme : `liste-accordeon.css` et `liste-accordeon.js` (composants.md § 18).
#
# CE QUE LA RÈGLE JUGE. Un conteneur dont au moins `SEUIL_REPLIABLES_GRILLE` enfants directs sont des REPLIABLES, et
# que la feuille met CÔTE À CÔTE à l'écran large. Un repliable est un `<details>` (hors dépliant de contrôles de
# formulaire, TF-2903), un enfant dont le seul contenu, titres mis à part, est un tel `<details>`, ou une carte qui porte
# un bouton `aria-expanded` dont le panneau (`aria-controls`) est dans la carte, hors tableau, menu et onglets. Côte à
# côte : grille de deux pistes ou plus (`repeat(auto-fill | auto-fit, …)` compris, qui pose plusieurs colonnes dès que
# la largeur le permet), boîte flexible en ligne, multi-colonne (`columns`, `column-count`, `column-width`). La feuille
# se lit par `_k_declarations` à l'écran large : hors `@media print` et hors requête de largeur maximale, attribut
# `style` compris, dans l'ordre de la feuille et sans spécificité.
#
# SORTIE DÉCLARÉE : `data-grille-ok="<raison, 8 caractères au moins>"` sur le conteneur, pour une grille voulue qui
# n'est pas une liste (des cartes à comparer côte à côte). NON JUGÉ, et publié par `non_juge()` : la largeur propre des
# enfants (une boîte flexible dont chaque enfant prend toute la ligne est accusée à tort), un sélecteur que
# `_k_declarations` ne lit pas (pseudo-classe, combinateur de fratrie), une grille posée par script.
SEUIL_REPLIABLES_GRILLE = 3
RE_LARGEUR_MAX = re.compile(r"max-(?:width|inline-size)|\(\s*(?:inline-size|width)\s*<", re.I)
PROPS_DISPOSITION = ("display", "grid-template-columns", "grid-template", "grid", "grid-auto-flow", "flex-direction",
                     "flex-flow", "columns", "column-count", "column-width")
ROLES_HORS_L43 = ("menu", "menubar", "tablist", "toolbar", "listbox", "tree", "navigation")


def pistes_de_grille(valeur):
    """Le nombre de colonnes d'une liste de pistes CSS (`grid-template-columns`) : un entier, ou « auto » pour
    `repeat(auto-fill | auto-fit, …)`, que le navigateur multiplie dès que la largeur le permet ; 0 pour `none`."""
    v = re.sub(r"\[[^\]]*\]", " ", (valeur or "").replace("!important", "")).strip()
    if not v or v == "none":
        return 0
    jetons, prof, courant = [], 0, ""
    for c in v:
        prof += (c == "(") - (c == ")")
        if c.isspace() and prof == 0:
            if courant:
                jetons.append(courant)
            courant = ""
        else:
            courant += c
    if courant:
        jetons.append(courant)
    total = 0
    for j in jetons:
        m = re.match(r"repeat\(\s*([^,]+?)\s*,(.*)\)$", j, re.S)
        if not m:
            total += 1
            continue
        nombre = m.group(1).strip().lower()
        if nombre in ("auto-fill", "auto-fit"):
            return "auto"
        dedans = pistes_de_grille(m.group(2))
        total += (int(nombre) if nombre.isdigit() else 1) * (dedans if isinstance(dedans, int) and dedans else 1)
    return total


def disposition_cote_a_cote(d: dict):
    """Comment les déclarations `d` d'un conteneur placent ses enfants à l'écran large : une description courte
    (« grille de 3 colonnes », « grille auto-fill », « boîte flexible en ligne », « 2 colonnes de texte ») quand ils
    sont côte à côte, None quand ils s'empilent."""
    affichage = (d.get("display") or "").split()
    affichage = affichage[-1] if affichage else ""
    if affichage in ("grid", "inline-grid"):
        colonnes = d.get("grid-template-columns")
        if colonnes is None:
            for prop in ("grid-template", "grid"):
                if "/" in (d.get(prop) or ""):
                    colonnes = d[prop].rsplit("/", 1)[1]
        n = pistes_de_grille(colonnes)
        if n == "auto":
            return f"grille {colonnes.strip()}"
        if n >= 2:
            return f"grille de {n} colonnes ({colonnes.strip()})"
        if not n and "column" in (d.get("grid-auto-flow") or ""):
            return "grille en colonnes (grid-auto-flow: column)"
        return None
    if affichage in ("flex", "inline-flex"):
        sens = (d.get("flex-direction") or "").strip()
        if not sens:
            sens = next((x for x in (d.get("flex-flow") or "").split() if x.startswith(("row", "column"))), "row")
        return f"boîte flexible en ligne ({affichage}, {sens})" if sens.startswith("row") else None
    nombre = (d.get("column-count") or "").strip()
    colonnes = (d.get("columns") or "").strip()
    if (nombre.isdigit() and int(nombre) >= 2) or any(x.isdigit() and int(x) >= 2 for x in colonnes.split()):
        return f"{nombre if nombre.isdigit() else colonnes} colonnes de texte (multi-colonne)"
    if re.search(r"\d(?:px|em|rem|ch|vw)\b", f"{colonnes} {d.get('column-width') or ''}"):
        return "colonnes de texte (multi-colonne)"
    return None


def genre_repliable(e: Noeud, ids: dict):
    """Le genre de repliable qu'est l'enfant `e` d'un conteneur (« details », « carte »), ou None (L43)."""
    if e.tag == "details":
        return None if _depliant_de_controles(e) else "details"
    elems = [x for x in e.enfants if isinstance(x, Noeud) and x.tag not in ("script", "style", "template")]
    dets = [x for x in elems if x.tag == "details"]
    if len(dets) == 1 and all(x is dets[0] or re.fullmatch(r"h[1-6]", x.tag) for x in elems):
        return None if _depliant_de_controles(dets[0]) else "details"
    if e.tag in ("table", "thead", "tbody", "tr", "nav", "menu") or (e.att("role") or "") in ROLES_HORS_L43:
        return None
    for b in e.descendants():
        if (b.tag != "button" and b.att("role") != "button") or b.att("aria-expanded") is None \
                or b.att("aria-haspopup") is not None:
            continue
        chaine, x = [], b.parent
        while x is not None and x is not e:
            chaine.append(x)
            x = x.parent
        if any(y.tag in ("table", "nav", "menu") or (y.att("role") or "") in ROLES_HORS_L43 for y in chaine):
            continue
        cible = ids.get((b.att("aria-controls") or "").strip())
        if cible is not None and cible.tag != "tr" and any(y is e for y in cible.ancetres()):
            return "carte"
    return None


def grilles_de_repliables(a: Arbre) -> list:
    """L43 — les conteneurs qui placent côte à côte au moins `SEUIL_REPLIABLES_GRILLE` repliables :
    [(conteneur, nombre, genres, disposition)]. Voir le bloc de tête de la règle."""
    noeuds = _k_noeuds(a)
    ids = index_ids(a)
    decl = None
    out = []
    for c in noeuds:
        if c.tag in ("table", "thead", "tbody", "tr", "nav", "menu", "summary") \
                or (c.att("role") or "") in ROLES_HORS_L43:
            continue
        if len((c.att("data-grille-ok") or "").strip()) >= 8:
            continue
        genres = [g for g in (genre_repliable(e, ids) for e in c.enfants if isinstance(e, Noeud)) if g]
        if len(genres) < SEUIL_REPLIABLES_GRILLE:
            continue
        if any(x.tag in ("nav", "menu") or (x.att("role") or "") in ROLES_HORS_L43 for x in c.ancetres()):
            continue
        if decl is None:
            decl = _k_declarations(a, noeuds, PROPS_DISPOSITION, ecran_large=True)
        disposition = disposition_cote_a_cote(decl.get(id(c), {}))
        if disposition:
            out.append((c, len(genres), sorted(set(genres)), disposition))
    return out


def _k_contenus_generes(styles) -> list:
    """Les déclarations `content` de la feuille, avec leur sélecteur et les at-rules ouvertes : [(tête, valeur, pile)]."""
    css = re.sub(r"/\*.*?\*/", " ", "\n".join(styles), flags=re.S)
    pile, trouves = [], []
    debut, i, n = 0, 0, len(css)

    def declaration(texte):
        m = re.match(r"\s*content\s*:\s*(.+)$", texte, re.S)
        if m and pile:
            trouves.append((pile[-1], m.group(1).strip(), tuple(pile)))

    while i < n:
        c = css[i]
        if c in "\"'":
            j = i + 1
            while j < n and css[j] != c:
                j += 2 if css[j] == "\\" else 1
            i = j + 1
            continue
        if c == "{":
            pile.append(css[debut:i].strip().lower())
            debut = i + 1
        elif c == "}":
            declaration(css[debut:i])
            if pile:
                pile.pop()
            debut = i + 1
        elif c == ";":
            declaration(css[debut:i])
            debut = i + 1
        i += 1
    return trouves


def check_modern_web_guidance(html: str, a: Arbre) -> list:
    """Avertissements K2, K4a-c, K5a-b, K6a-b, K7, K8, K12, K13a-b et K18 — voir le bloc de tête. Jamais bloquants."""
    warns = []
    noeuds = _k_noeuds(a)
    vus = [n for n in noeuds if not _k_masque(n)]
    ids = index_ids(a)

    # --- K2 : un champ de saisie a un libellé, jamais le seul `placeholder` (WCAG 3.3.2, 4.1.2) ------
    etiquettes_for = {n.attrs["for"] for n in noeuds if n.tag == "label" and n.attrs.get("for")
                      and _k_texte_libelle(n)}
    sans_libelle, placeholder_seul = [], 0
    for n in vus:
        if n.tag not in ("input", "select", "textarea"):
            continue
        if n.tag == "input" and (n.att("type") or "text").strip().lower() in K_TYPES_SANS_LIBELLE:
            continue
        if _k_dispense(n, "K2"):
            continue
        if (n.att("aria-label") or "").strip():
            continue
        cible = (n.att("aria-labelledby") or "").split()
        if any(i in ids for i in cible):
            continue
        if n.attrs.get("id") and n.attrs["id"] in etiquettes_for:
            continue
        if any(p.tag == "label" and _k_texte_libelle(p) for p in n.ancetres()):
            continue
        sans_libelle.append(n)
        if (n.att("placeholder") or "").strip():
            placeholder_seul += 1
    if sans_libelle:
        warns.append(
            f"K2 champ de saisie sans libellé (avertissement, Modern Web Guidance adaptée) : {len(sans_libelle)} "
            f"champ(s) sans `<label for>`, sans `<label>` englobant, sans `aria-label` et sans `aria-labelledby`, dont "
            f"{placeholder_seul} au seul `placeholder` (il disparaît à la frappe et son contraste est "
            f"faible) : {_k_exemples(sans_libelle)}. Correction : un `<label for=\"id\">` visible ; un `aria-label` quand "
            "le libellé ne se montre pas ; `data-k-ok=\"K2 <raison>\"` si le libellé est porté autrement.")

    # --- K4a : un seul repère `main` par page ----------------------------------------------------------
    mains = [n for n in vus if (n.tag == "main" or (n.att("role") or "").strip() == "main")
             and not _k_dispense(n, "K4a")]
    if len(mains) > 1:
        warns.append(
            f"K4a plusieurs repères `main` (avertissement, Modern Web Guidance adaptée) : {len(mains)} éléments "
            f"`main` visibles ({_k_exemples(mains)}). Un lecteur d'écran n'en annonce qu'un. Correction : un seul "
            "`<main>` ; une maquette à plusieurs écrans masque les inactifs par l'attribut `hidden`.")

    # --- K4b : des `nav` multiples se distinguent par un nom ------------------------------------------
    navs = [n for n in vus if n.tag == "nav" or (n.att("role") or "").strip() == "navigation"]
    sans_nom = [n for n in navs if not (n.att("aria-label") or "").strip()
                and not (n.att("aria-labelledby") or "").strip() and not _k_dispense(n, "K4b")]
    if len(navs) > 1 and sans_nom:
        warns.append(
            f"K4b navigations sans nom (avertissement, Modern Web Guidance adaptée) : {len(navs)} `nav` dont "
            f"{len(sans_nom)} sans `aria-label` ni `aria-labelledby` ({_k_exemples(sans_nom)}). Le lecteur d'écran "
            "les annonce toutes « navigation ». Correction : un nom distinct par `nav` (`aria-label=\"Sommaire\"`).")

    # --- K4c : rien de focalisable sous `aria-hidden="true"`, ni de rôle supprimé sur un focalisable ---
    racines_cachees, focus_cache = [], []
    for n in noeuds:
        if (n.att("aria-hidden") or "").strip().lower() == "true" and not _k_dispense(n, "K4c"):
            if any((x.att("aria-hidden") or "").strip().lower() == "true" for x in n.ancetres()):
                continue
            atteints = [x for x in [n, *n.descendants()] if x.tag != "template" and _k_focalisable(x)
                        and not any("hidden" in y.attrs or "inert" in y.attrs for y in (x, *x.ancetres()))]
            if atteints:
                racines_cachees.append(n)
                focus_cache.extend(atteints)
        elif (n.att("role") or "").strip().lower() in ("presentation", "none") and _k_focalisable_natif(n) \
                and not _k_dispense(n, "K4c"):
            racines_cachees.append(n)
            focus_cache.append(n)
    if racines_cachees:
        warns.append(
            f"K4c focalisable masqué aux lecteurs d'écran (avertissement, Modern Web Guidance adaptée) : "
            f"{len(focus_cache)} élément(s) atteignables au clavier sous `aria-hidden=\"true\"` ou à rôle `presentation` "
            f"({_k_exemples(racines_cachees)}). Le clavier y entre, le lecteur d'écran ne l'annonce pas. Correction : "
            "`inert` ou `hidden` pour ce qui est caché, `tabindex=\"-1\"` pour retirer le focus.")

    # --- K5a : le zoom n'est pas bloqué --------------------------------------------------------------
    for n in noeuds:
        if n.tag == "meta" and (n.att("name") or "").strip().lower() == "viewport":
            contenu = (n.att("content") or "").lower().replace(" ", "")
            blocages = []
            if re.search(r"user-scalable=(no|0)\b", contenu):
                blocages.append("`user-scalable=no`")
            m = re.search(r"maximum-scale=([\d.]+)", contenu)
            if m:
                try:
                    if float(m.group(1)) < 2:
                        blocages.append(f"`maximum-scale={m.group(1)}`")
                except ValueError:
                    pass
            if blocages and not _k_dispense(n, "K5a"):
                warns.append(
                    f"K5a zoom bloqué (avertissement, Modern Web Guidance adaptée) : le `<meta name=\"viewport\">` "
                    f"porte {' et '.join(blocages)}. Un lecteur malvoyant ne peut plus agrandir la page (WCAG 1.4.4, "
                    "200 %). Correction : retirer ces deux réglages ; `width=device-width, initial-scale=1` suffit.")

    # --- K5b, K7, K18 : lus dans la feuille et l'attribut `style` ---------------------------------------
    decl = _k_declarations(a, noeuds, ("height", "block-size", "overflow", "overflow-x", "overflow-y",
                                        "user-select", "-webkit-user-select", "aspect-ratio"))

    # K5b : une hauteur fixe sur un élément qui porte du texte (espacement du texte, WCAG 1.4.12)
    fixes = []
    for n in vus:
        # Hors du jeu : les remplacés et les champs ; les éléments de tableau, où `height` vaut un minimum (CSS 2.1, 17.5.3) ;
        # et le texte réservé aux lecteurs d'écran (`.sr-only`, 1 px), qui n'a pas de hauteur à rogner.
        if n.tag in ("html", "body", "svg", "canvas", "iframe", "img", "video", "textarea", "select", "input",
                     "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "colgroup", "col"):
            continue
        d = decl.get(id(n), {})
        h = d.get("height") or d.get("block-size")
        m = RE_K_LONGUEUR_FIXE.match(h or "")
        if not m or float(m.group(1)) <= 0 or (m.group(2) == "px" and float(m.group(1)) <= 4):
            continue
        if any(d.get(p, "") in ("auto", "scroll") for p in ("overflow", "overflow-y")):
            continue
        if len(_k_texte_utile(n)) < 3 or _k_dispense(n, "K5b"):
            continue
        fixes.append(n)
    if fixes:
        warns.append(
            f"K5b hauteur fixe sur du texte (avertissement, Modern Web Guidance adaptée) : {len(fixes)} élément(s) "
            f"déclarent une `height` ou `block-size` en longueur fixe et portent du texte ({_k_exemples(fixes)}). Le "
            "texte rogné ou débordant, quand le lecteur augmente l'interligne ou l'espacement (WCAG 1.4.12), est "
            "invisible ici ; `render_page.py` mesure le rognage au rendu. Correction : `min-height` ; `overflow:auto` "
            "si la hauteur doit rester fixe.")

    # K7 : un bloc de code qui défile se prend au clavier
    pre_defilants = []
    for n in vus:
        if n.tag != "pre" or _k_entier(n.attrs.get("tabindex")) == 0 or _k_dispense(n, "K7"):
            continue
        d = decl.get(id(n), {})
        if any(d.get(p, "") in ("auto", "scroll") for p in ("overflow", "overflow-x", "overflow-y")):
            pre_defilants.append(n)
    if pre_defilants:
        warns.append(
            f"K7 bloc de code défilant hors de portée du clavier (avertissement, Modern Web Guidance adaptée) : "
            f"{len(pre_defilants)} `<pre>` à `overflow` auto ou scroll sans `tabindex=\"0\"` ({_k_exemples(pre_defilants)}). "
            "Un lecteur au clavier ne peut pas faire défiler le contenu. Correction : `tabindex=\"0\"` et, pour "
            "l'annoncer, `role=\"region\"` avec un `aria-label`.")

    # K18 : le texte de contenu se sélectionne
    non_selectionnables = []
    for n in vus:
        d = decl.get(id(n), {})
        if (d.get("user-select") or d.get("-webkit-user-select") or "") != "none":
            continue
        if n.tag in K_INTERACTIFS or (n.att("role") or "").strip() in K_ROLES_INTERACTIFS or "draggable" in n.attrs:
            continue
        if n.tag in ("html", "body", "main", "article", "section", "p", "li", "td", "blockquote") \
                or len(_k_texte_utile(n)) >= K_SEUIL_TEXTE_UTILISE:
            if _k_dispense(n, "K18"):
                continue
            non_selectionnables.append(n)
    if non_selectionnables:
        warns.append(
            f"K18 texte non sélectionnable (avertissement, Modern Web Guidance adaptée) : {len(non_selectionnables)} "
            f"élément(s) de contenu à `user-select: none` ({_k_exemples(non_selectionnables)}). Copier, traduire et "
            "faire lire à partir d'ici cessent de marcher. Correction : réserver `user-select: none` au chrome "
            "(poignées, barres d'outils, libellés de bouton redondants).")

    # --- K6a, K6b : l'ordre de tabulation est celui du document -------------------------------------
    positifs = [n for n in vus if (_k_entier(n.attrs.get("tabindex")) or 0) > 0 and not _k_dispense(n, "K6a")]
    if positifs:
        warns.append(
            f"K6a `tabindex` positif (avertissement, Modern Web Guidance adaptée) : {len(positifs)} élément(s) "
            f"({_k_exemples(positifs)}). Une valeur supérieure à 0 impose un ordre de tabulation sans rapport avec "
            "celui de la page. Correction : `tabindex=\"0\"` pour entrer dans l'ordre, `-1` pour un focus par script.")
    redondants = [n for n in vus if _k_entier(n.attrs.get("tabindex")) == 0 and _k_focalisable_natif(n)
                  and not _k_dispense(n, "K6b")]
    if redondants:
        warns.append(
            f"K6b `tabindex=\"0\"` sur un élément déjà focalisable (avertissement, Modern Web Guidance adaptée) : "
            f"{len(redondants)} élément(s) ({_k_exemples(redondants)}). Un lien à `href`, un bouton, un champ ou un "
            "résumé entrent déjà dans l'ordre de tabulation. Correction : retirer l'attribut.")

    # --- K8 : une image déclare ses dimensions, ou son rapport ------------------------------------------
    sans_dimension = []
    for n in vus:
        if n.tag != "img" or _k_dispense(n, "K8"):
            continue
        if (n.att("width") or "").strip() and (n.att("height") or "").strip():
            continue
        if decl.get(id(n), {}).get("aspect-ratio", "auto") not in ("", "auto"):
            continue
        sans_dimension.append(n)
    if sans_dimension:
        warns.append(
            f"K8 image sans dimensions (avertissement, Modern Web Guidance adaptée) : {len(sans_dimension)} `<img>` "
            f"sans `width` et `height` ni `aspect-ratio` ({_k_exemples(sans_dimension)}). Le navigateur ne réserve pas "
            "la place : le texte saute quand l'image arrive. Correction : `width` et `height` de l'image, ou "
            "`aspect-ratio` dans la feuille.")

    # --- K12 : le texte qui porte du sens vit dans le DOM, pas dans `content:` ---------------------------
    porteurs = []
    for tete, valeur, pile in _k_contenus_generes(a.styles):
        if any(p.startswith("@page") or p.startswith("@bottom") or p.startswith("@top") or p.startswith("@font-face")
               for p in pile):
            continue
        v = valeur.replace("!important", "")
        hors_chaines = re.sub(r"\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*'", '""', v)
        hors_chaines = re.sub(r"\([^)]*\)", "()", hors_chaines)
        if "/" in hors_chaines:           # le texte alternatif de `content: … / "…"` est posé : décoratif déclaré
            continue
        chaines = re.findall(r"\"((?:[^\"\\]|\\.)*)\"|'((?:[^'\\]|\\.)*)'", v)
        texte = " ".join(re.sub(r"\\[0-9a-fA-F]{1,6}\s?|\\.", "", a1 or b1) for a1, b1 in chaines)
        if len(re.findall(r"[^\W\d_]", texte)) >= 2:
            porteurs.append((tete, " ".join(texte.split())[:30]))
    if porteurs:
        ex = " ; ".join(f"{t[:40]} → « {x} »" for t, x in porteurs[:3])
        warns.append(
            f"K12 texte porteur de sens produit par `content` (avertissement, Modern Web Guidance adaptée) : "
            f"{len(porteurs)} déclaration(s) de `content` portent des mots, hors de tout nœud du document ({ex}"
            f"{' ; +' + str(len(porteurs) - 3) if len(porteurs) > 3 else ''}). Ce texte n'est pas sélectionnable, "
            "pas traduit, et peut échapper au lecteur d'écran (WCAG F87). Correction : le mot dans le DOM ; "
            "`content: \"…\" / \"\"` quand il est purement décoratif.")

    # --- K13a, K13b : un SVG qui informe a un nom, un graphique a sa description longue ------------------
    sans_nom_svg, sans_description = [], []
    for n in vus:
        if n.tag != "svg" or any(x.tag == "svg" for x in n.ancetres()):
            continue
        if (n.att("aria-hidden") or "").strip().lower() == "true" or (n.att("role") or "").strip().lower() in ("presentation", "none"):
            continue
        if re.search(r"display\s*:\s*none|visibility\s*:\s*hidden", (n.att("style") or "").lower()) \
                or _k_entier(n.att("width")) == 0 or any(x.tag == "symbol" for x in n.descendants()):
            continue
        nom = (n.att("aria-label") or "").strip() or (n.att("aria-labelledby") or "").strip() \
            or any(x.tag == "title" and x.parent is n and x.texte_propre() for x in n.enfants if isinstance(x, Noeud))
        if not nom and not _k_dispense(n, "K13a"):
            sans_nom_svg.append(n)
            continue
        formes = sum(1 for x in n.descendants() if x.tag in K_FORMES_SVG)
        if formes < K_SEUIL_GRAPHIQUE or _k_dispense(n, "K13b"):
            continue
        decrit = (n.att("aria-describedby") or "").strip() or (n.att("aria-details") or "").strip()
        if not decrit:
            fig = next((x for x in n.ancetres() if x.tag == "figure"), None)
            decrit = fig is not None and any(x.tag == "figcaption" and x.texte_propre() for x in fig.descendants())
        if not decrit and n.parent is not None:
            decrit = any(x.tag in ("table", "details") for x in n.parent.descendants())
        if not decrit:
            sans_description.append(n)
    if sans_nom_svg:
        warns.append(
            f"K13a SVG sans nom accessible (avertissement, Modern Web Guidance adaptée) : {len(sans_nom_svg)} `<svg>` "
            f"ni masqué ni nommé ({_k_exemples(sans_nom_svg)}). Un lecteur d'écran passe dessus ou lit ses formes une à "
            "une. Correction : `role=\"img\"` avec un `<title>` enfant ou un `aria-label` s'il informe ; "
            "`aria-hidden=\"true\"` s'il est décoratif.")
    if sans_description:
        warns.append(
            f"K13b graphique sans description longue (avertissement, Modern Web Guidance adaptée) : "
            f"{len(sans_description)} `<svg>` d'au moins {K_SEUIL_GRAPHIQUE} formes sans `aria-describedby`, sans "
            f"`<figure>` à `<figcaption>` et sans tableau ni `<details>` voisin ({_k_exemples(sans_description)}). "
            "Un nom court ne dit pas ce que le graphique montre. Correction : une légende `<figcaption>`, un "
            "`aria-describedby`, ou le tableau des valeurs à côté (seuil de douze formes : une proposition).")
    return warns


def _k_texte_libelle(label) -> str:
    """Le texte d'un `<label>` hors des contrôles qu'il enveloppe (les options d'un `select` n'en sont pas)."""
    out = []

    def rec(x):
        for e in x.enfants:
            if isinstance(e, str):
                out.append(e)
            elif e.tag not in ("input", "select", "textarea", "option", "script", "style"):
                rec(e)

    rec(label)
    return re.sub(r"\s+", " ", "".join(out)).strip()


def check(html: str, regles: str = "tout", source=None, classe=None, racine_servie=None):
    """Retourne (fails, warns) — deux listes de messages.

    `source` (chemin du fichier) n'est lu que pour confronter le registre
    d'exemptions déclarées ci-dessus : sans lui, aucune exemption ne s'applique.
    `classe` (TF-1589) : classe d'artefact demandée ; sans elle, celle que la page déclare.
    `racine_servie` (TF-2543) : dossier que le serveur expose à la racine « / » ; sous la classe page-servie, il résout
    les feuilles liées à chemin absolu (`/static/app.css`) ; un chemin relatif se résout depuis le dossier de la page.
    """
    fails, warns = [], []
    classe, _, classe_inconnue = classe_artefact(html, classe)
    non_lues_servie = []
    if classe == "page-servie":
        # TF-2543 — les feuilles liées sont lues et insérées : toutes les règles voient le CSS que la page reçoit du serveur.
        html, _, non_lues_servie = lire_feuilles_liees(html, source, racine_servie)
    familles, motif = exemption_declaree(source, hors=(FAMILLE_AUTOPORTANCE, FAMILLE_A4_VERSION))
    if regles in ("tout", "charte"):
        f, w = check_charte(html)
        if classe == "page-servie":
            # TF-2543 — mesures du livrable autonome non applicables à une page servie, nommées par non_juge().
            f = [x for x in f if not x.startswith(PREFIXES_HORS_PAGE_SERVIE)]
            if non_lues_servie:      # une feuille liée n'a pas pu être lue : les jetons y vivent peut-être, rien ne le prouve
                f = [x for x in f if not x.startswith(PREFIXE_ROOT_ABSENT)]
        if familles:
            gardes = [x for x in f if not x.startswith(familles)]
            ecartes = len(f) - len(gardes)
            if ecartes:
                warns.append(
                    f"SKIP exemption déclarée ({ecartes} contrôle(s) écarté(s)) — {motif}. "
                    "Tout le reste est jugé : réseau A1, thème G1, police, lisibilité.")
            else:
                # Une exemption qui n'écarte plus rien est une dette qui dort : le fichier
                # est devenu conforme, la ligne du registre doit partir.
                warns.append(
                    "exemption déclarée SANS EFFET sur ce fichier — plus aucun contrôle "
                    "écarté : retirer sa ligne de EXEMPTIONS_DECLAREES (check_html.py).")
            f = gardes
        fails += f
        warns += w
        f, w = check_autonomie(html)
        fails += f
        warns += w
        f, w = check_theme_toggle(html)
        fails += f
        warns += w
        # S1 (TF-0445) : cohérence de tableau. Défaut de STRUCTURE — invisible à la relecture
        # humaine, invisible au rendu (la page se troue sans déborder), et pourtant le tableau
        # rend faux. Il a fallu qu'un humain le voie sur une capture pendant que les deux
        # oracles rendaient PASS.
        f, w = check_structure(construire(html))
        fails += f
        warns += w
        # A5 (TF-0896) : la feuille de style se PARSE. Un bloc qui ne rend presque aucune règle
        # rend la page NUE, et tous les autres oracles mesurent alors des symptômes sans lien
        # avec la cause — trois passes complètes perdues sur une page de 188 Ko, le 07/09.
        f, w = check_feuille_parsable(construire(html))
        fails += f
        warns += w
    if regles in ("tout", "L"):
        f, w = check_lisibilite(html, construire(html))
        # TF-0336 — même mécanique que pour la charte, et pour la même raison : ce qui est
        # écarté est NOMMÉ à chaque exécution, et une exemption devenue inutile s'accuse
        # elle-même. Un contrôle écarté en silence est un contrôle perdu.
        fam_l, motif_l = exemption_declaree(source, hors=(FAMILLE_L11_GABARIT, FAMILLE_L3_GABARIT))
        if fam_l:
            gardes = [x for x in f if not x.startswith(fam_l)]
            ecartes = len(f) - len(gardes)
            if ecartes:
                warns.append(
                    f"SKIP exemption déclarée ({ecartes} contrôle(s) L écarté(s)) — {motif_l}. "
                    "Tout le reste de la famille L est jugé.")
            else:
                warns.append(
                    "exemption L déclarée SANS EFFET sur ce fichier — plus aucun contrôle "
                    "écarté : retirer sa ligne de EXEMPTIONS_DECLAREES (check_html.py).")
            f = gardes
        # TF-1589 — sous la classe source-machine, ces mesures ne sont pas jouées : elles sont
        # retirées ici et nommées au périmètre de non-mesure (non_juge), jamais en silence.
        if classe == "source-machine":
            f = [x for x in f if not x.startswith(PREFIXES_HORS_SOURCE_MACHINE)]
            w = [x for x in w if not x.startswith(PREFIXES_HORS_SOURCE_MACHINE)]
        if classe_inconnue is not None:
            warns.append(
                f"classe d'artefact inconnue « {classe_inconnue[:40]} » déclarée par "
                "<meta name=\"classe-artefact\"> — ignorée, la page est jugée en "
                f"« {CLASSE_PAR_DEFAUT} ». Valeurs admises : {', '.join(CLASSES_ARTEFACT)} "
                "(lisibilite.md, classes d'artefact).")
        fails += f
        warns += w
        # L32 / L33 (TF-1147) : les identifiants SVG se jugent sur le TEXTE du document, pas sur
        # l'arbre — un `<circle>` non refermé fait dériver le parseur permissif, et se tromper de
        # `<svg>` porteur serait pire que se taire. Hors du champ des exemptions L : une pointe de
        # flèche absente n'est pas une question de gabarit.
        f, w = check_svg_identifiants(html)
        fails += f
        warns += w
    if regles in ("tout", "K"):
        # A-1 (30/11/2026) — les grappes de Modern Web Guidance : avertissements seuls, voir le bloc K plus haut.
        warns += check_modern_web_guidance(html, construire(html))
    return fails, warns


# TF-0366 (lot Produit-10 20260818a, 18/08) — un verdict archivé ne disait pas sous quel JEU DE
# RÈGLES il avait été rendu. Fait mesuré : la règle A3 (« `<meta charset>` déclaré au 2470e
# octet — la spécification exige les 1024 premiers ») met en échec un livrable DÉCLARÉ PASS le
# 14/08 et rejoué à l'identique le 18 : le fichier n'a pas changé, la règle est POSTÉRIEURE. Un
# journal d'oracles archivé (R-32) affirmait donc un PASS qui n'était plus vrai, et rien dans le
# journal ne permettait de le savoir sans tout rejouer.
#
# La version est DÉRIVÉE, jamais tenue à la main (loi 4) — et elle ne dérive pas du fichier
# entier : l'empreinte du source changerait à chaque virgule d'un commentaire, et tout journal
# paraîtrait périmé pour rien. Ce qui identifie un jeu de règles, c'est la LISTE DES RÈGLES
# qu'il émet. Ajouter A3 la change ; réécrire un commentaire ne la change pas.
_CODE_REGLE = re.compile(r"""["']((?:A\d|G\d|L\d{1,2}|S-G\d|V\d|RA-\d|K\d{1,2}[a-z]?)) """)


def jeu_de_regles(source_py=None) -> dict:
    """Identité du jeu de règles : les codes émis, et leur empreinte. Dérivée du code source.

    Le champ voyage dans la sortie JSON et se recopie au journal d'oracles (R-32). Un journal
    dont l'empreinte diffère de l'empreinte courante n'est pas faux — il est ANTÉRIEUR, et
    c'est tout ce qu'on veut pouvoir dire sans rejouer.
    """
    chemin = source_py or __file__
    with open(chemin, encoding="utf-8", errors="replace") as f:
        texte = f.read()
    codes = sorted({m.group(1) for m in _CODE_REGLE.finditer(texte)})
    empreinte = hashlib.sha256("|".join(codes).encode("utf-8")).hexdigest()[:12]
    return {"regles": codes, "nombre": len(codes), "empreinte": empreinte}


# ---------------------------------------------------------------------------
# PÉRIMÈTRE DE NON-MESURE — ce que ce contrôle NE regarde pas, dit à chaque exécution.
# ---------------------------------------------------------------------------
# TF-1148 (lot Produit-64 20260916a, retour RD-8) — UNE ÉTAPE OBLIGATOIRE QUI N'EXISTE PAS POUR
# QUI CONSOMME LE SOCLE DIRECTEMENT. `SKILL.md` écrit « la revue de lecture — OBLIGATOIRE avant
# toute livraison (TF-0422) », et le gabarit ajoute « aucune livraison sans REVUE.md, et
# run-oracles / l'orchestrateur le vérifient ». Un produit qui n'exécute pas run-oracles consomme
# le socle par ses trois scripts : AUCUN des trois ne demandait REVUE.md, et aucun ne le
# mentionnait dans sa sortie.
#
# CONSÉQUENCE MESURÉE : un indice livré le 15/09 avec trois verdicts verts — check_html.py PASS
# sur 40 règles, render_page.py PASS sur 6 largeurs, check_markdown.py --style PASS. Le
# destinataire humain a ouvert le fichier et relevé SEPT défauts, dont CINQ qu'une lecture de
# captures montre en une minute. La revue faite le 16/09 les a tous retrouvés, plus trois autres.
# Trois PASS se lisaient comme un travail fini.
#
# Le remède n'est pas d'exiger REVUE.md ici — ce script juge un fichier, il ne connaît pas le run
# qui l'entoure, et un contrôle qui accuserait un livrable de ne pas être accompagné se ferait
# éteindre. Il est de DIRE que l'étape existe et qu'elle n'a pas été jouée ici.
#
# Le bloc est PERMANENT : il sort sur un PASS comme sur un FAIL, en texte comme en JSON, au même
# format que celui de render_page.py (`  non jugé — …`, clé `non_juge`).
#
# TF-1141 (lot Produit-64 20260915b) — ET IL DIT LE RESTE DU PÉRIMÈTRE, pas seulement l'étape
# manquante. Fait mesuré le 15/09 : un livrable de 11 pages passe check_html.py (PASS, 40 règles,
# empreinte 695359b17ff5) et render_page.py (PASS, 6 largeurs). Le destinataire humain relève
# ensuite HUIT défauts, tous hors du champ des deux contrôles — la largeur UTILE d'une colonne
# par rapport à son contenu, la densité d'information d'un schéma et son étirement au-delà de sa
# taille naturelle, le SENS d'un libellé de navigation pour un lecteur neuf, l'APPARTENANCE d'un
# chapitre à son lecteur déclaré. Ce n'est pas une défaillance : c'est un périmètre. Le défaut
# est qu'il n'était publié nulle part.
#
# ASYMÉTRIE AGGRAVANTE, ET C'EST ELLE QUI A TROMPÉ. render_page.py publie son bloc non_juge à
# chaque exécution, et il est précis — il a déclaré lui-même, le même jour, que les familles
# d'image n'étaient pas jugées faute de capture. check_html.py rendait « Verdict : PASS » et un
# nombre de règles, SANS UNE LIGNE sur ce qu'il ne regarde pas. Quand l'un des deux oracles
# publie honnêtement ses limites, le silence de l'autre se lit comme une ABSENCE DE LIMITE, pas
# comme une absence de publication. Un verdict sans périmètre de non-mesure n'est pas complet.
#
# TF-1173 (lot Produit-64 20260916b, retour RD-9) — QUATRE ORACLES JUGENT CETTE MÊME PAGE, ET LE
# SOCLE NE LES NOMMAIT NULLE PART. `SKILL.md` prescrivait trois scripts et une revue de lecture ;
# `digit-ai-forge-design` fait vivre quatre oracles qui jugent le MÊME artefact, et aucune
# référence du socle ne les citait. Un producteur ne joue pas ce qu'il ne sait pas exister, et il
# croit sa chaîne complète parce qu'elle est écrite comme telle (loi transverse n° 1 : toute
# affordance est câblée ou n'existe pas).
#
# MESURE DU 16/09/2026 : sur un guide développeur que les trois scripts du socle déclaraient PASS,
# TROIS des quatre étaient rouges — `oracle-slop` 4 règles dures S1 (filets latéraux de 2, 3 et
# 4 px, marqueurs de page générée), `oracle-tokens` 59 écarts dont 3 bloquants T1 (couleurs en dur),
# `oracle-mobile` 1 bloquant M3 (barre fixe sans `env(safe-area-inset-*)`), `oracle-images` PASS.
# Aucun de ces défauts n'est visible aux trois scripts du socle : le filet de 3 px ne déborde pas,
# la couleur en dur contraste correctement, la barre fixe ne recouvre rien au rendu de bureau.
GABARIT_REVUE = "references/gabarit-revue-de-lecture.md"

# Instantané du 16/09/2026 (lot Produit-64 20260916b, RD-9) — FIGÉ À DESSEIN, sert seulement à
# `manques_du_renvoi_forge_design` pour vérifier que SKILL.md documente fidèlement CE cas-là.
# Depuis TF-1290, ce N'EST PLUS la source du renvoi publié par `renvoi_forge_design` ci-dessous :
# cette table-ci a quatre entrées parce que la mesure du 16/09 en portait quatre, pas parce que
# `digit-ai-forge-design` en porte quatre aujourd'hui.
ORACLES_FORGE_DESIGN = (
    ("oracle-slop", "S1–S10", "marqueurs de design généré"),
    ("oracle-tokens", "T1–T8", "traçabilité des jetons, parité des thèmes, contraste"),
    ("oracle-mobile", "M1–M8", "viewport, cibles tactiles, encoche, reflow, paysage"),
    ("oracle-images", "I1–I7", "alt, plafonds, zéro réseau, variantes réellement différentes"),
)
ORCHESTRATEUR_FORGE_DESIGN = "oracles/run-oracles-design.mjs"

# TF-1290 (22/09/2026, lot Produit-64 20260922a, RD-16) — LE PÉRIMÈTRE NE RÉCITE PLUS UN COMPTE.
# MESURÉ sur digit-ai-forge-design v1.17.2-51-gfa48dfc : le bloc ci-dessus (TF-1173) nommait
# QUATRE oracles fixes ; le lanceur de la forge (`run-oracles-design.mjs`) en joue jusqu'à NEUF
# selon la page, le dépôt en porte DIX-SEPT au total, et les deux inventaires ne se recoupaient
# que sur TROIS noms — l'un des SIX muets (`oracle-surcouche`, règle SC4) était ROUGE sur une
# page DÉJÀ LIVRÉE (indice 20260921e), vu seulement parce que la session suivante a joué le
# lanceur complet. Un périmètre qui ÉNUMÈRE devient faux dès que l'autre forge grandit ; il doit
# LIRE le dossier, jamais le recopier — même mécanique que `--familles` de render_page.py, qui
# lit SES PROPRES familles au lieu d'en tenir une copie. Dépôt frère = DONNÉE, JAMAIS EXÉCUTÉE
# (garde-fou du pilot) : ce qui suit WALK le dossier `oracles/` sur le disque, selon la MÊME règle
# de nommage que `oracles/decouvrir-oracles.mjs` de digit-ai-forge-design publie lui-même (contrat
# `digit-ai/decouverte-oracles@1`, CONTRAT-INTERFACE.md §3 du pilot) — jamais un `node` lancé sur
# son code.
_ECARTES_FORGE_DESIGN = frozenset((
    ".git", "node_modules", ".venv", "venv", "__pycache__", ".pytest_cache", ".ruff_cache",
    ".mypy_cache", ".oracles", "Old", "old", "fixtures", "vendor", "input",
))
_RE_ORACLE_JS = re.compile(r"^oracle-[\w-]+\.(?:mjs|cjs|js)$")
_RE_ORACLE_PY = re.compile(r"^oracle[-_]\w[\w-]*\.py$")


def _pistes_forge_design() -> list:
    """Les pistes pour trouver `digit-ai-forge-design`, même règle que `pistes_pilot` de
    `check_markdown.py` et que le marqueur `{forges}` de quality-oracles (`scripts/lib/forges.mjs`)."""
    pistes = []
    racine_env = os.environ.get("FORGE_ROOT")
    if racine_env:
        pistes.append(Path(racine_env) / "digit-ai-forge-design")
    # parents[5] : quatre crans au-dessus du dossier de CE script (scripts/ → skill → .claude →
    # dépôt de la forge → son parent), même piste que `pistes_pilot` côté `digit-ai-factory`.
    pistes.append(Path(__file__).resolve().parents[5] / "digit-ai-forge-design")
    pistes.append(Path("c:/dev") / "digit-ai-forge-design")
    pistes.append(Path.home() / ".digit-ai-forge" / "digit-ai-forge-design")
    return pistes


def _racine_forge_design():
    """Le dépôt de `digit-ai-forge-design`, ou `None` et le motif qui NOMME les pistes essayées."""
    essayees = []
    for p in _pistes_forge_design():
        essayees.append(str(p))
        if (p / "oracles").is_dir():
            return p, ""
    return None, ("dépôt `digit-ai-forge-design` INJOIGNABLE depuis ce poste — pistes essayées : "
                  + " · ".join(essayees) + ". Poser `FORGE_ROOT` ou cloner `digit-ai-forge-design` "
                    "à côté du dépôt de cette forge")


def _oracles_sur_disque(racine: Path) -> list:
    """Énumère les `oracle-*.mjs|cjs|js` et `oracle[-_]*.py` du dossier `oracles/` de `racine`,
    LUS SUR LE DISQUE (TF-1290) — jamais une liste recopiée. Dossiers écartés et règle de nommage
    identiques à `oracles/decouvrir-oracles.mjs` de digit-ai-forge-design."""
    trouves = []
    for courant, dossiers, fichiers in os.walk(racine / "oracles"):
        dossiers[:] = [d for d in dossiers if d not in _ECARTES_FORGE_DESIGN]
        for nom in fichiers:
            if _RE_ORACLE_JS.match(nom) or _RE_ORACLE_PY.match(nom):
                trouves.append(Path(nom).stem)
    return sorted(set(trouves))


def renvoi_forge_design(racine: Path = None) -> str:
    """La phrase de renvoi aux oracles de `digit-ai-forge-design` — LUE sur le disque à chaque
    appel depuis TF-1290 (22/09/2026), jamais un compte figé qui dérive de l'autre forge.

    `racine` surcharge la résolution automatique : sert au self-test (fixture à double sens,
    TF-1290) pour prouver que ce bloc LIT un faux dépôt au lieu de réciter une liste.
    """
    motif = ""
    if racine is None:
        racine, motif = _racine_forge_design()
    elif not (Path(racine) / "oracles").is_dir():
        motif = f"racine fournie sans dossier `oracles/` : {racine}"
        racine = None
    if racine is None:
        return ("LES ORACLES DE `digit-ai-forge-design` NE SONT PAS MESURÉS ICI — " + motif +
                 ". Aucune liste n'est supposée : un compte non lu ne doit jamais être affirmé "
                 "(TF-1290)")
    noms = _oracles_sur_disque(Path(racine))
    racine_posix = Path(racine).as_posix()
    if not noms:
        return (f"LE DOSSIER `{racine_posix}/oracles` NE PORTE AUCUN `oracle-*` LU ICI — vérifier "
                 "la piste avant d'y croire ; aucun verdict n'est supposé (TF-1290)")
    liste = " · ".join(noms)
    return (
        f"LES {len(noms)} ORACLES DE `digit-ai-forge-design` LUS SUR LE DISQUE "
        f"({racine_posix}/oracles) JUGENT CETTE MÊME PAGE ET N'ONT PAS ÉTÉ JOUÉS ICI (liste RELUE "
        f"à chaque appel, jamais figée — TF-1290) : {liste}. Les jouer, d'un coup : "
        f"`node {racine_posix}/{ORCHESTRATEUR_FORGE_DESIGN} <page.html>`, ou un par un : "
        f"`node {racine_posix}/oracles/<oracle>.mjs <page.html>`"
    )


def manques_du_renvoi_forge_design(texte: str) -> list:
    """Ce qui manque à un texte pour documenter le cas du 16/09/2026 (TF-1173) — sert au
    self-test pour vérifier que `SKILL.md` relate fidèlement CETTE mesure historique, jamais à
    juger le bloc dynamique de `renvoi_forge_design` (TF-1290, lui est lu sur le disque).
    """
    manques = [nom for nom, _, _ in ORACLES_FORGE_DESIGN if nom not in texte]
    if ORCHESTRATEUR_FORGE_DESIGN not in texte and "run-oracles-design" not in texte:
        manques.append("commande qui les joue")
    return manques


def non_juge(classe: str = CLASSE_PAR_DEFAUT, origine: str = "", feuilles=None) -> list:
    """Ce que check_html.py ne mesure pas — publié à chaque exécution, PASS ou FAIL.

    TF-1589 : sous la classe `source-machine`, les règles retirées s'y ajoutent, en tête.
    TF-2543 : sous la classe `page-servie`, les mesures du livrable autonome non applicables et les feuilles liées
    lues ou non (`feuilles` = (lues, non_lues) de `lire_feuilles_liees`) s'y ajoutent, en tête."""
    gabarit = Path(__file__).resolve().parent.parent / "references" / "gabarit-revue-de-lecture.md"
    ou = str(gabarit) if gabarit.is_file() else f"{GABARIT_REVUE} (INTROUVABLE depuis ce script)"
    classe_notes = []
    if classe == "source-machine":
        classe_notes = [
            f"CLASSE D'ARTEFACT source-machine ({origine or 'demandée'}) — la page est lue par "
            "une machine, pas parcourue par un humain (TF-1589). NE SONT PAS MESURÉES : L7 "
            "(chapeau .ch-apprend de chaque chapitre), L25 (sommaire au-delà de trois chapitres) "
            "et la partie de L30 (chapitre) qui exige un .contenu par chapitre. Restent jugés : tout le "
            "reste, dont la glose du jargon et le dénominateur de couverture (L30 (couverture)). Si un "
            "humain lit aussi cette page, la classe est fausse : la retirer"]
    if classe == "page-servie":
        lues, non_lues = feuilles or ([], [])
        classe_notes = [
            f"CLASSE D'ARTEFACT page-servie ({origine or 'demandée'}) — la page est servie avec ses fichiers, pas remise seule "
            "(TF-2543). NE S'APPLIQUENT PAS : les mesures du livrable autonome, A2 « favicon non embarqué » (un lien suffit, "
            "le favicon reste exigé), « @media print absent » (une feuille d'impression, si elle existe, vit dans une feuille "
            "liée), et « :root absent » quand une feuille liée n'a pas pu être lue. Restent jugés : tout le reste, A4 et L25 compris. "
            "Si cette page voyage seule, la classe est fausse : la retirer",
            "FEUILLES LIÉES LUES (leur CSS est jugé comme s'il était en ligne) : "
            + (", ".join(lues) if lues else "aucune")
            + (" — NON LUES, donc non jugées : " + " ; ".join(f"{h or '(href vide)'} ({m})" for h, m in non_lues) if non_lues else "")]
    return classe_notes + [
        "LA REVUE DE LECTURE N'A PAS ÉTÉ JOUÉE ICI. Elle est OBLIGATOIRE avant toute livraison "
        "(TF-0422) et ce script ne la remplace pas : il lit un fichier, elle regarde des "
        "captures comme le fait le destinataire. Sur le cas fondateur, trois oracles verts et "
        "SEPT défauts relevés à l'ouverture, dont cinq visibles en une minute sur des captures. "
        f"Produire la matière (`render_page.py <page> --sections \"…\"`) et consigner chaque "
        f"constat dans REVUE.md, au gabarit : {ou}",
        "LA LARGEUR UTILE d'une colonne par rapport à son CONTENU n'est pas jugée. Ce script lit "
        "les largeurs DÉCLARÉES dans la feuille, jamais le rapport entre la place prise et la "
        "place offerte : une prose à 840 px dans une colonne de 1 144 passe ici (mesure du "
        "15/09/2026). `render_page.py` en mesure une part (L2, V18) ; le reste se voit sur "
        "capture, et nulle part ailleurs",
        "LA DENSITÉ ET LA PROPORTION D'UNE FIGURE ne sont pas jugées : un schéma trop dense pour "
        "être lu, ou étiré au-delà de sa taille naturelle, reste du balisage valide",
        "LE SENS D'UN LIBELLÉ pour un lecteur neuf n'est pas jugé. L6 et L30 (chapitre) exigent qu'une "
        "annonce EXISTE et fasse une longueur minimale — jamais qu'elle veuille dire quelque "
        "chose. Un intitulé de navigation juste et incompréhensible passe",
        "L'ADÉQUATION DU CONTENU À SON LECTEUR DÉCLARÉ n'est pas jugée : qu'un chapitre "
        "appartienne au public que la page annonce est un jugement, pas une mesure",
        # A-1 (30/11/2026) — les bornes des grappes K de Modern Web Guidance, publiées.
        "LES GRAPPES K DE MODERN WEB GUIDANCE ne sont jouées qu'en partie, et en avertissement : K2, "
        "K4a à K4c, K5a et K5b, K6a et K6b, K7, K8, K12, K13a et K13b, K18, d'après la feuille et le "
        "balisage, sans cascade ni spécificité (un sélecteur à pseudo-classe ou à combinateur `+` `~` "
        "n'est pas lu). NE SONT PAS JUGÉS ICI : le contraste non textuel (K1) et les cibles tactiles "
        "(K3), qui se mesurent au rendu ; l'espacement réel du texte (K5) ; `content-visibility` (K11) ; "
        "les règles écrites sans contrôle (K9, K10, K14, K15, K16 : `references/bonnes-pratiques.md`) ; "
        "un `main` ou un `nav` créé par script, un champ ou un bloc de code ajouté après le chargement. "
        "Les seuils de K13b (douze formes) et de K18 (quarante caractères) sont des propositions",
        # TF-1884 (19/10/2026) — ce que A3 ne regarde pas dans `lang`, publié.
        "LA LANGUE DÉCLARÉE est jugée BIEN FORMÉE (BCP 47), jamais contre le registre IANA ni "
        "contre la langue réelle du texte : un `lang=\"es\"` posé sur une page rédigée en français "
        "passe ici, et une sous-étiquette inventée mais bien formée aussi",
        # TF-1742 / TF-1763 (15/10/2026) — les trous que L38 et L3 bis laissent, publiés.
        "L'EXHAUSTIVITÉ D'UN LISTING n'est jugée qu'en partie : L38 voit une ligne qui renvoie, par "
        "une ancre, vers une section qui reprend son objet et le complète. Un objet du sujet ABSENT "
        "du listing, et un complément écrit dans un autre chapitre SANS lien depuis la ligne, "
        "passent ici : la revue de lecture compare le listing au reste de la page",
        # TF-1857 (18/10/2026) — ce que L39 ne voit pas, publié.
        "LES GRAPHIQUES ET LES CHIFFRES CLÉS HORS COMPOSANT ne sont jugés qu'en partie : L39 voit un "
        "<svg> dont au moins quatre <rect> forment une série de barres (même épaisseur, pas régulier, "
        "même arête, longueurs variables ; `translate()` seul est cumulé) et une rangée d'au moins "
        "trois blocs portant une classe de chiffre clé sans la structure du composant. Passent ici : "
        "des barres en <div> ou en <path>, un graphique en <canvas> ou par bibliothèque (ECharts, "
        "Chart.js), une courbe ou une aire (aucun composant du socle ne les couvre), un SVG sous "
        "`scale` ou `rotate`, et une rangée de chiffres clés dont les blocs portent un autre nom de "
        "classe que ceux de la liste (kpi, tuile, chiffre, indicateur, metric…). La revue de lecture "
        "compare la page aux composants du socle",
        # TF-2813 (06/12/2026) — ce que L40 ne voit pas, publié.
        "LE BUDGET DE MOTS n'est jugé que sur déclaration : L40 compte les mots lus dans chaque <section> d'une page qui "
        "porte `data-budget-mots` (ou `data-budget-mots-total`), hors table, pre, nav, svg et sous-sections. Une page "
        "qui ne déclare rien n'est pas jugée, un texte hors de toute <section> n'est compté que dans le total, et la "
        "pertinence du budget (250 mots par défaut, 90e centile des documents types du pilot) reste à la revue de lecture",
        # TF-3220 (14/12/2026) — ce que L42 ne voit pas, publié.
        "UN LIEN QUI CHANGE D'ONGLET n'est accusé (L42) que si l'onglet qui le porte a un élément de même suffixe "
        "d'identifiant (`p1-g19`, `p2-g19`) : le préfixe d'un onglet est une convention de la page, que `tabs.js` ne pose pas, "
        "et L42 ne le reconnaît qu'à une tête partagée par deux identifiants de l'onglet. Le porteur d'un lien dans une ligne "
        "de tableau est INFÉRÉ par sa première cellule (code ou libellé d'un seul onglet) ; une ligne qui ne le nomme pas, ou "
        "qui en nomme deux, laisse décider le panneau qui la contient. Un renvoi voulu vers l'autre parcours que le lien ne "
        "nomme pas (ni texte, ni title, ni aria-label) est accusé : la revue de lecture le juge",
        # TF-3236 (15/12/2026) — ce que L16 et L17 ne comparent pas entre deux déclarations `!important`.
        "LA RÈGLE D'IMPRESSION QUI RÉAFFICHE un panneau d'onglet ou une ligne de détail doit porter `!important` sous la "
        "garde de L23 (L16, L17) ; entre deux déclarations `!important`, la plus spécifique l'emporte puis la dernière "
        "écrite, et le contrôle ne compare ni l'une ni l'autre : une règle `!important` moins spécifique que la garde, ou "
        "aussi spécifique et écrite avant elle, perd encore. La forme prescrite (`[role=\"tabpanel\"][hidden]`, "
        "`tr[data-detail][hidden]`) bat toujours la garde",
        # TF-3246 (15/12/2026) — ce que L43 ne voit pas, publié.
        "UNE LISTE EN ACCORDÉON RENDUE EN GRILLE n'est accusée (L43) que si la FEUILLE place côte à côte au moins trois "
        "repliables enfants directs d'un même conteneur (grille de deux pistes ou plus, boîte flexible en ligne, "
        "multi-colonne), lue hors `@media print` et hors requête de largeur maximale, sans spécificité. La largeur des "
        "enfants n'est pas lue : une boîte flexible dont chaque enfant prend toute la ligne est accusée à tort. Passent "
        "ici : une grille posée par un sélecteur à pseudo-classe ou à combinateur de fratrie, ou par un script, des cartes "
        "repliables qui ne sont pas les enfants directs du conteneur de la grille, et un `details` dans une carte qui "
        "porte aussi d'autres contenus visibles. La capture le montre, la revue de lecture le juge",
        "UNE INFOBULLE QUI PARAPHRASE n'est pas jugée. L3 bis voit la redite exacte de la cible et "
        "de son voisinage, la recopie d'une cible de lien ou d'une légende, et, ligne par ligne, "
        "la recopie du texte de SON groupe SVG ou de SA ligne de tableau, préfixe de code retiré "
        "(TF-1763). L'inclusion dans un texte plus large que le groupe ou la ligne (le parent, la "
        "section), et la même phrase dite autrement, relèvent de la revue de lecture",
        "LE RENDU N'EST PAS JUGÉ ICI. Débordements, contrastes, chevauchements, croisements et "
        "images relèvent de `render_page.py`, qui publie son propre périmètre de non-mesure. Un "
        "PASS de ce seul script ne dit rien de ce que le lecteur voit",
        renvoi_forge_design(),
        # TF-1174 (lot Produit-64 20260916b, RD-10) — LA GRANDEUR CORRÉLÉE PRISE POUR L'INVARIANT.
        "LA COMPLÉTUDE N'EST PAS JUGÉE ICI : que la page rendue porte ce que sa SOURCE dit n'est "
        "mesuré par aucune règle de ce script, ni par aucun des six oracles de forme. Mesure du "
        "16/09/2026 : une page ayant perdu les trois quarts de son texte (11 996 → ~3 000 mots "
        "visibles, neuf encadrés tombés à zéro) restait PARFAITEMENT CONFORME — ni débordement, "
        "ni contraste faible, ni couleur en dur. Le compter : "
        "`python scripts/check_completude.py <page.html> --source <source.md>`",
    ]


# ---------------------------------------------------------------------------
# TF-1624 (RA-5, 13/10/2026) — LE STYLE DU TEXTE VISIBLE D'UNE PAGE.
# Retour humain : « Le terme "Ce que" ne devait plus être utilisé » — 20 tournures dans le texte
# d'une page HTML. La famille `annonce-nominalisee` (EC-8 d'oracle-ecriture, pilot) existait
# depuis le 16/09 ; elle ne jugeait que les `.md`, et la page passait. Le texte VISIBLE de la page
# est ramené à un Markdown de lecture — titres en `#`, en-têtes de tableau en ligne d'en-tête,
# blocs en paragraphes, code et zones citées (data-cite) exclus — puis jugé par l'oracle d'écriture
# du pilot, par le même chemin que `check_markdown.py --style`. Ses constats entrent ici en
# AVERTISSEMENT (règle neuve opposable à tous les produits). Les numéros de ligne cités sont ceux
# du texte extrait, pas du source HTML.
# ---------------------------------------------------------------------------
BLOCS_STYLE = ("p", "li", "dd", "dt", "blockquote", "figcaption", "caption", "summary")


def texte_visible_markdown(a: Arbre) -> str:
    lignes: list[str] = []

    def exclu(n) -> bool:
        return n.tag in ("script", "style", "template", "noscript", "head", "svg") \
            or n.tag in BALISES_CITATION or "data-cite" in n.attrs or "hidden" in n.attrs \
            and n.att("role") != "tabpanel"

    def visiter(n):
        if exclu(n):
            return
        if re.fullmatch(r"h[1-6]", n.tag):
            t = n.texte_propre()
            if t:
                lignes.extend(["#" * int(n.tag[1]) + " " + t, ""])
            return
        if n.tag == "table":
            rangs = [r for r in n.descendants() if r.tag == "tr"]
            for i, r in enumerate(rangs):
                cellules = [c.texte_propre().replace("|", "/") for c in r.enfants
                            if not isinstance(c, str) and c.tag in ("td", "th")]
                if not cellules:
                    continue
                lignes.append("| " + " | ".join(cellules) + " |")
                if i == 0:
                    lignes.append("|" + "---|" * len(cellules))
            lignes.append("")
            return
        if n.tag in BLOCS_STYLE and not any(x.tag in BLOCS_STYLE or re.fullmatch(r"h[1-6]", x.tag)
                                            for x in n.descendants()):
            t = n.texte_propre()
            if t:
                lignes.extend([t, ""])
            return
        for e in n.enfants:
            if not isinstance(e, str):
                visiter(e)

    visiter(a.racine)
    return "\n".join(lignes)


def juger_style_html(html: str) -> list:
    """Avertissements de l'oracle d'écriture du pilot sur le texte visible de la page."""
    # TF-1717 (lot Produit-83 20261014a, RA-1) — chargé PAR SON CHEMIN, à côté de ce script. Un
    # `import` nu dépend du chemin de recherche de Python : sous `python -I` (mode isolé), le dossier
    # du script n'y est plus, et l'oracle d'écriture ne tournait pas, sur un PASS.
    try:
        import importlib.util
        source = Path(__file__).resolve().parent / "check_markdown.py"
        spec = importlib.util.spec_from_file_location("check_markdown", source)
        if spec is None or spec.loader is None:
            raise ImportError(f"{source} introuvable")
        module = sys.modules.get("check_markdown")
        if module is None or Path(getattr(module, "__file__", "") or "").resolve() != source:
            module = importlib.util.module_from_spec(spec)
            sys.modules["check_markdown"] = module
            spec.loader.exec_module(module)
        juger_style = module.juger_style         # même dossier : même résolution du pilot
    except Exception as e:                       # noqa: BLE001
        return [f"EC (texte rendu, avertissement) style NON JOUÉ : check_markdown illisible ({e})"]
    arbre = construire(html)
    md = texte_visible_markdown(arbre)
    if len(md.split()) < 20:
        return []
    # TF-2816 (factory-digit-ai-fr, 14/11/2026) — UN TITRE IMPOSE PAR UN CONTRAT SE DECLARE AUSSI DANS LA PAGE. Le Markdown source d'une
    # page de site porte `titres_imposes:` et `titres_imposes_par:` en en-tete (TF-1974) ; le texte visible ramene ici n'a pas d'en-tete,
    # et EC-8 refusait un titre que le Markdown source admettait. La page porte les deux champs dans `<meta name="titres-imposes"
    # content="titre | titre">` et `<meta name="titres-imposes-par" content="le contrat">` ; le second reste exige, comme dans le source.
    metas = {(n.att("name") or "").strip().lower(): (n.att("content") or "").strip()
             for n in arbre.racine.descendants() if n.tag == "meta"}
    imposes, par = metas.get("titres-imposes", ""), metas.get("titres-imposes-par", "")
    if imposes and par:
        md = "---\ntitres_imposes: " + " ".join(imposes.split()) + "\ntitres_imposes_par: " + " ".join(par.split()) + "\n---\n\n" + md
    import tempfile
    d = tempfile.mkdtemp(prefix="style-html-")
    try:
        cible = Path(d) / "texte-visible.md"
        cible.write_text(md, encoding="utf-8")
        st = juger_style(cible)
    finally:
        shutil.rmtree(d, ignore_errors=True)
    if st.get("verdict") in ("SKIP", "ERREUR") and st.get("motif"):
        return [f"EC (texte rendu, avertissement) style NON JOUÉ : {st['motif']}"]
    # Seuls les constats BLOQUANTS de l'oracle d'écriture remontent : ses avertissements et ses
    # « non jugé » (en-tête Markdown absent, lexique introuvable, texte trop court) parlent d'un
    # document Markdown que la page n'est pas, et feraient trois lignes de bruit par page.
    return [f"{x} — texte visible de la page (avertissement, TF-1624)" for x in st.get("fails", [])]


def main():
    ap = argparse.ArgumentParser(description="Conformité HTML au socle Digit-AI.")
    ap.add_argument("path", nargs="?", help="Chemin du fichier HTML (sinon échantillon).")
    ap.add_argument("--output", choices=["text", "json"], default="text")
    ap.add_argument("--regles", choices=["tout", "charte", "L", "K"], default="tout",
                    help="famille de contrôles (défaut : tout) ; K : les grappes de Modern Web Guidance, "
                         "avertissements seuls (ATTRIBUTION.md)")
    ap.add_argument("--version-regles", action="store_true", dest="version_regles",
                    help="imprimer l'identité du jeu de règles (codes + empreinte) et sortir — "
                         "TF-0366 : c'est ce que R-32 recopie au journal pour qu'un verdict "
                         "archivé dise sous quelles règles il a été rendu")
    ap.add_argument("--sans-style", action="store_true", dest="sans_style",
                    help="ne pas jouer l'oracle d'écriture du pilot sur le texte visible "
                         "(TF-1624 ; joué par défaut, en avertissement)")
    ap.add_argument("--classe", choices=list(CLASSES_ARTEFACT), default=None,
                    help="classe d'artefact (défaut : page-lue, ou celle que la page déclare par "
                         "<meta name=\"classe-artefact\">). source-machine : page lue par une "
                         "machine — L7, L25 et le .contenu de L30 (chapitre) ne sont pas mesurés (TF-1589). "
                         "page-servie : page rendue par un serveur avec ses fichiers — les feuilles liées sont lues, "
                         "et les mesures du livrable autonome (favicon embarqué, :root en ligne, @media print) "
                         "ne s'appliquent pas, dites au verdict (TF-2543)")
    ap.add_argument("--racine-servie", default=None, dest="racine_servie", metavar="DOSSIER",
                    help="classe page-servie : le dossier que le serveur expose à la racine « / » — résout les "
                         "feuilles liées à chemin absolu (/static/app.css) ; un chemin relatif se résout depuis "
                         "le dossier de la page (TF-2543)")
    args = ap.parse_args()
    if args.version_regles:
        print(json.dumps(jeu_de_regles(), ensure_ascii=False))
        raise SystemExit(0)

    if args.path:
        try:
            with open(args.path, encoding="utf-8") as f:
                html = f.read()
        except OSError as e:
            print(f"Erreur lecture : {e}", file=sys.stderr)
            sys.exit(2)
        source = args.path
    else:
        html, source = SAMPLE, "(échantillon intégré)"

    classe, origine, _ = classe_artefact(html, args.classe)
    fails, warns = check(html, args.regles, source=args.path, classe=classe, racine_servie=args.racine_servie)
    feuilles = None
    if classe == "page-servie":
        _, lues, non_lues = lire_feuilles_liees(html, args.path, args.racine_servie)
        feuilles = (lues, non_lues)
    if args.path and not args.sans_style and args.regles != "charte":
        warns = warns + juger_style_html(html)
    verdict = "PASS" if not fails else "FAIL"

    if args.output == "json":
        print(json.dumps(
            {"source": source, "regles": args.regles, "classe": classe, "verdict": verdict,
             "version_regles": jeu_de_regles(), "fails": fails, "warns": warns,
             "non_juge": non_juge(classe, origine, feuilles)},
            ensure_ascii=False, indent=2))
    else:
        print(f"Source  : {source}")
        print(f"Règles  : {args.regles}")
        print(f"Classe  : {classe} ({origine})")
        jeu = jeu_de_regles()
        print(f"Verdict : {verdict}")
        print(f"Règles  : {jeu['nombre']} règles, empreinte {jeu['empreinte']} "
              f"(à recopier au journal R-32 — un journal d'une autre empreinte est ANTÉRIEUR)")
        if fails:
            print("\nÉchecs bloquants :")
            for x in fails:
                print(f"  x {x}")
        if warns:
            print("\nAvertissements :")
            for x in warns:
                print(f"  ! {x}")
        if not fails and not warns:
            print("\nAucun problème détecté.")
        # Le périmètre de non-mesure sort TOUJOURS, et il sort en dernier : c'est là que le
        # lecteur s'arrête. Un « aucun problème détecté » sans lui se lit comme un travail fini.
        print("\nPérimètre de NON-MESURE (ce verdict ne dit rien de ceci) :")
        for note in non_juge(classe, origine, feuilles):
            print(f"  non jugé — {note}")

    sys.exit(0 if not fails else 1)


if __name__ == "__main__":
    main()
