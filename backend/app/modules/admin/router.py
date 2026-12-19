"""Developer 1 — Admin/Owner module router (foundation only)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.pagination import PaginatedData
from app.core.roles import UserRole
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.user import UserCreate, UserSummary
from app.services.user_service import create_user, list_users, to_user_summary

router = APIRouter(
    prefix="/admin",
    tags=["Admin / Owner (Developer 1)"],
)


@router.get("/overview", response_model=ApiResponse[dict])
def get_admin_overview(
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
) -> ApiResponse[dict]:
    """Protected foundation route verifying Admin/Owner authorization."""
    return ApiResponse(
        data={
            "module": "admin",
            "owner": "Developer 1",
            "authenticated_user_id": str(current_user.id),
            "status": "foundation_ready",
        },
        message="Admin/Owner module boundary verified.",
    )


@router.get("/users", response_model=ApiResponse[PaginatedData[UserSummary]])
def get_users(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    role: Optional[UserRole] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=120),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[UserSummary]]:
    """Paginated account directory enabling verification of all four roles."""
    items, total = list_users(db, page=page, page_size=page_size, role=role, search=search)
    return ApiResponse(
        data=PaginatedData[UserSummary](
            page=page,
            page_size=page_size,
            total=total,
            items=[to_user_summary(u) for u in items],
        )
    )


@router.post(
    "/users",
    response_model=ApiResponse[UserSummary],
    status_code=status.HTTP_201_CREATED,
)
def provision_user(
    payload: UserCreate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSummary]:
    """Create a user account for any of the four FirstGear roles."""
    user = create_user(db, payload)
    return ApiResponse(
        data=to_user_summary(user),
        message="User account created successfully.",
    )
