"""Grounded 'Ask the Match' QA service strictly bound to actual DB match data."""

import json
import re
from services.ai_client import call_llm, is_llm_configured

UNAVAILABLE_MSG = (
    "That information is unavailable in the stored match data. "
    "I can only answer using live scores, wickets, overs, run rate, player stats, "
    "boundaries, extras, and ball-by-ball records saved in the database."
)


def _find_player_mention(question_lower: str, snapshot: dict) -> tuple[str | None, dict | None, dict | None]:
    """Match a batter or bowler name mentioned in the question."""
    batters = {}
    bowlers = {}
    for inn_key in ("1", "2"):
        inn = snapshot["innings_summary"].get(inn_key, {})
        for b in inn.get("batters", []):
            batters[b["name"].lower()] = b
        for bw in inn.get("bowlers", []):
            bowlers[bw["name"].lower()] = bw

    all_names = set(batters.keys()) | set(bowlers.keys())
    for full_name in all_names:
        last_name = full_name.split()[-1]
        if full_name in question_lower or (len(last_name) >= 4 and re.search(rf"\b{re.escape(last_name)}\b", question_lower)):
            return (
                (batters.get(full_name) or bowlers.get(full_name))["name"],
                batters.get(full_name),
                bowlers.get(full_name),
            )
    return None, None, None


def _all_batters_combined(snapshot: dict) -> list[dict]:
    combined: dict[str, dict] = {}
    for inn_key in ("1", "2"):
        inn = snapshot["innings_summary"].get(inn_key, {})
        for b in inn.get("batters", []):
            if b["name"] not in combined or b["runs"] > combined[b["name"]]["runs"]:
                combined[b["name"]] = b
    res = list(combined.values())
    res.sort(key=lambda x: (-x["runs"], x["balls"], x["name"]))
    return res


def _all_bowlers_combined(snapshot: dict) -> list[dict]:
    combined: dict[str, dict] = {}
    for inn_key in ("1", "2"):
        inn = snapshot["innings_summary"].get(inn_key, {})
        for bw in inn.get("bowlers", []):
            if bw["name"] not in combined or bw["wickets"] > combined[bw["name"]]["wickets"]:
                combined[bw["name"]] = bw
    res = list(combined.values())
    res.sort(key=lambda x: (-x["wickets"], x["economy"], x["name"]))
    return res


