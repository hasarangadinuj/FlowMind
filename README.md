# FlowMind

An employee types a plain sentence asking for something. An LLM turns that
sentence into structured fields. **Deterministic code — not the LLM — decides
whether it is approved**, and every decision is recorded with the exact rule
that produced it.

The point of the project is the wall between comprehension and judgement. The
approval threshold lives in a YAML file that is unit-tested at its exact
boundary, versioned in git, and stamped onto every decision record — not
inside a prompt, where it cannot be tested, diffed, or explained to an auditor
six months later.

---

## The three cases

| Input | Extraction | Decision | Why |
|---|---|---|---|
| "I need a second monitor for Rs. 42,000 for development work." | hardware / monitor / 42000 / low risk / complete | `AUTO_APPROVED` | Under the Rs. 50,000 hardware limit |
| "I need a second monitor for Rs. 420,000 for development work." | *identical shape*, amount 420000 | `NEEDS_REVIEW` | Over the limit — manager queue |
| "I need some stuff for my desk." | category unclear, no amount, `missing_fields: [amount, item]` | `NEEDS_INFO` | Never reaches a human |

Same input format, three outcomes, and the reason is always a named rule you
can point at.

---

## The four stages

```
  raw sentence
       │
       ▼
┌──────────────┐   Gemini. Comprehension only.
│ UNDERSTANDING│   Output: category, item, amount, purpose, risk,
└──────┬───────┘   missing_fields, confidence.
       │           There is NO "approved" field in the schema.
       ▼
┌──────────────┐   Pure function: evaluate(extraction, policy) -> decision
│  DECIDING    │   No network, no DB, no clock, no randomness.
└──────┬───────┘   Same inputs -> same output, forever.
       │
       ▼
┌──────────────┐   Append-only audit events. Nothing is ever UPDATEd.
│  RECORDING   │   Status is a cached projection of the event log.
└──────┬───────┘
       │
       ▼
┌──────────────┐   Manager sees: original sentence | extracted fields |
│  REVIEWING   │   the rule that fired. Approve/reject -> another event.
└──────────────┘
```

---

## Why the LLM doesn't decide

A threshold inside a prompt cannot be unit-tested, cannot be diffed in a pull
request, and may behave differently when the model version changes underneath
you. When an auditor asks in March why a request was approved in January, "the
model decided" is not an answer.

In FlowMind the threshold is a line in [`backend/policy/policy.yaml`](backend/policy/policy.yaml).
It is tested at its exact boundary — 49,999.99 approves, 50,000 approves,
50,000.01 goes to review — versioned in git, and stamped onto every decision
record as `policy_version`. A decision made under v1.0.0 stays explicable
after v1.1.0 ships.

The wall is enforced by the type system rather than by discipline. The
extraction schema in [`backend/app/schemas.py`](backend/app/schemas.py) has no
field that could express an approval, and it is configured `extra="ignore"`,
so a model returning `{"decision": "AUTO_APPROVED"}` has that key dropped on
the floor before the rule engine ever runs. `Extraction`'s defaults are the
cautious ones — `risk=medium`, `confidence=0.0` — so a partially-parsed
response drifts toward review, not approval.

Corollary: the system **fails toward a human**. Timeout, malformed JSON, low
confidence, unknown category — all route to review. It never auto-approves
because something broke.

---

## The rules

Evaluated in order; first match wins. The order *is* the policy.
See [`backend/app/rules.py`](backend/app/rules.py).

| Rule ID | Condition | Outcome |
|---|---|---|
| `R005_EXTRACTION_FAILED` | `extraction_ok` is false — the model failed or returned garbage | `NEEDS_REVIEW` |
| `R010_MISSING_FIELDS` | The request omits item, amount, or purpose | `NEEDS_INFO` |
| `R020_LOW_CONFIDENCE` | `confidence < min_confidence` (0.70) | `NEEDS_REVIEW` |
| `R030_UNKNOWN_CATEGORY` | No policy entry for the category (e.g. `other`) | `NEEDS_REVIEW` |
| `R040_NO_AMOUNT` | No amount could be determined | `NEEDS_INFO` |
| `R045_INVALID_AMOUNT` | Amount is negative | `NEEDS_REVIEW` |
| `R050_RISK_NOT_AUTO_APPROVABLE` | Risk level not in the category's auto-approvable set | `NEEDS_REVIEW` |
| `R060_WITHIN_LIMIT` | Amount ≤ the category limit — **the only path to auto-approval** | `AUTO_APPROVED` |
| `R070_EXCEEDS_LIMIT` | Everything else | `NEEDS_REVIEW` |

Current limits (policy v1.0.0): hardware 50,000 · software 25,000 ·
training 75,000 · facilities 15,000 · travel 0 (always sees a human) ·
`other` deliberately absent, so it can never auto-approve.

---

## Quickstart

```bash
cp .env.example .env       # then paste your Gemini API key into it
docker compose up --build
```

- Dashboard — <http://localhost:5173>
- API docs — <http://localhost:8000/docs>

To fill the dashboard with realistic traffic (24 requests across every
category and outcome, plus a few manager actions):

```bash
docker compose exec api python seed.py http://localhost:8000 7
```

