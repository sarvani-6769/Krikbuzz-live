import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Bot,
  Pause,
  Play,
  RotateCcw,
  Shield,
  StepForward,
  Target,
  TrendingUp,
} from "lucide-react";
import BallChip from "../components/BallChip";
import { useAuth } from "../context/AuthContext";
import { DEMO_MATCH_ID, matchApi } from "../services/api";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function LiveDashboard({ match, balls, loading, error, refreshMatch }) {
  const { user } = useAuth();
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminNote, setAdminNote] = useState("");

  const handleAdminAction = async (action) => {
    setAdminBusy(true);
    setAdminNote("");
    try {
      const res = await matchApi.simulate(DEMO_MATCH_ID, action);
      setAdminNote(`Simulator action '${action}': ${res.data.status}`);
      await refreshMatch();
    } catch (err) {
      setAdminNote(err?.response?.data?.error || "Action failed.");
    } finally {
      setAdminBusy(false);
    }
  };

  if (loading && !match) {
    return (
      <div className="loading-state card">
        <div className="spinner" />
        <p>Connecting to live cricket match centre...</p>
      </div>
    );
  }

  if (error && !match) {
    return (
      <div className="card">
        <div className="alert alert-error">{error}</div>
        <button type="button" className="btn btn-primary" onClick={refreshMatch}>
          Retry Connection
        </button>
      </div>
    );
  }

  if (!match) return null;

  const isTeamOneBatting = match.batting_team === match.team_one;
  const recentStrip = (balls.length ? balls : match.recent_balls || []).slice(0, 10);

  return (
    <div>
      {user?.role === "admin" && (
        <div className="admin-bar">
          <div className="admin-bar-label">
            <Shield size={16} />
            <span>Admin Simulator Controls ({match.id})</span>
            {adminNote && (
              <span style={{ color: "var(--text-secondary)", fontWeight: 400, marginLeft: 8 }}>
                • {adminNote}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={adminBusy}
              onClick={() => handleAdminAction("start")}
            >
              <Play size={14} /> Start / Bowl
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={adminBusy}
              onClick={() => handleAdminAction("step")}
            >
              <StepForward size={14} /> +1 Ball
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={adminBusy}
              onClick={() => handleAdminAction("pause")}
            >
              <Pause size={14} /> Pause
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={adminBusy}
              onClick={() => handleAdminAction("reset")}
            >
              <RotateCcw size={14} /> Reset Cycle
            </button>
          </div>
        </div>
      )}

      {/* Hero Scoreboard */}
      <section className="hero-scoreboard" aria-label="Live scoreboard">
        <div className="hero-top">
          <div className="match-badge">
            <span className="pulse-dot" />
            <span>
              {match.status === "live" ? "Live Match" : match.status} • Innings{" "}
              {match.current_innings}
            </span>
          </div>
          <div className="match-meta">
            Match ID: <strong>{match.id}</strong> • T20 ({match.max_overs} overs) • Cycle{" "}
            {match.cycle_number}
          </div>
        </div>

        <div className="scoreboard-grid">
          <div className="team-block">
            <div className="team-crest t1">{getInitials(match.team_one)}</div>
            <div>
              <div className="team-name">{match.team_one}</div>
              <span className={`team-role${isTeamOneBatting ? " batting" : ""}`}>
                {isTeamOneBatting ? "Batting" : "Bowling"}
              </span>
            </div>
          </div>

          <div className="score-center">
            <div className="score-main">
              {match.runs}/{match.wickets}
            </div>
            <div className="score-overs">
              Overs <strong>{match.overs}</strong> / {match.max_overs}
            </div>
            {match.result && (
              <div style={{ marginTop: 6, fontSize: "0.82rem", color: "var(--green-bright)", fontWeight: 600 }}>
                {match.result}
              </div>
            )}
          </div>

          <div className="team-block right">
            <div className="team-crest t2">{getInitials(match.team_two)}</div>
            <div>
              <div className="team-name">{match.team_two}</div>
              <span className={`team-role${!isTeamOneBatting ? " batting" : ""}`}>
                {!isTeamOneBatting ? "Batting" : "Bowling"}
              </span>
            </div>
          </div>
        </div>

        <div className="score-stats-strip">
          <div className="stat-pills">
            <span className="stat-pill" style={{ borderColor: "rgba(6,182,212,0.35)" }}>
              CRR <strong style={{ color: "var(--cyan-bright)" }}>{Number(match.run_rate || 0).toFixed(2)}</strong>
            </span>
            <span className="stat-pill">
              Extras <strong>{match.extras ?? 0}</strong> ({match.wides ?? 0} Wd, {match.no_balls ?? 0} Nb)
            </span>
            <span className="stat-pill">
              4s / 6s <strong>{match.fours ?? 0} / {match.sixes ?? 0}</strong>
            </span>
            {match.target != null && (
              <span className="stat-pill" style={{ borderColor: "rgba(16,185,129,0.4)" }}>
                Target <strong>{match.target}</strong> • Need{" "}
                <strong>{match.runs_needed}</strong> ({match.balls_remaining}b, RRR{" "}
                {Number(match.required_run_rate || 0).toFixed(2)})
              </span>
            )}
          </div>

          <div className="over-tracker" aria-label="Current over progress">
            <span className="recent-label" style={{ marginRight: 2 }}>Over</span>
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <span
                key={idx}
                className={`over-slot${idx < (match.legal_balls % 6) ? " filled" : ""}`}
              />
            ))}
            <span style={{ fontSize: "0.75rem", color: "var(--cyan-bright)", fontWeight: 700, marginLeft: 4 }}>
              {match.legal_balls % 6}/6
            </span>
          </div>

          <div className="recent-balls">
            <span className="recent-label">Recent</span>
            {recentStrip.length > 0 ? (
              recentStrip.map((b) => <BallChip key={b.seq} outcome={b.outcome} />)
            ) : (
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Waiting for first ball...
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Main Two-Column Grid */}
      <div className="dashboard-grid">
        {/* Live Commentary */}
        <section className="card">
          <div className="card-title" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Activity size={18} color="var(--green-bright)" />
              Live Ball-by-Ball Commentary
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <Link to={user?.role === "fan" ? "/fan/predictions" : "/login"} className="btn btn-primary btn-sm">
                <Target size={14} /> Predict Over{" "}
                {match.next_predictable_over || "-"}
              </Link>
              <Link to={user?.role === "fan" ? "/fan/ai" : "/ask"} className="btn btn-ghost btn-sm">
                <Bot size={14} /> Ask AI
              </Link>
            </div>
          </div>

          {balls.length === 0 ? (
            <div className="empty-state">
              <p>No deliveries bowled yet. The live simulator generates a new ball every ~2.5s.</p>
            </div>
          ) : (
            <div className="commentary-list">
              {balls.map((ball, idx) => (
                <article
                  key={ball.seq}
                  className={`commentary-item${idx === 0 ? " latest" : ""}`}
                >
                  <div className="comm-over">
                    {ball.over}.{ball.ball}
                  </div>
                  <BallChip outcome={ball.outcome} />
                  <div>
                    <div className="comm-text">{ball.commentary}</div>
                    <div className="comm-meta">
                      {ball.bowler} to {ball.batter} • {ball.total_runs} run(s)
                      {ball.extra_runs > 0 ? ` (${ball.ball_type})` : ""}
                      {ball.wickets > 0 ? " • WICKET" : ""} • Seq #{ball.seq}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Right Side Stats */}
        <div className="stack-col">
          <section className="card">
            <h2 className="card-title">
              <TrendingUp size={18} color="var(--green-bright)" />
              Batting Scorecard ({match.batting_team})
            </h2>
            {match.batters?.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Batter</th>
                      <th className="num">R</th>
                      <th className="num">B</th>
                      <th className="num">4s</th>
                      <th className="num">6s</th>
                      <th className="num">SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {match.batters.slice(0, 6).map((b) => (
                      <tr key={b.name}>
                        <td>
                          <strong>{b.name}</strong>{" "}
                          <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                            {b.out ? "(out)" : "*"}
                          </span>
                        </td>
                        <td className="num">
                          <strong>{b.runs}</strong>
                        </td>
                        <td className="num">{b.balls}</td>
                        <td className="num">{b.fours}</td>
                        <td className="num">{b.sixes}</td>
                        <td className="num">{Number(b.strike_rate).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">Batting stats appear after the first ball.</div>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Bowling Figures ({match.bowling_team})</h2>
            {match.bowlers?.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Bowler</th>
                      <th className="num">O</th>
                      <th className="num">R</th>
                      <th className="num">W</th>
                      <th className="num">Econ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {match.bowlers.slice(0, 5).map((bw) => (
                      <tr key={bw.name}>
                        <td>
                          <strong>{bw.name}</strong>
                        </td>
                        <td className="num">{bw.overs}</td>
                        <td className="num">{bw.runs}</td>
                        <td className="num">
                          <strong>{bw.wickets}</strong>
                        </td>
                        <td className="num">{Number(bw.economy).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">Bowling figures appear after the first ball.</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
