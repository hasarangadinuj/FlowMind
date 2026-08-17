"""Test-wide setup.

Runs before any test module is imported, so the deterministic fake
extractor and the SQLite test database are in place before
`app.config` builds its settings singleton. This is why CI needs no
API key and no Postgres.
"""
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

# Absolute, so the file the tests use is the same one wiped below no matter
# which directory pytest was invoked from (`pytest` in backend/ vs
# `pytest backend` at the repo root would otherwise touch two databases,
# and the stale one keeps an out-of-date schema).
_db = ROOT / "test.db"

os.environ["EXTRACTOR"] = "fake"
os.environ["DATABASE_URL"] = f"sqlite:///{_db.as_posix()}"
os.environ.pop("GEMINI_API_KEY", None)

# Start every run from an empty database.
if _db.exists():
    _db.unlink()
