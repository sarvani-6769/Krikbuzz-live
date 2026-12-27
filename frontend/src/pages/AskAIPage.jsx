import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { DEMO_MATCH_ID, aiApi } from "../services/api";

const SAMPLE_QUESTIONS = [
  "Who is the top scorer?",
  "What is the current score?",
  "How many wickets have fallen?",
  "What is the current run rate?",
  "How many runs were scored in the previous over?",
  "Who is the top bowler?",
];

export default function AskAIPage({ match }) {
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "ai",
      text: "Ask me anything about the ongoing match! Every answer is grounded strictly in live match data stored in the database — I never invent statistics.",
      source: "system",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const askQuestion = async (rawQ) => {
    const q = (rawQ ?? question).trim();
    if (!q || loading) return;

    const userMsg = { id: `u-${Date.now()}`, role: "user", text: q };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const res = await aiApi.ask(DEMO_MATCH_ID, q);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "ai",
          text: res.data.answer,
          source: res.data.source || "grounded-db",
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "ai",
          text: err?.response?.data?.error || "Unable to get an answer right now.",
          source: "error",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ask the Match AI</h1>
          <p className="page-subtitle">
            Strictly factual answers based only on stored database records for Match{" "}
            <strong>{match?.id || DEMO_MATCH_ID}</strong>.
          </p>
        </div>
        <span className="stat-pill" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Sparkles size={15} color="var(--blue)" />
          Zero Hallucination Mode
        </span>
      </div>

      <div className="ai-grid">
        <aside className="card accent-top-cyan">
          <h2 className="card-title" style={{ marginBottom: 10 }}>
            <Sparkles size={17} color="var(--cyan-bright)" />
            Live DB Context
          </h2>
          <p style={{ fontSize: "0.79rem", color: "var(--text-muted)", margin: "0 0 12px" }}>
            Answers read strictly from these live database stats — zero hallucinations.
          </p>

          {match ? (
            <div style={{ marginBottom: 16 }}>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Match</span>
                <strong>{match.id}</strong>
              </div>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Score</span>
                <strong style={{ color: "var(--green-bright)" }}>
                  {match.runs}/{match.wickets} ({match.overs})
                </strong>
              </div>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Run Rate</span>
                <strong style={{ color: "var(--cyan-bright)" }}>
                  {Number(match.run_rate || 0).toFixed(2)}
                </strong>
              </div>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Top Batter</span>
                <strong>
                  {match.batters?.[0]
                    ? `${match.batters[0].name} (${match.batters[0].runs})`
                    : "—"}
                </strong>
              </div>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Top Bowler</span>
                <strong>
                  {match.bowlers?.[0]
                    ? `${match.bowlers[0].name} (${match.bowlers[0].wickets}w)`
                    : "—"}
                </strong>
              </div>
              <div className="ai-context-stat">
                <span style={{ color: "var(--text-muted)" }}>Prev Over</span>
                <strong>
                  {match.previous_over ? `${match.previous_over.runs} runs` : "—"}
                </strong>
              </div>
            </div>
          ) : (
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Waiting for live match data...</p>
          )}

          <div style={{ fontSize: "0.73rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 8 }}>
            Quick Prompts
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="chip-btn"
                style={{ textAlign: "left", borderRadius: 10 }}
                onClick={() => askQuestion(q)}
                disabled={loading}
              >
                {q}
              </button>
            ))}
          </div>
        </aside>

        <section className="card chat-panel accent-top-green">
          <div className="chat-messages">
            {messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.role === "user" ? "mine" : "ai"}`}>
                <div className="chat-meta">
                  <span className="chat-author" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    {m.role === "ai" && <Bot size={13} />}
                    {m.role === "user" ? "You" : "Krikbuzz Match AI"}
                  </span>
                  {m.source && m.source !== "system" && <span>{m.source}</span>}
                </div>
                <div>{m.text}</div>
              </div>
            ))}
            {loading && (
              <div className="chat-bubble ai">
                <div className="chat-meta">
                  <span className="chat-author">Krikbuzz Match AI</span>
                </div>
                <div style={{ color: "var(--text-muted)" }}>Checking stored match data...</div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion();
            }}
          >
            <input
              type="text"
              className="form-input"
              placeholder="Ask e.g. 'Who is the top scorer?' or 'What is the current run rate?'"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={400}
              disabled={loading}
            />
            <button type="submit" className="btn btn-primary" disabled={loading || !question.trim()}>
              <Send size={15} />
              Ask
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
