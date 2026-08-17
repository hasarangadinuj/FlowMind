"""API tests. EXTRACTOR=fake and SQLite are set in backend/conftest.py,
so these run offline, in about a second, with no API key."""
import pytest
from fastapi.testclient import TestClient

from app.main import app

MONITOR_42K = "I need a second monitor for Rs. 42,000 for development work."
MONITOR_420K = "I need a second monitor for Rs. 420,000 for development work."
VAGUE = "I need some stuff for my desk."


@pytest.fixture(scope="module")
def client():
    # The context manager runs the lifespan, which creates the tables.
    with TestClient(app) as c:
        yield c


def submit(client, raw_text, requester="priya"):
    r = client.post("/api/requests",
                    json={"raw_text": raw_text, "requester": requester})
    assert r.status_code == 200, r.text
    return r.json()


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_submit_produces_decision_and_audit_trail(client):
    body = submit(client, MONITOR_42K)
    assert body["decision"]["rule_id"]
    d = client.get(f"/api/requests/{body['id']}").json()
    assert [e["event_type"] for e in d["events"]] == \
        ["SUBMITTED", "EXTRACTED", "DECIDED"]


@pytest.mark.parametrize("text,outcome,rule_id", [
    (MONITOR_42K, "AUTO_APPROVED", "R060_WITHIN_LIMIT"),
    (MONITOR_420K, "NEEDS_REVIEW", "R070_EXCEEDS_LIMIT"),
    (VAGUE, "NEEDS_INFO", "R010_MISSING_FIELDS"),
])
def test_the_three_demo_cases_through_the_api(client, text, outcome, rule_id):
    body = submit(client, text)
    assert body["status"] == outcome
    assert body["decision"]["outcome"] == outcome
    assert body["decision"]["rule_id"] == rule_id
    assert body["policy_version"] == "1.0.0"


def test_the_api_never_returns_a_decision_field_from_the_model(client):
    body = submit(client, MONITOR_42K)
    assert set(body["extraction"]) == {
        "category", "item", "amount_lkr", "purpose", "risk",
        "missing_fields", "confidence", "extraction_ok",
    }


def test_display_id_is_zero_padded(client):
    body = submit(client, MONITOR_42K)
    assert body["display_id"] == f"REQ-{body['ref']:04d}"
    assert len(body["display_id"]) >= 8


def test_list_and_status_filter(client):
    submit(client, MONITOR_420K)
    all_rows = client.get("/api/requests").json()
    assert len(all_rows) >= 1
    review = client.get("/api/requests?status=NEEDS_REVIEW").json()
    assert review and all(r["status"] == "NEEDS_REVIEW" for r in review)


def test_stats_counts_match_the_list(client):
    submit(client, MONITOR_420K)
    stats = client.get("/api/stats").json()
    rows = client.get("/api/requests").json()
    assert stats["total"] == len(rows)
    for status, n in stats["by_status"].items():
        assert n == sum(1 for r in rows if r["status"] == status)


def test_events_feed_is_newest_first_and_carries_the_ref(client):
    body = submit(client, MONITOR_42K)
    feed = client.get("/api/events").json()
    assert feed
    times = [e["created_at"] for e in feed]
    assert times == sorted(times, reverse=True)
    mine = [e for e in feed if e["request_id"] == body["id"]]
    assert {e["event_type"] for e in mine} == {"SUBMITTED", "EXTRACTED", "DECIDED"}
    assert all(e["ref"] == body["ref"] for e in mine)


def test_human_approval_appends_an_event_and_is_idempotent_once(client):
    body = submit(client, MONITOR_420K)
    rid = body["id"]

    approved = client.post(f"/api/requests/{rid}/approve",
                           json={"actor": "nimal", "note": "ok by me"}).json()
    assert approved["status"] == "APPROVED"
    assert [e["event_type"] for e in approved["events"]] == \
        ["SUBMITTED", "EXTRACTED", "DECIDED", "HUMAN_APPROVED"]
    assert approved["events"][-1]["actor"] == "user:nimal"

    # The DECIDED event is still there, unmodified: nothing is ever updated.
    decided = approved["events"][2]
    assert decided["payload"]["rule_id"] == "R070_EXCEEDS_LIMIT"

    # A second action on a terminal request is refused.
    again = client.post(f"/api/requests/{rid}/approve",
                        json={"actor": "nimal"})
    assert again.status_code == 409


def test_rejection_path(client):
    rid = submit(client, MONITOR_420K)["id"]
    rejected = client.post(f"/api/requests/{rid}/reject",
                           json={"actor": "nimal", "note": "too costly"}).json()
    assert rejected["status"] == "REJECTED"
    assert rejected["events"][-1]["event_type"] == "HUMAN_REJECTED"


def test_unknown_request_is_404(client):
    assert client.get("/api/requests/does-not-exist").status_code == 404


def test_policy_endpoint_exposes_the_thresholds(client):
    p = client.get("/api/policy").json()
    assert p["version"] == "1.0.0"
    assert p["categories"]["hardware"]["auto_approve_limit_lkr"] == 50000
