"""Stream provider audio and publish timings independently of playback."""

import os
import time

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
    try:
        for chunk in client.text_to_speech.convert_stream(
            text=text, language_code=language, model=model or os.getenv("SARVAM_TTS_MODEL", "bulbul:v4-flash"),
            output_audio_codec="mp3", enable_preprocessing=True, speech_sample_rate=22050, **(delivery or TONES[tone]),
        ):
            if chunk:
                if trace["ttfb_ms"] is None:
                    trace["ttfb_ms"] = round((time.perf_counter() - start) * 1000)
                yield chunk
        if trace["ttfb_ms"] is None:
            raise RuntimeError("Bulbul returned no audio.")
        trace["status"] = "completed"
    except GeneratorExit:
        trace["status"] = "aborted"
        raise
    except Exception:
        trace["status"] = "failed"
        raise
    finally:
        trace["total_ms"] = round((time.perf_counter() - start) * 1000)