The trailing number spaces submissions out in seconds. The Gemini free tier
is rate limited per minute; firing all 24 at once earns a batch of 429s,
which the system correctly turns into `R005_EXTRACTION_FAILED` — honest
behaviour, dull demo data. Use `0` when `EXTRACTOR=fake`.

**No API key?** Set `EXTRACTOR=fake` in `.env` and everything still runs, using
the deterministic keyword extractor. All three demo sentences behave
identically; only comprehension quality differs.

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). Model
IDs get retired — if you see a model-name error, change `GEMINI_MODEL` in
`.env`. You should never have to touch code for that.

### Running without Docker

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
DATABASE_URL=sqlite:///./flowmind.db EXTRACTOR=fake uvicorn app.main:app --reload

# frontend, in a second terminal
cd frontend && npm install && npm run dev
```

SQLite needs no server, which is the point of using portable `JSON` columns —
see the trade-off note below.

---

## API surface

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/requests` | Submit raw text; extract, decide, record — returns the decision |
| `GET` | `/api/requests` | List requests, optional `?status=` filter |
| `GET` | `/api/requests/{id}` | One request plus its full audit trail |
| `POST` | `/api/requests/{id}/approve` | Human approval; appends an event |
| `POST` | `/api/requests/{id}/reject` | Human rejection; appends an event |
| `GET` | `/api/stats` | Counts per status, for the tiles and filter chips |
| `GET` | `/api/events` | The global audit feed, newest first |
| `GET` | `/api/policy` | The active policy, as served to the UI |
| `GET` | `/health` | Liveness |

Requests carry both a UUID `id` (the real identity) and a sequential
`ref` / `display_id` rendered as `REQ-0142`, so a manager has something short
to say out loud.

---

## Testing

```bash
cd backend && python -m pytest -q      # 47 tests, ~2s
```

| File | What it pins down |
|---|---|
| `tests/test_rules.py` | Every rule ID is reached; ordering between rules; determinism over 50 runs |
| `tests/test_boundaries.py` | The exact limit and confidence boundaries, including the inclusive `<=` at 50,000 |
| `tests/test_isolation.py` | A hostile payload claiming `"decision": "AUTO_APPROVED"` still goes to review; `rules.py` references no I/O, network, ORM, clock, or randomness |
| `tests/test_audit.py` | `project_status(events)` always reproduces the cached `status` column; refs stay unique and sequential |
| `tests/test_api.py` | The three demo cases end to end; event sequence; 409 on a second action; `/stats` agrees with `/requests`; `/events` is newest-first |

**CI needs no API key.** `backend/conftest.py` sets `EXTRACTOR=fake` and
SQLite before anything imports the settings singleton. That is not a testing
trick — it is the same architectural boundary from Phase 1 paying off a second
time. The extractor sits behind a `Protocol`
([`backend/app/extraction/base.py`](backend/app/extraction/base.py)), so
swapping in a deterministic implementation costs one environment variable.

What is deliberately *not* unit-tested is the model's comprehension quality.
That is an evaluation problem, not a unit-test problem; the right answer is a
labelled fixture set of sentences with expected extractions, which is listed
below as future work.

---

## Failure modes

| What breaks | What happens |
|---|---|
| Gemini times out or errors | One retry after a backoff, then `extraction_ok=False` → `R005` → `NEEDS_REVIEW` |
| Rate limited (429) | Same path. The backoff exists because an instant retry re-enters the same quota window |
| Malformed / unparseable JSON | Same path — the exception is caught, extraction fails closed |
| Model returns an approval field | Dropped by Pydantic `extra="ignore"`; the amount still decides |
| Model is unsure | `confidence < 0.70` → `R020` → `NEEDS_REVIEW` |
| Category the policy doesn't cover | `R030` → `NEEDS_REVIEW` |
| Postgres not ready at boot | `init_db()` retries for ~15s behind the compose healthcheck |

Every degraded path lands in the same place: a person.

---

## Deliberate trade-offs

- **`JSON` columns, not Postgres `JSONB`.** Costs JSONB indexing; buys the same
  code running on SQLite in tests and in CI, with no service to start.
- **`status` is a cached column.** The event log is the source of truth;
  `audit.project_status()` rebuilds the column from it, and a test asserts they
  always agree.
- **`allow_origins=["*"]`.** Fine for a local demo, not for deployment. Narrow
  it before this goes anywhere real.
- **No auth.** The requester and approver are strings supplied by the client.
  Real deployment needs identity; adding a stub login would have simulated
  security rather than provided it.

## What I deliberately left out, and why

- **A rules editor.** Editing the policy from a UI needs a change-approval flow
  of its own to stay auditable — a second project, not a feature.
- **Multi-tenancy.** Would spread a tenant ID across every table and query
  without changing the argument about where the LLM boundary sits.
- **Approval chains with delegation.** Interesting workflow modelling, but the
  demo hinges on one rule firing and being pointed at.
- **A general workflow engine.** Generality is exactly what makes the
  deterministic core hard to defend; a small, total, ordered rule set is the
  claim.
- **An extraction-quality eval harness.** The right next thing to build, and
  the honest answer to "how do you know the model reads correctly": a labelled
  fixture set, scored, not asserted.
