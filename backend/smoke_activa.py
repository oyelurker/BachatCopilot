"""Run one live synthetic Activa scan and record its labeled output and speech."""

import json
import os

from fastapi.testclient import TestClient

from app.sarvam.scans import FIXTURE, REPLAY
from bachatcopilot.api import app
from bachatcopilot.common import ROOT


def main():
    if not os.getenv("SARVAM_API_KEY") and (ROOT / ".env").is_file():
        for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
            name, separator, value = line.partition("=")
            if separator and name.strip() == "SARVAM_API_KEY":
                os.environ["SARVAM_API_KEY"] = value.strip().strip("\"'")
                break
    if not os.getenv("SARVAM_API_KEY"):
        raise SystemExit("Set SARVAM_API_KEY for the live smoke test.")
    with TestClient(app, headers={"X-Sarvam-Api-Key": os.environ["SARVAM_API_KEY"]}) as client:
        upload = client.post("/api/scans", files={"file": (FIXTURE.name, FIXTURE.read_bytes(), "application/pdf")})
        upload.raise_for_status()
        url = "/api/scans/" + upload.json()["scan_id"]
        result = client.get(url).json()
        print("Scan:", result["status"], "trace:", result["trace"], flush=True)
        if result["status"] == "review":
            # A human can independently verify this built-in synthetic fixture.
            from bachatcopilot.common import read_json

            expected = read_json(ROOT / "fixtures/activa-service.json")
            rows = result["document"]["lines"]
            print("Review:", result["analysis"]["issues"],
                  [(row["description"], row["quantity"], row["line_paise"]) for row in rows], flush=True)
            if result["document"]["incomplete"] or len(rows) != len(expected["lines"]):
                raise SystemExit("Review requires a fresh extraction.")
            if [row["line_paise"] for row in rows] != [row["line_paise"] for row in expected["lines"]]:
                raise SystemExit("Unexpected OCR amounts. Confirm the fixture before retrying.")
            corrected = [{"id": row["id"], "description": row["description"] or known["description"],
                          "quantity": known["quantity"], "line_paise": known["line_paise"]}
                         for row, known in zip(rows, expected["lines"], strict=True)]
            result_review = client.post(url + "/review", json={"lines": corrected,
                                        "printed_total_paise": expected["printed_total_paise"]})
            result_review.raise_for_status()
            result = client.get(url).json()
            result["fixture_review_applied"] = True
        if result["status"] != "ready":
            raise SystemExit("Live scan did not reach a verified counter-offer.")
        reviewed = result.get("fixture_review_applied", False)
        response = client.get(url + "/speech", params={"language": "en-IN", "tone": "polite"})
        result = client.get(url).json()
        result.pop("scan_id", None)
        result.update(mode="live_replay", synthetic=True, fixture=FIXTURE.name,
                      fixture_review_applied=reviewed, label="Replay of a live Sarvam run on a synthetic Activa estimate")
        REPLAY.parent.mkdir(exist_ok=True)
        REPLAY.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        response.raise_for_status()
        if not response.content:
            raise SystemExit("Sarvam returned no audio.")
        REPLAY.with_suffix(".mp3").write_bytes(response.content)
        print("Replay:", result["analysis"]["original_paise"], "->", result["analysis"]["proposed_paise"], flush=True)
        print("Speech:", result["trace"]["speech"], flush=True)


if __name__ == "__main__":
    main()
