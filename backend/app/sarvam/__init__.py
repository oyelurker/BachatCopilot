import os

from sarvamai import SarvamAI


def make_client():
    key = os.getenv("SARVAM_API_KEY", "").strip()
    return SarvamAI(api_subscription_key=key, timeout=30) if key else None
