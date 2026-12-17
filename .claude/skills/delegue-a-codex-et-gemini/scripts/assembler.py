#!/usr/bin/env python3
"""assembler.py — assemble les tranches transcrites en un transcript Markdown horodaté, la réunion identifiée en tête (TF-3184).

Usage : python -I assembler.py --travail <dossier> --transcript <sortie.md> [--reunion <reunion.json>]
        python -I assembler.py --travail <dossier> --verifier-contextes [--ignorer 2,5] [--reunion <reunion.json>]
Lit : <travail>/reunion.json (identification écrite par transcrire-reunion.mjs : titre, date, debut, participants, source,
      contexte ; --reunion en désigne un autre, que la chaîne écrit AVANT la garde et ne promeut qu'après), <travail>/index.json
      (découpe de decouper.py) et, par tranche, tNN/contexte.txt et tNN/transcript.json
      ({"tours":[{"t","locuteur","texte"}]}, écrit par le geste transcrire).

Garde des contextes. Chaque tranche transcrite (au moins un tour valide) porte dans son dossier le contexte de la réunion, à
l'identique (fins de ligne et espaces de bord exceptés). Une tranche au contexte absent ou différent refuse l'assemblage :
code 1, les tranches nommées avec leur cause et l'empreinte courte du contexte qu'elles portent (jamais le contexte), RIEN
n'est écrit. Le fait : le 10/12/2026, chez un produit, 9 tranches sur 23 sont parties avec le contexte d'un autre client,
resté écrit en dur dans un lanceur recopié, et rien ne l'a arrêté.
--verifier-contextes joue la seule garde, sans rien écrire ; --ignorer exclut des tranches (celles qui vont être refaites).

Horodatages (interface 8 de la campagne trio-1.13, T11) : un repère admis est `M:SS`, `MM:SS` ou `H:MM:SS`, avec une fraction
facultative `.mmm` ou `,mmm` ignorée, ou une plage `a-b` ou `a–b` dont seul le début compte ; toute autre forme est illisible
(« 05:10.500 » vaut 5 min 10 s, jamais 5 h 18 min). Un tour VALIDE porte un `texte` et un `locuteur` non vides après rognage ; seuls
les tours valides sont assemblés, les autres sont comptés (`tours_ecartes`). Chaque repère est décalé du début de sa tranche ; une
tranche dont le dernier repère dépasse sa durée est recalée linéairement (dérive mesurée du geste transcrire : 21:57 pour 18:45
d'audio, le 05/12/2026), mais jamais sur un repère illisible ou supérieur à 3 fois la durée de la tranche : celui-là est écarté et
compté (`reperes_ecartes`), le tour qui le porte garde la place du tour précédent. Une tranche sans transcript lisible, ou sans tour
valide, est dite « non transcrite » à sa place.
Chevauchement (T24, V24) : quand decouper.py a recouvert la fin d'une tranche par le début de la suivante (`recouvrement_s` de l'index),
un tour de la zone recouverte n'est retiré que si la tranche voisine porte un tour ÉQUIVALENT : un repère absolu à 5 s au plus et un texte
proche (rapport de ressemblance d'au moins 0,8 après réduction aux mots, sans accent, casse ni ponctuation). Un couple de tours équivalents
est gardé UNE fois, celui qui est le plus loin de la coupe de sa propre tranche (à égalité, celui de la première tranche) ; l'autre est retiré
et compté (`tours_chevauchement`). Une tranche voisine manquante ne retire rien, un tour sans équivalent est toujours gardé, et un tour à
repère illisible n'est jamais retiré comme chevauchement (il ne sert pas non plus d'équivalent). Avant V24, la moitié de la zone était une
arête : un tour de chaque côté était retiré même sans voisine (2 versions d'une réplique à 94 s et 96 s autour d'une coupure à 95 s étaient
toutes deux retirées).
Dossier d'une tranche (V28) : `tNN`, ou `tNN.acquis` quand une coupure de la bascule d'un nouvel essai a laissé `tNN` absent (voir
transcrire-reunion.mjs) : l'ancien essai, entier.
Non jugé : la fidélité du texte au son (voir mesurer-fidelite.mjs).
Sortie : JSON {verdict PASS|PARTIEL|FAIL|REFUS, transcript, tours, mots, tranches, recalees, manquantes, tours_ecartes, reperes_ecartes,
        tours_chevauchement, contexte_empreinte, tranches_divergentes, motif}.
Exit : 0 transcript écrit, toutes les tranches transcrites, aucun tour ni repère écarté · 4 transcript écrit, une tranche au moins
       non transcrite, ou un tour ou un repère écarté · 1 refus de la garde des contextes, rien n'est écrit · 2 usage (argument,
       reunion.json ou index.json absent ou illisible).
"""
import argparse
import datetime
import difflib
import hashlib
import json
import pathlib
import re
import sys
import unicodedata


