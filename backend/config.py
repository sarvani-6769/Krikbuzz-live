import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")


def _is_loopback_host(host: str) -> bool:
    return host.strip().lower() in ("127.0.0.1", "localhost", "::1", "0.0.0.0")


def _build_database_url() -> str:
    on_render = os.getenv("RENDER", "").lower() in ("1", "true", "yes")
    explicit = os.getenv("DATABASE_URL", "").strip()
    if explicit:
        # Normalize MySQL driver prefixes for PyMySQL
        if explicit.startswith("mysql://"):
            explicit = explicit.replace("mysql://", "mysql+pymysql://", 1)
        elif explicit.startswith("mysql+mysqlconnector://"):
            explicit = explicit.replace("mysql+mysqlconnector://", "mysql+pymysql://", 1)
        # Never crash Render trying to reach a laptop's loopback MySQL
        if on_render and ("@127.0.0.1" in explicit or "@localhost" in explicit):
            local_sqlite = BASE_DIR / "krikbuzz_local.db"
            return f"sqlite:///{local_sqlite.as_posix()}"
        return explicit

    db_user = os.getenv("DB_USER", "").strip()
    db_password = os.getenv("DB_PASSWORD", "")
    db_host = os.getenv("DB_HOST", "127.0.0.1").strip()
    db_port = os.getenv("DB_PORT", "3306").strip()
    db_name = os.getenv("DB_NAME", "krikbuzz_live").strip()

    if db_user and db_password and not (on_render and _is_loopback_host(db_host)):
        encoded_pw = quote_plus(db_password)
        return f"mysql+pymysql://{db_user}:{encoded_pw}@{db_host}:{db_port}/{db_name}?charset=utf8mb4"

    # Safe local / cloud-bootstrap fallback when no reachable MySQL host is configured
    local_sqlite = BASE_DIR / "krikbuzz_local.db"
    return f"sqlite:///{local_sqlite.as_posix()}"


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "krikbuzz-live-dev-secret-change-me")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "krikbuzz-live-jwt-secret-change-me")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=24)

    DATABASE_URL = _build_database_url()
    CORS_ORIGINS = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
        ).split(",")
        if o.strip()
    ]

    DEMO_MATCH_ID = os.getenv("DEMO_MATCH_ID", "demo").strip() or "demo"
    DEMO_MAX_OVERS = int(os.getenv("DEMO_MAX_OVERS", "20"))

    SIMULATOR_AUTO_START = os.getenv("SIMULATOR_AUTO_START", "true").lower() in (
        "1",
        "true",
        "yes",
    )
    # Must be <= 3.0 seconds per specification (default 2.5s for headroom)
    SIMULATOR_INTERVAL_SECONDS = min(
        float(os.getenv("SIMULATOR_INTERVAL_SECONDS", "2.5")),
        3.0,
    )

    # AI Provider configuration (backend only)
    AI_PROVIDER = os.getenv("AI_PROVIDER", "fallback").strip().lower()
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()

    # Chat rate limit
    CHAT_RATE_LIMIT_COUNT = 5
    CHAT_RATE_LIMIT_WINDOW_SECONDS = 10
