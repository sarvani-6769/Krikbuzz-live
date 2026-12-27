import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bot,
  ChevronRight,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import BallChip from "../components/BallChip";
import { useAuth } from "../context/AuthContext";
import { matchApi } from "../services/api";

const CHAPTERS = [
  { id: "hero", num: "01", title: "Home" },
  { id: "live-matches", num: "02", title: "Live Matches" },
  { id: "features", num: "03", title: "Features" },
  { id: "how-it-works", num: "04", title: "How It Works" },
  { id: "about", num: "05", title: "Why Krikbuzz" },
];

const FEATURES = [
  {
    icon: Activity,
    tone: "green",
    title: "Live Scoreboard",
    desc: "Sub-second WebSocket scoreboard tracking runs, wickets, overs, legal vs illegal deliveries, CRR, and chases.",
  },
  {
    icon: Radio,
    tone: "blue",
    title: "Ball-by-Ball Commentary",
    desc: "Real-time delivery feed with instant deterministic fallback and optional LLM-enhanced commentary per ball.",
  },
  {
    icon: Target,
    tone: "amber",
    title: "Next Over Predictions",
    desc: "Pick 0–5, 6–10, or 11+ runs before each over begins. Automatic locking and scoring with zero duplicate entries.",
  },
  {
    icon: Trophy,
    tone: "green",
    title: "Leaderboard",
    desc: "Earn 10 points for an exact bucket, 3 for adjacent, and watch live fan rankings update after every completed over.",
  },
  {
    icon: MessageSquare,
    tone: "blue",
    title: "Fan Community Chat",
    desc: "Moderated real-time match chat with rate limiting (5 msgs / 10s) and AI policy screening blocking abuse with HTTP 422.",
  },
  {
    icon: Bot,
    tone: "purple",
    title: "AI Cricket Assistant",
    desc: "Ask Match AI questions grounded strictly in live MySQL records — never invents stats, scores, or player figures.",
  },
];