def sortir(verdict, corps, code):
    print(json.dumps({"verdict": verdict, **corps}))
    sys.exit(code)


def lire_json(f):
    try:
        return json.loads(f.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return None


def normaliser(texte):
    return texte.replace("\r\n", "\n").strip()


# V24 : deux tours de deux tranches voisines sont équivalents (le même propos entendu deux fois) quand leurs repères absolus sont à 5 s au plus
# l'un de l'autre et que leurs textes se ressemblent à 0,8 au moins. Le seuil des repères couvre la dérive de deux transcriptions du même son ;
# le seuil du texte est celui d'un propos redit à une ponctuation ou un mot près. Dans le doute, un tour est gardé : un doublon se voit, un tour perdu non.
REPERE_PROCHE_S = 5.0
TEXTE_PROCHE = 0.8

# Interface 8 (campagne trio-1.13, T11) : `M:SS`, `MM:SS` (minutes sur 1 ou 2 chiffres, secondes 00-59) ou `H:MM:SS`, fraction
# facultative `.mmm` ou `,mmm` ignorée. Une plage sépare ses deux repères par un tiret ou un demi-cadratin (visible, écrit en clair).
REPERE = re.compile(r"(?:([0-9]{1,2}):([0-5][0-9]):([0-5][0-9])|([0-9]{1,2}):([0-5][0-9]))(?:[.,][0-9]{3})?")
SEPARATEUR_PLAGE = re.compile(r"\s*[-–]\s*")


def secondes(t):
    """Le début d'un repère en secondes, ou None quand la forme est illisible : seules les formes de l'interface 8 sont lues
    (`M:SS`, `MM:SS`, `H:MM:SS`, fraction ignorée, plage `a-b` ou `a–b` dont seul le début compte)."""
    if not isinstance(t, str):
        return None
    morceaux = SEPARATEUR_PLAGE.split(t.strip())
    if len(morceaux) > 2:
        return None
    lus = [REPERE.fullmatch(m) for m in morceaux]
    if not all(lus):
        return None
    m = lus[0]
    if m.group(1) is not None:
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3))
    return int(m.group(4)) * 60 + int(m.group(5))


def hms(s):
    s = int(round(s))
    return f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d}"


def tour_valide(t):
    """Un tour valide (interface 8) : un dictionnaire dont `texte` et `locuteur` sont des chaînes non vides après rognage."""
    return (isinstance(t, dict) and isinstance(t.get("texte"), str) and " ".join(t["texte"].split()) != ""
            and isinstance(t.get("locuteur"), str) and " ".join(t["locuteur"].split()) != "")


def dossier_de_tranche(travail, nom):
    """V28 : le dossier actif d'une tranche. C'est `tNN`. La bascule d'un nouvel essai met l'ancien de côté (`tNN.acquis`) puis renomme le
    nouveau en `tNN` : une coupure entre les deux renommages laisse `tNN` absent et l'ancien essai entier dans `tNN.acquis`, que l'on lit
    alors (jamais un mélange de l'ancien et du nouveau)."""
    d = travail / nom
    if not d.exists() and (travail / f"{nom}.acquis").is_dir():
        return travail / f"{nom}.acquis"
    return d


