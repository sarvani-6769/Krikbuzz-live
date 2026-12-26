"""Match listing, detail, ball replay, and admin simulator control routes."""

from flask import Blueprint, jsonify, request
from sqlalchemy import select
from database import session_scope
from models import Ball, Match
from routes.auth import role_required
from services.match_state import get_match_snapshot
from services.simulator import simulator

matches_bp = Blueprint("matches", __name__, url_prefix="/api/matches")


@matches_bp.get("")
def list_matches():
    with session_scope() as session:
        matches = session.execute(select(Match).order_by(Match.created_at.asc())).scalars().all()
        snapshots = [get_match_snapshot(session, m, recent_limit=6) for m in matches]
    return jsonify({"matches": snapshots}), 200


@matches_bp.get("/<match_id>")
def get_match(match_id: str):
    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404
        snapshot = get_match_snapshot(session, match, recent_limit=24)
        snapshot["simulator_running"] = simulator.is_running()
    return jsonify({"match": snapshot, **snapshot}), 200


@matches_bp.get("/<match_id>/balls")
def get_match_balls(match_id: str):
    since_raw = request.args.get("since", "0")
    try:
        since_seq = int(since_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "Query parameter 'since' must be an integer."}), 400

    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

        rows = session.execute(
            select(Ball)
            .where(Ball.match_id == match_id, Ball.seq > since_seq)
            .order_by(Ball.seq.asc())
        ).scalars().all()
        balls = [b.to_dict() for b in rows]

    return jsonify({"balls": balls}), 200


@matches_bp.post("/<match_id>/simulate")
@role_required("admin")
def simulate_match(match_id: str):
    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

    data = request.get_json(silent=True) or {}
    action = str(data.get("action", "step")).strip().lower()

    if action in ("stop", "pause"):
        simulator.pause()
        return jsonify({"status": "paused", "running": False}), 200

    if action == "reset":
        snapshot = simulator.reset_cycle(match_id)
        return jsonify({"status": "reset", "running": simulator.is_running(), "match": snapshot}), 200

    if action == "resume":
        simulator.resume()
        return jsonify({"status": "running", "running": simulator.is_running()}), 200

    if action == "start":
        simulator.start(use_file_lock=False)
        ball = simulator.generate_next_ball(match_id)
        return jsonify({"status": "running", "running": True, "ball": ball}), 200

    # Default 'step': immediately emit one delivery
    ball = simulator.generate_next_ball(match_id)
    if ball is None:
        return jsonify({"status": "idle", "message": "Match is cooling down or completed."}), 200
    return jsonify({"status": "ok", "running": simulator.is_running(), "ball": ball}), 200
