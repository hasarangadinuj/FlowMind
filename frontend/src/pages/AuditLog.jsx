import { useEffect, useMemo, useState } from "react";
import { events as fetchEvents } from "../api.js";
import { Empty } from "../components/Bits.jsx";
import { ago } from "../lib/format.js";

const TYPES = [
  "SUBMITTED",
  "EXTRACTED",
  "DECIDED",
  "HUMAN_APPROVED",
  "HUMAN_REJECTED",
];

const cls = (t) =>
  t.startsWith("HUMAN") ? "human" : t === "DECIDED" ? "decided" : "";

export default function AuditLog({ onOpenFull }) {
  const [rows, setRows] = useState([]);
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEvents(300)
      .then(setRows)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((e) => {
      if (type && e.event_type !== type) return false;
      if (!needle) return true;
      return [`REQ-${String(e.ref).padStart(4, "0")}`, e.actor, e.raw_text]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, type, q]);

  return (
    <>
      <div className="page-head">
        <h1>Audit Log</h1>
        <p className="sub">
          Append-only. Every status in this system is a projection of these
          events — nothing is ever updated or deleted.
        </p>
      </div>

      <div className="search">
        <span className="icon">⌕</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by reference, actor, or request text…"
        />
      </div>

      <div className="chips">
        <button
          className={`chip ${type === "" ? "on" : ""}`}
          onClick={() => setType("")}
        >
          All events <span className="n">{rows.length}</span>
        </button>
        {TYPES.map((t) => (
          <button
            key={t}
            className={`chip ${type === t ? "on" : ""}`}
            onClick={() => setType(type === t ? "" : t)}
          >
            {t}{" "}
            <span className="n">
              {rows.filter((e) => e.event_type === t).length}
            </span>
          </button>
        ))}
      </div>

      <div className="result-line">
        Showing {filtered.length} of {rows.length} events
      </div>

      <div className="card card-pad">
        {loading ? (
          <Empty>Loading…</Empty>
        ) : filtered.length === 0 ? (
          <Empty>No events match.</Empty>
        ) : (
          <div className="timeline">
            {filtered.map((e) => (
              <div className={`tl-item ${cls(e.event_type)}`} key={e.id}>
                <div className="tl-head">
                  <span className="tl-type">{e.event_type}</span>
                  <button
                    className="link mono"
                    style={{ fontSize: 11.5 }}
                    onClick={() => onOpenFull(e.request_id)}
                  >
                    REQ-{String(e.ref).padStart(4, "0")}
                  </button>
                  <span className="tl-actor">{e.actor}</span>
                  <span className="tl-when">{ago(e.created_at)}</span>
                </div>
                {e.payload && Object.keys(e.payload).length > 0 && (
                  <pre className="payload">
                    {JSON.stringify(e.payload, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
