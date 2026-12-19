"""Tests for Scheduling, Availability, Instructor, Vehicle, Cancellation, and Suggestion Engine."""

from datetime import date, time, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.roles import UserRole
from app.modules.scheduling_fleet.constants import (
    CreditPolicyOutcome,
    DayPatternPreset,
    FleetVehicleCategory,
    LessonStatus,
    LessonType,
    OverrideType,
    VehicleStatus,
)
from app.modules.scheduling_fleet.models import (
    InstructorProfile,
    InstructorShift,
    LearnerAvailabilityOverride,
    LearnerAvailabilityRule,
    LearnerSchedulingPreference,
    Vehicle,
)
from app.modules.scheduling_fleet.scheduling_engine import generate_scheduling_suggestions
from app.modules.scheduling_fleet.services import (
    cancel_booking,
    create_availability_override,
    create_booking,
    report_vehicle_breakdown,
    approve_breakdown_proposal,
)
from app.modules.scheduling_fleet.schemas import (
    AvailabilityOverrideCreate,
    BreakdownReportCreate,
    LessonBookingCancelRequest,
    LessonBookingCreate,
)
from app.modules.student_enrollment.constants import VehicleCategory
from app.modules.student_enrollment.models import Course, Enrollment, Learner
from app.utils.datetime import utc_now
from app.core.exceptions import AppError
import pytest


def _seed_base(db: Session, create_test_user):
    admin = create_test_user("admin@sf.test", "StrongPass!123", UserRole.ADMIN_OWNER, "Admin")
    learner_user = create_test_user("learner@sf.test", "StrongPass!123", UserRole.LEARNER_PARENT, "Learner One")

    course = Course(
        code="CAR-10",
        name="Car Foundation",
        vehicle_category=VehicleCategory.CAR,
        price_inr=Decimal("5000.00"),
        lesson_count=10,
        lesson_duration_minutes=60,
    )
    db.add(course)
    db.flush()

    learner = Learner(
        learner_code="LRN-001",
        user_id=learner_user.id,
        full_name="Learner One",
        phone="9999999999",
    )
    db.add(learner)
    db.flush()

    enrollment = Enrollment(
        enrollment_code="ENR-001",
        learner_id=learner.id,
        course_id=course.id,
        course_fee_snapshot_inr=Decimal("5000.00"),
        allocated_lesson_credits=10,
    )
    db.add(enrollment)

    future_date = (utc_now() + timedelta(days=3)).date()
    dow = future_date.weekday()

    db.add(
        LearnerSchedulingPreference(
            learner_id=learner.id,
            day_pattern=DayPatternPreset.EVERY_DAY,
            preferred_time_ranges=["morning"],
            woman_instructor_preferred=True,
        )
    )
    db.add(
        LearnerAvailabilityRule(
            learner_id=learner.id,
            day_of_week=dow,
            start_time=time(6, 0),
            end_time=time(16, 0),
            preset_label="morning",
            is_active=True,
        )
    )

    inst_car = InstructorProfile(
        employee_code="INS-001",
        full_name="Priya Sharma",
        phone="8888888888",
        is_woman=True,
        qualified_categories=["car"],
        weekly_holiday_days=[],
        supports_home_pickup=True,
    )
    inst_scooter = InstructorProfile(
        employee_code="INS-002",
        full_name="Ravi Kumar",
        phone="7777777777",
        is_woman=False,
        qualified_categories=["scooter"],
        weekly_holiday_days=[],
        supports_home_pickup=True,
    )
    db.add_all([inst_car, inst_scooter])
    db.flush()

    db.add(
        InstructorShift(
            instructor_id=inst_car.id,
            day_of_week=dow,
            start_time=time(6, 0),
            end_time=time(18, 0),
        )
    )

    car1 = Vehicle(
        registration_number="MH12AA1111",
        category=FleetVehicleCategory.CAR,
        model="Swift",
        status=VehicleStatus.AVAILABLE,
    )
    car2 = Vehicle(
        registration_number="MH12BB2222",
        category=FleetVehicleCategory.CAR,
        model="i10",
        status=VehicleStatus.AVAILABLE,
    )
    db.add_all([car1, car2])
    db.commit()

    return {
        "admin": admin,
        "learner": learner,
        "enrollment": enrollment,
        "inst_car": inst_car,
        "inst_scooter": inst_scooter,
        "car1": car1,
        "car2": car2,
        "future_date": future_date,
    }


def test_overlapping_booking_rejected(db_session: Session, create_test_user) -> None:
    data = _seed_base(db_session, create_test_user)
    payload = LessonBookingCreate(
        learner_id=data["learner"].id,
        enrollment_id=data["enrollment"].id,
        instructor_id=data["inst_car"].id,
        vehicle_id=data["car1"].id,
        lesson_type=LessonType.CAR,
        scheduled_date=data["future_date"],
        start_time=time(9, 0),
        duration_minutes=60,
    )
    first = create_booking(db_session, payload, actor=data["admin"])
    assert first.status == LessonStatus.CONFIRMED

    # Exact or partial overlap must be rejected
    overlap = payload.model_copy(update={"start_time": time(9, 30)})
    with pytest.raises(AppError) as exc:
        create_booking(db_session, overlap, actor=data["admin"])
    assert exc.value.code == "SCHEDULING_CONSTRAINT_VIOLATION"


