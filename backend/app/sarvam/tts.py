"""Stream provider audio and publish timings independently of playback."""

import os
import time

TONES = {
    "polite": dict(speaker="ishita_enhi_customer", pace=0.95, pitch=0.0, loudness=1.0, temperature=0.50),
    "firm": dict(speaker="simran_enhi_banking_expressive", pace=1.08, pitch=-0.08, loudness=1.2, temperature=0.35),
}


def stream_audio(client, text, language, tone, trace):
    start = time.perf_counter()
    trace.update(status="streaming", ttfb_ms=None, total_ms=None)
    try:
        for chunk in client.text_to_speech.convert_stream(
            text=text, language_code=language, model=os.getenv("SARVAM_TTS_MODEL", "bulbul:v4-flash"),
            output_audio_codec="mp3", enable_preprocessing=True, speech_sample_rate=22050, **TONES[tone],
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