def _deterministic_answer(question: str, snapshot: dict) -> str:
    q = question.lower().strip()

    # Check explicitly out-of-scope topics first so we never hallucinate
    out_of_scope_terms = (
        "weather", "rain", "temperature", "humidity", "pitch", "stadium", "venue",
        "city", "attendance", "crowd", "umpire", "referee", "toss", "coach",
        "salary", "age", "birthday", "married", "career", "world cup", "ranking",
        "headline", "broadcast", "channel", "ticket", "captain", "jersey",
        "speed", "km/h", "mph", "wagon wheel", "hawkeye", "drs", "review",
        "virat", "kohli", "babar", "stokes", "warner", "smith", "williamson",
        "president", "prime minister", "stock", "bitcoin", "recipe",
    )
    if any(term in q for term in out_of_scope_terms):
        # Allow player name match if the player is actually playing in the stored DB
        name, _, _ = _find_player_mention(q, snapshot)
        if not name or any(
            t in q for t in ("career", "age", "salary", "birthday", "married", "weather", "toss", "stadium", "venue", "umpire", "pitch", "world cup")
        ):
            return UNAVAILABLE_MSG

    total_balls = snapshot["innings_summary"]["1"]["legal_balls"] + snapshot["innings_summary"]["2"]["legal_balls"]
    any_ball = total_balls > 0 or len(snapshot.get("recent_balls", [])) > 0

    if not any_ball:
        if any(k in q for k in ("team", "playing", "who is playing", "match")):
            return f"The match is between {snapshot['team_one']} and {snapshot['team_two']}. No balls have been bowled yet."
        return "No deliveries have been recorded in this match yet, so that statistic is not available yet."

    # Specific over number query: e.g. "over 3", "3rd over", "runs in over 2"
    over_match = re.search(r"\bover\s+(\d+)\b", q)
    if not over_match:
        over_match = re.search(r"\b(\d+)(?:st|nd|rd|th)\s+over\b", q)
    if over_match:
        target_over = int(over_match.group(1))
        for ov in snapshot.get("over_totals", []):
            if ov["over"] == target_over:
                balls_str = ", ".join(ov["balls"])
                return (
                    f"In over {target_over} of innings {snapshot['current_innings']}, "
                    f"{snapshot['batting_team']} scored {ov['runs']} run(s) and lost {ov['wickets']} wicket(s) "
                    f"({balls_str})."
                )
        return f"Over {target_over} has no recorded deliveries in the current innings yet, so that data is unavailable."

    # Previous / last over runs
    if any(k in q for k in ("previous over", "last over", "earlier over", "prior over")):
        prev = snapshot.get("previous_over")
        if prev:
            balls_str = ", ".join(prev["balls"])
            return (
                f"In the previous over (over {prev['over']}), {snapshot['batting_team']} scored "
                f"{prev['runs']} run(s) with {prev['wickets']} wicket(s) ({balls_str})."
            )
        return "No completed previous over is available yet in the current innings."

    # Top scorer / highest run scorer
    if any(k in q for k in ("top scorer", "highest scorer", "leading scorer", "most runs", "best batter", "best batsman", "top batter", "top batsman")):
        batters = snapshot.get("batters") or _all_batters_combined(snapshot)
        if not batters:
            return "No batting statistics are available yet."
        top = batters[0]
        return (
            f"{top['name']} is the top scorer with {top['runs']} run(s) off {top['balls']} ball(s) "
            f"({top['fours']} four(s), {top['sixes']} six(es), SR {top['strike_rate']})."
        )

    # Top wicket taker / best bowler
    if any(k in q for k in ("top bowler", "best bowler", "most wickets", "wicket taker", "leading bowler", "highest wickets")):
        bowlers = snapshot.get("bowlers") or _all_bowlers_combined(snapshot)
        if not bowlers:
            return "No bowling statistics are available yet."
        top = bowlers[0]
        return (
            f"{top['name']} leads the bowling with {top['wickets']} wicket(s), conceding "
            f"{top['runs']} run(s) in {top['overs']} over(s) (economy {top['economy']})."
        )

    # Specific player lookup
    pname, pbat, pbowl = _find_player_mention(q, snapshot)
    if pname:
        parts = []
        if pbat:
            status = "out" if pbat["out"] else "not out"
            parts.append(
                f"{pbat['runs']} run(s) off {pbat['balls']} ball(s) ({status}, "
                f"{pbat['fours']} fours, {pbat['sixes']} sixes, SR {pbat['strike_rate']})"
            )
        if pbowl:
            parts.append(
                f"bowling: {pbowl['wickets']} wicket(s) for {pbowl['runs']} run(s) "
                f"in {pbowl['overs']} over(s) (economy {pbowl['economy']})"
            )
        return f"Stored stats for {pname}: " + "; ".join(parts) + "."

    # Current score
    if any(k in q for k in ("current score", "what is the score", "score right now", "live score", "total score", "total runs", "how many runs", "score?") ) or q in ("score", "runs"):
        target_part = ""
        if snapshot.get("target") is not None:
            target_part = f" Target: {snapshot['target']} (need {snapshot['runs_needed']} more from {snapshot['balls_remaining']} legal balls)."
        return (
            f"Current score (Innings {snapshot['current_innings']}): "
            f"{snapshot['batting_team']} are {snapshot['runs']}/{snapshot['wickets']} "
            f"in {snapshot['overs']} overs (run rate {snapshot['run_rate']}).{target_part}"
        )

    # Wickets
    if any(k in q for k in ("wicket", "how many out", "lost")):
        return (
            f"{snapshot['batting_team']} have lost {snapshot['wickets']} wicket(s) "
            f"in Innings {snapshot['current_innings']} ({snapshot['runs']}/{snapshot['wickets']} in {snapshot['overs']} overs)."
        )

    # Run rate / required run rate
    if "required" in q and "rate" in q:
        if snapshot.get("target") is not None:
            return (
                f"The required run rate is {snapshot['required_run_rate']} "
                f"({snapshot['runs_needed']} run(s) needed from {snapshot['balls_remaining']} legal ball(s))."
            )
        return "Required run rate is unavailable during the first innings because no target has been set yet."

    if any(k in q for k in ("run rate", "crr", "scoring rate")):
        return (
            f"The current run rate for {snapshot['batting_team']} is {snapshot['run_rate']} "
            f"runs per over ({snapshot['runs']} runs in {snapshot['overs']} overs)."
        )

    # Target / chase
    if any(k in q for k in ("target", "need to win", "chase")):
        if snapshot.get("target") is not None:
            return (
                f"The target is {snapshot['target']}. {snapshot['batting_team']} need "
                f"{snapshot['runs_needed']} more run(s) from {snapshot['balls_remaining']} legal ball(s) "
                f"(RRR {snapshot['required_run_rate']})."
            )
        return "No target has been set yet because the match is still in the first innings."

    # Overs
    if any(k in q for k in ("over", "balls left", "balls remaining", "how many balls")):
        return (
            f"Current innings overs: {snapshot['overs']} ({snapshot['legal_balls']} legal balls bowled, "
            f"{snapshot['balls_remaining']} legal balls remaining)."
        )

    # Boundaries
    if any(k in q for k in ("four", "six", "boundar")):
        return (
            f"In Innings {snapshot['current_innings']}, {snapshot['batting_team']} have hit "
            f"{snapshot['fours']} four(s) and {snapshot['sixes']} six(es)."
        )

    # Extras
    if any(k in q for k in ("extra", "wide", "no-ball", "no ball")):
        return (
            f"In Innings {snapshot['current_innings']}, there have been {snapshot['extras']} extra run(s) "
            f"({snapshot['wides']} wide(s) and {snapshot['no_balls']} no-ball(s))."
        )

    # Last ball
    if any(k in q for k in ("last ball", "latest ball", "recent ball", "previous ball")):
        recent = snapshot.get("recent_balls", [])
        if recent:
            b = recent[0]
            return (
                f"Latest delivery (seq {b['seq']}, over {b['over']}.{b['ball']}): "
                f"{b['bowler']} to {b['batter']} — {b['commentary']}"
            )
        return "No deliveries recorded yet."

    # Teams / innings / status
    if any(k in q for k in ("batting", "bowling", "team", "innings", "playing", "status", "winning", "result")):
        if snapshot.get("result"):
            return f"Match status: {snapshot['status']}. {snapshot['result']}."
        return (
            f"{snapshot['team_one']} vs {snapshot['team_two']} — Innings {snapshot['current_innings']} ({snapshot['status']}). "
            f"{snapshot['batting_team']} are batting at {snapshot['runs']}/{snapshot['wickets']} ({snapshot['overs']} overs), "
            f"{snapshot['bowling_team']} are bowling."
        )

    return UNAVAILABLE_MSG


