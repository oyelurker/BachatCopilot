"""Day 1 API for health and synthetic demo results."""

from fastapi import FastAPI, HTTPException

from .common import load_corpus
from .demos import DEMO_IDS, load_demo

app = FastAPI(title="BachatCopilot")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/demos/{demo_id}")
def demo(demo_id: str):
    if demo_id not in DEMO_IDS:
        raise HTTPException(status_code=404, detail="Unknown demo")
    return load_demo(demo_id, load_corpus())
