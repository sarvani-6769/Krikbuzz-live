import { useEffect, useState } from "react";
import { Save, Shield, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function ProfilePage({ portal = "fan" }) {
  const { user, refreshUser, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    refreshUser?.()
      .then((u) => {
        if (u?.name) setName(u.name);
      })
      .catch(() => {});
  }, [refreshUser]);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile(name.trim());
      setMessage("Profile updated successfully.");
    } catch (err) {
      setError(err?.response?.data?.error || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  const stats = user?.stats || {};
  const isAdmin = portal === "admin" || user?.role === "admin";

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{isAdmin ? "Admin Profile" : "Fan Profile"}</h1>
          <p className="page-subtitle">Manage your account details and review live activity stats.</p>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-title">
            {isAdmin ? <Shield size={18} color="var(--amber)" /> : <User size={18} color="var(--green-bright)" />}
            Account Details
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}

          <form onSubmit={handleSave}>
            <div className="form-group">
              <label className="form-label" htmlFor="profile-name">Full Name</label>
              <input
                id="profile-name"
                type="text"
                className="form-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input type="email" className="form-input" value={user?.email || ""} disabled />
            </div>

            <div className="form-group">
              <label className="form-label">Assigned Role (Server-Enforced)</label>
              <div style={{ padding: "10px 14px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)" }}>
                <span className={`role-badge ${user?.role}`}>{user?.role}</span>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </section>

        <section className="card">
          <h2 className="card-title">Activity Summary</h2>
          <div className="kpi-grid" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: 0 }}>
            <div className="stat-pill" style={{ padding: 14 }}>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Predictions</div>
              <div className="font-display" style={{ fontSize: "1.6rem", fontWeight: 700, color: "var(--text-primary)" }}>
                {stats.predictions ?? 0}
              </div>
            </div>
            <div className="stat-pill" style={{ padding: 14 }}>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Total Points</div>
              <div className="font-display" style={{ fontSize: "1.6rem", fontWeight: 700, color: "var(--green-bright)" }}>
                {stats.total_points ?? 0}
              </div>
            </div>
            <div className="stat-pill" style={{ padding: 14 }}>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Exact Predictions</div>
              <div className="font-display" style={{ fontSize: "1.6rem", fontWeight: 700, color: "var(--amber)" }}>
                {stats.correct_predictions ?? 0}
              </div>
            </div>
            <div className="stat-pill" style={{ padding: 14 }}>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Chat Messages</div>
              <div className="font-display" style={{ fontSize: "1.6rem", fontWeight: 700, color: "var(--blue)" }}>
                {stats.chat_messages ?? 0}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
