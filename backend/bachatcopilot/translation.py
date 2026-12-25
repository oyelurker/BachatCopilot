"""Mayura translation with an explicit source-text fallback."""

import re
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.sarvam import make_client

router = APIRouter(prefix="/api")
Language = Literal["en-IN", "hi-IN", "te-IN", "ta-IN", "mr-IN", "bn-IN"]


class Translation(BaseModel):
    text: str = Field(min_length=1, max_length=6000, pattern=r"\S")
    source_language: Language
    target_language: Language


def chunks(text):
    while len(text) > 1000:
        boundary = max(text.rfind(mark, 0, 1000) for mark in (". ", "। ", "? ", "! ", "\n"))
        end = boundary + 1 if boundary >= 0 else text.rfind(" ", 0, 1001)
        end = end if end > 0 else 1000
        yield text[:end].strip()
        text = text[end:].lstrip()
    if text:
        yield text


def numbers(text):
    return sorted(value.replace(",", "") for value in re.findall(r"\d+(?:,\d+)*(?:\.\d+)?", text))


@router.post("/translate")
def translate(request: Translation):
    source, target = request.source_language, request.target_language
    original = {"text": request.text, "language": source}
    if source == target:
        return {**original, "mode": "unchanged"}
    client = make_client()
    if not client:
        return {**original, "mode": "offline"}
    try:
        # Mayura documents English-to-Indic pairs. Use English as the pivot for Indic-to-Indic requests.
        text, current = request.text, source
        path = ("en-IN", target) if source != "en-IN" and target != "en-IN" else (target,)
        for language in path:
            translated = []
            for part in chunks(text):
                if part:
                    result = client.text.translate(input=part, source_language_code=current,
                                                   target_language_code=language, model="mayura:v1",
                                                   numerals_format="international")
                    if not result.translated_text or not result.translated_text.strip():
                        raise ValueError("Empty translation")
                    translated.append(result.translated_text.strip())
            text, current = " ".join(translated), language
        if numbers(text) != numbers(request.text):
            raise ValueError("Translation changed a numeric value")
        return {"text": text, "language": target, "mode": "live"}
    except Exception:
        return {**original, "mode": "fallback"}
