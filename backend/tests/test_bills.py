from copy import deepcopy
from datetime import timedelta

import pytest

from bachatcopilot.bills import analyze_bill, line_total, record_payment


def test_activa_corrected_offer_is_replayable(bike, corpus, day):
    original = deepcopy(bike)
    unchanged = analyze_bill(bike, corpus, as_of=day)
    assert unchanged["original_paise"] == unchanged["proposed_paise"] == 115400
    actions = bike["demo_actions"]
    result = analyze_bill(bike, corpus, actions, as_of=day)
    assert result["status"] == "ready"
    assert [row["color"] for row in result["findings"]] == ["grey", "red", "yellow", "grey"]
    grip = result["findings"][1]
    assert grip["references"] == ["honda-grip-type2"]
    assert grip["comparison_delta_paise"] == 10000
    assert result["findings"][3]["selected_paise"] == 10000
    assert result["proposed_paise"] == 80400
    assert result["potential_difference_paise"] == 35000
    assert result["estimate_reduction_percent"] == 30
    assert analyze_bill(bike, corpus, actions, as_of=day) == result
    assert analyze_bill(bike, corpus, as_of=day) == unchanged
    assert bike == original
    assert record_payment(result, 85000) == {
        "paid_paise": 85000, "difference_from_original_paise": 30400, "skipped_line_ids": ["polish"]}
    assert record_payment(result, 120000)["difference_from_original_paise"] == -4600


@pytest.mark.parametrize("field,value", [("sku", "TYPE2"), ("unit", "pair"), ("scope", "installed"),
                                        ("tax_basis", "unknown")])
def test_anchor_requires_exact_scope(bike, corpus, day, field, value):
    bike["lines"][1]["facts"][field] = value
    result = analyze_bill(bike, corpus, as_of=day)
    assert result["findings"][1]["color"] == "grey"
    assert result["proposed_paise"] == 115400
    with pytest.raises(ValueError):
        analyze_bill(bike, corpus, {"grip": "reference"}, as_of=day)


def test_quantity_extends_unit_reference(bike, corpus, day):
    bike["lines"][1].update(quantity=2, line_paise=30800)
    bike["printed_total_paise"] += 15400
    result = analyze_bill(bike, corpus, {"grip": "reference"}, as_of=day)
    assert result["findings"][1]["selected_paise"] == 10800
    assert result["potential_difference_paise"] == 20000


def test_matching_price_and_margin(bike, corpus, day):
    bike["lines"][1].update(unit_paise=5400, line_paise=5400)
    bike["printed_total_paise"] -= 10000
    assert analyze_bill(bike, corpus, as_of=day)["findings"][1]["color"] == "green"
    next(ref for ref in corpus if ref["id"] == "honda-grip-type2")["red_margin_bps"] = 100
    bike["lines"][1].update(unit_paise=5454, line_paise=5454)
    bike["printed_total_paise"] += 54
    assert analyze_bill(bike, corpus, as_of=day)["findings"][1]["color"] == "yellow"


@pytest.mark.parametrize("offset", [-1, 365])
def test_only_current_sources_apply(bike, corpus, day, offset):
    assert analyze_bill(bike, corpus, as_of=day + timedelta(days=offset))["findings"][1]["color"] == "grey"


def test_city_and_provider_scope(ac, corpus, day):
    result = analyze_bill(ac, corpus, as_of=day)
    assert result["proposed_paise"] == result["original_paise"] == 442500
    jet, refill = result["findings"]
    assert jet["references"] == ["vijayawada-split_power_jet"]
    assert jet["comparison_delta_paise"] == 9000
    assert refill["color"] == "yellow"
    assert "lg-leak-check" in refill["references"]
    assert "leak" in refill["reason"]
    ac["city"] = "Delhi NCR"
    result = analyze_bill(ac, corpus, as_of=day)
    assert result["findings"][0]["color"] == "grey"
    ac["city"] = "Pune"
    result = analyze_bill(ac, corpus, as_of=day)
    assert result["findings"][0]["color"] == "grey"
    assert result["findings"][1]["references"] == ["lg-leak-check"]
    with pytest.raises(ValueError):
        analyze_bill(ac, corpus, {"refill": "reference"}, as_of=day)


