import json
from datetime import date
import subprocess
import sys
from urllib.parse import urlparse

import pytest

from bachatcopilot.common import ROOT, read_json


def test_corpus_has_dated_external_anchors(corpus):
    for ref in corpus:
        assert ref["issuer"] and ref["anchor"]
        assert urlparse(ref["source"]).scheme == "https"
        date.fromisoformat(ref["checked_on"])
        if "max_paise" in ref:
            assert type(ref["min_paise"]) is type(ref["max_paise"]) is int
            assert 0 <= ref["min_paise"] <= ref["max_paise"]
            assert ref["checked_on"] <= ref["review_by"]


def test_language_priority():
    config = read_json(ROOT / "config/languages.json")
    assert config["product"] == "BachatCopilot"
    assert all(config[key] == "en-IN" for key in ("default_ui", "default_script", "default_tts", "primary_demo"))
    assert {lang["id"]: lang["tier"] for lang in config["languages"]} == {
        "en-IN": "primary", "hi-IN": "secondary"}


def test_honda_evidence_metadata(corpus):
    reference = next(row for row in corpus if row["id"] == "honda-grip-type2")
    assert reference["part_number"] == reference["criteria"]["sku"] == "08301K0PH01"
    assert reference["fitment"] == "Activa 125 and Activa models"
    assert reference["max_paise"] == 5400
    screenshot = reference["evidence_screenshot"]
    assert screenshot["path"].endswith("honda-grip-cover-mrp.png")
    assert screenshot["status"] in {"pending_capture", "captured"}
    if screenshot["status"] == "captured":
        assert (ROOT / "frontend/public" / screenshot["path"].lstrip("/")).is_file()
    assert (ROOT / "frontend/public/evidence/activa-grip-crop.png").is_file()


@pytest.mark.parametrize("case", ["activa-service", "ac-refill", "pg-agreement"])
@pytest.mark.parametrize("lang", [None, "hi-IN"])
def test_cli_replays_synthetic_document(case, lang):
    doc = read_json(ROOT / "fixtures" / f"{case}.json")
    assert doc["locale"] == "en-IN" and doc["synthetic"]
    assert (ROOT / "fixtures/documents" / f"{case}.pdf").read_bytes().startswith(b"%PDF-")
    command = [sys.executable, "-m", "bachatcopilot", case, "--apply-demo"]
    if lang:
        command.extend(["--language", lang])
    result = json.loads(subprocess.check_output(command, cwd=ROOT / "backend", encoding="utf-8"))

    assert result["status"] == "ready"
    assert result["demo_script"] == doc["scripts"][lang or "en-IN"]
