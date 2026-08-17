"""Deterministic policy evaluation.

This module imports nothing from the extraction layer, the database,
or the network. It is a pure function of (Extraction, Policy).
"""
from .schemas import Decision, Extraction, Outcome
from .policy import Policy


def evaluate(extraction: Extraction, policy: Policy) -> Decision:
    """First matching rule wins. Rules are ordered most-restrictive-first."""

    def decide(outcome: Outcome, rule_id: str, reason: str) -> Decision:
        return Decision(
            outcome=outcome,
            rule_id=rule_id,
            reason=reason,
            policy_version=policy.version,
        )

    # R005 - the understanding stage failed. Never guess; ask a human.
    if not extraction.extraction_ok:
        return decide(Outcome.NEEDS_REVIEW, "R005_EXTRACTION_FAILED",
                      "Could not parse the request reliably.")

    # R010 - the requester left something out.
    if extraction.missing_fields:
        return decide(Outcome.NEEDS_INFO, "R010_MISSING_FIELDS",
                      "Missing: " + ", ".join(extraction.missing_fields))

    # R020 - the model wasn't sure enough.
    if extraction.confidence < policy.min_confidence:
        return decide(Outcome.NEEDS_REVIEW, "R020_LOW_CONFIDENCE",
                      f"Confidence {extraction.confidence:.2f} "
                      f"below threshold {policy.min_confidence:.2f}.")

    # R030 - no policy exists for this category.
    cat = policy.categories.get(extraction.category.value)
    if cat is None:
        return decide(Outcome.NEEDS_REVIEW, "R030_UNKNOWN_CATEGORY",
                      f"No policy defined for category "
                      f"'{extraction.category.value}'.")

    # R040 - can't compare an amount we don't have.
    if extraction.amount_lkr is None:
        return decide(Outcome.NEEDS_INFO, "R040_NO_AMOUNT",
                      "No amount could be determined.")

    # R045 - negative or absurd amounts are not a policy question.
    if extraction.amount_lkr < 0:
        return decide(Outcome.NEEDS_REVIEW, "R045_INVALID_AMOUNT",
                      "Amount is negative.")

    # R050 - risk above what this category may auto-approve.
    if extraction.risk.value not in cat.auto_approve_risk:
        return decide(Outcome.NEEDS_REVIEW, "R050_RISK_NOT_AUTO_APPROVABLE",
                      f"Risk '{extraction.risk.value}' requires review for "
                      f"{extraction.category.value}.")

    # R060 - within the limit. The only path to auto-approval.
    if extraction.amount_lkr <= cat.auto_approve_limit_lkr:
        return decide(Outcome.AUTO_APPROVED, "R060_WITHIN_LIMIT",
                      f"{extraction.amount_lkr:,.0f} LKR is within the "
                      f"{cat.auto_approve_limit_lkr:,.0f} LKR limit for "
                      f"{extraction.category.value}.")

    # R070 - fallback. Anything unhandled goes to a human.
    return decide(Outcome.NEEDS_REVIEW, "R070_EXCEEDS_LIMIT",
                  f"{extraction.amount_lkr:,.0f} LKR exceeds the "
                  f"{cat.auto_approve_limit_lkr:,.0f} LKR limit for "
                  f"{extraction.category.value}.")
