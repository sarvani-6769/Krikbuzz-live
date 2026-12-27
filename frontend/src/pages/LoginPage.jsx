import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="auth-wrapper">
      <div className="card">
        <div className="page-header" style={{ marginBottom: 18 }}>
          <div>
            <h1 className="page-title" style={{ fontSize: "1.45rem" }}>
              Welcome back
            </h1>
            <p className="page-subtitle">Sign in to predict overs, chat live, and climb the leaderboard.</p>
          </div>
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
              placeholder="fan@example.com"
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
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            <LogIn size={16} />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="alert alert-info" style={{ marginTop: 18, marginBottom: 0, flexDirection: "column", gap: 4 }}>
          <strong>Seeded Demo Accounts (from seed script):</strong>
          <span>Fan: <code>fan@krikbuzz.live</code> / <code>FanPassword123!</code></span>
          <span>Admin: <code>admin@krikbuzz.live</code> / <code>AdminPassword123!</code></span>
        </div>

        <p style={{ textAlign: "center", marginTop: 16, marginBottom: 0, fontSize: "0.88rem", color: "var(--text-muted)" }}>
          New to Krikbuzz Live?{" "}
          <Link to="/signup" style={{ color: "var(--green-bright)", fontWeight: 600 }}>
            Create a fan account
          </Link>
        </p>
      </div>
    </div>
  );
}
