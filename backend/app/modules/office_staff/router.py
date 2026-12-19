"""Developer 2 — Office Staff module router (foundation only)."""

from fastapi import APIRouter, Depends

from app.api.deps import require_roles
from app.core.roles import UserRole
from app.models.user import User
from app.schemas.common import ApiResponse

router = APIRouter(
    prefix="/office-staff",
    tags=["Office Staff (Developer 2)"],
)


@router.get("/overview", response_model=ApiResponse[dict])
def get_office_staff_overview(
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
) -> ApiResponse[dict]:
    """Protected foundation route verifying Office Staff authorization."""
    return ApiResponse(
        data={
            "module": "office_staff",
            "owner": "Developer 2",
            "authenticated_user_id": str(current_user.id),
            "status": "foundation_ready",
        },
        message="Office Staff module boundary verified.",
    )
