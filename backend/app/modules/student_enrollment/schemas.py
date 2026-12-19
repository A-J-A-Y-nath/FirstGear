"""Pydantic v2 schemas for Student & Enrollment Management."""

from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.core.roles import UserRole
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


class StaffOption(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: EmailStr
    role: UserRole


# ---------------------------------------------------------------------------
# Courses
# ---------------------------------------------------------------------------
class CourseBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    vehicle_category: VehicleCategory
    price_inr: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    extra_lesson_price_inr: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    is_per_lesson: bool = False
    lesson_count: int = Field(ge=1, le=200)
    lesson_duration_minutes: int = Field(ge=15, le=240)
    included_services: List[str] = Field(default_factory=list)
    includes_home_pickup: bool = False
    includes_theory: bool = False
    simulator_sessions: int = Field(default=0, ge=0, le=50)
    includes_licence_assistance: bool = False
    includes_rto_test_booking: bool = False
    includes_test_day_vehicle: bool = False
    display_order: int = Field(default=0, ge=0, le=1000)


class CourseCreate(CourseBase):
    code: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_]+$")
    is_active: bool = True


class CourseUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    vehicle_category: Optional[VehicleCategory] = None
    price_inr: Optional[Decimal] = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    extra_lesson_price_inr: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    is_per_lesson: Optional[bool] = None
    lesson_count: Optional[int] = Field(default=None, ge=1, le=200)
    lesson_duration_minutes: Optional[int] = Field(default=None, ge=15, le=240)
    included_services: Optional[List[str]] = None
    includes_home_pickup: Optional[bool] = None
    includes_theory: Optional[bool] = None
    simulator_sessions: Optional[int] = Field(default=None, ge=0, le=50)
    includes_licence_assistance: Optional[bool] = None
    includes_rto_test_booking: Optional[bool] = None
    includes_test_day_vehicle: Optional[bool] = None
    is_active: Optional[bool] = None
    display_order: Optional[int] = Field(default=None, ge=0, le=1000)


class CourseRead(CourseBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Document Types
# ---------------------------------------------------------------------------
class DocumentTypeCreate(BaseModel):
    code: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_]+$")
    label: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=255)
    is_required: bool = False
    is_active: bool = True
    allowed_mime_types: List[str] = Field(
        default_factory=lambda: [
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
        ]
    )
    max_size_mb: int = Field(default=10, ge=1, le=25)
    display_order: int = Field(default=0, ge=0, le=1000)


class DocumentTypeUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=255)
    is_required: Optional[bool] = None
    is_active: Optional[bool] = None
    allowed_mime_types: Optional[List[str]] = None
    max_size_mb: Optional[int] = Field(default=None, ge=1, le=25)
    display_order: Optional[int] = Field(default=None, ge=0, le=1000)


class DocumentTypeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    label: str
    description: Optional[str] = None
    is_required: bool
    is_active: bool
    allowed_mime_types: List[str]
    max_size_mb: int
    display_order: int
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Enquiries, Follow-Ups, Trials
# ---------------------------------------------------------------------------
class FollowUpCreate(BaseModel):
    channel: FollowUpChannel = FollowUpChannel.CALL
    summary: str = Field(min_length=2, max_length=2000)
    outcome: Optional[str] = Field(default=None, max_length=120)
    contacted_at: Optional[datetime] = None
    next_follow_up_at: Optional[datetime] = None
    status_update: Optional[EnquiryStatus] = None
    is_completed: bool = True


class FollowUpRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enquiry_id: UUID
    staff_id: Optional[UUID] = None
    staff_name: Optional[str] = None
    channel: FollowUpChannel
    summary: str
    outcome: Optional[str] = None
    contacted_at: datetime
    next_follow_up_at: Optional[datetime] = None
    is_completed: bool
    created_at: datetime
    updated_at: datetime


class TrialCreate(BaseModel):
    scheduled_date: date
    scheduled_time: str = Field(min_length=3, max_length=16, examples=["07:30"])
    vehicle_category: TrialVehicleCategory
    instructor_id: Optional[UUID] = None
    pickup_required: bool = False
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    feedback: Optional[str] = Field(default=None, max_length=2000)


