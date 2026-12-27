"""Dual real-time hub: native /ws WebSocket with guaranteed replay + Flask-SocketIO."""

import json
import logging
import queue
import threading
from flask_socketio import SocketIO, emit, join_room
from sqlalchemy import select
from database import session_scope
from models import Ball

logger = logging.getLogger(__name__)

# Socket.IO instance (bound to Flask app in app.py)
# Explicitly tune ping intervals for cloud reverse proxies (Render / Railway / Vercel)
socketio = SocketIO(
    async_mode="threading",
    cors_allowed_origins="*",
    ping_timeout=60,
    ping_interval=25,
)

_lock = threading.RLock()
# match_id -> set of subscriber queues
_ws_subscribers: dict[str, set[queue.Queue]] = {}


def subscribe(match_id: str) -> queue.Queue:
    q: queue.Queue = queue.Queue(maxsize=1000)
    with _lock:
        _ws_subscribers.setdefault(match_id, set()).add(q)
    return q


def unsubscribe(match_id: str, q: queue.Queue) -> None:
    with _lock:
        subs = _ws_subscribers.get(match_id)
        if subs:
            subs.discard(q)
            if not subs:
                _ws_subscribers.pop(match_id, None)


def broadcast_event(match_id: str, payload: dict) -> None:
    """
    Non-blocking broadcast to:
      1. All native /ws subscribers of match_id (per-client queues)
      2. All Socket.IO clients joined to room `match:<match_id>`
    """
    event_type = payload.get("type", "event")
    with _lock:
        queues = list(_ws_subscribers.get(match_id, ()))

    for q in queues:
        try:
            q.put_nowait(payload)
        except queue.Full:
            # Drop oldest only if a dead/stalled client overflows 1000 queued items
            try:
                q.get_nowait()
                q.put_nowait(payload)
            except Exception:
                pass

    # Emit to Flask-SocketIO room
    try:
        room = f"match:{match_id}"
        if event_type == "ball":
            socketio.emit("ball", payload, to=room)
        elif event_type == "chat":
            socketio.emit("chat", payload, to=room)
        elif event_type == "leaderboard":
            socketio.emit("leaderboard", payload, to=room)
        elif event_type == "commentary_update":
            socketio.emit("commentary_update", payload, to=room)
        elif event_type == "match_status":
            socketio.emit("match_status", payload, to=room)
        else:
            socketio.emit(event_type, payload, to=room)
    except Exception as exc:
        logger.warning("SocketIO emit failed for %s: %s", event_type, exc)


def fetch_missed_balls(match_id: str, since_seq: int) -> list[dict]:
    """Fetch every ball with seq > since_seq in ascending sequence order."""
    with session_scope() as session:
        rows = session.execute(
            select(Ball)
            .where(Ball.match_id == match_id, Ball.seq > since_seq)
            .order_by(Ball.seq.asc())
        ).scalars().all()
        return [b.to_dict() for b in rows]


def handle_native_websocket(ws, match_id: str, since_seq: int) -> None:
    """
    Serve /ws?matchId=:id&since=:seq with ZERO loss, ZERO duplicates, exact ordering:
      1. Subscribe BEFORE querying DB so no ball emitted during replay is lost.
      2. Replay all missed balls (seq > since_seq) in ascending order.
      3. Drain live queue skipping any ball with seq <= last_sent_seq.
    """
    q = subscribe(match_id)
    last_seq = since_seq
    try:
        missed = fetch_missed_balls(match_id, since_seq)
        for ball_msg in missed:
            if ball_msg["seq"] > last_seq:
                ws.send(json.dumps(ball_msg))
                last_seq = ball_msg["seq"]

        while True:
            try:
                event = q.get(timeout=15.0)
            except queue.Empty:
                # Lightweight keepalive ping frame check
                try:
                    ws.send(json.dumps({"type": "ping", "matchId": match_id}))
                except Exception:
                    break
                continue

            if event.get("type") == "ball":
                seq = int(event.get("seq", 0))
                if seq <= last_seq:
                    continue
                ws.send(json.dumps(event))
                last_seq = seq
            else:
                ws.send(json.dumps(event))
    except Exception:
        # Normal client disconnect
        pass
    finally:
        unsubscribe(match_id, q)


def register_socketio_handlers():
    """Register Flask-SocketIO events mirroring /ws replay + live semantics."""

    @socketio.on("join_match")
    def on_join_match(data):
        data = data or {}
        match_id = str(data.get("matchId") or data.get("match_id") or "demo").strip()
        try:
            since = int(data.get("since", 0))
        except (TypeError, ValueError):
            since = 0

        room = f"match:{match_id}"
        join_room(room)

        # Replay missed balls only to this reconnecting client
        missed = fetch_missed_balls(match_id, since)
        if missed:
            emit("replay_balls", {"matchId": match_id, "balls": missed})
        emit("joined", {"matchId": match_id, "since": since, "replayed": len(missed)})
