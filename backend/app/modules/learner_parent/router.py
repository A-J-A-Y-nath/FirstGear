"""Developer 4 — Learner/Parent shared module router (foundation only).

Learner and Parent intentionally share one role, one account, one permission set,
and one dashboard. Do not split this into separate parent endpoints.
"""

from fastapi import APIRouter, Depends

from app.api.deps import require_roles
from app.core.roles import UserRole
from app.models.user import User
from app.modules.learner_parent.practice_tests_router import router as practice_tests_router
from app.schemas.common import ApiResponse

router = APIRouter(
    prefix="/learner-parent",
    tags=["Learner / Parent (Developer 4)"],
)


@router.get("/overview", response_model=ApiResponse[dict])
def get_learner_parent_overview(
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
) -> ApiResponse[dict]:
    """Protected foundation route verifying Learner/Parent authorization."""
    return ApiResponse(
        data={
            "module": "learner_parent",
            "owner": "Developer 4",
            "authenticated_user_id": str(current_user.id),
            "status": "foundation_ready",
        },
        message="Learner/Parent module boundary verified.",
    )
router.include_router(practice_tests_router)