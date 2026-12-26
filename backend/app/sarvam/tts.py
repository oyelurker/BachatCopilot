"""Stream provider audio and publish timings independently of playback."""

import os
import time
from collections import OrderedDict
from hashlib import sha256
from threading import Lock

from . import request_key

cache = OrderedDict()
cache_lock = Lock()
MAX_AUDIO_BYTES = 1024 * 1024

TONES = {
    "polite": dict(speaker="ishita_enhi_customer", pace=0.95, pitch=0.0, loudness=1.0, temperature=0.50),
    "firm": dict(speaker="simran_enhi_banking_expressive", pace=1.08, pitch=-0.08, loudness=1.2, temperature=0.35),
}

PERSONALITY_VOICES = {
    "cfo": dict(speaker="simran_enhi_banking_expressive", pace=0.98, pitch=-0.10, loudness=1.02, temperature=0.30),
    "bestie": dict(speaker="ishita_enhi_customer", pace=1.03, pitch=0.11, loudness=0.94, temperature=0.65),
    "roast": dict(speaker="shubh_enhi_ads", pace=1.12, pitch=-0.03, loudness=1.16, temperature=0.78),
}


def stream_audio(client, text, language, tone, trace, *, model=None, delivery=None):
    start = time.perf_counter()
    trace.update(status="streaming", ttfb_ms=None, total_ms=None)
    settings = delivery or TONES[tone]
    model = model or os.getenv("SARVAM_TTS_MODEL", "bulbul:v4-flash")
    credential = request_key.get()
    scope = sha256(credential.encode()).digest() if credential else None
    cache_key = (scope, sha256(text.encode()).digest(), language, model, tuple(sorted(settings.items())))
    audio = bytearray()
    try:
        if scope:
            with cache_lock:
                saved = cache.get(cache_key)
                if saved and saved[0] > time.monotonic():
                    cache.move_to_end(cache_key)
                else:
                    saved = None
            if saved:
                trace.update(status="completed", ttfb_ms=0, cached=True)
                yield saved[1]
                return
        for chunk in client.text_to_speech.convert_stream(
            text=text, language_code=language, model=model,
            output_audio_codec="mp3", enable_preprocessing=True, speech_sample_rate=22050, request_options={"max_retries": 0}, **settings,
        ):
            if chunk:
                if trace["ttfb_ms"] is None:
                    trace["ttfb_ms"] = round((time.perf_counter() - start) * 1000)
                if scope and len(audio) <= MAX_AUDIO_BYTES:
                    audio.extend(chunk)
                yield chunk
        if trace["ttfb_ms"] is None:
            raise RuntimeError("Bulbul returned no audio.")
        if scope and len(audio) <= MAX_AUDIO_BYTES:
            with cache_lock:
                cache[cache_key] = (time.monotonic() + 900, bytes(audio))
                cache.move_to_end(cache_key)
                while len(cache) > 32:
                    cache.popitem(last=False)
        trace["status"] = "completed"
    except GeneratorExit:
        trace["status"] = "aborted"
        raise
    except Exception:
        trace["status"] = "failed"
        raise
    finally:
        trace["total_ms"] = round((time.perf_counter() - start) * 1000)