class TrialUpdate(BaseModel):
    scheduled_date: Optional[date] = None
    scheduled_time: Optional[str] = Field(default=None, min_length=3, max_length=16)
    vehicle_category: Optional[TrialVehicleCategory] = None
    instructor_id: Optional[UUID] = None
    pickup_required: Optional[bool] = None
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    outcome: Optional[TrialOutcome] = None
    feedback: Optional[str] = Field(default=None, max_length=2000)


class TrialRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enquiry_id: UUID
    scheduled_date: date
    scheduled_time: str
    vehicle_category: TrialVehicleCategory
    instructor_id: Optional[UUID] = None
    instructor_name: Optional[str] = None
    pickup_required: bool
    pickup_location: Optional[str] = None
    outcome: TrialOutcome
    feedback: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class EnquiryCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(min_length=7, max_length=30)
    email: Optional[EmailStr] = None
    source: EnquirySource = EnquirySource.CALL
    interested_vehicle: VehicleCategory = VehicleCategory.CAR
    interested_course_id: Optional[UUID] = None
    learners_licence_status: LicenceStatus = LicenceStatus.NONE
    pickup_required: bool = False
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=3000)
    assigned_staff_id: Optional[UUID] = None
    enquiry_date: Optional[datetime] = None
    next_follow_up_at: Optional[datetime] = None


class EnquiryUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    email: Optional[EmailStr] = None
    source: Optional[EnquirySource] = None
    interested_vehicle: Optional[VehicleCategory] = None
    interested_course_id: Optional[UUID] = None
    learners_licence_status: Optional[LicenceStatus] = None
    pickup_required: Optional[bool] = None
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=3000)
    assigned_staff_id: Optional[UUID] = None
    status: Optional[EnquiryStatus] = None
    next_follow_up_at: Optional[datetime] = None
    lost_reason: Optional[str] = Field(default=None, max_length=255)


class EnquirySummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enquiry_code: str
    full_name: str
    phone: str
    email: Optional[EmailStr] = None
    source: EnquirySource
    interested_vehicle: VehicleCategory
    interested_course_id: Optional[UUID] = None
    interested_course_name: Optional[str] = None
    learners_licence_status: LicenceStatus
    pickup_required: bool
    pickup_location: Optional[str] = None
    notes: Optional[str] = None
    assigned_staff_id: Optional[UUID] = None
    assigned_staff_name: Optional[str] = None
    status: EnquiryStatus
    enquiry_date: datetime
    next_follow_up_at: Optional[datetime] = None
    is_follow_up_overdue: bool = False
    converted_learner_id: Optional[UUID] = None
    converted_at: Optional[datetime] = None
    lost_reason: Optional[str] = None
    follow_up_count: int = 0
    trial_count: int = 0
    created_at: datetime
    updated_at: datetime


class EnquiryDetailRead(EnquirySummaryRead):
    follow_ups: List[FollowUpRead] = Field(default_factory=list)
    trial_lessons: List[TrialRead] = Field(default_factory=list)


class EnquiryStatsRead(BaseModel):
    total: int
    new_count: int
    contacted_count: int
    trial_scheduled_count: int
    trial_completed_count: int
    converted_count: int
    lost_count: int
    overdue_follow_ups: int


# ---------------------------------------------------------------------------
# Learners
# ---------------------------------------------------------------------------
class LearnerBase(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(min_length=7, max_length=30)
    email: Optional[EmailStr] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(default=None, max_length=40)
    address: Optional[str] = Field(default=None, max_length=1000)
    city: Optional[str] = Field(default="Pune", max_length=80)
    emergency_contact_name: Optional[str] = Field(default=None, max_length=160)
    emergency_contact_phone: Optional[str] = Field(default=None, max_length=30)
    emergency_contact_relation: Optional[str] = Field(default=None, max_length=80)
    vehicle_preference: VehicleCategory = VehicleCategory.CAR
    course_preference_id: Optional[UUID] = None
    driving_experience: DrivingExperience = DrivingExperience.NONE
    learners_licence_status: LicenceStatus = LicenceStatus.NONE
    learners_licence_number: Optional[str] = Field(default=None, max_length=64)
    learners_licence_issued_at: Optional[date] = None
    learners_licence_expires_at: Optional[date] = None
    preferred_start_date: Optional[date] = None
    preferred_instructor_id: Optional[UUID] = None
    assigned_instructor_id: Optional[UUID] = None
    woman_instructor_preferred: bool = False
    pickup_required: bool = False
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=3000)


