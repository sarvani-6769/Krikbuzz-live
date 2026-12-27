import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Bot,
  MessageSquare,
  Radio,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import BallChip from "../../components/BallChip";
import { useAuth } from "../../context/AuthContext";
import { DEMO_MATCH_ID, predictionApi } from "../../services/api";

export default function FanDashboard({ match, balls, loading }) {
  const { user, refreshUser } = useAuth();
  const [myRank, setMyRank] = useState(null);
  const [topBoard, setTopBoard] = useState([]);

  useEffect(() => {
    refreshUser?.().catch(() => {});
    predictionApi
      .leaderboard(DEMO_MATCH_ID)
      .then((res) => {
        const list = res.data.leaderboard || [];
        setTopBoard(list.slice(0, 3));
        const entry = list.find((r) => String(r.user_id) === String(user?.id));
        setMyRank(entry || null);
      })
      .catch(() => {});
  }, [user?.id, refreshUser]);

  const stats = user?.stats || {};
  const recentStrip = (balls?.length ? balls : match?.recent_balls || []).slice(0, 8);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.name || "Fan"}</h1>
          <p className="page-subtitle">
            Your live cricket match hub — scores, predictions, fan chat, and grounded match AI.
          </p>
        </div>
        <Link to="/fan/scoreboard" className="btn btn-primary btn-sm">
          <Activity size={15} /> Open Live Scoreboard
        </Link>
      </div>

      {/* Live Match Snapshot */}
      {loading && !match ? (
        <div className="loading-state card" style={{ marginBottom: 20 }}>
          <div className="spinner" />
          <p>Loading live match data...</p>
        </div>
      ) : match ? (
        <section className="hero-scoreboard">
          <div className="hero-top">
            <div className="match-badge">
              <span className="pulse-dot" />
              <span>
                {match.status} • Innings {match.current_innings}
              </span>
            </div>
            <span className="match-meta">
              {match.team_one} vs {match.team_two}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 18,
            }}
          >
            <div>
              <div style={{ color: "var(--text-muted)", fontSize: "0.86rem", fontWeight: 600 }}>
                {match.batting_team} batting
              </div>
              <div className="font-display" style={{ fontSize: "2.6rem", fontWeight: 700, lineHeight: 1.1 }}>
                {match.runs}/{match.wickets}{" "}
                <span style={{ fontSize: "1.1rem", color: "var(--text-secondary)", fontWeight: 500 }}>
                  ({match.overs} ov)
                </span>
              </div>
              <div style={{ marginTop: 6, fontSize: "0.86rem", color: "var(--text-muted)" }}>
                CRR: <strong style={{ color: "var(--text-primary)" }}>{Number(match.run_rate || 0).toFixed(2)}</strong>
                {match.next_predictable_over && (
                  <>
                    {" "}• Next open prediction:{" "}
                    <strong style={{ color: "var(--green-bright)" }}>
                      Over {match.next_predictable_over}
                    </strong>
                  </>
                )}
              </div>
            </div>

            <div className="recent-balls">
              <span className="recent-label">Recent</span>
              {recentStrip.length ? (
                recentStrip.map((b) => <BallChip key={b.seq} outcome={b.outcome} />)
              ) : (
                <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Waiting...</span>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* Fan Personal KPI Cards */}
      <div className="kpi-grid">
        <div className="card accent-top-green">
          <div className="kpi-label">
            <Trophy size={15} color="var(--amber)" /> Total Points
          </div>
          <div className="kpi-value" style={{ color: "var(--green-bright)" }}>
            {myRank?.total_points ?? stats.total_points ?? 0}
          </div>
          <div className="kpi-sub">
            {myRank ? `Current Rank #${myRank.rank}` : "Submit a prediction to rank"}
          </div>
        </div>

        <div className="card accent-top-cyan">
          <div className="kpi-label">
            <Target size={15} color="var(--cyan-bright)" /> Predictions Made
          </div>
          <div className="kpi-value">{stats.predictions ?? 0}</div>
          <div className="kpi-sub">{stats.correct_predictions ?? 0} exact bucket hits</div>
        </div>

        <div className="card accent-top-amber">
          <div className="kpi-label">
            <MessageSquare size={15} color="var(--amber)" /> Chat Messages
          </div>
          <div className="kpi-value">{stats.chat_messages ?? 0}</div>
          <div className="kpi-sub">In live fan chat rooms</div>
        </div>

        <div className="card accent-top-purple">
          <div className="kpi-label">
            <Zap size={15} color="var(--purple)" /> Live Deliveries
          </div>
          <div className="kpi-value">{match?.last_seq ?? 0}</div>
          <div className="kpi-sub">Streamed in real time</div>
        </div>
      </div>

      {/* Mini Leaderboard + Quick Navigation */}
      <div className="dashboard-grid" style={{ marginBottom: 6 }}>
        <div>
          <h2 className="card-title" style={{ marginBottom: 12 }}>
            Explore Fan Centre
          </h2>
          <div className="quick-grid">
            <Link to="/fan/matches" className="quick-card">
              <Radio size={20} color="var(--green-bright)" />
              <strong>Available Matches</strong>
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Browse all live and scheduled matches.
              </span>
            </Link>
            <Link to="/fan/commentary" className="quick-card">
              <Activity size={20} color="var(--cyan-bright)" />
              <strong>Ball-by-Ball Commentary</strong>
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Filter boundaries, wickets, and extras live.
              </span>
            </Link>
            <Link to="/fan/predictions" className="quick-card">
              <Target size={20} color="var(--amber)" />
              <strong>Predict Next Over</strong>
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Pick 0–5, 6–10, or 11+ runs for up to 10 pts.
              </span>
            </Link>
            <Link to="/fan/ai" className="quick-card">
              <Bot size={20} color="var(--purple)" />
              <strong>AI Cricket Assistant</strong>
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Ask grounded questions about live match stats.
              </span>
            </Link>
          </div>
        </div>

        <section className="card accent-top-amber">
          <div className="card-title" style={{ justifyContent: "space-between" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Trophy size={17} color="var(--amber)" /> Top Leaderboard
            </span>
            <Link to="/fan/leaderboard" style={{ fontSize: "0.78rem", color: "var(--cyan-bright)" }}>
              View all →
            </Link>
          </div>
          {topBoard.length === 0 ? (
            <div className="empty-state" style={{ padding: "22px 10px" }}>
              No ranked fans yet — submit a prediction!
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {topBoard.map((row) => (
                <div
                  key={row.user_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className={`rank-badge ${row.rank <= 3 ? `rank-${row.rank}` : ""}`}>
                      {row.rank}
                    </span>
                    <strong style={{ fontSize: "0.9rem" }}>{row.name}</strong>
                  </div>
                  <strong style={{ color: "var(--green-bright)" }}>{row.total_points} pts</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
