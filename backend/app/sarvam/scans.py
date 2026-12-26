"""In-memory, expiring Activa scans and server-owned review and speech."""

import asyncio
import io
import time
from datetime import date
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from PIL import Image
from pydantic import BaseModel, Field
from pypdf import PdfReader
from starlette.concurrency import run_in_threadpool

from bachatcopilot.bills import analyze_bill
from bachatcopilot.common import ROOT, load_corpus, read_json
from bachatcopilot.demos import load_demo

from . import make_client
from .evidence import crops
from .extract import extract_bill, set_line_price
from .llm import ELECTIVE, draft_openers, map_rows, scripts_for
from .prism import classify
from .tts import stream_audio

router = APIRouter(prefix="/api")
FIXTURE = ROOT / "fixtures/documents/activa-service.pdf"
REPLAY = ROOT / "fixtures/replays/activa-service.json"
MAX_UPLOAD = 5 * 1024 * 1024
SCAN_TTL = 20 * 60
scans = {}


class CorrectedRow(BaseModel):
    id: str
    description: str = Field(min_length=1, max_length=250, pattern=r"\S")
    quantity: int = Field(ge=1, le=10000)
    line_paise: int = Field(ge=0, le=10**10)


class Correction(BaseModel):
    lines: list[CorrectedRow] = Field(min_length=1, max_length=100)
    printed_total_paise: int = Field(ge=0, le=10**10)


def scan_by_id(scan_id):
    scan = scans.get(scan_id)
    if not scan or scan["expires"] <= time.monotonic():
        scans.pop(scan_id, None)
        raise HTTPException(404, "Scan expired or unavailable.")
    return scan


def public(scan):
    return {key: value for key, value in scan.items() if key not in {"client", "expires"}}


def elapsed(start):
    return round((time.perf_counter() - start) * 1000)


def evaluate(scan):
    corpus = load_corpus()
    bill = scan["document"]
    as_of = date.fromisoformat(bill["date"]) if scan["mode"] == "offline_fixture" else None
    analysis = analyze_bill(bill, corpus, as_of=as_of)
    if bill.get("incomplete"):
        analysis.update(status="review", issues=["The document was only partially read. Upload it again."],
                        proposed_paise=None, potential_difference_paise=None, estimate_reduction_percent=None, findings=[])
    elif analysis["status"] == "ready":
        options = {
            row["id"]: "reference" if "reference" in row["allowed_actions"] else "skip"
            for row in analysis["findings"] if {"reference", "skip"}.intersection(row["allowed_actions"])
        }
        analysis = analyze_bill(bill, corpus, options, as_of=as_of)
    scan.update(analysis=analysis, scripts=scripts_for(analysis, corpus, scan.get("openers", {})),
                status=analysis["status"])


async def run_scan(scan, client, filename, payload, content_type, language):
    trace = scan["trace"]
    try:
        if client is None:
            saved = read_json(REPLAY) if REPLAY.exists() else None
            if saved and saved["analysis"]["status"] == "ready":
                for key in ("document", "analysis", "scripts", "crops", "trace", "status"):
                    scan[key] = saved[key]
                scan["mode"] = "live_replay"
                scan["trace"] = {**scan["trace"], "replay": True}
            else:
                scan["document"] = load_demo("activa-service", load_corpus())["document"]
                evaluate(scan)
            return
        start = time.perf_counter()
        bill = await extract_bill(client, filename, payload, content_type, scan["scan_id"], language, trace)
        trace["extract_ms"] = elapsed(start)
        scan["document"] = bill
        try:
            scan["crops"] = await asyncio.to_thread(crops, payload, content_type, bill)
        except Exception:
            trace["crops"] = "unavailable"
        del payload
        start = time.perf_counter()
        scan["analysis"] = analyze_bill(bill, [], as_of=date.today())
        trace["checksum_ms"] = elapsed(start)
        if scan["analysis"]["status"] == "ready" and not bill["incomplete"]:
            await assess(scan, client)
        else:
            evaluate(scan)
    except Exception as exc:
        code = getattr(exc, "status_code", None)
        trace["error"] = {"type": type(exc).__name__, "provider_http_status": code}
        scan.update(status="failed", message="The scan could not finish. Try the synthetic sample or upload again.")


async def assess(scan, client):
    bill, trace = scan["document"], scan["trace"]
    started = time.perf_counter()
    try:
        await asyncio.to_thread(map_rows, client, bill["lines"])
    except Exception as exc:
        trace["mapping_fallback"] = True
        if getattr(exc, "status_code", None) in (402, 429):
            evaluate(scan)
            return
    trace["mapping_ms"] = elapsed(started)
    started = time.perf_counter()
    try:
        decisions = await asyncio.to_thread(classify, client, bill["lines"])
    except Exception as exc:
        decisions = {}
        trace["prism_unavailable"] = True
        if getattr(exc, "status_code", None) in (402, 429):
            evaluate(scan)
            return
    trace.update(prism_ms=elapsed(started), prism=decisions)
    for row in bill["lines"]:
        row["optional_confirmed"] = (
            row.get("canonical_key") == "cosmetic_polish"
            and bool(ELECTIVE.search(row["description"] or ""))
            and decisions.get(row["id"], {}).get("label") == "optional_upsell"
        )
    started = time.perf_counter()
    try:
        scan["openers"] = await asyncio.to_thread(draft_openers, client)
    except Exception:
        trace["script_template_fallback"] = True
    trace["script_ms"] = elapsed(started)
    evaluate(scan)