def answer_match_question(question: str, snapshot: dict) -> tuple[str, str]:
    """
    Answer a fan's question using ONLY actual database match data.
    Returns (answer, source).
    """
    if is_llm_configured():
        # Build compact, strictly factual JSON payload
        context = {
            "match_id": snapshot["id"],
            "team_one": snapshot["team_one"],
            "team_two": snapshot["team_two"],
            "status": snapshot["status"],
            "current_innings": snapshot["current_innings"],
            "batting_team": snapshot["batting_team"],
            "bowling_team": snapshot["bowling_team"],
            "score": f"{snapshot['runs']}/{snapshot['wickets']}",
            "overs": snapshot["overs"],
            "legal_balls": snapshot["legal_balls"],
            "run_rate": snapshot["run_rate"],
            "extras": snapshot["extras"],
            "wides": snapshot["wides"],
            "no_balls": snapshot["no_balls"],
            "fours": snapshot["fours"],
            "sixes": snapshot["sixes"],
            "target": snapshot["target"],
            "runs_needed": snapshot["runs_needed"],
            "balls_remaining": snapshot["balls_remaining"],
            "required_run_rate": snapshot["required_run_rate"],
            "result": snapshot["result"],
            "previous_over": snapshot["previous_over"],
            "batters": snapshot["batters"][:8],
            "bowlers": snapshot["bowlers"][:8],
            "over_totals": snapshot["over_totals"][-10:],
            "recent_balls": [
                {
                    "seq": b["seq"],
                    "over": f"{b['over']}.{b['ball']}",
                    "batter": b["batter"],
                    "bowler": b["bowler"],
                    "outcome": b["outcome"],
                    "total_runs": b["total_runs"],
                    "wickets": b["wickets"],
                    "ball_type": b["ball_type"],
                }
                for b in snapshot.get("recent_balls", [])[:8]
            ],
        }
        system_prompt = (
            "You are the Krikbuzz Live Match AI assistant. Answer the user's question "
            "using ONLY the exact JSON match data provided below. "
            "STRICT RULES:\n"
            "1. NEVER invent, guess, or extrapolate any statistics, players, scores, wickets, venues, weather, toss, or career records.\n"
            "2. If the provided JSON does not contain enough information to answer the question, reply clearly: "
            "'That information is unavailable in the stored match data.'\n"
            "3. Keep answers concise, accurate, and directly citing exact numbers from the JSON."
        )
        user_prompt = (
            f"MATCH DATA (JSON):\n{json.dumps(context)}\n\n"
            f"USER QUESTION: {question}"
        )
        llm_answer = call_llm(system_prompt, user_prompt, max_tokens=180, temperature=0.0, timeout=10.0)
        if llm_answer:
            return llm_answer, "llm"

    return _deterministic_answer(question, snapshot), "grounded-db"
