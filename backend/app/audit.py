from sqlalchemy.orm import Session
from .models import AuditEvent

TERMINAL = {"APPROVED", "REJECTED"}

# The whole event vocabulary. Kept deliberately small.
EVENT_TYPES = ("SUBMITTED", "EXTRACTED", "DECIDED",
               "HUMAN_APPROVED", "HUMAN_REJECTED")


def record(db: Session, request_id: str, event_type: str, actor: str,
           payload: dict | None = None) -> AuditEvent:
    ev = AuditEvent(request_id=request_id, event_type=event_type,
                    actor=actor, payload=payload or {})
    db.add(ev)
    return ev


def project_status(events: list[AuditEvent]) -> str:
    """Rebuild current status from the log. Proves the cached column is
    derivable, and gives you a one-liner to show an auditor."""
    status = "SUBMITTED"
    for ev in events:
        if ev.event_type in ("DECIDED", "HUMAN_APPROVED", "HUMAN_REJECTED"):
            status = ev.payload.get("outcome", status)
    return status
