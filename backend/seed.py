"""Database initialization and idempotent demo/admin seed script."""

import os
import re
from werkzeug.security import generate_password_hash
from sqlalchemy import select
from config import Config
from database import create_tables, init_engine, session_scope
from models import Match, User

DEMO_FAN_EMAIL = "fan@krikbuzz.live"
DEMO_FAN_PASSWORD = "FanPassword123!"
DEMO_ADMIN_EMAIL = "admin@krikbuzz.live"
DEMO_ADMIN_PASSWORD = "AdminPassword123!"

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def create_or_update_admin(
    name: str,
    email: str,
    password: str,
    update_existing: bool = True,
) -> tuple[dict, bool]:
    """
    Securely create (or promote/update) an admin user with a hashed password.
    Returns (user_dict, created_flag).
    """
    clean_name = name.strip()
    clean_email = email.strip().lower()

    if len(clean_name) < 2:
        raise ValueError("Admin name must be at least 2 characters.")
    if not _EMAIL_RE.match(clean_email):
        raise ValueError("Please provide a valid email address.")
    if len(password) < 8:
        raise ValueError("Admin password must be at least 8 characters long.")

    password_hash = generate_password_hash(password)

    with session_scope() as session:
        existing = session.execute(
            select(User).where(User.email == clean_email)
        ).scalar_one_or_none()

        if existing is not None:
            if not update_existing:
                return existing.to_dict(), False
            existing.name = clean_name
            existing.role = "admin"
            existing.password_hash = password_hash
            session.flush()
            return existing.to_dict(), False

        admin = User(
            name=clean_name,
            email=clean_email,
            password_hash=password_hash,
            role="admin",
        )
        session.add(admin)
        session.flush()
        return admin.to_dict(), True


def seed_database():
    """Ensure required demo match, demo accounts, and optional env-configured admin exist."""
    create_tables()
    with session_scope() as session:
        demo_match = session.get(Match, Config.DEMO_MATCH_ID)
        if demo_match is None:
            demo_match = Match(
                id=Config.DEMO_MATCH_ID,
                team_one="Mumbai Mavericks",
                team_two="Chennai Challengers",
                status="live",
                current_innings=1,
                cycle_number=1,
                max_overs=Config.DEMO_MAX_OVERS,
            )
            session.add(demo_match)

        # Seed a demo fan account (documented in README)
        fan = session.execute(
            select(User).where(User.email == DEMO_FAN_EMAIL)
        ).scalar_one_or_none()
        if fan is None:
            session.add(
                User(
                    name="Demo Fan",
                    email=DEMO_FAN_EMAIL,
                    password_hash=generate_password_hash(DEMO_FAN_PASSWORD),
                    role="fan",
                )
            )

        # Seed the default demo admin account (documented in README)
        admin = session.execute(
            select(User).where(User.email == DEMO_ADMIN_EMAIL)
        ).scalar_one_or_none()
        if admin is None:
            session.add(
                User(
                    name="Match Admin",
                    email=DEMO_ADMIN_EMAIL,
                    password_hash=generate_password_hash(DEMO_ADMIN_PASSWORD),
                    role="admin",
                )
            )

    # Optionally seed a custom admin account from environment variables
    custom_admin_email = os.getenv("ADMIN_EMAIL", "").strip()
    custom_admin_password = os.getenv("ADMIN_PASSWORD", "")
    custom_admin_name = os.getenv("ADMIN_NAME", "Site Admin").strip() or "Site Admin"
    if custom_admin_email and custom_admin_password:
        create_or_update_admin(
            name=custom_admin_name,
            email=custom_admin_email,
            password=custom_admin_password,
            update_existing=False,
        )


if __name__ == "__main__":
    init_engine(Config.DATABASE_URL)
    seed_database()
    print(f"Database initialized & seeded successfully ({Config.DATABASE_URL.split('://')[0]}).")
