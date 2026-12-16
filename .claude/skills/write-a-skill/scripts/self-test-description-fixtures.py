#!/usr/bin/env python3
"""Rejoue les fixtures verte/rouge du contrôle first_sentence_has_action_verb. Exit 0 = 2/2 PASS."""
import subprocess, sys, pathlib
here = pathlib.Path(__file__).resolve().parent
def check(f, attendu_pass, regle='first_sentence_has_action_verb'):
    out = subprocess.run([sys.executable, str(here/'skill_description_validator.py'), str(here.parent/'fixtures'/'validator-description'/f)],
                         capture_output=True, text=True).stdout
    ligne = [l for l in out.splitlines() if regle in l]
    est_pass = bool(ligne) and 'PASS' in ligne[0]
    ok = est_pass == attendu_pass
    print(f"{'PASS' if ok else 'FAIL'} fixture {f} — verbe détecté={est_pass}, attendu={attendu_pass}")
    return ok
r = [check('verte.md', True), check('rouge.md', False),
     check('verte-trigger-fr.md', True, 'explicit_trigger'), check('rouge-trigger.md', False, 'explicit_trigger')]
print("SELF-TEST FIXTURES DESCRIPTION : " + ("4/4 PASS" if all(r) else "FAIL"))
sys.exit(0 if all(r) else 1)
