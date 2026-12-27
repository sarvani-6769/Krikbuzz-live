"""Admin-only routes enforcing server-side RBAC across all management pages."""

import re
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import func, select
from config import Config
from database import session_scope
from models import Ball, ChatMessage, Leaderboard, Match, Prediction, User
from routes.auth import role_required
from services.ai_client import is_llm_configured
from services.match_state import get_match_snapshot, is_over_open_for_prediction
from services.moderation import moderate_message
from services.simulator import simulator
from services.telemetry import get_telemetry_snapshot
from services.websocket import broadcast_event

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")

_MATCH_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,48}$")


@admin_bp.get("/overview")
@role_required("admin")
def admin_overview():
    with session_scope() as session:
        total_users = int(session.execute(select(func.count(User.id))).scalar_one() or 0)
        total_admins = int(
            session.execute(select(func.count(User.id)).where(User.role == "admin")).scalar_one() or 0
        )
        total_fans = total_users - total_admins
        total_matches = int(session.execute(select(func.count(Match.id))).scalar_one() or 0)
        total_balls = int(session.execute(select(func.count(Ball.id))).scalar_one() or 0)
        total_predictions = int(session.execute(select(func.count(Prediction.id))).scalar_one() or 0)
        total_chat = int(session.execute(select(func.count(ChatMessage.id))).scalar_one() or 0)
        total_leaderboard = int(
            session.execute(select(func.count(Leaderboard.id))).scalar_one() or 0
        )

        demo_match = session.get(Match, Config.DEMO_MATCH_ID)
        match_snapshot = (
            get_match_snapshot(session, demo_match, recent_limit=8)
            if demo_match is not None
            else None
        )

        users = session.execute(
            select(User).order_by(User.created_at.desc(), User.id.desc())
        ).scalars().all()
        user_list = [u.to_dict() for u in users]

    telemetry = get_telemetry_snapshot()

    return (
        jsonify(
            {
                "metrics": {
                    "total_users": total_users,
                    "total_admins": total_admins,
                    "total_fans": total_fans,
                    "total_matches": total_matches,
                    "total_balls": total_balls,
                    "total_predictions": total_predictions,
                    "total_chat_messages": total_chat,
                    "leaderboard_players": total_leaderboard,
                    "simulator_running": simulator.is_running(),
                    "ai_provider": Config.AI_PROVIDER,
                    "llm_configured": is_llm_configured(),
                    "moderation_blocked": telemetry["counts"]["moderation_blocked"],
                },
                "match": match_snapshot,
                "users": user_list,
            }
        ),
        200,
    )


@admin_bp.get("/matches")
@role_required("admin")
def admin_list_matches():
    with session_scope() as session:
        matches = session.execute(select(Match).order_by(Match.created_at.asc())).scalars().all()
        items = []
        for m in matches:
            snap = get_match_snapshot(session, m, recent_limit=4)
            ball_count = int(
                session.execute(
                    select(func.count(Ball.id)).where(Ball.match_id == m.id)
                ).scalar_one()
                or 0
            )
            snap["total_balls_stored"] = ball_count
            snap["simulator_running"] = (
                simulator.is_running() if m.id == Config.DEMO_MATCH_ID else False
            )
            items.append(snap)
    return jsonify({"matches": items}), 200


