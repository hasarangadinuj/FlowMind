"""The audit log is the source of truth; `requests.status` is a cache.
These tests assert the cache is always derivable from the log."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit import project_status, record
from app.db import SessionLocal, init_db
from app.main import app
from app.models import Request as ReqModel


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db() -> Session:
    init_db()
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


def _make(db: Session, **kw) -> ReqModel:
    """Build a Request with the next free ref, the way the route does."""
    nxt = (db.query(func.max(ReqModel.ref)).scalar() or 0) + 1
    req = ReqModel(ref=nxt, status="SUBMITTED", policy_version="1.0.0", **kw)
    db.add(req)
    db.flush()
    return req


def test_project_status_rebuilds_the_cached_column(db):
    req = _make(db, raw_text="I need a chair for 9000.", requester="priya")

    record(db, req.id, "SUBMITTED", "user:priya", {"raw_text": req.raw_text})
    record(db, req.id, "EXTRACTED", "system:fake-extractor",
           {"category": "facilities"})
    record(db, req.id, "DECIDED", "system:rules", {"outcome": "NEEDS_REVIEW"})
    req.status = "NEEDS_REVIEW"
    db.commit()

    db.refresh(req)
    assert project_status(req.events) == req.status


def test_projection_follows_the_human_decision(db):
    req = _make(db, raw_text="I need a flight to Colombo for 30000.",
                requester="priya")
    record(db, req.id, "SUBMITTED", "user:priya", {})
    record(db, req.id, "DECIDED", "system:rules", {"outcome": "NEEDS_REVIEW"})
    record(db, req.id, "HUMAN_APPROVED", "user:nimal", {"outcome": "APPROVED"})
    req.status = "APPROVED"
    db.commit()

    db.refresh(req)
    assert project_status(req.events) == "APPROVED" == req.status


def test_projection_matches_status_for_every_request_in_the_db(client, db):
    """Submit all three demo sentences through the API, then check that
    every stored status can be rebuilt from its own event log."""
    for text in ["I need a second monitor for Rs. 42,000 for development work.",
                 "I need a second monitor for Rs. 420,000 for development work.",
                 "I need some stuff for my desk."]:
        client.post("/api/requests",
                    json={"raw_text": text, "requester": "priya"})

    rows = db.query(ReqModel).all()
    assert rows
    for r in rows:
        assert project_status(r.events) == r.status


def test_refs_are_unique_and_sequential(client):
    """REQ-0001, REQ-0002, ... - the reference a manager reads out loud."""
    refs = [
        client.post("/api/requests",
                    json={"raw_text": "A monitor for 10000.",
                          "requester": "priya"}).json()["ref"]
        for _ in range(3)
    ]
    assert refs == sorted(refs)
    assert len(set(refs)) == 3
    assert refs[1] == refs[0] + 1
