import { useCallback, useEffect, useState } from "react";
import { act, detail } from "../api.js";
import { StatusBadge, Field, Confidence } from "../components/Bits.jsx";
import { lkr, fullTime, ago } from "../lib/format.js";

const cls = (t) =>
  t.startsWith("HUMAN") ? "human" : t === "DECIDED" ? "decided" : "";

export default function Detail({ id, onBack }) {
  const [req, setReq] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    detail(id)
      .then((r) => {
        setReq(r);
        setError(null);
      })
      .catch((e) => setError(String(e.message || e)));
  }, [id]);

  useEffect(load, [load]);

  async function decide(action) {
    setBusy(true);
    setError(null);
    try {
      setReq(await act(id, action, "viran", note));
      setNote("");
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !req) return <div className="error">{error}</div>;
  if (!req) return <p className="muted">Loading…</p>;

  const e = req.extraction || {};
  const d = req.decision || {};
  const pending = !["APPROVED", "REJECTED"].includes(req.status);

  return (
    <>
      <div className="page-head">
        <button className="link" onClick={onBack} style={{ marginBottom: 10 }}>
          ← Back to requests
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1 style={{ margin: 0 }}>{req.display_id}</h1>
          <StatusBadge status={req.status} />
        </div>
        <p className="sub" style={{ marginTop: 4 }}>
          {req.requester} · {fullTime(req.created_at)} ·{" "}
          <span className="mono" style={{ fontSize: 12 }}>
            {req.id}
          </span>
        </p>
      </div>

      {error && <div className="error">{error}</div>}

      {e.extraction_ok === false && (
        <div className="banner">
          Extraction failed — the model was unreachable or returned something
          unusable. The request was routed to a human by{" "}
          <span className="mono">R005_EXTRACTION_FAILED</span> rather than
          being guessed at.
        </div>
      )}

      <div className="three-col">
        <div className="card card-pad">
          <div className="eyebrow">What was asked</div>
          <div className="quote">{req.raw_text}</div>
        </div>

        <div className="card card-pad">
          <div className="eyebrow">What the model understood</div>
          <dl className="kv" style={{ gridTemplateColumns: "96px 1fr" }}>
            <Field
              label="Category"
              value={e.category && <span className="cat">{e.category}</span>}
            />
            <Field label="Item" value={e.item} />
            <Field label="Amount" value={lkr(e.amount_lkr)} mono />
            <Field label="Purpose" value={e.purpose} />
            <Field label="Risk" value={e.risk} />
            <dt>Confidence</dt>
            <dd>
              <Confidence value={e.confidence} />
            </dd>
            <Field
              label="Missing"
              value={e.missing_fields?.length ? e.missing_fields.join(", ") : "none"}
              mono
            />
          </dl>
        </div>

        <div className="card card-pad">
          <div className="eyebrow">What the rules decided</div>
          <span className="rule-chip">{d.rule_id}</span>
          <p className="reason">{d.reason}</p>
          <p className="faint mono" style={{ fontSize: 11.5, marginTop: 12 }}>
            policy v{req.policy_version}
          </p>
          {pending && (
            <div style={{ marginTop: 16 }}>
              <input
                className="note-input"
                value={note}
                placeholder="Note (recorded on the event)"
                onChange={(ev) => setNote(ev.target.value)}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="approve"
                  disabled={busy}
                  onClick={() => decide("approve")}
                >
                  Approve
                </button>
                <button
                  className="reject"
                  disabled={busy}
                  onClick={() => decide("reject")}
                >
                  Reject
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div className="eyebrow">Audit trail</div>
        <div className="timeline">
          {(req.events || []).map((ev, i) => (
            <div className={`tl-item ${cls(ev.event_type)}`} key={i}>
              <div className="tl-head">
                <span className="tl-type">{ev.event_type}</span>
                <span className="tl-actor">{ev.actor}</span>
                <span className="tl-when" title={fullTime(ev.created_at)}>
                  {ago(ev.created_at)}
                </span>
              </div>
              {ev.payload && Object.keys(ev.payload).length > 0 && (
                <pre className="payload">
                  {JSON.stringify(ev.payload, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
        <p className="sub" style={{ fontSize: 12.5, marginTop: 14 }}>
          Append-only. The status above is a projection of this log, never the
          other way round.
        </p>
      </div>
    </>
  );
}
