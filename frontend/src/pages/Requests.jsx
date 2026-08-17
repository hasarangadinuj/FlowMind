import { useEffect, useMemo, useState } from "react";
import { list, stats as fetchStats } from "../api.js";
import Drawer from "../components/Drawer.jsx";
import { StatusBadge, RiskTag, Empty } from "../components/Bits.jsx";
import {
  STATUSES,
  STATUS_LABEL,
  CATEGORIES,
  RISKS,
  RULES,
  CONF_BANDS,
  lkr,
  ago,
  confBand,
  withinDays,
} from "../lib/format.js";

const BLANK = {
  category: "",
  risk: "",
  min: "",
  max: "",
  conf: "",
  rule: "",
  requester: "",
  days: "0",
};

const DATE_OPTIONS = [
  ["0", "Any time"],
  ["1", "Today"],
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
];

const SORTS = [
  ["new", "Newest"],
  ["old", "Oldest"],
  ["amt_desc", "Amount: high to low"],
  ["amt_asc", "Amount: low to high"],
];

export default function Requests({ initialStatus = "", onOpenFull, onCountsChange }) {
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState(null);
  const [status, setStatus] = useState(initialStatus);
  const [q, setQ] = useState("");
  const [f, setF] = useState(BLANK);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState("new");
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => setStatus(initialStatus), [initialStatus]);

  async function reload() {
    try {
      const [r, s] = await Promise.all([list(), fetchStats()]);
      setRows(r);
      setCounts(s);
      onCountsChange?.(s);
      setError(null);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  const requesters = useMemo(
    () => [...new Set(rows.map((r) => r.requester))].sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      const e = r.extraction || {};
      const d = r.decision || {};
      if (status && r.status !== status) return false;
      if (f.category && e.category !== f.category) return false;
      if (f.risk && e.risk !== f.risk) return false;
      if (f.requester && r.requester !== f.requester) return false;
      if (f.rule && d.rule_id !== f.rule) return false;
      if (f.conf && confBand(e.confidence) !== f.conf) return false;
      if (f.min !== "" && !(e.amount_lkr >= Number(f.min))) return false;
      if (f.max !== "" && !(e.amount_lkr <= Number(f.max))) return false;
      if (!withinDays(r.created_at, Number(f.days))) return false;
      if (needle) {
        const hay = [
          r.display_id,
          r.raw_text,
          r.requester,
          e.item,
          e.category,
          d.rule_id,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const amt = (r) => r.extraction?.amount_lkr ?? -1;
    const time = (r) => new Date(r.created_at).getTime();
    const cmp = {
      new: (a, b) => time(b) - time(a),
      old: (a, b) => time(a) - time(b),
      amt_desc: (a, b) => amt(b) - amt(a),
      amt_asc: (a, b) => amt(a) - amt(b),
    }[sort];
    return [...out].sort(cmp);
  }, [rows, status, q, f, sort]);

  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });

  const pills = [];
  if (f.category) pills.push(["Category", f.category, () => setF({ ...f, category: "" })]);
  if (f.risk) pills.push(["Risk", f.risk, () => setF({ ...f, risk: "" })]);
  if (f.requester) pills.push(["Requester", f.requester, () => setF({ ...f, requester: "" })]);
  if (f.rule) pills.push(["Rule", f.rule, () => setF({ ...f, rule: "" })]);
  if (f.conf)
    pills.push([
      "Confidence",
      CONF_BANDS.find(([k]) => k === f.conf)?.[1],
      () => setF({ ...f, conf: "" }),
    ]);
  if (f.min !== "")
    pills.push(["Min", lkr(f.min), () => setF({ ...f, min: "" })]);
  if (f.max !== "")
    pills.push(["Max", lkr(f.max), () => setF({ ...f, max: "" })]);
  if (f.days !== "0")
    pills.push([
      "Date",
      DATE_OPTIONS.find(([k]) => k === f.days)?.[1],
      () => setF({ ...f, days: "0" }),
    ]);
  if (q.trim()) pills.push(["Search", `"${q.trim()}"`, () => setQ("")]);

  const clearAll = () => {
    setF(BLANK);
    setQ("");
  };

  function onChanged(updated) {
    setRows((rs) => rs.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
    setSelected((s) => (s && s.id === updated.id ? { ...s, ...updated } : s));
    fetchStats().then((s) => {
      setCounts(s);
      onCountsChange?.(s);
    });
  }

  return (
    <>
      <div className="page-head">
        <h1>Requests</h1>
        <p className="sub">Review and inspect automated decisions</p>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="search">
        <span className="icon">⌕</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search requests, requester, item, rule ID…"
        />
      </div>

      <div className="chips">
        <button
          className={`chip ${status === "" ? "on" : ""}`}
          onClick={() => setStatus("")}
        >
          All <span className="n">{counts?.total ?? "–"}</span>
        </button>
        {STATUSES.map((s) => (
          <button
            key={s}
            className={`chip ${status === s ? "on" : ""} ${
              s === "NEEDS_REVIEW" ? "warn" : ""
            }`}
            onClick={() => setStatus(status === s ? "" : s)}
          >
            {STATUS_LABEL[s]}{" "}
            <span className="n">{counts?.by_status?.[s] ?? "–"}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <button onClick={() => setShowFilters((v) => !v)}>
          Filters {showFilters ? "▴" : "▾"}
        </button>
        <span className="spacer" />
        <span className="muted" style={{ fontSize: 12.5 }}>
          Sort
        </span>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          style={{ width: "auto" }}
        >
          {SORTS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {showFilters && (
        <div className="filters-panel">
          <div className="filter-grid">
            <div>
              <label>Category</label>
              <select value={f.category} onChange={set("category")}>
                <option value="">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Risk</label>
              <select value={f.risk} onChange={set("risk")}>
                <option value="">All risks</option>
                {RISKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Amount (LKR)</label>
              <div className="amount-pair">
                <input
                  type="number"
                  placeholder="Min"
                  value={f.min}
                  onChange={set("min")}
                />
                <span className="faint">–</span>
                <input
                  type="number"
                  placeholder="Max"
                  value={f.max}
                  onChange={set("max")}
                />
              </div>
            </div>
            <div>
              <label>Date range</label>
              <select value={f.days} onChange={set("days")}>
                {DATE_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Requester</label>
              <select value={f.requester} onChange={set("requester")}>
                <option value="">Anyone</option>
                {requesters.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Rule</label>
              <select value={f.rule} onChange={set("rule")}>
                <option value="">Any rule</option>
                {RULES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Confidence</label>
              <select value={f.conf} onChange={set("conf")}>
                <option value="">Any confidence</option>
                {CONF_BANDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Policy version</label>
              <select disabled>
                <option>v1.0.0</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {pills.length > 0 && (
        <div className="active-filters">
          <span className="faint" style={{ fontSize: 12 }}>
            Active filters
          </span>
          {pills.map(([k, v, clear]) => (
            <span className="pill" key={k + v}>
              <span>
                <b>{k}:</b> {v}
              </span>
              <button onClick={clear} aria-label={`Clear ${k}`}>
                ×
              </button>
            </span>
          ))}
          <button className="link" onClick={clearAll}>
            Clear all
          </button>
        </div>
      )}

      <div className="result-line">
        Showing {filtered.length} of {rows.length} requests
      </div>

      <div className="table-card">
        {loading ? (
          <Empty>Loading…</Empty>
        ) : filtered.length === 0 ? (
          <Empty>
            No requests match these filters.
            {pills.length > 0 && (
              <>
                {" "}
                <button className="link" onClick={clearAll}>
                  Clear all
                </button>
              </>
            )}
          </Empty>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Request</th>
                <th>Requester</th>
                <th>Category</th>
                <th className="num">Amount</th>
                <th>Risk</th>
                <th>Status</th>
                <th className="num">Created</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const e = r.extraction || {};
                return (
                  <tr
                    key={r.id}
                    className={`${selected?.id === r.id ? "sel" : ""} ${
                      r.status === "NEEDS_REVIEW" ? "attention" : ""
                    }`}
                    onClick={() => setSelected(r)}
                  >
                    <td>
                      <div className="ref">{r.display_id}</div>
                      <div className="snippet">{r.raw_text}</div>
                      <div className="rule">{r.decision?.rule_id}</div>
                    </td>
                    <td className="muted">{r.requester}</td>
                    <td>
                      <span className="cat">{e.category || "—"}</span>
                    </td>
                    <td className="num">
                      <span className={`amount ${e.amount_lkr == null ? "none" : ""}`}>
                        {lkr(e.amount_lkr) ?? "—"}
                      </span>
                    </td>
                    <td>
                      <RiskTag risk={e.risk} />
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="num muted" style={{ whiteSpace: "nowrap" }}>
                      {ago(r.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Drawer
        req={selected}
        onClose={() => setSelected(null)}
        onChanged={onChanged}
        onOpenFull={onOpenFull}
      />
    </>
  );
}
