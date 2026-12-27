import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  Bot,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  Target,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const loggedInUser = await login(email.trim(), password);
      if (loggedInUser?.role === "admin") {
        navigate("/admin/dashboard", { replace: true });
      } else {
        navigate("/fan/dashboard", { replace: true });
      }
    } catch (err) {
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response || err.response.status >= 500) {
        setError(
          "Cannot reach the backend server. Please make sure Flask (backend/app.py) is running on port 5000."
        );
      } else {
        setError("Login failed. Please check your credentials.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-split">
      {/* Cricket Stadium Visual Panel */}
      <aside className="auth-visual">
        <div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 12px", borderRadius: 999, background: "rgba(6,182,212,0.18)", border: "1px solid rgba(34,211,238,0.4)", color: "#67e8f9", fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            <Zap size={13} /> Krikbuzz Live Portal
          </div>
          <h2 className="font-display" style={{ fontSize: "1.95rem", fontWeight: 700, lineHeight: 1.15, marginTop: 18 }}>
            Step back inside the live match centre.
          </h2>
          <p style={{ color: "#cbd5e1", fontSize: "0.92rem", marginTop: 10, maxWidth: 360 }}>
            One secure JWT login automatically routes fans to the Fan Match Centre and admins to the Admin Command Centre.
          </p>
        </div>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <Activity size={16} color="#22c55e" />
            <span>Real-time WebSocket scores &amp; commentary</span>
          </div>
          <div className="auth-feature-item">
            <Target size={16} color="#22d3ee" />
            <span>Over predictions &amp; live leaderboard rankings</span>
          </div>
          <div className="auth-feature-item">
            <Bot size={16} color="#fbbf24" />
            <span>Grounded Match AI &amp; moderated fan chat</span>
          </div>
        </div>
      </aside>

      {/* Sign In Form Panel */}
      <section className="auth-form-panel">
        <div style={{ marginBottom: 22 }}>
          <h1 className="page-title" style={{ fontSize: "1.55rem" }}>
            Sign in to Krikbuzz Live
          </h1>
          <p className="page-subtitle">
            Enter your account credentials to continue.
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <div className="password-wrap">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                className="form-input"
                style={{ paddingRight: 42 }}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((s) => !s)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "12px 16px" }} disabled={submitting}>
            <LogIn size={16} />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="alert alert-info" style={{ marginTop: 20, marginBottom: 0, flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
            <ShieldCheck size={15} /> Seeded Demo Accounts
          </div>
          <span>Fan: <code>fan@krikbuzz.live</code> / <code>FanPassword123!</code></span>
          <span>Admin: <code>admin@krikbuzz.live</code> / <code>AdminPassword123!</code></span>
        </div>

        <p style={{ textAlign: "center", marginTop: 18, marginBottom: 0, fontSize: "0.88rem", color: "var(--text-muted)" }}>
          New fan?{" "}
          <Link to="/signup" style={{ color: "var(--cyan-bright)", fontWeight: 600 }}>
            Create a free account
          </Link>
        </p>
      </section>
    </div>
  );
}
