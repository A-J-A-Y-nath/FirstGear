"""Authentication service handling login, token revocation, and first-run admin setup."""

from datetime import datetime
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.core.security import create_access_token, verify_password
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.schemas.auth import RegisterRequest, SetupAdminRequest, TokenResponse
from app.schemas.user import UserCreate
from app.services.user_service import count_admins, create_user, get_user_by_email, to_user_read
from app.utils.datetime import utc_now


def authenticate_user(db: Session, email: str, password: str) -> TokenResponse:
    """Validate user credentials and issue a signed JWT access token."""
    user = get_user_by_email(db, email)
    if user is None or not verify_password(password, user.password_hash):
        raise AppError(
            code="INVALID_CREDENTIALS",
            message="Invalid email address or password.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.is_active:
        raise AppError(
            code="ACCOUNT_DISABLED",
            message="This account has been deactivated. Contact your administrator.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    user.last_login_at = utc_now()
    db.add(user)
    db.commit()
    db.refresh(user)

    settings = get_settings()
    token, _jti, _expires_at = create_access_token(user.id, user.role)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=settings.jwt_access_token_expire_minutes * 60,
        user=to_user_read(user),
    )


def is_token_revoked(db: Session, jti: str) -> bool:
    stmt = select(RevokedToken.id).where(RevokedToken.jti == jti)
    return db.execute(stmt).scalar_one_or_none() is not None


def revoke_token(db: Session, jti: str, user_id: UUID, expires_at: datetime) -> None:
    if is_token_revoked(db, jti):
        return
    record = RevokedToken(
        jti=jti,
        user_id=user_id,
        expires_at=expires_at,
        revoked_at=utc_now(),
    )
    db.add(record)
    db.commit()


def setup_initial_admin(db: Session, payload: SetupAdminRequest) -> User:
    """One-time bootstrap creating the first Admin/Owner account when none exists."""
    settings = get_settings()
    if not settings.allow_first_run_admin_setup:
        raise AppError(
            code="SETUP_DISABLED",
            message="First-run admin setup is disabled. Use the CLI seed command instead.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if count_admins(db) > 0:
        raise AppError(
            code="ADMIN_ALREADY_EXISTS",
            message="An Admin/Owner account has already been initialized.",
            status_code=status.HTTP_409_CONFLICT,
        )

    return create_user(
        db,
        UserCreate(
            email=payload.email,
            full_name=payload.full_name,
            password=payload.password,
            role=UserRole.ADMIN_OWNER,
        ),
    )


def register_learner_parent(db: Session, payload: RegisterRequest) -> TokenResponse:
    """Public self-registration strictly creating a unified Learner/Parent account."""
    user = create_user(
        db,
        UserCreate(
            email=payload.email,
            full_name=payload.full_name,
            password=payload.password,
            role=UserRole.LEARNER_PARENT,
        ),
    )
    user.last_login_at = utc_now()
    db.add(user)
    db.commit()
    db.refresh(user)

    settings = get_settings()
    token, _jti, _expires_at = create_access_token(user.id, user.role)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=settings.jwt_access_token_expire_minutes * 60,
        user=to_user_read(user),
    )
