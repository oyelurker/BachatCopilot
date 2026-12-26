# BachatCopilot

**Sarvam Year-End Hackathon · Save More Money track**

BachatCopilot helps Indian households see how much they have left to spend, check a quote before paying, and recover friends’ shares after a split. Start with a handwritten Activa service estimate. Bill Check shows the quoted charge beside its published price reference and drafts a counter-offer you can read or hear.

[Watch the 15-second checkpoint demo](docs/demo/bachatcopilot-checkpoint-2.mp4) · [Try it locally](#run-locally) · [Sarvam integrations](#sarvam-integrations) · [Indian languages](#indian-languages)

![BachatCopilot Overview showing the amount available to spend, budget categories, and shortcuts for Bill Check and UPI Split](docs/demo/bachatcopilot-overview.webp)

The 15-second video shows the Activa replay and how a ₹180 share goes from pending to settled. Instant Demo runs locally without an API key or Sarvam credits. The public app URL will be added after deployment.

## Try it in 60 seconds

1. **Landing → Bill Check.** Open the recorded Activa scan. The highlighted Type 2 grip cover was quoted at **₹154**. The linked Honda reference is **₹54**. The replay proposes **₹804** against the **₹1,154** quote, a **₹350 potential saving**. Select **Apply savings** to prefill ₹804.00, then save an outcome only after entering what you actually paid.
2. **Overview → Split with UPI.** Enter ₹360 and two names, then select **Calculate shares**. Choose your own share and select **Track these shares**. Open **Who owes me → Draft reminder** to preview a ₹180 reminder. Try **Mark settled** and **Undo**. The pending balance changes independently of the original expense and ₹ left to spend.
3. **Overview → Log expense.** Select **Try voice sample** to review a sample expense, or paste ₹245.50 debited to Swiggy via UPI. Check the amount and category before saving. The Overview updates when you save.

| Access mode | What you can try |
| --- | --- |
| **Instant Demo** | Sample budget and ledger, Activa replay, voice sample, UPI split calculations, local share tracking, and English or Hindi reminder templates. |
| **Access Code** | Server-key live quote upload, voice transcription, Assistant, translation, and generated speech. For the reminder smoke run, split ₹2,469.12 between two people, track the other share, choose Hindi, then use **Translate with Sarvam** and **Listen**. |
| **Bring Your Own Key (BYOK)** | Use your own Sarvam key for existing live scans, voice logging, Assistant, translations, and playback in the current browser session. |

## Sarvam integrations

Six Sarvam products are wired to app actions. The Activa replay shows saved results from a live scan. The automated tests use fixtures or provider mocks.

| Sarvam product | User action and result | Model, API, and code |
| --- | --- | --- |
| **Document AI** | **Bill Check → Send quote to Sarvam.** Extracts descriptions, quantities, amounts, and field coordinates from an Activa PDF or photo. Low-confidence or inconsistent totals go to review. | [Document AI extraction](backend/app/sarvam/extract.py) · [Evidence crops](backend/app/sarvam/evidence.py) · [Scan API](backend/app/sarvam/scans.py) |
| **Sarvam Prism** | **Bill Check → Quote breakdown.** Classifies charge rows and supplies probabilities. Python eligibility rules determine whether a row may be removed from the proposed payment. | sarvam-prism · [Prism request and threshold](backend/app/sarvam/prism.py) |
| **Sarvam 105B** | **Quick Log** structures a voice transcript as an expense. **Bill Check** maps quote labels and drafts counter-offer openers. **Assistant** answers about the monthly budget and can propose changes for review. | sarvam-105b · [Structured chat completion](backend/app/sarvam/llm.py) · [Assistant and voice expense routes](backend/bachatcopilot/assistant.py) |
| **Saaras** | **Quick Log → Record for Sarvam** and **Assistant → Ask by voice.** Transcribes up to 30 seconds of browser-recorded speech in code-mixed mode. The user can review the result before saving or sending. | saaras:v4, codemix · [Speech-to-text route](backend/bachatcopilot/assistant.py) · [Browser recorder](frontend/app/voice.jsx) |
| **Bulbul** | **Bill Check**, **Assistant**, and **Who owes me → Listen.** Speaks counter-offers, budget replies, and payment nudges on demand. Reminder speech excludes the UPI URI. | bulbul:v4-flash and bulbul:v3 for selected reminder languages · [Audio streaming](backend/app/sarvam/tts.py) · [Reminder speech route](backend/bachatcopilot/reminders.py) |
| **Mayura / Sarvam Translate** | **Translate with Sarvam.** Translates selected explanations, Assistant replies, and reminder wording. The reminder’s name, ₹ amount, and UPI link are assembled outside the model. | mayura:v1 · [Translation and placeholder checks](backend/bachatcopilot/translation.py) · [Reminder templates and routes](backend/bachatcopilot/reminders.py) |

### A real Access Code smoke test

- Mayura returned Hindi on demand, and the UI rendered **आपका हिस्सा: ₹1,234.56**. The WhatsApp draft carried an amount-bound UPI link for ₹1,234.56.
- Bulbul played back the Hindi reminder in the browser. The speech request contained ₹1,234.56 and excluded the UPI link.
- The provider trace showed **zero outbound Sarvam requests** during Access Code entry, deep linking, refresh, or reminder drafting. The two provider requests followed **Translate with Sarvam** and **Listen**.
- The Activa replay’s **Under the Hood** panel shows saved stage timing and available decisions. [Recorded result](fixtures/replays/activa-service.json) · [Recorded Bulbul audio](fixtures/replays/activa-service.mp3)

## Indian languages

The interface has **English and Hindi**. Mayura provides **five Indian-language targets** for selected text and Access Code reminders. Translation coverage below describes the available feature controls. The real Access Code smoke test above exercised Hindi.

| Language | Locale | Available in the app |
| --- | --- | --- |
| Hindi / हिन्दी | hi-IN | Workspace UI, sample counter-offers and reminder text, live Mayura translation, and Bulbul speech. |
| Telugu / తెలుగు | te-IN | On-demand Mayura text translation and Access Code reminders. |
| Tamil / தமிழ் | ta-IN | On-demand Mayura text translation and Access Code reminders. |
| Marathi / मराठी | mr-IN | On-demand Mayura text translation and Access Code reminders. |
| Bengali / Bangla / বাংলা | bn-IN | On-demand Mayura text translation and Access Code reminders. |

**How to find them:** Open an explanation or Assistant answer and use its translation selector. For payment nudges, open **Who owes me → Draft reminder → Reminder language** with Access Code. [UI language options](frontend/app/translate.jsx) · [Backend locale validation](backend/bachatcopilot/translation.py)

## How the numbers stay exact

| Example | Deterministic check |
| --- | --- |
| **Activa service quote** | ₹1,154 − ₹100 grip-cover difference − ₹250 optional polish = **₹804 proposed**. The ₹100 unresolved charge stays in the quote. |
| **₹100 split among three people** | 3,334 + 3,333 + 3,333 = 10,000 paise. Each UPI URI uses its exact share. |
| **Translated ₹1,234.56 reminder** | The app verifies template placeholders through each translation hop, inserts the formatted amount, then appends the UPI URI to the share text. Unsafe translation returns the intact source reminder. |

[Activa fixture](fixtures/activa-service.json) · [Honda reference catalog](corpus/two_wheeler.json) · [Bill arithmetic](backend/bachatcopilot/bills.py) · [Ledger and split arithmetic](backend/bachatcopilot/finance.py)

~~~mermaid
flowchart LR
    UI["Next.js workspace"] --> API["FastAPI"]
    API --> Read["Document AI or Saaras"]
    Read --> Review["Review and validation"]
    API --> Assess["Prism and Sarvam 105B"]
    Assess --> Review
    API --> Money["Python integer-paise calculations"]
    Review --> Money
    Money --> UI
    UI --> Share["Browser ledger and share tracker"]
    API --> Voice["Mayura and Bulbul on request"]
    Voice --> UI
~~~

## Privacy and scope

- The ledger, savings, budget preferences, and tracked shares are saved in the browser. FastAPI receives the fields needed for calculations. Sample and personal workspaces use separate storage.
- Live Sarvam requests follow explicit actions. The Access Code selects the server’s key. BYOK forwards the user’s key for the browser session. The app has no bank login. UPI and WhatsApp handoffs let the user approve payments or send messages in those apps.
- The live quote pipeline is scoped to Activa estimates and supported reference matches. SMS logging accepts pasted text. Settling a share is a manual tracker action.
- In Instant Demo the app uses local calculations, synthetic fixtures, or a recorded replay. Text stays available when a live translation or speech request fails.

## Run locally

Requirements: Python 3.11 or later, Node.js 20.9 or later, and npm. Start FastAPI from the repository root:

~~~powershell
python -m pip install -r backend/requirements.txt -r requirements-dev.txt
python -m uvicorn bachatcopilot.api:app --app-dir backend --host 127.0.0.1 --port 8000
~~~

In a second terminal:

~~~powershell
cd frontend
npm ci
npm run dev
~~~

Open [localhost:3000](http://localhost:3000) and choose **Try instant demo**. The frontend forwards API calls to FastAPI on port 8000 by default. For Access Code testing, set SARVAM_API_KEY and APP_ACCESS_CODE in the backend process environment before starting it. [Environment template](.env.example)

### Verification

The current build passed **129 pytest cases**, **2 tracker tests**, and the Next.js production build. The original 118 pytest cases were retained. New cases cover payment placeholders, duplicate tracking, and repeat settlement.

~~~powershell
python -m pytest -q
node --test frontend/app/share-state.test.mjs
cd frontend
npm run build
~~~

[Access and replay tests](backend/tests/test_access.py) · [Sarvam pipeline tests](backend/tests/test_sarvam_pipeline.py) · [Reminder placeholder tests](backend/tests/test_reminder_guard.py) · [Share tracker tests](frontend/app/share-state.test.mjs)
