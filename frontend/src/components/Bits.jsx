import { STATUS_LABEL } from "../lib/format.js";

export function StatusBadge({ status }) {
  return (
    <span className={`badge ${status}`}>
      <i className="dot" />
      {STATUS_LABEL[status] || status}
    </span>
  );
}

export function RiskTag({ risk }) {
  if (!risk) return <span className="faint">—</span>;
  return <span className={`risk ${risk}`}>{risk}</span>;
}

export function Field({ label, value, mono = false }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <>
      <dt>{label}</dt>
      <dd className={`${mono && !empty ? "m" : ""} ${empty ? "empty" : ""}`}>
        {empty ? "not stated" : value}
      </dd>
    </>
  );
}

export function Confidence({ value }) {
  if (value === null || value === undefined) return <span>—</span>;
  const pct = Math.round(value * 100);
  const low = value < 0.7;
  return (
    <div>
      <span className="mono" style={{ fontSize: 12.5 }}>
        {pct}%{low ? " · below threshold" : ""}
      </span>
      <span className={`conf-bar ${low ? "low" : ""}`}>
        <i style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty-state">{children}</div>;
}
