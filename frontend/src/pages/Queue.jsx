import { useEffect, useState } from "react";
import { list } from "../api.js";
import { go } from "../App.jsx";

const FILTERS = [
  ["", "All"],
  ["NEEDS_REVIEW", "Needs review"],
  ["AUTO_APPROVED", "Auto-approved"],
  ["NEEDS_INFO", "Needs info"],
  ["APPROVED", "Approved"],
  ["REJECTED", "Rejected"],
];

const when = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Queue() {
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    list(status)
      .then((r) => {
        if (!live) return;
        setRows(r);
        setError(null);
      })
      .catch((e) => live && setError(String(e.message || e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [status]);

  return (
    <div className="stack">
      <div>
        <h1>Review queue</h1>
        <p className="lede">
          Every request that has been through the pipeline, with the rule that
          produced its outcome.
        </p>
      </div>

      <div>
        <div className="chips">
          {FILTERS.map(([value, label]) => (
            <button
              key={label}
              className={`chip ${status === value ? "on" : ""}`}
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <div className="error">{error}</div>}

        <div className="panel" style={{ padding: "22px 8px" }}>
          {loading ? (
            <p className="muted" style={{ padding: "0 14px" }}>
              Loading&hellip;
            </p>
          ) : rows.length === 0 ? (
            <p className="muted" style={{ padding: "0 14px" }}>
              Nothing here yet. Submit a request first.
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Requester</th>
                  <th>Status</th>
                  <th>Rule</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => go(`/requests/${r.id}`)}>
                    <td className="truncate">{r.raw_text}</td>
                    <td className="muted">{r.requester}</td>
                    <td>
                      <span className={`badge ${r.status}`}>{r.status}</span>
                    </td>
                    <td className="mono muted">
                      {r.decision?.rule_id || <span>&mdash;</span>}
                    </td>
                    <td className="muted mono">{when(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
