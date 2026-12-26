"""Prediction submission, listing, and leaderboard routes."""

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from database import session_scope
from models import Match, Prediction
from routes.auth import role_required
from services.match_state import is_over_open_for_prediction
from services.scoring import VALID_BUCKETS, get_leaderboard_rows

predictions_bp = Blueprint("predictions", __name__, url_prefix="/api/matches")


@predictions_bp.get("/<match_id>/predictions")
@role_required("fan", "admin")
def list_user_predictions(match_id: str):
    user_id = int(get_jwt_identity())
    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

        rows = session.execute(
            select(Prediction)
            .where(
                Prediction.match_id == match_id,
                Prediction.user_id == user_id,
                Prediction.cycle_number == match.cycle_number,
            )
            .order_by(Prediction.innings.desc(), Prediction.over_number.desc())
        ).scalars().all()

        result = []
        for p in rows:
            is_open, _ = is_over_open_for_prediction(session, match, p.innings, p.over_number)
            status = "scored" if p.points is not None else ("open" if is_open else "locked")
            result.append({**p.to_dict(), "status": status})

    return jsonify({"match_id": match_id, "predictions": result}), 200


@predictions_bp.post("/<match_id>/predictions")
@role_required("fan", "admin")
def submit_prediction(match_id: str):
    user_id = int(get_jwt_identity())
    data = request.get_json(silent=True) or {}

    bucket = str(data.get("bucket", "")).strip()
    if bucket not in VALID_BUCKETS:
        return (
            jsonify(
                {
                    "error": f"Invalid bucket '{bucket}'. Allowed values: 0-5, 6-10, 11+."
                }
            ),
            400,
        )

    try:
        innings = int(data.get("innings"))
        over_number = int(data.get("over"))
    except (TypeError, ValueError):
        return jsonify({"error": "Both 'innings' and 'over' must be valid integers."}), 400

    try:
        with session_scope() as session:
            match = session.get(Match, match_id)
            if match is None:
                return jsonify({"error": f"Match '{match_id}' not found."}), 404

            is_open, reason = is_over_open_for_prediction(session, match, innings, over_number)
            if not is_open:
                return jsonify({"error": reason}), 400

            duplicate = session.execute(
                select(Prediction.id).where(
                    Prediction.user_id == user_id,
                    Prediction.match_id == match_id,
                    Prediction.cycle_number == match.cycle_number,
                    Prediction.innings == innings,
                    Prediction.over_number == over_number,
                )
            ).scalar_one_or_none()
            if duplicate is not None:
                return (
                    jsonify({"error": "You have already submitted a prediction for this over."}),
                    409,
                )

            pred = Prediction(
                user_id=user_id,
                match_id=match_id,
                cycle_number=match.cycle_number,
                innings=innings,
                over_number=over_number,
                bucket=bucket,
                points=None,
            )
            session.add(pred)
            session.flush()
            payload = {**pred.to_dict(), "status": "open"}
    except IntegrityError:
        return jsonify({"error": "You have already submitted a prediction for this over."}), 409

    return jsonify({"prediction": payload, **payload}), 201


@predictions_bp.get("/<match_id>/leaderboard")
def get_leaderboard(match_id: str):
    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404
        rows = get_leaderboard_rows(session, match_id)
    return jsonify({"match_id": match_id, "leaderboard": rows}), 200
