import { useCallback, useEffect, useState } from "react";
import { health, policy as fetchPolicy, stats as fetchStats } from "./api.js";
import Overview from "./pages/Overview.jsx";
import Requests from "./pages/Requests.jsx";
import Detail from "./pages/Detail.jsx";
import Policy from "./pages/Policy.jsx";
import AuditLog from "./pages/AuditLog.jsx";
import Submit from "./pages/Submit.jsx";
import { initials } from "./lib/format.js";

const USER = "Viran";

/** Hash routing, hand-rolled. Six screens still do not need a router. */
function useHash() {
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const on = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash.replace(/^#/, "") || "/";
}

const go = (path) => {
  window.location.hash = path;
};

const NAV = [
  ["/", "▦", "Overview", null],
  ["/requests", "▤", "Requests", "total"],
  ["/review", "◉", "Review Queue", "NEEDS_REVIEW"],
  ["/policy", "◇", "Policy", null],
  ["/audit", "⌁", "Audit Log", null],
];

export default function App() {
  const path = useHash();
  const [counts, setCounts] = useState(null);
  const [version, setVersion] = useState(null);
  const [up, setUp] = useState(true);

  const refreshCounts = useCallback(() => {
    fetchStats()
      .then((s) => {
        setCounts(s);
        setUp(true);
      })
      .catch(() => setUp(false));
  }, []);

  useEffect(() => {
    refreshCounts();
    fetchPolicy()
      .then((p) => setVersion(p.version))
      .catch(() => {});
    health().catch(() => setUp(false));
  }, [refreshCounts]);

  // Counts should reflect reality whenever you land on a new screen.
  useEffect(refreshCounts, [path, refreshCounts]);

  const detailId = path.startsWith("/requests/") ? path.slice(10) : null;
  const openFull = (id) => go(`/requests/${id}`);

  const badge = (key) =>
    key === "total" ? counts?.total : counts?.by_status?.[key];

  const activePath = detailId ? "/requests" : path;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">
          <span className="mark">F</span>
          FlowMind
        </div>

        <nav>
          <div className="nav-label">Workspace</div>
          {NAV.map(([to, ico, label, countKey]) => {
            const n = countKey ? badge(countKey) : null;
            return (
              <a
                key={to}
                href={`#${to}`}
                className={`nav-item ${activePath === to ? "active" : ""}`}
              >
                <span className="ico">{ico}</span>
                {label}
                {n !== null && n !== undefined && (
                  <span
                    className={`count ${
                      countKey === "NEEDS_REVIEW" && n > 0 ? "urgent" : ""
                    }`}
                  >
                    {String(n).padStart(2, "0")}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="foot">
          <div className="foot-row">
            <span className="k">Policy</span>
            <span className="v">v{version ?? "—"}</span>
          </div>
          <div className="foot-row">
            <span className={`health ${up ? "" : "down"}`}>
              <i className="dot" />
              {up ? "System healthy" : "API unreachable"}
            </span>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="spacer" />
          <button className="primary" onClick={() => go("/new")}>
            + New Request
          </button>
          <div className="who">
            <span className="avatar">{initials(USER)}</span>
            {USER}
          </div>
        </header>

        <div className="content">
          {detailId ? (
            <Detail id={detailId} onBack={() => go("/requests")} />
          ) : path === "/requests" ? (
            <Requests
              key="all"
              initialStatus=""
              onOpenFull={openFull}
              onCountsChange={setCounts}
            />
          ) : path === "/review" ? (
            <Requests
              key="review"
              initialStatus="NEEDS_REVIEW"
              onOpenFull={openFull}
              onCountsChange={setCounts}
            />
          ) : path === "/policy" ? (
            <Policy />
          ) : path === "/audit" ? (
            <AuditLog onOpenFull={openFull} />
          ) : path === "/new" ? (
            <Submit onOpenFull={openFull} onDone={refreshCounts} />
          ) : (
            <Overview
              onGoStatus={(s) => go(s === "NEEDS_REVIEW" ? "/review" : "/requests")}
              onOpenFull={openFull}
            />
          )}
        </div>
      </div>
    </div>
  );
}
