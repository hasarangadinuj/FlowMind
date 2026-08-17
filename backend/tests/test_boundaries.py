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


@pytest.mark.parametrize("amount,expected", [
    (0,        Outcome.AUTO_APPROVED),
    (49999.99, Outcome.AUTO_APPROVED),
    (50000,    Outcome.AUTO_APPROVED),   # inclusive boundary - documented
    (50000.01, Outcome.NEEDS_REVIEW),
    (420000,   Outcome.NEEDS_REVIEW),
])
def test_hardware_limit_boundary(amount, expected):
    assert evaluate(ex(amount_lkr=amount), P).outcome is expected


@pytest.mark.parametrize("conf,expected", [
    (0.69, Outcome.NEEDS_REVIEW),
    (0.70, Outcome.AUTO_APPROVED),
    (0.71, Outcome.AUTO_APPROVED),
])
def test_confidence_boundary(conf, expected):
    assert evaluate(ex(confidence=conf), P).outcome is expected


def test_missing_fields_beats_everything():
    d = evaluate(ex(amount_lkr=10, missing_fields=["amount"]), P)
    assert d.outcome is Outcome.NEEDS_INFO
    assert d.rule_id == "R010_MISSING_FIELDS"


def test_unknown_category_never_auto_approves():
    assert evaluate(ex(category=Category.OTHER, amount_lkr=1), P).outcome \
        is Outcome.NEEDS_REVIEW


def test_travel_always_reviewed():
    assert evaluate(ex(category=Category.TRAVEL, amount_lkr=1), P).outcome \
        is Outcome.NEEDS_REVIEW


def test_failed_extraction_fails_closed():
    assert evaluate(ex(extraction_ok=False), P).outcome is Outcome.NEEDS_REVIEW


def test_every_decision_carries_policy_version():
    assert evaluate(ex(), P).policy_version == P.version
