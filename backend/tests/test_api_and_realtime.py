"""Comprehensive automated API, scoring, moderation, AI grounding, and WebSocket tests."""

import json
import os
import sys
import threading
import time
from pathlib import Path

import pytest
import websocket

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from database import reset_engine_for_tests, session_scope
from models import Ball, Match, User
from routes.chat import reset_rate_limits
from seed import (
    DEMO_ADMIN_EMAIL,
    DEMO_ADMIN_PASSWORD,
    DEMO_FAN_EMAIL,
    DEMO_FAN_PASSWORD,
    create_or_update_admin,
    seed_database,
)
from services.scoring import calculate_points
from services.simulator import simulator
from services.websocket import socketio


@pytest.fixture()
def test_app(tmp_path):
    db_file = tmp_path / "test_krikbuzz.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    reset_rate_limits()
    simulator.stop()
    reset_engine_for_tests(db_url)
    app = create_app(database_url=db_url, start_simulator=False, testing=True)
    seed_database()
    yield app
    simulator.stop()


@pytest.fixture()
def client(test_app):
    return test_app.test_client()


def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.get_data(as_text=True)
    return resp.get_json()["token"], resp.get_json()["user"]


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.get_json() == {"status": "ok"}


def test_signup_login_and_role_enforcement(client):
    # Signup tries to escalate role to admin — must stay 'fan'
    r = client.post(
        "/api/auth/signup",
        json={
            "name": "Test Fan",
            "email": "testfan@example.com",
            "password": "password123",
            "role": "admin",
        },
    )
    assert r.status_code == 201
    data = r.get_json()
    assert "token" in data
    assert data["user"]["email"] == "testfan@example.com"
    assert data["user"]["role"] == "fan"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/signup",
        json={
            "name": "Test Fan 2",
            "email": "testfan@example.com",
            "password": "password123",
        },
    )
    assert dup.status_code == 409

    # Login works
    fan_token, fan_user = _login(client, "testfan@example.com", "password123")
    assert fan_user["role"] == "fan"

    # Invalid login rejected
    bad = client.post(
        "/api/auth/login",
        json={"email": "testfan@example.com", "password": "wrongpassword"},
    )
    assert bad.status_code == 401

    # Unauthenticated simulate -> 401
    assert client.post("/api/matches/demo/simulate").status_code == 401

    # Fan simulate -> 403
    r_fan_sim = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert r_fan_sim.status_code == 403

    # Admin simulate -> 200
    admin_token, admin_user = _login(client, DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD)
    assert admin_user["role"] == "admin"
    r_admin_sim = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"action": "step"},
    )
    assert r_admin_sim.status_code == 200
    body = r_admin_sim.get_json()
    assert body["ball"]["type"] == "ball"
    assert body["ball"]["seq"] == 1


def test_matches_and_ball_replay_endpoint(client):
    r = client.get("/api/matches")
    assert r.status_code == 200
    matches = r.get_json()["matches"]
    assert any(m["id"] == "demo" for m in matches)

    for _ in range(5):
        simulator.generate_next_ball("demo")

    all_resp = client.get("/api/matches/demo/balls?since=0")
    assert all_resp.status_code == 200
    all_balls = all_resp.get_json()["balls"]
    assert len(all_balls) == 5
    assert [b["seq"] for b in all_balls] == [1, 2, 3, 4, 5]

    replay_resp = client.get("/api/matches/demo/balls?since=2")
    assert replay_resp.status_code == 200
    replay_balls = replay_resp.get_json()["balls"]
    assert [b["seq"] for b in replay_balls] == [3, 4, 5]


def test_scoring_rules_unit():
    assert calculate_points("0-5", 0) == (10, True)
    assert calculate_points("0-5", 5) == (10, True)
    assert calculate_points("0-5", 6) == (3, False)
    assert calculate_points("0-5", 11) == (0, False)

    assert calculate_points("6-10", 6) == (10, True)
    assert calculate_points("6-10", 10) == (10, True)
    assert calculate_points("6-10", 4) == (3, False)
    assert calculate_points("6-10", 14) == (3, False)

    assert calculate_points("11+", 11) == (10, True)
    assert calculate_points("11+", 20) == (10, True)
    assert calculate_points("11+", 8) == (3, False)
    assert calculate_points("11+", 2) == (0, False)


