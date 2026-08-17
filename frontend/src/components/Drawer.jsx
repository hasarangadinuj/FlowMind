import { useEffect, useState } from "react";
import { act } from "../api.js";
import { lkr, fullTime } from "../lib/format.js";
import { StatusBadge, Field, Confidence } from "./Bits.jsx";

/**
 * Right-side review panel. Deliberately shows the same three things in the
 * same order as the full page: what was asked, what was understood, what was
 * decided. Reviewing without leaving the queue is the point.
 */
export default function Drawer({ req, onClose, onChanged, onOpenFull }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    setNote("");
    setError(null);
  }, [req?.id]);

  if (!req) return null;

  const e = req.extraction || {};
  const d = req.decision || {};
  const pending = !["APPROVED", "REJECTED"].includes(req.status);

  async function decide(action) {
    setBusy(true);
    setError(null);
    try {
      const updated = await act(req.id, action, "viran", note);
      onChanged(updated);
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={req.display_id}>
        <div className="drawer-head">
          <span className="ref">{req.display_id}</span>
          <StatusBadge status={req.status} />
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="drawer-body">
          {error && <div className="error">{error}</div>}

          <div className="section">
            <div className="section-title">Original request</div>
            <div className="quote">{req.raw_text}</div>
            <p className="faint" style={{ fontSize: 12, margin: "8px 0 0" }}>
              {req.requester} · {fullTime(req.created_at)}
            </p>
          </div>

          <div className="section">
            <div className="section-title">Extracted</div>
            <dl className="kv">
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
              {e.missing_fields?.length > 0 && (
                <Field label="Missing" value={e.missing_fields.join(", ")} mono />
              )}
              {e.extraction_ok === false && (
                <Field label="Extraction" value="FAILED — model unavailable" mono />
              )}
            </dl>
          </div>

          <div className="section">
            <div className="section-title">Decision</div>
            <span className="rule-chip">{d.rule_id}</span>
            <p className="reason">{d.reason}</p>
            <p className="faint mono" style={{ fontSize: 11.5, marginTop: 10 }}>
              policy v{req.policy_version}
            </p>
          </div>

          {pending && (
            <div className="section">
              <div className="section-title">Note (optional)</div>
              <input
                className="note-input"
                value={note}
                placeholder="Recorded on the audit event"
                onChange={(ev) => setNote(ev.target.value)}
              />
            </div>
          )}
        </div>

        <div className="drawer-foot">
          <button className="link" onClick={() => onOpenFull(req.id)}>
            Open full details →
          </button>
          <span className="spacer" />
          {pending ? (
            <>
              <button
                className="reject"
                disabled={busy}
                onClick={() => decide("reject")}
              >
                Reject
              </button>
              <button
                className="approve"
                disabled={busy}
                onClick={() => decide("approve")}
              >
                Approve
              </button>
            </>
          ) : (
            <span className="faint" style={{ fontSize: 12.5 }}>
              Closed — no further action
            </span>
          )}
        </div>
      </aside>
    </>
  );
}
