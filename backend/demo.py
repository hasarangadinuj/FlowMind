"""Phase 4 checkpoint script: the three demo sentences, end to end.

    python demo.py            # uses whatever EXTRACTOR/.env says
    EXTRACTOR=fake python demo.py

Understanding -> Deciding, printed side by side. No database involved.
"""
from app.config import get_extractor, extractor_name
from app.policy import get_policy
from app.rules import evaluate

SENTENCES = [
    "I need a second monitor for Rs. 42,000 for development work.",
    "I need a second monitor for Rs. 420,000 for development work.",
    "I need some stuff for my desk.",
]


def main() -> None:
    extractor = get_extractor()
    policy = get_policy()
    print(f"extractor: {extractor_name()}   policy: v{policy.version}\n")

    for sentence in SENTENCES:
        extraction = extractor.extract(sentence)
        decision = evaluate(extraction, policy)
        print(f'"{sentence}"')
        print(f"  extracted : category={extraction.category.value} "
              f"item={extraction.item!r} amount={extraction.amount_lkr} "
              f"risk={extraction.risk.value} "
              f"confidence={extraction.confidence:.2f} "
              f"missing={extraction.missing_fields}")
        print(f"  decision  : {decision.outcome.value}  "
              f"[{decision.rule_id}]  {decision.reason}\n")


if __name__ == "__main__":
    main()
