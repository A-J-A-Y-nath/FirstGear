"""Constraint-based scheduling validator and ranked automatic suggestion engine.

Evaluates all 11 mandatory scheduling rules before confirming a lesson and
generates ranked candidate slots for staff review (never auto-confirms multiple bookings).
"""

from datetime import date, datetime, time, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.scheduling_fleet.constants import (
    DEFAULT_SLOT_STEP_MINUTES,
    InstructorEmploymentStatus,
    LESSON_TYPE_REQUIRED_CATEGORY,
    LeaveStatus,
    LessonStatus,
    LessonType,
    MAX_LESSON_DURATION_MINUTES,
    MIN_LESSON_DURATION_MINUTES,
    OverrideType,
    SCHOOL_CLOSE_TIME,
    SCHOOL_OPEN_TIME,
    TIME_RANGE_PRESETS,
    VehicleStatus,
    category_matches,
)
from app.modules.scheduling_fleet.integrations import credit_service
from app.modules.scheduling_fleet.models import (
    InstructorLeave,
    InstructorProfile,
    InstructorShift,
    LearnerAvailabilityOverride,
    LearnerAvailabilityRule,
    LearnerSchedulingPreference,
    LessonBooking,
    Vehicle,
)
from app.modules.scheduling_fleet.schemas import SchedulingSuggestionCandidate


def combine_utc(scheduled_date: date, t: time) -> datetime:
    """Combine date + time into a timezone-aware UTC datetime."""
    return datetime(
        scheduled_date.year,
        scheduled_date.month,
        scheduled_date.day,
        t.hour,
        t.minute,
        t.second,
        tzinfo=timezone.utc,
    )


def times_overlap(start_a: time, end_a: time, start_b: time, end_b: time) -> bool:
    return start_a < end_b and start_b < end_a


def compute_end_time(start_t: time, duration_minutes: int) -> time:
    dt = datetime.combine(date.today(), start_t) + timedelta(minutes=duration_minutes)
    if dt.date() != date.today():
        return time(23, 59, 59)
    return dt.time()


def is_learner_available_for_slot(
    db: Session,
    learner_id: UUID,
    scheduled_date: date,
    start_t: time,
    end_t: time,
) -> tuple[bool, Optional[str]]:
    """Check date-specific overrides first, then recurring weekly rules."""
    overrides = list(
        db.execute(
            select(LearnerAvailabilityOverride).where(
                LearnerAvailabilityOverride.learner_id == learner_id,
                LearnerAvailabilityOverride.override_date == scheduled_date,
            )
        ).scalars().all()
    )

    if overrides:
        # Full-day unavailable override blocks everything on this date
        for ov in overrides:
            if ov.override_type == OverrideType.UNAVAILABLE:
                if ov.start_time is None and ov.end_time is None:
                    return False, "Learner marked the entire date as unavailable."
                if ov.start_time and ov.end_time and times_overlap(start_t, end_t, ov.start_time, ov.end_time):
                    return False, (
                        f"Learner has an unavailable override from {ov.start_time.strftime('%H:%M')} "
                        f"to {ov.end_time.strftime('%H:%M')}."
                    )

        # If custom available overrides exist on this date, slot must fit inside one
        avail_overrides = [ov for ov in overrides if ov.override_type == OverrideType.AVAILABLE]
        if avail_overrides:
            for ov in avail_overrides:
                if ov.start_time is None and ov.end_time is None:
                    return True, None
                if ov.start_time and ov.end_time and ov.start_time <= start_t and end_t <= ov.end_time:
                    return True, None
            return False, "Requested time falls outside the learner's custom available override for this date."

    # Recurring weekly rules (independent of overrides)
    dow = scheduled_date.weekday()
    rules = list(
        db.execute(
            select(LearnerAvailabilityRule).where(
                LearnerAvailabilityRule.learner_id == learner_id,
                LearnerAvailabilityRule.day_of_week == dow,
                LearnerAvailabilityRule.is_active.is_(True),
            )
        ).scalars().all()
    )
    if not rules:
        return False, "Learner has no recurring availability configured for this day of week."
    for rule in rules:
        if rule.start_time <= start_t and end_t <= rule.end_time:
            return True, None
    return False, "Requested time falls outside the learner's recurring weekly availability."


