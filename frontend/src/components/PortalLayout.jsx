import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut, Menu, X, Zap } from "lucide-react";
import { useAuth } from "../context/AuthContext";

/**
 * Shared responsive sidebar shell used by BOTH Fan Portal (/fan/*) and Admin Portal (/admin/*),
 * styled distinctly via portalVariant ("fan" emerald | "admin" amber).
 */
export default function PortalLayout({
  portalVariant = "fan",
  portalTitle,
  portalBadge,
  navItems,
  connectionState,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setSidebarOpen(false);
    navigate("/login");
  };

  const connLabel =
    connectionState === "live"
      ? "Live"
      : connectionState === "connecting"
      ? "Connecting"
      : "Offline";

  const homePath = portalVariant === "admin" ? "/admin/dashboard" : "/fan/dashboard";

  return (
    <div className={`portal-shell portal-${portalVariant}`}>
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`portal-sidebar${sidebarOpen ? " open" : ""}`} aria-label={`${portalTitle} navigation`}>
        <div className="sidebar-header">
          <NavLink
            to={homePath}
            className="brand"
            onClick={() => setSidebarOpen(false)}
          >
            <span className={`brand-icon ${portalVariant === "admin" ? "admin" : ""}`}>
              <Zap size={18} strokeWidth={2.5} />
            </span>
            <span>
              Krikbuzz <span className={portalVariant === "admin" ? "brand-admin" : "brand-accent"}>Live</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className={`sidebar-portal-pill ${portalVariant}`}>
          <span>{portalBadge}</span>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `sidebar-link${isActive ? " active" : ""}`
              }
            >
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          {user && (
            <div className="sidebar-user">
              <div className={`sidebar-avatar ${portalVariant}`}>
                {(user.name || "U").slice(0, 1).toUpperCase()}
              </div>
              <div className="sidebar-user-info">
                <div className="sidebar-user-name">{user.name}</div>
                <div className="sidebar-user-email">{user.email}</div>
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: "100%" }}
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </aside>

      <div className="portal-main">
        <header className="portal-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div>
              <div className="portal-topbar-title">{portalTitle}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className={`conn-pill ${connectionState}`}>
              <span className="pulse-dot" />
              {connLabel}
            </span>
            {user && (
              <span className={`role-badge ${user.role}`}>{user.role}</span>
            )}
          </div>
        </header>

        <main className="portal-content">
          <Outlet />
        </main>

        <footer className="footer">
          Krikbuzz Live — {portalTitle} • Real-Time Cricket Match Centre with AI
        </footer>
      </div>
    </div>
  );
}
