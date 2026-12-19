"""Shared user data-access and business-logic service."""

from typing import Optional, Tuple
from uuid import UUID

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.roles import ROLE_LABELS, ROLE_PERMISSIONS, UserRole
from app.core.security import hash_password
from app.models.user import User
from app.schemas.auth import UserRead
from app.schemas.user import UserCreate, UserSummary


def to_user_read(user: User) -> UserRead:
    return UserRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        role_label=ROLE_LABELS[user.role],
        permissions=sorted(ROLE_PERMISSIONS.get(user.role, frozenset())),
        is_active=user.is_active,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def to_user_summary(user: User) -> UserSummary:
    return UserSummary(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        role_label=ROLE_LABELS[user.role],
        is_active=user.is_active,
        last_login_at=user.last_login_at,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    normalized = email.strip().lower()
    stmt = select(User).where(func.lower(User.email) == normalized)
    return db.execute(stmt).scalar_one_or_none()


def get_user_by_id(db: Session, user_id: UUID) -> Optional[User]:
    stmt = select(User).where(User.id == user_id)
    return db.execute(stmt).scalar_one_or_none()


def count_admins(db: Session) -> int:
    stmt = select(func.count(User.id)).where(User.role == UserRole.ADMIN_OWNER)
    return int(db.execute(stmt).scalar_one())


def list_users(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    role: Optional[UserRole] = None,
    search: Optional[str] = None,
) -> Tuple[list[User], int]:
    stmt = select(User)
    count_stmt = select(func.count(User.id))

    if role is not None:
        stmt = stmt.where(User.role == role)
        count_stmt = count_stmt.where(User.role == role)

    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        condition = or_(
            func.lower(User.email).like(pattern),
            func.lower(User.full_name).like(pattern),
        )
        stmt = stmt.where(condition)
        count_stmt = count_stmt.where(condition)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(User.created_at.desc()).offset(offset).limit(page_size)
    items = list(db.execute(stmt).scalars().all())
    return items, total


def create_user(db: Session, payload: UserCreate) -> User:
    normalized_email = payload.email.strip().lower()
    if get_user_by_email(db, normalized_email) is not None:
        raise AppError(
            code="EMAIL_ALREADY_EXISTS",
            message="An account with this email address already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
