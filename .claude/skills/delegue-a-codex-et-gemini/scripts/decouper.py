#!/usr/bin/env python3
"""decouper.py — découpe un enregistrement MP3 en tranches coupées sur un en-tête de trame (TF-3184).

Le geste `transcrire` d'agent-tiers.mjs est mesuré sur des tranches d'au plus 20 minutes (18 min 45 s le 05/12/2026).
Ce script lit les trames MPEG audio une à une (MPEG-1, 2 et 2.5, couches I à III), en déduit la durée exacte, à débit
constant ou variable, et coupe l'audio en tranches égales d'au plus --tranche-s secondes (à une trame près), chacune
commençant sur un en-tête de trame. Il saute l'étiquette ID3v2 de tête et la trame d'information Xing, Info ou VBRI, et
s'arrête à l'étiquette ID3v1 ou APE de fin.

Le fait : chez un produit, 3 dossiers datés portaient chacun une copie d'un découpeur qui supposait 4 000 octets par seconde
et des trames de 144 octets ; ce script le remplace dans le skill, appelé par transcrire-reunion.mjs.

Usage : python -I decouper.py --audio <enregistrement.mp3> --travail <dossier> [--tranche-s 1125] [--base audio]
Écrit : <travail>/tNN/<base>-tNN.mp3, une tranche par dossier, et <travail>/index.json {audio {nom, octets, sha256},
        format, tranche_s, duree_s, tranches [{tranche, dossier, fichier, octet_debut, octet_fin, trames, debut_s, duree_s}]}.
Reprise : un index.json du même audio (empreinte sha256) et de la même --tranche-s est refait à l'identique (`reprise` vrai) ;
          un index d'un autre audio ou d'une autre durée de tranche est un refus (code 2), jamais un écrasement.
Sortie : l'index en JSON sur la sortie standard.
Exit : 0 découpé · 1 aucune trame MPEG audio lisible · 2 usage (argument, fichier absent, dossier déjà découpé autrement).
"""
import argparse
import hashlib
import json
import math
import pathlib
import re
import sys

TRANCHE_MAX_S = 1200
TRANCHE_MIN_S = 10

