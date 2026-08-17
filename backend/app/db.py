import logging
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from .config import settings
from .models import Base

log = logging.getLogger(__name__)

# SQLite (tests) is single-threaded by default; TestClient uses a thread pool.
_connect_args = (
    {"check_same_thread": False}
    if settings.database_url.startswith("sqlite")
    else {}
)

engine = create_engine(
    settings.database_url, pool_pre_ping=True, connect_args=_connect_args
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db(retries: int = 10, delay: float = 1.5) -> None:
    """Create tables, waiting for Postgres to accept connections.

    Compose's healthcheck usually gets there first; this is the belt to
    that braces, so `docker compose up` never fails on a cold volume.
    """
    for attempt in range(1, retries + 1):
        try:
            Base.metadata.create_all(engine)
            return
        except OperationalError as exc:
            if attempt == retries:
                raise
            log.warning("database not ready (%s/%s): %s", attempt, retries, exc)
            time.sleep(delay)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
