"""Continuous cricket ball simulator with cross-process duplicate prevention."""

import logging
import os
import random
import tempfile
import threading
import time
from sqlalchemy import select
from config import Config
from database import session_scope
from models import Ball, Match
from services.ai_client import is_llm_configured
from services.commentary import generate_ai_commentary, generate_fallback_commentary
from services.match_state import get_match_snapshot
from services.scoring import get_leaderboard_rows, score_over_predictions
from services.telemetry import record_event
from services.websocket import broadcast_event

logger = logging.getLogger(__name__)

TEAMS_ROSTER = {
    "Mumbai Mavericks": {
        "batters": [
            "R. Sharma", "I. Kishan", "S. Yadav", "T. Varma", "H. Pandya",
            "T. David", "N. Wadhera", "R. Shepherd", "P. Chawla", "J. Bumrah", "G. Coetzee",
        ],
        "bowlers": [
            "J. Bumrah", "G. Coetzee", "H. Pandya", "P. Chawla", "M. Nabi", "A. Madhwal",
        ],
    },
    "Chennai Challengers": {
        "batters": [
            "R. Gaikwad", "D. Conway", "A. Rahane", "S. Dube", "R. Jadeja",
            "M. Dhoni", "D. Mitchell", "M. Ali", "S. Thakur", "D. Chahar", "M. Pathirana",
        ],
        "bowlers": [
            "D. Chahar", "M. Pathirana", "R. Jadeja", "S. Thakur", "M. Ali", "T. Deshpande",
        ],
    },
}

_DEFAULT_BATTERS = [
    "A. Verma", "K. Patel", "S. Nair", "R. Rao", "V. Singh",
    "D. Mehta", "M. Khan", "J. Das", "P. Joshi", "N. Reddy", "T. Gill",
]
_DEFAULT_BOWLERS = ["R. Kumar", "A. Shah", "K. Iyer", "S. Malik", "M. Yadav", "B. Rao"]

# Weighted realistic T20 ball outcomes
_OUTCOME_POOL = [
    ("dot", 30),
    ("1", 29),
    ("2", 11),
    ("3", 2),
    ("4", 12),
    ("6", 6),
    ("wicket", 4),
    ("wide", 4),
    ("no-ball", 2),
]
_OUTCOME_VALUES = [o[0] for o in _OUTCOME_POOL]
_OUTCOME_WEIGHTS = [o[1] for o in _OUTCOME_POOL]


def _pick_outcome() -> str:
    return random.choices(_OUTCOME_VALUES, weights=_OUTCOME_WEIGHTS, k=1)[0]


def _roster_for(team_name: str, kind: str) -> list[str]:
    info = TEAMS_ROSTER.get(team_name)
    if info:
        return info[kind]
    return _DEFAULT_BATTERS if kind == "batters" else _DEFAULT_BOWLERS


def _enhance_commentary_async(ball_id: int, match_id: str, ball_dict: dict) -> None:
    """Optionally upgrade commentary using the configured LLM without blocking delivery."""
    def _worker():
        ai_line = generate_ai_commentary(ball_dict)
        if not ai_line:
            return
        try:
            with session_scope() as session:
                ball_row = session.get(Ball, ball_id)
                if ball_row is not None:
                    ball_row.commentary = ai_line
            broadcast_event(
                match_id,
                {
                    "type": "commentary_update",
                    "matchId": match_id,
                    "seq": ball_dict["seq"],
                    "commentary": ai_line,
                },
            )
        except Exception as exc:
            logger.warning("Failed to save async AI commentary: %s", exc)

    t = threading.Thread(target=_worker, daemon=True)
    t.start()


