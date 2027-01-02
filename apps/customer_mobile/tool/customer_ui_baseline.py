#!/usr/bin/env python3
"""Visual review evidence: compare approved stable screenshot hashes.

No credentials, no application changes, and no automatic baseline approval.
Only stable, explicitly selected fixtures are hard-compared. Candidate evidence
contains every captured screen, including dynamic content for human review.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys


def screenshot_manifest(screens):
    result = {}
    for path in sorted(screens.glob("*.png")):
        data = path.read_bytes()
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"Invalid PNG: {path.name}")
        result[path.name] = hashlib.sha256(data).hexdigest()
    if not result:
        raise ValueError("No screenshot evidence was captured")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["compare", "record"])
    parser.add_argument("--screens", type=Path, required=True)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--stable-screen", action="append", default=[])
    args = parser.parse_args()
    actual = screenshot_manifest(args.screens)
    if args.candidate:
        args.candidate.parent.mkdir(parents=True, exist_ok=True)
        args.candidate.write_text(json.dumps(actual, indent=2) + "\n")
    if args.action == "record":
        if not args.stable_screen:
            parser.error("Explicitly name stable screenshots with --stable-screen")
        missing = sorted(set(args.stable_screen) - actual.keys())
        if missing:
            parser.error(f"Missing approved screenshot(s): {', '.join(missing)}")
        args.baseline.parent.mkdir(parents=True, exist_ok=True)
        args.baseline.write_text(json.dumps(
            {name: actual[name] for name in sorted(set(args.stable_screen))},
            indent=2) + "\n")
        print("Baseline recorded. Review and commit this file in a UI approval PR.")
        return 0
    if not args.baseline.exists():
        print("NOTICE: Visual golden baseline not yet approved. Review the full PNG evidence; no pixel assertion was performed.")
        return 0
    baseline = json.loads(args.baseline.read_text())
    if not isinstance(baseline, dict) or not baseline:
        raise ValueError("Approved baseline must contain at least one screenshot hash")
    missing = sorted(baseline.keys() - actual.keys())
    changed = sorted(name for name in baseline.keys() & actual.keys()
                     if baseline[name] != actual[name])
    for name in missing:
        print(f"MISSING {name}", file=sys.stderr)
    for name in changed:
        print(f"CHANGED {name}", file=sys.stderr)
    if missing or changed:
        print("Review the candidate PNGs and intentionally approve any baseline changes.", file=sys.stderr)
        return 1
    print(f"All {len(baseline)} approved stable screenshots match.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