# Débits en kbit/s par (MPEG-1 ?, couche), pour les index 1 à 14 ; 0 (débit libre) et 15 (interdit) sont refusés.
DEBITS = {
    (True, 1): (32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448),
    (True, 2): (32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384),
    (True, 3): (32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320),
    (False, 1): (32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256),
    (False, 2): (8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
    (False, 3): (8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
}
# Fréquences d'échantillonnage par bits de version : 3 MPEG-1, 2 MPEG-2, 0 MPEG-2.5 (1 est réservé).
FREQUENCES = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}
NOMS_VERSION = {3: "MPEG-1", 2: "MPEG-2", 0: "MPEG-2.5"}


def refuser(message, code=2):
    print(json.dumps({"verdict": "REFUS" if code == 2 else "FAIL", "message": message}))
    sys.exit(code)


def entete(data, i):
    """L'en-tête de trame à l'octet i : (version, couche, fréquence, longueur, durée en secondes), ou None."""
    if i + 4 > len(data) or data[i] != 0xFF or (data[i + 1] & 0xE0) != 0xE0:
        return None
    version, bits_couche = (data[i + 1] >> 3) & 3, (data[i + 1] >> 1) & 3
    index_debit, index_freq, bourrage = data[i + 2] >> 4, (data[i + 2] >> 2) & 3, (data[i + 2] >> 1) & 1
    if version == 1 or bits_couche == 0 or index_debit in (0, 15) or index_freq == 3:
        return None
    couche, mpeg1 = 4 - bits_couche, version == 3
    debit = DEBITS[(mpeg1, couche)][index_debit - 1] * 1000
    frequence = FREQUENCES[version][index_freq]
    if couche == 1:
        longueur, echantillons = (12 * debit // frequence + bourrage) * 4, 384
    elif couche == 2:
        longueur, echantillons = 144 * debit // frequence + bourrage, 1152
    else:
        longueur, echantillons = (144 if mpeg1 else 72) * debit // frequence + bourrage, 1152 if mpeg1 else 576
    return version, couche, frequence, longueur, echantillons / frequence


def debut_audio(data):
    """L'octet où commence l'audio, après la ou les étiquettes ID3v2 de tête (taille en entier « synchsafe »)."""
    i = 0
    while data[i:i + 3] == b"ID3" and i + 10 <= len(data):
        t = data[i + 6:i + 10]
        if any(b & 0x80 for b in t):
            break
        i += 10 + ((t[0] << 21) | (t[1] << 14) | (t[2] << 7) | t[3]) + (10 if data[i + 5] & 0x10 else 0)
    return i


def fin_de_flux(data, j):
    return j >= len(data) or data[j:j + 3] == b"TAG" or data[j:j + 8] == b"APETAGEX"


def lire_trames(data, debut):
    """Les trames (octet, longueur, durée) à partir de l'octet debut. Une trame atteinte en phase (à la fin exacte de la
    précédente) compte d'office ; ailleurs, elle compte quand la suivante commence où elle finit, ou que le flux s'achève, et la
    lecture avance d'un octet jusqu'au prochain en-tête ainsi confirmé (octets parasites). Version, couche et fréquence de la
    première trame confirmée sont exigées des suivantes : un faux en-tête au milieu des données ne les a presque jamais."""
    trames, i, cle, n, en_phase = [], debut, None, len(data), False
    while i + 4 <= n:
        h = entete(data, i)
        if h and (cle is None or h[:3] == cle) and i + h[3] <= n:
            j = i + h[3]
            suivant = entete(data, j)
            if en_phase or fin_de_flux(data, j) or (suivant and suivant[:3] == h[:3]):
                cle = cle or h[:3]
                trames.append((i, h[3], h[4]))
                i, en_phase = j, True
                continue
        if trames and fin_de_flux(data, i):
            break
        i, en_phase = i + 1, False
    if trames and any(m in data[trames[0][0]:trames[0][0] + min(trames[0][1], 64)] for m in (b"Xing", b"Info", b"VBRI")):
        trames = trames[1:]   # trame d'information du codeur : elle décrit le fichier entier, elle n'est pas de l'audio
    return trames, cle


def debuts_de_tranches(trames, tranche_s):
    """Les rangs de trame où commencent les tranches : n tranches égales, n le plus petit qui tienne sous tranche_s."""
    total = sum(d for _, _, d in trames)
    n = max(1, math.ceil(total / tranche_s - 1e-9))
    cible, debuts, cumul = total / n, [0], 0.0
    for rang, (_, _, d) in enumerate(trames):
        if len(debuts) < n and rang > debuts[-1] and cumul >= cible * len(debuts) - 1e-9:
            debuts.append(rang)
        cumul += d
    return debuts


def main():
    p = argparse.ArgumentParser(description="Découpe un MP3 en tranches coupées sur un en-tête de trame (TF-3184).")
    p.add_argument("--audio", required=True)
    p.add_argument("--travail", required=True)
    p.add_argument("--tranche-s", type=float, default=1125.0)
    p.add_argument("--base", default="audio")
    a = p.parse_args()
    if not TRANCHE_MIN_S <= a.tranche_s <= TRANCHE_MAX_S:
        refuser(f"--tranche-s : entre {TRANCHE_MIN_S} et {TRANCHE_MAX_S} secondes (le geste transcrire est mesuré sur 18 min 45 s, borné à 20 minutes)")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", a.base):
        refuser("--base : lettres sans accent, chiffres, tiret ou souligné (le nom part chez le transcripteur : aucun nom réel)")
    audio, travail = pathlib.Path(a.audio), pathlib.Path(a.travail)
    if not audio.is_file():
        refuser(f"--audio : fichier absent : {audio}")
    data = audio.read_bytes()
    empreinte = hashlib.sha256(data).hexdigest()
    index_f = travail / "index.json"
    reprise = index_f.exists()
    if reprise:
        try:
            ancien = json.loads(index_f.read_text(encoding="utf-8"))
        except ValueError:
            ancien = {}
        if ancien.get("audio", {}).get("sha256") != empreinte or abs(float(ancien.get("tranche_s", -1)) - a.tranche_s) > 1e-6:
            refuser(f"dossier de travail déjà découpé d'un autre audio ou avec une autre --tranche-s ({index_f}) : les transcripts "
                    "déjà écrits ne correspondraient plus à leurs tranches. Choisir un dossier de travail neuf.")
    trames, cle = lire_trames(data, debut_audio(data))
    if not trames:
        refuser("aucune trame MPEG audio lisible : ce fichier n'est pas un MP3 (en-tête de trame confirmé par le suivant introuvable)", 1)
    debuts = debuts_de_tranches(trames, a.tranche_s)
    cumuls = [0.0]
    for _, _, d in trames:
        cumuls.append(cumuls[-1] + d)
    largeur = max(2, len(str(len(debuts))))
    tranches = []
    for k, rang in enumerate(debuts):
        fin = debuts[k + 1] if k + 1 < len(debuts) else len(trames)
        o1, o2 = trames[rang][0], trames[fin - 1][0] + trames[fin - 1][1]
        nom_dossier = f"t{k + 1:0{largeur}d}"
        fichier = f"{a.base}-{nom_dossier}.mp3"
        (travail / nom_dossier).mkdir(parents=True, exist_ok=True)
        (travail / nom_dossier / fichier).write_bytes(data[o1:o2])
        tranches.append({"tranche": k + 1, "dossier": nom_dossier, "fichier": fichier, "octet_debut": o1, "octet_fin": o2,
                         "trames": fin - rang, "debut_s": round(cumuls[rang], 3), "duree_s": round(cumuls[fin] - cumuls[rang], 3)})
    index = {
        "audio": {"nom": audio.name, "octets": len(data), "sha256": empreinte},
        "format": {"version": NOMS_VERSION[cle[0]], "couche": cle[1], "frequence_hz": cle[2]},
        "tranche_s": a.tranche_s,
        "duree_s": round(cumuls[-1], 3),
        "tranches": tranches,
    }
    travail.mkdir(parents=True, exist_ok=True)
    with open(index_f, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(index, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({**index, "reprise": reprise}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
