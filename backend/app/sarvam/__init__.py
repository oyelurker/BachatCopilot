import os
from contextvars import ContextVar
from functools import partial
from hmac import compare_digest

from sarvamai import SarvamAI


request_key = ContextVar("sarvam_request_key", default=None)


def valid_code(code):
    expected = os.getenv("APP_ACCESS_CODE", "")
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
    if not key:
        return None
    client = SarvamAI(api_subscription_key=key, timeout=30)
    doc_ai = getattr(client, "doc_ai", None)
    if doc_ai is not None:
        doc_ai.get_results = partial(doc_ai.get_results, request_options={"max_retries": 0})
    return client
