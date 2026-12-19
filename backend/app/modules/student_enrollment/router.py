"""FastAPI routers for Student & Enrollment Management (/api/v1).

All endpoints reuse shared JWT authentication (`get_current_user`), RBAC
(`require_roles`), `ApiResponse`, and `PaginatedData` envelopes.
"""

from datetime import date
from typing import List, Optional, Union
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.pagination import PaginatedData
from app.core.roles import UserRole
from app.db.session import get_db
from app.models.user import User
from app.modules.student_enrollment.constants import (
    DocumentStatus,
    EnquirySource,
    EnquiryStatus,
    EnrollmentStatus,
    VehicleCategory,
)
from app.modules.student_enrollment.permissions import (
    ensure_can_access_learner_documents,
    ensure_can_view_enrollment,
    ensure_can_view_learner,
    is_admin_or_staff,
)
from app.modules.student_enrollment.schemas import (
    CourseCreate,
    CourseRead,
    CourseUpdate,
    DocumentStatusUpdate,
    DocumentTypeCreate,
    DocumentTypeRead,
    DocumentTypeUpdate,
    EnquiryConvertRequest,
    EnquiryConvertResponse,
    EnquiryCreate,
    EnquiryDetailRead,
    EnquiryStatsRead,
    EnquirySummaryRead,
    EnquiryUpdate,
    EnrollmentCreate,
    EnrollmentRead,
    EnrollmentUpdate,
    FollowUpCreate,
    LearnerCreate,
    LearnerDetailRead,
    LearnerDocumentRead,
    LearnerInstructorRead,
    LearnerSelfUpdate,
    LearnerSummaryRead,
    LearnerUpdate,
    StaffOption,
    TrialCreate,
    TrialUpdate,
)
from app.modules.student_enrollment import services
from app.schemas.common import ApiResponse

router = APIRouter()


# ---------------------------------------------------------------------------
# Module-scoped Staff / Instructor Options (for CRM & assignment dropdowns)
# ---------------------------------------------------------------------------
staff_router = APIRouter(
    prefix="/student-enrollment",
    tags=["Student & Enrollment — Lookups"],
)


@staff_router.get("/staff-options", response_model=ApiResponse[List[StaffOption]])
def get_staff_options(
    role: Optional[UserRole] = Query(default=None),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[StaffOption]]:
    rows = services.list_staff_options(db, role=role)
    return ApiResponse(data=[StaffOption.model_validate(u) for u in rows])


# ---------------------------------------------------------------------------
# Courses
# ---------------------------------------------------------------------------
courses_router = APIRouter(prefix="/courses", tags=["Courses"])


@courses_router.get("", response_model=ApiResponse[PaginatedData[CourseRead]])
def list_courses(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    include_inactive: bool = Query(default=False),
    vehicle_category: Optional[VehicleCategory] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[CourseRead]]:
    allow_inactive = include_inactive and is_admin_or_staff(current_user)
    items, total = services.list_courses(
        db,
        page=page,
        page_size=page_size,
        include_inactive=allow_inactive,
        vehicle_category=vehicle_category,
        search=search,
    )
    return ApiResponse(
        data=PaginatedData[CourseRead](
            page=page,
            page_size=page_size,
            total=total,
            items=[CourseRead.model_validate(c) for c in items],
        )
    )


