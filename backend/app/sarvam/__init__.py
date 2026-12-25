import os
from contextvars import ContextVar
from hmac import compare_digest

from sarvamai import SarvamAI


request_key = ContextVar("sarvam_request_key", default=None)


def valid_code(code):
    expected = os.getenv("APP_ACCESS_CODE", "")
    if not expected and os.getenv("APP_ENV") == "development":
        expected = "bachat-dev"
    return bool(expected and code and compare_digest(code.encode(), expected.encode()))


def select_key(headers):
    personal = headers.get("x-sarvam-api-key", "").strip()
    if personal:
        return personal
    if valid_code(headers.get("x-access-code")):
        return os.getenv("SARVAM_API_KEY", "").strip()
    return None


def make_client():
    key = request_key.get()
    return SarvamAI(api_subscription_key=key, timeout=30) if key else None
