import { useEffect, useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DEMO_MATCH_ID, predictionApi } from "../services/api";

export default function LeaderboardPage({ liveLeaderboard }) {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchBoard = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await predictionApi.leaderboard(DEMO_MATCH_ID);
      setRows(res.data.leaderboard || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load leaderboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoard();
  }, []);

  useEffect(() => {
    if (liveLeaderboard && liveLeaderboard.length > 0) {
      setRows(liveLeaderboard);
    }
  }, [liveLeaderboard]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Prediction Leaderboard</h1>
          <p className="page-subtitle">
            Rankings update automatically whenever an over finishes scoring (10 pts exact, 3 pts adjacent).
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={fetchBoard}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {rows.length > 0 && (
        <div className="podium-grid" aria-label="Top ranked fans">
          {rows.slice(0, 3).map((row) => {
            const cls =
              row.rank === 1 ? "first" : row.rank === 2 ? "second" : "third";
            const medalClass =
              row.rank === 1
                ? "rank-badge rank-1"
                : row.rank === 2
                ? "rank-badge rank-2"
                : "rank-badge rank-3";
            const isMe = user && String(user.id) === String(row.user_id);
            return (
              <div key={row.user_id} className={`podium-card ${cls}`}>
                <span className={medalClass} style={{ width: 36, height: 36, fontSize: "1rem", marginBottom: 10 }}>
                  {row.rank}
                </span>
                <div className="font-display" style={{ fontSize: "1.1rem", fontWeight: 700 }}>
                  {row.name} {isMe && <span className="role-badge">You</span>}
                </div>
                <div className="podium-points">{row.total_points} pts</div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4 }}>
                  {row.correct_predictions} exact prediction{row.correct_predictions === 1 ? "" : "s"}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section className="card">
        {error && <div className="alert alert-error">{error}</div>}
        {loading && rows.length === 0 ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading rankings...</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <Trophy size={36} color="var(--text-muted)" style={{ marginBottom: 8 }} />
            <p>No scored predictions yet. Submit an over prediction and wait for the over to finish!</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Fan</th>
                  <th className="num">Correct Predictions</th>
                  <th className="num">Total Points</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isMe = user && String(user.id) === String(row.user_id);
                  const medalClass =
                    row.rank === 1
                      ? "rank-badge rank-1"
                      : row.rank === 2
                      ? "rank-badge rank-2"
                      : row.rank === 3
                      ? "rank-badge rank-3"
                      : "rank-badge";
                  return (
                    <tr
                      key={row.user_id}
                      style={isMe ? { background: "rgba(16, 185, 129, 0.08)" } : undefined}
                    >
                      <td>
                        <span className={medalClass}>{row.rank}</span>
                      </td>
                      <td>
                        <strong>{row.name}</strong>{" "}
                        {isMe && <span className="role-badge">You</span>}
                      </td>
                      <td className="num">{row.correct_predictions}</td>
                      <td className="num">
                        <strong style={{ color: "var(--green-bright)", fontSize: "1rem" }}>
                          {row.total_points}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
