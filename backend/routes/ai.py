"""AI Ask-the-Match route grounded strictly in stored database data."""

from flask import Blueprint, jsonify, request
from database import session_scope
from models import Match
from services.match_qa import answer_match_question
from services.match_state import get_match_snapshot
from services.telemetry import record_event

ai_bp = Blueprint("ai", __name__, url_prefix="/api/matches")


@ai_bp.post("/<match_id>/ask")
def ask_match(match_id: str):
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()

    if not question:
        return jsonify({"error": "Please provide a question."}), 400
    if len(question) > 400:
        return jsonify({"error": "Question must be 400 characters or fewer."}), 400

    with session_scope() as session:
        match = session.get(Match, match_id)
        if match is None:
            return jsonify({"error": f"Match '{match_id}' not found."}), 404
        snapshot = get_match_snapshot(session, match, recent_limit=15)

    answer, source = answer_match_question(question, snapshot)
    record_event("ask", f"Q: {question[:70]}", source=source)
    return jsonify({"answer": answer, "source": source}), 200