def is_instructor_available_for_slot(
    db: Session,
    instructor: InstructorProfile,
    scheduled_date: date,
    start_t: time,
    end_t: time,
) -> tuple[bool, Optional[str]]:
    if not instructor.is_active or instructor.employment_status not in (
        InstructorEmploymentStatus.ACTIVE,
        InstructorEmploymentStatus.PROBATION,
    ):
        return False, "Instructor is not currently active for scheduling."

    dow = scheduled_date.weekday()
    if dow in (instructor.weekly_holiday_days or []):
        return False, "Selected date falls on the instructor's weekly holiday."

    # Check approved leave / temporary unavailability
    leaves = list(
        db.execute(
            select(InstructorLeave).where(
                InstructorLeave.instructor_id == instructor.id,
                InstructorLeave.status == LeaveStatus.APPROVED,
                InstructorLeave.start_date <= scheduled_date,
                InstructorLeave.end_date >= scheduled_date,
            )
        ).scalars().all()
    )
    for leave in leaves:
        if leave.start_time is None and leave.end_time is None:
            return False, f"Instructor is on approved {leave.leave_type.value} on this date."
        if leave.start_time and leave.end_time and times_overlap(start_t, end_t, leave.start_time, leave.end_time):
            return False, (
                f"Instructor is unavailable ({leave.leave_type.value}) from "
                f"{leave.start_time.strftime('%H:%M')} to {leave.end_time.strftime('%H:%M')}."
            )

    # Check working shifts if configured
    shifts = list(
        db.execute(
            select(InstructorShift).where(
                InstructorShift.instructor_id == instructor.id,
                InstructorShift.day_of_week == dow,
                InstructorShift.is_active.is_(True),
            )
        ).scalars().all()
    )
    if shifts:
        fits = any(s.start_time <= start_t and end_t <= s.end_time for s in shifts)
        if not fits:
            return False, "Requested time falls outside the instructor's working shift."

    return True, None


def validate_booking_constraints(
    db: Session,
    *,
    learner_id: UUID,
    instructor: InstructorProfile,
    vehicle: Optional[Vehicle],
    lesson_type: LessonType,
    scheduled_date: date,
    start_t: time,
    duration_minutes: int,
    pickup_required: bool,
    pickup_location: Optional[str],
    enrollment_id: Optional[UUID] = None,
    exclude_booking_id: Optional[UUID] = None,
    check_credits: bool = True,
    check_learner_availability: bool = True,
) -> tuple[list[str], int]:
    """Validate all 11 mandatory scheduling constraints and return (violations, available_credits)."""
    violations: list[str] = []

    # 1. Lesson duration
    if duration_minutes < MIN_LESSON_DURATION_MINUTES or duration_minutes > MAX_LESSON_DURATION_MINUTES:
        violations.append(
            f"Lesson duration must be between {MIN_LESSON_DURATION_MINUTES} and {MAX_LESSON_DURATION_MINUTES} minutes."
        )

    end_t = compute_end_time(start_t, duration_minutes)
    start_dt = combine_utc(scheduled_date, start_t)
    end_dt = combine_utc(scheduled_date, end_t)

    # 2. School operating hours (06:00 - 20:00)
    if start_t < SCHOOL_OPEN_TIME or end_t > SCHOOL_CLOSE_TIME or start_t >= end_t:
        violations.append(
            f"Lessons must fall within school operating hours ({SCHOOL_OPEN_TIME.strftime('%H:%M')} - {SCHOOL_CLOSE_TIME.strftime('%H:%M')})."
        )

    # 3. Learner availability (recurring + overrides)
    if check_learner_availability:
        learner_ok, learner_reason = is_learner_available_for_slot(db, learner_id, scheduled_date, start_t, end_t)
        if not learner_ok and learner_reason:
            violations.append(learner_reason)

    # 4 & 5. Instructor availability & leave
    inst_ok, inst_reason = is_instructor_available_for_slot(db, instructor, scheduled_date, start_t, end_t)
    if not inst_ok and inst_reason:
        violations.append(inst_reason)

    # 6. Instructor qualification
    required_cat = LESSON_TYPE_REQUIRED_CATEGORY.get(lesson_type)
    if required_cat is not None:
        if not category_matches(instructor.qualified_categories or [], required_cat.value):
            violations.append(
                f"Instructor {instructor.full_name} is not qualified for category '{required_cat.value}'."
            )

    # 7 & 8. Vehicle availability & category
    if required_cat is not None and lesson_type != LessonType.THEORY:
        if vehicle is None:
            violations.append(f"A vehicle of category '{required_cat.value}' is required for {lesson_type.value} lessons.")
        else:
            if not vehicle.is_active or vehicle.status in (
                VehicleStatus.UNDER_MAINTENANCE,
                VehicleStatus.BREAKDOWN,
                VehicleStatus.INACTIVE,
            ):
                violations.append(
                    f"Vehicle {vehicle.registration_number} is currently unavailable (status: {vehicle.status.value})."
                )
            if not category_matches([vehicle.category.value], required_cat.value):
                violations.append(
                    f"Vehicle {vehicle.registration_number} ({vehicle.category.value}) does not match lesson requirement '{required_cat.value}'."
                )

    # 9. Existing confirmed booking overlaps (instructor, vehicle, learner)
    overlap_base = select(LessonBooking).where(
        LessonBooking.status == LessonStatus.CONFIRMED,
        LessonBooking.start_at < end_dt,
        LessonBooking.end_at > start_dt,
    )
    if exclude_booking_id is not None:
        overlap_base = overlap_base.where(LessonBooking.id != exclude_booking_id)

    inst_conflict = db.execute(
        overlap_base.where(LessonBooking.instructor_id == instructor.id)
    ).scalars().first()
    if inst_conflict is not None:
        violations.append(
            f"Instructor already has a confirmed lesson ({inst_conflict.booking_code}) overlapping this time slot."
        )

    if vehicle is not None:
        veh_conflict = db.execute(
            overlap_base.where(LessonBooking.vehicle_id == vehicle.id)
        ).scalars().first()
        if veh_conflict is not None:
            violations.append(
                f"Vehicle {vehicle.registration_number} already has a confirmed lesson ({veh_conflict.booking_code}) overlapping this time slot."
            )

    learner_conflict = db.execute(
        overlap_base.where(LessonBooking.learner_id == learner_id)
    ).scalars().first()
    if learner_conflict is not None:
        violations.append(
            f"Learner already has a confirmed lesson ({learner_conflict.booking_code}) overlapping this time slot."
        )

    # Check instructor daily capacity
    daily_count_stmt = select(LessonBooking.id).where(
        LessonBooking.instructor_id == instructor.id,
        LessonBooking.scheduled_date == scheduled_date,
        LessonBooking.status == LessonStatus.CONFIRMED,
    )
    if exclude_booking_id is not None:
        daily_count_stmt = daily_count_stmt.where(LessonBooking.id != exclude_booking_id)
    if len(list(db.execute(daily_count_stmt).scalars().all())) >= instructor.max_daily_lessons:
        violations.append(
            f"Instructor {instructor.full_name} has reached the daily limit of {instructor.max_daily_lessons} lessons."
        )

    # 10. Pickup requirements
    if pickup_required:
        if not pickup_location or not pickup_location.strip():
            violations.append("Pickup location is required when home pickup is enabled.")
        if not instructor.supports_home_pickup:
            violations.append(f"Instructor {instructor.full_name} does not support home pickup.")

    # 11. Lesson credit availability via shared credit contract
    avail = credit_service.check_availability(db, learner_id=learner_id, enrollment_id=enrollment_id)
    if check_credits and not avail.has_credits:
        violations.append(
            f"Learner has insufficient lesson credits (available: {avail.available_credits}, allocated: {avail.total_allocated})."
        )

    return violations, avail.available_credits


