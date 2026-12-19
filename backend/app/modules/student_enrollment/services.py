"""Business logic services for Student & Enrollment Management."""

from datetime import date, datetime
from decimal import Decimal
from typing import Dict, Iterable, List, Optional, Tuple
from uuid import UUID

from fastapi import UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.models.user import User
from app.modules.student_enrollment.constants import (
    DocumentStatus,
    EnquirySource,
    EnquiryStatus,
    EnrollmentStatus,
    TrialOutcome,
    VehicleCategory,
)
from app.modules.student_enrollment.interfaces import (
    CreditAllocationRequest,
    FinanceEnrollmentChargeRequest,
    get_finance_billing_adapter,
    get_lesson_credit_service_adapter,
)
from app.modules.student_enrollment.models import (
    Course,
    DocumentTypeConfig,
    Enquiry,
    EnquiryFollowUp,
    Enrollment,
    Learner,
    LearnerDocument,
    TrialLesson,
)
from app.modules.student_enrollment.schemas import (
    CourseCreate,
    CourseUpdate,
    DocumentStatusUpdate,
    DocumentTypeCreate,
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
    FollowUpRead,
    LearnerCreate,
    LearnerDetailRead,
    LearnerDocumentRead,
    LearnerInstructorRead,
    LearnerSelfUpdate,
    LearnerSummaryRead,
    LearnerUpdate,
    TrialCreate,
    TrialRead,
    TrialUpdate,
)
from app.modules.student_enrollment.storage import (
    delete_private_file,
    get_private_file_path,
    save_private_upload,
)
from app.schemas.user import UserCreate
from app.services.user_service import create_user
from app.utils.datetime import ensure_utc, utc_now


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------
def _generate_code(db: Session, model, column_name: str, prefix: str) -> str:
    """Generate sequential readable codes like ENQ-2026-0001."""
    year = utc_now().year
    full_prefix = f"{prefix}-{year}-"
    col = getattr(model, column_name)
    stmt = select(col).where(col.like(f"{full_prefix}%")).order_by(col.desc()).limit(1)
    latest = db.execute(stmt).scalar_one_or_none()
    seq = 1
    if latest:
        try:
            seq = int(str(latest).rsplit("-", 1)[-1]) + 1
        except ValueError:
            seq = 1
    return f"{full_prefix}{seq:04d}"


def _user_name_map(db: Session, user_ids: Iterable[Optional[UUID]]) -> Dict[UUID, str]:
    ids = {uid for uid in user_ids if uid is not None}
    if not ids:
        return {}
    rows = db.execute(select(User.id, User.full_name).where(User.id.in_(ids))).all()
    return {row[0]: row[1] for row in rows}


def _course_name_map(db: Session, course_ids: Iterable[Optional[UUID]]) -> Dict[UUID, str]:
    ids = {cid for cid in course_ids if cid is not None}
    if not ids:
        return {}
    rows = db.execute(select(Course.id, Course.name).where(Course.id.in_(ids))).all()
    return {row[0]: row[1] for row in rows}


def _is_overdue(enquiry: Enquiry) -> bool:
    if enquiry.next_follow_up_at is None:
        return False
    if enquiry.status in (EnquiryStatus.CONVERTED, EnquiryStatus.LOST):
        return False
    return ensure_utc(enquiry.next_follow_up_at) < utc_now()


