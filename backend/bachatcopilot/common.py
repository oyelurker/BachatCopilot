"""Validation shared by normalized extraction fixtures and future API adapters."""

import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REVIEW_CONFIDENCE_BPS = 9000


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def load_corpus():
    records = [row for path in sorted((ROOT / "corpus").glob("*.json")) for row in read_json(path)]
    unique_ids(records)
    return records


def unique_ids(records):
    ids = [row["id"] for row in records]
    if any(not isinstance(key, str) or not key for key in ids) or len(ids) != len(set(ids)):
        raise ValueError("Expected unique nonempty IDs")


def integer(value, name, minimum=0, maximum=None):
    if type(value) is not int or value < minimum or (maximum is not None and value > maximum):
        raise ValueError(f"Invalid integer for {name}")
    return value


def reliable(row, field="confidence_bps"):
    # Adapters supply the minimum confidence across the fields used in a decision.
    return integer(row.get(field, 0), field, maximum=10000) >= REVIEW_CONFIDENCE_BPS


def applicable(record, facts, as_of):
    checked = date.fromisoformat(record["checked_on"])
    expiry = record.get("review_by")
    return (
        checked <= as_of
        and (expiry is None or as_of <= date.fromisoformat(expiry))
        and all(facts.get(key) == value for key, value in record["criteria"].items())
    )