def lire_tours(dossier):
    """(tours valides, nombre de tours écartés) d'une tranche ; (liste vide, 0) quand le transcript est absent ou illisible."""
    j = lire_json(dossier / "transcript.json")
    tours = j.get("tours") if isinstance(j, dict) else None
    if not isinstance(tours, list):
        return [], 0
    valides = [t for t in tours if tour_valide(t)]
    return valides, len(tours) - len(valides)


def tours_de(dossier):
    return lire_tours(dossier)[0]


def empreinte_contexte(texte):
    """L'empreinte courte d'un contexte normalisé (T27) : les sorties disent laquelle, jamais le texte du contexte. Le même calcul
    que transcrire-reunion.mjs (sha256 du texte normalisé en UTF-8, 12 premiers caractères hexadécimaux)."""
    return hashlib.sha256(normaliser(str(texte or "")).encode("utf-8")).hexdigest()[:12]


def verifier_contextes(travail, reunion, index, ignorer):
    """Les tranches transcrites dont le contexte n'est pas celui de la réunion : [(tranche, dossier, cause, extrait)]."""
    attendu = normaliser(str(reunion.get("contexte") or ""))
    verifiees, divergentes = 0, []
    for t in index["tranches"]:
        d = dossier_de_tranche(travail, t["dossier"])
        if t["tranche"] in ignorer or not tours_de(d):
            continue   # tranche à refaire, ou non transcrite : rien d'elle n'entre au transcript
        verifiees += 1
        f = d / "contexte.txt"
        if not f.is_file():
            divergentes.append({"tranche": t["tranche"], "dossier": t["dossier"], "cause": "contexte absent"})
            continue
        porte = normaliser(f.read_text(encoding="utf-8-sig"))
        if porte != attendu:
            # T27 : le contexte d'une autre réunion est un contenu client ; la sortie n'en porte que l'empreinte courte.
            divergentes.append({"tranche": t["tranche"], "dossier": t["dossier"], "cause": "contexte différent", "empreinte": empreinte_contexte(porte)})
            continue
        # T24 : la provenance du transcript dit aussi sous quel contexte il a été produit ; si elle en dit un autre que celui de la
        # réunion, la garde refuse de même (le contexte.txt seul ne suffit pas à le prouver).
        prov = lire_json(d / "provenance.json")
        vu = prov.get("contexte_empreinte") if isinstance(prov, dict) else None
        if isinstance(vu, str) and vu != hashlib.sha256(attendu.encode("utf-8")).hexdigest():
            divergentes.append({"tranche": t["tranche"], "dossier": t["dossier"], "cause": "contexte différent (provenance)", "empreinte": vu[:12]})
    return verifiees, divergentes


def motif_refus(divergentes, verifiees):
    noms = ", ".join(f"{d['dossier']} ({d['cause']})" for d in divergentes)
    numeros = ",".join(str(d["tranche"]) for d in divergentes)
    return (f"contextes divergents : {len(divergentes)} tranche(s) transcrite(s) sur {verifiees} ne portent pas le contexte de la "
            f"réunion : {noms}. Rien n'est écrit. Remède : retranscrire ces tranches sous le contexte de la réunion "
            f"(transcrire-reunion.mjs avec les mêmes arguments et --refaire-tranches {numeros}), ou relancer avec le contexte "
            f"qu'elles portent si c'est lui le bon. TF-3184 : le 10/12/2026, 9 tranches sur 23 sont parties avec le contexte d'un "
            f"autre client.")


def q(texte):
    """Une valeur d'en-tête YAML : une chaîne JSON est une chaîne YAML entre guillemets valide."""
    return json.dumps(str(texte), ensure_ascii=False)


def forme(texte):
    """V24 : le texte d'un tour réduit à ses mots, pour le comparer : sans casse, sans accent, sans ponctuation."""
    sans_accent = "".join(c for c in unicodedata.normalize("NFD", texte.lower()) if not unicodedata.combining(c))
    return " ".join(re.sub(r"[\W_]+", " ", sans_accent).split())


