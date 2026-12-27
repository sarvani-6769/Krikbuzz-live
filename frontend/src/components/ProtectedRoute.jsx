import { Link, Navigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";

/**
 * Role-based route guard for Fan and Admin portals.
 * Backend APIs also enforce JWT + DB role checks independently.
 */
export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-state card" style={{ maxWidth: 420, margin: "60px auto" }}>
        <div className="spinner" />
        <p>Verifying session and permissions...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home = user.role === "admin" ? "/admin/dashboard" : "/fan/dashboard";
    const homeLabel = user.role === "admin" ? "Go to Admin Dashboard" : "Go to Fan Dashboard";
    return (
      <div className="card" style={{ maxWidth: 540, margin: "48px auto", textAlign: "center" }}>
        <ShieldAlert size={40} color="var(--red)" style={{ marginBottom: 12 }} />
        <h1 className="page-title" style={{ fontSize: "1.45rem", marginBottom: 8 }}>
          Unauthorized Access (403)
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Your account (<strong>{user.email}</strong>) is signed in with the{" "}
          <strong style={{ textTransform: "uppercase" }}>{user.role}</strong> role and cannot
          access this area.
        </p>
        <Link to={home} className="btn btn-primary">
          {homeLabel}
        </Link>
      </div>
    );
  }

  return children;
}
