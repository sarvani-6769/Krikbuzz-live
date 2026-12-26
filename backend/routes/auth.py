"""Authentication routes: signup, login, and current user profile."""

import re
from functools import wraps
from flask import Blueprint, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    get_jwt_identity,
    verify_jwt_in_request,
)
from sqlalchemy import select
from werkzeug.security import check_password_hash, generate_password_hash
from database import session_scope
from models import User

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def get_current_user_from_db():
    """Fetch the authenticated user directly from DB to enforce live role checks."""
    uid = get_jwt_identity()
    if uid is None:
        return None
    try:
        user_id = int(uid)
    except (TypeError, ValueError):
        return None
    with session_scope() as session:
        user = session.get(User, user_id)
        return user.to_dict() if user is not None else None


def role_required(*allowed_roles):
    """Server-side JWT + DB role enforcement decorator."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = get_current_user_from_db()
            if user is None:
                return jsonify({"error": "Authenticated user not found."}), 401
            if allowed_roles and user["role"] not in allowed_roles:
                return jsonify({"error": "Forbidden: insufficient permissions."}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


@auth_bp.post("/signup")
def signup():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    confirm_password = data.get("confirm_password")

    if not name or len(name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if not email or not _EMAIL_RE.match(email):
        return jsonify({"error": "Please provide a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400
    if confirm_password is not None and password != str(confirm_password):
        return jsonify({"error": "Passwords do not match."}), 400

    with session_scope() as session:
        existing = session.execute(
            select(User).where(User.email == email)
        ).scalar_one_or_none()
        if existing is not None:
            return jsonify({"error": "An account with this email already exists."}), 409

        # Always force new signups to 'fan' role server-side
        user = User(
            name=name,
            email=email,
            password_hash=generate_password_hash(password),
            role="fan",
        )
        session.add(user)
        session.flush()
        user_dict = user.to_dict()

    token = create_access_token(
        identity=user_dict["id"],
        additional_claims={
            "role": user_dict["role"],
            "name": user_dict["name"],
            "email": user_dict["email"],
        },
    )
    return jsonify({"token": token, "user": user_dict}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    with session_scope() as session:
        user = session.execute(
            select(User).where(User.email == email)
        ).scalar_one_or_none()
        if user is None or not check_password_hash(user.password_hash, password):
            return jsonify({"error": "Invalid email or password."}), 401
        user_dict = user.to_dict()

    token = create_access_token(
        identity=user_dict["id"],
        additional_claims={
            "role": user_dict["role"],
            "name": user_dict["name"],
            "email": user_dict["email"],
        },
    )
    return jsonify({"token": token, "user": user_dict}), 200


@auth_bp.get("/me")
@role_required("fan", "admin")
def me():
    user = get_current_user_from_db()
    return jsonify({"user": user}), 200
