from datetime import date

import pytest
from fastapi.testclient import TestClient

from bachatcopilot.api import app

client = TestClient(app)


@pytest.mark.parametrize(("text", "paise", "merchant", "category"), [
    ("INR 245.50 debited to Swiggy via UPI. Avl Bal INR 1120", 24550, "Swiggy", "Food"),
    ("Paid Rs. 1,24,321.09 to VPA aanya@upi on 25/12", 12432109, "aanya@upi", "Transfers"),
    ("₹85 spent at Rapido on 1 Dec", 8500, "Rapido", "Travel"),
    ("Sent INR 349 to Jio prepaid Ref 2452", 34900, "Jio prepaid", "Bills"),
])
def test_sms(text, paise, merchant, category):
    result = client.post("/api/ledger/parse-sms", json={"text": text})
    assert result.status_code == 200
    assert result.json() == {"amount_paise": paise, "merchant": merchant, "category": category}


@pytest.mark.parametrize("text", [
    "INR 500 credited to A/C", "Paid INR 2.345 to Uber", "Payment failed: paid ₹50 to Jio",
    "Paid via UPI. Avl Bal ₹900", "Paid INR 250", "Paid ₹0 to Jio", "Paid ₹20 and ₹40 to Uber",
])
def test_invalid_sms(text):
    assert client.post("/api/ledger/parse-sms", json={"text": text}).status_code == 422


def calculate(**values):
    return client.post("/api/split/calculate", json={"names": ["Anu", "Ali", "Harsh"], **values})


@pytest.mark.parametrize(("values", "expected"), [
    ({"amount": "100.00"}, [3334, 3333, 3333]),
    ({"amount_paise": 2}, [1, 1, 0]),
    ({"amount": "25.01", "shares": ["0", "20", "5.01"]}, [0, 2000, 501]),
])
def test_split(values, expected):
    result = calculate(**values).json()
    assert [row["amount_paise"] for row in result["people"]] == expected
    assert sum(expected) == result["total_paise"]


@pytest.mark.parametrize("values", [
    {"amount_paise": 3.5}, {"amount_paise": True}, {"amount": "-1"}, {"amount": "0"},
    {"amount": "1", "shares": ["0", "1"]}, {"amount": "3", "shares": ["1", "1", "2"]},
    {"amount": "1", "names": ["A", " a "]}, {"amount": "1", "amount_paise": 100},
])
def test_invalid_split(values):
    assert calculate(**values).status_code == 422


def test_monthly_dashboard_and_outcomes():
    day = date(2026, 12, 25).isoformat()
    payload = client.get("/api/ledger/seed", params={"day": day}).json()
    state = payload["state"]
    base = payload["summary"]
    assert base["spent"] == base["daily"][-1] == sum(e["amount_paise"] for e in state["entries"])
    state["entries"].append({"date": "2026-11-30", "category": "Food", "amount_paise": 123})
    state["reviews"]["2026-12"] = "approved"
    for paid in ("128", "100"):
        outcome = client.post("/api/ledger/outcome", json={"original_paise": 15000, "paid": paid}).json()
        state["savings"]["bill"] = outcome["saved_paise"]
    summary = client.post("/api/ledger/summary", params={"day": day}, json=state).json()
    assert summary["saved"] == 5000
    assert summary["spent"] == base["spent"]
    assert summary["budget"] == base["budget"]
    assert summary["categories"][0]["budget"] == base["categories"][0]["budget"] + 50000
    assert summary["left"] == summary["budget"] - summary["spent"]
