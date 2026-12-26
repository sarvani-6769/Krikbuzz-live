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

      <div className="prompt-chips">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip-btn"
            onClick={() => askQuestion(q)}
            disabled={loading}
          >
            {q}
          </button>
        ))}
      </div>

      <section className="card chat-panel">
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
  );
}
