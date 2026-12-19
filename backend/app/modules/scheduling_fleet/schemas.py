"""Pydantic v2 request and response schemas for Scheduling, Availability, Instructor, and Fleet."""

from datetime import date, datetime, time
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.scheduling_fleet.constants import (
    BookingSource,
    BreakdownSeverity,
    BreakdownStatus,
    ChangeRequestStatus,
    ChangeRequestType,
    CreditPolicyOutcome,
    DayPatternPreset,
    FleetVehicleCategory,
    FuelType,
    InstructorEmploymentStatus,
    LeaveStatus,
    LeaveType,
    LessonStatus,
    LessonType,
    MaintenanceRecordType,
    MaintenanceStatus,
    OverrideType,
    ProposalStatus,
    TransmissionType,
    VehicleStatus,
)


# ---------------------------------------------------------------------------
# 1. Learner Availability & Preferences
# ---------------------------------------------------------------------------
class TimeWindowInput(BaseModel):
    day_of_week: int = Field(ge=0, le=6, description="0=Monday .. 6=Sunday")
    start_time: time
    end_time: time
    preset_label: Optional[str] = Field(default=None, max_length=32)

    @model_validator(mode="after")
    def validate_times(self) -> "TimeWindowInput":
        if self.start_time >= self.end_time:
            raise ValueError("start_time must be earlier than end_time.")
        return self


class AvailabilityRuleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    day_of_week: int
    start_time: time
    end_time: time
    preset_label: Optional[str] = None
    is_active: bool


class AvailabilityOverrideCreate(BaseModel):
    override_date: date
    override_type: OverrideType = OverrideType.UNAVAILABLE
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    reason: Optional[str] = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validate_pair(self) -> "AvailabilityOverrideCreate":
        if (self.start_time is None) != (self.end_time is None):
            raise ValueError("Both start_time and end_time must be provided together.")
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValueError("start_time must be earlier than end_time.")
        return self


class AvailabilityOverrideRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    override_date: date
    override_type: OverrideType
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    reason: Optional[str] = None
    created_at: datetime


class LearnerPreferencesInput(BaseModel):
    day_pattern: DayPatternPreset = DayPatternPreset.WEEKDAYS
    preferred_time_ranges: List[str] = Field(default_factory=list)
    preferred_lessons_per_week: int = Field(default=3, ge=1, le=14)
    preferred_start_date: Optional[date] = None
    preferred_instructor_id: Optional[UUID] = None
    woman_instructor_preferred: bool = False
    home_pickup_required: bool = False
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = None


class LearnerPreferencesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    day_pattern: DayPatternPreset
    preferred_time_ranges: List[str]
    preferred_lessons_per_week: int
    preferred_start_date: Optional[date] = None
    preferred_instructor_id: Optional[UUID] = None
    woman_instructor_preferred: bool
    home_pickup_required: bool
    pickup_location: Optional[str] = None
    notes: Optional[str] = None
    updated_at: datetime


class AvailabilityConflictRead(BaseModel):
    booking_id: UUID
    booking_code: str
    scheduled_date: date
    start_time: time
    end_time: time
    lesson_type: LessonType
    reason: str


class LearnerAvailabilityUpdate(BaseModel):
    preferences: Optional[LearnerPreferencesInput] = None
    weekly_rules: List[TimeWindowInput] = Field(default_factory=list)


class LearnerAvailabilityBundleRead(BaseModel):
    learner_id: UUID
    preferences: Optional[LearnerPreferencesRead] = None
    weekly_rules: List[AvailabilityRuleRead] = Field(default_factory=list)
    overrides: List[AvailabilityOverrideRead] = Field(default_factory=list)
    conflicting_bookings: List[AvailabilityConflictRead] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 2. Instructor Management, Shifts, and Leave
