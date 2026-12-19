"""Developer 3 — Instructor module router (foundation only)."""

from fastapi import APIRouter, Depends

from app.api.deps import require_roles
from app.core.roles import UserRole
from app.models.user import User
from app.schemas.common import ApiResponse

router = APIRouter(
    prefix="/instructor",
    tags=["Instructor (Developer 3)"],
)


@router.get("/overview", response_model=ApiResponse[dict])
def get_instructor_overview(
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.INSTRUCTOR)),
) -> ApiResponse[dict]:
    """Protected foundation route verifying Instructor authorization."""
    return ApiResponse(
        data={
            "module": "instructor",
            "owner": "Developer 3",
            "authenticated_user_id": str(current_user.id),
            "status": "foundation_ready",
        },
        message="Instructor module boundary verified.",
    )
