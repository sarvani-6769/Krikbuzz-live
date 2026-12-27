import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Radio, RefreshCw } from "lucide-react";
import { matchApi } from "../../services/api";

export default function AvailableMatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadMatches = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await matchApi.list();
      setMatches(res.data.matches || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load available matches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Available Matches</h1>
          <p className="page-subtitle">Live fixtures pulled directly from the database.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={loadMatches}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-state card">
          <div className="spinner" />
          <p>Loading matches...</p>
        </div>
      ) : matches.length === 0 ? (
        <div className="empty-state card">No matches are currently available.</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 16 }}>
          {matches.map((m) => (
            <article key={m.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span className={`conn-pill ${m.status === "live" ? "live" : "connecting"}`}>
                  <span className="pulse-dot" />
                  {m.status}
                </span>
                <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  ID: <strong>{m.id}</strong> • T20 ({m.max_overs} ov)
                </span>
              </div>

              <h2 className="font-display" style={{ fontSize: "1.2rem", marginBottom: 6 }}>
                {m.team_one} <span style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>vs</span> {m.team_two}
              </h2>

              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 14 }}>
                <span className="font-display" style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--green-bright)" }}>
                  {m.runs}/{m.wickets}
                </span>
                <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  ({m.overs} overs) • CRR {Number(m.run_rate || 0).toFixed(2)}
                </span>
              </div>

              <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: 16 }}>
                Innings {m.current_innings} • {m.batting_team} batting
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link to="/fan/scoreboard" className="btn btn-primary btn-sm">
                  <Activity size={14} /> Watch Live
                </Link>
                <Link to="/fan/commentary" className="btn btn-ghost btn-sm">
                  <Radio size={14} /> Commentary
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
