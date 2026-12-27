import { useEffect, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { adminApi } from "../../services/api";

export default function UserManagementPage() {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listUsers();
      setUsers(res.data.users || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const toggleRole = async (u) => {
    const nextRole = u.role === "admin" ? "fan" : "admin";
    setError("");
    setMessage("");
    try {
      await adminApi.updateUserRole(u.id, nextRole);
      setMessage(`Updated ${u.email} role to '${nextRole}'.`);
      await loadUsers();
    } catch (err) {
      setError(err?.response?.data?.error || "Could not update user role.");
    }
  };

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.role.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">View registered fans and admins, activity counts, and manage roles securely.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="form-input"
            style={{ width: 220, padding: "7px 12px" }}
            placeholder="Search name, email, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadUsers}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <section className="card">
        <h2 className="card-title">
          <Users size={18} color="var(--amber)" /> Accounts ({filtered.length})
        </h2>
        {loading ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading users...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">No users match your search.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th className="num">Predictions</th>
                  <th className="num">Chats</th>
                  <th className="num">Points</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isSelf = String(u.id) === String(currentAdmin?.id);
                  return (
                    <tr key={u.id}>
                      <td>#{u.id}</td>
                      <td><strong>{u.name}</strong> {isSelf && <span className="role-badge">You</span>}</td>
                      <td>{u.email}</td>
                      <td><span className={`role-badge ${u.role}`}>{u.role}</span></td>
                      <td className="num">{u.predictions_count}</td>
                      <td className="num">{u.chat_count}</td>
                      <td className="num">{u.total_points}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={isSelf}
                          title={isSelf ? "You cannot demote yourself" : ""}
                          onClick={() => toggleRole(u)}
                        >
                          {u.role === "admin" ? "Set Fan" : "Promote Admin"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
