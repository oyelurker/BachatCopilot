# BachatCopilot

**Check the quote before you say yes.**

BachatCopilot helps people across India review service quotes, bills and rental agreements before they pay or sign. It connects charges to verifiable sources and turns a checked estimate into a counter-offer the customer can say at the service counter.

Built for the **Sarvam Year-End Hackathon 2026 · Save More Money track**.

## See it in action

Open **Run Activa sample** for the Two-Wheeler Service flow. Tap the **₹154** grip-cover charge to see the highlighted document crop above Honda’s **₹54** tax-inclusive MRP for part `08301K0PH01`. Honda describes fitment as “Activa 125 and Activa models.” [Honda listing](https://www.honda2wheelersindia.com/accessories/vehicle-accessories/grip-cover-type-2-activa110)

Apply the published part price and leave out ₹250 of elective polish. The ₹100 unexplained charge stays in the estimate. The verified proposal is **30% off estimate · ₹1,154 → ₹804**. The fixture preview includes a single **What did you pay?** card.

English is the default. Live scans support English and Hindi/Hinglish scripts with Polite and Firm playback. The Hindi/Hinglish card also shows the English text. **Watch live replay** opens a recorded Sarvam run and its English Polite audio.

| Demo | Available now |
| --- | --- |
| **Two-Wheeler Service** | Live Activa scan, manual OCR review, evidence crops, counter-offer and speech. The synthetic sample also works without an API key. |
| **AC Repair** | Offline quote fixture with a named provider comparison and a question about leak diagnosis. |
| **Rent Agreement** | Offline PG fixture with clause wording, refundable deposit and conditional exit fee. |

[Sample Activa PDF](fixtures/documents/activa-service.pdf) · [Live replay data](fixtures/replays/activa-service.json) · [Recorded English Polite audio](fixtures/replays/activa-service.mp3)

## How a live scan works

Python verifies the extracted figures and calculates all totals in **integer paise**. Sarvam reads the document, helps map uncertain item names, classifies elective work and speaks the counter-offer.

| Stage | Implementation |
| --- | --- |
| Read the estimate | **Document AI Extract** submits one file per job with a JSON string schema, an idempotency key and `mode="basic"`. FastAPI returns a scan ID while the backend polls Sarvam. The result includes field confidence, page numbers and normalized source boxes. |
| Check the numbers | **Python** reconciles line amounts against the printed total. Low-confidence or missing fields and mismatched totals go to review before price findings appear. A partial extraction calls for another upload. |
| Map names and assess necessity | **RapidFuzz** maps clear aliases. **Sarvam 105B** resolves ambiguous labels with a bounded structured response. **Prism** receives one shared array and one keyed question per line. The threshold uses `probabilities[choice]`. |
| Produce the offer | **Python** applies the verified price and elective-work rules. **105B** selects approved Polite and Firm wording with reasoning disabled and an explicit token limit. Python inserts the verified amounts and references. |
| Speak the offer | **Bulbul v4 Flash** streams raw MP3 at **22,050 Hz** with preprocessing enabled and explicit language and voice presets. |

The live integration is pinned to `sarvamai==0.1.52`. **Under the Hood** shows available stage timings, extraction page counts, selected Prism options and probabilities, and the first audio chunk and total stream timings. The saved run measured **205 ms to first chunk** and **1,500 ms total** for English Polite on the server.

## Evidence and money rules

- The bill engine uses integer paise and supports whole-count quantities, line discounts, exclusive line tax in basis points and ordered invoice-level adjustments. Each row can be kept, repriced or skipped once. Edits trigger recalculation. An adjustment with unknown allocation can block a precise revised total.
- Repricing requires a matching SKU, part-only scope, unit and inclusive tax basis. Provider listings support a question for the named service and location. Rows without comparable evidence retain their billed amount.
- **Green** means a supported match. **Yellow** asks a question or marks elective work. **Red** marks a verified price above the matching reference and threshold. **Grey** means the comparison lacks evidence.
- The agreement engine reports refundable cash, the exact deposit-to-rent ratio and conditional exit fees separately. The Andhra Pradesh example presents sections 11(1) and 11(2) as a Yellow question about the deposit and refund, with commencement, coverage and contrary-agreement caveats. [AP Tenancy Act source](https://prsindia.org/files/bills_acts/acts_states/andhra-pradesh/2018/2018AP10.pdf#page=7)

## Run locally

Use **Python 3.11+** for the live backend and **Node.js 20.9+** for Next.js. Start from the repository root.

```console
python -m pip install -r backend/requirements.txt
cd backend
python -m uvicorn bachatcopilot.api:app
```

In another terminal, from the repository root:

```console
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Next.js proxies requests to `http://127.0.0.1:8000` by default. Set `BACHATCOPILOT_API_ORIGIN` to point it at a different backend.

Set `SARVAM_API_KEY` in the API process environment for live uploads. Without a key, the Activa sample loads the saved replay when available or the offline fixture. The smoke command refreshes the replay using the checked-in synthetic PDF. Run it from `backend/` with the key set or in the repository’s local `.env` file.

```console
python -m smoke_activa
```

### Offline tests and CLI demos

From the repository root:

```console
python -m pip install -r backend/requirements.txt -r requirements-dev.txt
python -m pytest -q
cd backend
python -m bachatcopilot activa-service --apply-demo
python -m bachatcopilot ac-refill --apply-demo --language hi-IN
python -m bachatcopilot pg-agreement --apply-demo
```

The CLI evaluates each case on its fixture date. Omit `--apply-demo` to keep the original bill choices.

## Document handling

Live uploads go to Sarvam Document AI, which documents a **45-day default retention period** for uploads and results. BachatCopilot keeps scan results and generated evidence crops in an in-memory store with a 20-minute access window. The API key stays server-side. All committed demo documents and the recorded Activa run use synthetic inputs. [Sarvam retention policy](https://docs.sarvam.ai/doc-ai/resources/data-retention)

## Repository layout

| Path | Contents |
| --- | --- |
| [`backend/app/sarvam/`](backend/app/sarvam) | Live orchestration, SDK calls, OCR evidence and audio streaming |
| [`backend/bachatcopilot/`](backend/bachatcopilot) | FastAPI entry point, deterministic bill and agreement engines, offline CLI |
| [`backend/tests/`](backend/tests) | Arithmetic, evidence, fixture and mocked SDK tests |
| [`corpus/`](corpus) | Reviewed reference records with source, date and scope |
| [`fixtures/`](fixtures) | Synthetic inputs, PDFs and the recorded Activa replay |
| [`frontend/`](frontend) | Next.js interface and API proxy |

Regenerate the synthetic PDFs from the repository root with `python scripts/render_fixtures.py` after installing `requirements-dev.txt`.
