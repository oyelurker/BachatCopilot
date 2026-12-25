import re
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from bachatcopilot import assistant
from bachatcopilot.api import app

DAY = "2026-12-25"
client = TestClient(app)


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)


def context(personality="cfo", language="en-IN"):
    state = {"entries": [{"date": DAY, "category": "Food", "amount_paise": 700000}],
             "savings": {"activa": 35000}, "reviews": {}}
    return {"ledger_snapshot": state, "personality": personality, "language": language}


@pytest.mark.parametrize("amount", [False, "24500", 245.5, 0, -50])
def test_voice_rejects_invalid_paise(amount):
    with pytest.raises(ValidationError):
        assistant.VoiceExpense(merchant="Swiggy", category="Food", amount_paise=amount, note="", confidence=.9)


@pytest.mark.parametrize("amount,valid", [(24550, True), ("24550", False)])
def test_voice_route_validates_model_output(monkeypatch, amount, valid):
    def transcribe(**args):
        assert args["model"] == "saaras:v4"
        assert args["mode"] == "codemix" and "Swiggy" in args["keyterms"]
        assert args["file"][2] == "audio/webm"
        return SimpleNamespace(transcript="Paid 245 rupees and 50 paise to Swiggy")
    monkeypatch.setattr(assistant, "make_client", lambda: SimpleNamespace(speech_to_text=SimpleNamespace(transcribe=transcribe)))
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "merchant": "Swiggy", "category": "Food", "amount_paise": amount, "note": "", "confidence": .9})
    payload = client.post("/api/ledger/voice-log", files={"file": ("voice.webm", b"audio", "audio/webm")}).json()
    assert bool(payload["expense"]) == valid
    assert "Swiggy" in payload["transcript"]


def test_offline_voice_samples():
    expense = client.post("/api/ledger/voice-log", data={"sample": "true"}).json()
    question = client.post("/api/ledger/voice-log", data={"purpose": "assistant", "sample": "true"}).json()
    assert expense["mode"] == question["mode"] == "sample"
    assert expense["expense"]["amount_paise"] == 24550
    assert question["expense"] is None and "Shift" in question["transcript"]


@pytest.mark.parametrize("message", [
    "Shift INR 5000 from Shopping to Food.", "Shift ₹100 from Food to Food.",
    "Set Food budget to -₹100.", "Set Food budget to ₹-100.",
])
def test_chat_filters_invalid_proposals(message):
    result = client.post("/api/assistant/chat", params={"day": DAY}, json={**context(), "message": message})
    assert result.status_code == 200
    assert result.json()["proposed_action"] is None


@pytest.mark.parametrize(("message","kind","food","shopping"), [
    ("Shift INR 500 from Shopping to Food.", "shift_budget", 600000, 150000),
    ("Shopping category से Food category में पाँच सौ रुपये shift कर दो।", "shift_budget", 600000, 150000),
    ("Shopping से Food में ₹५०० शिफ्ट कर दो।", "shift_budget", 600000, 150000),
    ("Set Food budget to ₹0.", "update_budget", 0, 200000),
])
def test_budget_approval(message, kind, food, shopping):
    params = {"day": DAY}
    ctx = context()
    proposal = client.post("/api/assistant/chat", params=params, json={**ctx, "message": message}).json()
    assert proposal["proposed_action"]["type"] == kind
    request = {"ledger_snapshot": ctx["ledger_snapshot"], "month": proposal["month"],
               "expected_limits": proposal["expected_limits"], "action": proposal["proposed_action"]}
    limits = client.post("/api/assistant/apply", params=params, json=request).json()["limits"]
    assert limits["Food"] == food and limits["Shopping"] == shopping
    request["ledger_snapshot"]["budgets"] = {proposal["month"]: limits}
    assert client.post("/api/assistant/apply", params=params, json=request).status_code == 409
    result = client.post("/api/ledger/summary", params=params, json=request["ledger_snapshot"]).json()
    assert result["categories"][0]["budget"] == food


def test_apply_rejects_bypassed_out_of_bounds_action():
    ctx = context()
    snapshot = ctx["ledger_snapshot"]
    proposal = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": "Budget?"}).json()
    request = {"ledger_snapshot": snapshot, "month": proposal["month"], "expected_limits": proposal["expected_limits"],
               "action": {"type": "shift_budget", "from_category": "Shopping", "to_category": "Food", "amount_paise": 200001}}
    assert client.post("/api/assistant/apply", params={"day": DAY}, json=request).status_code == 422
    request["action"] = {"type": "update_budget", "category": "Food", "new_limit_paise": -1}
    assert client.post("/api/assistant/apply", params={"day": DAY}, json=request).status_code == 422


def test_live_placeholder_uses_readable_confirmation(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", lambda: object())
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "reply_text": "...", "speech_text": "...",
        "proposed_action": {"type": "shift_budget", "from_category": "Shopping",
                            "to_category": "Food", "amount_paise": 50000},
    })
    reply = client.post("/api/assistant/chat", params={"day": DAY},
                        json={**context(), "message": "Shift ₹500 from Shopping to Food."}).json()
    assert reply["proposed_action"]["amount_paise"] == 50000
    assert reply["speech_text"] == "Review the budget change below."


@pytest.mark.parametrize("language", ["en-IN", "hi-IN"])
def test_briefings_have_distinct_voices_and_grounded_numbers(language):
    results = [client.post("/api/assistant/briefing", params={"day": DAY},
                           json=context(tone, language)).json() for tone in assistant.PERSONALITY_VOICES]
    assert len({r["reply_text"] for r in results}) == 3
    assert len({r["delivery"]["pace"] for r in results}) == 3
    for result in results:
        text = result["speech_text"]
        assert len(re.split(r"[।.](?:\s+|$)", text)) == 4
        assert "₹350" in text and "₹1,500" in text and "Food" in text
        assert result["speech_id"] is None
