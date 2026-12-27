import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, Send, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DEMO_MATCH_ID, chatApi } from "../services/api";

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

export default function ChatPage({ messages, setMessages }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    chatApi
      .list(DEMO_MATCH_ID)
      .then((res) => {
        if (active) setMessages(res.data.messages || []);
      })
      .catch(() => {
        if (active) setError("Could not load chat history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    setError("");
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      const res = await chatApi.send(DEMO_MATCH_ID, trimmed);
      const sent = res.data.message || res.data;
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setText("");
    } catch (err) {
      const status = err?.response?.status;
      const serverMsg = err?.response?.data?.error;
      const reason = err?.response?.data?.reason;
      if (status === 422) {
        setError(`Blocked by moderation (HTTP 422): ${reason || serverMsg}`);
      } else if (status === 429) {
        setError(`Rate limit hit (HTTP 429): ${serverMsg}`);
      } else {
        setError(serverMsg || "Could not send message.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Fan Chat</h1>
          <p className="page-subtitle">
            Real-time moderated match chat • Limit: 5 messages per 10 seconds per user.
          </p>
        </div>
        <span className="stat-pill" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ShieldCheck size={15} color="var(--green-bright)" />
          AI Moderation Active
        </span>
      </div>

      <section className="card chat-panel">
        <div className="chat-messages">
          {loading ? (
            <div className="loading-state">
              <div className="spinner" />
              <p>Loading fan chat...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state">
              <MessageSquare size={32} color="var(--text-muted)" style={{ marginBottom: 8 }} />
              <p>No chat messages yet. Kick off the conversation about the match!</p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = user && String(user.id) === String(m.user_id);
              const initial = (m.user || "F").slice(0, 1).toUpperCase();
              return (
                <div key={m.id} className={`chat-row${mine ? " mine" : ""}`}>
                  <div className="chat-avatar" aria-hidden="true">{initial}</div>
                  <div className={`chat-bubble${mine ? " mine" : ""}`}>
                    <div className="chat-meta">
                      <span className="chat-author">{m.user}</span>
                      <span>{formatTime(m.created_at || m.timestamp)}</span>
                    </div>
                    <div>{m.text || m.message}</div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: 10 }}>{error}</div>}

        {user ? (
          <div>
            <form className="chat-form" onSubmit={handleSend}>
              <input
                type="text"
                className="form-input"
                placeholder="React to the latest ball..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                disabled={sending}
              />
              <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
                <Send size={15} />
                {sending ? "Sending" : "Send"}
              </button>
            </form>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", color: "var(--text-muted)", marginTop: 6 }}>
              <span>Rate limit: 5 messages / 10 seconds • Abusive text returns HTTP 422</span>
              <span>{text.length}/500</span>
            </div>
          </div>
        ) : (
          <div className="alert alert-info" style={{ marginBottom: 0, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
            <span>Sign in to send messages in the live fan chat.</span>
            <Link to="/login" className="btn btn-primary btn-sm">Login</Link>
          </div>
        )}
      </section>
    </div>
  );
}
