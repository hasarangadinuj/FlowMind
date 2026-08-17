import re
from ..schemas import Extraction, Category, Risk

# keyword -> (category, canonical item name)
KEYWORDS = [
    ("monitor arm", Category.HARDWARE, "monitor arm"),
    ("monitor", Category.HARDWARE, "monitor"),
    ("laptop", Category.HARDWARE, "laptop"),
    ("keyboard", Category.HARDWARE, "keyboard"),
    ("webcam", Category.HARDWARE, "webcam"),
    ("ssd", Category.HARDWARE, "external SSD"),
    ("dock", Category.HARDWARE, "USB-C dock"),
    ("tablet", Category.HARDWARE, "graphics tablet"),
    ("charger", Category.HARDWARE, "laptop charger"),
    ("licence", Category.SOFTWARE, "software licence"),
    ("license", Category.SOFTWARE, "software licence"),
    ("subscription", Category.SOFTWARE, "subscription"),
    ("seats", Category.SOFTWARE, "software seats"),
    ("course", Category.TRAINING, "training course"),
    ("training", Category.TRAINING, "training"),
    ("conference", Category.TRAINING, "conference ticket"),
    ("flight", Category.TRAVEL, "flight"),
    ("chair", Category.FACILITIES, "ergonomic chair"),
    ("desk", Category.FACILITIES, "desk"),
    ("coffee machine", Category.FACILITIES, "coffee machine"),
]

# Phrases that should not auto-approve even when they look cheap.
ELEVATED = ("production", "credential", "customer data", "database access",
            "warehouse", "payment", "access to")

PURPOSE_RE = re.compile(
    r"\b(?:for|because of|because|to)\s+(.{6,60}?)(?:[.,]|$)", re.IGNORECASE
)


class FakeExtractor:
    """Crude keyword extractor. Exists so the whole system is testable
    without an API key, so CI never calls a paid service, and so the demo
    database can be seeded without burning a rate-limited quota.

    It is deliberately dumb: it does not normalise "forty-two thousand",
    and it guesses. That is the honest difference between it and the model.
    """

    def extract(self, raw_text: str) -> Extraction:
        text = raw_text.lower()

        amount = None
        m = re.search(r"(\d[\d,]*(?:\.\d+)?)", text.replace(" ", ""))
        if m:
            amount = float(m.group(1).replace(",", ""))

        category, item = Category.OTHER, None
        for kw, cat, name in KEYWORDS:
            if kw in text:
                category, item = cat, name
                break

        purpose = None
        pm = PURPOSE_RE.search(raw_text)
        if pm:
            candidate = pm.group(1).strip()
            # "for Rs. 42,000" is an amount, not a purpose.
            if not re.match(r"^(rs\.?|lkr)?\s*[\d,]+$", candidate, re.IGNORECASE):
                purpose = candidate

        risk = Risk.LOW
        if any(word in text for word in ELEVATED):
            risk = Risk.HIGH

        missing = []
        if amount is None:
            missing.append("amount")
        if category is Category.OTHER:
            missing.append("item")

        return Extraction(
            category=category, item=item, amount_lkr=amount,
            purpose=purpose, risk=risk, missing_fields=missing,
            confidence=0.4 if missing else 0.9,
        )
