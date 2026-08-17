import { useState } from "react";
import { submit } from "../api.js";
import { StatusBadge } from "../components/Bits.jsx";

const SAMPLES = [
  "I need a second monitor for Rs. 42,000 for development work.",
  "I need a second monitor for Rs. 420,000 for development work.",
  "I need some stuff for my desk.",
];

export default function Submit({ onOpenFull, onDone }) {
  const [text, setText] = useState("");
  const [requester, setRequester] = useState("priya");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function send(ev) {
    ev.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await submit(text, requester || "anonymous");
      setResult(r);
      onDone?.();
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>New request</h1>
        <p className="sub">
          Write it the way you would in chat. The model extracts the fields;
          the rule engine decides and names the rule it used.
        </p>
      </div>

      <div className="two-col">
        <form className="card card-pad" onSubmit={send}>
          <div className="form-row">
            <label htmlFor="raw">What do you need?</label>
            <textarea
              id="raw"
              value={text}
              placeholder="I need a second monitor for Rs. 42,000 for development work."
              onChange={(ev) => setText(ev.target.value)}
            />
          </div>
          <div className="form-row">
            <label htmlFor="who">Requester</label>
            <input
              id="who"
              value={requester}
              onChange={(ev) => setRequester(ev.target.value)}
              style={{ width: "100%" }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button className="primary" type="submit" disabled={busy || !text.trim()}>
              {busy ? "Processing…" : "Submit request"}
            </button>
            {busy && (
              <span className="muted" style={{ fontSize: 12.5 }}>
                extracting, then evaluating…
              </span>
            )}
          </div>
        </form>

        <div className="card card-pad">
          <div className="eyebrow">Try these</div>
          <p className="sub" style={{ fontSize: 12.5, marginBottom: 10 }}>
            The three demo cases: same shape in, three different rules out.
          </p>
          <div className="samples">
            {SAMPLES.map((s) => (
              <button key={s} type="button" onClick={() => setText(s)}>
                {s}
              </button>
            ))}
          </div>

          {error && (
            <div className="error" style={{ marginTop: 14, marginBottom: 0 }}>
              {error}
            </div>
          )}

          {result && (
            <div style={{ marginTop: 18 }}>
              <div className="eyebrow">Outcome</div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 10,
                  flexWrap: "wrap",
                }}
              >
                <span className="ref">{result.display_id}</span>
                <StatusBadge status={result.status} />
                <span className="rule-chip">{result.decision?.rule_id}</span>
              </div>
              <p className="reason" style={{ marginTop: 0 }}>
                {result.decision?.reason}
              </p>
              <button
                className="link"
                onClick={() => onOpenFull(result.id)}
                style={{ marginTop: 10 }}
              >
                Open full details →
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