# T24 (revue 20261217a) : « Nous validons le budget » et « Nous ne validons pas le budget » se ressemblent à 0,94 ; « 5 000 euros » et « 50 000 euros »
# à 0,99. Deux répliques qui se contredisent par une négation ou un nombre ne sont jamais le même propos entendu deux fois : les deux sont gardées.
# Une négation est cherchée sur les mots de `forme` (sans accent, sans ponctuation : « n'est » devient « n est ») ; « plus » et « personne » n'y sont pas,
# ils s'écrivent aussi sans négation. Les nombres sont les chiffres et les mots de nombre, les groupes de milliers (« 5 000 ») recollés ; « un » et « une »
# n'y sont pas, ce sont aussi des articles. Dans le doute, les deux sont gardées : « 17 mai » contre « dix sept mai » garde les deux, un doublon se voit.
MOTS_NEGATION = frozenset("ne n pas non jamais aucun aucune rien ni sans nul nulle".split())
MOTS_NOMBRE = frozenset("zero deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt vingts trente quarante "
                        "cinquante soixante cent cents mille million millions milliard milliards virgule".split())


def contradiction(forme_a, forme_b):
    """T24 : vrai quand une négation est dite d'un côté seulement, ou quand les nombres des deux textes diffèrent."""
    mots_a, mots_b = forme_a.split(), forme_b.split()
    if bool(MOTS_NEGATION.intersection(mots_a)) != bool(MOTS_NEGATION.intersection(mots_b)):
        return True

    def nombres(forme_texte):
        recolle = re.sub(r"(?<=[0-9]) (?=[0-9]{3}(?![0-9]))", "", forme_texte)
        return sorted(m for m in recolle.split() if m in MOTS_NOMBRE or re.search(r"[0-9]", m))
    return nombres(forme_a) != nombres(forme_b)


def equivalents(a, b):
    """V24 : deux tours (de deux tranches voisines) sont équivalents quand leurs repères absolus sont à REPERE_PROCHE_S au plus l'un de l'autre
    et que leurs textes ont un rapport de ressemblance d'au moins TEXTE_PROCHE. Rend ce rapport (1.0 pour deux textes identiques), ou None.
    T24 (revue 20261217a) : deux textes qui se contredisent par une négation ou un nombre ne sont jamais équivalents."""
    if abs(a["instant"] - b["instant"]) > REPERE_PROCHE_S or not a["forme"] or not b["forme"]:
        return None
    if a["forme"] != b["forme"] and contradiction(a["forme"], b["forme"]):
        return None
    rapport = 1.0 if a["forme"] == b["forme"] else difflib.SequenceMatcher(None, a["forme"], b["forme"], autojunk=False).ratio()
    return rapport if rapport >= TEXTE_PROCHE else None


def retirer_chevauchement(lues):
    """V24 : marque `retire` les tours de la zone recouverte que la tranche voisine porte aussi. Pour chaque couple de tranches voisines dont la
    seconde recouvre la première (`recouvrement_s` > 0), les tours à repère lisible de la zone (de `debut` de la seconde à `fin` de la première,
    à REPERE_PROCHE_S près) sont appariés un à un, les plus proches d'abord, quand ils sont équivalents ; de chaque couple, un tour est gardé :
    celui qui est le plus loin de la coupe de sa tranche (la fin de la première, le début de la seconde), à égalité celui de la première
    tranche. Une tranche voisine sans tour, un tour sans équivalent et un tour à repère illisible ne retirent rien."""
    for i in range(len(lues) - 1):
        a, b = lues[i], lues[i + 1]
        if b["recouvrement"] <= 0 or not a["tours"] or not b["tours"]:
            continue
        zone_a = [x for x in a["tours"] if x["lisible"] and not x["retire"] and x["instant"] >= b["off"] - REPERE_PROCHE_S]
        zone_b = [y for y in b["tours"] if y["lisible"] and not y["retire"] and y["instant"] < a["fin"] + REPERE_PROCHE_S]
        couples = sorted(((abs(x["instant"] - y["instant"]), -r, ia, ib) for ia, x in enumerate(zone_a) for ib, y in enumerate(zone_b)
                          for r in [equivalents(x, y)] if r is not None))
        pris_a, pris_b = set(), set()
        for _, _, ia, ib in couples:
            if ia in pris_a or ib in pris_b:
                continue
            pris_a.add(ia)
            pris_b.add(ib)
            x, y = zone_a[ia], zone_b[ib]
            # Un seul des deux reste : celui dont la marge est la plus grande, c'est-à-dire le plus loin de la coupe de sa propre tranche.
            (y if a["fin"] - x["instant"] >= y["instant"] - b["off"] else x)["retire"] = True


