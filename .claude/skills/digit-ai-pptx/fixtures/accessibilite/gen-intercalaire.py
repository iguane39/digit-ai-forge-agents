#!/usr/bin/env python3
"""gen-intercalaire.py - regenere fixtures/accessibilite/deck-intercalaire.pptx (TF-2981).

Un intercalaire de section : un bandeau decoratif (marque decorative posee), le numero « 01 » SEUL dans son
paragraphe (S1 d'oracle-charte-pptx-semantique l'exige) et un titre, le tout en fr-FR. Le numero n'a aucune
lettre : l'ancienne regle D (RE_LETTRE) le comptait comme une forme sans texte et donnait 1 constat par
intercalaire. Attendu : accessibilite-deck.py rend PASS (exit 0), et --out ne pose aucune marque decorative
sur le numero.

Part de deck-brut.pptx (vrai sortie de pptxgenjs 4.0.1) dont seule la diapositive 1 est remplacee ; python
standard, aucun module a installer.

Usage : python gen-intercalaire.py [deck-brut.pptx] [deck-intercalaire.pptx]
"""
import os
import sys
import zipfile

ici = os.path.dirname(os.path.abspath(__file__))
brut = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ici, "deck-brut.pptx")
sortie = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ici, "deck-intercalaire.pptx")

NS = ('xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"')
DECORATIF = ('<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}">'
             '<adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>')


def texte(ident, nom, x, y, w, h, taille, contenu):
    return ('<p:sp><p:nvSpPr><p:cNvPr id="%d" name="%s"></p:cNvPr><p:cNvSpPr/><p:nvPr></p:nvPr></p:nvSpPr>'
            '<p:spPr><a:xfrm><a:off x="%d" y="%d"/><a:ext cx="%d" cy="%d"/></a:xfrm><a:prstGeom prst="rect"><a:avLst></a:avLst></a:prstGeom><a:noFill/><a:ln></a:ln></p:spPr>'
            '<p:txBody><a:bodyPr wrap="square" rtlCol="0" anchor="ctr"></a:bodyPr><a:lstStyle/>'
            '<a:p><a:pPr indent="0" marL="0"><a:buNone/></a:pPr><a:r><a:rPr lang="fr-FR" sz="%d" b="1" dirty="0"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:rPr>'
            '<a:t>%s</a:t></a:r><a:endParaRPr lang="fr-FR" sz="%d" dirty="0"/></a:p></p:txBody></p:sp>'
            % (ident, nom, x, y, w, h, taille, contenu, taille))


bandeau = ('<p:sp><p:nvSpPr><p:cNvPr id="2" name="Bandeau">%s</p:cNvPr><p:cNvSpPr/><p:nvPr></p:nvPr></p:nvSpPr>'
           '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="9144000" cy="54864"/></a:xfrm><a:prstGeom prst="rect"><a:avLst></a:avLst></a:prstGeom>'
           '<a:solidFill><a:srgbClr val="3355CC"/></a:solidFill><a:ln></a:ln></p:spPr></p:sp>' % DECORATIF)

diapo = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
         '<p:sld %s><p:cSld name="Slide 1"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
         '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
         '%s%s%s</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
         % (NS, bandeau,
            texte(3, "Numero", 457200, 1371600, 2743200, 914400, 6000, "01"),
            texte(4, "Titre", 457200, 2468880, 8229600, 914400, 3200, "Le d&#233;ploiement")))

with zipfile.ZipFile(brut) as zi, zipfile.ZipFile(sortie, "w", zipfile.ZIP_DEFLATED) as zo:
    for info in zi.infolist():
        donnees = zi.read(info.filename)
        if info.filename == "ppt/slides/slide1.xml":
            donnees = diapo.encode("utf-8")
        zo.writestr(info, donnees)
print("ecrit : " + sortie)
