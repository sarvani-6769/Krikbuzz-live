"""Fan chat routes with 5-msg/10s sliding window rate limiting and AI moderation."""

import threading
import time
from collections import deque
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import select
from config import Config
from database import session_scope
from models import ChatMessage, Match, User
from routes.auth import role_required
from services.moderation import moderate_message
from services.telemetry import record_event
from services.websocket import broadcast_event

chat_bp = Blueprint("chat", __name__, url_prefix="/api/matches")

_rate_lock = threading.Lock()
_user_timestamps: dict[int, deque[float]] = {}


def check_rate_limit(user_id: int) -> tuple[bool, float]:
    """
    Sliding window rate limiter: max 5 messages per 10 seconds per user.
    Returns (allowed, retry_after_seconds).
    """
    now = time.monotonic()
    window = Config.CHAT_RATE_LIMIT_WINDOW_SECONDS
    limit = Config.CHAT_RATE_LIMIT_COUNT

    with _rate_lock:
        dq = _user_timestamps.setdefault(user_id, deque())
        while dq and now - dq[0] >= window:
            dq.popleft()
        if len(dq) >= limit:
            retry_after = max(0.5, window - (now - dq[0]))
            return False, round(retry_after, 1)
        dq.append(now)
        return True, 0.0


def reset_rate_limits():
    """Helper used by automated test suite."""
    with _rate_lock:
        _user_timestamps.clear()


@chat_bp.get("/<match_id>/chat")
def get_chat_messages(match_id: str):
    limit_raw = request.args.get("limit", "100")
    try:
        limit = min(max(int(limit_raw), 1), 200)
    except (TypeError, ValueError):
        limit = 100

    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

        rows = session.execute(
            select(ChatMessage, User.name)
            .join(User, User.id == ChatMessage.user_id)
            .where(ChatMessage.match_id == match_id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(limit)
        ).all()

        messages = [msg.to_dict(username=name) for msg, name in reversed(rows)]

    return jsonify({"match_id": match_id, "messages": messages}), 200


@chat_bp.post("/<match_id>/chat")
@role_required("fan", "admin")
def post_chat_message(match_id: str):
    user_id = int(get_jwt_identity())
    data = request.get_json(silent=True) or {}
    text = str(data.get("text", "")).strip()

    if not text:
        return jsonify({"error": "Message text cannot be empty."}), 400
    if len(text) > 500:
        return jsonify({"error": "Message must be 500 characters or fewer."}), 400

    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404

    allowed_rate, retry_after = check_rate_limit(user_id)
    if not allowed_rate:
        resp = jsonify(
            {
                "error": "Rate limit exceeded. Maximum 5 messages per 10 seconds.",
                "retry_after": retry_after,
            }
        )
        resp.status_code = 429
        resp.headers["Retry-After"] = str(retry_after)
        return resp

    # Moderation check BEFORE persisting or broadcasting
    is_allowed, reason, provider = moderate_message(text)
    record_event(
        "moderation",
        f"{'Allowed' if is_allowed else 'Blocked'}: {reason if not is_allowed else text[:80]}",
        source=provider,
        blocked=not is_allowed,
    )
    if not is_allowed:
        return (
            jsonify(
                {
                    "error": "Message rejected by moderation.",
                    "reason": reason,
                    "moderation_provider": provider,
                }
            ),
            422,
        )

    with session_scope() as session:
        user = session.get(User, user_id)
        msg = ChatMessage(user_id=user_id, match_id=match_id, message=text)
        session.add(msg)
        session.flush()
        payload = msg.to_dict(username=user.name if user else "Fan")

    broadcast_event(match_id, payload)
    return jsonify({"message": payload, **payload}), 201
