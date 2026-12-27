"""Krikbuzz Live Flask + Flask-SocketIO + Native WebSocket (/ws) application entrypoint."""

import logging
import os
import re
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_sock import Sock

from config import Config
from database import ScopedSession, init_engine
from routes.admin import admin_bp
from routes.ai import ai_bp
from routes.auth import auth_bp
from routes.chat import chat_bp
from routes.matches import matches_bp
from routes.predictions import predictions_bp
from seed import seed_database
from services.simulator import simulator
from services.websocket import (
    handle_native_websocket,
    register_socketio_handlers,
    socketio,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def create_app(
    database_url: str | None = None,
    start_simulator: bool | None = None,
    testing: bool = False,
) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    app.config["TESTING"] = testing
    app.config["SOCK_SERVER_OPTIONS"] = {
        "ping_interval": 25,
        "cors_allowed_origins": "*",
    }

    # Explicit CORS allowlist for both production (Vercel) and localhost development
    allowed_origins = list(
        dict.fromkeys(
            [
                "https://krikbuzz-live-xi-pied.vercel.app",
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                *Config.CORS_ORIGINS,
                re.compile(r"^https://.*\.vercel\.app$"),
            ]
        )
    )
    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        supports_credentials=False,
    )

    jwt = JWTManager(app)

    @jwt.unauthorized_loader
    def jwt_missing_callback(reason):
        return jsonify({"error": reason or "Authorization token required."}), 401

    @jwt.invalid_token_loader
    def jwt_invalid_callback(reason):
        return jsonify({"error": reason or "Invalid authentication token."}), 401

    @jwt.expired_token_loader
    def jwt_expired_callback(_jwt_header, _jwt_payload):
        return jsonify({"error": "Session expired. Please sign in again."}), 401

    # Initialize DB & seed demo match + accounts
    db_url = database_url or Config.DATABASE_URL
    init_engine(db_url)
    seed_database()

    # Register blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(matches_bp)
    app.register_blueprint(predictions_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(ai_bp)

    # Health API (strict contract)
    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"}), 200

    # Global error handlers for clean JSON responses
    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(405)
    def method_not_allowed(_err):
        return jsonify({"error": "Method not allowed."}), 405

    @app.errorhandler(500)
    def internal_error(_err):
        return jsonify({"error": "Internal server error."}), 500

    @app.teardown_appcontext
    def remove_session(_exc=None):
        if ScopedSession is not None:
            ScopedSession.remove()

    # Bind Flask-SocketIO (used by React Socket.IO client)
    socketio.init_app(
        app,
        cors_allowed_origins="*",
        ping_timeout=60,
        ping_interval=25,
        allow_upgrades=True,
    )
    register_socketio_handlers()

    # Bind native WebSocket endpoint: /ws?matchId=:id&since=:seq
    sock = Sock(app)

    @sock.route("/ws")
    def ws_match_stream(ws):
        match_id = str(
            request.args.get("matchId") or request.args.get("match_id") or Config.DEMO_MATCH_ID
        ).strip()
        since_raw = request.args.get("since", "0")
        try:
            since_seq = int(since_raw)
        except (TypeError, ValueError):
            since_seq = 0
        handle_native_websocket(ws, match_id, since_seq)

    # Auto-start continuous demo simulator without duplicate processes
    should_start = Config.SIMULATOR_AUTO_START if start_simulator is None else start_simulator
    if should_start and not testing:
        if not app.debug or os.environ.get("WERKZEUG_RUN_MAIN") == "true":
            simulator.start()

    logger.info(
        "Krikbuzz Live initialized (db=%s, ai_provider=%s, auto_sim=%s)",
        db_url.split("://")[0],
        Config.AI_PROVIDER,
        should_start,
    )
    return app


app = None


if __name__ == "__main__":
    app = create_app(start_simulator=Config.SIMULATOR_AUTO_START)
    port = int(os.getenv("PORT", "5000"))
    socketio.run(
        app,
        host="0.0.0.0",
        port=port,
        debug=False,
        use_reloader=False,
        allow_unsafe_werkzeug=True,
    )