def _validate_user_exists(
    db: Session,
    user_id: Optional[UUID],
    allowed_roles: Optional[Tuple[UserRole, ...]] = None,
    label: str = "User",
) -> Optional[User]:
    if user_id is None:
        return None
    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None:
        raise AppError(
            code="USER_NOT_FOUND",
            message=f"{label} not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if allowed_roles and user.role not in allowed_roles:
        raise AppError(
            code="INVALID_ROLE_ASSIGNMENT",
            message=f"{label} does not have an allowed role for this assignment.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return user


# ---------------------------------------------------------------------------
# Staff & Instructor lookup
# ---------------------------------------------------------------------------
def list_staff_options(db: Session, role: Optional[UserRole] = None) -> List[User]:
    allowed = (UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)
    stmt = select(User).where(User.is_active.is_(True))
    if role is not None:
        if role not in allowed:
            raise AppError(
                code="INVALID_ROLE_FILTER",
                message="Only staff or instructor roles can be queried here.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        stmt = stmt.where(User.role == role)
    else:
        stmt = stmt.where(User.role.in_(allowed))
    stmt = stmt.order_by(User.full_name.asc())
    return list(db.execute(stmt).scalars().all())


# ---------------------------------------------------------------------------
# Courses
# ---------------------------------------------------------------------------
def list_courses(
    db: Session,
    page: int = 1,
    page_size: int = 50,
    include_inactive: bool = False,
    vehicle_category: Optional[VehicleCategory] = None,
    search: Optional[str] = None,
) -> Tuple[List[Course], int]:
    stmt = select(Course)
    count_stmt = select(func.count(Course.id))

    if not include_inactive:
        stmt = stmt.where(Course.is_active.is_(True))
        count_stmt = count_stmt.where(Course.is_active.is_(True))

    if vehicle_category is not None:
        stmt = stmt.where(Course.vehicle_category == vehicle_category)
        count_stmt = count_stmt.where(Course.vehicle_category == vehicle_category)

    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(Course.name).like(pattern),
            func.lower(Course.code).like(pattern),
            func.lower(func.coalesce(Course.description, "")).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(Course.display_order.asc(), Course.name.asc()).offset(offset).limit(page_size)
    return list(db.execute(stmt).scalars().all()), total


def get_course_or_404(db: Session, course_id: UUID) -> Course:
    course = db.execute(select(Course).where(Course.id == course_id)).scalar_one_or_none()
    if course is None:
        raise AppError(
            code="COURSE_NOT_FOUND",
            message="Course not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return course


def create_course(db: Session, payload: CourseCreate) -> Course:
    code = payload.code.strip().lower()
    exists = db.execute(select(Course.id).where(Course.code == code)).scalar_one_or_none()
    if exists is not None:
        raise AppError(
            code="COURSE_CODE_EXISTS",
            message=f"A course with code '{code}' already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )

    course = Course(
        **payload.model_dump(exclude={"code"}),
        code=code,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


def update_course(db: Session, course_id: UUID, payload: CourseUpdate) -> Course:
    course = get_course_or_404(db, course_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(course, field, value)
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


def toggle_course_active(db: Session, course_id: UUID) -> Course:
    course = get_course_or_404(db, course_id)
    course.is_active = not course.is_active
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


# ---------------------------------------------------------------------------
# Document Types
# ---------------------------------------------------------------------------
def list_document_types(db: Session, include_inactive: bool = False) -> List[DocumentTypeConfig]:
    stmt = select(DocumentTypeConfig)
    if not include_inactive:
        stmt = stmt.where(DocumentTypeConfig.is_active.is_(True))
    stmt = stmt.order_by(DocumentTypeConfig.display_order.asc(), DocumentTypeConfig.label.asc())
    return list(db.execute(stmt).scalars().all())


def get_document_type_or_404(db: Session, type_id: UUID) -> DocumentTypeConfig:
    row = db.execute(
        select(DocumentTypeConfig).where(DocumentTypeConfig.id == type_id)
    ).scalar_one_or_none()
    if row is None:
        raise AppError(
            code="DOCUMENT_TYPE_NOT_FOUND",
            message="Document type not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return row


def create_document_type(db: Session, payload: DocumentTypeCreate) -> DocumentTypeConfig:
    code = payload.code.strip().lower()
    exists = db.execute(
        select(DocumentTypeConfig.id).where(DocumentTypeConfig.code == code)
    ).scalar_one_or_none()
    if exists is not None:
        raise AppError(
            code="DOCUMENT_TYPE_EXISTS",
            message=f"Document type '{code}' already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )
    row = DocumentTypeConfig(**payload.model_dump(exclude={"code"}), code=code)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def update_document_type(
    db: Session,
    type_id: UUID,
    payload: DocumentTypeUpdate,
) -> DocumentTypeConfig:
    row = get_document_type_or_404(db, type_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(row, field, value)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


# ---------------------------------------------------------------------------
# Enquiries, Follow-Ups & Trials
# ---------------------------------------------------------------------------
def _to_enquiry_summary(
    enquiry: Enquiry,
    user_names: Dict[UUID, str],
    course_names: Dict[UUID, str],
    follow_up_count: int = 0,
    trial_count: int = 0,
) -> EnquirySummaryRead:
    return EnquirySummaryRead(
        id=enquiry.id,
        enquiry_code=enquiry.enquiry_code,
        full_name=enquiry.full_name,
        phone=enquiry.phone,
        email=enquiry.email,
        source=enquiry.source,
        interested_vehicle=enquiry.interested_vehicle,
        interested_course_id=enquiry.interested_course_id,
        interested_course_name=course_names.get(enquiry.interested_course_id)
        if enquiry.interested_course_id
        else None,
        learners_licence_status=enquiry.learners_licence_status,
        pickup_required=enquiry.pickup_required,
        pickup_location=enquiry.pickup_location,
        notes=enquiry.notes,
        assigned_staff_id=enquiry.assigned_staff_id,
        assigned_staff_name=user_names.get(enquiry.assigned_staff_id)
        if enquiry.assigned_staff_id
        else None,
        status=enquiry.status,
        enquiry_date=enquiry.enquiry_date,
        next_follow_up_at=enquiry.next_follow_up_at,
        is_follow_up_overdue=_is_overdue(enquiry),
        converted_learner_id=enquiry.converted_learner_id,
        converted_at=enquiry.converted_at,
        lost_reason=enquiry.lost_reason,
        follow_up_count=follow_up_count,
        trial_count=trial_count,
        created_at=enquiry.created_at,
        updated_at=enquiry.updated_at,
    )


def get_enquiry_or_404(db: Session, enquiry_id: UUID, load_children: bool = False) -> Enquiry:
    stmt = select(Enquiry).where(Enquiry.id == enquiry_id)
    if load_children:
        stmt = stmt.options(
            selectinload(Enquiry.follow_ups),
            selectinload(Enquiry.trial_lessons),
        )
    enquiry = db.execute(stmt).scalar_one_or_none()
    if enquiry is None:
        raise AppError(
            code="ENQUIRY_NOT_FOUND",
            message="Enquiry not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return enquiry


def serialize_enquiry_detail(db: Session, enquiry: Enquiry) -> EnquiryDetailRead:
    user_ids = [enquiry.assigned_staff_id]
    user_ids.extend(f.staff_id for f in enquiry.follow_ups)
    user_ids.extend(t.instructor_id for t in enquiry.trial_lessons)
    user_names = _user_name_map(db, user_ids)
    course_names = _course_name_map(db, [enquiry.interested_course_id])
    summary = _to_enquiry_summary(
        enquiry,
        user_names=user_names,
        course_names=course_names,
        follow_up_count=len(enquiry.follow_ups),
        trial_count=len(enquiry.trial_lessons),
    )
    follow_ups = [
        FollowUpRead(
            id=f.id,
            enquiry_id=f.enquiry_id,
            staff_id=f.staff_id,
            staff_name=user_names.get(f.staff_id) if f.staff_id else None,
            channel=f.channel,
            summary=f.summary,
            outcome=f.outcome,
            contacted_at=f.contacted_at,
            next_follow_up_at=f.next_follow_up_at,
            is_completed=f.is_completed,
            created_at=f.created_at,
            updated_at=f.updated_at,
        )
        for f in enquiry.follow_ups
    ]
    trials = [
        TrialRead(
            id=t.id,
            enquiry_id=t.enquiry_id,
            scheduled_date=t.scheduled_date,
            scheduled_time=t.scheduled_time,
            vehicle_category=t.vehicle_category,
            instructor_id=t.instructor_id,
            instructor_name=user_names.get(t.instructor_id) if t.instructor_id else None,
            pickup_required=t.pickup_required,
            pickup_location=t.pickup_location,
            outcome=t.outcome,
            feedback=t.feedback,
            created_at=t.created_at,
            updated_at=t.updated_at,
        )
        for t in enquiry.trial_lessons
    ]
    return EnquiryDetailRead(
        **summary.model_dump(),
        follow_ups=follow_ups,
        trial_lessons=trials,
    )


def list_enquiries(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    enquiry_status: Optional[EnquiryStatus] = None,
    source: Optional[EnquirySource] = None,
    interested_vehicle: Optional[VehicleCategory] = None,
    assigned_staff_id: Optional[UUID] = None,
    overdue_only: bool = False,
) -> Tuple[List[EnquirySummaryRead], int]:
    stmt = select(Enquiry)
    count_stmt = select(func.count(Enquiry.id))

    if enquiry_status is not None:
        stmt = stmt.where(Enquiry.status == enquiry_status)
        count_stmt = count_stmt.where(Enquiry.status == enquiry_status)
    if source is not None:
        stmt = stmt.where(Enquiry.source == source)
        count_stmt = count_stmt.where(Enquiry.source == source)
    if interested_vehicle is not None:
        stmt = stmt.where(Enquiry.interested_vehicle == interested_vehicle)
        count_stmt = count_stmt.where(Enquiry.interested_vehicle == interested_vehicle)
    if assigned_staff_id is not None:
        stmt = stmt.where(Enquiry.assigned_staff_id == assigned_staff_id)
        count_stmt = count_stmt.where(Enquiry.assigned_staff_id == assigned_staff_id)
    if overdue_only:
        now = utc_now()
        cond = (
            Enquiry.next_follow_up_at.is_not(None)
            & (Enquiry.next_follow_up_at < now)
            & Enquiry.status.not_in([EnquiryStatus.CONVERTED, EnquiryStatus.LOST])
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(Enquiry.full_name).like(pattern),
            func.lower(Enquiry.phone).like(pattern),
            func.lower(Enquiry.enquiry_code).like(pattern),
            func.lower(func.coalesce(Enquiry.email, "")).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(Enquiry.created_at.desc()).offset(offset).limit(page_size)
    rows = list(db.execute(stmt).scalars().all())

    enquiry_ids = [r.id for r in rows]
    fu_counts: Dict[UUID, int] = {}
    tr_counts: Dict[UUID, int] = {}
    if enquiry_ids:
        fu_rows = db.execute(
            select(EnquiryFollowUp.enquiry_id, func.count(EnquiryFollowUp.id))
            .where(EnquiryFollowUp.enquiry_id.in_(enquiry_ids))
            .group_by(EnquiryFollowUp.enquiry_id)
        ).all()
        fu_counts = {r[0]: int(r[1]) for r in fu_rows}

        tr_rows = db.execute(
            select(TrialLesson.enquiry_id, func.count(TrialLesson.id))
            .where(TrialLesson.enquiry_id.in_(enquiry_ids))
            .group_by(TrialLesson.enquiry_id)
        ).all()
        tr_counts = {r[0]: int(r[1]) for r in tr_rows}

    user_names = _user_name_map(db, [r.assigned_staff_id for r in rows])
    course_names = _course_name_map(db, [r.interested_course_id for r in rows])
    items = [
        _to_enquiry_summary(
            r,
            user_names=user_names,
            course_names=course_names,
            follow_up_count=fu_counts.get(r.id, 0),
            trial_count=tr_counts.get(r.id, 0),
        )
        for r in rows
    ]
    return items, total


def get_enquiry_stats(db: Session) -> EnquiryStatsRead:
    rows = db.execute(
        select(Enquiry.status, func.count(Enquiry.id)).group_by(Enquiry.status)
    ).all()
    counts = {r[0]: int(r[1]) for r in rows}
    overdue = int(
        db.execute(
            select(func.count(Enquiry.id)).where(
                Enquiry.next_follow_up_at.is_not(None),
                Enquiry.next_follow_up_at < utc_now(),
                Enquiry.status.not_in([EnquiryStatus.CONVERTED, EnquiryStatus.LOST]),
            )
        ).scalar_one()
    )
    return EnquiryStatsRead(
        total=sum(counts.values()),
        new_count=counts.get(EnquiryStatus.NEW, 0),
        contacted_count=counts.get(EnquiryStatus.CONTACTED, 0),
        trial_scheduled_count=counts.get(EnquiryStatus.TRIAL_SCHEDULED, 0),
        trial_completed_count=counts.get(EnquiryStatus.TRIAL_COMPLETED, 0),
        converted_count=counts.get(EnquiryStatus.CONVERTED, 0),
        lost_count=counts.get(EnquiryStatus.LOST, 0),
        overdue_follow_ups=overdue,
    )


def create_enquiry(db: Session, payload: EnquiryCreate, created_by: User) -> EnquiryDetailRead:
    if payload.interested_course_id is not None:
        get_course_or_404(db, payload.interested_course_id)
    _validate_user_exists(
        db,
        payload.assigned_staff_id,
        allowed_roles=(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF),
        label="Assigned staff member",
    )

    enquiry = Enquiry(
        enquiry_code=_generate_code(db, Enquiry, "enquiry_code", "ENQ"),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        source=payload.source,
        interested_vehicle=payload.interested_vehicle,
        interested_course_id=payload.interested_course_id,
        learners_licence_status=payload.learners_licence_status,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location.strip() if payload.pickup_location else None,
        notes=payload.notes.strip() if payload.notes else None,
        assigned_staff_id=payload.assigned_staff_id or created_by.id,
        status=EnquiryStatus.NEW,
        enquiry_date=payload.enquiry_date or utc_now(),
        next_follow_up_at=payload.next_follow_up_at,
        created_by_id=created_by.id,
    )
    db.add(enquiry)
    db.commit()
    return serialize_enquiry_detail(db, get_enquiry_or_404(db, enquiry.id, load_children=True))


def update_enquiry(db: Session, enquiry_id: UUID, payload: EnquiryUpdate) -> EnquiryDetailRead:
    enquiry = get_enquiry_or_404(db, enquiry_id, load_children=True)
    data = payload.model_dump(exclude_unset=True)

    if "interested_course_id" in data and data["interested_course_id"] is not None:
        get_course_or_404(db, data["interested_course_id"])
    if "assigned_staff_id" in data and data["assigned_staff_id"] is not None:
        _validate_user_exists(
            db,
            data["assigned_staff_id"],
            allowed_roles=(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF),
            label="Assigned staff member",
        )
    if "email" in data and data["email"]:
        data["email"] = data["email"].strip().lower()

    for field, value in data.items():
        setattr(enquiry, field, value)

    db.add(enquiry)
    db.commit()
    return serialize_enquiry_detail(db, get_enquiry_or_404(db, enquiry_id, load_children=True))


def add_follow_up(
    db: Session,
    enquiry_id: UUID,
    payload: FollowUpCreate,
    staff_user: User,
) -> EnquiryDetailRead:
    enquiry = get_enquiry_or_404(db, enquiry_id)
    follow_up = EnquiryFollowUp(
        enquiry_id=enquiry.id,
        staff_id=staff_user.id,
        channel=payload.channel,
        summary=payload.summary.strip(),
        outcome=payload.outcome.strip() if payload.outcome else None,
        contacted_at=payload.contacted_at or utc_now(),
        next_follow_up_at=payload.next_follow_up_at,
        is_completed=payload.is_completed,
    )
    db.add(follow_up)

    if payload.next_follow_up_at is not None:
        enquiry.next_follow_up_at = payload.next_follow_up_at
    if payload.status_update is not None:
        enquiry.status = payload.status_update
    elif enquiry.status == EnquiryStatus.NEW:
        enquiry.status = EnquiryStatus.CONTACTED

    db.add(enquiry)
    db.commit()
    return serialize_enquiry_detail(db, get_enquiry_or_404(db, enquiry.id, load_children=True))


def schedule_trial(
    db: Session,
    enquiry_id: UUID,
    payload: TrialCreate,
    created_by: User,
) -> EnquiryDetailRead:
    enquiry = get_enquiry_or_404(db, enquiry_id)
    _validate_user_exists(
        db,
        payload.instructor_id,
        allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
        label="Instructor",
    )
    trial = TrialLesson(
        enquiry_id=enquiry.id,
        scheduled_date=payload.scheduled_date,
        scheduled_time=payload.scheduled_time.strip(),
        vehicle_category=payload.vehicle_category,
        instructor_id=payload.instructor_id,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location.strip() if payload.pickup_location else enquiry.pickup_location,
        outcome=TrialOutcome.SCHEDULED,
        feedback=payload.feedback.strip() if payload.feedback else None,
        created_by_id=created_by.id,
    )
    db.add(trial)

    if enquiry.status in (EnquiryStatus.NEW, EnquiryStatus.CONTACTED):
        enquiry.status = EnquiryStatus.TRIAL_SCHEDULED
        db.add(enquiry)

    db.commit()
    return serialize_enquiry_detail(db, get_enquiry_or_404(db, enquiry.id, load_children=True))


def update_trial(
    db: Session,
    enquiry_id: UUID,
    trial_id: UUID,
    payload: TrialUpdate,
) -> EnquiryDetailRead:
    enquiry = get_enquiry_or_404(db, enquiry_id)
    trial = db.execute(
        select(TrialLesson).where(
            TrialLesson.id == trial_id,
            TrialLesson.enquiry_id == enquiry_id,
        )
    ).scalar_one_or_none()
    if trial is None:
        raise AppError(
            code="TRIAL_NOT_FOUND",
            message="Trial lesson not found for this enquiry.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    data = payload.model_dump(exclude_unset=True)
    if "instructor_id" in data and data["instructor_id"] is not None:
        _validate_user_exists(
            db,
            data["instructor_id"],
            allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
            label="Instructor",
        )
    for field, value in data.items():
        setattr(trial, field, value)
    db.add(trial)

    if trial.outcome in (
        TrialOutcome.COMPLETED_INTERESTED,
        TrialOutcome.COMPLETED_NOT_INTERESTED,
    ) and enquiry.status in (
        EnquiryStatus.NEW,
        EnquiryStatus.CONTACTED,
        EnquiryStatus.TRIAL_SCHEDULED,
    ):
        enquiry.status = EnquiryStatus.TRIAL_COMPLETED
        db.add(enquiry)

    db.commit()
    return serialize_enquiry_detail(db, get_enquiry_or_404(db, enquiry.id, load_children=True))


# ---------------------------------------------------------------------------
# Learners
# ---------------------------------------------------------------------------
def get_learner_or_404(db: Session, learner_id: UUID) -> Learner:
    learner = db.execute(select(Learner).where(Learner.id == learner_id)).scalar_one_or_none()
    if learner is None:
        raise AppError(
            code="LEARNER_NOT_FOUND",
            message="Learner profile not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return learner


def get_learner_by_user_id(db: Session, user_id: UUID) -> Optional[Learner]:
    return db.execute(select(Learner).where(Learner.user_id == user_id)).scalar_one_or_none()


def serialize_learner_detail(db: Session, learner: Learner) -> LearnerDetailRead:
    user_names = _user_name_map(
        db,
        [learner.preferred_instructor_id, learner.assigned_instructor_id],
    )
    course_names = _course_name_map(db, [learner.course_preference_id])
    enr_count = int(
        db.execute(
            select(func.count(Enrollment.id)).where(Enrollment.learner_id == learner.id)
        ).scalar_one()
    )
    doc_count = int(
        db.execute(
            select(func.count(LearnerDocument.id)).where(LearnerDocument.learner_id == learner.id)
        ).scalar_one()
    )
    return LearnerDetailRead(
        id=learner.id,
        learner_code=learner.learner_code,
        user_id=learner.user_id,
        source_enquiry_id=learner.source_enquiry_id,
        full_name=learner.full_name,
        phone=learner.phone,
        email=learner.email,
        date_of_birth=learner.date_of_birth,
        gender=learner.gender,
        address=learner.address,
        city=learner.city,
        emergency_contact_name=learner.emergency_contact_name,
        emergency_contact_phone=learner.emergency_contact_phone,
        emergency_contact_relation=learner.emergency_contact_relation,
        vehicle_preference=learner.vehicle_preference,
        course_preference_id=learner.course_preference_id,
        course_preference_name=course_names.get(learner.course_preference_id)
        if learner.course_preference_id
        else None,
        driving_experience=learner.driving_experience,
        learners_licence_status=learner.learners_licence_status,
        learners_licence_number=learner.learners_licence_number,
        learners_licence_issued_at=learner.learners_licence_issued_at,
        learners_licence_expires_at=learner.learners_licence_expires_at,
        preferred_start_date=learner.preferred_start_date,
        preferred_instructor_id=learner.preferred_instructor_id,
        preferred_instructor_name=user_names.get(learner.preferred_instructor_id)
        if learner.preferred_instructor_id
        else None,
        assigned_instructor_id=learner.assigned_instructor_id,
        assigned_instructor_name=user_names.get(learner.assigned_instructor_id)
        if learner.assigned_instructor_id
        else None,
        woman_instructor_preferred=learner.woman_instructor_preferred,
        pickup_required=learner.pickup_required,
        pickup_location=learner.pickup_location,
        notes=learner.notes,
        is_active=learner.is_active,
        enrollment_count=enr_count,
        document_count=doc_count,
        created_at=learner.created_at,
        updated_at=learner.updated_at,
    )


def serialize_learner_instructor(db: Session, learner: Learner) -> LearnerInstructorRead:
    user_names = _user_name_map(db, [learner.assigned_instructor_id])
    course_names = _course_name_map(db, [learner.course_preference_id])
    enr_count = int(
        db.execute(
            select(func.count(Enrollment.id)).where(Enrollment.learner_id == learner.id)
        ).scalar_one()
    )
    return LearnerInstructorRead(
        id=learner.id,
        learner_code=learner.learner_code,
        full_name=learner.full_name,
        phone=learner.phone,
        vehicle_preference=learner.vehicle_preference,
        course_preference_name=course_names.get(learner.course_preference_id)
        if learner.course_preference_id
        else None,
        driving_experience=learner.driving_experience,
        learners_licence_status=learner.learners_licence_status,
        pickup_required=learner.pickup_required,
        pickup_location=learner.pickup_location,
        woman_instructor_preferred=learner.woman_instructor_preferred,
        emergency_contact_name=learner.emergency_contact_name,
        emergency_contact_phone=learner.emergency_contact_phone,
        assigned_instructor_id=learner.assigned_instructor_id,
        assigned_instructor_name=user_names.get(learner.assigned_instructor_id)
        if learner.assigned_instructor_id
        else None,
        is_active=learner.is_active,
        enrollment_count=enr_count,
    )


def list_learners(
    db: Session,
    current_user: User,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    vehicle_preference: Optional[VehicleCategory] = None,
    is_active: Optional[bool] = None,
) -> Tuple[List[LearnerSummaryRead] | List[LearnerInstructorRead], int]:
    stmt = select(Learner)
    count_stmt = select(func.count(Learner.id))

    if current_user.role == UserRole.INSTRUCTOR:
        stmt = stmt.where(Learner.assigned_instructor_id == current_user.id)
        count_stmt = count_stmt.where(Learner.assigned_instructor_id == current_user.id)

    if vehicle_preference is not None:
        stmt = stmt.where(Learner.vehicle_preference == vehicle_preference)
        count_stmt = count_stmt.where(Learner.vehicle_preference == vehicle_preference)

    if is_active is not None:
        stmt = stmt.where(Learner.is_active.is_(is_active))
        count_stmt = count_stmt.where(Learner.is_active.is_(is_active))

    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(Learner.full_name).like(pattern),
            func.lower(Learner.phone).like(pattern),
            func.lower(Learner.learner_code).like(pattern),
            func.lower(func.coalesce(Learner.email, "")).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    rows = list(
        db.execute(stmt.order_by(Learner.created_at.desc()).offset(offset).limit(page_size))
        .scalars()
        .all()
    )

    learner_ids = [r.id for r in rows]
    enr_counts: Dict[UUID, int] = {}
    doc_counts: Dict[UUID, int] = {}
    if learner_ids:
        for lid, cnt in db.execute(
            select(Enrollment.learner_id, func.count(Enrollment.id))
            .where(Enrollment.learner_id.in_(learner_ids))
            .group_by(Enrollment.learner_id)
        ).all():
            enr_counts[lid] = int(cnt)
        for lid, cnt in db.execute(
            select(LearnerDocument.learner_id, func.count(LearnerDocument.id))
            .where(LearnerDocument.learner_id.in_(learner_ids))
            .group_by(LearnerDocument.learner_id)
        ).all():
            doc_counts[lid] = int(cnt)

    user_names = _user_name_map(db, [r.assigned_instructor_id for r in rows])
    course_names = _course_name_map(db, [r.course_preference_id for r in rows])

    if current_user.role == UserRole.INSTRUCTOR:
        return (
            [
                LearnerInstructorRead(
                    id=r.id,
                    learner_code=r.learner_code,
                    full_name=r.full_name,
                    phone=r.phone,
                    vehicle_preference=r.vehicle_preference,
                    course_preference_name=course_names.get(r.course_preference_id)
                    if r.course_preference_id
                    else None,
                    driving_experience=r.driving_experience,
                    learners_licence_status=r.learners_licence_status,
                    pickup_required=r.pickup_required,
                    pickup_location=r.pickup_location,
                    woman_instructor_preferred=r.woman_instructor_preferred,
                    emergency_contact_name=r.emergency_contact_name,
                    emergency_contact_phone=r.emergency_contact_phone,
                    assigned_instructor_id=r.assigned_instructor_id,
                    assigned_instructor_name=user_names.get(r.assigned_instructor_id)
                    if r.assigned_instructor_id
                    else None,
                    is_active=r.is_active,
                    enrollment_count=enr_counts.get(r.id, 0),
                )
                for r in rows
            ],
            total,
        )

    return (
        [
            LearnerSummaryRead(
                id=r.id,
                learner_code=r.learner_code,
                user_id=r.user_id,
                source_enquiry_id=r.source_enquiry_id,
                full_name=r.full_name,
                phone=r.phone,
                email=r.email,
                vehicle_preference=r.vehicle_preference,
                course_preference_id=r.course_preference_id,
                course_preference_name=course_names.get(r.course_preference_id)
                if r.course_preference_id
                else None,
                driving_experience=r.driving_experience,
                learners_licence_status=r.learners_licence_status,
                assigned_instructor_id=r.assigned_instructor_id,
                assigned_instructor_name=user_names.get(r.assigned_instructor_id)
                if r.assigned_instructor_id
                else None,
                woman_instructor_preferred=r.woman_instructor_preferred,
                pickup_required=r.pickup_required,
                pickup_location=r.pickup_location,
                is_active=r.is_active,
                enrollment_count=enr_counts.get(r.id, 0),
                document_count=doc_counts.get(r.id, 0),
                created_at=r.created_at,
                updated_at=r.updated_at,
            )
            for r in rows
        ],
        total,
    )


def _create_or_link_learner_account(
    db: Session,
    full_name: str,
    email: Optional[str],
    user_id: Optional[UUID],
    create_account: bool,
    account_password: Optional[str],
) -> Optional[UUID]:
    if user_id is not None:
        _validate_user_exists(
            db,
            user_id,
            allowed_roles=(UserRole.LEARNER_PARENT,),
            label="Linked learner/parent account",
        )
        already_linked = db.execute(
            select(Learner.id).where(Learner.user_id == user_id)
        ).scalar_one_or_none()
        if already_linked is not None:
            raise AppError(
                code="ACCOUNT_ALREADY_LINKED",
                message="This learner/parent account is already linked to another learner profile.",
                status_code=status.HTTP_409_CONFLICT,
            )
        return user_id

    if create_account:
        if not email or not account_password:
            raise AppError(
                code="ACCOUNT_CREDENTIALS_REQUIRED",
                message="Email and password (min 8 characters) are required to create a shared learner/parent login.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user = create_user(
            db,
            UserCreate(
                email=email,
                full_name=full_name,
                password=account_password,
                role=UserRole.LEARNER_PARENT,
            ),
        )
        return user.id
    return None


def create_learner(db: Session, payload: LearnerCreate, created_by: User) -> LearnerDetailRead:
    if payload.course_preference_id is not None:
        get_course_or_404(db, payload.course_preference_id)
    _validate_user_exists(
        db,
        payload.preferred_instructor_id,
        allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
        label="Preferred instructor",
    )
    _validate_user_exists(
        db,
        payload.assigned_instructor_id,
        allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
        label="Assigned instructor",
    )
    normalized_email = payload.email.strip().lower() if payload.email else None
    linked_user_id = _create_or_link_learner_account(
        db=db,
        full_name=payload.full_name.strip(),
        email=normalized_email,
        user_id=payload.user_id,
        create_account=payload.create_account,
        account_password=payload.account_password,
    )

    learner = Learner(
        learner_code=_generate_code(db, Learner, "learner_code", "FG"),
        user_id=linked_user_id,
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        email=normalized_email,
        date_of_birth=payload.date_of_birth,
        gender=payload.gender.strip() if payload.gender else None,
        address=payload.address.strip() if payload.address else None,
        city=payload.city.strip() if payload.city else "Pune",
        emergency_contact_name=payload.emergency_contact_name.strip()
        if payload.emergency_contact_name
        else None,
        emergency_contact_phone=payload.emergency_contact_phone.strip()
        if payload.emergency_contact_phone
        else None,
        emergency_contact_relation=payload.emergency_contact_relation.strip()
        if payload.emergency_contact_relation
        else None,
        vehicle_preference=payload.vehicle_preference,
        course_preference_id=payload.course_preference_id,
        driving_experience=payload.driving_experience,
        learners_licence_status=payload.learners_licence_status,
        learners_licence_number=payload.learners_licence_number.strip()
        if payload.learners_licence_number
        else None,
        learners_licence_issued_at=payload.learners_licence_issued_at,
        learners_licence_expires_at=payload.learners_licence_expires_at,
        preferred_start_date=payload.preferred_start_date,
        preferred_instructor_id=payload.preferred_instructor_id,
        assigned_instructor_id=payload.assigned_instructor_id,
        woman_instructor_preferred=payload.woman_instructor_preferred,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location.strip() if payload.pickup_location else None,
        notes=payload.notes.strip() if payload.notes else None,
        is_active=True,
        created_by_id=created_by.id,
    )
    db.add(learner)
    db.commit()
    db.refresh(learner)
    return serialize_learner_detail(db, learner)


def update_learner(db: Session, learner_id: UUID, payload: LearnerUpdate) -> LearnerDetailRead:
    learner = get_learner_or_404(db, learner_id)
    data = payload.model_dump(exclude_unset=True)

    if "course_preference_id" in data and data["course_preference_id"] is not None:
        get_course_or_404(db, data["course_preference_id"])
    if "preferred_instructor_id" in data and data["preferred_instructor_id"] is not None:
        _validate_user_exists(
            db,
            data["preferred_instructor_id"],
            allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
            label="Preferred instructor",
        )
    if "assigned_instructor_id" in data and data["assigned_instructor_id"] is not None:
        _validate_user_exists(
            db,
            data["assigned_instructor_id"],
            allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
            label="Assigned instructor",
        )
    if "user_id" in data and data["user_id"] is not None and data["user_id"] != learner.user_id:
        _create_or_link_learner_account(
            db=db,
            full_name=learner.full_name,
            email=learner.email,
            user_id=data["user_id"],
            create_account=False,
            account_password=None,
        )
    if "email" in data and data["email"]:
        data["email"] = data["email"].strip().lower()

    for field, value in data.items():
        setattr(learner, field, value)

    db.add(learner)
    db.commit()
    db.refresh(learner)
    return serialize_learner_detail(db, learner)


def update_own_learner_profile(
    db: Session,
    current_user: User,
    payload: LearnerSelfUpdate,
) -> LearnerDetailRead:
    learner = get_learner_by_user_id(db, current_user.id)
    if learner is None:
        raise AppError(
            code="LEARNER_PROFILE_NOT_LINKED",
            message="No learner profile is linked to this account yet. Please contact the office.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(learner, field, value)
    db.add(learner)
    db.commit()
    db.refresh(learner)
    return serialize_learner_detail(db, learner)


# ---------------------------------------------------------------------------
# Enrollments & Enquiry Conversion
# ---------------------------------------------------------------------------
def _serialize_enrollment(
    db: Session,
    enrollment: Enrollment,
    user_names: Optional[Dict[UUID, str]] = None,
) -> EnrollmentRead:
    names = user_names if user_names is not None else _user_name_map(db, [enrollment.assigned_instructor_id])
    learner = enrollment.learner
    course = enrollment.course
    return EnrollmentRead(
        id=enrollment.id,
        enrollment_code=enrollment.enrollment_code,
        learner_id=enrollment.learner_id,
        learner_code=learner.learner_code if learner else None,
        learner_name=learner.full_name if learner else None,
        course_id=enrollment.course_id,
        course_code=course.code if course else None,
        course_name=course.name if course else None,
        lesson_duration_minutes=course.lesson_duration_minutes if course else None,
        source_enquiry_id=enrollment.source_enquiry_id,
        status=enrollment.status,
        start_date=enrollment.start_date,
        expected_end_date=enrollment.expected_end_date,
        completed_at=enrollment.completed_at,
        assigned_instructor_id=enrollment.assigned_instructor_id,
        assigned_instructor_name=names.get(enrollment.assigned_instructor_id)
        if enrollment.assigned_instructor_id
        else None,
        course_fee_snapshot_inr=enrollment.course_fee_snapshot_inr,
        govt_fee_estimate_inr=enrollment.govt_fee_estimate_inr,
        discount_inr=enrollment.discount_inr,
        initial_payment_amount_inr=enrollment.initial_payment_amount_inr,
        initial_payment_method=enrollment.initial_payment_method,
        initial_payment_reference=enrollment.initial_payment_reference,
        finance_invoice_ref=enrollment.finance_invoice_ref,
        finance_sync_status=enrollment.finance_sync_status,
        allocated_lesson_credits=enrollment.allocated_lesson_credits,
        credit_allocation_ref=enrollment.credit_allocation_ref,
        notes=enrollment.notes,
        created_at=enrollment.created_at,
        updated_at=enrollment.updated_at,
    )


def get_enrollment_or_404(db: Session, enrollment_id: UUID) -> Enrollment:
    row = db.execute(
        select(Enrollment)
        .options(selectinload(Enrollment.learner), selectinload(Enrollment.course))
        .where(Enrollment.id == enrollment_id)
    ).scalar_one_or_none()
    if row is None:
        raise AppError(
            code="ENROLLMENT_NOT_FOUND",
            message="Enrollment not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return row


def list_enrollments(
    db: Session,
    current_user: User,
    page: int = 1,
    page_size: int = 20,
    learner_id: Optional[UUID] = None,
    course_id: Optional[UUID] = None,
    enrollment_status: Optional[EnrollmentStatus] = None,
    search: Optional[str] = None,
) -> Tuple[List[EnrollmentRead], int]:
    stmt = (
        select(Enrollment)
        .join(Learner, Enrollment.learner_id == Learner.id)
        .join(Course, Enrollment.course_id == Course.id)
        .options(selectinload(Enrollment.learner), selectinload(Enrollment.course))
    )
    count_stmt = (
        select(func.count(Enrollment.id))
        .join(Learner, Enrollment.learner_id == Learner.id)
        .join(Course, Enrollment.course_id == Course.id)
    )

    if current_user.role == UserRole.LEARNER_PARENT:
        stmt = stmt.where(Learner.user_id == current_user.id)
        count_stmt = count_stmt.where(Learner.user_id == current_user.id)
    elif current_user.role == UserRole.INSTRUCTOR:
        stmt = stmt.where(Enrollment.assigned_instructor_id == current_user.id)
        count_stmt = count_stmt.where(Enrollment.assigned_instructor_id == current_user.id)

    if learner_id is not None:
        stmt = stmt.where(Enrollment.learner_id == learner_id)
        count_stmt = count_stmt.where(Enrollment.learner_id == learner_id)
    if course_id is not None:
        stmt = stmt.where(Enrollment.course_id == course_id)
        count_stmt = count_stmt.where(Enrollment.course_id == course_id)
    if enrollment_status is not None:
        stmt = stmt.where(Enrollment.status == enrollment_status)
        count_stmt = count_stmt.where(Enrollment.status == enrollment_status)
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(Enrollment.enrollment_code).like(pattern),
            func.lower(Learner.full_name).like(pattern),
            func.lower(Learner.learner_code).like(pattern),
            func.lower(Course.name).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    rows = list(
        db.execute(stmt.order_by(Enrollment.created_at.desc()).offset(offset).limit(page_size))
        .scalars()
        .all()
    )
    user_names = _user_name_map(db, [r.assigned_instructor_id for r in rows])
    return [_serialize_enrollment(db, r, user_names=user_names) for r in rows], total


def create_enrollment(
    db: Session,
    payload: EnrollmentCreate,
    created_by: User,
    source_enquiry_id: Optional[UUID] = None,
) -> EnrollmentRead:
    learner = get_learner_or_404(db, payload.learner_id)
    course = get_course_or_404(db, payload.course_id)
    if not course.is_active:
        raise AppError(
            code="COURSE_INACTIVE",
            message="Cannot enroll a learner into an inactive course.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if payload.assigned_instructor_id is not None:
        _validate_user_exists(
            db,
            payload.assigned_instructor_id,
            allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
            label="Assigned instructor",
        )

    enrollment_code = _generate_code(db, Enrollment, "enrollment_code", "ENR")
    enrollment = Enrollment(
        enrollment_code=enrollment_code,
        learner_id=learner.id,
        course_id=course.id,
        source_enquiry_id=source_enquiry_id,
        status=EnrollmentStatus.ACTIVE,
        start_date=payload.start_date or date.today(),
        expected_end_date=payload.expected_end_date,
        assigned_instructor_id=payload.assigned_instructor_id or learner.assigned_instructor_id,
        course_fee_snapshot_inr=course.price_inr,
        govt_fee_estimate_inr=payload.govt_fee_estimate_inr,
        discount_inr=payload.discount_inr,
        initial_payment_amount_inr=payload.initial_payment_amount_inr,
        initial_payment_method=payload.initial_payment_method,
        initial_payment_reference=payload.initial_payment_reference,
        notes=payload.notes.strip() if payload.notes else None,
        created_by_id=created_by.id,
    )
    db.add(enrollment)
    db.flush()  # Obtain enrollment.id for integration handoff references

    # Shared Finance contract handoff (no payment gateway inside this module)
    finance_result = get_finance_billing_adapter().record_enrollment_charge(
        FinanceEnrollmentChargeRequest(
            enrollment_id=enrollment.id,
            enrollment_code=enrollment.enrollment_code,
            learner_id=learner.id,
            learner_code=learner.learner_code,
            course_code=course.code,
            course_fee_inr=enrollment.course_fee_snapshot_inr,
            govt_fee_estimate_inr=enrollment.govt_fee_estimate_inr,
            discount_inr=enrollment.discount_inr,
            initial_payment_amount_inr=enrollment.initial_payment_amount_inr,
            initial_payment_method=enrollment.initial_payment_method,
            initial_payment_reference=enrollment.initial_payment_reference,
        )
    )
    enrollment.finance_invoice_ref = finance_result.invoice_ref
    enrollment.finance_sync_status = finance_result.sync_status

    # Shared Lesson Credit service handoff (no independent credit-counting ledger)
    credit_result = get_lesson_credit_service_adapter().allocate_credits(
        CreditAllocationRequest(
            enrollment_id=enrollment.id,
            enrollment_code=enrollment.enrollment_code,
            learner_id=learner.id,
            course_code=course.code,
            lesson_count=course.lesson_count,
            lesson_duration_minutes=course.lesson_duration_minutes,
        )
    )
    enrollment.allocated_lesson_credits = credit_result.allocated_credits
    enrollment.credit_allocation_ref = credit_result.allocation_ref

    # Keep learner's assigned instructor in sync when provided
    if payload.assigned_instructor_id and not learner.assigned_instructor_id:
        learner.assigned_instructor_id = payload.assigned_instructor_id
        db.add(learner)

    db.add(enrollment)
    db.commit()
    return _serialize_enrollment(db, get_enrollment_or_404(db, enrollment.id))


def update_enrollment(
    db: Session,
    enrollment_id: UUID,
    payload: EnrollmentUpdate,
) -> EnrollmentRead:
    enrollment = get_enrollment_or_404(db, enrollment_id)
    data = payload.model_dump(exclude_unset=True)

    if "assigned_instructor_id" in data and data["assigned_instructor_id"] is not None:
        _validate_user_exists(
            db,
            data["assigned_instructor_id"],
            allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
            label="Assigned instructor",
        )
    if data.get("status") == EnrollmentStatus.COMPLETED and enrollment.completed_at is None:
        enrollment.completed_at = utc_now()

    for field, value in data.items():
        setattr(enrollment, field, value)

    db.add(enrollment)
    db.commit()
    return _serialize_enrollment(db, get_enrollment_or_404(db, enrollment_id))


def convert_enquiry_to_enrollment(
    db: Session,
    enquiry_id: UUID,
    payload: EnquiryConvertRequest,
    created_by: User,
) -> EnquiryConvertResponse:
    """Convert an enquiry to a Learner (and optional Enrollment) without duplicating records."""
    enquiry = get_enquiry_or_404(db, enquiry_id, load_children=True)
    reused = False

    # Reuse existing learner if already converted from this enquiry
    learner: Optional[Learner] = None
    if enquiry.converted_learner_id is not None:
        learner = db.execute(
            select(Learner).where(Learner.id == enquiry.converted_learner_id)
        ).scalar_one_or_none()
    if learner is None:
        learner = db.execute(
            select(Learner).where(Learner.source_enquiry_id == enquiry.id)
        ).scalar_one_or_none()

    course_id = payload.course_id or enquiry.interested_course_id
    if payload.create_enrollment and course_id is None:
        raise AppError(
            code="COURSE_REQUIRED",
            message="Select a course to create an enrollment during conversion.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if course_id is not None:
        course = get_course_or_404(db, course_id)
        if payload.create_enrollment and not course.is_active:
            raise AppError(
                code="COURSE_INACTIVE",
                message="Selected course is inactive and cannot be enrolled.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    if learner is not None:
        reused = True
    else:
        if payload.assigned_instructor_id is not None:
            _validate_user_exists(
                db,
                payload.assigned_instructor_id,
                allowed_roles=(UserRole.INSTRUCTOR, UserRole.ADMIN_OWNER),
                label="Assigned instructor",
            )
        linked_user_id = _create_or_link_learner_account(
            db=db,
            full_name=enquiry.full_name,
            email=enquiry.email,
            user_id=None,
            create_account=payload.create_account,
            account_password=payload.account_password,
        )
        learner = Learner(
            learner_code=_generate_code(db, Learner, "learner_code", "FG"),
            user_id=linked_user_id,
            source_enquiry_id=enquiry.id,
            full_name=enquiry.full_name,
            phone=enquiry.phone,
            email=enquiry.email,
            date_of_birth=payload.date_of_birth,
            gender=payload.gender.strip() if payload.gender else None,
            address=payload.address.strip() if payload.address else None,
            city=payload.city.strip() if payload.city else "Pune",
            emergency_contact_name=payload.emergency_contact_name.strip()
            if payload.emergency_contact_name
            else None,
            emergency_contact_phone=payload.emergency_contact_phone.strip()
            if payload.emergency_contact_phone
            else None,
            emergency_contact_relation=payload.emergency_contact_relation.strip()
            if payload.emergency_contact_relation
            else None,
            vehicle_preference=enquiry.interested_vehicle,
            course_preference_id=course_id,
            driving_experience=payload.driving_experience,
            learners_licence_status=enquiry.learners_licence_status,
            preferred_start_date=payload.preferred_start_date,
            assigned_instructor_id=payload.assigned_instructor_id,
            woman_instructor_preferred=payload.woman_instructor_preferred,
            pickup_required=payload.pickup_required
            if payload.pickup_required is not None
            else enquiry.pickup_required,
            pickup_location=payload.pickup_location or enquiry.pickup_location,
            notes=payload.notes or enquiry.notes,
            is_active=True,
            created_by_id=created_by.id,
        )
        db.add(learner)
        db.flush()

    enquiry.status = EnquiryStatus.CONVERTED
    enquiry.converted_learner_id = learner.id
    enquiry.converted_at = enquiry.converted_at or utc_now()
    db.add(enquiry)
    db.commit()

    enrollment_read: Optional[EnrollmentRead] = None
    if payload.create_enrollment and course_id is not None:
        enrollment_read = create_enrollment(
            db=db,
            payload=EnrollmentCreate(
                learner_id=learner.id,
                course_id=course_id,
                start_date=payload.preferred_start_date or date.today(),
                assigned_instructor_id=payload.assigned_instructor_id,
                govt_fee_estimate_inr=payload.govt_fee_estimate_inr,
                discount_inr=payload.discount_inr,
                initial_payment_amount_inr=payload.initial_payment_amount_inr,
                initial_payment_method=payload.initial_payment_method,
                initial_payment_reference=payload.initial_payment_reference,
                notes=payload.notes,
            ),
            created_by=created_by,
            source_enquiry_id=enquiry.id,
        )

    refreshed_enquiry = get_enquiry_or_404(db, enquiry.id, load_children=True)
    user_names = _user_name_map(db, [refreshed_enquiry.assigned_staff_id])
    course_names = _course_name_map(db, [refreshed_enquiry.interested_course_id])
    return EnquiryConvertResponse(
        enquiry=_to_enquiry_summary(
            refreshed_enquiry,
            user_names=user_names,
            course_names=course_names,
            follow_up_count=len(refreshed_enquiry.follow_ups),
            trial_count=len(refreshed_enquiry.trial_lessons),
        ),
        learner=serialize_learner_detail(db, get_learner_or_404(db, learner.id)),
        enrollment=enrollment_read,
        reused_existing_learner=reused,
    )


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
def _serialize_document(doc: LearnerDocument) -> LearnerDocumentRead:
    return LearnerDocumentRead(
        id=doc.id,
        learner_id=doc.learner_id,
        learner_code=doc.learner.learner_code if doc.learner else None,
        learner_name=doc.learner.full_name if doc.learner else None,
        document_type_id=doc.document_type_id,
        document_type_code=doc.document_type.code if doc.document_type else None,
        document_type_label=doc.document_type.label if doc.document_type else None,
        status=doc.status,
        original_filename=doc.original_filename,
        storage_backend=doc.storage_backend,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        checksum_sha256=doc.checksum_sha256,
        document_number=doc.document_number,
        expires_at=doc.expires_at,
        rejection_reason=doc.rejection_reason,
        uploaded_by_id=doc.uploaded_by_id,
        uploaded_at=doc.uploaded_at,
        verified_by_id=doc.verified_by_id,
        verified_at=doc.verified_at,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def get_document_or_404(db: Session, document_id: UUID) -> LearnerDocument:
    doc = db.execute(
        select(LearnerDocument)
        .options(
            selectinload(LearnerDocument.learner),
            selectinload(LearnerDocument.document_type),
        )
        .where(LearnerDocument.id == document_id)
    ).scalar_one_or_none()
    if doc is None:
        raise AppError(
            code="DOCUMENT_NOT_FOUND",
            message="Document not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return doc


def list_learner_documents(db: Session, learner_id: UUID) -> List[LearnerDocumentRead]:
    rows = (
        db.execute(
            select(LearnerDocument)
            .options(
                selectinload(LearnerDocument.learner),
                selectinload(LearnerDocument.document_type),
            )
            .where(LearnerDocument.learner_id == learner_id)
            .order_by(LearnerDocument.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [_serialize_document(d) for d in rows]


def list_all_documents(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    doc_status: Optional[DocumentStatus] = None,
    document_type_id: Optional[UUID] = None,
    learner_id: Optional[UUID] = None,
    search: Optional[str] = None,
) -> Tuple[List[LearnerDocumentRead], int]:
    stmt = (
        select(LearnerDocument)
        .join(Learner, LearnerDocument.learner_id == Learner.id)
        .join(DocumentTypeConfig, LearnerDocument.document_type_id == DocumentTypeConfig.id)
        .options(
            selectinload(LearnerDocument.learner),
            selectinload(LearnerDocument.document_type),
        )
    )
    count_stmt = (
        select(func.count(LearnerDocument.id))
        .join(Learner, LearnerDocument.learner_id == Learner.id)
        .join(DocumentTypeConfig, LearnerDocument.document_type_id == DocumentTypeConfig.id)
    )

    if doc_status is not None:
        stmt = stmt.where(LearnerDocument.status == doc_status)
        count_stmt = count_stmt.where(LearnerDocument.status == doc_status)
    if document_type_id is not None:
        stmt = stmt.where(LearnerDocument.document_type_id == document_type_id)
        count_stmt = count_stmt.where(LearnerDocument.document_type_id == document_type_id)
    if learner_id is not None:
        stmt = stmt.where(LearnerDocument.learner_id == learner_id)
        count_stmt = count_stmt.where(LearnerDocument.learner_id == learner_id)
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(Learner.full_name).like(pattern),
            func.lower(Learner.learner_code).like(pattern),
            func.lower(LearnerDocument.original_filename).like(pattern),
            func.lower(func.coalesce(LearnerDocument.document_number, "")).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    rows = (
        db.execute(stmt.order_by(LearnerDocument.created_at.desc()).offset(offset).limit(page_size))
        .scalars()
        .all()
    )
    return [_serialize_document(d) for d in rows], total


async def upload_learner_document(
    db: Session,
    learner: Learner,
    document_type_id: UUID,
    file: UploadFile,
    uploaded_by: User,
    document_number: Optional[str] = None,
    expires_at: Optional[date] = None,
) -> LearnerDocumentRead:
    doc_type = get_document_type_or_404(db, document_type_id)
    if not doc_type.is_active:
        raise AppError(
            code="DOCUMENT_TYPE_INACTIVE",
            message="This document type is currently inactive.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    stored = await save_private_upload(
        upload=file,
        allowed_mime_types=doc_type.allowed_mime_types or ["application/pdf", "image/jpeg", "image/png"],
        max_size_mb=doc_type.max_size_mb,
    )

    doc = LearnerDocument(
        learner_id=learner.id,
        document_type_id=doc_type.id,
        status=DocumentStatus.UPLOADED,
        original_filename=stored.original_filename,
        stored_filename=stored.stored_filename,
        storage_backend=stored.storage_backend,
        mime_type=stored.mime_type,
        file_size_bytes=stored.file_size_bytes,
        checksum_sha256=stored.checksum_sha256,
        document_number=document_number.strip() if document_number else None,
        expires_at=expires_at,
        uploaded_by_id=uploaded_by.id,
        uploaded_at=utc_now(),
    )
    try:
        db.add(doc)
        db.commit()
    except Exception:
        db.rollback()
        delete_private_file(stored.stored_filename)
        raise

    return _serialize_document(get_document_or_404(db, doc.id))


def update_document_status(
    db: Session,
    document_id: UUID,
    payload: DocumentStatusUpdate,
    reviewer: User,
) -> LearnerDocumentRead:
    doc = get_document_or_404(db, document_id)
    doc.status = payload.status
    if payload.status == DocumentStatus.VERIFIED:
        doc.verified_by_id = reviewer.id
        doc.verified_at = utc_now()
        doc.rejection_reason = None
    elif payload.status == DocumentStatus.REJECTED:
        if not payload.rejection_reason or not payload.rejection_reason.strip():
            raise AppError(
                code="REJECTION_REASON_REQUIRED",
                message="Provide a reason when rejecting a document.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        doc.rejection_reason = payload.rejection_reason.strip()
        doc.verified_by_id = reviewer.id
        doc.verified_at = utc_now()
    else:
        doc.rejection_reason = payload.rejection_reason

    db.add(doc)
    db.commit()
    return _serialize_document(get_document_or_404(db, document_id))


def resolve_document_download(doc: LearnerDocument):
    if not doc.stored_filename:
        raise AppError(
            code="DOCUMENT_FILE_MISSING",
            message="No file has been uploaded for this document record.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    path, exists = get_private_file_path(doc.stored_filename)
    if not exists:
        raise AppError(
            code="DOCUMENT_FILE_MISSING",
            message="Stored document file could not be located in private storage.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return path