def ecrire(travail, reunion, index, sortie):
    debut = reunion.get("debut")
    t0 = datetime.datetime.strptime(f"{reunion['date']} {debut}", "%Y-%m-%d %H:%M:%S") if debut else None
    corps, nb, mots, recalees, manquantes = [], 0, 0, [], []
    tours_ecartes, reperes_ecartes, tours_chevauchement, detail_ecartes = 0, 0, 0, []
    tranches = index["tranches"]
    # 1. Les tours de chaque tranche, chacun avec son instant absolu (le repère de la tranche, recalé, décalé du début de la tranche).
    lues = []
    for t in tranches:
        k, off, du = t["tranche"], float(t["debut_s"]), float(t["duree_s"])
        tours, invalides = lire_tours(dossier_de_tranche(travail, t["dossier"]))
        e = {"k": k, "off": off, "du": du, "fin": off + du, "recouvrement": float(t.get("recouvrement_s") or 0), "invalides": invalides, "ecartes_ici": 0, "facteur": 1.0, "tours": []}
        if tours:
            # Un repère n'entre dans le recalage que s'il est lisible (interface 8) et au plus 3 fois la durée de la tranche.
            lus = [secondes(x.get("t")) for x in tours]
            retenus = [s for s in lus if s is not None and s <= 3 * du]
            e["ecartes_ici"] = len(lus) - len(retenus)
            dernier = max(retenus, default=0)
            e["facteur"] = du / dernier if dernier > du else 1.0
            precedent = 0
            for x, s in zip(tours, lus):
                lisible = s is not None and s <= 3 * du
                s = s if lisible else precedent
                precedent = s
                texte = " ".join(x["texte"].split())
                e["tours"].append({"locuteur": " ".join(x["locuteur"].split()), "texte": texte, "instant": off + s * e["facteur"], "lisible": lisible, "forme": forme(texte), "retire": False})
        lues.append(e)
    # 2. Le chevauchement : seuls les tours que la tranche voisine porte aussi sont retirés (V24).
    retirer_chevauchement(lues)
    # 3. Le transcript, tranche par tranche.
    for e in lues:
        k, off, du = e["k"], e["off"], e["du"]
        heure = ""
        if t0:
            heure = f" (heure : {(t0 + datetime.timedelta(seconds=off)):%H:%M} à {(t0 + datetime.timedelta(seconds=off + du)):%H:%M})"
        corps.append(f"\n## Tranche {k} — {hms(off)} à {hms(off + du)}{heure}\n")
        if not e["tours"]:
            manquantes.append(k)
            if e["invalides"]:
                tours_ecartes += e["invalides"]
                detail_ecartes.append({"tranche": k, "tours": e["invalides"], "reperes": 0})
            corps.append("\n_Tranche non transcrite._\n")
            continue
        if e["facteur"] != 1.0:
            recalees.append({"tranche": k, "facteur": round(e["facteur"], 3)})
        if e["invalides"] or e["ecartes_ici"]:
            tours_ecartes += e["invalides"]
            reperes_ecartes += e["ecartes_ici"]
            detail_ecartes.append({"tranche": k, "tours": e["invalides"], "reperes": e["ecartes_ici"]})
        for x in e["tours"]:
            if x["retire"]:
                tours_chevauchement += 1
                continue
            corps.append(f"\n**[{hms(x['instant'])}] {x['locuteur']}** — {x['texte']}\n")   # une ligne vide par tour : un paragraphe chacun
            nb += 1
            mots += len(x["texte"].split())
    participants = [str(p) for p in reunion.get("participants") or []]
    n = len(index["tranches"])
    plus_longue = max((float(t["duree_s"]) for t in index["tranches"]), default=0)
    audio = index.get("audio", {})
    jour = datetime.date.fromisoformat(reunion["date"])
    contexte = normaliser(str(reunion.get("contexte") or ""))
    transcrites = n - len(manquantes)
    duree = hms(float(index["duree_s"]))
    ligne_audio = f"{audio.get('nom', '?')}, {audio.get('octets', 0)} octets, sha256 {str(audio.get('sha256', '?'))[:16]}"
    ligne_transcription = (f"Gemini par Antigravity, geste transcrire de delegue-a-codex-et-gemini, {n} tranche(s) de "
                           f"{hms(plus_longue)} au plus, assemblées le {datetime.date.today():%d/%m/%Y}")
    ligne_recalees = ", ".join(f"tranche {r['tranche']} x{r['facteur']}" for r in recalees) or "aucune"
    ligne_manquantes = ", ".join(str(m) for m in manquantes) or "aucune"
    ligne_participants = " ; ".join(participants) or "aucun déclaré"
    ligne_debut = f", début à {debut[:5]}" if debut else ""
    entete = [
        "---",
        f"titre: {q(reunion['titre'])}",
        f"date: {reunion['date']}",
        *([f"debut: {q(debut)}"] if debut else []),
        f"duree: {q(duree)}",
        f"participants_declares: {q(ligne_participants)}",
        *([f"source: {q(reunion['source'])}"] if reunion.get("source") else []),
        f"audio: {q(ligne_audio)}",
        f"transcription: {q(ligne_transcription)}",
        f"contexte_verifie: {q(f'identique sur {transcrites} tranche(s) transcrite(s) sur {n}')}",
        f"tours: {nb}",
        f"mots: {mots}",
        f"tranches_recalees: {q(ligne_recalees)}",
        f"tranches_manquantes: {q(ligne_manquantes)}",
        f"tours_ecartes: {tours_ecartes}",
        f"reperes_ecartes: {reperes_ecartes}",
        f"tours_retires_chevauchement: {tours_chevauchement}",
        f"confidentialite: {q('Transcript brut : il peut porter des noms réels ; il ne sort pas sans pseudonymisation.')}",
        "---",
        "",
        f"# {reunion['titre']}",
        "",
        "## La réunion",
        "",
        f"- Date : {jour:%d/%m/%Y}{ligne_debut} ; durée de l'enregistrement : {duree}.",
        f"- Participants déclarés : {', '.join(participants) if participants else 'aucun déclaré'}. Ils sont déclarés par l'appelant ; "
        "seule l'écoute dit qui a parlé.",
        f"- Contexte remis au transcripteur, le même pour chaque tranche transcrite ({transcrites} sur {n}) :",
        "",
        *[f"> {ligne}" if ligne else ">" for ligne in contexte.split("\n")],
        "",
        "## Limites de ce transcript",
        "",
        "- Transcript automatique, non relu mot à mot. Les horodatages partent du début de l'enregistrement.",
        "- Les étiquettes « Locuteur N » ne valent qu'à l'intérieur d'une tranche : le Locuteur 1 d'une tranche n'est pas forcément",
        "  celui de la suivante. Un prénom n'est attribué que s'il est entendu.",
        "- Les horodatages du geste de transcription peuvent dériver ; une tranche dont le dernier repère dépassait sa durée a été",
        "  recalée linéairement. Un repère cité se vérifie à l'audio.",
        "- Les noms propres et les termes techniques sont transcrits tels que compris.",
        *([f"- {tours_ecartes} tour(s) écarté(s) faute de texte ou de locuteur, {reperes_ecartes} repère(s) écarté(s) (illisible ou au-delà de 3 fois la",
           "  durée de sa tranche) : un tour écarté manque ici, un tour sans repère lisible est placé au repère du précédent."]
          if tours_ecartes or reperes_ecartes else []),
    ]
    sortie.parent.mkdir(parents=True, exist_ok=True)
    with open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(entete) + "\n" + "".join(corps))
    return {"tours": nb, "mots": mots, "recalees": recalees, "manquantes": manquantes, "tours_ecartes": tours_ecartes,
            "reperes_ecartes": reperes_ecartes, "tours_chevauchement": tours_chevauchement, "detail_ecartes": detail_ecartes}