def _slot_matches_preferred_ranges(start_t: time, end_t: time, preferred_ranges: list[str]) -> bool:
    for label in preferred_ranges or []:
        bounds = TIME_RANGE_PRESETS.get(label)
        if bounds and bounds[0] <= start_t and end_t <= bounds[1]:
            return True
    return False


def generate_scheduling_suggestions(
    db: Session,
    *,
    learner_id: UUID,
    lesson_type: LessonType,
    start_date: date,
    end_date: date,
    duration_minutes: int,
    max_suggestions: int = 10,
    pickup_required_override: Optional[bool] = None,
) -> list[SchedulingSuggestionCandidate]:
    """Generate ranked candidate slots for staff review (never auto-confirms)."""
    pref = db.execute(
        select(LearnerSchedulingPreference).where(LearnerSchedulingPreference.learner_id == learner_id)
    ).scalar_one_or_none()

    pickup_required = (
        pickup_required_override
        if pickup_required_override is not None
        else (pref.home_pickup_required if pref else False)
    )
    pickup_location = pref.pickup_location if pref else None
    preferred_instructor_id = pref.preferred_instructor_id if pref else None
    woman_preferred = pref.woman_instructor_preferred if pref else False
    preferred_ranges = (pref.preferred_time_ranges or []) if pref else []

    required_cat = LESSON_TYPE_REQUIRED_CATEGORY.get(lesson_type)
    instructors = list(
        db.execute(
            select(InstructorProfile).where(
                InstructorProfile.is_active.is_(True),
                InstructorProfile.employment_status.in_(
                    [InstructorEmploymentStatus.ACTIVE, InstructorEmploymentStatus.PROBATION]
                ),
            )
        ).scalars().all()
    )
    if required_cat is not None:
        instructors = [i for i in instructors if category_matches(i.qualified_categories or [], required_cat.value)]

    vehicles: list[Optional[Vehicle]]
    if required_cat is not None and lesson_type != LessonType.THEORY:
        all_vehicles = list(
            db.execute(
                select(Vehicle).where(
                    Vehicle.is_active.is_(True),
                    Vehicle.status.in_([VehicleStatus.AVAILABLE, VehicleStatus.BOOKED]),
                )
            ).scalars().all()
        )
        vehicles = [v for v in all_vehicles if category_matches([v.category.value], required_cat.value)]
    else:
        vehicles = [None]

    if not instructors or not vehicles:
        return []

    candidates: list[SchedulingSuggestionCandidate] = []
    cur_date = start_date
    open_minutes = SCHOOL_OPEN_TIME.hour * 60 + SCHOOL_OPEN_TIME.minute
    close_minutes = SCHOOL_CLOSE_TIME.hour * 60 + SCHOOL_CLOSE_TIME.minute

    while cur_date <= end_date:
        # Count each instructor's existing bookings on cur_date for workload balancing
        day_bookings = list(
            db.execute(
                select(LessonBooking).where(
                    LessonBooking.scheduled_date == cur_date,
                    LessonBooking.status == LessonStatus.CONFIRMED,
                )
            ).scalars().all()
        )
        workload_by_inst: dict[UUID, int] = {}
        for b in day_bookings:
            workload_by_inst[b.instructor_id] = workload_by_inst.get(b.instructor_id, 0) + 1

        minute_cursor = open_minutes
        while minute_cursor + duration_minutes <= close_minutes:
            start_t = time(minute_cursor // 60, minute_cursor % 60)
            end_t = compute_end_time(start_t, duration_minutes)
            minute_cursor += DEFAULT_SLOT_STEP_MINUTES

            # Quick check: skip slot if learner is unavailable
            learner_ok, _ = is_learner_available_for_slot(db, learner_id, cur_date, start_t, end_t)
            if not learner_ok:
                continue

            for inst in instructors:
                inst_ok, _ = is_instructor_available_for_slot(db, inst, cur_date, start_t, end_t)
                if not inst_ok:
                    continue

                chosen_vehicle: Optional[Vehicle] = None
                slot_valid = False
                for veh in vehicles:
                    violations, _ = validate_booking_constraints(
                        db,
                        learner_id=learner_id,
                        instructor=inst,
                        vehicle=veh,
                        lesson_type=lesson_type,
                        scheduled_date=cur_date,
                        start_t=start_t,
                        duration_minutes=duration_minutes,
                        pickup_required=pickup_required,
                        pickup_location=pickup_location,
                        check_credits=False,  # Show suggestions even before top-up; booking still enforces credits
                        check_learner_availability=False,
                    )
                    if not violations:
                        chosen_vehicle = veh
                        slot_valid = True
                        break

                if not slot_valid:
                    continue

                # Rank candidate
                score = 50.0
                reasons: list[str] = []

                if preferred_instructor_id and inst.id == preferred_instructor_id:
                    score += 30.0
                    reasons.append("Preferred instructor")
                if woman_preferred and inst.is_woman:
                    score += 20.0
                    reasons.append("Matches woman instructor preference")
                if _slot_matches_preferred_ranges(start_t, end_t, preferred_ranges):
                    score += 15.0
                    reasons.append("Matches preferred time range")

                day_load = workload_by_inst.get(inst.id, 0)
                balance_bonus = max(0.0, 10.0 - day_load * 2.0)
                score += balance_bonus
                if day_load <= 2:
                    reasons.append("Balanced instructor workload")

                # Slight preference for earlier dates
                days_ahead = (cur_date - start_date).days
                score += max(0.0, 5.0 - days_ahead * 0.5)

                candidates.append(
                    SchedulingSuggestionCandidate(
                        scheduled_date=cur_date,
                        start_time=start_t,
                        end_time=end_t,
                        duration_minutes=duration_minutes,
                        lesson_type=lesson_type,
                        instructor_id=inst.id,
                        instructor_name=inst.full_name,
                        instructor_is_woman=inst.is_woman,
                        vehicle_id=chosen_vehicle.id if chosen_vehicle else None,
                        vehicle_label=(
                            f"{chosen_vehicle.registration_number} · {chosen_vehicle.model}"
                            if chosen_vehicle
                            else None
                        ),
                        score=round(score, 2),
                        score_reasons=reasons or ["Meets all mandatory constraints"],
                        instructor_day_bookings=day_load,
                    )
                )

        cur_date += timedelta(days=1)

    candidates.sort(key=lambda c: (-c.score, c.scheduled_date, c.start_time))
    return candidates[:max_suggestions]
