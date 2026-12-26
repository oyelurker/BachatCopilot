"""FastAPI entry point for demo results and live Activa scans."""

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, SecretStr
from app.sarvam import request_key, select_key, valid_code
from app.sarvam.scans import router as scans_router

from .common import load_corpus
from .assistant import router as assistant_router
from .finance import router as finance_router
from .reminders import router as reminders_router
from .translation import router as translation_router
from .demos import DEMO_IDS, load_demo

app = FastAPI(title="BachatCopilot")
app.include_router(scans_router)
app.include_router(finance_router)
app.include_router(assistant_router)
app.include_router(translation_router)
app.include_router(reminders_router)


class AccessRequest(BaseModel):
    code: SecretStr


@app.middleware("http")
async def bind_sarvam_key(request: Request, call_next):
    token = request_key.set(select_key(request.headers))
    try:
        return await call_next(request)
    finally:
        request_key.reset(token)


@app.post("/api/access/verify")
def verify_access(body: AccessRequest):
    if not valid_code(body.code.get_secret_value()):
        raise HTTPException(403, "Access code not recognized.")
    return {"verified": True}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/demos/{demo_id}")
def demo(demo_id: str):
    if demo_id not in DEMO_IDS:
        raise HTTPException(status_code=404, detail="Unknown demo")
    return load_demo(demo_id, load_corpus())
