#!/usr/bin/env python3
"""retirer-ppr-intermediaires.py - retire les <a:pPr> intermediaires que pptxgenjs ecrit au milieu d'un paragraphe (TF-3165).

LE FAIT (retour RP-247 du 08/12/2026, lot digit-ai-marketing 20261208a). Un paragraphe a plusieurs passages
(du texte et du code en ligne, un titre sur deux lignes) recoit de pptxgenjs 4.0.1 un <a:pPr> PAR PASSAGE, au
milieu du paragraphe : `<a:p><a:pPr/><a:r/><a:pPr/><a:r/>...`. Le schema DrawingML (CT_TextParagraph) n'admet
qu'un seul <a:pPr>, en tete. Les suivants cassent l'alignement et l'interligne herites : la post-passe du produit
en a retire 61 d'un meme deck. Mesure du 08/12/2026 sur pptxgenjs 4.0.1 : un `addText` de trois passages d'un meme
paragraphe ecrit trois <a:pPr> (le premier seul est a sa place).

CE QUE FAIT LE SCRIPT. Dans chaque partie XML de `ppt/` (diapositives, notes, mises en page, masques), il garde le
premier <a:pPr> d'un paragraphe quand il en est le premier enfant, et retire tous les autres, sauf ceux d'un champ
<a:fld> (CT_TextField les admet : le numero de page d'une page de notes en porte un). Rien d'autre ne
change : ni les passages, ni leur mise en forme, ni les autres parties. Le traitement est idempotent : un second
passage ne retire rien. Le deck d'entree n'est jamais modifie ; le resultat part vers `--out`, qui ne doit pas exister.
Le contrat est celui de la regle PP1 d'oracle-pptx (quality-oracles) : un deck traite ici sort sans constat PP1.

CE QU'IL NE FAIT PAS. Il ne fusionne pas les proprietes des <a:pPr> retires dans le premier : le premier, celui que
pptxgenjs ecrit d'apres les options du premier passage, fait foi. Un paragraphe dont les passages portaient des
alignements differents garde celui du premier, ce que PowerPoint fait de toute facon. Les options de paragraphe
(align, lineSpacing, bullet...) se passent donc au premier passage de chaque paragraphe.

Sortie : une ligne JSON sur stdout. Codes : 0 traite (meme sans rien a retirer) ; 2 usage incorrect, deck
illisible ou sortie deja existante.
"""
import argparse
import json
import os
import re
import sys
import zipfile

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

# meme perimetre que la regle PP1 d'oracle-pptx : toute partie XML de ppt/ (les .rels n'ont pas de paragraphe)
PARTIES = re.compile(r"ppt/.*\.xml", re.I)
RE_PARAGRAPHE = re.compile(r"(<a:p(?:\s[^>]*)?>)(.*?)(</a:p>)", re.S)
# un champ <a:fld> est lu d'un bloc et laisse tel quel : un <a:pPr> y est a sa place (CT_TextField : rPr, pPr, t),
# mesure le 08/12/2026 sur la page de notes d'un deck reenregistre par PowerPoint
RE_PPR = re.compile(r"<a:fld\b[^>]*?(?<!/)>.*?</a:fld>|<a:pPr\b[^>]*/>|<a:pPr\b[^>]*>.*?</a:pPr>", re.S)


def traiter_corps(corps):
    """Retire les <a:pPr> d'un corps de paragraphe, sauf celui qui en est le premier enfant. Rend (corps, nombre retire)."""
    debut = len(corps) - len(corps.lstrip())
    retires = [0]

    def sub(m):
        if m.group(0).startswith("<a:fld") or m.start() == debut:
            return m.group(0)
        retires[0] += 1
        return ""

    return RE_PPR.sub(sub, corps), retires[0]


def traiter_partie(xml):
    total, paragraphes = [0], [0]

    def sub(m):
        corps, k = traiter_corps(m.group(2))
        if k:
            total[0] += k
            paragraphes[0] += 1
        return m.group(1) + corps + m.group(3)

    return RE_PARAGRAPHE.sub(sub, xml), total[0], paragraphes[0]


def main():
    ap = argparse.ArgumentParser(description="Retire les <a:pPr> intermediaires que pptxgenjs ecrit au milieu d'un paragraphe.")
    ap.add_argument("deck", help="deck .pptx")
    ap.add_argument("-o", "--out", required=True, help="deck de sortie (ne doit pas exister)")
    a = ap.parse_args()

    def fin(rapport, code):
        sys.stdout.write(json.dumps(rapport, ensure_ascii=False) + "\n")
        sys.exit(code)

    if not os.path.isfile(a.deck):
        fin({"etat": "non-joue", "motif": "deck absent : " + a.deck}, 2)
    if os.path.exists(a.out):
        fin({"etat": "non-joue", "motif": "la sortie existe deja, rien n'est ecrase : " + a.out}, 2)
    try:
        src = zipfile.ZipFile(a.deck)
    except zipfile.BadZipFile:
        fin({"etat": "non-joue", "motif": "deck illisible (pas un zip) : " + a.deck}, 2)

    parties, total, paragraphes = [], 0, 0
    sortie = zipfile.ZipFile(a.out, "w", zipfile.ZIP_DEFLATED)
    try:
        for info in src.infolist():
            donnees = src.read(info.filename)
            if PARTIES.fullmatch(info.filename):
                try:
                    texte = donnees.decode("utf-8")
                except UnicodeDecodeError:
                    texte = None  # partie non UTF-8 : laissee telle quelle
                if texte is not None:
                    xml, k, p = traiter_partie(texte)
                    if k:
                        donnees = xml.encode("utf-8")
                        parties.append({"partie": info.filename, "ppr_retires": k, "paragraphes": p})
                        total += k
                        paragraphes += p
            sortie.writestr(info, donnees, compress_type=zipfile.ZIP_DEFLATED)
    finally:
        sortie.close()
        src.close()
    fin({"etat": "traite", "sortie": a.out, "ppr_retires": total, "paragraphes_touches": paragraphes, "parties": parties}, 0)


if __name__ == "__main__":
    main()