const STEPS = [
  {
    num: "01",
    icon: UserPlus,
    title: "Create an Account",
    desc: "Sign up in seconds as a fan with secure hashed passwords and JWT authentication.",
  },
  {
    num: "02",
    icon: Radio,
    title: "Follow Live Matches",
    desc: "Watch real-time scores and ball-by-ball commentary stream seamlessly with zero page refreshes.",
  },
  {
    num: "03",
    icon: Target,
    title: "Make Predictions",
    desc: "Forecast runs scored in the upcoming over before the first ball locks the prediction window.",
  },
  {
    num: "04",
    icon: Trophy,
    title: "Earn Points & Compete",
    desc: "Climb the live leaderboard, chat with fellow fans, and query Match AI anytime.",
  },
];

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function LandingPage({ liveMatch, balls, connectionState, loading, liveError }) {
  const { user } = useAuth();
  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState("");
  const [activeSection, setActiveSection] = useState("hero");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    matchApi
      .list()
      .then((res) => {
        if (!active) return;
        if (!Array.isArray(res.data?.matches)) {
          setMatchesError(
            "Invalid API response from /api/matches. Verify VITE_API_BASE_URL points to your deployed Flask backend."
          );
          setMatches([]);
          return;
        }
        setMatchesError("");
        setMatches(res.data.matches);
      })
      .catch((err) => {
        if (!active) return;
        setMatchesError(
          err?.response?.data?.error ||
            "Unable to load live matches from the backend API. Please verify the backend is live and VITE_API_BASE_URL is configured."
        );
      })
      .finally(() => {
        if (active) setMatchesLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Merge live WebSocket updates into the demo match preview card without refetching /api/matches every ball
  const displayMatches = matches.length
    ? matches.map((m) => (liveMatch && m.id === liveMatch.id ? liveMatch : m))
    : liveMatch
    ? [liveMatch]
    : [];

  useEffect(() => {
    const onScroll = () => {
      const pos = window.scrollY + 260;
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (el) {
          const top = el.offsetTop;
          if (pos >= top && pos < top + el.offsetHeight) {
            setActiveSection(ch.id);
            break;
          }
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = (id) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const dashboardPath = user?.role === "admin" ? "/admin/dashboard" : "/fan/dashboard";
  const latestBalls = (balls?.length ? balls : liveMatch?.recent_balls || []).slice(0, 6);
  const latestComment = latestBalls[0]?.commentary;

  return (
    <div className="landing-shell">
      {/* Floating Chapter Rail */}
      <nav className="chapter-rail" aria-label="Section navigation">
        {CHAPTERS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            className={`chapter-btn${activeSection === ch.id ? " active" : ""}`}
            onClick={() => scrollTo(ch.id)}
          >
            <span className="chapter-label">
              {ch.num} {ch.title}
            </span>
            <span className="chapter-dot" />
          </button>
        ))}
      </nav>

      {/* Glassmorphic Sticky Navbar */}
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link to="/" className="landing-brand" onClick={() => scrollTo("hero")}>
            <div className="landing-brand-frame">
              <div className="landing-brand-core">
                <Zap size={19} strokeWidth={2.5} />
              </div>
            </div>
            <div>
              <div className="landing-brand-word">
                <span>
                  Krikbuzz <span className="brand-accent">Live</span>
                </span>
                <span className="landing-brand-tag">Live</span>
              </div>
              <div className="landing-brand-sub">AI Match Centre</div>
            </div>
          </Link>

          <nav className="landing-nav-links" aria-label="Primary">
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("hero")}>
              Home
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("live-matches")}>
              Live Matches
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("features")}>
              Features
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("about")}>
              About
            </button>
          </nav>

          <div className="landing-nav-actions">
            {user ? (
              <Link to={dashboardPath} className="btn btn-primary btn-sm">
                <LayoutDashboard size={15} />
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Login
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Sign Up
                </Link>
              </>
            )}

            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="landing-drawer">
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("hero")}>
              Home
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("live-matches")}>
              Live Matches
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("features")}>
              Features
            </button>
            <button type="button" className="landing-nav-link" onClick={() => scrollTo("about")}>
              About
            </button>
            <div style={{ display: "flex", gap: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              {user ? (
                <Link to={dashboardPath} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-ghost btn-sm" style={{ flex: 1 }}>
                    Login
                  </Link>
                  <Link to="/signup" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* HERO SECTION */}
      <section id="hero" className="hero-section">
        <div className="hero-bg-image" aria-hidden="true" />
        <div className="hero-scrim" aria-hidden="true" />

        <div className="landing-container">
          <div className="hero-grid">
            <div>
              <div className="hero-eyebrow">
                <span className="pulse-dot" />
                <span>Real-Time Cricket • AI Insights • Live Predictions</span>
              </div>

              <h1 className="hero-headline">
                Every Ball. Every Moment.{" "}
                <span className="accent">Every Prediction.</span>
              </h1>

              <p className="hero-description">
                Experience cricket like never before with live scores, real-time commentary, fan
                predictions and AI-powered insights.
              </p>

              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: "13px 24px", fontSize: "0.95rem" }}
                  onClick={() => scrollTo("live-matches")}
                >
                  Explore Live Matches <ArrowRight size={17} />
                </button>
                <Link
                  to={user ? dashboardPath : "/signup"}
                  className="btn btn-ghost"
                  style={{ padding: "13px 24px", fontSize: "0.95rem", borderColor: "rgba(255,255,255,0.2)" }}
                >
                  {user ? "Go to Dashboard" : "Get Started"}
                </Link>
              </div>

              <div className="hero-metrics">
                <div>
                  <div className="hero-metric-val">2.5s</div>
                  <div className="hero-metric-lbl">Live Ball Stream</div>
                </div>
                <div>
                  <div className="hero-metric-val">&lt;1s</div>
                  <div className="hero-metric-lbl">WebSocket Delivery</div>
                </div>
                <div>
                  <div className="hero-metric-val">100%</div>
                  <div className="hero-metric-lbl">DB-Grounded AI</div>
                </div>
                <div>
                  <div className="hero-metric-val">24/7</div>
                  <div className="hero-metric-lbl">Always-Live Demo</div>
                </div>
              </div>
            </div>

            {/* Floating Live Scoreboard Card */}
            <div className="hero-glass-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <span className={`conn-pill ${connectionState}`}>
                  <span className="pulse-dot" />
                  {connectionState === "live"
                    ? "Live Match"
                    : connectionState === "offline"
                    ? "Disconnected"
                    : "Connecting"}
                </span>
                <span style={{ fontSize: "0.76rem", color: "#94a3b8" }}>
                  ID: <strong style={{ color: "#e2e8f0" }}>{liveMatch?.id || "demo"}</strong>
                </span>
              </div>

              {loading && !liveMatch ? (
                <div className="loading-state" style={{ padding: "30px 10px" }}>
                  <div className="spinner" />
                  <p>Connecting to live match stream...</p>
                </div>
              ) : liveMatch ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 18 }}>
                    <div>
                      <div style={{ fontSize: "0.78rem", color: "#4ade80", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Innings {liveMatch.current_innings} • {liveMatch.batting_team}
                      </div>
                      <div className="font-display" style={{ fontSize: "1.18rem", fontWeight: 700, marginTop: 2 }}>
                        {liveMatch.team_one} vs {liveMatch.team_two}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      padding: "16px 18px",
                      borderRadius: 14,
                      background: "rgba(6, 9, 19, 0.72)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <div className="font-display" style={{ fontSize: "2.65rem", fontWeight: 700, lineHeight: 1 }}>
                        {liveMatch.runs}/{liveMatch.wickets}
                      </div>
                      <div style={{ color: "#94a3b8", fontSize: "0.86rem", marginTop: 6 }}>
                        Overs <strong style={{ color: "#e2e8f0" }}>{liveMatch.overs}</strong> / {liveMatch.max_overs}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "0.74rem", color: "#94a3b8", textTransform: "uppercase" }}>CRR</div>
                      <div className="font-display" style={{ fontSize: "1.45rem", fontWeight: 700, color: "#4ade80" }}>
                        {Number(liveMatch.run_rate || 0).toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="recent-balls" style={{ marginBottom: 14 }}>
                    <span className="recent-label">Recent</span>
                    {latestBalls.length ? (
                      latestBalls.map((b) => <BallChip key={b.seq} outcome={b.outcome} />)
                    ) : (
                      <span style={{ fontSize: "0.8rem", color: "#64748b" }}>Awaiting delivery...</span>
                    )}
                  </div>

                  {latestComment && (
                    <div
                      style={{
                        fontSize: "0.84rem",
                        color: "#cbd5e1",
                        padding: "10px 12px",
                        borderRadius: 10,
                        background: "rgba(16,185,129,0.08)",
                        border: "1px solid rgba(16,185,129,0.22)",
                        marginBottom: 16,
                      }}
                    >
                      “{latestComment}”
                    </div>
                  )}

                  <Link
                    to={user ? (user.role === "admin" ? "/admin/simulator" : "/fan/scoreboard") : "/live"}
                    className="btn btn-primary"
                    style={{ width: "100%" }}
                  >
                    Watch Full Live Scoreboard <ChevronRight size={16} />
                  </Link>
                </>
              ) : (
                <div className="empty-state" style={{ padding: "24px 10px" }}>
                  <div className="alert alert-error" style={{ textAlign: "left", marginBottom: 0 }}>
                    {liveError || "Live match stream is currently unavailable."}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* LIVE MATCH PREVIEW SECTION */}
      <section id="live-matches" className="landing-section alt">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">
              <Radio size={13} /> Live Match Centre
            </span>
            <h2 className="section-title">Live Matches Happening Now</h2>
            <p className="section-subtitle">
              Real-time fixtures powered directly by our MySQL database and continuous ball simulator.
            </p>
          </div>

          {matchesError && <div className="alert alert-error">{matchesError}</div>}

          {matchesLoading && displayMatches.length === 0 ? (
            <div className="loading-state card">
              <div className="spinner" />
              <p>Loading live matches from backend...</p>
            </div>
          ) : displayMatches.length === 0 ? (
            <div className="empty-state card">
              {matchesError
                ? "Could not display matches until the backend API responds."
                : "No live matches available right now."}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 22 }}>
              {displayMatches.map((m) => (
                <article key={m.id} className="glass-feature-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                    <span className={`conn-pill ${m.status === "live" ? "live" : "connecting"}`}>
                      <span className="pulse-dot" />
                      {m.status}
                    </span>
                    <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      Match <strong>{m.id}</strong> • T20 ({m.max_overs} ov)
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
                    <div className="team-crest t1" style={{ width: 46, height: 46, borderRadius: 13, fontSize: "1rem" }}>
                      {initials(m.team_one)}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
                        {m.team_one} <span style={{ color: "#64748b", fontWeight: 500 }}>vs</span> {m.team_two}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#94a3b8", marginTop: 2 }}>
                        Innings {m.current_innings} • {m.batting_team} batting
                      </div>
                    </div>
                    <div className="team-crest t2" style={{ width: 46, height: 46, borderRadius: 13, fontSize: "1rem" }}>
                      {initials(m.team_two)}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "14px 16px",
                      borderRadius: 12,
                      background: "rgba(6, 9, 19, 0.7)",
                      border: "1px solid rgba(255,255,255,0.07)",
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <span className="font-display" style={{ fontSize: "1.95rem", fontWeight: 700, color: "#4ade80" }}>
                        {m.runs}/{m.wickets}
                      </span>
                      <span style={{ marginLeft: 10, color: "#cbd5e1", fontSize: "0.9rem" }}>
                        ({m.overs} overs)
                      </span>
                    </div>
                    <span className="stat-pill">
                      CRR <strong>{Number(m.run_rate || 0).toFixed(2)}</strong>
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <Link
                      to={user?.role === "admin" ? "/admin/simulator" : user ? "/fan/scoreboard" : "/live"}
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                    >
                      <Activity size={14} /> Open Scoreboard
                    </Link>
                    <Link
                      to={user?.role === "fan" ? "/fan/predictions" : "/signup"}
                      className="btn btn-ghost btn-sm"
                      style={{ flex: 1 }}
                    >
                      <Target size={14} /> Predict Over {m.next_predictable_over || "-"}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* FEATURES SECTION */}
      <section id="features" className="landing-section">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">
              <Sparkles size={13} /> Platform Features
            </span>
            <h2 className="section-title">Everything a Modern Cricket Fan Needs</h2>
            <p className="section-subtitle">
              Real-time streaming, interactive competitions, moderated chat, and factual AI insights in one unified centre.
            </p>
          </div>

          <div className="glass-feature-grid">
            {FEATURES.map(({ icon: Icon, tone, title, desc }) => (
              <div key={title} className="glass-feature-card">
                <div className={`feature-icon-box ${tone}`}>
                  <Icon size={22} />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="landing-section alt">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">
              <Zap size={13} /> How It Works
            </span>
            <h2 className="section-title">Start Playing in Four Simple Steps</h2>
            <p className="section-subtitle">
              From signup to topping the live leaderboard in under a minute.
            </p>
          </div>

          <div className="steps-grid">
            {STEPS.map(({ num, icon: Icon, title, desc }) => (
              <div key={num} className="step-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div className="step-num">{num}</div>
                  <Icon size={20} color="#4ade80" />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY KRIKBUZZ LIVE */}
      <section id="about" className="landing-section">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">
              <ShieldCheck size={13} /> Why Krikbuzz Live
            </span>
            <h2 className="section-title">Built for Speed, Accuracy &amp; Community</h2>
            <p className="section-subtitle">
              Engineered with strict backend integrity, role-based portals, and zero hallucinated statistics.
            </p>
          </div>

          <div className="why-grid" style={{ marginBottom: 56 }}>
            <div className="glass-feature-card">
              <div className="feature-icon-box green">
                <Zap size={22} />
              </div>
              <h3>Sub-Second Real-Time Updates &amp; Replay</h3>
              <p>
                Dual native WebSocket (<code>/ws</code>) and Socket.IO broadcasting guarantee ordered,
                duplicate-free delivery — even when you reconnect after losing signal.
              </p>
            </div>
            <div className="glass-feature-card">
              <div className="feature-icon-box purple">
                <Bot size={22} />
              </div>
              <h3>Grounded AI Commentary &amp; Match QA</h3>
              <p>
                Every commentary line and AI answer reads directly from live MySQL ball records. If a stat
                isn&apos;t stored, Match AI clearly says it is unavailable instead of inventing numbers.
              </p>
            </div>
            <div className="glass-feature-card">
              <div className="feature-icon-box blue">
                <MessageSquare size={22} />
              </div>
              <h3>Safe, Moderated Fan Interaction</h3>
              <p>
                Rate limiting (5 messages / 10s) and dedicated AI + policy moderation keep fan chat lively
                and abusive-free — blocking violations with HTTP 422 before broadcasting.
              </p>
            </div>
            <div className="glass-feature-card">
              <div className="feature-icon-box amber">
                <ShieldCheck size={22} />
              </div>
              <h3>Separate Fan &amp; Admin Portals</h3>
              <p>
                JWT auth with server-side RBAC routes fans to <code>/fan/dashboard</code> and admins to{" "}
                <code>/admin/dashboard</code> with full simulator, match, user, and moderation tools.
              </p>
            </div>
          </div>

          <div className="cta-banner">
            <h2 className="section-title" style={{ marginBottom: 12 }}>
              Ready for the Next Over?
            </h2>
            <p className="section-subtitle" style={{ maxWidth: 520, margin: "0 auto 26px" }}>
              Join Krikbuzz Live to follow live scores, make winning predictions, and chat with cricket fans in real time.
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: 14, flexWrap: "wrap" }}>
              <Link to={user ? dashboardPath : "/signup"} className="btn btn-primary" style={{ padding: "12px 24px" }}>
                {user ? "Open My Dashboard" : "Create Free Fan Account"} <ArrowRight size={16} />
              </Link>
              {!user && (
                <Link to="/login" className="btn btn-ghost" style={{ padding: "12px 24px" }}>
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="landing-footer">
        <div className="landing-container">
          <div className="footer-grid">
            <div>
              <Link to="/" className="landing-brand" style={{ marginBottom: 14 }}>
                <div className="landing-brand-frame">
                  <div className="landing-brand-core">
                    <Zap size={18} strokeWidth={2.5} />
                  </div>
                </div>
                <div>
                  <div className="landing-brand-word">
                    Krikbuzz <span className="brand-accent">Live</span>
                  </div>
                  <div className="landing-brand-sub">AI Match Centre</div>
                </div>
              </Link>
              <p style={{ color: "#94a3b8", fontSize: "0.88rem", lineHeight: 1.65, maxWidth: 320, margin: "12px 0 0" }}>
                A real-time full-stack cricket match centre delivering live scores, ball-by-ball commentary,
                over predictions, moderated chat, and grounded Match AI.
              </p>
            </div>

            <div>
              <h4 className="footer-heading">Navigation</h4>
              <ul className="footer-links">
                <li><button type="button" onClick={() => scrollTo("hero")}>Home</button></li>
                <li><button type="button" onClick={() => scrollTo("live-matches")}>Live Matches</button></li>
                <li><button type="button" onClick={() => scrollTo("features")}>Features</button></li>
                <li><button type="button" onClick={() => scrollTo("about")}>About</button></li>
              </ul>
            </div>

            <div>
              <h4 className="footer-heading">Features</h4>
              <ul className="footer-links">
                <li><Link to="/live">Live Scoreboard</Link></li>
                <li><Link to="/leaderboard">Leaderboard</Link></li>
                <li><Link to="/ask">AI Cricket Assistant</Link></li>
                <li><Link to="/signup">Next Over Predictions</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="footer-heading">Access &amp; Contact</h4>
              <ul className="footer-links">
                <li><Link to="/login">Login (Fan &amp; Admin)</Link></li>
                <li><Link to="/signup">Fan Sign Up</Link></li>
                <li style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Mail size={14} /> support@krikbuzz.live
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} Krikbuzz Live. Built for real-time cricket fans.</span>
            <span>Demo Match ID: <strong>demo</strong> • Powered by Flask, MySQL &amp; Socket.IO</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
