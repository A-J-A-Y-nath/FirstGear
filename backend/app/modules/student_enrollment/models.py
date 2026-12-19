"""SQLAlchemy 2.0 ORM models for Student & Enrollment Management.

All models use:
- UUID v4 primary keys via shared `GUID()` type (native PostgreSQL UUID, CHAR(36) in SQLite)
- Timezone-aware UTC timestamps via `TimestampMixin`
- `native_enum=False` for cross-dialect compatibility with Alembic & SQLite tests
- Metadata-only document records (binaries live in secure private storage, never in DB)
"""

from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, GUID, TimestampMixin, UUIDPrimaryKeyMixin
from app.modules.student_enrollment.constants import (
    DocumentStatus,
    DrivingExperience,
    EnquirySource,
    EnquiryStatus,
    EnrollmentStatus,
    FinanceSyncStatus,
    FollowUpChannel,
    InitialPaymentMethod,
    LicenceStatus,
    TrialOutcome,
    TrialVehicleCategory,
    VehicleCategory,
)
from app.utils.datetime import utc_now


def _enum_col(enum_cls, name: str, length: int = 32):
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        length=length,
        values_callable=lambda cls: [member.value for member in cls],
    )


class Course(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "courses"
    __table_args__ = (
        Index("ix_courses_code", "code", unique=True),
        Index("ix_courses_is_active", "is_active"),
        Index("ix_courses_vehicle_category", "vehicle_category"),
    )

    code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    vehicle_category: Mapped[VehicleCategory] = mapped_column(
        _enum_col(VehicleCategory, "course_vehicle_category_enum"),
        nullable=False,
    )
    price_inr: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    extra_lesson_price_inr: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )
    is_per_lesson: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    lesson_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    lesson_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=45)
    included_services: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    includes_home_pickup: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    includes_theory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    simulator_sessions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    includes_licence_assistance: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    includes_rto_test_booking: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    includes_test_day_vehicle: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class DocumentTypeConfig(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "document_type_configs"
    __table_args__ = (
        Index("ix_document_type_configs_code", "code", unique=True),
        Index("ix_document_type_configs_is_active", "is_active"),
    )

    code: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allowed_mime_types: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    max_size_mb: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Enquiry(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "enquiries"
    __table_args__ = (
        Index("ix_enquiries_enquiry_code", "enquiry_code", unique=True),
        Index("ix_enquiries_full_name", "full_name"),
        Index("ix_enquiries_phone", "phone"),
        Index("ix_enquiries_email", "email"),
        Index("ix_enquiries_status", "status"),
        Index("ix_enquiries_source", "source"),
        Index("ix_enquiries_assigned_staff_id", "assigned_staff_id"),
        Index("ix_enquiries_next_follow_up_at", "next_follow_up_at"),
    )

    enquiry_code: Mapped[str] = mapped_column(String(32), nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source: Mapped[EnquirySource] = mapped_column(
        _enum_col(EnquirySource, "enquiry_source_enum"),
        nullable=False,
        default=EnquirySource.CALL,
    )
    interested_vehicle: Mapped[VehicleCategory] = mapped_column(
        _enum_col(VehicleCategory, "enquiry_vehicle_enum"),
        nullable=False,
        default=VehicleCategory.CAR,
    )
    interested_course_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
    )
    learners_licence_status: Mapped[LicenceStatus] = mapped_column(
        _enum_col(LicenceStatus, "enquiry_licence_status_enum"),
        nullable=False,
        default=LicenceStatus.NONE,
    )
    pickup_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pickup_location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    assigned_staff_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[EnquiryStatus] = mapped_column(
        _enum_col(EnquiryStatus, "enquiry_status_enum"),
        nullable=False,
        default=EnquiryStatus.NEW,
    )
    enquiry_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
    )
    next_follow_up_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    converted_learner_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey(
            "learners.id",
            name="fk_enquiries_converted_learner_id",
            ondelete="SET NULL",
            use_alter=True,
        ),
        nullable=True,
    )
    converted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    lost_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    interested_course: Mapped[Optional["Course"]] = relationship(
        "Course",
        foreign_keys=[interested_course_id],
    )
    follow_ups: Mapped[List["EnquiryFollowUp"]] = relationship(
        "EnquiryFollowUp",
        back_populates="enquiry",
        cascade="all, delete-orphan",
        order_by="EnquiryFollowUp.contacted_at.desc()",
    )
    trial_lessons: Mapped[List["TrialLesson"]] = relationship(
        "TrialLesson",
        back_populates="enquiry",
        cascade="all, delete-orphan",
        order_by="TrialLesson.scheduled_date.desc()",
    )


