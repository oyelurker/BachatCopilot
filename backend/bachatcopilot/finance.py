"""Local ledger calculations. All monetary values are integer paise."""

import base64
import calendar
import io
import re
from datetime import date
from typing import Annotated, Literal
from urllib.parse import quote, urlencode

import qrcode
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

router = APIRouter(prefix="/api")
Money = Annotated[int, Field(strict=True, ge=0, le=10**12)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Category = Literal["Food", "Travel", "Bills", "Auto & Home", "Rent", "Shopping", "Transfers"]
BUDGET = {"Food": 550000, "Travel": 300000, "Bills": 250000, "Auto & Home": 400000,
          "Rent": 1200000, "Shopping": 200000, "Transfers": 100000}


def rupees(value: str, allow_zero=False):
    if not re.fullmatch(r"[0-9]{1,11}(?:\.[0-9]{1,2})?", value):
        raise HTTPException(422, "Enter rupees with up to two decimal places.")
    whole, _, fraction = value.partition(".")
    amount = int(whole) * 100 + int(fraction.ljust(2, "0"))
    if amount > 10**12 or (not amount and not allow_zero):
        raise HTTPException(422, "Enter an amount within the supported range.")
    return amount


class Draft(BaseModel):
    merchant: Name
    category: Category
    amount: str


@router.post("/ledger/entry")
def entry(draft: Draft):
    return {"merchant": draft.merchant, "category": draft.category, "amount_paise": rupees(draft.amount)}


class Message(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


@router.post("/ledger/parse-sms")
def parse_sms(message: Message):
    text = " ".join(message.text.split())
    debit = re.search(r"\b(debited|spent|paid|sent|transferred|withdrawn)\b", text, re.I)
    if not debit or re.search(r"\b(failed|declined|reversed|refund|OTP)\b", text, re.I):
        raise HTTPException(422, "Paste a successful debit or payment message.")
    transaction = re.split(r"\b(?:avl|avail(?:able)?|closing|bal(?:ance)?)\b", text, flags=re.I)[0]
    amounts = re.findall(r"(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d+)?)(?!\d)", transaction, re.I)
    if len(amounts) != 1:
        raise HTTPException(422, "Could not identify a single transaction amount.")
    number = amounts[0]
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?", number):
        raise HTTPException(422, "Check the amount in the message.")
    payee = re.search(r"\b(?:to(?:\s+(?:VPA|UPI ID))?|at|towards)\s+(.+?)(?=\s+(?:on|via|ref|UPI ref|avl|bal|txn|dated|using|UPI txn)\b|[;,]|$)", transaction, re.I)
    merchant = payee.group(1).strip(" .:-")[:100] if payee else ""
    if not merchant:
        raise HTTPException(422, "Could not identify the payee. Use manual entry.")
    rules = {"Food": "swiggy|zomato|cafe|restaurant", "Travel": "uber|rapido|ola", "Bills": "jio|airtel|electricity|bescom|netflix|hotstar|prime video",
             "Rent": r"\brent\b|\bpg\b", "Auto & Home": "petrol|service|hardware", "Shopping": "amazon|myntra|flipkart"}
    category = next((cat for cat, pattern in rules.items() if re.search(pattern, merchant, re.I)), "Transfers")
    return {"merchant": merchant, "category": category, "amount_paise": rupees(number.replace(",", ""))}


class Payee(BaseModel):
    name: Name
    vpa: str = Field(max_length=100, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*$")


class Split(BaseModel):
    amount: str | None = None
    amount_paise: Money | None = None
    names: list[Name] = Field(min_length=2, max_length=50)
    shares: list[str] | None = Field(default=None, max_length=50)
    payee: Payee | None = None


def upi_uri(payee: Payee, amount_paise: int):
    rupee, paise = divmod(amount_paise, 100)
    return "upi://pay?" + urlencode(
        {"pa": payee.vpa, "pn": payee.name, "am": f"{rupee}.{paise:02d}", "cu": "INR"},
        quote_via=quote, safe="@",
    )


def upi_payment(payee, amount_paise):
    uri = upi_uri(payee, amount_paise)
    image = io.BytesIO()
    qrcode.make(uri, box_size=5, border=4).save(image, format="PNG")
    return {"uri": uri, "qr": "data:image/png;base64," + base64.b64encode(image.getvalue()).decode("ascii")}


@router.post("/split/calculate")
def split(bill: Split):
    if (bill.amount is None) == (bill.amount_paise is None):
        raise HTTPException(422, "Specify one bill total.")
    total = rupees(bill.amount) if bill.amount is not None else bill.amount_paise
    if not total or len(set(n.casefold() for n in bill.names)) != len(bill.names):
        raise HTTPException(422, "Use a positive bill total and distinct names.")
    if bill.shares is None:
        base, extra = divmod(total, len(bill.names))
        amounts = [base + (i < extra) for i in range(len(bill.names))]
    else:
        amounts = [rupees(value, allow_zero=True) for value in bill.shares]
        if len(amounts) != len(bill.names) or sum(amounts) != total:
            raise HTTPException(422, "Custom shares must add up to the bill total.")
    people = [{"name": name, "amount_paise": amount} for name, amount in zip(bill.names, amounts)]
    if bill.payee:
        for person in people:
            if person["amount_paise"]:
                person["upi"] = upi_payment(bill.payee, person["amount_paise"])
    return {"total_paise": total, "people": people}


class Outcome(BaseModel):
    original_paise: Money
    paid: str


@router.post("/ledger/outcome")
def outcome(data: Outcome):
    paid = rupees(data.paid, allow_zero=True)
    return {"paid_paise": paid, "saved_paise": max(0, data.original_paise - paid)}


class Expense(BaseModel):
    date: date
    amount_paise: Money
    category: Category
    merchant: Name | None = None


class Ledger(BaseModel):
    entries: list[Expense]
    savings: dict[str, Money]
    reviews: dict[str, Literal["approved", "dismissed"]]
    budgets: dict[str, dict[Category, Money]] = Field(default_factory=dict)


RECURRING_LABELS = {"Rent": r"\b(?:rent|pg)\b", "Mobile": r"\b(?:jio|airtel|vi prepaid|bsnl)\b",
                    "OTT": r"\b(?:netflix|hotstar|jiohotstar|prime video|ott|sonyliv|zee5)\b"}


def recurring_expenses(entries, today):
    groups = {}
    for entry in entries:
        if not entry.merchant or entry.date > today or not entry.amount_paise:
            continue
        merchant = " ".join(entry.merchant.casefold().split())
        groups.setdefault((merchant, entry.category), []).append(entry)
    rows = []
    for (_, category), group in groups.items():
        group.sort(key=lambda entry: entry.date, reverse=True)
        latest = group[0]
        period = latest.date.strftime("%Y-%m")
        if period != today.strftime("%Y-%m"):
            continue
        kind = "Rent" if category == "Rent" else next(
            (key for key, pattern in RECURRING_LABELS.items() if re.search(pattern, latest.merchant, re.I)), None
        )
        matched_cycle = any(25 <= (latest.date - entry.date).days <= 35 and entry.amount_paise == latest.amount_paise
                            for entry in group[1:])
        if kind or matched_cycle:
            rows.append({"merchant": latest.merchant, "kind": kind or "Recurring",
                         "amount_paise": sum(entry.amount_paise for entry in group if entry.date.strftime("%Y-%m") == period)})
    return {"items": sorted(rows, key=lambda row: (-row["amount_paise"], row["merchant"].casefold())),
            "total_paise": sum(row["amount_paise"] for row in rows)}


@router.post("/ledger/summary")
def summary(ledger: Ledger, day: date | None = None):
    today = day or date.today()
    month = today.strftime("%Y-%m")
    days = calendar.monthrange(today.year, today.month)[1]
    budget = BUDGET.copy()
    if ledger.reviews.get(month) == "approved":
        budget["Food"] += 50000
        budget["Shopping"] -= 50000
    budget.update(ledger.budgets.get(month, {}))
    totals = dict.fromkeys(budget, 0)
    daily = [0] * (today.day + 1)
    for row in ledger.entries:
        if row.date.strftime("%Y-%m") == month and row.date <= today:
            totals[row.category] += row.amount_paise
            daily[row.date.day] += row.amount_paise
    for i in range(1, len(daily)):
        daily[i] += daily[i - 1]
    spent, limit = daily[-1], sum(budget.values())
    return {"month": month, "day": today.day, "days": days, "budget": limit, "spent": spent, "left": limit - spent,
            "pace": limit * today.day // days - spent, "saved": sum(ledger.savings.values()), "daily": daily,
            "pace_percent": spent * 100 * days // (limit * today.day) if limit else None,
            "recurring": recurring_expenses(ledger.entries, today),
            "categories": [{"name": k, "spent": totals[k], "budget": b, "remaining_paise": b - totals[k],
                            "percent": totals[k] * 100 // b if b else (100 if totals[k] else 0)}
                           for k, b in budget.items()]}


@router.get("/ledger/seed")
def seed(day: date | None = None):
    today = day or date.today()
    samples = [(1,"PG rent","Rent",9500),(2,"Jio prepaid","Bills",349),(3,"Swiggy","Food",385),
               (4,"Urban Company","Auto & Home",899),(6,"Uber","Travel",264),(7,"UPI · Aanya","Transfers",450),
               (9,"Zomato","Food",625),(10,"Electricity","Bills",1120),(12,"IndianOil","Auto & Home",750),
               (14,"Rapido","Travel",96),(16,"D-Mart","Food",1480),(19,"Swiggy","Food",320),
               (21,"Uber","Travel",232),(23,"Zomato","Food",540),(25,"Rapido","Travel",85),
               (27,"Swiggy","Food",460),(30,"Uber","Travel",270),(2,"Netflix","Bills",199)]
    entries = [{"id": f"sample-{i}", "merchant": merchant, "category": category, "amount_paise": amount * 100,
                "date": today.replace(day=d).isoformat()} for i, (d, merchant, category, amount) in enumerate(samples) if d <= today.day]
    state = {"entries": entries, "savings": {}, "reviews": {}}
    return {"state": state, "summary": summary(Ledger(**state), today)}
