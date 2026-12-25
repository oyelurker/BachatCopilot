# BachatCopilot

[Live Demo URL — deploying Dec 26] · [90s Demo Video]

BachatCopilot is an everyday INR money copilot for budgets, voice and SMS expense logging, UPI bill splitting, and voiced finance briefings. Its Pre-Pay Bill X-Ray checks quotes before payment and links charges to evidence from a verified reference catalog, with six Sarvam products integrated across the app.

## Try it in 60 seconds

1. **Dashboard → To review → Approve.** On the seeded ledger, approve the ₹500 shift from Shopping to Food. Check the two category limits under **Category budgets → View all**.
2. **Dashboard → Quick log → Paste SMS.** Paste `INR 245.50 debited to Swiggy via UPI` and review the extracted expense before saving. For voice, use **Record voice** with a key or **Try voice sample** without one.
3. **Split → Custom bill → Calculate.** Enter ₹100, three names, and your payee name and UPI ID. The result shows a QR for each exact share and a **Copy for WhatsApp / UPI** button.
4. **Assistant → Roast my spending → Switch to Hindi.** Try the Roast, Bestie, and CFO cards. Select **Play Daily Briefing** to hear the selected voice, or read the briefing preview.
5. **X-Ray → Activa service estimate → ₹154.** Tap the grip-cover amount to see the document crop and Honda’s ₹54 MRP link. The comparison shows ₹1,154 → ₹804. Record ₹804 under **What did you pay?** to log ₹350 in confirmed savings.

## Built on 6 Sarvam Products

| Product | Model / API | Exact file path(s) | Role in app |
| --- | --- | --- | --- |
| Document AI | `client.doc_ai.extract` | [backend/app/sarvam/extract.py](backend/app/sarvam/extract.py), [backend/app/sarvam/evidence.py](backend/app/sarvam/evidence.py) | Extracts quote fields and locates document evidence for X-Ray. |
| Sarvam Prism | `sarvam-prism` via `client.decisions.create` | [backend/app/sarvam/prism.py](backend/app/sarvam/prism.py) | Classifies quoted work as necessary, elective, or unclear. |
| Sarvam 105B | `sarvam-105b` via `client.chat.completions_v2` | [backend/app/sarvam/llm.py](backend/app/sarvam/llm.py), [backend/bachatcopilot/assistant.py](backend/bachatcopilot/assistant.py) | Maps quote labels, structures spoken expenses, and drafts budget chat replies and proposals. |
| Saaras v4 | `saaras:v4` in `codemix` mode | [backend/bachatcopilot/assistant.py](backend/bachatcopilot/assistant.py) | Transcribes Quick Log and Assistant recordings. |
| Bulbul v4 Flash | `bulbul:v4-flash` via `client.text_to_speech.convert_stream` | [backend/app/sarvam/tts.py](backend/app/sarvam/tts.py), [backend/app/sarvam/scans.py](backend/app/sarvam/scans.py), [backend/bachatcopilot/assistant.py](backend/bachatcopilot/assistant.py) | Streams counter-offers, assistant replies, and personality briefings. |
| Sarvam Translate | `mayura:v1` via `client.text.translate` | [backend/bachatcopilot/translation.py](backend/bachatcopilot/translation.py), [frontend/app/translate.jsx](frontend/app/translate.jsx) | Translates replies, explanations, and scripts across English, Hindi, Telugu, Tamil, Marathi, and Bengali. |

```text
Upload / record / paste -> FastAPI -> Sarvam extraction when needed -> Python validation and paise math -> browser ledger / QR / spoken response
```

## Why AI Never Touches the Math

Python validates extracted amounts, reconciles quote totals, and computes spend pace, savings, budgets, and splits in integer paise. A model can propose a change. Python checks the current limits again when the user approves it.

| Check | Integer-paise calculation | Result |
| --- | --- | --- |
| Activa grip cover | `15,400 - 5,400 = 10,000` | ₹154 quote, ₹54 verified MRP, ₹100 reduction |
| Activa revised quote | `115,400 - 10,000 - 25,000 = 80,400` | ₹1,154 → ₹804 after removing ₹250 in optional polish. The ₹100 unexplained charge stays in the quote. |
| UPI split of ₹100 among three friends | `3,334 + 3,333 + 3,333 = 10,000` | ₹33.34, ₹33.33, and ₹33.33. Each QR encodes its exact share. |

Reproduce the figures from the [Activa fixture](fixtures/activa-service.json), [verified reference catalog](corpus/two_wheeler.json), [bill engine](backend/bachatcopilot/bills.py), and [split implementation](backend/bachatcopilot/finance.py). **Pytest: 111 passed.**

## Privacy, Offline Mode & Limits

- No bank login or account connection. The ledger, budget decisions, savings, and preferences live in browser `localStorage`. The app sends a snapshot to FastAPI for calculations. The Sarvam key stays in the backend environment.
- Live mode sends recordings for transcription, uploaded estimates for extraction, chat messages with computed budget figures for replies, and selected text for translation. UPI QR codes encode the supplied payee details and amount. A UPI app handles payment approval.
- With no key, run both local services to use the seeded ledger, SMS paste, bill splits, X-Ray fixtures and replay, voice samples, and deterministic Assistant commands and briefings. Translation retains the source text. Offline speech depends on an installed device voice.
- Web SMS logging is paste-based. Android packaging and automatic SMS intake are outside the current web build. OEM price comparisons apply only to supported matches in the verified reference catalog. The recurring card reports detected charges already logged this month.

## Quickstart & Verification

Use Python 3.11+ and Node.js 20.9+. From the repository root in PowerShell:

```powershell
Get-Content .env.example
python -m pip install -r backend/requirements.txt -r requirements-dev.txt
python -m pytest -q
# Optional for live Sarvam calls. Leave unset for the offline demo.
# $env:SARVAM_API_KEY = "<your key>"
python -m uvicorn bachatcopilot.api:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a second terminal, from the repository root:

```powershell
cd frontend
npm ci
npm run build
npm run dev
```

Open [localhost:3000](http://localhost:3000). The API health check is [GET /health](http://127.0.0.1:8000/health), and the frontend proxies `/api/*` to the local backend by default. The [environment template](.env.example) is a reference. The backend reads the process environment. To serve the production build locally, use `npm run start -- --hostname 127.0.0.1 --port 3000` in place of `npm run dev`.