def main():
    p = argparse.ArgumentParser(description="Assemble les tranches transcrites en un transcript Markdown (TF-3184).")
    p.add_argument("--travail", required=True)
    p.add_argument("--transcript")
    p.add_argument("--verifier-contextes", action="store_true")
    p.add_argument("--ignorer", default="")
    p.add_argument("--reunion")
    a = p.parse_args()
    travail = pathlib.Path(a.travail)
    reunion, index = lire_json(pathlib.Path(a.reunion) if a.reunion else travail / "reunion.json"), lire_json(travail / "index.json")
    if not isinstance(reunion, dict) or not reunion.get("titre") or not reunion.get("date") or not normaliser(str(reunion.get("contexte") or "")):
        sortir("REFUS", {"message": f"reunion.json absent, illisible, ou sans titre, date ou contexte ({travail}) : la réunion n'est pas identifiée"}, 2)
    if not isinstance(index, dict) or not isinstance(index.get("tranches"), list):
        sortir("REFUS", {"message": f"index.json absent ou illisible ({travail}) : la découpe (decouper.py) n'a pas eu lieu"}, 2)
    try:
        ignorer = {int(x) for x in a.ignorer.split(",") if x.strip()}
    except ValueError:
        sortir("REFUS", {"message": "--ignorer : des numéros de tranche séparés par des virgules"}, 2)
    verifiees, divergentes = verifier_contextes(travail, reunion, index, ignorer)
    empreinte = empreinte_contexte(reunion.get("contexte"))
    if divergentes:
        sortir("FAIL", {"motif": motif_refus(divergentes, verifiees), "tranches_divergentes": divergentes, "tranches_verifiees": verifiees,
                        "contexte_empreinte": empreinte}, 1)
    if a.verifier_contextes:
        sortir("PASS", {"tranches_verifiees": verifiees, "tranches_divergentes": [], "contexte_empreinte": empreinte}, 0)
    if not a.transcript or not a.transcript.lower().endswith(".md"):
        sortir("REFUS", {"message": "--transcript attendu : le fichier Markdown à écrire (.md)"}, 2)
    e = ecrire(travail, reunion, index, pathlib.Path(a.transcript))
    corps = {"transcript": str(pathlib.Path(a.transcript)), "tours": e["tours"], "mots": e["mots"], "tranches": len(index["tranches"]),
             "tranches_verifiees": verifiees, "recalees": e["recalees"], "manquantes": e["manquantes"], "tours_ecartes": e["tours_ecartes"],
             "reperes_ecartes": e["reperes_ecartes"], "tours_chevauchement": e["tours_chevauchement"], "ecartes": e["detail_ecartes"],
             "contexte_empreinte": empreinte, "tranches_divergentes": []}
    motifs = []
    if e["manquantes"]:
        motifs.append(f"{len(e['manquantes'])} tranche(s) non transcrite(s) : {', '.join(map(str, e['manquantes']))} ; le transcript les nomme à leur place")
    if e["tours_ecartes"] or e["reperes_ecartes"]:
        motifs.append(f"{e['tours_ecartes']} tour(s) écarté(s) faute de texte ou de locuteur, {e['reperes_ecartes']} repère(s) écarté(s) "
                      "(illisible ou au-delà de 3 fois la durée de sa tranche) : tranches et comptes dans `ecartes`")
    if motifs:
        sortir("PARTIEL", {**corps, "motif": " ; ".join(motifs)}, 4)
    sortir("PASS", corps, 0)


if __name__ == "__main__":
    main()
