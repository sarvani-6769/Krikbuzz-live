from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from database import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_utc(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="fan", index=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    predictions = relationship("Prediction", back_populates="user", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="user", cascade="all, delete-orphan")
    leaderboard_entries = relationship("Leaderboard", back_populates="user", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": str(self.id),
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "created_at": iso_utc(self.created_at),
        }


class Match(Base):
    __tablename__ = "matches"

    id = Column(String(64), primary_key=True)
    team_one = Column(String(120), nullable=False)
    team_two = Column(String(120), nullable=False)
    status = Column(String(32), nullable=False, default="live", index=True)
    current_innings = Column(Integer, nullable=False, default=1)
    cycle_number = Column(Integer, nullable=False, default=1)
    max_overs = Column(Integer, nullable=False, default=20)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    balls = relationship("Ball", back_populates="match", cascade="all, delete-orphan")
    predictions = relationship("Prediction", back_populates="match", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="match", cascade="all, delete-orphan")
    leaderboard_entries = relationship("Leaderboard", back_populates="match", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "team_one": self.team_one,
            "team_two": self.team_two,
            "status": self.status,
            "current_innings": self.current_innings,
            "cycle_number": self.cycle_number,
            "max_overs": self.max_overs,
            "created_at": iso_utc(self.created_at),
        }


class Ball(Base):
    __tablename__ = "balls"

    id = Column(Integer, primary_key=True, autoincrement=True)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), nullable=False)
    cycle_number = Column(Integer, nullable=False, default=1)
    innings = Column(Integer, nullable=False, default=1)
    seq = Column(Integer, nullable=False)
    over_number = Column(Integer, nullable=False)
    ball_number = Column(Integer, nullable=False)
    is_legal = Column(Boolean, nullable=False, default=True)
    batter = Column(String(120), nullable=False)
    bowler = Column(String(120), nullable=False)
    runs = Column(Integer, nullable=False, default=0)
    extra_runs = Column(Integer, nullable=False, default=0)
    wickets = Column(Integer, nullable=False, default=0)
    ball_type = Column(String(32), nullable=False)
    commentary = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    match = relationship("Match", back_populates="balls")

    __table_args__ = (
        UniqueConstraint("match_id", "seq", name="uq_balls_match_seq"),
        Index("idx_balls_match_innings_over", "match_id", "cycle_number", "innings", "over_number"),
        Index("idx_balls_match_seq", "match_id", "seq"),
    )

    def to_dict(self):
        total = int(self.runs) + int(self.extra_runs)
        if self.wickets > 0:
            label = "W"
        elif self.ball_type == "wide":
            label = "Wd" if self.extra_runs <= 1 else f"{self.extra_runs}Wd"
        elif self.ball_type == "no-ball":
            label = "Nb" if total <= 1 else f"{total}Nb"
        else:
            label = str(self.runs)

        return {
            "type": "ball",
            "id": self.id,
            "matchId": self.match_id,
            "match_id": self.match_id,
            "cycle_number": self.cycle_number,
            "innings": self.innings,
            "seq": self.seq,
            "over": self.over_number,
            "over_number": self.over_number,
            "ball": self.ball_number,
            "ball_number": self.ball_number,
            "is_legal": bool(self.is_legal),
            "batter": self.batter,
            "bowler": self.bowler,
            "runs": self.runs,
            "extra_runs": self.extra_runs,
            "total_runs": total,
            "wickets": self.wickets,
            "ball_type": self.ball_type,
            "outcome": label,
            "commentary": self.commentary,
            "created_at": iso_utc(self.created_at),
            "timestamp": iso_utc(self.created_at),
        }


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), nullable=False)
    cycle_number = Column(Integer, nullable=False, default=1)
    innings = Column(Integer, nullable=False)
    over_number = Column(Integer, nullable=False)
    bucket = Column(String(16), nullable=False)
    points = Column(Integer, nullable=True, default=None)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    user = relationship("User", back_populates="predictions")
    match = relationship("Match", back_populates="predictions")

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "match_id",
            "cycle_number",
            "innings",
            "over_number",
            name="uq_predictions_user_over",
        ),
        Index(
            "idx_predictions_lookup",
            "match_id",
            "cycle_number",
            "innings",
            "over_number",
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": str(self.user_id),
            "match_id": self.match_id,
            "cycle_number": self.cycle_number,
            "innings": self.innings,
            "over": self.over_number,
            "over_number": self.over_number,
            "bucket": self.bucket,
            "points": self.points,
            "created_at": iso_utc(self.created_at),
        }


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    user = relationship("User", back_populates="chat_messages")
    match = relationship("Match", back_populates="chat_messages")

    __table_args__ = (Index("idx_chat_match_created", "match_id", "created_at"),)

    def to_dict(self, username: str | None = None):
        return {
            "type": "chat",
            "id": self.id,
            "user_id": str(self.user_id),
            "user": username or (self.user.name if self.user else "Fan"),
            "match_id": self.match_id,
            "matchId": self.match_id,
            "text": self.message,
            "message": self.message,
            "created_at": iso_utc(self.created_at),
            "timestamp": iso_utc(self.created_at),
        }


class Leaderboard(Base):
    __tablename__ = "leaderboard"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    match_id = Column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), nullable=False)
    total_points = Column(Integer, nullable=False, default=0)
    correct_predictions = Column(Integer, nullable=False, default=0)

    user = relationship("User", back_populates="leaderboard_entries")
    match = relationship("Match", back_populates="leaderboard_entries")

    __table_args__ = (
        UniqueConstraint("user_id", "match_id", name="uq_leaderboard_user_match"),
        Index("idx_leaderboard_ranking", "match_id", "total_points", "correct_predictions"),
    )

    def to_dict(self, rank: int = 0, name: str | None = None):
        return {
            "rank": rank,
            "user_id": str(self.user_id),
            "name": name or (self.user.name if self.user else "Fan"),
            "match_id": self.match_id,
            "total_points": self.total_points,
            "correct_predictions": self.correct_predictions,
        }
