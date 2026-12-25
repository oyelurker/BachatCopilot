"""Contract arithmetic. The model or a reviewer supplies clause roles, text and locations."""

from fractions import Fraction

from .common import integer, reliable, unique_ids


def analyze_agreement(doc, corpus):
    if doc["domain"] != "agreement" or doc.get("currency") != "INR":
        raise ValueError("Expected an INR agreement")
    clauses = doc["clauses"]
    unique_ids(clauses)
    findings = []
    roles = {}
    issues = []
    for clause in clauses:
        role = clause["type"]
        if not isinstance(clause.get("text"), str) or not clause["text"].strip():
            issues.append(f"Confirm wording of clause {clause['id']}")
        integer(clause["page"], "source page", minimum=1)
        roles.setdefault(role, []).append(clause)
        if not reliable(clause):
            issues.append(f"Review clause {clause['id']}")
        findings.append({key: clause[key] for key in ("id", "type", "text", "page")})
    for role in ("rent", "deposit"):
        matches = roles.get(role, [])
        if len(matches) != 1 or matches[0].get("amount_paise") is None:
            issues.append(f"Confirm {role} amount")
    result = {"status": "review" if issues else "ready", "issues": issues, "clauses": findings,
              "deposit_paise": None, "monthly_rent_paise": None, "deposit_months": None,
              "conditional_exit_fees": [], "legal_context": [], "questions": []}
    if issues:
        return result
    rent = integer(roles["rent"][0]["amount_paise"], "monthly rent", minimum=1)
    deposit = integer(roles["deposit"][0]["amount_paise"], "refundable deposit")
    ratio = Fraction(deposit, rent)
    result.update(monthly_rent_paise=rent, deposit_paise=deposit,
                  deposit_months={"numerator": ratio.numerator, "denominator": ratio.denominator})
    for clause in roles.get("exit_fee", []):
        multiple = clause.get("rent_multiple")
        fee = None if multiple is None else rent * integer(multiple, "rent multiple")
        result["conditional_exit_fees"].append({"clause_id": clause["id"], "amount_paise": fee})
    result["questions"].append({"clause_id": roles["deposit"][0]["id"],
                                "text": "Can we agree on the deductions and refund deadline in writing?"})
    for finding in findings:
        if finding["type"] == "deposit":
            finding.update(color="yellow", reason="Confirm refundable cash due and repayment terms.")
        elif finding["type"] == "exit_fee":
            finding.update(color="yellow", reason="A fee may apply if the early-exit condition is met.")
        else:
            finding.update(color="grey", reason="Contract wording only. No external comparison applied.")
    if doc.get("state") == "IN-AP":
        ref = next((entry for entry in corpus if entry["id"] == "ap-tenancy-11"), None)
        if ref:
            result["legal_context"].append({
                "id": ref["id"], "clause_id": roles["deposit"][0]["id"],
                "color": "yellow", "anchor": ref["anchor"], "source": ref["source"],
                "question": ref["question"], "caveat": ref["use"],
            })
    return result
