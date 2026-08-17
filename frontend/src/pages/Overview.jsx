import { useEffect, useState } from "react";
import { list, stats as fetchStats } from "../api.js";
import { StatusBadge, Empty } from "../components/Bits.jsx";
import { lkr, ago } from "../lib/format.js";

const TILES = [
  ["NEEDS_REVIEW", "Needs Review", "Manager action", "review"],
  ["AUTO_APPROVED", "Auto Approved", "Cleared by policy", "approved"],
  ["NEEDS_INFO", "Needs Info", "Awaiting requester", "info"],
];

export default function Overview({ onGoStatus, onOpenFull }) {
  const [counts, setCounts] = useState(null);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    Promise.all([fetchStats(), list()])
      .then(([s, r]) => {
        setCounts(s);
        setRows(r);
      })
      .catch(() => {});
  }, []);

  const recent = rows.slice(0, 6);
  const review = rows.filter((r) => r.status === "NEEDS_REVIEW").slice(0, 5);

  return (
    <>
      <div className="page-head">
        <h1>Overview</h1>
        <p className="sub">
          Every decision, and the rule that produced it
        </p>
      </div>

      <div className="tiles">
        {TILES.map(([key, label, note, cls]) => (
          <button
            key={key}
            className={`tile ${cls}`}
            onClick={() => onGoStatus(key)}
          >
            <div className="t-label">{label}</div>
            <div className="t-value">
              {String(counts?.by_status?.[key] ?? "–").padStart(2, "0")}
            </div>
            <div className="t-note">{note}</div>
          </button>
        ))}
        <button className="tile total" onClick={() => onGoStatus("")}>
          <div className="t-label">Total</div>
          <div className="t-value">
            {String(counts?.total ?? "–").padStart(2, "0")}
          </div>
          <div className="t-note">All time</div>
        </button>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h2>Awaiting review</h2>
            <p className="sub" style={{ fontSize: 12.5 }}>
              Requests the policy would not clear on its own
            </p>
          </div>
          {review.length === 0 ? (
            <Empty>Nothing waiting on a human.</Empty>
          ) : (
            <table>
              <tbody>
                {review.map((r) => (
                  <tr key={r.id} onClick={() => onOpenFull(r.id)}>
                    <td>
                      <div className="ref">{r.display_id}</div>
                      <div className="snippet">{r.raw_text}</div>
                      <div className="rule">{r.decision?.rule_id}</div>
                    </td>
                    <td className="num">
                      <span className="amount">
                        {lkr(r.extraction?.amount_lkr) ?? "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h2>Recent activity</h2>
            <p className="sub" style={{ fontSize: 12.5 }}>
              Newest submissions across the company
            </p>
          </div>
          {recent.length === 0 ? (
            <Empty>No requests yet.</Empty>
          ) : (
            <table>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} onClick={() => onOpenFull(r.id)}>
                    <td>
                      <div className="ref">{r.display_id}</div>
                      <div className="snippet">{r.raw_text}</div>
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="num muted" style={{ whiteSpace: "nowrap" }}>
                      {ago(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