class EnquiryFollowUp(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "enquiry_follow_ups"
    __table_args__ = (
        Index("ix_enquiry_follow_ups_enquiry_id", "enquiry_id"),
        Index("ix_enquiry_follow_ups_staff_id", "staff_id"),
        Index("ix_enquiry_follow_ups_next_follow_up_at", "next_follow_up_at"),
    )

    enquiry_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("enquiries.id", ondelete="CASCADE"),
        nullable=False,
    )
    staff_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    channel: Mapped[FollowUpChannel] = mapped_column(
        _enum_col(FollowUpChannel, "follow_up_channel_enum"),
        nullable=False,
        default=FollowUpChannel.CALL,
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    outcome: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    contacted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
    )
    next_follow_up_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    is_completed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    enquiry: Mapped["Enquiry"] = relationship("Enquiry", back_populates="follow_ups")


class TrialLesson(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "trial_lessons"
    __table_args__ = (
        Index("ix_trial_lessons_enquiry_id", "enquiry_id"),
        Index("ix_trial_lessons_instructor_id", "instructor_id"),
        Index("ix_trial_lessons_scheduled_date", "scheduled_date"),
        Index("ix_trial_lessons_outcome", "outcome"),
    )

    enquiry_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("enquiries.id", ondelete="CASCADE"),
        nullable=False,
    )
    scheduled_date: Mapped[date] = mapped_column(Date, nullable=False)
    scheduled_time: Mapped[str] = mapped_column(String(16), nullable=False)
    vehicle_category: Mapped[TrialVehicleCategory] = mapped_column(
        _enum_col(TrialVehicleCategory, "trial_vehicle_category_enum"),
        nullable=False,
    )
    instructor_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    pickup_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pickup_location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    outcome: Mapped[TrialOutcome] = mapped_column(
        _enum_col(TrialOutcome, "trial_outcome_enum"),
        nullable=False,
        default=TrialOutcome.SCHEDULED,
    )
    feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    enquiry: Mapped["Enquiry"] = relationship("Enquiry", back_populates="trial_lessons")


