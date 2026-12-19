"""FastAPI routes for Online Practice Tests (mounted under /api/v1/learner-parent)."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.pagination import PaginatedData
from app.core.roles import UserRole
from app.db.session import get_db
from app.models.user import User
from app.modules.learner_parent import practice_test_service as service
from app.modules.learner_parent.practice_test_models import (
    AttemptStatus,
    QuestionCategory,
    QuestionDifficulty,
)
from app.modules.learner_parent.practice_test_schemas import (
    AttemptDetailRead,
    AttemptStartRequest,
    AttemptSubmitRequest,
    AttemptSummaryRead,
    LearnerReadinessRead,
    QuestionCreate,
    QuestionRead,
    QuestionUpdate,
    TemplateCreate,
    TemplateRead,
    TemplateUpdate,
)
from app.schemas.common import ApiResponse

router = APIRouter(
    prefix="/practice-tests",
    tags=["Practice Tests (Developer 4)"],
)


# ---------------------------------------------------------------------------
# Question Bank Management (Admin / Office Staff only)
# ---------------------------------------------------------------------------


@router.get("/questions", response_model=ApiResponse[PaginatedData[QuestionRead]])
def list_practice_questions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    category: Optional[QuestionCategory] = Query(default=None),
    difficulty: Optional[QuestionDifficulty] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=120),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[QuestionRead]]:
    items, total = service.list_questions(
        db,
        page=page,
        page_size=page_size,
        category=category,
        difficulty=difficulty,
        is_active=is_active,
        search=search,
    )
    return ApiResponse(
        data=PaginatedData[QuestionRead](
            page=page,
            page_size=page_size,
            total=total,
            items=[QuestionRead.model_validate(q) for q in items],
        )
    )


@router.post(
    "/questions",
    response_model=ApiResponse[QuestionRead],
    status_code=status.HTTP_201_CREATED,
)
def create_practice_question(
    payload: QuestionCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[QuestionRead]:
    question = service.create_question(db, payload, actor=current_user)
    return ApiResponse(
        data=QuestionRead.model_validate(question),
        message="Practice question created successfully.",
    )


@router.get("/questions/{question_id}", response_model=ApiResponse[QuestionRead])
def get_practice_question(
    question_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[QuestionRead]:
    question = service.get_question(db, question_id)
    return ApiResponse(data=QuestionRead.model_validate(question))


@router.patch("/questions/{question_id}", response_model=ApiResponse[QuestionRead])
def update_practice_question(
    question_id: UUID,
    payload: QuestionUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[QuestionRead]:
    question = service.update_question(db, question_id, payload)
    return ApiResponse(
        data=QuestionRead.model_validate(question),
        message="Practice question updated successfully.",
    )


@router.delete("/questions/{question_id}", response_model=ApiResponse[QuestionRead])
def archive_practice_question(
    question_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[QuestionRead]:
    question = service.archive_question(db, question_id)
    return ApiResponse(
        data=QuestionRead.model_validate(question),
        message="Practice question archived successfully.",
    )


# ---------------------------------------------------------------------------
# Practice Test Templates
# ---------------------------------------------------------------------------


@router.get("/templates", response_model=ApiResponse[PaginatedData[TemplateRead]])
def list_practice_templates(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    category: Optional[QuestionCategory] = Query(default=None),
    include_inactive: bool = Query(default=False),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.LEARNER_PARENT)
    ),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[TemplateRead]]:
    allow_inactive = include_inactive and current_user.role in (
        UserRole.ADMIN_OWNER,
        UserRole.OFFICE_STAFF,
    )
    items, total = service.list_templates(
        db,
        page=page,
        page_size=page_size,
        include_inactive=allow_inactive,
        category=category,
    )
    return ApiResponse(
        data=PaginatedData[TemplateRead](
            page=page,
            page_size=page_size,
            total=total,
            items=[TemplateRead.model_validate(t) for t in items],
        )
    )


@router.post(
    "/templates",
    response_model=ApiResponse[TemplateRead],
    status_code=status.HTTP_201_CREATED,
)
def create_practice_template(
    payload: TemplateCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[TemplateRead]:
    template = service.create_template(db, payload, actor=current_user)
    return ApiResponse(
        data=TemplateRead.model_validate(template),
        message="Practice test template created successfully.",
    )


@router.patch("/templates/{template_id}", response_model=ApiResponse[TemplateRead])
def update_practice_template(
    template_id: UUID,
    payload: TemplateUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[TemplateRead]:
    template = service.update_template(db, template_id, payload)
    return ApiResponse(
        data=TemplateRead.model_validate(template),
        message="Practice test template updated successfully.",
    )


# ---------------------------------------------------------------------------
# Learner Attempts, Review, History & Readiness
# ---------------------------------------------------------------------------


@router.post(
    "/attempts",
    response_model=ApiResponse[AttemptDetailRead],
    status_code=status.HTTP_201_CREATED,
)
def start_practice_attempt(
    payload: AttemptStartRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[AttemptDetailRead]:
    attempt = service.start_attempt(db, payload, user=current_user)
    return ApiResponse(
        data=service.serialize_attempt_detail(attempt),
        message="Practice test attempt started.",
    )


@router.get("/attempts", response_model=ApiResponse[PaginatedData[AttemptSummaryRead]])
def list_practice_attempts(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user_id: Optional[UUID] = Query(default=None),
    status_filter: Optional[AttemptStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[AttemptSummaryRead]]:
    items, total = service.list_attempts(
        db,
        user=current_user,
        page=page,
        page_size=page_size,
        target_user_id=user_id,
        status_filter=status_filter,
    )
    return ApiResponse(
        data=PaginatedData[AttemptSummaryRead](
            page=page,
            page_size=page_size,
            total=total,
            items=[AttemptSummaryRead.model_validate(a) for a in items],
        )
    )


@router.get("/attempts/{attempt_id}", response_model=ApiResponse[AttemptDetailRead])
def get_practice_attempt(
    attempt_id: UUID,
    incorrect_only: bool = Query(default=False),
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[AttemptDetailRead]:
    detail = service.get_attempt_detail(
        db,
        attempt_id=attempt_id,
        user=current_user,
        incorrect_only=incorrect_only,
    )
    return ApiResponse(data=detail)


@router.post("/attempts/{attempt_id}/submit", response_model=ApiResponse[AttemptDetailRead])
def submit_practice_attempt(
    attempt_id: UUID,
    payload: AttemptSubmitRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[AttemptDetailRead]:
    detail = service.submit_attempt(db, attempt_id=attempt_id, payload=payload, user=current_user)
    return ApiResponse(
        data=detail,
        message="Practice test submitted and scored.",
    )


@router.get("/readiness", response_model=ApiResponse[LearnerReadinessRead])
def get_practice_readiness(
    user_id: Optional[UUID] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerReadinessRead]:
    summary = service.get_learner_readiness(db, user=current_user, target_user_id=user_id)
    return ApiResponse(data=summary)