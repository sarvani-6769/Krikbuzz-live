"""Lightweight thread-safe runtime telemetry for AI & moderation monitoring."""

from collections import deque
from datetime import datetime, timezone
import threading

_lock = threading.Lock()
_counts = {
    "commentary_generated": 0,
    "ask_queries": 0,
    "moderation_checks": 0,
    "moderation_blocked": 0,
}
_recent_events: deque[dict] = deque(maxlen=40)


def record_event(kind: str, summary: str, source: str = "system", blocked: bool = False) -> None:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    with _lock:
        if kind == "commentary":
            _counts["commentary_generated"] += 1
        elif kind == "ask":
            _counts["ask_queries"] += 1
        elif kind == "moderation":
            _counts["moderation_checks"] += 1
            if blocked:
                _counts["moderation_blocked"] += 1
        _recent_events.appendleft(
            {
                "kind": kind,
                "summary": summary[:180],
                "source": source,
                "blocked": blocked,
                "timestamp": now,
            }
        )


def get_telemetry_snapshot() -> dict:
    with _lock:
        return {
            "counts": dict(_counts),
            "recent_events": list(_recent_events),
        }
