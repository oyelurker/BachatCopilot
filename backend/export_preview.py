"""Export the offline fixture preview from the same engines used by pytest."""

import json
from bachatcopilot.common import ROOT, load_corpus, read_json
from bachatcopilot.demos import DEMO_IDS, load_demo


def main():
    corpus = load_corpus()
    demos = [load_demo(demo_id, corpus) for demo_id in DEMO_IDS]
    config = read_json(ROOT / "config/languages.json")
    target = ROOT / "frontend/generated/demos.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps({"demos": demos, "corpus": corpus, "config": config}, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
