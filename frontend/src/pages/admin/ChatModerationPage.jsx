import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { adminApi } from "../../services/api";

export default function ChatModerationPage() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sample, setSample] = useState("");
  const [testResult, setTestResult] = useState(null);

  const loadChat = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listChat();
      setMessages(res.data.messages || []);
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load chat logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChat();
  }, []);

  const handleDelete = async (id) => {
    setError("");
    try {
      await adminApi.deleteChat(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setError(err?.response?.data?.error || "Could not delete message.");
    }
  };

  const handleTest = async (e) => {
    e.preventDefault();
    setTestResult(null);
    if (!sample.trim()) return;
    try {
      const res = await adminApi.testModeration(sample.trim());
      setTestResult(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || "Moderation test failed.");
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Chat Moderation</h1>
          <p className="page-subtitle">Test the moderation engine and remove inappropriate fan chat messages live.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={loadChat}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="card" style={{ marginBottom: 20 }}>
        <h2 className="card-title">
          <ShieldCheck size={18} color="var(--green-bright)" /> Moderation Sandbox
        </h2>
        <form onSubmit={handleTest} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="form-input"
            style={{ flex: 1, minWidth: 240 }}
            placeholder="Enter a sample message to test moderation..."
            value={sample}
            onChange={(e) => setSample(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">Check Message</button>
        </form>
        {testResult && (
          <div className={`alert ${testResult.allowed ? "alert-success" : "alert-error"}`} style={{ marginTop: 12, marginBottom: 0 }}>
            <strong>{testResult.allowed ? "ALLOWED" : "BLOCKED (HTTP 422)"}</strong> — {testResult.reason}{" "}
            <span style={{ opacity: 0.8 }}>({testResult.provider})</span>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Stored Fan Messages ({messages.length})</h2>
        {loading ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading messages...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-state">No chat messages have been posted yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Match</th>
                  <th>User</th>
                  <th>Message</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {messages.map((m) => (
                  <tr key={m.id}>
                    <td>#{m.id}</td>
                    <td>{m.match_id}</td>
                    <td>
                      <strong>{m.user}</strong>{" "}
                      <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>{m.user_email}</span>
                    </td>
                    <td style={{ whiteSpace: "normal", maxWidth: 420 }}>{m.text}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(m.id)}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </td>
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
