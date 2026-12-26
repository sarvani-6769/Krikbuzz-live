"""Ball-by-ball commentary generation (LLM with deterministic grounded fallback)."""

import random
from services.ai_client import call_llm, is_llm_configured

FALLBACK_TEMPLATES = {
    "dot": [
        "Solid defensive shot by {batter}; {bowler} keeps it tight for no run.",
        "Good length from {bowler}, {batter} watches it carefully — dot ball.",
        "No run! {batter} taps it back to the fielder, neat bowling by {bowler}.",
    ],
    "1": [
        "{batter} works it into the gap for a quick single off {bowler}.",
        "Smart cricket by {batter}, rotating the strike with 1 run.",
        "Nudged into space off {bowler} — an easy single for {batter}.",
    ],
    "2": [
        "Well placed by {batter}! They push hard and collect 2 runs off {bowler}.",
        "Good running between the wickets — {batter} picks up a couple of runs.",
        "Crisp drive through the gap, {batter} takes 2 runs against {bowler}.",
    ],
    "3": [
        "Superb placement by {batter}! Cut off before the rope, 3 runs taken.",
        "Great hustle! {batter} and partner sprint back for 3 runs off {bowler}.",
    ],
    "4": [
        "FOUR! Cracking timing from {batter} — races across the turf for a boundary off {bowler}.",
        "FOUR! {batter} pierces the infield with surgical precision against {bowler}.",
        "FOUR! Full from {bowler} and punished brutally to the rope by {batter}.",
    ],
    "6": [
        "SIX! Massive strike from {batter}, launched cleanly over the boundary off {bowler}!",
        "SIX! Right out of the middle of the bat — {batter} sends {bowler} into the stands!",
        "SIX! Towering hit by {batter}! Maximum runs off that delivery from {bowler}.",
    ],
    "wicket": [
        "WICKET! {bowler} strikes and removes {batter} — huge breakthrough!",
        "OUT! {bowler} gets the edge of {batter}'s patience. Another wicket falls!",
        "GONE! Clinical bowling by {bowler} sends {batter} back to the pavilion!",
    ],
    "wide": [
        "Wide called! {bowler} drifts down the line and concedes {extra_runs} extra run(s).",
        "Too far outside the tramline from {bowler} — wide signalled, {extra_runs} extra(s).",
    ],
    "no-ball": [
        "No-ball! {bowler} oversteps; {total_runs} total run(s) added from the delivery.",
        "Free hit incoming — {bowler} bowls a no-ball and {total_runs} run(s) go on the board.",
    ],
}


def generate_fallback_commentary(ball_data: dict) -> str:
    """Generate deterministic commentary strictly grounded in the actual ball event."""
    ball_type = ball_data.get("ball_type", "dot")
    runs = int(ball_data.get("runs", 0))
    extra_runs = int(ball_data.get("extra_runs", 0))
    wickets = int(ball_data.get("wickets", 0))
    batter = ball_data.get("batter", "The batter")
    bowler = ball_data.get("bowler", "The bowler")
    total_runs = runs + extra_runs

    if wickets > 0 or ball_type == "wicket":
        key = "wicket"
    elif ball_type == "wide":
        key = "wide"
    elif ball_type == "no-ball":
        key = "no-ball"
    elif runs in (1, 2, 3, 4, 6):
        key = str(runs)
    else:
        key = "dot"

    # Deterministic choice seeded by seq so replay/tests stay consistent
    seq = int(ball_data.get("seq", 0))
    options = FALLBACK_TEMPLATES[key]
    template = options[seq % len(options)] if seq else random.choice(options)
    return template.format(
        batter=batter,
        bowler=bowler,
        runs=runs,
        extra_runs=extra_runs,
        total_runs=total_runs,
    )


def generate_ai_commentary(ball_data: dict) -> str | None:
    """
    Generate one crisp line of LLM commentary using ONLY actual ball facts.
    Returns None if LLM is not configured or fails.
    """
    if not is_llm_configured():
        return None

    system_prompt = (
        "You are a crisp cricket commentator. Write exactly ONE short, energetic sentence "
        "(max 22 words) describing ONLY the delivery facts provided. "
        "NEVER invent scores, totals, wickets, player career stats, or previous balls."
    )
    user_prompt = (
        f"Batter: {ball_data.get('batter')}\n"
        f"Bowler: {ball_data.get('bowler')}\n"
        f"Over: {ball_data.get('over_number')}, Ball: {ball_data.get('ball_number')}\n"
        f"Delivery type: {ball_data.get('ball_type')}\n"
        f"Runs off bat: {ball_data.get('runs')}\n"
        f"Extra runs: {ball_data.get('extra_runs')}\n"
        f"Wickets on this ball: {ball_data.get('wickets')}\n"
    )
    line = call_llm(system_prompt, user_prompt, max_tokens=60, temperature=0.5, timeout=4.0)
    if line:
        # Keep to one line cleanly
        line = " ".join(line.splitlines()).strip().strip('"')
        return line[:260]
    return None
