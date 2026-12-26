"""Explicit Mayura translation with source-text fallback."""

import re
from collections import Counter, OrderedDict
from hashlib import sha256
from threading import Lock
from time import monotonic
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.sarvam import make_client, request_key

router = APIRouter(prefix="/api")
Language = Literal["en-IN", "hi-IN", "te-IN", "ta-IN", "mr-IN", "bn-IN"]
PLACEHOLDER = re.compile(r"\{\{[A-Z_]+\}\}")
SENTENCE = re.compile(r"(?<=[.!?।॥])\s+")
cache = OrderedDict()
cache_lock = Lock()


class Translation(BaseModel):
    text: str = Field(min_length=1, max_length=6000, pattern=r"\S")
    source_language: Language
    target_language: Language
    mode: Literal["formal", "modern-colloquial", "classic-colloquial", "code-mixed"] = "formal"
    output_script: Literal["fully-native", "roman"] = "fully-native"
    speaker_gender: Literal["Male", "Female"] = "Female"


def chunks(text):
    segments = []
    start = 0
    protected = list(re.finditer(r"\{\{.*?\}\}", text, re.DOTALL))
    for boundary in SENTENCE.finditer(text):
        if any(span.start() <= boundary.start() < span.end() for span in protected):
            continue
        segments.append(text[start:boundary.start()].strip())
        start = boundary.end()
    segments.append(text[start:].strip())
    result = []
    current = ""
    for sentence in filter(None, segments):
        if len(sentence) > 1000:
            raise ValueError("A sentence exceeds Mayura's input limit.")
        if current and len(current) + 1 + len(sentence) > 1000:
            result.append(current)
            current = ""
        current = f"{current} {sentence}" if current else sentence
    if current:
        result.append(current)
    return result


def numbers(text):
    return sorted(value.replace(",", "") for value in re.findall(r"\d+(?:,\d+)*(?:\.\d+)?", text))


def verify_placeholders(source, translated):
    expected = Counter(PLACEHOLDER.findall(source))
    remaining = PLACEHOLDER.sub("", translated)
    if Counter(PLACEHOLDER.findall(translated)) != expected or re.search(r"[{}\d₹]|\b(?:INR|Rs\.?)\b", remaining, re.I):
        raise ValueError("Translation altered the payment template.")


def translate_text(request, client, *, payment_template=False):
    source, target = request.source_language, request.target_language
    original = {"text": request.text, "language": source}
    if source == target:
        return {**original, "mode": "unchanged"}
    if not client:
        return {**original, "mode": "offline"}

    credential = request_key.get()
    scope = sha256(credential.encode()).digest() if credential else None
    key = (scope, request.text, source, target, request.mode, request.output_script,
           request.speaker_gender, payment_template)
    if scope:
        with cache_lock:
            saved = cache.get(key)
            if saved and saved[0] > monotonic():
                cache.move_to_end(key)
                return dict(saved[1])
    try:
        text, current = request.text, source
        path = ("en-IN", target) if source != "en-IN" and target != "en-IN" else (target,)
        for language in path:
            translated = []
            for part in chunks(text):
                result = client.text.translate(
                    input=part, source_language_code=current, target_language_code=language,
                    model="mayura:v1", mode=request.mode, numerals_format="international",
                    output_script=request.output_script if language == target else "fully-native",
                    speaker_gender=request.speaker_gender, request_options={"max_retries": 0},
                )
                output = (result.translated_text or "").strip()
                if not output:
                    raise ValueError("Empty translation")
                if payment_template:
                    verify_placeholders(part, output)
                translated.append(output)
            text, current = " ".join(translated), language
            if payment_template:
                verify_placeholders(request.text, text)
        if not payment_template and numbers(text) != numbers(request.text):
            raise ValueError("Translation changed a numeric value")
        result = {"text": text, "language": target, "mode": "live"}
        if scope:
            with cache_lock:
                cache[key] = (monotonic() + 900, result)
                cache.move_to_end(key)
                while len(cache) > 128:
                    cache.popitem(last=False)
        return result
    except Exception:
        return {**original, "mode": "fallback"}


@router.post("/translate")
def translate(request: Translation):
    return translate_text(request, make_client() if request.source_language != request.target_language else None)
