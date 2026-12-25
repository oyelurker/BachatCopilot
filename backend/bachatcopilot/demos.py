"""Offline demo payloads shared by FastAPI and the frontend build."""

from datetime import date

from .agreements import analyze_agreement
from .bills import analyze_bill
from .common import ROOT, read_json

DEMO_IDS = ("activa-service", "ac-refill", "pg-agreement")


def load_demo(demo_id, corpus):
    if demo_id not in DEMO_IDS:
        raise KeyError(demo_id)
    doc = read_json(ROOT / "fixtures" / f"{demo_id}.json")
    if doc["domain"] == "agreement":
        analysis = analyze_agreement(doc, corpus)
    else:
        analysis = analyze_bill(doc, corpus, doc["demo_actions"], as_of=date.fromisoformat(doc["date"]))
    return {"document": doc, "analysis": analysis, "mode": "offline_fixture"}
