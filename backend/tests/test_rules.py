"""Rule-by-rule coverage: each rule ID has at least one test that reaches it,
and the ordering between rules is pinned."""
import pytest
from app.policy import get_policy
from app.rules import evaluate
from app.schemas import Extraction, Outcome, Category, Risk

P = get_policy()


def ex(**kw):
    base = dict(category=Category.HARDWARE, item="monitor", amount_lkr=42000,
                purpose="development work", risk=Risk.LOW,
                missing_fields=[], confidence=0.95)
    base.update(kw)
    return Extraction(**base)


def test_r005_extraction_failed():
    d = evaluate(ex(extraction_ok=False, confidence=0.99), P)
    assert (d.outcome, d.rule_id) == (Outcome.NEEDS_REVIEW,
                                      "R005_EXTRACTION_FAILED")


def test_r005_outranks_missing_fields():
    d = evaluate(ex(extraction_ok=False, missing_fields=["amount"]), P)
    assert d.rule_id == "R005_EXTRACTION_FAILED"


def test_r010_missing_fields():
    d = evaluate(ex(missing_fields=["amount", "item"]), P)
    assert d.outcome is Outcome.NEEDS_INFO
    assert d.reason == "Missing: amount, item"


def test_r020_low_confidence():
    d = evaluate(ex(confidence=0.10), P)
    assert (d.outcome, d.rule_id) == (Outcome.NEEDS_REVIEW,
                                      "R020_LOW_CONFIDENCE")


def test_r030_unknown_category():
    d = evaluate(ex(category=Category.OTHER), P)
    assert d.rule_id == "R030_UNKNOWN_CATEGORY"


def test_r040_no_amount():
    d = evaluate(ex(amount_lkr=None), P)
    assert (d.outcome, d.rule_id) == (Outcome.NEEDS_INFO, "R040_NO_AMOUNT")


def test_r045_negative_amount():
    d = evaluate(ex(amount_lkr=-1), P)
    assert (d.outcome, d.rule_id) == (Outcome.NEEDS_REVIEW,
                                      "R045_INVALID_AMOUNT")


@pytest.mark.parametrize("risk", [Risk.MEDIUM, Risk.HIGH])
def test_r050_risk_not_auto_approvable(risk):
    d = evaluate(ex(risk=risk), P)
    assert d.rule_id == "R050_RISK_NOT_AUTO_APPROVABLE"


def test_r060_within_limit():
    d = evaluate(ex(amount_lkr=42000), P)
    assert (d.outcome, d.rule_id) == (Outcome.AUTO_APPROVED,
                                      "R060_WITHIN_LIMIT")


def test_r070_exceeds_limit():
    d = evaluate(ex(amount_lkr=420000), P)
    assert (d.outcome, d.rule_id) == (Outcome.NEEDS_REVIEW,
                                      "R070_EXCEEDS_LIMIT")


def test_software_limit_is_lower_than_hardware():
    """Same amount, different category -> different outcome."""
    assert evaluate(ex(category=Category.SOFTWARE, amount_lkr=30000),
                    P).outcome is Outcome.NEEDS_REVIEW
    assert evaluate(ex(category=Category.HARDWARE, amount_lkr=30000),
                    P).outcome is Outcome.AUTO_APPROVED


def test_evaluate_is_deterministic():
    e = ex()
    first = evaluate(e, P)
    for _ in range(50):
        assert evaluate(e, P) == first


def test_the_three_demo_cases():
    """The product, as three assertions."""
    cheap = evaluate(ex(amount_lkr=42000), P)
    dear = evaluate(ex(amount_lkr=420000), P)
    vague = evaluate(ex(category=Category.OTHER, amount_lkr=None,
                        confidence=0.4, missing_fields=["amount", "item"]), P)
    assert cheap.outcome is Outcome.AUTO_APPROVED
    assert dear.outcome is Outcome.NEEDS_REVIEW
    assert vague.outcome is Outcome.NEEDS_INFO
