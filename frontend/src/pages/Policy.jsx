import { useEffect, useState } from "react";
import { policy as fetchPolicy } from "../api.js";

/** The rule table, in evaluation order. First match wins, so the order
 *  shown here IS the policy. Kept in sync with backend/app/rules.py. */
const RULES = [
  ["R005_EXTRACTION_FAILED", "Extraction failed or the model was unreachable", "NEEDS_REVIEW"],
  ["R010_MISSING_FIELDS", "Request omits item, amount, or purpose", "NEEDS_INFO"],
  ["R020_LOW_CONFIDENCE", "Confidence below the policy minimum", "NEEDS_REVIEW"],
  ["R030_UNKNOWN_CATEGORY", "No policy entry exists for the category", "NEEDS_REVIEW"],
  ["R040_NO_AMOUNT", "No amount could be determined", "NEEDS_INFO"],
  ["R045_INVALID_AMOUNT", "Amount is negative", "NEEDS_REVIEW"],
  ["R050_RISK_NOT_AUTO_APPROVABLE", "Risk level not auto-approvable for the category", "NEEDS_REVIEW"],
  ["R060_WITHIN_LIMIT", "Amount is at or under the category limit", "AUTO_APPROVED"],
  ["R070_EXCEEDS_LIMIT", "Everything else", "NEEDS_REVIEW"],
];

export default function Policy() {
  const [p, setP] = useState(null);

  useEffect(() => {
    fetchPolicy().then(setP).catch(() => {});
  }, []);

  return (
    <>
      <div className="page-head">
        <h1>Policy</h1>
        <p className="sub">
          The thresholds are data, not prompt text — versioned in git and
          stamped onto every decision
        </p>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 10 }}>
            <h2>Category limits</h2>
            <p className="sub" style={{ fontSize: 12.5 }}>
              Auto-approval ceiling per category, in LKR
            </p>
          </div>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th className="num">Auto-approve limit</th>
                <th>Risk allowed</th>
              </tr>
            </thead>
            <tbody>
              {p &&
                Object.entries(p.categories).map(([name, c]) => (
                  <tr key={name} style={{ cursor: "default" }}>
                    <td className="cat">{name}</td>
                    <td className="num amount">
                      {c.auto_approve_limit_lkr.toLocaleString()}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {c.auto_approve_risk.length
                        ? c.auto_approve_risk.join(", ")
                        : "none — always reviewed"}
                    </td>
                  </tr>
                ))}
              <tr style={{ cursor: "default" }}>
                <td className="cat">other</td>
                <td className="num faint">not defined</td>
                <td className="faint" style={{ fontSize: 12 }}>
                  deliberately absent → never auto-approves
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card card-pad">
          <h2>Active policy</h2>
          <p className="sub" style={{ fontSize: 12.5, marginBottom: 14 }}>
            Loaded from <span className="mono">policy/policy.yaml</span>
          </p>
          <dl className="kv">
            <dt>Version</dt>
            <dd className="m">v{p?.version ?? "…"}</dd>
            <dt>Min confidence</dt>
            <dd className="m">{p?.min_confidence ?? "…"}</dd>
            <dt>Categories</dt>
            <dd className="m">{p ? Object.keys(p.categories).length : "…"}</dd>
          </dl>
          <p className="sub" style={{ fontSize: 12.5, marginTop: 16 }}>
            Editing this file changes behaviour without touching code — and
            fails a boundary test if it moves a threshold, which is the point.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 10 }}>
          <h2>Rules, in evaluation order</h2>
          <p className="sub" style={{ fontSize: 12.5 }}>
            First match wins — the order is the policy
          </p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Rule</th>
              <th>Condition</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map(([id, cond, outcome]) => (
              <tr key={id} style={{ cursor: "default" }}>
                <td className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                  {id}
                </td>
                <td className="muted">{cond}</td>
                <td>
                  <span className={`badge ${outcome}`}>
                    <i className="dot" />
                    {outcome.replace("_", " ")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
