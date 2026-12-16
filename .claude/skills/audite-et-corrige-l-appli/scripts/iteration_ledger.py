#!/usr/bin/env python3
"""iteration_ledger.py — Journal de convergence pour la boucle audit/correction.

Tient l'état des anomalies entre les itérations afin de :
  - BORNER la boucle (arrêt à N_max sans convergence → escalade) ;
  - détecter les RÉGRESSIONS (une anomalie fermée qui se rouvre) ;
  - rendre un verdict déterministe CONTINUE / STOP / ESCALATE.

Persistance : un fichier JSON (défaut ./.audit_ledger.json). Stdlib uniquement.

Sous-commandes :
    open   --id ID --sev {low,medium,high,critical} --iter N   ouvre/rouvre une anomalie
    close  --id ID --iter N                                     ferme une anomalie
    status --max-iter N [--threshold SEV] [--output {text,json}] verdict de convergence
    reset                                                        repart d'un ledger vide
    self-test                                                    scénario embarqué (sans argument)

`status --output json` rend un verdict structuré et machine-exploitable (verdict,
restantes ≥ seuil, régressions) pour piloter la boucle de façon déterministe.
`self-test` tourne sans argument sur un cas témoin et vérifie open/close/régression/
bornage — il sert d'auto-validation reproductible du ledger.

Exemples :
    python iteration_ledger.py open  --id BUG-123 --sev high --iter 1
    python iteration_ledger.py close --id BUG-123 --iter 2
    python iteration_ledger.py status --max-iter 5 --threshold medium
    python iteration_ledger.py status --max-iter 5 --threshold medium --output json
    python iteration_ledger.py self-test
"""

import argparse
import json
import os
import sys

SEVERITY_ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}
DEFAULT_FILE = ".audit_ledger.json"


def load(path):
    if not os.path.isfile(path):
        return {"anomalies": {}}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if not isinstance(data, dict) or "anomalies" not in data:
            return {"anomalies": {}}
        return data
    except (ValueError, OSError):
        # Ledger corrompu ou illisible : on repart proprement plutôt que de planter.
        return {"anomalies": {}}


def save(path, data):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2, sort_keys=True)


def _bump_iter(data, n):
    """Avance le compteur d'itération courante (monotone)."""
    data["current_iter"] = max(data.get("current_iter", 0), n)


def cmd_open(data, args):
    _bump_iter(data, args.iter)
    a = data["anomalies"].get(args.id)
    if a is None:
        data["anomalies"][args.id] = {
            "sev": args.sev, "state": "open",
            "opened_iter": args.iter, "closed_iter": None, "reopens": 0,
        }
        return f"[OPEN] {args.id} ({args.sev}) ouverte à l'itération {args.iter}"
    if a["state"] == "closed":
        a["state"] = "open"
        a["sev"] = args.sev
        a["reopens"] += 1
        a["closed_iter"] = None
        return (f"[REGRESSION] {args.id} rouverte à l'itération {args.iter} "
                f"(régression n°{a['reopens']}) → priorité haute")
    a["sev"] = args.sev
    return f"[OPEN] {args.id} déjà ouverte (gravité mise à jour : {args.sev})"


def cmd_close(data, args):
    _bump_iter(data, args.iter)
    a = data["anomalies"].get(args.id)
    if a is None:
        return f"[WARN] {args.id} inconnue — rien à fermer"
    a["state"] = "closed"
    a["closed_iter"] = args.iter
    return f"[CLOSE] {args.id} fermée à l'itération {args.iter}"


def compute_status(data, threshold_name, max_iter):
    """Calcul déterministe du verdict. Source unique pour les rendus text ET json."""
    threshold = SEVERITY_ORDER.get(threshold_name, 0)
    anomalies = data["anomalies"]
    open_relevant = [
        (i, a) for i, a in anomalies.items()
        if a["state"] == "open" and SEVERITY_ORDER.get(a["sev"], 0) >= threshold
    ]
    regressions = sorted(i for i, a in anomalies.items() if a.get("reopens", 0) > 0)
    current_iter = data.get("current_iter", 0)

    if not open_relevant:
        verdict = "STOP"
        reason = "0 anomalie ouverte au-dessus du seuil → confirmer puis clore la boucle"
    elif current_iter >= max_iter:
        verdict = "ESCALATE"
        reason = (f"borne atteinte (itération {current_iter}/{max_iter}) avec "
                  f"{len(open_relevant)} anomalie(s) restante(s) → escalade humaine")
    else:
        verdict = "CONTINUE"
        reason = (f"{len(open_relevant)} anomalie(s) ≥ seuil restante(s), "
                  f"itération {current_iter}/{max_iter}")

    remaining = [
        {"id": i, "sev": a["sev"], "regression": a.get("reopens", 0) > 0}
        for i, a in sorted(open_relevant, key=lambda t: -SEVERITY_ORDER.get(t[1]["sev"], 0))
    ]
    return {
        "verdict": verdict,
        "reason": reason,
        "current_iter": current_iter,
        "max_iter": max_iter,
        "threshold": threshold_name,
        "remaining": remaining,
        "regressions": regressions,
    }


