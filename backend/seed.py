"""Populate a running FlowMind with realistic demo traffic.

    python seed.py [BASE_URL] [DELAY_SECONDS]
    python seed.py http://localhost:8000 7

Submits a spread of requests across every category, every outcome, and both
sides of each limit, then has a manager act on a couple of them so the audit
log has human events in it too. Safe to re-run; it appends.

DELAY_SECONDS spaces the submissions out. The Gemini free tier is rate
limited per minute, and firing 24 requests at it in three seconds gets most
of them a 429 - which the system correctly turns into R005_EXTRACTION_FAILED,
but which makes for a boring seeded database. Set it to 0 when EXTRACTOR=fake.
"""
import sys
import time
import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
DELAY = float(sys.argv[2]) if len(sys.argv) > 2 else 7.0

REQUESTS = [
    # (requester, sentence)
    ("priya",     "I need a second monitor for Rs. 42,000 for development work."),
    ("priya",     "I need a second monitor for Rs. 420,000 for development work."),
    ("kasun",     "I need some stuff for my desk."),
    ("nimal",     "Requesting a mechanical keyboard for Rs. 18,500 for daily development."),
    ("ayesha",    "Please approve a JetBrains all-products licence at Rs. 21,000 per year."),
    ("dilan",     "I need Figma organisation seats costing Rs. 96,000 annually for the design team."),
    ("tharindu",  "Need a laptop upgrade, Rs. 385,000, current one cannot run our Docker stack."),
    ("sanduni",   "Requesting an ergonomic chair for Rs. 12,400 because of back pain."),
    ("viran",     "I want to attend the AWS re:Invent course online, Rs. 68,000, for the platform migration."),
    ("priya",     "Booking a flight to Singapore for the client kickoff, Rs. 145,000."),
    ("kasun",     "Standing desk for Rs. 47,000 for the new hire."),
    ("nimal",     "Renew our Datadog subscription at Rs. 240,000 for the year."),
    ("ayesha",    "I need a webcam."),
    ("dilan",     "Please get me a USB-C dock for Rs. 9,800 for the office setup."),
    ("tharindu",  "Requesting production database credentials to debug the payment reconciliation job."),
    ("sanduni",   "Training course on secure code review, Rs. 74,500, for the whole backend team."),
    ("viran",     "New monitor arm, Rs. 6,200, for the standing desk."),
    ("priya",     "I need an external SSD, 2TB, for Rs. 31,000 to hold build artefacts."),
    ("kasun",     "Can I get a subscription to something for note taking?"),
    ("nimal",     "Requesting Rs. 55,000 for a graphics tablet for the design handoff work."),
    ("ayesha",    "Office coffee machine for the third floor, Rs. 88,000."),
    ("dilan",     "Conference ticket for DevOps Days Colombo, Rs. 22,000."),
    ("tharindu",  "I need access to the customer data warehouse to build the churn report."),
    ("sanduni",   "Replacement charger for my work laptop, Rs. 7,500."),
]

# (index into REQUESTS, action, actor, note) - applied after submission
ACTIONS = [
    (1,  "approve", "viran", "Approved - replacing a failed 4K panel, quote checked."),
    (6,  "reject",  "viran", "Use the standard spec machine instead."),
    (9,  "approve", "viran", "Client kickoff is contractually committed."),
    (11, "reject",  "viran", "Renegotiate the tier before renewal."),
]


def main() -> None:
    created = []
    with httpx.Client(base_url=BASE, timeout=60.0) as c:
        c.get("/health").raise_for_status()

        for i, (requester, text) in enumerate(REQUESTS):
            if i and DELAY:
                time.sleep(DELAY)
            r = c.post("/api/requests",
                       json={"raw_text": text, "requester": requester})
            r.raise_for_status()
            b = r.json()
            created.append(b)
            flag = "  <- extraction failed" \
                if b["decision"]["rule_id"] == "R005_EXTRACTION_FAILED" else ""
            print(f"{b['display_id']}  {b['status']:<14} "
                  f"{b['decision']['rule_id']:<32} {text[:44]}{flag}",
                  flush=True)

        print()
        for idx, action, actor, note in ACTIONS:
            if idx >= len(created):
                continue
            target = created[idx]
            r = c.post(f"/api/requests/{target['id']}/{action}",
                       json={"actor": actor, "note": note})
            if r.status_code == 409:
                print(f"{target['display_id']}  already terminal, skipped")
                continue
            r.raise_for_status()
            print(f"{target['display_id']}  -> {r.json()['status']} by {actor}")

    print(f"\nSeeded {len(created)} requests into {BASE}")


if __name__ == "__main__":
    main()
