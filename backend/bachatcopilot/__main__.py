"""Replay a known synthetic case using the same public engine functions as the API."""

import argparse
from datetime import date
import json
import sys

from .agreements import analyze_agreement
from .bills import analyze_bill
from .common import ROOT, load_corpus, read_json


def main():
    parser = argparse.ArgumentParser(description="BachatCopilot offline demo")
    parser.add_argument("demo", choices=sorted(path.stem for path in (ROOT / "fixtures").glob("*.json")))
    parser.add_argument("--apply-demo", action="store_true", help="Apply the fixture's approved choices")
    parser.add_argument("--language", choices=["en-IN", "hi-IN"])
    args = parser.parse_args()
    doc = read_json(ROOT / "fixtures" / f"{args.demo}.json")
    corpus = load_corpus()
    language = args.language or read_json(ROOT / "config/languages.json")["default_script"]
    if doc["domain"] == "agreement":
        result = analyze_agreement(doc, corpus)
    else:
        actions = doc["demo_actions"] if args.apply_demo else {}
        result = analyze_bill(doc, corpus, actions, as_of=date.fromisoformat(doc["date"]))
    result["case"] = doc["title"]
    result["synthetic"] = True
    if args.apply_demo and result["status"] == "ready":
        result["demo_script"] = doc["scripts"][language]
    ids = {key for row in result.get("findings", []) for key in row["references"]}
    result["sources"] = [ref for ref in corpus if ref["id"] in ids]
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