@courses_router.get("/{course_id}", response_model=ApiResponse[CourseRead])
def get_course(
    course_id: UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[CourseRead]:
    course = services.get_course_or_404(db, course_id)
    return ApiResponse(data=CourseRead.model_validate(course))


@courses_router.post(
    "",
    response_model=ApiResponse[CourseRead],
    status_code=status.HTTP_201_CREATED,
)
def create_course(
    payload: CourseCreate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[CourseRead]:
    course = services.create_course(db, payload)
    return ApiResponse(data=CourseRead.model_validate(course), message="Course created.")


@courses_router.patch("/{course_id}", response_model=ApiResponse[CourseRead])
def update_course(
    course_id: UUID,
    payload: CourseUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[CourseRead]:
    course = services.update_course(db, course_id, payload)
    return ApiResponse(data=CourseRead.model_validate(course), message="Course updated.")


@courses_router.post("/{course_id}/toggle-active", response_model=ApiResponse[CourseRead])
def toggle_course_active(
    course_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[CourseRead]:
    course = services.toggle_course_active(db, course_id)
    state_label = "activated" if course.is_active else "deactivated"
    return ApiResponse(data=CourseRead.model_validate(course), message=f"Course {state_label}.")


# ---------------------------------------------------------------------------
# Enquiries & CRM
# ---------------------------------------------------------------------------
enquiries_router = APIRouter(prefix="/enquiries", tags=["Enquiries & CRM"])


@enquiries_router.get("/summary", response_model=ApiResponse[EnquiryStatsRead])
def get_enquiry_summary(
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryStatsRead]:
    return ApiResponse(data=services.get_enquiry_stats(db))


@enquiries_router.get("", response_model=ApiResponse[PaginatedData[EnquirySummaryRead]])
def list_enquiries(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: Optional[str] = Query(default=None, max_length=120),
    status_filter: Optional[EnquiryStatus] = Query(default=None, alias="status"),
    source: Optional[EnquirySource] = Query(default=None),
    interested_vehicle: Optional[VehicleCategory] = Query(default=None),
    assigned_staff_id: Optional[UUID] = Query(default=None),
    overdue_only: bool = Query(default=False),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[EnquirySummaryRead]]:
    items, total = services.list_enquiries(
        db,
        page=page,
        page_size=page_size,
        search=search,
        enquiry_status=status_filter,
        source=source,
        interested_vehicle=interested_vehicle,
        assigned_staff_id=assigned_staff_id,
        overdue_only=overdue_only,
    )
    return ApiResponse(
        data=PaginatedData[EnquirySummaryRead](
            page=page,
            page_size=page_size,
            total=total,
            items=items,
        )
    )


@enquiries_router.post(
    "",
    response_model=ApiResponse[EnquiryDetailRead],
    status_code=status.HTTP_201_CREATED,
)
def create_enquiry(
    payload: EnquiryCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    detail = services.create_enquiry(db, payload, created_by=current_user)
    return ApiResponse(data=detail, message="Enquiry created successfully.")


@enquiries_router.get("/{enquiry_id}", response_model=ApiResponse[EnquiryDetailRead])
def get_enquiry(
    enquiry_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    enquiry = services.get_enquiry_or_404(db, enquiry_id, load_children=True)
    return ApiResponse(data=services.serialize_enquiry_detail(db, enquiry))


@enquiries_router.patch("/{enquiry_id}", response_model=ApiResponse[EnquiryDetailRead])
def update_enquiry(
    enquiry_id: UUID,
    payload: EnquiryUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    return ApiResponse(
        data=services.update_enquiry(db, enquiry_id, payload),
        message="Enquiry updated.",
    )


@enquiries_router.post(
    "/{enquiry_id}/follow-ups",
    response_model=ApiResponse[EnquiryDetailRead],
    status_code=status.HTTP_201_CREATED,
)
def add_follow_up(
    enquiry_id: UUID,
    payload: FollowUpCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    return ApiResponse(
        data=services.add_follow_up(db, enquiry_id, payload, staff_user=current_user),
        message="Follow-up recorded.",
    )


@enquiries_router.post(
    "/{enquiry_id}/trials",
    response_model=ApiResponse[EnquiryDetailRead],
    status_code=status.HTTP_201_CREATED,
)
def schedule_trial(
    enquiry_id: UUID,
    payload: TrialCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    return ApiResponse(
        data=services.schedule_trial(db, enquiry_id, payload, created_by=current_user),
        message="Trial lesson scheduled.",
    )


@enquiries_router.patch(
    "/{enquiry_id}/trials/{trial_id}",
    response_model=ApiResponse[EnquiryDetailRead],
)
def update_trial(
    enquiry_id: UUID,
    trial_id: UUID,
    payload: TrialUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryDetailRead]:
    return ApiResponse(
        data=services.update_trial(db, enquiry_id, trial_id, payload),
        message="Trial lesson updated.",
    )


@enquiries_router.post(
    "/{enquiry_id}/convert",
    response_model=ApiResponse[EnquiryConvertResponse],
    status_code=status.HTTP_201_CREATED,
)
def convert_enquiry(
    enquiry_id: UUID,
    payload: EnquiryConvertRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnquiryConvertResponse]:
    result = services.convert_enquiry_to_enrollment(db, enquiry_id, payload, created_by=current_user)
    msg = (
        "Enquiry converted reusing existing learner profile."
        if result.reused_existing_learner
        else "Enquiry converted to learner profile."
    )
    return ApiResponse(data=result, message=msg)


# ---------------------------------------------------------------------------
# Learners
# ---------------------------------------------------------------------------
learners_router = APIRouter(prefix="/learners", tags=["Learners"])


@learners_router.get(
    "",
    response_model=ApiResponse[PaginatedData[Union[LearnerSummaryRead, LearnerInstructorRead]]],
)
def list_learners(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: Optional[str] = Query(default=None, max_length=120),
    vehicle_preference: Optional[VehicleCategory] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)
    ),
    db: Session = Depends(get_db),
):
    items, total = services.list_learners(
        db,
        current_user=current_user,
        page=page,
        page_size=page_size,
        search=search,
        vehicle_preference=vehicle_preference,
        is_active=is_active,
    )
    return ApiResponse(
        data=PaginatedData(
            page=page,
            page_size=page_size,
            total=total,
            items=items,
        )
    )


@learners_router.get("/me", response_model=ApiResponse[Optional[LearnerDetailRead]])
def get_my_learner_profile(
    current_user: User = Depends(
        require_roles(UserRole.LEARNER_PARENT, UserRole.ADMIN_OWNER)
    ),
    db: Session = Depends(get_db),
) -> ApiResponse[Optional[LearnerDetailRead]]:
    learner = services.get_learner_by_user_id(db, current_user.id)
    if learner is None:
        return ApiResponse(data=None, message="No learner profile linked to this account yet.")
    return ApiResponse(data=services.serialize_learner_detail(db, learner))


@learners_router.patch("/me", response_model=ApiResponse[LearnerDetailRead])
def update_my_learner_profile(
    payload: LearnerSelfUpdate,
    current_user: User = Depends(require_roles(UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerDetailRead]:
    return ApiResponse(
        data=services.update_own_learner_profile(db, current_user, payload),
        message="Profile updated.",
    )


@learners_router.post(
    "",
    response_model=ApiResponse[LearnerDetailRead],
    status_code=status.HTTP_201_CREATED,
)
def create_learner(
    payload: LearnerCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerDetailRead]:
    return ApiResponse(
        data=services.create_learner(db, payload, created_by=current_user),
        message="Learner profile created.",
    )


@learners_router.get(
    "/{learner_id}",
    response_model=ApiResponse[Union[LearnerDetailRead, LearnerInstructorRead]],
)
def get_learner(
    learner_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    learner = services.get_learner_or_404(db, learner_id)
    ensure_can_view_learner(current_user, learner)
    if current_user.role == UserRole.INSTRUCTOR:
        return ApiResponse(data=services.serialize_learner_instructor(db, learner))
    return ApiResponse(data=services.serialize_learner_detail(db, learner))


@learners_router.patch("/{learner_id}", response_model=ApiResponse[LearnerDetailRead])
def update_learner(
    learner_id: UUID,
    payload: LearnerUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerDetailRead]:
    return ApiResponse(
        data=services.update_learner(db, learner_id, payload),
        message="Learner profile updated.",
    )


# ---------------------------------------------------------------------------
# Enrollments
# ---------------------------------------------------------------------------
enrollments_router = APIRouter(prefix="/enrollments", tags=["Enrollments"])


@enrollments_router.get("", response_model=ApiResponse[PaginatedData[EnrollmentRead]])
def list_enrollments(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    learner_id: Optional[UUID] = Query(default=None),
    course_id: Optional[UUID] = Query(default=None),
    status_filter: Optional[EnrollmentStatus] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[EnrollmentRead]]:
    items, total = services.list_enrollments(
        db,
        current_user=current_user,
        page=page,
        page_size=page_size,
        learner_id=learner_id,
        course_id=course_id,
        enrollment_status=status_filter,
        search=search,
    )
    return ApiResponse(
        data=PaginatedData[EnrollmentRead](
            page=page,
            page_size=page_size,
            total=total,
            items=items,
        )
    )


@enrollments_router.post(
    "",
    response_model=ApiResponse[EnrollmentRead],
    status_code=status.HTTP_201_CREATED,
)
def create_enrollment(
    payload: EnrollmentCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnrollmentRead]:
    return ApiResponse(
        data=services.create_enrollment(db, payload, created_by=current_user),
        message="Enrollment created.",
    )


@enrollments_router.get("/{enrollment_id}", response_model=ApiResponse[EnrollmentRead])
def get_enrollment(
    enrollment_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[EnrollmentRead]:
    enrollment = services.get_enrollment_or_404(db, enrollment_id)
    ensure_can_view_enrollment(current_user, enrollment)
    return ApiResponse(data=services._serialize_enrollment(db, enrollment))


@enrollments_router.patch("/{enrollment_id}", response_model=ApiResponse[EnrollmentRead])
def update_enrollment(
    enrollment_id: UUID,
    payload: EnrollmentUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[EnrollmentRead]:
    return ApiResponse(
        data=services.update_enrollment(db, enrollment_id, payload),
        message="Enrollment updated.",
    )


# ---------------------------------------------------------------------------
# Document Types & Documents
# ---------------------------------------------------------------------------
documents_router = APIRouter(tags=["Learner Documents"])


@documents_router.get("/document-types", response_model=ApiResponse[List[DocumentTypeRead]])
def list_document_types(
    include_inactive: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[DocumentTypeRead]]:
    allow_inactive = include_inactive and is_admin_or_staff(current_user)
    rows = services.list_document_types(db, include_inactive=allow_inactive)
    return ApiResponse(data=[DocumentTypeRead.model_validate(r) for r in rows])


@documents_router.post(
    "/document-types",
    response_model=ApiResponse[DocumentTypeRead],
    status_code=status.HTTP_201_CREATED,
)
def create_document_type(
    payload: DocumentTypeCreate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[DocumentTypeRead]:
    row = services.create_document_type(db, payload)
    return ApiResponse(data=DocumentTypeRead.model_validate(row), message="Document type created.")


@documents_router.patch("/document-types/{type_id}", response_model=ApiResponse[DocumentTypeRead])
def update_document_type(
    type_id: UUID,
    payload: DocumentTypeUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER)),
    db: Session = Depends(get_db),
) -> ApiResponse[DocumentTypeRead]:
    row = services.update_document_type(db, type_id, payload)
    return ApiResponse(data=DocumentTypeRead.model_validate(row), message="Document type updated.")


@documents_router.get("/documents", response_model=ApiResponse[PaginatedData[LearnerDocumentRead]])
def list_all_documents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: Optional[DocumentStatus] = Query(default=None, alias="status"),
    document_type_id: Optional[UUID] = Query(default=None),
    learner_id: Optional[UUID] = Query(default=None),
    search: Optional[str] = Query(default=None, max_length=120),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[PaginatedData[LearnerDocumentRead]]:
    items, total = services.list_all_documents(
        db,
        page=page,
        page_size=page_size,
        doc_status=status_filter,
        document_type_id=document_type_id,
        learner_id=learner_id,
        search=search,
    )
    return ApiResponse(
        data=PaginatedData[LearnerDocumentRead](
            page=page,
            page_size=page_size,
            total=total,
            items=items,
        )
    )


@documents_router.get(
    "/learners/{learner_id}/documents",
    response_model=ApiResponse[List[LearnerDocumentRead]],
)
def list_learner_documents(
    learner_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[LearnerDocumentRead]]:
    learner = services.get_learner_or_404(db, learner_id)
    ensure_can_access_learner_documents(current_user, learner)
    return ApiResponse(data=services.list_learner_documents(db, learner.id))


@documents_router.post(
    "/learners/{learner_id}/documents",
    response_model=ApiResponse[LearnerDocumentRead],
    status_code=status.HTTP_201_CREATED,
)
async def upload_learner_document(
    learner_id: UUID,
    document_type_id: UUID = Form(...),
    document_number: Optional[str] = Form(default=None),
    expires_at: Optional[date] = Form(default=None),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerDocumentRead]:
    learner = services.get_learner_or_404(db, learner_id)
    ensure_can_access_learner_documents(current_user, learner)
    doc = await services.upload_learner_document(
        db=db,
        learner=learner,
        document_type_id=document_type_id,
        file=file,
        uploaded_by=current_user,
        document_number=document_number,
        expires_at=expires_at,
    )
    return ApiResponse(data=doc, message="Document uploaded successfully.")


@documents_router.get("/documents/{document_id}/download")
def download_document(
    document_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    doc = services.get_document_or_404(db, document_id)
    ensure_can_access_learner_documents(current_user, doc.learner)
    file_path = services.resolve_document_download(doc)
    return FileResponse(
        path=file_path,
        media_type=doc.mime_type or "application/octet-stream",
        filename=doc.original_filename,
    )


@documents_router.patch(
    "/documents/{document_id}/status",
    response_model=ApiResponse[LearnerDocumentRead],
)
def update_document_status(
    document_id: UUID,
    payload: DocumentStatusUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerDocumentRead]:
    return ApiResponse(
        data=services.update_document_status(db, document_id, payload, reviewer=current_user),
        message="Document status updated.",
    )


router.include_router(staff_router)
router.include_router(courses_router)
router.include_router(enquiries_router)
router.include_router(learners_router)
router.include_router(enrollments_router)
router.include_router(documents_router)
