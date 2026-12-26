"""Single source of truth for computing cricket match state, scoreboards, and stats from DB."""

from collections import defaultdict
from sqlalchemy import select
from models import Ball, Match


def format_overs(legal_balls: int) -> str:
    return f"{legal_balls // 6}.{legal_balls % 6}"


def compute_innings_summary(balls: list[Ball], batting_team: str, bowling_team: str) -> dict:
    total_runs = 0
    wickets = 0
    legal_balls = 0
    extras = 0
    wides = 0
    no_balls = 0
    fours = 0
    sixes = 0
    over_totals: dict[int, dict] = {}
    batter_stats: dict[str, dict] = {}
    bowler_stats: dict[str, dict] = {}
    max_over_started = 0

    for b in balls:
        ball_total = int(b.runs) + int(b.extra_runs)
        total_runs += ball_total
        extras += int(b.extra_runs)
        wickets += int(b.wickets)
        if b.is_legal:
            legal_balls += 1
        if b.ball_type == "wide":
            wides += 1
        elif b.ball_type == "no-ball":
            no_balls += 1
        if b.runs == 4:
            fours += 1
        elif b.runs == 6:
            sixes += 1

        if b.over_number > max_over_started:
            max_over_started = b.over_number

        ov = over_totals.setdefault(
            b.over_number,
            {"over": b.over_number, "runs": 0, "wickets": 0, "legal_balls": 0, "balls": []},
        )
        ov["runs"] += ball_total
        ov["wickets"] += int(b.wickets)
        if b.is_legal:
            ov["legal_balls"] += 1
        ov["balls"].append(b.to_dict()["outcome"])

        bat = batter_stats.setdefault(
            b.batter,
            {"name": b.batter, "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "out": False},
        )
        bat["runs"] += int(b.runs)
        # Wide does not count as a ball faced by the batter
        if b.ball_type != "wide":
            bat["balls"] += 1
        if b.runs == 4:
            bat["fours"] += 1
        elif b.runs == 6:
            bat["sixes"] += 1
        if b.wickets > 0:
            bat["out"] = True

        bowl = bowler_stats.setdefault(
            b.bowler,
            {"name": b.bowler, "legal_balls": 0, "runs": 0, "wickets": 0},
        )
        bowl["runs"] += ball_total
        if b.is_legal:
            bowl["legal_balls"] += 1
        bowl["wickets"] += int(b.wickets)

    crr = round(total_runs / (legal_balls / 6.0), 2) if legal_balls > 0 else 0.0
    completed_overs = legal_balls // 6
    balls_in_over = legal_balls % 6

    batters = []
    for st in batter_stats.values():
        sr = round((st["runs"] / st["balls"]) * 100, 1) if st["balls"] > 0 else 0.0
        batters.append({**st, "strike_rate": sr})
    batters.sort(key=lambda x: (-x["runs"], x["balls"], x["name"]))

    bowlers = []
    for st in bowler_stats.values():
        econ = round(st["runs"] / (st["legal_balls"] / 6.0), 2) if st["legal_balls"] > 0 else 0.0
        bowlers.append({**st, "overs": format_overs(st["legal_balls"]), "economy": econ})
    bowlers.sort(key=lambda x: (-x["wickets"], x["economy"], x["name"]))

    over_list = [over_totals[k] for k in sorted(over_totals.keys())]

    return {
        "batting_team": batting_team,
        "bowling_team": bowling_team,
        "runs": total_runs,
        "wickets": wickets,
        "legal_balls": legal_balls,
        "overs": format_overs(legal_balls),
        "completed_overs": completed_overs,
        "balls_in_current_over": balls_in_over,
        "max_over_started": max_over_started,
        "run_rate": crr,
        "extras": extras,
        "wides": wides,
        "no_balls": no_balls,
        "fours": fours,
        "sixes": sixes,
        "batters": batters,
        "bowlers": bowlers,
        "over_totals": over_list,
    }


def get_match_snapshot(session, match: Match, recent_limit: int = 12) -> dict:
    """Build complete match snapshot + live scoreboard from persisted balls."""
    balls = session.execute(
        select(Ball)
        .where(Ball.match_id == match.id, Ball.cycle_number == match.cycle_number)
        .order_by(Ball.seq.asc())
    ).scalars().all()

    by_innings: dict[int, list[Ball]] = defaultdict(list)
    for b in balls:
        by_innings[b.innings].append(b)

    inn1 = compute_innings_summary(by_innings[1], match.team_one, match.team_two)
    inn2 = compute_innings_summary(by_innings[2], match.team_two, match.team_one)

    current_inn_num = 2 if match.current_innings == 2 else 1
    current_inn = inn2 if current_inn_num == 2 else inn1

    target = inn1["runs"] + 1 if current_inn_num == 2 else None
    runs_needed = max(0, target - inn2["runs"]) if target is not None else None
    balls_remaining = max(0, (match.max_overs * 6) - current_inn["legal_balls"])
    required_run_rate = (
        round(runs_needed / (balls_remaining / 6.0), 2)
        if target is not None and balls_remaining > 0
        else 0.0
    )

    result_text = None
    if match.status == "completed" or current_inn_num == 2:
        if target is not None and inn2["runs"] >= target:
            wkts_left = max(0, 10 - inn2["wickets"])
            result_text = f"{match.team_two} won by {wkts_left} wickets"
        elif match.status == "completed":
            if inn1["runs"] > inn2["runs"]:
                result_text = f"{match.team_one} won by {inn1['runs'] - inn2['runs']} runs"
            elif inn2["runs"] > inn1["runs"]:
                result_text = f"{match.team_two} won by {10 - inn2['wickets']} wickets"
            else:
                result_text = "Match tied"

    # Over status for predictions
    max_over_started = current_inn["max_over_started"]
    # If currently between overs (completed_overs == max_over_started), the very next over hasn't started yet
    next_predictable_over = max_over_started + 1
    if next_predictable_over > match.max_overs:
        next_predictable_over = None

    last_seq_row = session.execute(
        select(Ball.seq).where(Ball.match_id == match.id).order_by(Ball.seq.desc()).limit(1)
    ).scalar_one_or_none()
    last_seq = int(last_seq_row or 0)

    recent_balls = [b.to_dict() for b in balls[-recent_limit:]][::-1]
    this_over_balls = [
        b.to_dict()
        for b in by_innings[current_inn_num]
        if b.over_number == (current_inn["completed_overs"] + 1 if current_inn["balls_in_current_over"] > 0 else max(1, current_inn["max_over_started"]))
    ]

    # Previous completed over
    prev_completed_over_num = current_inn["completed_overs"] if current_inn["balls_in_current_over"] > 0 else max(0, current_inn["completed_overs"] - 1)
    if current_inn["balls_in_current_over"] == 0 and current_inn["completed_overs"] > 0:
        prev_completed_over_num = current_inn["completed_overs"]

    previous_over_info = None
    for ov in current_inn["over_totals"]:
        if ov["over"] == prev_completed_over_num:
            previous_over_info = ov
            break

    return {
        **match.to_dict(),
        "last_seq": last_seq,
        "batting_team": current_inn["batting_team"],
        "bowling_team": current_inn["bowling_team"],
        "runs": current_inn["runs"],
        "wickets": current_inn["wickets"],
        "overs": current_inn["overs"],
        "legal_balls": current_inn["legal_balls"],
        "run_rate": current_inn["run_rate"],
        "extras": current_inn["extras"],
        "wides": current_inn["wides"],
        "no_balls": current_inn["no_balls"],
        "fours": current_inn["fours"],
        "sixes": current_inn["sixes"],
        "target": target,
        "runs_needed": runs_needed,
        "balls_remaining": balls_remaining,
        "required_run_rate": required_run_rate,
        "result": result_text,
        "max_over_started": max_over_started,
        "next_predictable_over": next_predictable_over,
        "previous_over": previous_over_info,
        "current_over_balls": this_over_balls,
        "recent_balls": recent_balls,
        "batters": current_inn["batters"],
        "bowlers": current_inn["bowlers"],
        "over_totals": current_inn["over_totals"],
        "innings_summary": {
            "1": inn1,
            "2": inn2,
        },
    }


def is_over_open_for_prediction(
    session,
    match: Match,
    innings: int,
    over_number: int,
) -> tuple[bool, str]:
    """
    Determine whether predictions can still be submitted for (innings, over_number).
    An over is LOCKED as soon as its first delivery is stored (or if innings already passed).
    """
    if innings not in (1, 2):
        return False, "Innings must be 1 or 2."
    if over_number < 1 or over_number > match.max_overs:
        return False, f"Over must be between 1 and {match.max_overs}."
    if innings < match.current_innings:
        return False, "This innings has already ended."
    if match.status == "completed":
        return False, "This match has already ended."
    if innings > match.current_innings:
        return True, "open"

    # Same innings: check if any ball has been bowled in over_number or any later over
    existing = session.execute(
        select(Ball.id)
        .where(
            Ball.match_id == match.id,
            Ball.cycle_number == match.cycle_number,
            Ball.innings == innings,
            Ball.over_number >= over_number,
        )
        .limit(1)
    ).scalar_one_or_none()

    if existing is not None:
        return False, f"Over {over_number} has already started and predictions are locked."

    return True, "open"
