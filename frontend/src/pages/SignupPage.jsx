import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  UserPlus,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await signup(name.trim(), email.trim(), password, confirmPassword);
      navigate("/login", {
        replace: true,
        state: {
          signupSuccess: "Account created successfully! Please sign in to continue.",
          email: email.trim().toLowerCase(),
        },
      });
    } catch (err) {
      if (err?.response?.data?.error) {
        setError(err.response.data.error);
      } else if (!err?.response || err.response.status >= 500) {
        setError(
          "Cannot reach the backend server. Please make sure Flask (backend/app.py) is running on port 5000."
        );
      } else {
        setError("Could not create account.");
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
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 12px", borderRadius: 999, background: "rgba(16,185,129,0.18)", border: "1px solid rgba(34,197,94,0.4)", color: "#4ade80", fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            <Zap size={13} /> Free Fan Account
          </div>
          <h2 className="font-display" style={{ fontSize: "1.95rem", fontWeight: 700, lineHeight: 1.15, marginTop: 18 }}>
            Predict every over. Own the leaderboard.
          </h2>
          <p style={{ color: "#cbd5e1", fontSize: "0.92rem", marginTop: 10, maxWidth: 360 }}>
            Create your fan account in seconds to unlock live over predictions, fan chat, and your personalized dashboard.
          </p>
        </div>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <CheckCircle2 size={16} color="#22c55e" />
            <span>10 pts exact bucket • 3 pts adjacent bucket</span>
          </div>
          <div className="auth-feature-item">
            <CheckCircle2 size={16} color="#22d3ee" />
            <span>Real-time moderated chat with fellow fans</span>
          </div>
          <div className="auth-feature-item">
            <ShieldCheck size={16} color="#fbbf24" />
            <span>Secure hashed passwords &amp; fan role enforced</span>
          </div>
        </div>
      </aside>

      {/* Sign Up Form Panel */}
      <section className="auth-form-panel">
        <div style={{ marginBottom: 20 }}>
          <h1 className="page-title" style={{ fontSize: "1.55rem" }}>
            Create Fan Account
          </h1>
          <p className="page-subtitle">
            All public signups default securely to the <strong>fan</strong> role.
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="signup-name">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              className="form-input"
              placeholder="Alex Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="signup-email">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              className="form-input"
              placeholder="fan@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="signup-password">
                Password
              </label>
              <div className="password-wrap">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  className="form-input"
                  style={{ paddingRight: 38 }}
                  placeholder="Min 6 chars"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="signup-confirm">
                Confirm Password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? "text" : "password"}
                className="form-input"
                placeholder="Re-enter"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "12px 16px" }} disabled={submitting}>
            <UserPlus size={16} />
            {submitting ? "Creating account..." : "Create Fan Account"}
          </button>
        </form>

        <p style={{ textAlign: "center", marginTop: 18, marginBottom: 0, fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Already have an account?{" "}
          <Link to="/login" style={{ color: "var(--cyan-bright)", fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </section>
    </div>
  );
}
