import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import BallChip from "../../components/BallChip";

const FILTERS = [
  { key: "all", label: "All Balls" },
  { key: "boundaries", label: "4s & 6s" },
  { key: "wickets", label: "Wickets" },
  { key: "extras", label: "Extras" },
];

export default function CommentaryPage({ match, balls, loading }) {
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    const list = balls || [];
    if (filter === "boundaries") return list.filter((b) => b.runs === 4 || b.runs === 6);
    if (filter === "wickets") return list.filter((b) => b.wickets > 0);
    if (filter === "extras") return list.filter((b) => b.extra_runs > 0);
    return list;
  }, [balls, filter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ball-by-Ball Commentary</h1>
          <p className="page-subtitle">
            {match ? (
              <>
                {match.team_one} vs {match.team_two} •{" "}
                <strong>{match.runs}/{match.wickets} ({match.overs} ov)</strong>
              </>
            ) : (
              "Live delivery stream updated automatically."
            )}
          </p>
        </div>

        <div className="prompt-chips" style={{ marginBottom: 0 }}>
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className="chip-btn"
              style={
                filter === f.key
                  ? { borderColor: "var(--green-bright)", background: "var(--green-soft)", color: "#fff" }
                  : undefined
              }
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <section className="card">
        <div className="card-title">
          <Activity size={18} color="var(--green-bright)" />
          Showing {filtered.length} deliveries
        </div>

        {loading && !balls?.length ? (
          <div className="loading-state">
            <div className="spinner" />
            <p>Loading commentary stream...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">No deliveries match this filter yet.</div>
        ) : (
          <div className="commentary-list" style={{ maxHeight: "none" }}>
            {filtered.map((ball, idx) => (
              <article key={ball.seq} className={`commentary-item${idx === 0 && filter === "all" ? " latest" : ""}`}>
                <div className="comm-over">
                  {ball.over}.{ball.ball}
                </div>
                <BallChip outcome={ball.outcome} />
                <div>
                  <div className="comm-text">{ball.commentary}</div>
                  <div className="comm-meta">
                    {ball.bowler} to {ball.batter} • {ball.total_runs} run(s)
                    {ball.extra_runs > 0 ? ` (${ball.ball_type})` : ""}
                    {ball.wickets > 0 ? " • WICKET" : ""} • Seq #{ball.seq}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
