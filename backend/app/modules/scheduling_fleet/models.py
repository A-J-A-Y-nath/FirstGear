"""SQLAlchemy 2.0 ORM models for Scheduling, Availability, Instructor, and Fleet Management.

All tables follow FirstGear conventions:
- UUID v4 primary keys via shared `GUID()` type
- Timezone-aware UTC timestamps via `TimestampMixin`
- `native_enum=False` for cross-dialect Alembic & SQLite compatibility
- No independent credit ledger (uses shared Enrollment credit contract)
"""

from datetime import date, datetime, time
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, GUID, TimestampMixin, UUIDPrimaryKeyMixin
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
from app.utils.datetime import utc_now


def _enum_col(enum_cls, name: str, length: int = 32):
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        length=length,
        values_callable=lambda cls: [member.value for member in cls],
    )


# ---------------------------------------------------------------------------
# 1. Learner Availability & Scheduling Preferences
# ---------------------------------------------------------------------------
class LearnerSchedulingPreference(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "learner_scheduling_preferences"
    __table_args__ = (
        UniqueConstraint("learner_id", name="uq_learner_scheduling_preferences_learner_id"),
        Index("ix_learner_sched_pref_learner_id", "learner_id"),
        Index("ix_learner_sched_pref_instructor_id", "preferred_instructor_id"),
    )

    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    day_pattern: Mapped[DayPatternPreset] = mapped_column(
        _enum_col(DayPatternPreset, "sf_day_pattern_enum"),
        nullable=False,
        default=DayPatternPreset.WEEKDAYS,
    )
    preferred_time_ranges: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    preferred_lessons_per_week: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    preferred_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    preferred_instructor_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("instructor_profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    woman_instructor_preferred: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    home_pickup_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pickup_location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class LearnerAvailabilityRule(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Recurring weekly availability stored independently from date-specific overrides."""

    __tablename__ = "learner_availability_rules"
    __table_args__ = (
        CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="ck_learner_avail_dow"),
        CheckConstraint("start_time < end_time", name="ck_learner_avail_time_range"),
        Index("ix_learner_avail_rules_learner_dow", "learner_id", "day_of_week"),
    )

    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=Mon .. 6=Sun
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    preset_label: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class LearnerAvailabilityOverride(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Date-specific availability overrides (unavailable dates or custom time ranges)."""

    __tablename__ = "learner_availability_overrides"
    __table_args__ = (
        CheckConstraint(
            "(start_time IS NULL AND end_time IS NULL) OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)",
            name="ck_learner_override_time_pair",
        ),
        Index("ix_learner_avail_overrides_learner_date", "learner_id", "override_date"),
    )

    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="CASCADE"),
        nullable=False,
    )
    override_date: Mapped[date] = mapped_column(Date, nullable=False)
    override_type: Mapped[OverrideType] = mapped_column(
        _enum_col(OverrideType, "sf_override_type_enum"),
        nullable=False,
        default=OverrideType.UNAVAILABLE,
    )
    start_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    end_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)


# ---------------------------------------------------------------------------
# 2. Instructor Management, Shifts, and Leave
# ---------------------------------------------------------------------------
class InstructorProfile(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "instructor_profiles"
    __table_args__ = (
        Index("ix_instructor_profiles_employee_code", "employee_code", unique=True),
        Index("ix_instructor_profiles_user_id", "user_id", unique=True),
        Index("ix_instructor_profiles_status", "employment_status"),
        Index("ix_instructor_profiles_is_active", "is_active"),
    )

    user_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    employee_code: Mapped[str] = mapped_column(String(32), nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    gender: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    is_woman: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    experience_years: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    qualifications: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    licence_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    licence_expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    qualified_categories: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    employment_status: Mapped[InstructorEmploymentStatus] = mapped_column(
        _enum_col(InstructorEmploymentStatus, "sf_instructor_emp_status_enum"),
        nullable=False,
        default=InstructorEmploymentStatus.ACTIVE,
    )
    weekly_holiday_days: Mapped[List[int]] = mapped_column(JSON, nullable=False, default=list)
    max_daily_lessons: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    supports_home_pickup: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    joined_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    shifts: Mapped[List["InstructorShift"]] = relationship(
        "InstructorShift",
        back_populates="instructor",
        cascade="all, delete-orphan",
        order_by="InstructorShift.day_of_week, InstructorShift.start_time",
    )
    leaves: Mapped[List["InstructorLeave"]] = relationship(
        "InstructorLeave",
        back_populates="instructor",
        cascade="all, delete-orphan",
        order_by="InstructorLeave.start_date.desc()",
    )


class InstructorShift(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "instructor_shifts"
    __table_args__ = (
        CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="ck_instructor_shift_dow"),
        CheckConstraint("start_time < end_time", name="ck_instructor_shift_time_range"),
        Index("ix_instructor_shifts_instructor_dow", "instructor_id", "day_of_week"),
    )

    instructor_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("instructor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    shift_label: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    instructor: Mapped["InstructorProfile"] = relationship("InstructorProfile", back_populates="shifts")


class InstructorLeave(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "instructor_leaves"
    __table_args__ = (
        CheckConstraint("start_date <= end_date", name="ck_instructor_leave_dates"),
        CheckConstraint(
            "(start_time IS NULL AND end_time IS NULL) OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)",
            name="ck_instructor_leave_time_pair",
        ),
        Index("ix_instructor_leaves_instructor_dates", "instructor_id", "start_date", "end_date"),
        Index("ix_instructor_leaves_status", "status"),
    )

    instructor_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("instructor_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    leave_type: Mapped[LeaveType] = mapped_column(
        _enum_col(LeaveType, "sf_leave_type_enum"),
        nullable=False,
        default=LeaveType.LEAVE,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    start_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    end_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[LeaveStatus] = mapped_column(
        _enum_col(LeaveStatus, "sf_leave_status_enum"),
        nullable=False,
        default=LeaveStatus.APPROVED,
    )
    approved_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    instructor: Mapped["InstructorProfile"] = relationship("InstructorProfile", back_populates="leaves")


# ---------------------------------------------------------------------------
# 3. Vehicle / Fleet Management, Maintenance, Fuel, Breakdowns
# ---------------------------------------------------------------------------
class Vehicle(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "vehicles"
    __table_args__ = (
        Index("ix_vehicles_registration_number", "registration_number", unique=True),
        Index("ix_vehicles_category", "category"),
        Index("ix_vehicles_status", "status"),
        Index("ix_vehicles_insurance_expiry", "insurance_expiry_date"),
        Index("ix_vehicles_puc_expiry", "puc_expiry_date"),
    )

    registration_number: Mapped[str] = mapped_column(String(32), nullable=False)
    category: Mapped[FleetVehicleCategory] = mapped_column(
        _enum_col(FleetVehicleCategory, "sf_vehicle_category_enum"),
        nullable=False,
        default=FleetVehicleCategory.CAR,
    )
    make: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    model: Mapped[str] = mapped_column(String(120), nullable=False)
    year: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    fuel_type: Mapped[FuelType] = mapped_column(
        _enum_col(FuelType, "sf_fuel_type_enum"),
        nullable=False,
        default=FuelType.PETROL,
    )
    transmission: Mapped[TransmissionType] = mapped_column(
        _enum_col(TransmissionType, "sf_transmission_type_enum"),
        nullable=False,
        default=TransmissionType.MANUAL,
    )
    status: Mapped[VehicleStatus] = mapped_column(
        _enum_col(VehicleStatus, "sf_vehicle_status_enum"),
        nullable=False,
        default=VehicleStatus.AVAILABLE,
    )
    color: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    has_dual_control: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    odometer_km: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    registration_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    registration_expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    insurance_provider: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    insurance_policy_number: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    insurance_expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    puc_certificate_number: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    puc_expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    last_service_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    next_service_due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    maintenance_records: Mapped[List["VehicleMaintenanceRecord"]] = relationship(
        "VehicleMaintenanceRecord",
        back_populates="vehicle",
        cascade="all, delete-orphan",
        order_by="VehicleMaintenanceRecord.service_date.desc()",
    )
    fuel_logs: Mapped[List["VehicleFuelLog"]] = relationship(
        "VehicleFuelLog",
        back_populates="vehicle",
        cascade="all, delete-orphan",
        order_by="VehicleFuelLog.fuel_date.desc()",
    )
    breakdown_reports: Mapped[List["VehicleBreakdownReport"]] = relationship(
        "VehicleBreakdownReport",
        back_populates="vehicle",
        cascade="all, delete-orphan",
        order_by="VehicleBreakdownReport.reported_at.desc()",
    )


class VehicleMaintenanceRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "vehicle_maintenance_records"
    __table_args__ = (
        Index("ix_vehicle_maint_vehicle_id", "vehicle_id"),
        Index("ix_vehicle_maint_service_date", "service_date"),
        Index("ix_vehicle_maint_status", "status"),
    )

    vehicle_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="CASCADE"),
        nullable=False,
    )
    record_type: Mapped[MaintenanceRecordType] = mapped_column(
        _enum_col(MaintenanceRecordType, "sf_maint_type_enum"),
        nullable=False,
        default=MaintenanceRecordType.SCHEDULED_SERVICE,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    next_service_due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    next_service_odometer_km: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    odometer_km: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    cost_inr: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    vendor_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    status: Mapped[MaintenanceStatus] = mapped_column(
        _enum_col(MaintenanceStatus, "sf_maint_status_enum"),
        nullable=False,
        default=MaintenanceStatus.SCHEDULED,
    )
    created_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    vehicle: Mapped["Vehicle"] = relationship("Vehicle", back_populates="maintenance_records")


class VehicleFuelLog(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "vehicle_fuel_logs"
    __table_args__ = (
        CheckConstraint("liters > 0", name="ck_fuel_log_liters_pos"),
        CheckConstraint("cost_inr >= 0", name="ck_fuel_log_cost_nonneg"),
        Index("ix_vehicle_fuel_logs_vehicle_id", "vehicle_id"),
        Index("ix_vehicle_fuel_logs_fuel_date", "fuel_date"),
    )

    vehicle_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="CASCADE"),
        nullable=False,
    )
    fuel_date: Mapped[date] = mapped_column(Date, nullable=False)
    liters: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    cost_inr: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    odometer_km: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    fuel_station: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    logged_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    vehicle: Mapped["Vehicle"] = relationship("Vehicle", back_populates="fuel_logs")


class VehicleBreakdownReport(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "vehicle_breakdown_reports"
    __table_args__ = (
        Index("ix_vehicle_breakdowns_vehicle_id", "vehicle_id"),
        Index("ix_vehicle_breakdowns_status", "status"),
    )

    vehicle_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="CASCADE"),
        nullable=False,
    )
    reported_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
    )
    severity: Mapped[BreakdownSeverity] = mapped_column(
        _enum_col(BreakdownSeverity, "sf_breakdown_severity_enum"),
        nullable=False,
        default=BreakdownSeverity.HIGH,
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[BreakdownStatus] = mapped_column(
        _enum_col(BreakdownStatus, "sf_breakdown_status_enum"),
        nullable=False,
        default=BreakdownStatus.REASSIGNMENT_PENDING,
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    resolution_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    vehicle: Mapped["Vehicle"] = relationship("Vehicle", back_populates="breakdown_reports")
    proposals: Mapped[List["BreakdownReassignmentProposal"]] = relationship(
        "BreakdownReassignmentProposal",
        back_populates="breakdown_report",
        cascade="all, delete-orphan",
    )


# ---------------------------------------------------------------------------
# 4. Lesson Bookings, Change Requests, Audit History, Breakdown Proposals
# ---------------------------------------------------------------------------
class LessonBooking(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "lesson_bookings"
    __table_args__ = (
        CheckConstraint("start_at < end_at", name="ck_lesson_booking_time_range"),
        CheckConstraint("duration_minutes >= 30 AND duration_minutes <= 180", name="ck_lesson_booking_duration"),
        Index("ix_lesson_bookings_booking_code", "booking_code", unique=True),
        Index("ix_lesson_bookings_learner_start", "learner_id", "start_at"),
        Index("ix_lesson_bookings_instructor_start", "instructor_id", "start_at"),
        Index("ix_lesson_bookings_vehicle_start", "vehicle_id", "start_at"),
        Index("ix_lesson_bookings_date", "scheduled_date"),
        Index("ix_lesson_bookings_status", "status"),
    )

    booking_code: Mapped[str] = mapped_column(String(32), nullable=False)
    learner_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("learners.id", ondelete="RESTRICT"),
        nullable=False,
    )
    enrollment_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("enrollments.id", ondelete="SET NULL"),
        nullable=True,
    )
    instructor_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("instructor_profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    vehicle_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="RESTRICT"),
        nullable=True,
    )
    lesson_type: Mapped[LessonType] = mapped_column(
        _enum_col(LessonType, "sf_lesson_type_enum"),
        nullable=False,
    )
    status: Mapped[LessonStatus] = mapped_column(
        _enum_col(LessonStatus, "sf_lesson_status_enum"),
        nullable=False,
        default=LessonStatus.CONFIRMED,
    )
    scheduled_date: Mapped[date] = mapped_column(Date, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    pickup_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pickup_location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    booking_source: Mapped[BookingSource] = mapped_column(
        _enum_col(BookingSource, "sf_booking_source_enum"),
        nullable=False,
        default=BookingSource.STAFF_ASSISTED,
    )
    booked_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Credit integration reference (no local credit ledger)
    credit_transaction_ref: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    credit_policy_applied: Mapped[CreditPolicyOutcome] = mapped_column(
        _enum_col(CreditPolicyOutcome, "sf_credit_policy_enum"),
        nullable=False,
        default=CreditPolicyOutcome.DEBITED,
    )

    # Cancellation metadata
    cancellation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cancelled_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    cancelled_by_role: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancellation_is_school_initiated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    cancellation_hours_before: Mapped[Optional[Decimal]] = mapped_column(Numeric(8, 2), nullable=True)

    # Link to prior booking for reschedule history
    original_booking_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("lesson_bookings.id", ondelete="SET NULL"),
        nullable=True,
    )

    history: Mapped[List["BookingHistory"]] = relationship(
        "BookingHistory",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="BookingHistory.created_at.desc()",
    )


class BookingHistory(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "lesson_booking_history"
    __table_args__ = (
        Index("ix_lesson_booking_history_booking_id", "booking_id"),
    )

    booking_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("lesson_bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)
    summary: Mapped[str] = mapped_column(String(500), nullable=False)
    actor_user_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    snapshot: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
    )

    booking: Mapped["LessonBooking"] = relationship("LessonBooking", back_populates="history")


class BookingChangeRequest(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "booking_change_requests"
    __table_args__ = (
        Index("ix_booking_change_requests_booking_id", "booking_id"),
        Index("ix_booking_change_requests_status", "status"),
    )

    booking_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("lesson_bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    requested_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    request_type: Mapped[ChangeRequestType] = mapped_column(
        _enum_col(ChangeRequestType, "sf_change_req_type_enum"),
        nullable=False,
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    preferred_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    preferred_start_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    preferred_end_time: Mapped[Optional[time]] = mapped_column(Time, nullable=True)
    status: Mapped[ChangeRequestStatus] = mapped_column(
        _enum_col(ChangeRequestStatus, "sf_change_req_status_enum"),
        nullable=False,
        default=ChangeRequestStatus.PENDING,
    )
    reviewed_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class BreakdownReassignmentProposal(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "breakdown_reassignment_proposals"
    __table_args__ = (
        Index("ix_breakdown_proposals_report_id", "breakdown_report_id"),
        Index("ix_breakdown_proposals_booking_id", "booking_id"),
        Index("ix_breakdown_proposals_status", "status"),
    )

    breakdown_report_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("vehicle_breakdown_reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    booking_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("lesson_bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    original_vehicle_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    proposed_vehicle_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("vehicles.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[ProposalStatus] = mapped_column(
        _enum_col(ProposalStatus, "sf_proposal_status_enum"),
        nullable=False,
        default=ProposalStatus.PENDING,
    )
    approved_by_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    breakdown_report: Mapped["VehicleBreakdownReport"] = relationship(
        "VehicleBreakdownReport",
        back_populates="proposals",
    )
