import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  Bot,
  LogOut,
  Menu,
  MessageSquare,
  Shield,
  Target,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ connectionState }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: "/", label: "Live Match", icon: Activity },
    { to: "/predictions", label: "Predictions", icon: Target },
    { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { to: "/chat", label: "Fan Chat", icon: MessageSquare },
    { to: "/ask", label: "Match AI", icon: Bot },
    ...(user?.role === "admin"
      ? [{ to: "/admin", label: "Admin", icon: Shield }]
      : []),
  ];

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate("/login");
  };

  const connLabel =
    connectionState === "live"
      ? "Live"
      : connectionState === "connecting"
      ? "Connecting"
      : "Offline";

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-icon">
            <Zap size={19} strokeWidth={2.5} />
          </span>
          <span>
            Krikbuzz <span className="brand-accent">Live</span>
          </span>
        </NavLink>

        <nav className="nav-links" aria-label="Primary">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              <Icon size={16} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          <span className={`conn-pill ${connectionState}`} title="Real-time connection status">
            <span className="pulse-dot" />
            {connLabel}
          </span>

          {user ? (
            <>
              <span className="user-chip" title={user.email}>
                <span className="user-chip-name">{user.name}</span>
                <span className={`role-badge ${user.role}`}>{user.role}</span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleLogout}
                title="Log out"
              >
                <LogOut size={15} />
                <span className="hide-xs">Logout</span>
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="btn btn-ghost btn-sm">
                Login
              </NavLink>
              <NavLink to="/signup" className="btn btn-primary btn-sm">
                Sign Up
              </NavLink>
            </>
          )}

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-drawer">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              <Icon size={16} />
              <span>{label}</span>
            </NavLink>
          ))}
          {user && (
            <div style={{ padding: "8px 12px", color: "var(--text-muted)", fontSize: "0.84rem" }}>
              Signed in as <strong style={{ color: "var(--text-primary)" }}>{user.name}</strong> ({user.role})
            </div>
          )}
        </div>
      )}
    </header>
  );
}
