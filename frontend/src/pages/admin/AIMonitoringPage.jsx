import { useEffect, useState } from "react";
import { Bot, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { adminApi } from "../../services/api";

export default function AIMonitoringPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStatus = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.aiStatus();
      setData(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load AI monitoring status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  if (loading && !data) {
    return (
      <div className="loading-state card">
        <div className="spinner" />
        <p>Loading AI monitoring metrics...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">AI Monitoring</h1>
          <p className="page-subtitle">Live provider status, telemetry counters, commentary feed, and moderation activity.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={loadStatus}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {data && (
        <>
          <div className="kpi-grid">
            <div className="card">
              <div className="kpi-label"><Bot size={15} color="var(--blue)" /> Provider Mode</div>
              <div className="kpi-value" style={{ fontSize: "1.45rem", textTransform: "uppercase" }}>
                {data.provider}
              </div>
              <div className="kpi-sub">Model: {data.model}</div>
            </div>
            <div className="card">
              <div className="kpi-label"><Sparkles size={15} color="var(--green-bright)" /> Commented Balls</div>
              <div className="kpi-value">{data.total_commented_balls}</div>
              <div className="kpi-sub">API key configured: {data.api_key_present ? "Yes" : "No (fallback)"}</div>
            </div>
            <div className="card">
              <div className="kpi-label"><Bot size={15} color="var(--purple)" /> Ask-AI Queries</div>
              <div className="kpi-value">{data.counts?.ask_queries ?? 0}</div>
              <div className="kpi-sub">Since backend start</div>
            </div>
            <div className="card">
              <div className="kpi-label"><ShieldCheck size={15} color="var(--amber)" /> Moderation Checks</div>
              <div className="kpi-value">{data.counts?.moderation_checks ?? 0}</div>
              <div className="kpi-sub">{data.counts?.moderation_blocked ?? 0} blocked (HTTP 422)</div>
            </div>
          </div>

          <div className="dashboard-grid">
            <section className="card">
              <h2 className="card-title">Recent AI &amp; Moderation Events</h2>
              {!data.recent_events?.length ? (
                <div className="empty-state">No runtime events recorded yet.</div>
              ) : (
                <div className="commentary-list" style={{ maxHeight: 380 }}>
                  {data.recent_events.map((ev, i) => (
                    <div key={`${ev.timestamp}-${i}`} className="commentary-item" style={{ gridTemplateColumns: "92px 1fr" }}>
                      <span className={`status-pill ${ev.blocked ? "status-locked" : "status-open"}`}>
                        {ev.kind}
                      </span>
                      <div>
                        <div className="comm-text">{ev.summary}</div>
                        <div className="comm-meta">{ev.source} • {new Date(ev.timestamp).toLocaleTimeString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h2 className="card-title">Latest Grounded Commentary</h2>
              {!data.recent_commentary?.length ? (
                <div className="empty-state">No commented deliveries stored yet.</div>
              ) : (
                <div className="commentary-list" style={{ maxHeight: 380 }}>
                  {data.recent_commentary.map((b) => (
                    <div key={b.seq} className="commentary-item" style={{ gridTemplateColumns: "56px 1fr" }}>
                      <span className="comm-over">#{b.seq}</span>
                      <div>
                        <div className="comm-text">{b.commentary}</div>
                        <div className="comm-meta">Over {b.over}.{b.ball} • {b.batter} / {b.bowler}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
