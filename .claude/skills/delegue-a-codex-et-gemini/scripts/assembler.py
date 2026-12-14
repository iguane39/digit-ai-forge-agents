#!/usr/bin/env python3
"""assembler.py — assemble les tranches transcrites en un transcript Markdown horodaté, la réunion identifiée en tête (TF-3184).

Usage : python -I assembler.py --travail <dossier> --transcript <sortie.md>
        python -I assembler.py --travail <dossier> --verifier-contextes [--ignorer 2,5]
Lit : <travail>/reunion.json (identification écrite par transcrire-reunion.mjs : titre, date, debut, participants, source,
      contexte), <travail>/index.json (découpe de decouper.py) et, par tranche, tNN/contexte.txt et tNN/transcript.json
      ({"tours":[{"t","locuteur","texte"}]}, écrit par le geste transcrire).

Garde des contextes. Chaque tranche transcrite (au moins un tour) porte dans son dossier le contexte de la réunion, à
l'identique (fins de ligne et espaces de bord exceptés). Une tranche au contexte absent ou différent refuse l'assemblage :
code 1, les tranches nommées avec leur cause, RIEN n'est écrit. Le fait : le 10/12/2026, chez un produit, 9 tranches sur 23
sont parties avec le contexte d'un autre client, resté écrit en dur dans un lanceur recopié, et rien ne l'a arrêté.
--verifier-contextes joue la seule garde, sans rien écrire ; --ignorer exclut des tranches (celles qui vont être refaites).

Horodatages : chaque repère est décalé du début de sa tranche ; une tranche dont le dernier repère dépasse sa durée est recalée
linéairement (dérive mesurée du geste transcrire : 21:57 pour 18:45 d'audio, le 05/12/2026). Une tranche sans transcript
lisible, ou sans tour, est dite « non transcrite » à sa place. Non jugé : la fidélité du texte au son.
Sortie : JSON {verdict PASS|PARTIEL|FAIL|REFUS, transcript, tours, mots, tranches, recalees, manquantes, tranches_divergentes, motif}.
Exit : 0 transcript écrit, toutes les tranches transcrites · 4 transcript écrit, une tranche au moins non transcrite
       · 1 refus de la garde des contextes, rien n'est écrit · 2 usage (argument, reunion.json ou index.json absent ou illisible).
"""
import argparse
import datetime
import json
import pathlib
import re
import sys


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


def secondes(t):
    """Un repère « MM:SS », « HH:MM:SS » ou « M:SS » en secondes ; None s'il ne porte aucun chiffre."""
    nombres = [int(x) for x in re.findall(r"\d+", str(t if t is not None else ""))]
    if len(nombres) >= 3:
        return nombres[0] * 3600 + nombres[1] * 60 + nombres[2]
    if len(nombres) == 2:
        return nombres[0] * 60 + nombres[1]
    return nombres[0] if nombres else None


def hms(s):
    s = int(round(s))
    return f"{s // 3600:02d}:{s % 3600 // 60:02d}:{s % 60:02d}"


def tours_de(dossier):
    j = lire_json(dossier / "transcript.json")
    tours = j.get("tours") if isinstance(j, dict) else None
    return [t for t in tours if isinstance(t, dict) and " ".join(str(t.get("texte", "")).split())] if isinstance(tours, list) else []


def verifier_contextes(travail, reunion, index, ignorer):
    """Les tranches transcrites dont le contexte n'est pas celui de la réunion : [(tranche, dossier, cause, extrait)]."""
    attendu = normaliser(str(reunion.get("contexte") or ""))
    verifiees, divergentes = 0, []
    for t in index["tranches"]:
        if t["tranche"] in ignorer or not tours_de(travail / t["dossier"]):
            continue   # tranche à refaire, ou non transcrite : rien d'elle n'entre au transcript
        verifiees += 1
        f = travail / t["dossier"] / "contexte.txt"
        if not f.is_file():
            divergentes.append({"tranche": t["tranche"], "dossier": t["dossier"], "cause": "contexte absent"})
            continue
        porte = normaliser(f.read_text(encoding="utf-8-sig"))
        if porte != attendu:
            extrait = " ".join(porte.split())[:80]
            divergentes.append({"tranche": t["tranche"], "dossier": t["dossier"], "cause": "contexte différent", "extrait": extrait})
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


