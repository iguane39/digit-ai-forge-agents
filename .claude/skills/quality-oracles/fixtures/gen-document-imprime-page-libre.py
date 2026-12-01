#!/usr/bin/env python3
"""Génère document-imprime-page-libre.pdf (TF-2980), fixture de run-oracles --option.

Trois pages A4 : les pages 1 et 3 descendent jusqu'au pied, la page 2 s'arrête à mi-hauteur,
comme une page de section voulue (un saut de page par section). Sans déclaration, oracle-document-imprime
refuse le vide sous le contenu de la page 2 (DP5) ; avec `--pages-libres 2`, il rend PASS.

Usage : PYTHONUTF8=1 python gen-document-imprime-page-libre.py [sortie.pdf]
"""
import sys
import pymupdf

sortie = sys.argv[1] if len(sys.argv) > 1 else "document-imprime-page-libre.pdf"
doc = pymupdf.open()


def page(titre, lignes):
    p = doc.new_page(width=595, height=842)
    p.insert_text((57, 80), titre, fontsize=20, fontname="helv", color=(0.1, 0.1, 0.1))
    y = 120
    for i in range(lignes):
        p.insert_text((57, y), f"Ligne {i + 1} du contenu de la page : texte de remplissage sans autre sens.",
                      fontsize=11, fontname="helv", color=(0.1, 0.1, 0.1))
        y += 24
    return p


page("Premiere section", 29)   # dernière ligne vers 792 pt : page pleine
page("Intercalaire voulu", 6)  # s'arrête vers 240 pt : page libre déclarée
page("Derniere section", 29)
doc.save(sortie)
doc.close()
