from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from fastapi.testclient import TestClient

from bachatcopilot import reminders
from bachatcopilot.api import app
from bachatcopilot.reminders import TEMPLATES
from bachatcopilot.translation import Translation, chunks, translate_text, verify_placeholders


@pytest.mark.parametrize("altered", [
    "Hi {{FRIEND}}, send Rs. 50.",
    "Hi {{FRIEND}}, send {{AMOUNT}} or ₹500.",
    "Hi {{FRIEND}}, send {{ AMOUNT }}.",
    "Hi {{FRIEND}}, send {{AMOUNT}} and {{AMOUNT}}.",
    "Hi {{FRIEND}}, send {{AMOUNT}}, then send ५०.",
])
def test_payment_template_rejects_corrupted_amounts(altered):
    with pytest.raises(ValueError):
        verify_placeholders(TEMPLATES["en-IN"], altered)


def test_payment_template_checks_the_first_hop_before_the_second():
    client = Mock()
    client.text.translate.return_value = SimpleNamespace(translated_text="Hi {{FRIEND}}, send ₹50.")
    source = TEMPLATES["hi-IN"]
    result = translate_text(Translation(text=source, source_language="hi-IN", target_language="ta-IN"),
                            client, payment_template=True)
    assert result == {"text": source, "language": "hi-IN", "mode": "fallback"}
    assert client.text.translate.call_count == 1


def test_payment_template_accepts_preserved_tokens_through_pivot():
    client = Mock()
    target = "வணக்கம் {{FRIEND}}, {{AMOUNT}} அனுப்புங்கள்."
    client.text.translate.side_effect = [SimpleNamespace(translated_text=TEMPLATES["en-IN"]),
                                         SimpleNamespace(translated_text=target)]
    result = translate_text(Translation(text=TEMPLATES["hi-IN"], source_language="hi-IN", target_language="ta-IN"),
                            client, payment_template=True)
    assert result == {"text": target, "language": "ta-IN", "mode": "live"}
    assert [call.kwargs["source_language_code"] for call in client.text.translate.call_args_list] == ["hi-IN", "en-IN"]


def test_sentence_chunking_keeps_placeholders_intact():
    first = "A" * 980 + "."
    second = "Please pay {{AMOUNT}}."
    assert chunks(first + " " + second) == [first, second]
    with pytest.raises(ValueError):
        chunks("A" * 995 + " {{AMOUNT}}.")

def test_reminder_keeps_the_name_and_amount_out_of_mayura(monkeypatch):
    provider = Mock()
    provider.text.translate.return_value = SimpleNamespace(
        translated_text="समय मिले तो कृपया अपना हिस्सा भेज दें। धन्यवाद!",
    )
    monkeypatch.setattr(reminders, "make_client", lambda: provider)
    result = TestClient(app).post("/api/split/reminder/translate", json={"target_language": "hi-IN"})
    assert result.json() == {
        "text": "नमस्ते {{FRIEND}},\nसमय मिले तो कृपया अपना हिस्सा भेज दें। धन्यवाद!\nआपका हिस्सा: {{AMOUNT}}",
        "language": "hi-IN",
        "mode": "live",
    }
    provider.text.translate.assert_called_once()
    assert provider.text.translate.call_args.kwargs["input"] == reminders.REMINDER_BODY["en-IN"]


@pytest.mark.parametrize("unsafe", ["कृपया ₹500 भेजें।", "कृपया {{AMOUNT}} भेजें।"])
def test_reminder_restores_the_full_template_on_unsafe_translation(monkeypatch, unsafe):
    provider = Mock()
    provider.text.translate.return_value = SimpleNamespace(translated_text=unsafe)
    monkeypatch.setattr(reminders, "make_client", lambda: provider)
    result = TestClient(app).post("/api/split/reminder/translate", json={"target_language": "hi-IN"})
    assert result.json() == {"text": TEMPLATES["en-IN"], "language": "en-IN", "mode": "fallback"}
