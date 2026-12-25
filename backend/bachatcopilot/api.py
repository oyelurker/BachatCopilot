"""FastAPI entry point for demo results and live Activa scans."""

from fastapi import FastAPI, HTTPException
from app.sarvam.scans import router as scans_router

from .common import load_corpus
from .demos import DEMO_IDS, load_demo

app = FastAPI(title="BachatCopilot")
app.include_router(scans_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/demos/{demo_id}")
def demo(demo_id: str):
    if demo_id not in DEMO_IDS:
        raise HTTPException(status_code=404, detail="Unknown demo")
    return load_demo(demo_id, load_corpus())
