"""Reusable FastAPI authentication and RBAC authorization dependencies.

Every module router MUST import and use `get_current_user`, `require_roles`,
or `require_permission` from this module rather than reimplementing auth.
"""

from datetime import datetime, timezone
from typing import Callable, Tuple
from uuid import UUID

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.roles import UserRole, has_permission
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User
from app.services.auth_service import is_token_revoked
from app.services.user_service import get_user_by_id

bearer_scheme = HTTPBearer(auto_error=False)


def _extract_token_and_payload(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Tuple[User, dict]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(
            code="AUTH_REQUIRED",
            message="Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise AppError(
            code="TOKEN_EXPIRED",
            message="Your session has expired. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Invalid authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    jti = payload.get("jti", "")
    if not jti or is_token_revoked(db, jti):
        raise AppError(
            code="TOKEN_REVOKED",
            message="This session has been signed out. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        user_id = UUID(str(payload["sub"]))
    except ValueError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Malformed token subject.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    user = get_user_by_id(db, user_id)
    if user is None:
        raise AppError(
            code="USER_NOT_FOUND",
            message="Authenticated account no longer exists.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.is_active:
        raise AppError(
            code="ACCOUNT_DISABLED",
            message="This account has been deactivated.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    return user, payload


def get_current_user(
    ctx: Tuple[User, dict] = Depends(_extract_token_and_payload),
) -> User:
    return ctx[0]


def get_current_token_context(
    ctx: Tuple[User, dict] = Depends(_extract_token_and_payload),
) -> Tuple[User, str, datetime]:
    user, payload = ctx
    expires_at = datetime.fromtimestamp(int(payload["exp"]), tz=timezone.utc)
    return user, str(payload["jti"]), expires_at


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Dependency factory enforcing one or more allowed roles."""

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise AppError(
                code="FORBIDDEN",
                message="You do not have permission to access this resource.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency


def require_permission(permission: str) -> Callable[[User], User]:
    """Dependency factory enforcing a named permission from app.core.roles."""

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if not has_permission(current_user.role, permission):
            raise AppError(
                code="FORBIDDEN",
                message="You do not have the required permission for this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency
