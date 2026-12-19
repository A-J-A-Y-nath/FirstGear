"""Add Scheduling, Availability, Instructor, and Vehicle Management tables.

Revision ID: 0003_scheduling_fleet
Revises: 0002_add_practice_tests
Create Date: 2026-12-19 16:40:00+00:00

NOTE: If another developer branch added a sibling migration (e.g. student_enrollment)
and `alembic heads` reports multiple heads, run:
    alembic merge heads -m "merge_heads"
or update `down_revision` before running `alembic upgrade head`.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.db.base import GUID

revision: str = "0003_scheduling_fleet"
down_revision: Union[str, None] = "0002_add_practice_tests"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _enum(values: tuple[str, ...], name: str, length: int = 32) -> sa.Enum:
    return sa.Enum(*values, name=name, native_enum=False, length=length)


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    # 1. Instructor Profiles, Shifts, and Leave
    op.create_table(
        "instructor_profiles",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("user_id", GUID(), nullable=True),
        sa.Column("employee_code", sa.String(length=32), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("phone", sa.String(length=30), nullable=False),
        sa.Column("gender", sa.String(length=32), nullable=True),
        sa.Column("is_woman", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("experience_years", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("qualifications", sa.JSON(), nullable=False),
        sa.Column("licence_number", sa.String(length=64), nullable=True),
        sa.Column("licence_expiry_date", sa.Date(), nullable=True),
        sa.Column("qualified_categories", sa.JSON(), nullable=False),
        sa.Column(
            "employment_status",
            _enum(("active", "on_leave", "probation", "inactive"), "sf_instructor_emp_status_enum"),
            nullable=False,
            server_default="active",
        ),
        sa.Column("weekly_holiday_days", sa.JSON(), nullable=False),
        sa.Column("max_daily_lessons", sa.Integer(), nullable=False, server_default="8"),
        sa.Column("supports_home_pickup", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("joined_date", sa.Date(), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_instructor_profiles_employee_code", "instructor_profiles", ["employee_code"], unique=True)
    op.create_index("ix_instructor_profiles_user_id", "instructor_profiles", ["user_id"], unique=True)
    op.create_index("ix_instructor_profiles_status", "instructor_profiles", ["employment_status"])
    op.create_index("ix_instructor_profiles_is_active", "instructor_profiles", ["is_active"])

    op.create_table(
        "instructor_shifts",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("instructor_id", GUID(), nullable=False),
        sa.Column("day_of_week", sa.Integer(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("shift_label", sa.String(length=48), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["instructor_id"], ["instructor_profiles.id"], ondelete="CASCADE"),
        sa.CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="ck_instructor_shift_dow"),
        sa.CheckConstraint("start_time < end_time", name="ck_instructor_shift_time_range"),
    )
    op.create_index("ix_instructor_shifts_instructor_dow", "instructor_shifts", ["instructor_id", "day_of_week"])

    op.create_table(
        "instructor_leaves",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("instructor_id", GUID(), nullable=False),
        sa.Column(
            "leave_type",
            _enum(("leave", "temporary_unavailable", "sick", "emergency"), "sf_leave_type_enum"),
            nullable=False,
            server_default="leave",
        ),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=True),
        sa.Column("end_time", sa.Time(), nullable=True),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column(
            "status",
            _enum(("pending", "approved", "rejected"), "sf_leave_status_enum"),
            nullable=False,
            server_default="approved",
        ),
        sa.Column("approved_by_id", GUID(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["instructor_id"], ["instructor_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["approved_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("start_date <= end_date", name="ck_instructor_leave_dates"),
        sa.CheckConstraint(
            "(start_time IS NULL AND end_time IS NULL) OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)",
            name="ck_instructor_leave_time_pair",
        ),
    )
    op.create_index(
        "ix_instructor_leaves_instructor_dates",
        "instructor_leaves",
        ["instructor_id", "start_date", "end_date"],
    )
    op.create_index("ix_instructor_leaves_status", "instructor_leaves", ["status"])

    # 2. Learner Availability & Preferences
    op.create_table(
        "learner_scheduling_preferences",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("learner_id", GUID(), nullable=False),
        sa.Column(
            "day_pattern",
            _enum(("weekdays", "weekends", "every_day", "custom"), "sf_day_pattern_enum"),
            nullable=False,
            server_default="weekdays",
        ),
        sa.Column("preferred_time_ranges", sa.JSON(), nullable=False),
        sa.Column("preferred_lessons_per_week", sa.Integer(), nullable=False, server_default="3"),
        sa.Column("preferred_start_date", sa.Date(), nullable=True),
        sa.Column("preferred_instructor_id", GUID(), nullable=True),
        sa.Column("woman_instructor_preferred", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("home_pickup_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("pickup_location", sa.String(length=300), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["preferred_instructor_id"], ["instructor_profiles.id"], ondelete="SET NULL"),
        sa.UniqueConstraint("learner_id", name="uq_learner_scheduling_preferences_learner_id"),
    )
    op.create_index("ix_learner_sched_pref_learner_id", "learner_scheduling_preferences", ["learner_id"])
    op.create_index("ix_learner_sched_pref_instructor_id", "learner_scheduling_preferences", ["preferred_instructor_id"])

    op.create_table(
        "learner_availability_rules",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("learner_id", GUID(), nullable=False),
        sa.Column("day_of_week", sa.Integer(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("preset_label", sa.String(length=32), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], ondelete="CASCADE"),
        sa.CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="ck_learner_avail_dow"),
        sa.CheckConstraint("start_time < end_time", name="ck_learner_avail_time_range"),
    )
    op.create_index("ix_learner_avail_rules_learner_dow", "learner_availability_rules", ["learner_id", "day_of_week"])

    op.create_table(
        "learner_availability_overrides",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("learner_id", GUID(), nullable=False),
        sa.Column("override_date", sa.Date(), nullable=False),
        sa.Column(
            "override_type",
            _enum(("unavailable", "available"), "sf_override_type_enum"),
            nullable=False,
            server_default="unavailable",
        ),
        sa.Column("start_time", sa.Time(), nullable=True),
        sa.Column("end_time", sa.Time(), nullable=True),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "(start_time IS NULL AND end_time IS NULL) OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)",
            name="ck_learner_override_time_pair",
        ),
    )
    op.create_index(
        "ix_learner_avail_overrides_learner_date",
        "learner_availability_overrides",
        ["learner_id", "override_date"],
    )

    # 3. Vehicles, Maintenance, Fuel, Breakdowns
    op.create_table(
        "vehicles",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("registration_number", sa.String(length=32), nullable=False),
        sa.Column(
            "category",
            _enum(("car", "scooter", "two_wheeler", "simulator"), "sf_vehicle_category_enum"),
            nullable=False,
            server_default="car",
        ),
        sa.Column("make", sa.String(length=80), nullable=True),
        sa.Column("model", sa.String(length=120), nullable=False),
        sa.Column("year", sa.Integer(), nullable=True),
        sa.Column(
            "fuel_type",
            _enum(("petrol", "diesel", "cng", "electric", "hybrid", "none"), "sf_fuel_type_enum"),
            nullable=False,
            server_default="petrol",
        ),
        sa.Column(
            "transmission",
            _enum(("manual", "automatic", "cvt", "none"), "sf_transmission_type_enum"),
            nullable=False,
            server_default="manual",
        ),
        sa.Column(
            "status",
            _enum(
                ("available", "booked", "in_use", "under_maintenance", "breakdown", "inactive"),
                "sf_vehicle_status_enum",
            ),
            nullable=False,
            server_default="available",
        ),
        sa.Column("color", sa.String(length=40), nullable=True),
        sa.Column("has_dual_control", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("odometer_km", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("registration_date", sa.Date(), nullable=True),
        sa.Column("registration_expiry_date", sa.Date(), nullable=True),
        sa.Column("insurance_provider", sa.String(length=120), nullable=True),
        sa.Column("insurance_policy_number", sa.String(length=80), nullable=True),
        sa.Column("insurance_expiry_date", sa.Date(), nullable=True),
        sa.Column("puc_certificate_number", sa.String(length=80), nullable=True),
        sa.Column("puc_expiry_date", sa.Date(), nullable=True),
        sa.Column("last_service_date", sa.Date(), nullable=True),
        sa.Column("next_service_due_date", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_vehicles_registration_number", "vehicles", ["registration_number"], unique=True)
    op.create_index("ix_vehicles_category", "vehicles", ["category"])
    op.create_index("ix_vehicles_status", "vehicles", ["status"])
    op.create_index("ix_vehicles_insurance_expiry", "vehicles", ["insurance_expiry_date"])
    op.create_index("ix_vehicles_puc_expiry", "vehicles", ["puc_expiry_date"])

    op.create_table(
        "vehicle_maintenance_records",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("vehicle_id", GUID(), nullable=False),
        sa.Column(
            "record_type",
            _enum(("scheduled_service", "repair", "inspection", "other"), "sf_maint_type_enum"),
            nullable=False,
            server_default="scheduled_service",
        ),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("next_service_due_date", sa.Date(), nullable=True),
        sa.Column("next_service_odometer_km", sa.Integer(), nullable=True),
        sa.Column("odometer_km", sa.Integer(), nullable=True),
        sa.Column("cost_inr", sa.Numeric(10, 2), nullable=False, server_default="0.00"),
        sa.Column("vendor_name", sa.String(length=160), nullable=True),
        sa.Column(
            "status",
            _enum(("scheduled", "in_progress", "completed", "cancelled"), "sf_maint_status_enum"),
            nullable=False,
            server_default="scheduled",
        ),
        sa.Column("created_by_id", GUID(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_vehicle_maint_vehicle_id", "vehicle_maintenance_records", ["vehicle_id"])
    op.create_index("ix_vehicle_maint_service_date", "vehicle_maintenance_records", ["service_date"])
    op.create_index("ix_vehicle_maint_status", "vehicle_maintenance_records", ["status"])

    op.create_table(
        "vehicle_fuel_logs",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("vehicle_id", GUID(), nullable=False),
        sa.Column("fuel_date", sa.Date(), nullable=False),
        sa.Column("liters", sa.Numeric(8, 2), nullable=False),
        sa.Column("cost_inr", sa.Numeric(10, 2), nullable=False),
        sa.Column("odometer_km", sa.Integer(), nullable=True),
        sa.Column("fuel_station", sa.String(length=160), nullable=True),
        sa.Column("notes", sa.String(length=255), nullable=True),
        sa.Column("logged_by_id", GUID(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["logged_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("liters > 0", name="ck_fuel_log_liters_pos"),
        sa.CheckConstraint("cost_inr >= 0", name="ck_fuel_log_cost_nonneg"),
    )
    op.create_index("ix_vehicle_fuel_logs_vehicle_id", "vehicle_fuel_logs", ["vehicle_id"])
    op.create_index("ix_vehicle_fuel_logs_fuel_date", "vehicle_fuel_logs", ["fuel_date"])

    op.create_table(
        "vehicle_breakdown_reports",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("vehicle_id", GUID(), nullable=False),
        sa.Column("reported_by_id", GUID(), nullable=True),
        sa.Column("reported_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column(
            "severity",
            _enum(("low", "medium", "high", "critical"), "sf_breakdown_severity_enum"),
            nullable=False,
            server_default="high",
        ),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("location", sa.String(length=255), nullable=True),
        sa.Column(
            "status",
            _enum(("open", "reassignment_pending", "resolved"), "sf_breakdown_status_enum"),
            nullable=False,
            server_default="reassignment_pending",
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolution_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reported_by_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_vehicle_breakdowns_vehicle_id", "vehicle_breakdown_reports", ["vehicle_id"])
    op.create_index("ix_vehicle_breakdowns_status", "vehicle_breakdown_reports", ["status"])

    # 4. Lesson Bookings, History, Change Requests, Breakdown Proposals
    op.create_table(
        "lesson_bookings",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("booking_code", sa.String(length=32), nullable=False),
        sa.Column("learner_id", GUID(), nullable=False),
        sa.Column("enrollment_id", GUID(), nullable=True),
        sa.Column("instructor_id", GUID(), nullable=False),
        sa.Column("vehicle_id", GUID(), nullable=True),
        sa.Column(
            "lesson_type",
            _enum(("car", "scooter", "theory", "simulator", "refresher"), "sf_lesson_type_enum"),
            nullable=False,
        ),
        sa.Column(
            "status",
            _enum(
                ("confirmed", "pending_approval", "completed", "cancelled", "rescheduled", "no_show"),
                "sf_lesson_status_enum",
            ),
            nullable=False,
            server_default="confirmed",
        ),
        sa.Column("scheduled_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="60"),
        sa.Column("pickup_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("pickup_location", sa.String(length=300), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "booking_source",
            _enum(
                ("learner_self", "staff_assisted", "admin_assisted", "auto_suggested"),
                "sf_booking_source_enum",
            ),
            nullable=False,
            server_default="staff_assisted",
        ),
        sa.Column("booked_by_id", GUID(), nullable=True),
        sa.Column("credit_transaction_ref", sa.String(length=64), nullable=True),
        sa.Column(
            "credit_policy_applied",
            _enum(("none", "restored", "consumed", "school_waived", "debited"), "sf_credit_policy_enum"),
            nullable=False,
            server_default="debited",
        ),
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
        sa.Column("cancelled_by_id", GUID(), nullable=True),
        sa.Column("cancelled_by_role", sa.String(length=32), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancellation_is_school_initiated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("cancellation_hours_before", sa.Numeric(8, 2), nullable=True),
        sa.Column("original_booking_id", GUID(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["enrollment_id"], ["enrollments.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["instructor_id"], ["instructor_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["booked_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["cancelled_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["original_booking_id"], ["lesson_bookings.id"], ondelete="SET NULL"),
        sa.CheckConstraint("start_at < end_at", name="ck_lesson_booking_time_range"),
        sa.CheckConstraint("duration_minutes >= 30 AND duration_minutes <= 180", name="ck_lesson_booking_duration"),
    )
    op.create_index("ix_lesson_bookings_booking_code", "lesson_bookings", ["booking_code"], unique=True)
    op.create_index("ix_lesson_bookings_learner_start", "lesson_bookings", ["learner_id", "start_at"])
    op.create_index("ix_lesson_bookings_instructor_start", "lesson_bookings", ["instructor_id", "start_at"])
    op.create_index("ix_lesson_bookings_vehicle_start", "lesson_bookings", ["vehicle_id", "start_at"])
    op.create_index("ix_lesson_bookings_date", "lesson_bookings", ["scheduled_date"])
    op.create_index("ix_lesson_bookings_status", "lesson_bookings", ["status"])

    # Database-level concurrency protection via PostgreSQL GiST exclusion constraints
    if is_pg:
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
        op.execute(
            """
            ALTER TABLE lesson_bookings
            ADD CONSTRAINT ex_lesson_bookings_no_instructor_overlap
            EXCLUDE USING gist (
                instructor_id WITH =,
                tstzrange(start_at, end_at, '[)') WITH &&
            ) WHERE (status = 'confirmed')
            """
        )
        op.execute(
            """
            ALTER TABLE lesson_bookings
            ADD CONSTRAINT ex_lesson_bookings_no_vehicle_overlap
            EXCLUDE USING gist (
                vehicle_id WITH =,
                tstzrange(start_at, end_at, '[)') WITH &&
            ) WHERE (status = 'confirmed' AND vehicle_id IS NOT NULL)
            """
        )
        op.execute(
            """
            ALTER TABLE lesson_bookings
            ADD CONSTRAINT ex_lesson_bookings_no_learner_overlap
            EXCLUDE USING gist (
                learner_id WITH =,
                tstzrange(start_at, end_at, '[)') WITH &&
            ) WHERE (status = 'confirmed')
            """
        )

    op.create_table(
        "lesson_booking_history",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("booking_id", GUID(), nullable=False),
        sa.Column("event_type", sa.String(length=48), nullable=False),
        sa.Column("summary", sa.String(length=500), nullable=False),
        sa.Column("actor_user_id", GUID(), nullable=True),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["booking_id"], ["lesson_bookings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_lesson_booking_history_booking_id", "lesson_booking_history", ["booking_id"])

    op.create_table(
        "booking_change_requests",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("booking_id", GUID(), nullable=False),
        sa.Column("requested_by_id", GUID(), nullable=True),
        sa.Column(
            "request_type",
            _enum(("reschedule", "cancel"), "sf_change_req_type_enum"),
            nullable=False,
        ),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("preferred_date", sa.Date(), nullable=True),
        sa.Column("preferred_start_time", sa.Time(), nullable=True),
        sa.Column("preferred_end_time", sa.Time(), nullable=True),
        sa.Column(
            "status",
            _enum(("pending", "approved", "rejected"), "sf_change_req_status_enum"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("reviewed_by_id", GUID(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["booking_id"], ["lesson_bookings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["requested_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_booking_change_requests_booking_id", "booking_change_requests", ["booking_id"])
    op.create_index("ix_booking_change_requests_status", "booking_change_requests", ["status"])

    op.create_table(
        "breakdown_reassignment_proposals",
        sa.Column("id", GUID(), primary_key=True, nullable=False),
        sa.Column("breakdown_report_id", GUID(), nullable=False),
        sa.Column("booking_id", GUID(), nullable=False),
        sa.Column("original_vehicle_id", GUID(), nullable=False),
        sa.Column("proposed_vehicle_id", GUID(), nullable=True),
        sa.Column(
            "status",
            _enum(("pending", "approved", "rejected"), "sf_proposal_status_enum"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("approved_by_id", GUID(), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["breakdown_report_id"], ["vehicle_breakdown_reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["booking_id"], ["lesson_bookings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["original_vehicle_id"], ["vehicles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["proposed_vehicle_id"], ["vehicles.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["approved_by_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_breakdown_proposals_report_id", "breakdown_reassignment_proposals", ["breakdown_report_id"])
    op.create_index("ix_breakdown_proposals_booking_id", "breakdown_reassignment_proposals", ["booking_id"])
    op.create_index("ix_breakdown_proposals_status", "breakdown_reassignment_proposals", ["status"])


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    op.drop_table("breakdown_reassignment_proposals")
    op.drop_table("booking_change_requests")
    op.drop_table("lesson_booking_history")

    if is_pg:
        op.execute("ALTER TABLE lesson_bookings DROP CONSTRAINT IF EXISTS ex_lesson_bookings_no_learner_overlap")
        op.execute("ALTER TABLE lesson_bookings DROP CONSTRAINT IF EXISTS ex_lesson_bookings_no_vehicle_overlap")
        op.execute("ALTER TABLE lesson_bookings DROP CONSTRAINT IF EXISTS ex_lesson_bookings_no_instructor_overlap")

    op.drop_table("lesson_bookings")
    op.drop_table("vehicle_breakdown_reports")
    op.drop_table("vehicle_fuel_logs")
    op.drop_table("vehicle_maintenance_records")
    op.drop_table("vehicles")
    op.drop_table("learner_availability_overrides")
    op.drop_table("learner_availability_rules")
    op.drop_table("learner_scheduling_preferences")
    op.drop_table("instructor_leaves")
    op.drop_table("instructor_shifts")
    op.drop_table("instructor_profiles")
