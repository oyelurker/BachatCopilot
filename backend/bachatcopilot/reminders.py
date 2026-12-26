"""Mayura and Bulbul actions for a payment reminder."""

from itertools import chain
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.sarvam import make_client
from app.sarvam.tts import TONES, stream_audio

from .translation import Language, Translation, translate_text, verify_placeholders

router = APIRouter(prefix="/api/split/reminder")
TEMPLATES = {
    "en-IN": "Hi {{FRIEND}}, could you send your share of {{AMOUNT}} when you get a chance? Thanks!",
    "hi-IN": "नमस्ते {{FRIEND}}, समय मिले तो कृपया अपना {{AMOUNT}} का हिस्सा भेज दें। धन्यवाद!",
}


REMINDER_BODY = {
    "en-IN": "Please send your share when you get a chance. Thank you!",
    "hi-IN": "समय मिले तो कृपया अपना हिस्सा भेज दें। धन्यवाद!",
}

# Keep payment details in app-owned text so Mayura never rewrites their slots.
REMINDER_LABELS = {
    "en-IN": ("Hi", "Your share"),
    "hi-IN": ("नमस्ते", "आपका हिस्सा"),
    "te-IN": ("నమస్కారం", "మీ వాటా"),
    "ta-IN": ("வணக்கம்", "உங்கள் பங்கு"),
    "mr-IN": ("नमस्कार", "तुमचा हिस्सा"),
    "bn-IN": ("নমস্কার", "আপনার ভাগ"),
}


class ReminderTranslation(BaseModel):
    source_language: Literal["en-IN", "hi-IN"] = "en-IN"
    target_language: Language


@router.post("/translate")
def translate_reminder(body: ReminderTranslation):
    source, target = body.source_language, body.target_language
    original = {"text": TEMPLATES[source], "language": source}
    if source == target:
        return {**original, "mode": "unchanged"}

    result = translate_text(Translation(
        text=REMINDER_BODY[source], source_language=source,
        target_language=target, mode="modern-colloquial",
    ), make_client(), payment_template=True)
    if result["mode"] != "live":
        return {**original, "mode": result["mode"]}

    greeting, share_label = REMINDER_LABELS[target]
    text = f"{greeting} {{{{FRIEND}}}},\n{result['text']}\n{share_label}: {{{{AMOUNT}}}}"
    try:
        verify_placeholders(original["text"], text)
    except ValueError:
        return {**original, "mode": "fallback"}
    return {**result, "text": text}


class ReminderSpeech(BaseModel):
    text: str = Field(min_length=1, max_length=500, pattern=r"\S")
    language: Language


@router.post("/speech")
def speak_reminder(body: ReminderSpeech):
    client = make_client()
    if not client:
        raise HTTPException(503, "Live voice is unavailable. Copy the reminder text instead.")
    if "upi://" in body.text.casefold():
        raise HTTPException(422, "Remove the payment link from the spoken reminder.")
    delivery = TONES["polite"]
    model = "bulbul:v4-flash"
    if body.language not in {"en-IN", "hi-IN"}:
        model = "bulbul:v3"
        delivery = {**delivery, "speaker": "simran"}
    stream = stream_audio(client, body.text, body.language, "polite", {}, model=model, delivery=delivery)
    try:
        first = next(stream)
    except Exception as exc:
        raise HTTPException(502, "Sarvam voice is unavailable. The reminder text is ready to share.") from exc

    def chunks():
        try:
            yield from chain((first,), stream)
        finally:
            stream.close()

    return StreamingResponse(chunks(), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
