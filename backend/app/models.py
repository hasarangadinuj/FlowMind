import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, JSON, ForeignKey, Text, Integer
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Request(Base):
    __tablename__ = "requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    # Human-facing sequential reference, rendered as REQ-0142. The UUID stays
    # the real identity; `ref` exists so people can say one out loud.
    ref: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    raw_text: Mapped[str] = mapped_column(Text)
    requester: Mapped[str] = mapped_column(String(120))
    # cached projection of the event log - never the source of truth
    status: Mapped[str] = mapped_column(String(32), index=True)
    extraction: Mapped[dict] = mapped_column(JSON, default=dict)
    decision: Mapped[dict] = mapped_column(JSON, default=dict)
    policy_version: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    events: Mapped[list["AuditEvent"]] = relationship(
        back_populates="request", order_by="AuditEvent.created_at"
    )


class AuditEvent(Base):
    """Append-only. No UPDATE, no DELETE, ever."""
    __tablename__ = "audit_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    request_id: Mapped[str] = mapped_column(ForeignKey("requests.id"), index=True)
    event_type: Mapped[str] = mapped_column(String(40))   # SUBMITTED, EXTRACTED, ...
    actor: Mapped[str] = mapped_column(String(80))        # system:rules | user:priya
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    request: Mapped[Request] = relationship(back_populates="events")