class LearnerCreate(LearnerBase):
    user_id: Optional[UUID] = None
    create_account: bool = False
    account_password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class LearnerUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    email: Optional[EmailStr] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(default=None, max_length=40)
    address: Optional[str] = Field(default=None, max_length=1000)
    city: Optional[str] = Field(default=None, max_length=80)
    emergency_contact_name: Optional[str] = Field(default=None, max_length=160)
    emergency_contact_phone: Optional[str] = Field(default=None, max_length=30)
    emergency_contact_relation: Optional[str] = Field(default=None, max_length=80)
    vehicle_preference: Optional[VehicleCategory] = None
    course_preference_id: Optional[UUID] = None
    driving_experience: Optional[DrivingExperience] = None
    learners_licence_status: Optional[LicenceStatus] = None
    learners_licence_number: Optional[str] = Field(default=None, max_length=64)
    learners_licence_issued_at: Optional[date] = None
    learners_licence_expires_at: Optional[date] = None
    preferred_start_date: Optional[date] = None
    preferred_instructor_id: Optional[UUID] = None
    assigned_instructor_id: Optional[UUID] = None
    woman_instructor_preferred: Optional[bool] = None
    pickup_required: Optional[bool] = None
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=3000)
    is_active: Optional[bool] = None
    user_id: Optional[UUID] = None


class LearnerSelfUpdate(BaseModel):
    """Permitted fields a Learner/Parent can update on their own unified profile."""

    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    address: Optional[str] = Field(default=None, max_length=1000)
    city: Optional[str] = Field(default=None, max_length=80)
    emergency_contact_name: Optional[str] = Field(default=None, max_length=160)
    emergency_contact_phone: Optional[str] = Field(default=None, max_length=30)
    emergency_contact_relation: Optional[str] = Field(default=None, max_length=80)
    preferred_start_date: Optional[date] = None
    woman_instructor_preferred: Optional[bool] = None
    pickup_required: Optional[bool] = None
    pickup_location: Optional[str] = Field(default=None, max_length=300)


class LearnerSummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_code: str
    user_id: Optional[UUID] = None
    source_enquiry_id: Optional[UUID] = None
    full_name: str
    phone: str
    email: Optional[EmailStr] = None
    vehicle_preference: VehicleCategory
    course_preference_id: Optional[UUID] = None
    course_preference_name: Optional[str] = None
    driving_experience: DrivingExperience
    learners_licence_status: LicenceStatus
    assigned_instructor_id: Optional[UUID] = None
    assigned_instructor_name: Optional[str] = None
    woman_instructor_preferred: bool
    pickup_required: bool
    pickup_location: Optional[str] = None
    is_active: bool
    enrollment_count: int = 0
    document_count: int = 0
    created_at: datetime
    updated_at: datetime


