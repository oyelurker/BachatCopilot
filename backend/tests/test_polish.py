import base64
import io
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from bachatcopilot import translation
from bachatcopilot.api import app

client = TestClient(app)
DAY = {"day": "2026-12-25"}


def ledger(*rows):
    return {"entries": [{"merchant": name, "category": category, "date": day, "amount_paise": amount}
                        for name, category, day, amount in rows], "savings": {}, "reviews": {}}


def test_recurring_uses_known_merchants_and_matching_monthly_cycles():
    result = client.post("/api/ledger/summary", params=DAY, json=ledger(
        ("PG Rent", "Rent", "2026-12-01", 950000), ("Jio", "Bills", "2026-12-03", 34900),
        ("Netflix", "Bills", "2026-12-03", 19900), ("Gym", "Bills", "2026-11-02", 99900),
        (" GYM ", "Bills", "2026-12-02", 99900), ("Swiggy", "Food", "2026-12-03", 38500),
        ("Swiggy", "Food", "2026-11-03", 45000), ("Netflix", "Bills", "2026-12-30", 19900),
    )).json()
    assert result["recurring"]["total_paise"] == 1104700
    assert [(row["merchant"], row["kind"]) for row in result["recurring"]["items"]] == [
        ("PG Rent", "Rent"), ("GYM", "Recurring"), ("Jio", "Mobile"), ("Netflix", "OTT"),
    ]


def test_upi_qr_contains_exact_share_uri_and_valid_image():
    result = client.post("/api/split/calculate", json={
        "amount_paise": 101, "names": ["Tara", "Dev"], "payee": {"name": "A & B", "vpa": "collector@bank"},
    })
    assert result.status_code == 200
    for person, amount in zip(result.json()["people"], ("0.51", "0.50")):
        uri, qr = person["upi"]["uri"], person["upi"]["qr"]
        parts = urlsplit(uri)
        assert parts.scheme == "upi" and parts.netloc == "pay"
        assert parse_qs(parts.query) == {"pa": ["collector@bank"], "pn": ["A & B"], "am": [amount], "cu": ["INR"]}
        assert "pn=A%20%26%20B" in uri
        assert qr.startswith("data:image/png;base64,")
        with Image.open(io.BytesIO(base64.b64decode(qr.split(",")[1]))) as image:
            assert image.format == "PNG" and image.width == image.height
            image.verify()


def test_upi_rejects_injected_fields_and_omits_zero_requests():
    body = {"amount_paise": 1, "names": ["Tara", "Dev"], "payee": {"name": "Asha", "vpa": "a@bank&am=50"}}
    assert client.post("/api/split/calculate", json=body).status_code == 422
    body["payee"]["vpa"] = "a@bank"
    result = client.post("/api/split/calculate", json=body).json()
    assert result["people"][1] == {"name": "Dev", "amount_paise": 0}


@pytest.mark.parametrize(("message","expected"), [
    ("Switch to Hindi", {"type": "set_language", "language": "hi-IN"}),
    ("Set language to Telugu.", {"type": "set_language", "language": "te-IN"}),
    ("Set personality to Bestie", {"type": "set_personality", "personality": "bestie"}),
])
def test_chat_ui_actions_do_not_create_budget_proposals(monkeypatch, message, expected):
    def forbidden():
        pytest.fail("UI-only commands must not invoke the provider")
    monkeypatch.setattr("bachatcopilot.assistant.make_client", forbidden)
    result = client.post("/api/assistant/chat", json={
        "ledger_snapshot": ledger(), "personality": "cfo", "language": "en-IN", "message": message,
    }).json()
    assert result["ui_action"] == expected and result["proposed_action"] is None


def test_translation_offline_preserves_source_and_language(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    request = {"text": "Rent is ₹9,500.", "source_language": "en-IN", "target_language": "ta-IN"}
    assert client.post("/api/translate", json=request).json() == {
        "text": request["text"], "language": "en-IN", "mode": "offline",
    }
    request["target_language"] = "fr-FR"
    assert client.post("/api/translate", json=request).status_code == 422


@pytest.mark.parametrize(("output","mode"), [("किराया ₹9,500 है।", "live"), ("किराया ₹950 है।", "fallback")])
def test_mayura_translation_never_replaces_numeric_values(monkeypatch, output, mode):
    def translate(**kwargs):
        assert kwargs["model"] == "mayura:v1" and kwargs["numerals_format"] == "international"
        return SimpleNamespace(translated_text=output)
    monkeypatch.setattr(translation, "make_client", lambda: SimpleNamespace(text=SimpleNamespace(translate=translate)))
    source = "Rent is ₹9,500."
    response = client.post("/api/translate", json={"text": source, "source_language": "en-IN", "target_language": "hi-IN"}).json()
    assert response["mode"] == mode
    assert response["text"] == (output if mode == "live" else source)
