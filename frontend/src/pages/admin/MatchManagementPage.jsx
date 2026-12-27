import { useEffect, useState } from "react";
import { Plus, RefreshCw, Trophy } from "lucide-react";
import { adminApi } from "../../services/api";

export default function MatchManagementPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    id: "",
    team_one: "",
    team_two: "",
    max_overs: 20,
    status: "upcoming",
  });

  const loadMatches = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listMatches();
      setMatches(res.data.matches || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load matches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setCreating(true);
    try {
      await adminApi.createMatch({ ...form, max_overs: Number(form.max_overs) });
      setSuccess(`Match '${form.id}' created successfully.`);
      setForm({ id: "", team_one: "", team_two: "", max_overs: 20, status: "upcoming" });
      await loadMatches();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not create match.");
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (matchId, status) => {
    setError("");
    setSuccess("");
    try {
      await adminApi.updateMatch(matchId, { status });
      setSuccess(`Updated '${matchId}' status to '${status}'.`);
      await loadMatches();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not update match.");
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Match Management</h1>
          <p className="page-subtitle">Create fixtures and manage live match status in MySQL.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={loadMatches}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="dashboard-grid">
        <section className="card">
          <h2 className="card-title">
            <Trophy size={18} color="var(--amber)" /> Existing Matches ({matches.length})
          </h2>
          {loading ? (
            <div className="loading-state">
              <div className="spinner" />
              <p>Loading matches...</p>
            </div>
          ) : matches.length === 0 ? (
            <div className="empty-state">No matches found.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Fixture</th>
                    <th>Score</th>
                    <th>Balls</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((m) => (
                    <tr key={m.id}>
                      <td><strong>{m.id}</strong></td>
                      <td>{m.team_one} vs {m.team_two}</td>
                      <td>{m.runs}/{m.wickets} ({m.overs})</td>
                      <td>{m.total_balls_stored ?? 0}</td>
                      <td>
                        <select
                          className="form-input"
                          style={{ padding: "5px 8px", width: "auto", fontSize: "0.82rem" }}
                          value={m.status}
                          onChange={(e) => handleStatusChange(m.id, e.target.value)}
                        >
                          <option value="live">live</option>
                          <option value="upcoming">upcoming</option>
                          <option value="paused">paused</option>
                          <option value="completed">completed</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">
            <Plus size={18} color="var(--green-bright)" /> Create New Match
          </h2>
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label className="form-label">Match ID (lowercase slug)</label>
              <input
                className="form-input"
                placeholder="ipl-final-2026"
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Team One</label>
              <input
                className="form-input"
                placeholder="Bengaluru Blazers"
                value={form.team_one}
                onChange={(e) => setForm({ ...form, team_one: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Team Two</label>
              <input
                className="form-input"
                placeholder="Kolkata Knights"
                value={form.team_two}
                onChange={(e) => setForm({ ...form, team_two: e.target.value })}
                required
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Max Overs</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  className="form-input"
                  value={form.max_overs}
                  onChange={(e) => setForm({ ...form, max_overs: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Initial Status</label>
                <select
                  className="form-input"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="upcoming">upcoming</option>
                  <option value="live">live</option>
                  <option value="paused">paused</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={creating}>
              <Plus size={15} /> {creating ? "Creating..." : "Create Match"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