# ---------------------------------------------------------------------------
class InstructorShiftInput(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    shift_label: Optional[str] = Field(default=None, max_length=48)
    is_active: bool = True

    @model_validator(mode="after")
    def validate_times(self) -> "InstructorShiftInput":
        if self.start_time >= self.end_time:
            raise ValueError("start_time must be earlier than end_time.")
        return self


class InstructorShiftRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    instructor_id: UUID
    day_of_week: int
    start_time: time
    end_time: time
    shift_label: Optional[str] = None
    is_active: bool


class InstructorLeaveCreate(BaseModel):
    leave_type: LeaveType = LeaveType.LEAVE
    start_date: date
    end_date: date
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    reason: Optional[str] = Field(default=None, max_length=255)
    status: LeaveStatus = LeaveStatus.APPROVED

    @model_validator(mode="after")
    def validate_leave(self) -> "InstructorLeaveCreate":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date.")
        if (self.start_time is None) != (self.end_time is None):
            raise ValueError("Both start_time and end_time must be provided together.")
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValueError("start_time must be earlier than end_time.")
        return self


class InstructorLeaveRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    instructor_id: UUID
    leave_type: LeaveType
    start_date: date
    end_date: date
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    reason: Optional[str] = None
    status: LeaveStatus
    approved_by_id: Optional[UUID] = None
    created_at: datetime


class InstructorCreate(BaseModel):
    user_id: Optional[UUID] = None
    employee_code: Optional[str] = Field(default=None, max_length=32)
    full_name: str = Field(min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=255)
    phone: str = Field(min_length=5, max_length=30)
    gender: Optional[str] = Field(default=None, max_length=32)
    is_woman: bool = False
    experience_years: int = Field(default=0, ge=0, le=60)
    qualifications: List[str] = Field(default_factory=list)
    licence_number: Optional[str] = Field(default=None, max_length=64)
    licence_expiry_date: Optional[date] = None
    qualified_categories: List[str] = Field(min_length=1)
    employment_status: InstructorEmploymentStatus = InstructorEmploymentStatus.ACTIVE
    weekly_holiday_days: List[int] = Field(default_factory=list)
    max_daily_lessons: int = Field(default=8, ge=1, le=20)
    supports_home_pickup: bool = True
    joined_date: Optional[date] = None
    bio: Optional[str] = None
    notes: Optional[str] = None
    shifts: List[InstructorShiftInput] = Field(default_factory=list)


class InstructorUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, min_length=5, max_length=30)
    gender: Optional[str] = Field(default=None, max_length=32)
    is_woman: Optional[bool] = None
    experience_years: Optional[int] = Field(default=None, ge=0, le=60)
    qualifications: Optional[List[str]] = None
    licence_number: Optional[str] = Field(default=None, max_length=64)
    licence_expiry_date: Optional[date] = None
    qualified_categories: Optional[List[str]] = None
    employment_status: Optional[InstructorEmploymentStatus] = None
    weekly_holiday_days: Optional[List[int]] = None
    max_daily_lessons: Optional[int] = Field(default=None, ge=1, le=20)
    supports_home_pickup: Optional[bool] = None
    joined_date: Optional[date] = None
    bio: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class InstructorRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: Optional[UUID] = None
    employee_code: str
    full_name: str
    email: Optional[str] = None
    phone: str
    gender: Optional[str] = None
    is_woman: bool
    experience_years: int
    qualifications: List[str]
    licence_number: Optional[str] = None
    licence_expiry_date: Optional[date] = None
    qualified_categories: List[str]
    employment_status: InstructorEmploymentStatus
    weekly_holiday_days: List[int]
    max_daily_lessons: int
    supports_home_pickup: bool
    joined_date: Optional[date] = None
    bio: Optional[str] = None
    notes: Optional[str] = None
    is_active: bool
    shifts: List[InstructorShiftRead] = Field(default_factory=list)
    leaves: List[InstructorLeaveRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# 3. Vehicles, Maintenance, Fuel, Breakdowns
# ---------------------------------------------------------------------------
class VehicleCreate(BaseModel):
    registration_number: str = Field(min_length=2, max_length=32)
    category: FleetVehicleCategory = FleetVehicleCategory.CAR
    make: Optional[str] = Field(default=None, max_length=80)
    model: str = Field(min_length=1, max_length=120)
    year: Optional[int] = Field(default=None, ge=1990, le=2040)
    fuel_type: FuelType = FuelType.PETROL
    transmission: TransmissionType = TransmissionType.MANUAL
    status: VehicleStatus = VehicleStatus.AVAILABLE
    color: Optional[str] = Field(default=None, max_length=40)
    has_dual_control: bool = True
    odometer_km: int = Field(default=0, ge=0)
    registration_date: Optional[date] = None
    registration_expiry_date: Optional[date] = None
    insurance_provider: Optional[str] = Field(default=None, max_length=120)
    insurance_policy_number: Optional[str] = Field(default=None, max_length=80)
    insurance_expiry_date: Optional[date] = None
    puc_certificate_number: Optional[str] = Field(default=None, max_length=80)
    puc_expiry_date: Optional[date] = None
    last_service_date: Optional[date] = None
    next_service_due_date: Optional[date] = None
    notes: Optional[str] = None


class VehicleUpdate(BaseModel):
    category: Optional[FleetVehicleCategory] = None
    make: Optional[str] = Field(default=None, max_length=80)
    model: Optional[str] = Field(default=None, min_length=1, max_length=120)
    year: Optional[int] = Field(default=None, ge=1990, le=2040)
    fuel_type: Optional[FuelType] = None
    transmission: Optional[TransmissionType] = None
    status: Optional[VehicleStatus] = None
    color: Optional[str] = Field(default=None, max_length=40)
    has_dual_control: Optional[bool] = None
    odometer_km: Optional[int] = Field(default=None, ge=0)
    registration_date: Optional[date] = None
    registration_expiry_date: Optional[date] = None
    insurance_provider: Optional[str] = Field(default=None, max_length=120)
    insurance_policy_number: Optional[str] = Field(default=None, max_length=80)
    insurance_expiry_date: Optional[date] = None
    puc_certificate_number: Optional[str] = Field(default=None, max_length=80)
    puc_expiry_date: Optional[date] = None
    last_service_date: Optional[date] = None
    next_service_due_date: Optional[date] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class VehicleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    registration_number: str
    category: FleetVehicleCategory
    make: Optional[str] = None
    model: str
    year: Optional[int] = None
    fuel_type: FuelType
    transmission: TransmissionType
    status: VehicleStatus
    color: Optional[str] = None
    has_dual_control: bool
    odometer_km: int
    registration_date: Optional[date] = None
    registration_expiry_date: Optional[date] = None
    insurance_provider: Optional[str] = None
    insurance_policy_number: Optional[str] = None
    insurance_expiry_date: Optional[date] = None
    puc_certificate_number: Optional[str] = None
    puc_expiry_date: Optional[date] = None
    last_service_date: Optional[date] = None
    next_service_due_date: Optional[date] = None
    notes: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class VehicleReminderRead(BaseModel):
    vehicle_id: UUID
    registration_number: str
    model: str
    reminder_type: str  # insurance | puc | registration | service
    expiry_date: date
    days_remaining: int
    is_overdue: bool


class MaintenanceCreate(BaseModel):
    record_type: MaintenanceRecordType = MaintenanceRecordType.SCHEDULED_SERVICE
    title: str = Field(min_length=2, max_length=160)
    description: Optional[str] = None
    service_date: date
    next_service_due_date: Optional[date] = None
    next_service_odometer_km: Optional[int] = Field(default=None, ge=0)
    odometer_km: Optional[int] = Field(default=None, ge=0)
    cost_inr: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    vendor_name: Optional[str] = Field(default=None, max_length=160)
    status: MaintenanceStatus = MaintenanceStatus.SCHEDULED
    mark_vehicle_under_maintenance: bool = False


class MaintenanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID
    record_type: MaintenanceRecordType
    title: str
    description: Optional[str] = None
    service_date: date
    next_service_due_date: Optional[date] = None
    next_service_odometer_km: Optional[int] = None
    odometer_km: Optional[int] = None
    cost_inr: Decimal
    vendor_name: Optional[str] = None
    status: MaintenanceStatus
    created_by_id: Optional[UUID] = None
    created_at: datetime


class FuelLogCreate(BaseModel):
    fuel_date: date
    liters: Decimal = Field(gt=Decimal("0"))
    cost_inr: Decimal = Field(ge=Decimal("0"))
    odometer_km: Optional[int] = Field(default=None, ge=0)
    fuel_station: Optional[str] = Field(default=None, max_length=160)
    notes: Optional[str] = Field(default=None, max_length=255)


class FuelLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID
    fuel_date: date
    liters: Decimal
    cost_inr: Decimal
    odometer_km: Optional[int] = None
    fuel_station: Optional[str] = None
    notes: Optional[str] = None
    logged_by_id: Optional[UUID] = None
    created_at: datetime


class BreakdownReportCreate(BaseModel):
    severity: BreakdownSeverity = BreakdownSeverity.HIGH
    description: str = Field(min_length=5, max_length=1000)
    location: Optional[str] = Field(default=None, max_length=255)


class BreakdownProposalRead(BaseModel):
    id: UUID
    breakdown_report_id: UUID
    booking_id: UUID
    booking_code: Optional[str] = None
    scheduled_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    original_vehicle_id: UUID
    proposed_vehicle_id: Optional[UUID] = None
    proposed_vehicle_label: Optional[str] = None
    status: ProposalStatus
    approved_by_id: Optional[UUID] = None
    approved_at: Optional[datetime] = None
    notes: Optional[str] = None


class BreakdownReportRead(BaseModel):
    id: UUID
    vehicle_id: UUID
    vehicle_registration: Optional[str] = None
    reported_by_id: Optional[UUID] = None
    reported_at: datetime
    severity: BreakdownSeverity
    description: str
    location: Optional[str] = None
    status: BreakdownStatus
    resolved_at: Optional[datetime] = None
    resolution_notes: Optional[str] = None
    affected_bookings_count: int = 0
    proposals: List[BreakdownProposalRead] = Field(default_factory=list)


class BreakdownResolveRequest(BaseModel):
    resolution_notes: Optional[str] = None
    restore_vehicle_status: VehicleStatus = VehicleStatus.AVAILABLE


# ---------------------------------------------------------------------------
# 4. Lesson Bookings, Cancellation, Rescheduling, Suggestions
# ---------------------------------------------------------------------------
class LessonBookingCreate(BaseModel):
    learner_id: UUID
    enrollment_id: Optional[UUID] = None
    instructor_id: UUID
    vehicle_id: Optional[UUID] = None
    lesson_type: LessonType
    scheduled_date: date
    start_time: time
    duration_minutes: int = Field(default=60, ge=30, le=180)
    pickup_required: bool = False
    pickup_location: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = None
    booking_source: Optional[BookingSource] = None
    skip_learner_availability_check: bool = False


class LessonBookingCancelRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
    school_initiated: bool = False


class LessonBookingRescheduleRequest(BaseModel):
    new_date: date
    new_start_time: time
    new_duration_minutes: Optional[int] = Field(default=None, ge=30, le=180)
    new_instructor_id: Optional[UUID] = None
    new_vehicle_id: Optional[UUID] = None
    reason: Optional[str] = Field(default=None, max_length=500)


class BookingHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    booking_id: UUID
    event_type: str
    summary: str
    actor_user_id: Optional[UUID] = None
    snapshot: dict
    created_at: datetime


class LessonBookingRead(BaseModel):
    id: UUID
    booking_code: str
    learner_id: UUID
    learner_name: Optional[str] = None
    enrollment_id: Optional[UUID] = None
    instructor_id: UUID
    instructor_name: Optional[str] = None
    vehicle_id: Optional[UUID] = None
    vehicle_label: Optional[str] = None
    lesson_type: LessonType
    status: LessonStatus
    scheduled_date: date
    start_time: time
    end_time: time
    start_at: datetime
    end_at: datetime
    duration_minutes: int
    pickup_required: bool
    pickup_location: Optional[str] = None
    notes: Optional[str] = None
    booking_source: BookingSource
    credit_transaction_ref: Optional[str] = None
    credit_policy_applied: CreditPolicyOutcome
    cancellation_reason: Optional[str] = None
    cancelled_by_id: Optional[UUID] = None
    cancelled_by_role: Optional[str] = None
    cancelled_at: Optional[datetime] = None
    cancellation_is_school_initiated: bool
    cancellation_hours_before: Optional[Decimal] = None
    original_booking_id: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime


class BookingChangeRequestCreate(BaseModel):
    booking_id: UUID
    request_type: ChangeRequestType
    reason: str = Field(min_length=3, max_length=500)
    preferred_date: Optional[date] = None
    preferred_start_time: Optional[time] = None
    preferred_end_time: Optional[time] = None


class BookingChangeRequestReview(BaseModel):
    status: ChangeRequestStatus
    review_notes: Optional[str] = Field(default=None, max_length=500)


class BookingChangeRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    booking_id: UUID
    requested_by_id: Optional[UUID] = None
    request_type: ChangeRequestType
    reason: str
    preferred_date: Optional[date] = None
    preferred_start_time: Optional[time] = None
    preferred_end_time: Optional[time] = None
    status: ChangeRequestStatus
    reviewed_by_id: Optional[UUID] = None
    reviewed_at: Optional[datetime] = None
    review_notes: Optional[str] = None
    created_at: datetime


class SchedulingSuggestionRequest(BaseModel):
    learner_id: UUID
    lesson_type: LessonType = LessonType.CAR
    start_date: date
    end_date: date
    duration_minutes: int = Field(default=60, ge=30, le=180)
    max_suggestions: int = Field(default=10, ge=1, le=50)
    pickup_required: Optional[bool] = None

    @model_validator(mode="after")
    def validate_range(self) -> "SchedulingSuggestionRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date cannot be after end_date.")
        if (self.end_date - self.start_date).days > 31:
            raise ValueError("Suggestion window cannot exceed 31 days.")
        return self


class SchedulingSuggestionCandidate(BaseModel):
    scheduled_date: date
    start_time: time
    end_time: time
    duration_minutes: int
    lesson_type: LessonType
    instructor_id: UUID
    instructor_name: str
    instructor_is_woman: bool
    vehicle_id: Optional[UUID] = None
    vehicle_label: Optional[str] = None
    score: float
    score_reasons: List[str] = Field(default_factory=list)
    instructor_day_bookings: int = 0


class ConstraintValidationResult(BaseModel):
    is_valid: bool
    violations: List[str] = Field(default_factory=list)
    available_credits: int = 0