class Learner(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Unified Learner/Parent profile — maps 1:1 to a single `learner_parent` account."""

    __tablename__ = "learners"
    __table_args__ = (
        Index("ix_learners_learner_code", "learner_code", unique=True),
        Index("ix_learners_user_id", "user_id", unique=True),
        Index("ix_learners_source_enquiry_id", "source_enquiry_id", unique=True),
        Index("ix_learners_full_name", "full_name"),
        Index("ix_learners_phone", "phone"),
        Index("ix_learners_email", "email"),
        Index("ix_learners_assigned_instructor_id", "assigned_instructor_id"),
        Index("ix_learners_is_active", "is_active"),
    )

    learner_code: Mapped[str] = mapped_column(String(32), nullable=False)
    user_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    source_enquiry_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("enquiries.id", ondelete="SET NULL"),
        nullable=True,
    )
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    date_of_birth: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    gender: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    city: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, default="Pune")
    emergency_contact_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    emergency_contact_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    emergency_contact_relation: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    vehicle_preference: Mapped[VehicleCategory] = mapped_column(
        _enum_col(VehicleCategory, "learner_vehicle_pref_enum"),
        nullable=False,
        default=VehicleCategory.CAR,
    )
    course_preference_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
    )
    driving_experience: Mapped[DrivingExperience] = mapped_column(
        _enum_col(DrivingExperience, "learner_experience_enum"),
        nullable=False,
        default=DrivingExperience.NONE,
    )
    learners_licence_status: Mapped[LicenceStatus] = mapped_column(
        _enum_col(LicenceStatus, "learner_licence_status_enum"),
        nullable=False,
        default=LicenceStatus.NONE,
    )
    learners_licence_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    learners_licence_issued_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    learners_licence_expires_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    preferred_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    preferred_instructor_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    assigned_instructor_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    woman_instructor_preferred: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    pickup_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pickup_location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    course_preference: Mapped[Optional["Course"]] = relationship(
        "Course",
        foreign_keys=[course_preference_id],
    )
    enrollments: Mapped[List["Enrollment"]] = relationship(
        "Enrollment",
        back_populates="learner",
        cascade="all, delete-orphan",
        order_by="Enrollment.created_at.desc()",
    )
    documents: Mapped[List["LearnerDocument"]] = relationship(
        "LearnerDocument",
        back_populates="learner",
        cascade="all, delete-orphan",
        order_by="LearnerDocument.created_at.desc()",
    )


class Enrollment(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "enrollments"
    __table_args__ = (
        Index("ix_enrollments_enrollment_code", "enrollment_code", unique=True),
        Index("ix_enrollments_learner_id", "learner_id"),
        Index("ix_enrollments_course_id", "course_id"),
        Index("ix_enrollments_assigned_instructor_id", "assigned_instructor_id"),
        Index("ix_enrollments_status", "status"),
    )

    enrollment_code: Mapped[str] = mapped_column(String(32), nullable=False)
    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    course_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
    )
    source_enquiry_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("enquiries.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[EnrollmentStatus] = mapped_column(
        _enum_col(EnrollmentStatus, "enrollment_status_enum"),
        nullable=False,
        default=EnrollmentStatus.ACTIVE,
    )
    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    expected_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    assigned_instructor_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    course_fee_snapshot_inr: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    govt_fee_estimate_inr: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        default=Decimal("0.00"),
    )
    discount_inr: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        default=Decimal("0.00"),
    )
    initial_payment_amount_inr: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        default=Decimal("0.00"),
    )
    initial_payment_method: Mapped[Optional[InitialPaymentMethod]] = mapped_column(
        _enum_col(InitialPaymentMethod, "initial_payment_method_enum"),
        nullable=True,
    )
    initial_payment_reference: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    finance_invoice_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    finance_sync_status: Mapped[FinanceSyncStatus] = mapped_column(
        _enum_col(FinanceSyncStatus, "finance_sync_status_enum"),
        nullable=False,
        default=FinanceSyncStatus.PENDING_INTEGRATION,
    )
    allocated_lesson_credits: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    credit_allocation_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    learner: Mapped["Learner"] = relationship("Learner", back_populates="enrollments")
    course: Mapped["Course"] = relationship("Course", foreign_keys=[course_id])


class LearnerDocument(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "learner_documents"
    __table_args__ = (
        Index("ix_learner_documents_learner_id", "learner_id"),
        Index("ix_learner_documents_document_type_id", "document_type_id"),
        Index("ix_learner_documents_status", "status"),
    )

    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    document_type_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("document_type_configs.id", ondelete="RESTRICT"),
        nullable=False,
    )
    status: Mapped[DocumentStatus] = mapped_column(
        _enum_col(DocumentStatus, "document_status_enum"),
        nullable=False,
        default=DocumentStatus.PENDING,
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    storage_backend: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="local_private",
    )
    mime_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    file_size_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    checksum_sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    document_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    expires_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    uploaded_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    uploaded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    verified_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    learner: Mapped["Learner"] = relationship("Learner", back_populates="documents")
    document_type: Mapped["DocumentTypeConfig"] = relationship(
        "DocumentTypeConfig",
        foreign_keys=[document_type_id],
    )