def ecrire(travail, reunion, index, sortie):
    debut = reunion.get("debut")
    t0 = datetime.datetime.strptime(f"{reunion['date']} {debut}", "%Y-%m-%d %H:%M:%S") if debut else None
    corps, nb, mots, recalees, manquantes = [], 0, 0, [], []
    for t in index["tranches"]:
        k, off, du = t["tranche"], float(t["debut_s"]), float(t["duree_s"])
        heure = ""
        if t0:
            heure = f" (heure : {(t0 + datetime.timedelta(seconds=off)):%H:%M} à {(t0 + datetime.timedelta(seconds=off + du)):%H:%M})"
        corps.append(f"\n## Tranche {k} — {hms(off)} à {hms(off + du)}{heure}\n")
        tours = tours_de(travail / t["dossier"])
        if not tours:
            manquantes.append(k)
            corps.append("\n_Tranche non transcrite._\n")
            continue
        reperes = [s for s in (secondes(x.get("t")) for x in tours) if s is not None]
        dernier = max(reperes, default=0)
        facteur = du / dernier if dernier > du else 1.0
        if facteur != 1.0:
            recalees.append({"tranche": k, "facteur": round(facteur, 3)})
        precedent = 0
        for x in tours:
            texte = " ".join(str(x.get("texte", "")).split())
            s = secondes(x.get("t"))
            s = precedent if s is None else s
            precedent = s
            locuteur = " ".join(str(x.get("locuteur") or "Locuteur ?").split())
            corps.append(f"\n**[{hms(off + s * facteur)}] {locuteur}** — {texte}\n")   # une ligne vide par tour : un paragraphe chacun
            nb += 1
            mots += len(texte.split())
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
    ]
    sortie.parent.mkdir(parents=True, exist_ok=True)
    with open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(entete) + "\n" + "".join(corps))
    return nb, mots, recalees, manquantes


def main():
    p = argparse.ArgumentParser(description="Assemble les tranches transcrites en un transcript Markdown (TF-3184).")
    p.add_argument("--travail", required=True)
    p.add_argument("--transcript")
    p.add_argument("--verifier-contextes", action="store_true")
    p.add_argument("--ignorer", default="")
    a = p.parse_args()
    travail = pathlib.Path(a.travail)
    reunion, index = lire_json(travail / "reunion.json"), lire_json(travail / "index.json")
    if not isinstance(reunion, dict) or not reunion.get("titre") or not reunion.get("date") or not normaliser(str(reunion.get("contexte") or "")):
        sortir("REFUS", {"message": f"reunion.json absent, illisible, ou sans titre, date ou contexte ({travail}) : la réunion n'est pas identifiée"}, 2)
    if not isinstance(index, dict) or not isinstance(index.get("tranches"), list):
        sortir("REFUS", {"message": f"index.json absent ou illisible ({travail}) : la découpe (decouper.py) n'a pas eu lieu"}, 2)
    try:
        ignorer = {int(x) for x in a.ignorer.split(",") if x.strip()}
    except ValueError:
        sortir("REFUS", {"message": "--ignorer : des numéros de tranche séparés par des virgules"}, 2)
    verifiees, divergentes = verifier_contextes(travail, reunion, index, ignorer)
    if divergentes:
        sortir("FAIL", {"motif": motif_refus(divergentes, verifiees), "tranches_divergentes": divergentes, "tranches_verifiees": verifiees}, 1)
    if a.verifier_contextes:
        sortir("PASS", {"tranches_verifiees": verifiees, "tranches_divergentes": []}, 0)
    if not a.transcript or not a.transcript.lower().endswith(".md"):
        sortir("REFUS", {"message": "--transcript attendu : le fichier Markdown à écrire (.md)"}, 2)
    nb, mots, recalees, manquantes = ecrire(travail, reunion, index, pathlib.Path(a.transcript))
    corps = {"transcript": str(pathlib.Path(a.transcript)), "tours": nb, "mots": mots, "tranches": len(index["tranches"]),
             "tranches_verifiees": verifiees, "recalees": recalees, "manquantes": manquantes, "tranches_divergentes": []}
    if manquantes:
        sortir("PARTIEL", {**corps, "motif": f"{len(manquantes)} tranche(s) non transcrite(s) : {', '.join(map(str, manquantes))} ; le transcript les nomme à leur place"}, 4)
    sortir("PASS", corps, 0)


if __name__ == "__main__":
    main()