def test_instructor_qualification_enforced(db_session: Session, create_test_user) -> None:
    data = _seed_base(db_session, create_test_user)
    payload = LessonBookingCreate(
        learner_id=data["learner"].id,
        enrollment_id=data["enrollment"].id,
        instructor_id=data["inst_scooter"].id,  # Only qualified for scooter
        vehicle_id=data["car1"].id,
        lesson_type=LessonType.CAR,
        scheduled_date=data["future_date"],
        start_time=time(10, 0),
        duration_minutes=60,
    )
    with pytest.raises(AppError) as exc:
        create_booking(db_session, payload, actor=data["admin"])
    assert "not qualified" in exc.value.message.lower()


def test_availability_override_never_auto_cancels_confirmed_booking(
    db_session: Session, create_test_user
) -> None:
    data = _seed_base(db_session, create_test_user)
    booking = create_booking(
        db_session,
        LessonBookingCreate(
            learner_id=data["learner"].id,
            enrollment_id=data["enrollment"].id,
            instructor_id=data["inst_car"].id,
            vehicle_id=data["car1"].id,
            lesson_type=LessonType.CAR,
            scheduled_date=data["future_date"],
            start_time=time(9, 0),
            duration_minutes=60,
        ),
        actor=data["admin"],
    )

    bundle = create_availability_override(
        db_session,
        data["learner"].id,
        AvailabilityOverrideCreate(
            override_date=data["future_date"],
            override_type=OverrideType.UNAVAILABLE,
            reason="Exam day",
        ),
    )
    # Conflict is surfaced, confirmed lesson stays intact
    assert len(bundle.conflicting_bookings) == 1
    assert bundle.conflicting_bookings[0].booking_id == booking.id
    db_session.refresh(booking) if hasattr(booking, "_sa_instance_state") else None
    assert booking.status == LessonStatus.CONFIRMED


def test_three_hour_cancellation_rules(db_session: Session, create_test_user) -> None:
    data = _seed_base(db_session, create_test_user)

    # 1. >3 hours before -> RESTORED
    early_booking = create_booking(
        db_session,
        LessonBookingCreate(
            learner_id=data["learner"].id,
            enrollment_id=data["enrollment"].id,
            instructor_id=data["inst_car"].id,
            vehicle_id=data["car1"].id,
            lesson_type=LessonType.CAR,
            scheduled_date=data["future_date"],
            start_time=time(9, 0),
            duration_minutes=60,
        ),
        actor=data["admin"],
    )
    early_cancelled = cancel_booking(
        db_session,
        early_booking.id,
        LessonBookingCancelRequest(reason="Schedule change", school_initiated=False),
        actor=data["admin"],
    )
    assert early_cancelled.credit_policy_applied == CreditPolicyOutcome.RESTORED

    # 2. School-initiated -> SCHOOL_WAIVED
    school_booking = create_booking(
        db_session,
        LessonBookingCreate(
            learner_id=data["learner"].id,
            enrollment_id=data["enrollment"].id,
            instructor_id=data["inst_car"].id,
            vehicle_id=data["car1"].id,
            lesson_type=LessonType.CAR,
            scheduled_date=data["future_date"],
            start_time=time(11, 0),
            duration_minutes=60,
        ),
        actor=data["admin"],
    )
    school_cancelled = cancel_booking(
        db_session,
        school_booking.id,
        LessonBookingCancelRequest(reason="Instructor emergency", school_initiated=True),
        actor=data["admin"],
    )
    assert school_cancelled.credit_policy_applied == CreditPolicyOutcome.SCHOOL_WAIVED


def test_breakdown_report_and_reassignment(db_session: Session, create_test_user) -> None:
    data = _seed_base(db_session, create_test_user)
    booking = create_booking(
        db_session,
        LessonBookingCreate(
            learner_id=data["learner"].id,
            enrollment_id=data["enrollment"].id,
            instructor_id=data["inst_car"].id,
            vehicle_id=data["car1"].id,
            lesson_type=LessonType.CAR,
            scheduled_date=data["future_date"],
            start_time=time(9, 0),
            duration_minutes=60,
        ),
        actor=data["admin"],
    )

    report = report_vehicle_breakdown(
        db_session,
        data["car1"].id,
        BreakdownReportCreate(severity="high", description="Clutch failure"),
        actor=data["admin"],
    )
    assert report.affected_bookings_count == 1
    proposal = report.proposals[0]
    assert proposal.proposed_vehicle_id == data["car2"].id

    approved = approve_breakdown_proposal(db_session, proposal.id, actor=data["admin"])
    assert approved.status.value == "approved"
    assert approved.proposed_vehicle_id == data["car2"].id
    assert approved.booking_id == booking.id


def test_automatic_scheduling_suggestions_ranked(db_session: Session, create_test_user) -> None:
    data = _seed_base(db_session, create_test_user)
    suggestions = generate_scheduling_suggestions(
        db_session,
        learner_id=data["learner"].id,
        lesson_type=LessonType.CAR,
        start_date=data["future_date"],
        end_date=data["future_date"],
        duration_minutes=60,
        max_suggestions=5,
    )
    assert len(suggestions) > 0
    assert suggestions[0].instructor_id == data["inst_car"].id
    assert "Matches woman instructor preference" in suggestions[0].score_reasons
