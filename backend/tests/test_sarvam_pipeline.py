"""Verify SDK boundaries, OCR review and the keyless API without paid requests."""

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.sarvam.extract import extract_bill, normalize_bill
from app.sarvam.llm import complete, map_rows, scripts_for
from app.sarvam.prism import classify
from app.sarvam.scans import FIXTURE
from app.sarvam.tts import stream_audio
from bachatcopilot.api import app
from bachatcopilot.bills import analyze_bill


def annotation(confidence=0.99):
    return {"confidence": confidence, "sources": [{"page_num": 1, "region_norm": [0.1, 0.2, 0.3, 0.4]}]}


def test_extract_submission_and_field_annotations():
    provider = Mock()
    provider.doc_ai.extract.return_value.job_id = "job-test"
    provider.doc_ai.get_status.return_value.status = "completed"
    provider.doc_ai.get_results.return_value = SimpleNamespace(
        result={"items": [{"item_name": "Grip cover", "qty": 1, "amount": 154}], "printed_total": 154},
        annotations={"items": [{"item_name": annotation(), "qty": annotation(), "amount": annotation(0.2)}],
                     "printed_total": annotation()}, usage={"pages_total": 1},
    )
    trace = {}
    bill = asyncio.run(extract_bill(provider, "test.pdf", b"fixture", "application/pdf", "scan-test", "en-IN", trace))
    request = provider.doc_ai.extract.call_args.kwargs
    assert json.loads(request["schema"])["type"] == "object"
    assert request["idempotency_key"] == "scan-test"
    assert request["file"][0][::2] == ("test.pdf", "application/pdf")
    provider.doc_ai.get_results.assert_called_once_with(job_id="job-test")
    assert bill["lines"][0]["evidence"]["amount"] == {
        "confidence": 0.2, "page_num": 1, "bbox_norm": [0.1, 0.2, 0.3, 0.4],
    }
    assert analyze_bill(bill, [])["status"] == "review"
    assert trace["extract_usage"]["pages_total"] == 1


def test_null_amount_survives_to_review():
    bill = normalize_bill({"items": [{"item_name": "Grip", "qty": 1, "amount": None}]}, {})
    assert bill["lines"][0]["line_paise"] is None
    assert analyze_bill(bill, [])["proposed_paise"] is None


def test_prism_threshold_uses_probability():
    provider = Mock()
    provider.decisions.create.return_value.answers = {
        "a": SimpleNamespace(choice="optional_upsell", probabilities={"optional_upsell": 0.79}, confidence=0.99),
        "b": SimpleNamespace(choice="optional_upsell", probabilities={"optional_upsell": 0.92}, confidence=0.1),
    }
    results = classify(provider, [{"id": "a", "description": "One"}, {"id": "b", "description": "Two"}])
    request = provider.decisions.create.call_args.kwargs
    assert isinstance(request["state"], list)
    assert list(request["questions"]) == ["a", "b"]
    assert results["a"]["label"] == "unclear"
    assert results["b"]["label"] == "optional_upsell"


def test_explicitly_elective_polish_uses_alias_without_105b():
    provider = Mock()
    row = {"id": "a", "description": "Cosmetic polish (elective)", "facts": {}}
    map_rows(provider, [row])
    assert row["canonical_key"] == "cosmetic_polish"
    provider.chat.completions_v2.assert_not_called()


def test_105b_structured_response_and_bound_amounts(corpus):
    provider = Mock()
    provider.chat.completions_v2.return_value.choices = [
        SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"key":"unknown"}')),
    ]
    assert complete(provider, "mapping", "Map this.", {"key": {"type": "string"}}, 50) == {"key": "unknown"}
    request = provider.chat.completions_v2.call_args.kwargs
    assert request["reasoning_effort"] is None and request["max_tokens"] == 50
    assert request["response_format"]["json_schema"]["strict"]
    scripts = scripts_for({"status": "ready", "proposed_paise": 80400,
                           "findings": [{"action": "reference", "references": ["honda-grip-type2"]}]},
                          corpus, {"en-IN_firm": "Pay ₹9,000."})
    for variants in scripts.values():
        for line in variants.values():
            assert "₹54" in line and "₹804" in line and "₹9,000" not in line


def test_stream_timing_and_tone(monkeypatch):
    monkeypatch.delenv("SARVAM_TTS_MODEL", raising=False)
    provider = Mock()
    provider.text_to_speech.convert_stream.return_value = iter([b"", b"mp", b"3"])
    trace = {}
    assert b"".join(stream_audio(provider, "Could we review this?", "hi-IN", "firm", trace)) == b"mp3"
    request = provider.text_to_speech.convert_stream.call_args.kwargs
    assert request["speaker"] == "simran_enhi_banking_expressive"
    assert request["speech_sample_rate"] == 22050
    assert request["model"] == "bulbul:v4-flash" and request["enable_preprocessing"]
    assert request["language_code"] == "hi-IN"
    assert trace["status"] == "completed" and 0 <= trace["ttfb_ms"] <= trace["total_ms"]


def test_keyless_api_preserves_fixture(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    with TestClient(app) as client:
        assert client.get("/api/demos/activa-service").json()["analysis"]["proposed_paise"] == 80400
        start = client.post("/api/scans", files={"file": ("bill.pdf", FIXTURE.read_bytes(), "application/pdf")})
        assert start.status_code == 202 and start.json()["status"] == "processing"
        result = client.get("/api/scans/" + start.json()["scan_id"]).json()
        assert result["mode"] in {"offline_fixture", "live_replay"}
        assert result["status"] == "ready"
        assert client.post("/api/scans", files={"file": ("bill.pdf", b"other bill", "application/pdf")}).status_code == 503