@pytest.mark.parametrize("scenario", ["wrong_total", "missing_total", "uncertain_total", "partial",
                                     "offsetting_errors", "uncertain_balanced", "missing_quantity"])
def test_review_hides_findings_and_offers(bike, corpus, day, scenario):
    if scenario == "wrong_total":
        bike["printed_total_paise"] += 900
    elif scenario == "missing_total":
        bike["printed_total_paise"] = None
    elif scenario == "uncertain_total":
        bike["printed_total_confidence_bps"] = 4000
    elif scenario == "partial":
        bike["lines"][0]["line_paise"] = None
    elif scenario == "offsetting_errors":
        bike["lines"][0]["unit_paise"] += 900
        bike["lines"][1]["unit_paise"] -= 900
    elif scenario == "uncertain_balanced":
        bike["lines"][1]["confidence_bps"] = 7000
    else:
        bike["lines"][0]["quantity"] = None
    result = analyze_bill(bike, corpus, bike["demo_actions"], as_of=day)
    assert result["status"] == "review"
    assert result["issues"] and result["findings"] == []
    assert result["proposed_paise"] is None and result["potential_difference_paise"] is None
    with pytest.raises(ValueError):
        record_payment(result, 85000)


def test_inline_correction_reopens_analysis(bike, corpus, day):
    bike["lines"][1]["unit_paise"] = 5400
    assert analyze_bill(bike, corpus, as_of=day)["status"] == "review"
    bike["lines"][1]["unit_paise"] = 15400
    assert analyze_bill(bike, corpus, as_of=day)["status"] == "ready"


def test_rounding_and_discounted_line():
    assert line_total({"quantity": 3, "unit_paise": 25, "discount_paise": 25,
                       "exclusive_tax_bps": 100}) == 51


def test_recompute_invoice_adjustments_in_order(bike, corpus, day):
    bike["adjustments"] = [
        {"kind": "fixed_fee", "paise": 100, "confidence_bps": 9900},
        {"kind": "discount_bps", "bps": 1000, "confidence_bps": 9900},
        {"kind": "tax_bps", "bps": 1800, "confidence_bps": 9900}]
    bike["printed_total_paise"] = 122661
    result = analyze_bill(bike, corpus, {"polish": "skip"}, as_of=day)
    assert result["findings"][1]["color"] == "yellow"
    assert result["proposed_paise"] == 96111


@pytest.mark.parametrize("adjustment", ["roundoff", "unallocated_charge", "unallocated_discount"])
def test_edits_require_confirmation_of_unknown_adjustments(bike, corpus, day, adjustment):
    if adjustment == "roundoff":
        bike["roundoff_paise"] = 1
    else:
        bike["adjustments"] = [{"kind": adjustment, "paise": 1, "confidence_bps": 9999}]
    bike["printed_total_paise"] += -1 if adjustment == "unallocated_discount" else 1
    assert analyze_bill(bike, corpus, as_of=day)["status"] == "ready"
    result = analyze_bill(bike, corpus, {"polish": "skip"}, as_of=day)
    assert result["status"] == "review_adjustments" and result["proposed_paise"] is None


@pytest.mark.parametrize("choices", [{"misc": "skip"}, {"fake": "keep"}, {"grip": "skip"}])
def test_invalid_actions(bike, corpus, day, choices):
    with pytest.raises(ValueError):
        analyze_bill(bike, corpus, choices, as_of=day)


@pytest.mark.parametrize("value", [True, "5400", 54.0, -1])
def test_prices_are_nonnegative_integer_paise(bike, corpus, day, value):
    bike["lines"][1]["unit_paise"] = value
    with pytest.raises(ValueError):
        analyze_bill(bike, corpus, as_of=day)


def test_row_ids_are_unique(bike, corpus, day):
    bike["lines"][1]["id"] = bike["lines"][0]["id"]
    with pytest.raises(ValueError):
        analyze_bill(bike, corpus, as_of=day)