def test_predictions_locking_duplicate_and_leaderboard_scoring(client):
    fan_token, fan_user = _login(client, DEMO_FAN_EMAIL, DEMO_FAN_PASSWORD)
    headers = {"Authorization": f"Bearer {fan_token}"}

    # Second fan for ranking comparison
    r2 = client.post(
        "/api/auth/signup",
        json={"name": "Second Fan", "email": "second@example.com", "password": "password123"},
    )
    fan2_headers = {"Authorization": f"Bearer {r2.get_json()['token']}"}

    # Invalid bucket rejected
    bad_bucket = client.post(
        "/api/matches/demo/predictions",
        headers=headers,
        json={"innings": 1, "over": 1, "bucket": "20+"},
    )
    assert bad_bucket.status_code == 400

    # Valid predictions before over 1 starts
    ok1 = client.post(
        "/api/matches/demo/predictions",
        headers=headers,
        json={"innings": 1, "over": 1, "bucket": "0-5"},
    )
    assert ok1.status_code == 201

    ok2 = client.post(
        "/api/matches/demo/predictions",
        headers=fan2_headers,
        json={"innings": 1, "over": 1, "bucket": "6-10"},
    )
    assert ok2.status_code == 201

    # Duplicate prediction rejected (409)
    dup = client.post(
        "/api/matches/demo/predictions",
        headers=headers,
        json={"innings": 1, "over": 1, "bucket": "11+"},
    )
    assert dup.status_code == 409

    # Insert 1 ball in over 1 -> over 1 MUST lock!
    simulator.generate_next_ball("demo")
    r3 = client.post(
        "/api/auth/signup",
        json={"name": "Late Fan", "email": "late@example.com", "password": "password123"},
    )
    late_resp = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {r3.get_json()['token']}"},
        json={"innings": 1, "over": 1, "bucket": "6-10"},
    )
    assert late_resp.status_code == 400
    assert "locked" in late_resp.get_json()["error"].lower()

    # Bowl until over 1 finishes (6 legal balls)
    for _ in range(30):
        b = simulator.generate_next_ball("demo")
        if b["scoreboard"]["innings_summary"]["1"]["completed_overs"] >= 1:
            break

    # Verify leaderboard is updated and matches scoring formula
    match_data = client.get("/api/matches/demo").get_json()
    over1_runs = next(ov["runs"] for ov in match_data["over_totals"] if ov["over"] == 1)
    expected_fan1, _ = calculate_points("0-5", over1_runs)
    expected_fan2, _ = calculate_points("6-10", over1_runs)

    lb = client.get("/api/matches/demo/leaderboard").get_json()["leaderboard"]
    by_name = {row["name"]: row["total_points"] for row in lb}
    assert by_name["Demo Fan"] == expected_fan1
    assert by_name["Second Fan"] == expected_fan2


def test_legal_vs_illegal_deliveries_and_run_rate(client):
    # Manually seed 1 wide, 1 no-ball (1 bat run + 1 extra), and 6 legal singles -> 1.0 over, 9 runs
    with session_scope() as session:
        deliveries = [
            (1, 1, 0, False, 0, 1, 0, "wide"),
            (2, 1, 0, False, 1, 1, 0, "no-ball"),
            (3, 1, 1, True, 1, 0, 0, "run"),
            (4, 1, 2, True, 1, 0, 0, "run"),
            (5, 1, 3, True, 1, 0, 0, "run"),
            (6, 1, 4, True, 1, 0, 0, "run"),
            (7, 1, 5, True, 1, 0, 0, "run"),
            (8, 1, 6, True, 1, 0, 0, "run"),
        ]
        for seq, ov, bn, legal, runs, extra, wkts, btype in deliveries:
            session.add(
                Ball(
                    match_id="demo",
                    cycle_number=1,
                    innings=1,
                    seq=seq,
                    over_number=ov,
                    ball_number=bn,
                    is_legal=legal,
                    batter="R. Sharma",
                    bowler="D. Chahar",
                    runs=runs,
                    extra_runs=extra,
                    wickets=wkts,
                    ball_type=btype,
                    commentary=f"Delivery {seq}",
                )
            )

    snap = client.get("/api/matches/demo").get_json()
    assert snap["runs"] == 9
    assert snap["extras"] == 2
    assert snap["wides"] == 1
    assert snap["no_balls"] == 1
    assert snap["legal_balls"] == 6
    assert snap["overs"] == "1.0"
    assert snap["run_rate"] == 9.0
    # Over 1 complete, over 2 not started -> next predictable over is 2
    assert snap["next_predictable_over"] == 2


