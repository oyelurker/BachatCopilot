"""FastAPI entry point for demo results and live Activa scans."""

from fastapi import FastAPI, HTTPException
from app.sarvam.scans import router as scans_router

from .common import load_corpus
from .assistant import router as assistant_router
from .finance import router as finance_router
from .translation import router as translation_router
from .demos import DEMO_IDS, load_demo

app = FastAPI(title="BachatCopilot")
app.include_router(scans_router)
app.include_router(finance_router)
app.include_router(assistant_router)
app.include_router(translation_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/demos/{demo_id}")
def demo(demo_id: str):
    if demo_id not in DEMO_IDS:
        raise HTTPException(status_code=404, detail="Unknown demo")
    return load_demo(demo_id, load_corpus())