def check_upload(payload, content_type):
    try:
        if content_type == "application/pdf":
            if not 1 <= len(PdfReader(io.BytesIO(payload)).pages) <= 3:
                raise HTTPException(422, "Upload a PDF with 1–3 pages. Split longer documents before uploading.")
        else:
            with Image.open(io.BytesIO(payload)) as image:
                if image.format != {"image/png": "PNG", "image/jpeg": "JPEG"}[content_type]:
                    raise ValueError()
                if image.width * image.height > 20_000_000:
                    raise ValueError()
                image.verify()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, "Use a valid PDF of up to three pages or a JPEG/PNG up to 20 megapixels.") from exc


@router.get("/scans/sample")
def sample():
    return FileResponse(FIXTURE, media_type="application/pdf", filename=FIXTURE.name)


@router.get("/activa-replay")
def activa_replay():
    if not REPLAY.exists():
        raise HTTPException(404, "A live replay has not been captured.")
    return read_json(REPLAY)


@router.get("/activa-replay/speech")
def activa_replay_speech():
    audio = REPLAY.with_suffix(".mp3")
    if not audio.exists():
        raise HTTPException(404, "Replay audio is unavailable.")
    return FileResponse(audio, media_type="audio/mpeg")


@router.post("/scans", status_code=202)
async def submit_scan(
    background_tasks: BackgroundTasks, file: Annotated[UploadFile, File()],
    language: Annotated[Literal["en-IN", "hi-IN"], Form()] = "en-IN",
):
    content_type = file.content_type
    if content_type not in {"application/pdf", "image/jpeg", "image/png"}:
        raise HTTPException(415, "Upload a PDF, JPEG or PNG.")
    payload = await file.read(MAX_UPLOAD + 1)
    await file.close()
    if not payload or len(payload) > MAX_UPLOAD:
        raise HTTPException(413, "Upload a nonempty file of up to 5 MB.")
    client = make_client()
    if client is None and payload != FIXTURE.read_bytes():
        raise HTTPException(503, "Live extraction is unavailable. Use the synthetic Activa sample.")
    await run_in_threadpool(check_upload, payload, content_type)
    now = time.monotonic()
    for old_id in list(scans):
        if scans[old_id]["expires"] <= now:
            del scans[old_id]
    if sum(scan["status"] == "processing" for scan in scans.values()) >= 3 or len(scans) >= 40:
        raise HTTPException(429, "Scan capacity reached. Try again later.")
    scan_id = uuid4().hex
    scan = {"scan_id": scan_id, "status": "processing",
            "mode": "live" if client else "offline_fixture", "expires": now + SCAN_TTL,
            "trace": {"speech": {}}, "crops": {}}
    scans[scan_id] = scan
    # Use a generic name so personal filenames never reach downstream services.
    extension = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}[content_type]
    background_tasks.add_task(run_scan, scan, client, f"estimate.{extension}", payload, content_type, language)
    return {"scan_id": scan_id, "status": "processing"}


@router.get("/scans/{scan_id}")
async def get_scan(scan_id: str):
    return public(scan_by_id(scan_id))


@router.post("/scans/{scan_id}/review", status_code=202)
async def correct_scan(scan_id: str, correction: Correction, background_tasks: BackgroundTasks):
    scan = scan_by_id(scan_id)
    if scan["status"] != "review" or scan["document"].get("incomplete"):
        raise HTTPException(409, "This scan cannot be corrected. Upload the document again.")
    bill = scan["document"]
    if [row.id for row in correction.lines] != [row["id"] for row in bill["lines"]]:
        raise HTTPException(422, "Confirm each existing line in order.")
    client = make_client()
    for original, corrected in zip(bill["lines"], correction.lines, strict=True):
        if original["description"] != corrected.description:
            original["facts"].pop("scope", None)
        original.update(corrected.model_dump(), confidence_bps=10000)
        set_line_price(original)
    bill.update(printed_total_paise=correction.printed_total_paise, printed_total_confidence_bps=10000)
    if client is None or analyze_bill(bill, [])["status"] != "ready":
        evaluate(scan)
    else:
        scan["status"] = "processing"
        background_tasks.add_task(assess, scan, client)
    return {"scan_id": scan_id, "status": scan["status"]}


@router.get("/scans/{scan_id}/speech")
async def speech(scan_id: str, language: Literal["en-IN", "hi-IN"] = "en-IN",
                 tone: Literal["polite", "firm"] = "polite"):
    scan = scan_by_id(scan_id)
    if scan["status"] != "ready":
        raise HTTPException(409, "Review the bill before playing speech.")
    client = make_client() if scan["mode"] == "live" else None
    if client is None:
        if scan["mode"] == "live_replay" and (language, tone) == ("en-IN", "polite"):
            audio = REPLAY.with_suffix(".mp3")
            if audio.exists():
                return FileResponse(audio, media_type="audio/mpeg")
        raise HTTPException(503, "Live speech is unavailable. Use the on-screen counter-offer.")
    timings = {}
    scan["trace"]["speech"][f"{language}/{tone}"] = timings
    iterator = stream_audio(client, scan["scripts"][language][tone], language, tone, timings)
    # Prime one chunk to report upstream failures before committing audio headers.
    def first_chunk():
        return next(iterator, None)

    try:
        first = await run_in_threadpool(first_chunk)
    except Exception as exc:
        raise HTTPException(502, "Sarvam speech is temporarily unavailable.") from exc
    if first is None:
        raise HTTPException(502, "Sarvam returned no speech.")

    def chunks():
        try:
            yield first
            yield from iterator
        finally:
            iterator.close()

    return StreamingResponse(chunks(), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
