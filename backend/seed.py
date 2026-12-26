"""Database initialization and idempotent demo seed script."""

from werkzeug.security import generate_password_hash
from sqlalchemy import select
from config import Config
from database import create_tables, init_engine, session_scope
from models import Match, User

DEMO_FAN_EMAIL = "fan@krikbuzz.live"
DEMO_FAN_PASSWORD = "FanPassword123!"
DEMO_ADMIN_EMAIL = "admin@krikbuzz.live"
DEMO_ADMIN_PASSWORD = "AdminPassword123!"


def seed_database():
    """Ensure required demo match and demo user accounts exist."""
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

        # Seed a demo admin account (documented in README)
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


if __name__ == "__main__":
    init_engine(Config.DATABASE_URL)
    seed_database()
    print(f"Database initialized & seeded successfully ({Config.DATABASE_URL.split('://')[0]}).")
