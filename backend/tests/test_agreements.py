import pytest

from bachatcopilot.agreements import analyze_agreement


def test_pg_contract_arithmetic_and_evidence(pg, corpus):
    result = analyze_agreement(pg, corpus)
    assert result["status"] == "ready"
    assert result["monthly_rent_paise"] == 1000000
    assert result["deposit_paise"] == 4000000
    assert result["deposit_months"] == {"numerator": 4, "denominator": 1}
    assert result["conditional_exit_fees"] == [{"clause_id": "3", "amount_paise": 1000000}]
    context, = result["legal_context"]
    assert context["color"] == "yellow"
    assert "11(2)" in context["anchor"]
    assert "one month" in context["anchor"]
    assert "commencement" in context["caveat"]
    assert result["clauses"][1]["text"] == pg["clauses"][1]["text"]
    assert result["clauses"][1]["page"] == 1
    assert result["clauses"][1]["color"] == result["clauses"][2]["color"] == "yellow"
    assert result["questions"][0]["clause_id"] == "2"
    assert "potential_difference_paise" not in result


@pytest.mark.parametrize("state,occupancy,confirmed,visible", [
    ("IN-AP", "residential_tenancy", True, True), ("IN-AP", "pg", True, True),
    ("IN-AP", "residential_tenancy", False, True), ("IN-MH", "residential_tenancy", True, False),
    ("IN-DL", "residential_tenancy", True, False), (None, "residential_tenancy", True, False)])
def test_jurisdiction_and_occupancy_scope(pg, corpus, state, occupancy, confirmed, visible):
    pg.update(state=state, occupancy=occupancy, applicability_confirmed=confirmed)
    result = analyze_agreement(pg, corpus)
    assert bool(result["legal_context"]) == visible
    if visible:
        assert "save an agreement to the contrary" in result["legal_context"][0]["anchor"]
        assert result["legal_context"][0]["color"] == "yellow"
    assert result["deposit_paise"] == 4000000


@pytest.mark.parametrize("scenario", ["missing", "duplicate", "uncertain", "missing_amount"])
def test_ambiguous_contract_suppresses_arithmetic(pg, corpus, scenario):
    if scenario == "missing":
        pg["clauses"].pop(0)
    elif scenario == "duplicate":
        pg["clauses"].append({**pg["clauses"][0], "id": "5"})
    elif scenario == "uncertain":
        pg["clauses"][1]["confidence_bps"] = 3000
    else:
        pg["clauses"][1]["amount_paise"] = None
    result = analyze_agreement(pg, corpus)
    assert result["status"] == "review" and result["deposit_months"] is None
    assert result["legal_context"] == []


def test_noninteger_deposit_multiple_is_exact(pg, corpus):
    pg["clauses"][1]["amount_paise"] = 2500000
    assert analyze_agreement(pg, corpus)["deposit_months"] == {"numerator": 5, "denominator": 2}
