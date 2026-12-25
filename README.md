# BachatCopilot

An India-wide, pre-payment review of offline service quotes, bills and rental agreements. English defaults cover the interface, demo text, playback and recording. Hindi/Hinglish counter-offers include English subtitles. Day 1 runs locally with Python 3.10+ and reads curated source snapshots from disk.

## Run the demos

From the repository root, run:

```console
python -m pytest -q
cd backend
python -m bachatcopilot activa-service --apply-demo
python -m bachatcopilot ac-refill --apply-demo --language hi-IN
python -m bachatcopilot pg-agreement --apply-demo
```

The engines use the standard library. Install the packages in `requirements-dev.txt` for tests and optional PDF regeneration. The CLI evaluates each example on its fixture date. Omitting `--apply-demo` keeps the original bill choices.

For the browser preview, run `npm ci` and `npm run dev` from `frontend/`. Next.js proxies API requests to `http://127.0.0.1:8000` by default. Set `BACHATCOPILOT_API_ORIGIN` for a different backend. The Activa panel supports upload, scan status, manual OCR review, evidence crops, English and Hindi/Hinglish scripts, Polite/Firm audio and the judge trace. AC and rent use their offline fixtures.

Install `backend/requirements.txt` for the API and the mocked integration tests. From `backend/`, run `python -m uvicorn bachatcopilot.api:app`. Set `SARVAM_API_KEY` in the server process for live scans. For example, use Uvicorn's `--env-file ../.env` option if `python-dotenv` is installed. With the key unset, the synthetic sample loads the labeled live replay if available, otherwise the offline fixture. Other uploads require a key.

From `backend/`, run `python -m smoke_activa` to refresh the replay using only the checked-in synthetic PDF. It records extraction, OCR boxes, mapped lines, Prism probabilities, integer-paise results, verified scripts, and an English Polite Bulbul MP3. The browser exposes first-chunk and total stream timings in **Under the Hood**. Those are server timings.

## Files

- `fixtures/*.json` provide normalized synthetic extraction inputs. `fixtures/documents/*.pdf` are the corresponding uploadable pages. Generate them with `python scripts/render_fixtures.py`.
- `corpus/*.json` stores manually reviewed provider listings, OEM information and jurisdictional context with links and dates. City examples apply to an exact service location. Other locations still get document arithmetic.
- `backend/bachatcopilot/bills.py` exposes `analyze_bill(document, corpus, actions, as_of=...)`. Its result includes a rounded percentage reduction from the original estimate. `agreements.py` exposes `analyze_agreement(document, corpus)`. Results contain source IDs or page and clause locators.
- `config/languages.json` defines the intended language defaults for the later UI and voice integrations. [PRODUCT_PLAN.md](PRODUCT_PLAN.md) contains the three-day schedule.

## Normalized input contract

Amounts are integers in paise. The initial bill schema supports whole-count line items, fixed line discounts, exclusive per-line tax in basis points and ordered invoice-level adjustments. Inclusive prices already contain their tax. A row's printed line amount is after its line adjustments. Adapters should send unsupported units or unconfirmed quantities for review before normalization. Every confidence score in basis points represents the lowest confidence among decision-relevant fields for that row, clause or adjustment. Only mark elective work after the document or user confirms it.

The checksum must pass before price findings appear. On review, correct the source-backed values and rerun the engine. Fixed invoice amounts must remain valid after edits. Use unallocated charge/discount for adjustments whose allocation is unknown. Repricing an MRP requires a matching SKU, part-only scope, unit and inclusive tax. Named service listings support a question. An unmatched row stays at its billed amount.

Agreement inputs preserve exact clause text and page. The engine returns refundable cash due, an exact deposit-to-rent ratio and conditional exit fees separately. The AP example displays sections 11(1) and 11(2) only as a Yellow question with commencement and coverage caveats. Other jurisdictions get contract arithmetic.
