# Provenance et licence

Ce skill dérive de 2 dépôts open source, tous deux sous licence MIT. Comparaisons faites par l'API
GitHub le 16/12/2026.

1. **Matt Pocock, `write-a-skill`** : le processus en 3 phases, le gabarit de `SKILL.md` et la
   liste de relecture. Le skill vivait sous `skills/productivity/write-a-skill` du dépôt
   [mattpocock/skills](https://github.com/mattpocock/skills), réduit à son seul `SKILL.md`. Le
   commit `bc4cf90` du 17/06/2026 l'a retiré ; sa dernière version se lit au commit
   [`ab7196a`](https://github.com/mattpocock/skills/tree/ab7196a1584ac60688aeb63cf0b56a5114c4a6f3/skills/productivity/write-a-skill).
   Les liens `tree/main/…` de `SKILL.md` et de `references/companion_tooling.md` mènent donc à une
   page introuvable depuis cette date. Licence : le fichier `LICENSE` de ce dossier, identique
   octet pour octet au `LICENSE` amont (Copyright (c) 2026 Matt Pocock).
2. **Alireza Rezvani, habillage `cs-*` du dépôt `claude-skills`** : la forme de `SKILL.md`, les
   4 fichiers de `references/` et les 3 validateurs de `scripts/` viennent du dossier
   `engineering/write-a-skill` du dépôt
   [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills). Ce dossier a
   été relu sur la branche `main` (dernier commit : `5093bfd`, du 03/11/2026).
   `references/description_design_patterns.md` et `references/progressive_disclosure_principles.md`
   y sont identiques octet pour octet. Les 6 autres fichiers en diffèrent ; ce dépôt ne garde pas
   le commit amont de la copie, et l'écart n'est donc pas attribué. L'agent `cs-skill-author` et la
   commande `/cs:write-a-skill` que cite `references/companion_tooling.md` sont restés à l'amont :
   ils ne sont pas livrés ici.

Absents des 2 amonts : `scripts/package_skill.py`, `scripts/self-test-description-fixtures.py` et
les 4 fixtures de `fixtures/validator-description/`.

## Licence MIT de l'habillage `claude-skills`

Le fichier `LICENSE` de ce dossier porte la notice de Matt Pocock. La licence MIT demande aussi de
joindre celle d'Alireza Rezvani, recopiée ci-dessous du `LICENSE` amont.

```
MIT License

Copyright (c) 2025 Alireza Rezvani

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