class LearnerInstructorRead(BaseModel):
    """Restricted learner view returned to Instructors (only lesson-relevant data)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_code: str
    full_name: str
    phone: str
    vehicle_preference: VehicleCategory
    course_preference_name: Optional[str] = None
    driving_experience: DrivingExperience
    learners_licence_status: LicenceStatus
    pickup_required: bool
    pickup_location: Optional[str] = None
    woman_instructor_preferred: bool
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    assigned_instructor_id: Optional[UUID] = None
    assigned_instructor_name: Optional[str] = None
    is_active: bool
    enrollment_count: int = 0


class LearnerDetailRead(LearnerSummaryRead):
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    emergency_contact_relation: Optional[str] = None
    learners_licence_number: Optional[str] = None
    learners_licence_issued_at: Optional[date] = None
    learners_licence_expires_at: Optional[date] = None
    preferred_start_date: Optional[date] = None
    preferred_instructor_id: Optional[UUID] = None
    preferred_instructor_name: Optional[str] = None
    notes: Optional[str] = None


# ---------------------------------------------------------------------------
# Enrollments & Enquiry Conversion
# ---------------------------------------------------------------------------
class EnrollmentCreate(BaseModel):
    learner_id: UUID
    course_id: UUID
    start_date: Optional[date] = None
    expected_end_date: Optional[date] = None
    assigned_instructor_id: Optional[UUID] = None
    govt_fee_estimate_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    discount_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_amount_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_method: Optional[InitialPaymentMethod] = InitialPaymentMethod.PENDING
    initial_payment_reference: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=2000)


class EnrollmentUpdate(BaseModel):
    status: Optional[EnrollmentStatus] = None
    start_date: Optional[date] = None
    expected_end_date: Optional[date] = None
    assigned_instructor_id: Optional[UUID] = None
    govt_fee_estimate_inr: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    discount_inr: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_amount_inr: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_method: Optional[InitialPaymentMethod] = None
    initial_payment_reference: Optional[str] = Field(default=None, max_length=120)
    finance_invoice_ref: Optional[str] = Field(default=None, max_length=120)
    finance_sync_status: Optional[FinanceSyncStatus] = None
    notes: Optional[str] = Field(default=None, max_length=2000)


class EnrollmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enrollment_code: str
    learner_id: UUID
    learner_code: Optional[str] = None
    learner_name: Optional[str] = None
    course_id: UUID
    course_code: Optional[str] = None
    course_name: Optional[str] = None
    lesson_duration_minutes: Optional[int] = None
    source_enquiry_id: Optional[UUID] = None
    status: EnrollmentStatus
    start_date: Optional[date] = None
    expected_end_date: Optional[date] = None
    completed_at: Optional[datetime] = None
    assigned_instructor_id: Optional[UUID] = None
    assigned_instructor_name: Optional[str] = None
    course_fee_snapshot_inr: Decimal
    govt_fee_estimate_inr: Decimal
    discount_inr: Decimal
    initial_payment_amount_inr: Decimal
    initial_payment_method: Optional[InitialPaymentMethod] = None
    initial_payment_reference: Optional[str] = None
    finance_invoice_ref: Optional[str] = None
    finance_sync_status: FinanceSyncStatus
    allocated_lesson_credits: int
    credit_allocation_ref: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class EnquiryConvertRequest(BaseModel):
    """Convert an existing enquiry to a Learner + optional Enrollment without duplicates."""

    course_id: Optional[UUID] = None
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(default=None, max_length=40)
    address: Optional[str] = Field(default=None, max_length=1000)
    city: Optional[str] = Field(default="Pune", max_length=80)
    emergency_contact_name: Optional[str] = Field(default=None, max_length=160)
    emergency_contact_phone: Optional[str] = Field(default=None, max_length=30)
    emergency_contact_relation: Optional[str] = Field(default=None, max_length=80)
    driving_experience: DrivingExperience = DrivingExperience.NONE
    preferred_start_date: Optional[date] = None
    assigned_instructor_id: Optional[UUID] = None
    woman_instructor_preferred: bool = False
    pickup_required: Optional[bool] = None
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    create_enrollment: bool = True
    govt_fee_estimate_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    discount_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_amount_inr: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )
    initial_payment_method: Optional[InitialPaymentMethod] = InitialPaymentMethod.PENDING
    initial_payment_reference: Optional[str] = Field(default=None, max_length=120)
    create_account: bool = False
    account_password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    notes: Optional[str] = Field(default=None, max_length=2000)


class EnquiryConvertResponse(BaseModel):
    enquiry: EnquirySummaryRead
    learner: LearnerDetailRead
    enrollment: Optional[EnrollmentRead] = None
    reused_existing_learner: bool = False


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
class DocumentStatusUpdate(BaseModel):
    status: DocumentStatus
    rejection_reason: Optional[str] = Field(default=None, max_length=255)


class LearnerDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    learner_code: Optional[str] = None
    learner_name: Optional[str] = None
    document_type_id: UUID
    document_type_code: Optional[str] = None
    document_type_label: Optional[str] = None
    status: DocumentStatus
    original_filename: str
    storage_backend: str
    mime_type: Optional[str] = None
    file_size_bytes: Optional[int] = None
    checksum_sha256: Optional[str] = None
    document_number: Optional[str] = None
    expires_at: Optional[date] = None
    rejection_reason: Optional[str] = None
    uploaded_by_id: Optional[UUID] = None
    uploaded_at: Optional[datetime] = None
    verified_by_id: Optional[UUID] = None
    verified_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
