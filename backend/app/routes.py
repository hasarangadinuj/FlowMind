from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from .db import get_db
from .config import get_extractor, extractor_name
from .models import AuditEvent, Request as ReqModel
from .policy import get_policy
from .rules import evaluate
from .schemas import Outcome
from . import audit

router = APIRouter(prefix="/api")


class SubmitIn(BaseModel):
    raw_text: str
    requester: str


class ActionIn(BaseModel):
    actor: str
    note: str = ""


def _next_ref(db: Session) -> int:
    """Next sequential human reference. Guarded by a unique index on `ref`,
    so a concurrent double-submit raises rather than silently reusing one."""
    return (db.query(func.max(ReqModel.ref)).scalar() or 0) + 1


@router.post("/requests")
def submit(body: SubmitIn, db: Session = Depends(get_db)):
    req = ReqModel(raw_text=body.raw_text, requester=body.requester,
                   ref=_next_ref(db),
                   status="SUBMITTED", policy_version=get_policy().version)
    db.add(req)
    db.flush()
    audit.record(db, req.id, "SUBMITTED", f"user:{body.requester}",
                 {"raw_text": body.raw_text})

    # 1. Understanding
    extraction = get_extractor().extract(body.raw_text)
    req.extraction = extraction.model_dump(mode="json")
    audit.record(db, req.id, "EXTRACTED", extractor_name(), req.extraction)

    # 2. Deciding
    decision = evaluate(extraction, get_policy())
    req.decision = decision.model_dump(mode="json")
    req.status = decision.outcome.value
    req.policy_version = decision.policy_version
    audit.record(db, req.id, "DECIDED", "system:rules", req.decision)

    db.commit()
    return _serialize(req)


@router.get("/requests")
def list_requests(status: str | None = None, limit: int = 500,
                  db: Session = Depends(get_db)):
    q = db.query(ReqModel).order_by(ReqModel.created_at.desc())
    if status:
        q = q.filter(ReqModel.status == status)
    return [_serialize(r) for r in q.limit(limit)]


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    """Counts per status, for the overview tiles and the filter chips.
    Computed in the database so the UI never has to fetch every row to
    know how many there are."""
    rows = dict(db.query(ReqModel.status, func.count(ReqModel.id))
                  .group_by(ReqModel.status).all())
    return {
        "total": sum(rows.values()),
        "by_status": {
            s: rows.get(s, 0) for s in
            ("AUTO_APPROVED", "NEEDS_REVIEW", "NEEDS_INFO",
             "APPROVED", "REJECTED")
        },
    }


@router.get("/events")
def events(limit: int = 200, db: Session = Depends(get_db)):
    """The global audit feed, newest first - every event across every
    request. This is the log the status columns are projected from."""
    rows = (db.query(AuditEvent)
              .order_by(AuditEvent.created_at.desc()).limit(limit).all())
    return [{
        "id": e.id,
        "request_id": e.request_id,
        "ref": e.request.ref,
        "raw_text": e.request.raw_text,
        "event_type": e.event_type,
        "actor": e.actor,
        "payload": e.payload,
        "created_at": e.created_at.isoformat(),
    } for e in rows]


@router.get("/requests/{request_id}")
def detail(request_id: str, db: Session = Depends(get_db)):
    req = db.get(ReqModel, request_id)
    if not req:
        raise HTTPException(404, "not found")
    return _serialize(req, with_events=True)


def _human_action(request_id: str, body: ActionIn, db: Session,
                  outcome: Outcome, event: str):
    req = db.get(ReqModel, request_id)
    if not req:
        raise HTTPException(404, "not found")
    if req.status in ("APPROVED", "REJECTED"):
        raise HTTPException(409, f"already {req.status}")
    req.status = outcome.value
    audit.record(db, req.id, event, f"user:{body.actor}",
                 {"outcome": outcome.value, "note": body.note})
    db.commit()
    return _serialize(req, with_events=True)


@router.post("/requests/{request_id}/approve")
def approve(request_id: str, body: ActionIn, db: Session = Depends(get_db)):
    return _human_action(request_id, body, db, Outcome.APPROVED, "HUMAN_APPROVED")


@router.post("/requests/{request_id}/reject")
def reject(request_id: str, body: ActionIn, db: Session = Depends(get_db)):
    return _human_action(request_id, body, db, Outcome.REJECTED, "HUMAN_REJECTED")


@router.get("/policy")
def policy():
    return get_policy().model_dump()


def _serialize(r: ReqModel, with_events: bool = False) -> dict:
    out = {
        "id": r.id, "ref": r.ref, "display_id": f"REQ-{r.ref:04d}",
        "raw_text": r.raw_text, "requester": r.requester,
        "status": r.status, "extraction": r.extraction, "decision": r.decision,
        "policy_version": r.policy_version,
        "created_at": r.created_at.isoformat(),
    }
    if with_events:
        out["events"] = [{
            "event_type": e.event_type, "actor": e.actor,
            "payload": e.payload, "created_at": e.created_at.isoformat(),
        } for e in r.events]
    return out
