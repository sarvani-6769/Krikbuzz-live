import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  StepForward,
  Target,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DEMO_MATCH_ID, adminApi, matchApi } from "../services/api";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString([], {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminDashboard({ liveMatch, refreshMatch }) {
  const { user, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [simNote, setSimNote] = useState("");

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== "admin") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.overview();
      setOverview(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || "Unable to load admin overview.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      loadOverview();
    }
  }, [authLoading, loadOverview]);

  const handleAction = async (action) => {
    setSimBusy(true);
    setSimNote("");
    setError("");
    try {
      const res = await matchApi.simulate(DEMO_MATCH_ID, action);
      setSimNote(`Simulator '${action}' executed → status: ${res.data.status}`);
      await Promise.all([loadOverview(), refreshMatch?.()]);
    } catch (err) {
      setError(err?.response?.data?.error || "Simulator action failed.");
    } finally {
      setSimBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="loading-state card">
        <div className="spinner" />
        <p>Checking permissions...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: "28px auto", textAlign: "center" }}>
        <Shield size={36} color="var(--amber)" style={{ marginBottom: 10 }} />
        <h1 className="page-title" style={{ fontSize: "1.4rem", marginBottom: 8 }}>
          Admin Sign-In Required
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Sign in with an administrator account to access simulator controls and user management.
        </p>
        <Link to="/login" className="btn btn-primary">
          Go to Login
        </Link>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="card" style={{ maxWidth: 540, margin: "28px auto", textAlign: "center" }}>
        <ShieldAlert size={38} color="var(--red)" style={{ marginBottom: 10 }} />
        <h1 className="page-title" style={{ fontSize: "1.4rem", marginBottom: 8 }}>
          Access Denied (403)
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Your account (<strong>{user.email}</strong>) has the <strong>fan</strong> role. Only
          administrators can access the Admin Dashboard.
        </p>
        <Link to="/" className="btn btn-primary">
          Back to Live Match
        </Link>
      </div>
    );
  }

  const metrics = overview?.metrics || {};
  const match = liveMatch || overview?.match;
  const users = overview?.users || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Shield size={24} color="var(--amber)" />
            Admin Dashboard
          </h1>
          <p className="page-subtitle">
            Signed in as <strong>{user.name}</strong> ({user.email}) • Server-side RBAC enforced
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadOverview} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <Link to="/admin/simulator" className="btn btn-primary btn-sm">
            <Activity size={14} /> Simulator Monitor
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {simNote && <div className="alert alert-success">{simNote}</div>}

      {/* Simulator Control Panel */}
      <section className="card" style={{ marginBottom: 20, borderColor: "rgba(245, 158, 11, 0.35)" }}>
        <div className="card-title" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Activity size={18} color="var(--amber)" />
            Live Demo Simulator Control ({DEMO_MATCH_ID})
          </span>
          <span className={`conn-pill ${metrics.simulator_running ? "live" : "offline"}`}>
            <span className="pulse-dot" />
            {metrics.simulator_running ? "Running" : "Paused"}
          </span>
        </div>

        {match && (
          <div className="stat-pills" style={{ marginBottom: 16 }}>
            <span className="stat-pill">
              Score <strong>{match.runs}/{match.wickets}</strong>
            </span>
            <span className="stat-pill">
              Overs <strong>{match.overs}</strong> / {match.max_overs}
            </span>
            <span className="stat-pill">
              Innings <strong>{match.current_innings}</strong>
            </span>
            <span className="stat-pill">
              Cycle <strong>{match.cycle_number}</strong>
            </span>
            <span className="stat-pill">
              Latest Seq <strong>#{match.last_seq ?? 0}</strong>
            </span>
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={simBusy}
            onClick={() => handleAction("start")}
          >
            <Play size={15} /> Start / Bowl
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={simBusy}
            onClick={() => handleAction("step")}
          >
            <StepForward size={15} /> Bowl +1 Ball
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={simBusy}
            onClick={() => handleAction("pause")}
          >
            <Pause size={15} /> Pause Simulator
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={simBusy}
            onClick={() => handleAction("reset")}
          >
            <RotateCcw size={15} /> Reset Match Cycle
          </button>
        </div>
      </section>

      {/* Metrics Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="card accent-top-green">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted)", fontSize: "0.82rem" }}>
            <Users size={15} color="var(--green-bright)" /> Total Users
          </div>
          <div className="font-display" style={{ fontSize: "2rem", fontWeight: 700, marginTop: 6 }}>
            {metrics.total_users ?? "—"}
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            {metrics.total_fans ?? 0} fans • {metrics.total_admins ?? 0} admins
          </div>
        </div>

        <div className="card accent-top-cyan">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted)", fontSize: "0.82rem" }}>
            <Activity size={15} color="var(--cyan-bright)" /> Deliveries Stored
          </div>
          <div className="font-display" style={{ fontSize: "2rem", fontWeight: 700, marginTop: 6 }}>
            {metrics.total_balls ?? "—"}
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Persisted in DB</div>
        </div>

        <div className="card accent-top-amber">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted)", fontSize: "0.82rem" }}>
            <Target size={15} color="var(--amber)" /> Predictions
          </div>
          <div className="font-display" style={{ fontSize: "2rem", fontWeight: 700, marginTop: 6 }}>
            {metrics.total_predictions ?? "—"}
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            {metrics.leaderboard_players ?? 0} ranked fans
          </div>
        </div>

        <div className="card accent-top-purple">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted)", fontSize: "0.82rem" }}>
            <MessageSquare size={15} color="var(--purple)" /> Fan Chat Messages
          </div>
          <div className="font-display" style={{ fontSize: "2rem", fontWeight: 700, marginTop: 6 }}>
            {metrics.total_chat_messages ?? "—"}
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Moderated messages</div>
        </div>
      </div>

      {/* Registered Users Table */}
      <section className="card">
        <h2 className="card-title">
          <Users size={18} color="var(--green-bright)" />
          Registered Accounts ({users.length})
        </h2>
        {loading && users.length === 0 ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading accounts...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="empty-state">No users found.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>#{u.id}</td>
                    <td>
                      <strong>{u.name}</strong>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`role-badge ${u.role}`}>{u.role}</span>
                    </td>
                    <td style={{ color: "var(--text-muted)" }}>{formatDate(u.created_at)}</td>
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
