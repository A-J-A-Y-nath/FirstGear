"""Authentication API endpoints (/api/v1/auth/*)."""

from datetime import datetime
from typing import Tuple

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_token_context, get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    SetupAdminRequest,
    SetupStatusResponse,
    TokenResponse,
    UserRead,
)
from app.schemas.common import ApiResponse
from app.services.auth_service import (
    authenticate_user,
    register_learner_parent,
    revoke_token,
    setup_initial_admin,
)
from app.services.user_service import count_admins, to_user_read

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/setup-status", response_model=ApiResponse[SetupStatusResponse])
def get_setup_status(db: Session = Depends(get_db)) -> ApiResponse[SetupStatusResponse]:
    settings = get_settings()
    requires_admin = count_admins(db) == 0
    return ApiResponse(
        data=SetupStatusResponse(
            requires_initial_admin=requires_admin,
            setup_enabled=settings.allow_first_run_admin_setup and requires_admin,
        )
    )


@router.post(
    "/setup-admin",
    response_model=ApiResponse[UserRead],
    status_code=status.HTTP_201_CREATED,
)
def claim_initial_admin(
    payload: SetupAdminRequest,
    db: Session = Depends(get_db),
) -> ApiResponse[UserRead]:
    user = setup_initial_admin(db, payload)
    return ApiResponse(
        data=to_user_read(user),
        message="Initial Admin/Owner account created. You can now sign in.",
    )


@router.post(
    "/register",
    response_model=ApiResponse[TokenResponse],
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
) -> ApiResponse[TokenResponse]:
    """Public signup creating a unified Learner/Parent account only.

    Privileged roles (Admin/Owner, Office Staff, Instructor) must be provisioned
    by an Admin/Owner via /api/v1/admin/users.
    """
    token_data = register_learner_parent(db, payload)
    return ApiResponse(
        data=token_data,
        message="Account created and signed in successfully.",
    )


@router.post("/login", response_model=ApiResponse[TokenResponse])
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> ApiResponse[TokenResponse]:
    token_data = authenticate_user(db, payload.email, payload.password)
    return ApiResponse(data=token_data, message="Signed in successfully.")


@router.get("/me", response_model=ApiResponse[UserRead])
def read_current_user(current_user: User = Depends(get_current_user)) -> ApiResponse[UserRead]:
    return ApiResponse(data=to_user_read(current_user))


@router.post("/logout", response_model=ApiResponse[dict])
def logout(
    token_ctx: Tuple[User, str, datetime] = Depends(get_current_token_context),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    user, jti, expires_at = token_ctx
    revoke_token(db, jti=jti, user_id=user.id, expires_at=expires_at)
    return ApiResponse(
        data={"revoked": True},
        message="Signed out and token invalidated.",
    )
