"""Prediction bucket scoring and leaderboard update service."""

from sqlalchemy import func, select
from models import Ball, Leaderboard, Prediction, User

VALID_BUCKETS = ("0-5", "6-10", "11+")
BUCKET_INDEX = {"0-5": 0, "6-10": 1, "11+": 2}


def runs_to_bucket(runs: int) -> str:
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def calculate_points(predicted_bucket: str, actual_runs: int) -> tuple[int, bool]:
    """
    Returns (points, is_exact_match).
    Scoring rules:
      - 10 points for the exact bucket
      -  3 points for the adjacent bucket
      -  0 points otherwise
    """
    if predicted_bucket not in BUCKET_INDEX:
        raise ValueError(f"Invalid bucket: {predicted_bucket}")
    actual_bucket = runs_to_bucket(actual_runs)
    diff = abs(BUCKET_INDEX[predicted_bucket] - BUCKET_INDEX[actual_bucket])
    if diff == 0:
        return 10, True
    if diff == 1:
        return 3, False
    return 0, False


def score_over_predictions(
    session,
    match_id: str,
    cycle_number: int,
    innings: int,
    over_number: int,
) -> list[dict]:
    """
    Score all unscored predictions for a completed over and update the leaderboard.
    Must be called within an active DB session transaction.
    """
    pending = session.execute(
        select(Prediction).where(
            Prediction.match_id == match_id,
            Prediction.cycle_number == cycle_number,
            Prediction.innings == innings,
            Prediction.over_number == over_number,
            Prediction.points.is_(None),
        )
    ).scalars().all()

    if not pending:
        return []

    actual_runs = session.execute(
        select(func.coalesce(func.sum(Ball.runs + Ball.extra_runs), 0)).where(
            Ball.match_id == match_id,
            Ball.cycle_number == cycle_number,
            Ball.innings == innings,
            Ball.over_number == over_number,
        )
    ).scalar_one()
    actual_runs = int(actual_runs or 0)
    actual_bucket = runs_to_bucket(actual_runs)

    results = []
    for pred in pending:
        pts, is_exact = calculate_points(pred.bucket, actual_runs)
        pred.points = pts

        entry = session.execute(
            select(Leaderboard).where(
                Leaderboard.user_id == pred.user_id,
                Leaderboard.match_id == match_id,
            )
        ).scalar_one_or_none()

        if entry is None:
            entry = Leaderboard(
                user_id=pred.user_id,
                match_id=match_id,
                total_points=pts,
                correct_predictions=1 if is_exact else 0,
            )
            session.add(entry)
        else:
            entry.total_points += pts
            if is_exact:
                entry.correct_predictions += 1

        results.append(
            {
                "prediction_id": pred.id,
                "user_id": str(pred.user_id),
                "innings": innings,
                "over_number": over_number,
                "bucket": pred.bucket,
                "actual_runs": actual_runs,
                "actual_bucket": actual_bucket,
                "points": pts,
                "correct": is_exact,
            }
        )

    return results


def get_leaderboard_rows(session, match_id: str) -> list[dict]:
    rows = session.execute(
        select(Leaderboard, User.name)
        .join(User, User.id == Leaderboard.user_id)
        .where(Leaderboard.match_id == match_id)
        .order_by(
            Leaderboard.total_points.desc(),
            Leaderboard.correct_predictions.desc(),
            Leaderboard.user_id.asc(),
        )
    ).all()

    return [
        entry.to_dict(rank=idx + 1, name=user_name)
        for idx, (entry, user_name) in enumerate(rows)
    ]