def render_status_text(result):
    lines = [f"VERDICT : {result['verdict']}", result["reason"], ""]
    if result["remaining"]:
        lines.append("Restantes ≥ seuil :")
        for a in result["remaining"]:
            tag = "  (régression)" if a["regression"] else ""
            lines.append(f"  - {a['id']} [{a['sev']}]{tag}")
    if result["regressions"]:
        lines.append("")
        lines.append(f"Régressions rencontrées : {', '.join(result['regressions'])}")
    return "\n".join(lines)


def cmd_status(data, args):
    result = compute_status(data, args.threshold, args.max_iter)
    if getattr(args, "output", "text") == "json":
        return json.dumps(result, ensure_ascii=False, indent=2)
    return render_status_text(result)


def _safe_print(text):
    try:
        print(text)
    except BrokenPipeError:
        try:
            sys.stdout.close()
        except OSError:
            pass


def self_test():
    """Scénario témoin reproductible : valide open/close/régression/bornage/seuil.

    Tourne entièrement en mémoire (aucun fichier touché). Retour 0 si tout passe.
    """
    from argparse import Namespace

    data = {"anomalies": {}}
    checks = []

    cmd_open(data, Namespace(id="BUG-A", sev="high", iter=1))
    cmd_open(data, Namespace(id="BUG-B", sev="low", iter=1))
    r = compute_status(data, "medium", 5)
    checks.append(("CONTINUE avec 1 restante ≥ medium (BUG-B low filtrée)",
                   r["verdict"] == "CONTINUE" and [x["id"] for x in r["remaining"]] == ["BUG-A"]))

    cmd_close(data, Namespace(id="BUG-A", iter=2))
    r = compute_status(data, "medium", 5)
    checks.append(("STOP quand 0 anomalie ouverte ≥ seuil",
                   r["verdict"] == "STOP" and not r["remaining"]))

    cmd_open(data, Namespace(id="BUG-A", sev="critical", iter=3))
    r = compute_status(data, "medium", 5)
    checks.append(("régression détectée à la réouverture",
                   r["regressions"] == ["BUG-A"] and r["remaining"][0]["regression"] is True))

    cmd_open(data, Namespace(id="BUG-C", sev="high", iter=5))
    r = compute_status(data, "medium", 5)
    checks.append(("ESCALATE quand la borne N_max est atteinte",
                   r["verdict"] == "ESCALATE"))

    ok = all(passed for _, passed in checks)
    for label, passed in checks:
        _safe_print(f"  [{'PASS' if passed else 'FAIL'}] {label}")
    _safe_print(f"\nSELF-TEST : {'PASS' if ok else 'FAIL'}")
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description="Ledger de convergence audit/correction.")
    ap.add_argument("--file", default=DEFAULT_FILE, help="chemin du ledger JSON")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_open = sub.add_parser("open", help="ouvrir/rouvrir une anomalie")
    p_open.add_argument("--id", required=True)
    p_open.add_argument("--sev", required=True, choices=list(SEVERITY_ORDER))
    p_open.add_argument("--iter", required=True, type=int)

    p_close = sub.add_parser("close", help="fermer une anomalie")
    p_close.add_argument("--id", required=True)
    p_close.add_argument("--iter", required=True, type=int)

    p_status = sub.add_parser("status", help="verdict de convergence")
    p_status.add_argument("--max-iter", required=True, type=int)
    p_status.add_argument("--threshold", default="low", choices=list(SEVERITY_ORDER))
    p_status.add_argument("--output", default="text", choices=("text", "json"),
                          help="rendu humain (text) ou structuré machine (json)")

    sub.add_parser("reset", help="repartir d'un ledger vide")
    sub.add_parser("self-test", help="scénario embarqué d'auto-validation (sans argument)")

    args = ap.parse_args()

    if args.cmd == "self-test":
        return self_test()

    data = load(args.file)

    if args.cmd == "reset":
        data = {"anomalies": {}}
        save(args.file, data)
        _safe_print("[RESET] ledger vidé")
        return 0

    handler = {"open": cmd_open, "close": cmd_close, "status": cmd_status}[args.cmd]
    out = handler(data, args)
    if args.cmd in ("open", "close"):
        save(args.file, data)
    _safe_print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