class MatchSimulator:
    def __init__(self):
        self._lock = threading.RLock()
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._paused = False
        self._process_lock_handle = None
        self._cooldown_ticks: dict[str, int] = {}

    def _acquire_process_lock(self) -> bool:
        """Prevent duplicate simulator processes via OS advisory file lock."""
        if self._process_lock_handle is not None:
            return True
        lock_path = os.path.join(tempfile.gettempdir(), "krikbuzz_live_simulator.lock")
        try:
            fh = open(lock_path, "a+")
            fh.seek(0)
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            fh.write(str(os.getpid()))
            fh.flush()
            self._process_lock_handle = fh
            return True
        except OSError:
            try:
                fh.close()
            except Exception:
                pass
            return False

    def is_running(self) -> bool:
        # Lock-free read so HTTP endpoints (/api/matches/demo, /api/admin/overview)
        # can NEVER block behind an active simulator tick or Socket.IO broadcast.
        thread = self._thread
        return (
            thread is not None
            and thread.is_alive()
            and not self._stop_event.is_set()
            and not self._paused
        )

    def start(self, interval: float | None = None, use_file_lock: bool = True) -> bool:
        with self._lock:
            self._paused = False
            if self._thread is not None and self._thread.is_alive():
                return True
            if use_file_lock and not self._acquire_process_lock():
                logger.info("Another process already holds the simulator lock; skipping start.")
                return False

            self._stop_event.clear()
            tick_interval = min(
                float(interval if interval is not None else Config.SIMULATOR_INTERVAL_SECONDS),
                3.0,
            )
            self._thread = threading.Thread(
                target=self._run_loop,
                args=(Config.DEMO_MATCH_ID, tick_interval),
                name="krikbuzz-demo-simulator",
                daemon=True,
            )
            self._thread.start()
            logger.info("Demo match simulator started (interval=%.2fs).", tick_interval)
            return True

    def pause(self) -> None:
        with self._lock:
            self._paused = True

    def resume(self) -> None:
        with self._lock:
            self._paused = False
            if self._thread is None or not self._thread.is_alive():
                self.start()

    def stop(self) -> None:
        with self._lock:
            self._stop_event.set()
            self._paused = False
            thread = self._thread
        if thread and thread.is_alive() and threading.current_thread() != thread:
            thread.join(timeout=3.0)
        with self._lock:
            self._thread = None
            if self._process_lock_handle is not None:
                try:
                    self._process_lock_handle.close()
                except Exception:
                    pass
                self._process_lock_handle = None

    def _run_loop(self, match_id: str, interval: float) -> None:
        while not self._stop_event.is_set():
            started_at = time.monotonic()
            if not self._paused:
                try:
                    self.generate_next_ball(match_id)
                except Exception as exc:
                    logger.exception("Simulator tick failed for match %s: %s", match_id, exc)
            elapsed = time.monotonic() - started_at
            wait_time = max(0.2, interval - elapsed)
            self._stop_event.wait(wait_time)

    def reset_cycle(self, match_id: str) -> dict:
        """Start a fresh match cycle while keeping all historical balls and monotonic seq."""
        with self._lock:
            with session_scope() as session:
                match = session.get(Match, match_id)
                if match is None:
                    raise ValueError(f"Match '{match_id}' not found")
                match.cycle_number = int(match.cycle_number) + 1
                match.current_innings = 1
                match.status = "live"
                session.flush()
                snapshot = get_match_snapshot(session, match)
            broadcast_event(
                match_id,
                {"type": "match_status", "matchId": match_id, "scoreboard": snapshot},
            )
            return snapshot

    def generate_next_ball(self, match_id: str) -> dict | None:
        """
        Generate, persist, score (on over completion), and broadcast ONE delivery.
        Thread-safe and transaction-safe.
        """
        scored_events = []
        leaderboard_rows = None
        ball_payload = None
        ball_id = None
        status_changed = False
        snapshot = None

        with self._lock:
            with session_scope() as session:
                match = session.get(Match, match_id)
                if match is None:
                    return None

                # If demo match ended, hold briefly then seamlessly launch a new cycle
                if match.status == "completed":
                    if match_id == Config.DEMO_MATCH_ID:
                        ticks = self._cooldown_ticks.get(match_id, 0) + 1
                        self._cooldown_ticks[match_id] = ticks
                        if ticks < 2:
                            return None
                        self._cooldown_ticks[match_id] = 0
                        match.cycle_number = int(match.cycle_number) + 1
                        match.current_innings = 1
                        match.status = "live"
                        status_changed = True
                    else:
                        return None

                # Monotonic global sequence number for this match (never resets!)
                last_seq = session.execute(
                    select(Ball.seq)
                    .where(Ball.match_id == match.id)
                    .order_by(Ball.seq.desc())
                    .limit(1)
                ).scalar_one_or_none()
                next_seq = int(last_seq or 0) + 1

                # Inspect current innings state
                inn_balls = session.execute(
                    select(Ball)
                    .where(
                        Ball.match_id == match.id,
                        Ball.cycle_number == match.cycle_number,
                        Ball.innings == match.current_innings,
                    )
                    .order_by(Ball.seq.asc())
                ).scalars().all()

                legal_balls = sum(1 for b in inn_balls if b.is_legal)
                wickets_fallen = sum(int(b.wickets) for b in inn_balls)
                current_runs = sum(int(b.runs) + int(b.extra_runs) for b in inn_balls)

                completed_overs = legal_balls // 6
                balls_in_over = legal_balls % 6
                over_number = completed_overs + 1

                batting_team = match.team_one if match.current_innings == 1 else match.team_two
                bowling_team = match.team_two if match.current_innings == 1 else match.team_one
                batters = _roster_for(batting_team, "batters")
                bowlers = _roster_for(bowling_team, "bowlers")

                # Track active batter index cleanly using wickets fallen & strike rotation
                striker = batters[min(wickets_fallen, len(batters) - 1)]
                if len(batters) > wickets_fallen + 1 and (legal_balls + current_runs) % 2 == 1:
                    striker = batters[wickets_fallen + 1]
                bowler = bowlers[(over_number - 1) % len(bowlers)]

                outcome = _pick_outcome()
                runs = 0
                extra_runs = 0
                wickets = 0
                is_legal = True
                ball_type = outcome

                if outcome == "dot":
                    runs = 0
                elif outcome in ("1", "2", "3", "4", "6"):
                    runs = int(outcome)
                    ball_type = "run"
                elif outcome == "wicket":
                    wickets = 1
                    ball_type = "wicket"
                elif outcome == "wide":
                    extra_runs = 1
                    is_legal = False
                    ball_type = "wide"
                elif outcome == "no-ball":
                    extra_runs = 1
                    runs = random.choice([0, 0, 1, 2, 4])
                    is_legal = False
                    ball_type = "no-ball"

                # Legal ball count within the current over (1..6 for legal; unchanged for extras)
                ball_number = balls_in_over + 1 if is_legal else balls_in_over

                temp_ball_data = {
                    "seq": next_seq,
                    "over_number": over_number,
                    "ball_number": ball_number,
                    "batter": striker,
                    "bowler": bowler,
                    "runs": runs,
                    "extra_runs": extra_runs,
                    "wickets": wickets,
                    "ball_type": ball_type,
                }
                commentary = generate_fallback_commentary(temp_ball_data)

                new_ball = Ball(
                    match_id=match.id,
                    cycle_number=match.cycle_number,
                    innings=match.current_innings,
                    seq=next_seq,
                    over_number=over_number,
                    ball_number=ball_number,
                    is_legal=is_legal,
                    batter=striker,
                    bowler=bowler,
                    runs=runs,
                    extra_runs=extra_runs,
                    wickets=wickets,
                    ball_type=ball_type,
                    commentary=commentary,
                )
                session.add(new_ball)
                session.flush()
                ball_id = new_ball.id

                new_legal_balls = legal_balls + (1 if is_legal else 0)
                new_wickets = wickets_fallen + wickets
                new_total_runs = current_runs + runs + extra_runs

                over_completed = is_legal and (new_legal_balls % 6 == 0)

                # Score predictions when an over finishes
                if over_completed:
                    scored_events = score_over_predictions(
                        session,
                        match.id,
                        match.cycle_number,
                        match.current_innings,
                        over_number,
                    )
                    if scored_events:
                        leaderboard_rows = get_leaderboard_rows(session, match.id)

                # Handle innings transitions / match completion
                if match.current_innings == 1:
                    if new_legal_balls >= match.max_overs * 6 or new_wickets >= 10:
                        match.current_innings = 2
                        status_changed = True
                else:
                    inn1_runs = sum(
                        int(b.runs) + int(b.extra_runs)
                        for b in session.execute(
                            select(Ball).where(
                                Ball.match_id == match.id,
                                Ball.cycle_number == match.cycle_number,
                                Ball.innings == 1,
                            )
                        ).scalars().all()
                    )
                    target = inn1_runs + 1
                    if (
                        new_total_runs >= target
                        or new_legal_balls >= match.max_overs * 6
                        or new_wickets >= 10
                    ):
                        # Score any remaining partial over predictions if innings ended early
                        if not over_completed:
                            extra_scored = score_over_predictions(
                                session,
                                match.id,
                                match.cycle_number,
                                match.current_innings,
                                over_number,
                            )
                            if extra_scored:
                                scored_events.extend(extra_scored)
                                leaderboard_rows = get_leaderboard_rows(session, match.id)
                        match.status = "completed"
                        status_changed = True

                session.flush()
                snapshot = get_match_snapshot(session, match)
                ball_payload = new_ball.to_dict()
                ball_payload["scoreboard"] = snapshot

        # Broadcast OUTSIDE self._lock so network/Socket.IO I/O can never block the lock
        broadcast_event(match_id, ball_payload)
        record_event(
            "commentary",
            f"Seq #{ball_payload['seq']} ({ball_payload['over']}.{ball_payload['ball']}): {ball_payload['commentary'][:90]}",
            source="fallback",
        )

        if leaderboard_rows is not None:
            broadcast_event(
                match_id,
                {
                    "type": "leaderboard",
                    "matchId": match_id,
                    "leaderboard": leaderboard_rows,
                    "scored_over": scored_events,
                },
            )

        if status_changed and snapshot is not None:
            broadcast_event(
                match_id,
                {"type": "match_status", "matchId": match_id, "scoreboard": snapshot},
            )

        # Optional non-blocking LLM commentary enhancement
        if is_llm_configured() and ball_id is not None:
            _enhance_commentary_async(ball_id, match_id, ball_payload)

        return ball_payload


simulator = MatchSimulator()