def test_chat_rate_limit_and_moderation(client):
    fan_token, _ = _login(client, DEMO_FAN_EMAIL, DEMO_FAN_PASSWORD)
    headers = {"Authorization": f"Bearer {fan_token}"}

    # Unauthenticated chat -> 401
    assert client.post("/api/matches/demo/chat", json={"text": "hi"}).status_code == 401

    # Abusive message -> 422 and NOT saved
    abuse = client.post(
        "/api/matches/demo/chat",
        headers=headers,
        json={"text": "You are such a fucking idiot"},
    )
    assert abuse.status_code == 422
    assert len(client.get("/api/matches/demo/chat").get_json()["messages"]) == 0

    # First 5 valid messages succeed (note: 1st call above was abusive and consumed 1 slot!)
    reset_rate_limits()
    for i in range(5):
        ok = client.post(
            "/api/matches/demo/chat",
            headers=headers,
            json={"text": f"Great shot #{i+1}! What a killer boundary!"},
        )
        assert ok.status_code == 201

    # 6th message inside 10s window -> 429
    rl = client.post(
        "/api/matches/demo/chat",
        headers=headers,
        json={"text": "One more message!"},
    )
    assert rl.status_code == 429

    # Confirm abusive message is never in chat history
    msgs = client.get("/api/matches/demo/chat").get_json()["messages"]
    assert len(msgs) == 5
    assert all("idiot" not in m["text"].lower() for m in msgs)


def test_ask_match_grounded_never_hallucinates(client):
    with session_scope() as session:
        session.add_all(
            [
                Ball(
                    match_id="demo", cycle_number=1, innings=1, seq=1,
                    over_number=1, ball_number=1, is_legal=True,
                    batter="R. Sharma", bowler="D. Chahar",
                    runs=6, extra_runs=0, wickets=0, ball_type="run",
                    commentary="Six!",
                ),
                Ball(
                    match_id="demo", cycle_number=1, innings=1, seq=2,
                    over_number=1, ball_number=2, is_legal=True,
                    batter="I. Kishan", bowler="D. Chahar",
                    runs=4, extra_runs=0, wickets=0, ball_type="run",
                    commentary="Four!",
                ),
            ]
        )

    ans_score = client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the current score?"},
    ).get_json()["answer"]
    assert "10/0" in ans_score

    ans_top = client.post(
        "/api/matches/demo/ask",
        json={"question": "Who is the top scorer?"},
    ).get_json()["answer"]
    assert "R. Sharma" in ans_top
    assert "6" in ans_top

    ans_crr = client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the current run rate?"},
    ).get_json()["answer"]
    assert "30.0" in ans_crr

    # Out-of-scope question must say unavailable
    ans_weather = client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the weather forecast and who won the toss?"},
    ).get_json()["answer"]
    assert "unavailable" in ans_weather.lower()