@admin_bp.post("/matches")
@role_required("admin")
def admin_create_match():
    data = request.get_json(silent=True) or {}
    match_id = str(data.get("id", "")).strip().lower()
    team_one = str(data.get("team_one", "")).strip()
    team_two = str(data.get("team_two", "")).strip()
    status = str(data.get("status", "live")).strip().lower()

    try:
        max_overs = int(data.get("max_overs", 20))
    except (TypeError, ValueError):
        return jsonify({"error": "max_overs must be an integer."}), 400

    if not _MATCH_ID_RE.match(match_id):
        return (
            jsonify(
                {
                    "error": "Match ID must be 2-49 lowercase letters, numbers, hyphens, or underscores."
                }
            ),
            400,
        )
    if len(team_one) < 2 or len(team_two) < 2:
        return jsonify({"error": "Both team names must be at least 2 characters."}), 400
    if team_one.lower() == team_two.lower():
        return jsonify({"error": "Teams must have different names."}), 400
    if status not in ("live", "upcoming", "completed", "paused"):
        return jsonify({"error": "Invalid status."}), 400
    if max_overs < 1 or max_overs > 50:
        return jsonify({"error": "max_overs must be between 1 and 50."}), 400

    with session_scope() as session:
        if session.get(Match, match_id) is not None:
            return jsonify({"error": f"Match '{match_id}' already exists."}), 409
        m = Match(
            id=match_id,
            team_one=team_one,
            team_two=team_two,
            status=status,
            current_innings=1,
            cycle_number=1,
            max_overs=max_overs,
        )
        session.add(m)
        session.flush()
        payload = get_match_snapshot(session, m, recent_limit=0)

    return jsonify({"match": payload}), 201


@admin_bp.patch("/matches/<match_id>")
@role_required("admin")
def admin_update_match(match_id: str):
    data = request.get_json(silent=True) or {}
    with session_scope() as session:
        m = session.get(Match, match_id)
        if m is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

        if "status" in data:
            new_status = str(data["status"]).strip().lower()
            if new_status not in ("live", "upcoming", "completed", "paused"):
                return jsonify({"error": "Invalid status."}), 400
            m.status = new_status

        if "max_overs" in data:
            try:
                overs = int(data["max_overs"])
            except (TypeError, ValueError):
                return jsonify({"error": "max_overs must be an integer."}), 400
            if overs < 1 or overs > 50:
                return jsonify({"error": "max_overs must be between 1 and 50."}), 400
            m.max_overs = overs

        if "team_one" in data and str(data["team_one"]).strip():
            m.team_one = str(data["team_one"]).strip()[:120]
        if "team_two" in data and str(data["team_two"]).strip():
            m.team_two = str(data["team_two"]).strip()[:120]

        session.flush()
        payload = get_match_snapshot(session, m, recent_limit=4)

    broadcast_event(
        match_id,
        {"type": "match_status", "matchId": match_id, "scoreboard": payload},
    )
    return jsonify({"match": payload}), 200


@admin_bp.get("/users")
@role_required("admin")
def admin_list_users():
    with session_scope() as session:
        users = session.execute(
            select(User).order_by(User.created_at.desc(), User.id.desc())
        ).scalars().all()

        pred_counts = dict(
            session.execute(
                select(Prediction.user_id, func.count(Prediction.id)).group_by(Prediction.user_id)
            ).all()
        )
        chat_counts = dict(
            session.execute(
                select(ChatMessage.user_id, func.count(ChatMessage.id)).group_by(ChatMessage.user_id)
            ).all()
        )
        pts_totals = dict(
            session.execute(
                select(Leaderboard.user_id, func.coalesce(func.sum(Leaderboard.total_points), 0)).group_by(
                    Leaderboard.user_id
                )
            ).all()
        )

        result = []
        for u in users:
            d = u.to_dict()
            d["predictions_count"] = int(pred_counts.get(u.id, 0))
            d["chat_count"] = int(chat_counts.get(u.id, 0))
            d["total_points"] = int(pts_totals.get(u.id, 0))
            result.append(d)

    return jsonify({"users": result}), 200


