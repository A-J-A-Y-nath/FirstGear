"""Password hashing (bcrypt) and JWT creation/verification utilities."""

from datetime import datetime, timedelta
from typing import Any, Dict, Tuple
from uuid import UUID, uuid4

import bcrypt
import jwt

from app.core.config import get_settings
from app.core.roles import UserRole
from app.utils.datetime import utc_now


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt with a random per-user salt."""
    password_bytes = plain_password.encode("utf-8")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(user_id: UUID, role: UserRole) -> Tuple[str, str, datetime]:
    """Create a signed JWT access token with unique jti and UTC expiration.

    Returns (encoded_token, jti, expires_at).
    """
    settings = get_settings()
    now = utc_now()
    expires_at = now + timedelta(minutes=settings.jwt_access_token_expire_minutes)
    jti = str(uuid4())

    payload: Dict[str, Any] = {
        "sub": str(user_id),
        "role": role.value,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "type": "access",
    }

    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expires_at


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate a signed JWT access token.

    Raises jwt.InvalidTokenError (or subclass ExpiredSignatureError) on failure.
    """
    settings = get_settings()
    payload = jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
        options={"require": ["sub", "exp", "jti", "role"]},
    )
    if payload.get("type") != "access":
        raise jwt.InvalidTokenError("Invalid token type.")
    return payload
