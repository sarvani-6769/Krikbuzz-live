import { useEffect, useState } from "react";
import { RefreshCw, Target } from "lucide-react";
import { adminApi } from "../../services/api";

export default function PredictionManagementPage() {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPredictions = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listPredictions();
      setRows(res.data.predictions || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load predictions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPredictions();
  }, []);

  const filtered = filter === "all" ? rows : rows.filter((r) => r.status === filter);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Prediction Management</h1>
          <p className="page-subtitle">Monitor open, locked, and automatically scored fan predictions.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {["all", "open", "locked", "scored"].map((s) => (
            <button
              key={s}
              type="button"
              className="chip-btn"
              style={
                filter === s
                  ? { borderColor: "var(--amber)", background: "var(--amber-soft)", color: "#fff" }
                  : undefined
              }
              onClick={() => setFilter(s)}
            >
              {s.toUpperCase()}
            </button>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadPredictions}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="card">
        <h2 className="card-title">
          <Target size={18} color="var(--amber)" /> Predictions ({filtered.length})
        </h2>
        {loading ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading predictions...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">No predictions match this status filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Fan</th>
                  <th>Match</th>
                  <th>Inn / Over</th>
                  <th>Bucket</th>
                  <th>Status</th>
                  <th className="num">Points</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>#{p.id}</td>
                    <td>
                      <strong>{p.user_name}</strong>{" "}
                      <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>{p.user_email}</span>
                    </td>
                    <td>{p.match_id}</td>
                    <td>Inn {p.innings}, Over {p.over_number}</td>
                    <td><strong>{p.bucket}</strong></td>
                    <td><span className={`status-pill status-${p.status}`}>{p.status}</span></td>
                    <td className="num"><strong>{p.points != null ? p.points : "—"}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
