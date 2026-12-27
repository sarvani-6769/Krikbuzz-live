import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Lock, Target } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DEMO_MATCH_ID, predictionApi } from "../services/api";

const BUCKETS = [
  { value: "0-5", label: "0–5 runs", hint: "Tight bowling over" },
  { value: "6-10", label: "6–10 runs", hint: "Steady run flow" },
  { value: "11+", label: "11+ runs", hint: "Big hitting over" },
];

export default function PredictionsPage({ match }) {
  const { user } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState("6-10");
  const [selectedOver, setSelectedOver] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const currentInnings = match?.current_innings || 1;
  const nextOpenOver = match?.next_predictable_over;
  const targetOver = selectedOver || nextOpenOver;

  const loadPredictions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await predictionApi.listMine(DEMO_MATCH_ID);
      setPredictions(res.data.predictions || []);
    } catch {
      // handled silently on refresh
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, match?.overs, match?.cycle_number]);

  useEffect(() => {
    if (nextOpenOver && (!selectedOver || selectedOver < nextOpenOver)) {
      setSelectedOver(nextOpenOver);
    }
  }, [nextOpenOver, selectedOver]);

  const overOptions = [];
  if (match && nextOpenOver) {
    for (let o = nextOpenOver; o <= Math.min(match.max_overs, nextOpenOver + 3); o += 1) {
      overOptions.push(o);
    }
  }

  const alreadyPredictedThisOver = predictions.some(
    (p) => p.innings === currentInnings && p.over_number === targetOver
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!targetOver) {
      setError("No upcoming overs are currently open for prediction.");
      return;
    }
    setSubmitting(true);
    try {
      await predictionApi.submit(DEMO_MATCH_ID, {
        innings: currentInnings,
        over: Number(targetOver),
        bucket: selectedBucket,
      });
      setSuccess(
        `Prediction locked in: ${selectedBucket} runs for Innings ${currentInnings}, Over ${targetOver}!`
      );
      await loadPredictions();
    } catch (err) {
      setError(err?.response?.data?.error || "Unable to submit prediction.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: 560, margin: "24px auto", textAlign: "center" }}>
        <Target size={34} color="var(--green-bright)" style={{ marginBottom: 10 }} />
        <h1 className="page-title" style={{ fontSize: "1.4rem", marginBottom: 8 }}>
          Sign in to Predict Next Over
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Predict runs scored in the upcoming over and earn up to 10 points per over on the live leaderboard!
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <Link to="/login" className="btn btn-primary">Login</Link>
          <Link to="/signup" className="btn btn-ghost">Create Fan Account</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Over Predictions</h1>
          <p className="page-subtitle">
            Score <strong>10 pts</strong> for exact bucket, <strong>3 pts</strong> for adjacent bucket, <strong>0 pts</strong> otherwise. One prediction per over.
          </p>
        </div>
        {match && (
          <div className="stat-pill">
            Current Score: <strong>{match.runs}/{match.wickets} ({match.overs})</strong>
          </div>
        )}
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <h2 className="card-title">
            <Target size={18} color="var(--green-bright)" />
            Submit Prediction
          </h2>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          {!nextOpenOver ? (
            <div className="alert alert-info">
              <Lock size={16} />
              All overs in this innings have started. Wait for the next innings or match cycle.
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {match && (
                <div className="countdown-box">
                  <div>
                    <div style={{ fontSize: "0.74rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--cyan-bright)" }}>
                      Lock Countdown • Next Open Over {nextOpenOver}
                    </div>
                    <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginTop: 3 }}>
                      Locks automatically when the first ball of Over {nextOpenOver} is bowled.
                    </div>
                    <div className="over-tracker" style={{ marginTop: 10 }}>
                      {[0, 1, 2, 3, 4, 5].map((idx) => (
                        <span
                          key={idx}
                          className={`over-slot${idx < (match.legal_balls % 6) ? " filled" : ""}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="countdown-num">
                      {nextOpenOver === Math.floor(match.legal_balls / 6) + 1
                        ? "OPEN NOW"
                        : `${Math.max(1, 6 - (match.legal_balls % 6))} balls`}
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", marginTop: 2 }}>
                      {nextOpenOver === Math.floor(match.legal_balls / 6) + 1
                        ? "Between overs"
                        : "left in current over"}
                    </div>
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="over-select">
                  Select Upcoming Open Over (Innings {currentInnings})
                </label>
                <select
                  id="over-select"
                  className="form-input"
                  value={targetOver || ""}
                  onChange={(e) => setSelectedOver(Number(e.target.value))}
                >
                  {overOptions.map((ov) => (
                    <option key={ov} value={ov}>
                      Over {ov} (Innings {currentInnings}) — Open
                    </option>
                  ))}
                </select>
              </div>

              <div className="bucket-grid" role="radiogroup" aria-label="Run prediction buckets">
                {BUCKETS.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    className={`bucket-btn${selectedBucket === b.value ? " selected" : ""}`}
                    onClick={() => setSelectedBucket(b.value)}
                    disabled={alreadyPredictedThisOver || submitting}
                  >
                    <div className="bucket-range">{b.label}</div>
                    <div className="bucket-sub">{b.hint}</div>
                  </button>
                ))}
              </div>

              {alreadyPredictedThisOver ? (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <CheckCircle2 size={16} />
                  You have already submitted a prediction for Innings {currentInnings}, Over {targetOver}.
                </div>
              ) : (
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  disabled={submitting}
                >
                  {submitting ? "Submitting..." : `Lock In "${selectedBucket}" for Over ${targetOver}`}
                </button>
              )}

              <p style={{ marginTop: 12, marginBottom: 0, fontSize: "0.8rem", color: "var(--text-muted)" }}>
                <Lock size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                Predictions automatically lock as soon as the first delivery of the selected over is bowled.
              </p>
            </form>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Your Prediction History</h2>
          {loading && predictions.length === 0 ? (
            <div className="loading-state">
              <div className="spinner" />
              <p>Loading predictions...</p>
            </div>
          ) : predictions.length === 0 ? (
            <div className="empty-state">
              You haven&apos;t submitted any predictions yet. Pick a bucket for Over {nextOpenOver || "-"}!
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Inn</th>
                    <th>Over</th>
                    <th>Bucket</th>
                    <th>Status</th>
                    <th className="num">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {predictions.map((p) => (
                    <tr key={p.id}>
                      <td>{p.innings}</td>
                      <td>
                        <strong>{p.over_number}</strong>
                      </td>
                      <td>{p.bucket} runs</td>
                      <td>
                        <span className={`status-pill status-${p.status}`}>{p.status}</span>
                      </td>
                      <td className="num">
                        <strong>{p.points != null ? p.points : "—"}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