@admin_bp.patch("/users/<int:user_id>/role")
@role_required("admin")
def admin_update_user_role(user_id: int):
    current_admin_id = int(get_jwt_identity())
    data = request.get_json(silent=True) or {}
    new_role = str(data.get("role", "")).strip().lower()

    if new_role not in ("fan", "admin"):
        return jsonify({"error": "Role must be 'fan' or 'admin'."}), 400
    if user_id == current_admin_id and new_role != "admin":
        return jsonify({"error": "You cannot remove admin privileges from your own account."}), 400

    with session_scope() as session:
        user = session.get(User, user_id)
        if user is None:
            return jsonify({"error": "User not found."}), 404
        user.role = new_role
        session.flush()
        payload = user.to_dict()

    return jsonify({"user": payload}), 200


@admin_bp.get("/chat")
@role_required("admin")
def admin_list_chat():
    match_id = request.args.get("matchId")
    with session_scope() as session:
        stmt = (
            select(ChatMessage, User.name, User.email)
            .join(User, User.id == ChatMessage.user_id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(150)
        )
        if match_id:
            stmt = stmt.where(ChatMessage.match_id == match_id)
        rows = session.execute(stmt).all()
        messages = [
            {**msg.to_dict(username=name), "user_email": email}
            for msg, name, email in rows
        ]
    return jsonify({"messages": messages}), 200


@admin_bp.delete("/chat/<int:msg_id>")
@role_required("admin")
def admin_delete_chat(msg_id: int):
    match_id = None
    with session_scope() as session:
        msg = session.get(ChatMessage, msg_id)
        if msg is None:
            return jsonify({"error": "Chat message not found."}), 404
        match_id = msg.match_id
        session.delete(msg)

    if match_id:
        broadcast_event(
            match_id,
            {"type": "chat_deleted", "matchId": match_id, "id": msg_id},
        )
    return jsonify({"status": "deleted", "id": msg_id}), 200


@admin_bp.post("/moderation/test")
@role_required("admin")
def admin_test_moderation():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()
    if not text:
        return jsonify({"error": "Provide sample text to check."}), 400
    allowed, reason, provider = moderate_message(text)
    return jsonify({"allowed": allowed, "reason": reason, "provider": provider}), 200


@admin_bp.get("/predictions")
@role_required("admin")
def admin_list_predictions():
    with session_scope() as session:
        rows = session.execute(
            select(Prediction, User.name, User.email, Match)
            .join(User, User.id == Prediction.user_id)
            .join(Match, Match.id == Prediction.match_id)
            .order_by(Prediction.created_at.desc(), Prediction.id.desc())
            .limit(200)
        ).all()

        items = []
        for p, name, email, m in rows:
            is_open, _ = is_over_open_for_prediction(session, m, p.innings, p.over_number)
            status = "scored" if p.points is not None else ("open" if is_open else "locked")
            items.append(
                {
                    **p.to_dict(),
                    "user_name": name,
                    "user_email": email,
                    "status": status,
                }
            )

    return jsonify({"predictions": items}), 200


@admin_bp.get("/ai/status")
@role_required("admin")
def admin_ai_status():
    provider = Config.AI_PROVIDER
    model = (
        Config.OPENAI_MODEL
        if provider == "openai"
        else Config.GEMINI_MODEL
        if provider == "gemini"
        else "deterministic-grounded-fallback"
    )
    api_key_present = bool(
        (provider == "openai" and Config.OPENAI_API_KEY)
        or (provider == "gemini" and Config.GEMINI_API_KEY)
    )
    with session_scope() as session:
        total_commented_balls = int(
            session.execute(select(func.count(Ball.id))).scalar_one() or 0
        )
        recent_commentary = [
            b.to_dict()
            for b in session.execute(
                select(Ball).order_by(Ball.id.desc()).limit(8)
            ).scalars().all()
        ]

    telemetry = get_telemetry_snapshot()
    return (
        jsonify(
            {
                "provider": provider,
                "model": model,
                "llm_configured": is_llm_configured(),
                "api_key_present": api_key_present,
                "total_commented_balls": total_commented_balls,
                "counts": telemetry["counts"],
                "recent_events": telemetry["recent_events"],
                "recent_commentary": recent_commentary,
            }
        ),
        200,
    )
