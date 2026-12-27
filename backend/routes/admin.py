"""Admin-only routes enforcing server-side RBAC."""

from flask import Blueprint, jsonify
from sqlalchemy import func, select
from config import Config
from database import session_scope
from models import Ball, ChatMessage, Leaderboard, Match, Prediction, User
from routes.auth import role_required
from services.match_state import get_match_snapshot
from services.simulator import simulator

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/overview")
@role_required("admin")
def admin_overview():
    with session_scope() as session:
        total_users = int(session.execute(select(func.count(User.id))).scalar_one() or 0)
        total_admins = int(
            session.execute(select(func.count(User.id)).where(User.role == "admin")).scalar_one() or 0
        )
        total_fans = total_users - total_admins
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

    return (
        jsonify(
            {
                "metrics": {
                    "total_users": total_users,
                    "total_admins": total_admins,
                    "total_fans": total_fans,
                    "total_balls": total_balls,
                    "total_predictions": total_predictions,
                    "total_chat_messages": total_chat,
                    "leaderboard_players": total_leaderboard,
                    "simulator_running": simulator.is_running(),
                },
                "match": match_snapshot,
                "users": user_list,
            }
        ),
        200,
    )