def test_native_websocket_live_and_replay_zero_duplicates(test_app):
    # Pre-generate 3 balls before connecting
    for _ in range(3):
        simulator.generate_next_ball("demo")

    port = 5099
    server_thread = threading.Thread(
        target=lambda: socketio.run(
            test_app,
            host="127.0.0.1",
            port=port,
            debug=False,
            use_reloader=False,
            allow_unsafe_werkzeug=True,
        ),
        daemon=True,
    )
    server_thread.start()
    time.sleep(0.8)

    # Connect two clients: one fresh (since=0), one reconnecting (since=1)
    ws_full = websocket.create_connection(f"ws://127.0.0.1:{port}/ws?matchId=demo&since=0", timeout=5)
    ws_replay = websocket.create_connection(f"ws://127.0.0.1:{port}/ws?matchId=demo&since=1", timeout=5)

    try:
        # Read initial replayed balls
        full_seqs = []
        for _ in range(3):
            msg = json.loads(ws_full.recv())
            assert msg["type"] == "ball"
            full_seqs.append(msg["seq"])

        replay_seqs = []
        for _ in range(2):
            msg = json.loads(ws_replay.recv())
            assert msg["type"] == "ball"
            replay_seqs.append(msg["seq"])

        assert full_seqs == [1, 2, 3]
        assert replay_seqs == [2, 3]

        # Now emit 2 live balls and measure delivery latency (< 1s!)
        for expected_seq in (4, 5):
            t0 = time.monotonic()
            simulator.generate_next_ball("demo")
            m1 = json.loads(ws_full.recv())
            m2 = json.loads(ws_replay.recv())
            latency = time.monotonic() - t0
            assert latency < 1.0, f"Latency exceeded 1s: {latency:.3f}s"
            assert m1["type"] == "ball" and m1["seq"] == expected_seq
            assert m2["type"] == "ball" and m2["seq"] == expected_seq
            full_seqs.append(m1["seq"])
            replay_seqs.append(m2["seq"])

        # Strict ordering, zero duplicates, zero losses
        assert full_seqs == [1, 2, 3, 4, 5]
        assert replay_seqs == [2, 3, 4, 5]
    finally:
        ws_full.close()
        ws_replay.close()


def test_admin_creation_and_overview_rbac(client):
    # Create a custom admin via seed helper
    admin_user, created = create_or_update_admin(
        name="Custom Admin",
        email="custom.admin@example.com",
        password="StrongAdminPassword!9",
    )
    assert created is True
    assert admin_user["role"] == "admin"

    # Confirm password is securely hashed (not plaintext)
    with session_scope() as session:
        row = session.get(User, int(admin_user["id"]))
        assert row.password_hash != "StrongAdminPassword!9"
        assert row.password_hash.startswith(("scrypt:", "pbkdf2:"))

    # Unauthenticated -> 401
    assert client.get("/api/admin/overview").status_code == 401

    # Fan -> 403
    fan_token, _ = _login(client, DEMO_FAN_EMAIL, DEMO_FAN_PASSWORD)
    assert (
        client.get(
            "/api/admin/overview", headers={"Authorization": f"Bearer {fan_token}"}
        ).status_code
        == 403
    )

    # Admin login -> 200 on /api/admin/overview and /simulate, no password hashes leaked
    admin_token, logged = _login(
        client, "custom.admin@example.com", "StrongAdminPassword!9"
    )
    assert logged["role"] == "admin"
    ov = client.get(
        "/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert ov.status_code == 200
    body = ov.get_json()
    assert body["metrics"]["total_admins"] >= 2
    assert all("password_hash" not in u for u in body["users"])


def test_cors_and_jwt_error_handlers_and_logout(client):
    # CORS preflight succeeds for both Vercel production and localhost dev
    for origin in (
        "https://krikbuzz-live-xi-pied.vercel.app",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ):
        opt = client.options(
            "/api/auth/login",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type,Authorization",
            },
        )
        assert opt.status_code == 200
        assert opt.headers.get("Access-Control-Allow-Origin") == origin
        assert "Authorization" in (opt.headers.get("Access-Control-Allow-Headers") or "")

    # Missing JWT -> 401 JSON with 'error' key
    missing = client.get("/api/auth/me")
    assert missing.status_code == 401
    assert "error" in missing.get_json()

    # Invalid JWT -> 401 JSON with 'error' key (NOT 422)
    invalid = client.get(
        "/api/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"}
    )
    assert invalid.status_code == 401
    assert "error" in invalid.get_json()

    # Logout endpoint -> 200 ok
    lo = client.post("/api/auth/logout")
    assert lo.status_code == 200
    assert lo.get_json()["status"] == "ok"


