import { useState } from "react";
import { Activity, Pause, Play, RotateCcw, StepForward } from "lucide-react";
import BallChip from "../../components/BallChip";
import { DEMO_MATCH_ID, matchApi } from "../../services/api";

export default function SimulatorMonitorPage({ match, balls, refreshMatch }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const runAction = async (action) => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      const res = await matchApi.simulate(DEMO_MATCH_ID, action);
      setNote(`Action '${action}' succeeded → status: ${res.data.status}`);
      await refreshMatch?.();
    } catch (err) {
      setError(err?.response?.data?.error || "Simulator action failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ball &amp; Simulator Monitoring</h1>
          <p className="page-subtitle">
            Control the live <code>demo</code> simulator and inspect persisted deliveries in real time.
          </p>
        </div>
        <span className={`conn-pill ${match?.simulator_running === false ? "offline" : "live"}`}>
          <span className="pulse-dot" />
          {match?.simulator_running === false ? "Paused" : "Live Stream"}
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {note && <div className="alert alert-success">{note}</div>}

      <section className="card" style={{ marginBottom: 20 }}>
        <h2 className="card-title">
          <Activity size={18} color="var(--amber)" /> Controls
        </h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction("start")}>
            <Play size={15} /> Start / Bowl
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => runAction("step")}>
            <StepForward size={15} /> Bowl +1 Ball
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => runAction("pause")}>
            <Pause size={15} /> Pause
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => runAction("reset")}>
            <RotateCcw size={15} /> Reset Cycle
          </button>
        </div>

        {match && (
          <div className="stat-pills">
            <span className="stat-pill">Score <strong>{match.runs}/{match.wickets}</strong></span>
            <span className="stat-pill">Overs <strong>{match.overs}</strong> / {match.max_overs}</span>
            <span className="stat-pill">Legal Balls <strong>{match.legal_balls}</strong></span>
            <span className="stat-pill">Wides / No-Balls <strong>{match.wides} / {match.no_balls}</strong></span>
            <span className="stat-pill">Cycle <strong>{match.cycle_number}</strong></span>
            <span className="stat-pill">Latest Seq <strong>#{match.last_seq ?? 0}</strong></span>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Recent Generated Deliveries ({balls?.length || 0})</h2>
        {!balls?.length ? (
          <div className="empty-state">Waiting for simulator deliveries...</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Inn</th>
                  <th>Over.Ball</th>
                  <th>Outcome</th>
                  <th>Type</th>
                  <th>Batter / Bowler</th>
                  <th>Legal</th>
                  <th>Runs</th>
                </tr>
              </thead>
              <tbody>
                {balls.slice(0, 25).map((b) => (
                  <tr key={b.seq}>
                    <td><strong>#{b.seq}</strong></td>
                    <td>{b.innings}</td>
                    <td>{b.over}.{b.ball}</td>
                    <td><BallChip outcome={b.outcome} /></td>
                    <td>{b.ball_type}</td>
                    <td>{b.batter} / {b.bowler}</td>
                    <td>{b.is_legal ? "Yes" : "No"}</td>
                    <td>{b.total_runs}</td>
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
