"""Transactional business-logic services for Scheduling, Availability, Instructor, and Fleet."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional
from uuid import UUID, uuid4

from fastapi import status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.models.user import User
from app.modules.scheduling_fleet.constants import (
    BookingSource,
    BreakdownStatus,
    CANCELLATION_PENALTY_HOURS,
    ChangeRequestStatus,
    CreditPolicyOutcome,
    LESSON_TYPE_REQUIRED_CATEGORY,
    LessonStatus,
    LessonType,
    MaintenanceStatus,
    ProposalStatus,
    VehicleStatus,
    category_matches,
)
from app.modules.scheduling_fleet.integrations import credit_service, notification_service
from app.modules.scheduling_fleet.models import (
    BookingChangeRequest,
    BookingHistory,
    BreakdownReassignmentProposal,
    InstructorLeave,
    InstructorProfile,
    InstructorShift,
    LearnerAvailabilityOverride,
    LearnerAvailabilityRule,
    LearnerSchedulingPreference,
    LessonBooking,
    Vehicle,
    VehicleBreakdownReport,
    VehicleFuelLog,
    VehicleMaintenanceRecord,
)
from app.modules.scheduling_fleet.scheduling_engine import (
    combine_utc,
    compute_end_time,
    is_learner_available_for_slot,
    validate_booking_constraints,
)
from app.modules.scheduling_fleet.schemas import (
    AvailabilityConflictRead,
    AvailabilityOverrideCreate,
    BookingChangeRequestCreate,
    BookingChangeRequestReview,
    BreakdownProposalRead,
    BreakdownReportCreate,
    BreakdownReportRead,
    BreakdownResolveRequest,
    FuelLogCreate,
    InstructorCreate,
    InstructorLeaveCreate,
    InstructorShiftInput,
    InstructorUpdate,
    LearnerAvailabilityBundleRead,
    LearnerAvailabilityUpdate,
    LessonBookingCancelRequest,
    LessonBookingCreate,
    LessonBookingRead,
    LessonBookingRescheduleRequest,
    MaintenanceCreate,
    VehicleCreate,
    VehicleReminderRead,
    VehicleUpdate,
)
from app.modules.student_enrollment.models import Learner
from app.utils.datetime import ensure_utc, utc_now


def _gen_code(prefix: str) -> str:
    return f"{prefix}-{str(uuid4())[:6].upper()}"


def _lock_row(db: Session, model_cls, row_id: UUID):
    """Acquire a SELECT ... FOR UPDATE row lock on PostgreSQL (no-op fallback on SQLite)."""
    stmt = select(model_cls).where(model_cls.id == row_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def _record_history(
    db: Session,
    booking_id: UUID,
    event_type: str,
    summary: str,
    actor_user_id: Optional[UUID],
    snapshot: Optional[dict] = None,
) -> None:
    db.add(
        BookingHistory(
            booking_id=booking_id,
            event_type=event_type,
            summary=summary,
            actor_user_id=actor_user_id,
            snapshot=snapshot or {},
            created_at=utc_now(),
        )
    )


def get_learner_or_404(db: Session, learner_id: UUID) -> Learner:
    learner = db.execute(select(Learner).where(Learner.id == learner_id)).scalar_one_or_none()
    if learner is None:
        raise AppError("LEARNER_NOT_FOUND", "Learner profile not found.", status.HTTP_404_NOT_FOUND)
    return learner


def get_instructor_or_404(db: Session, instructor_id: UUID, load_children: bool = True) -> InstructorProfile:
    stmt = select(InstructorProfile).where(InstructorProfile.id == instructor_id)
    if load_children:
        stmt = stmt.options(
            selectinload(InstructorProfile.shifts),
            selectinload(InstructorProfile.leaves),
        )
    inst = db.execute(stmt).scalar_one_or_none()
    if inst is None:
        raise AppError("INSTRUCTOR_NOT_FOUND", "Instructor profile not found.", status.HTTP_404_NOT_FOUND)
    return inst


def get_vehicle_or_404(db: Session, vehicle_id: UUID) -> Vehicle:
    veh = db.execute(select(Vehicle).where(Vehicle.id == vehicle_id)).scalar_one_or_none()
    if veh is None:
        raise AppError("VEHICLE_NOT_FOUND", "Vehicle not found.", status.HTTP_404_NOT_FOUND)
    return veh


def get_booking_or_404(db: Session, booking_id: UUID) -> LessonBooking:
    booking = db.execute(select(LessonBooking).where(LessonBooking.id == booking_id)).scalar_one_or_none()
    if booking is None:
        raise AppError("BOOKING_NOT_FOUND", "Lesson booking not found.", status.HTTP_404_NOT_FOUND)
    return booking


# ---------------------------------------------------------------------------
# 1. Learner Availability & Preferences (NEVER auto-modifies confirmed bookings)
# ---------------------------------------------------------------------------
def compute_availability_conflicts(db: Session, learner_id: UUID) -> list[AvailabilityConflictRead]:
    """Return confirmed future bookings that conflict with the learner's current availability."""
    today = utc_now().date()
    future_bookings = list(
        db.execute(
            select(LessonBooking)
            .where(
                LessonBooking.learner_id == learner_id,
                LessonBooking.status == LessonStatus.CONFIRMED,
                LessonBooking.scheduled_date >= today,
            )
            .order_by(LessonBooking.start_at.asc())
        ).scalars().all()
    )
    conflicts: list[AvailabilityConflictRead] = []
    for b in future_bookings:
        ok, reason = is_learner_available_for_slot(db, learner_id, b.scheduled_date, b.start_time, b.end_time)
        if not ok:
            conflicts.append(
                AvailabilityConflictRead(
                    booking_id=b.id,
                    booking_code=b.booking_code,
                    scheduled_date=b.scheduled_date,
                    start_time=b.start_time,
                    end_time=b.end_time,
                    lesson_type=b.lesson_type,
                    reason=reason or "Conflicts with updated availability.",
                )
            )
    return conflicts


def get_learner_availability_bundle(db: Session, learner_id: UUID) -> LearnerAvailabilityBundleRead:
    get_learner_or_404(db, learner_id)
    pref = db.execute(
        select(LearnerSchedulingPreference).where(LearnerSchedulingPreference.learner_id == learner_id)
    ).scalar_one_or_none()
    rules = list(
        db.execute(
            select(LearnerAvailabilityRule)
            .where(LearnerAvailabilityRule.learner_id == learner_id, LearnerAvailabilityRule.is_active.is_(True))
            .order_by(LearnerAvailabilityRule.day_of_week, LearnerAvailabilityRule.start_time)
        ).scalars().all()
    )
    overrides = list(
        db.execute(
            select(LearnerAvailabilityOverride)
            .where(LearnerAvailabilityOverride.learner_id == learner_id)
            .order_by(LearnerAvailabilityOverride.override_date.asc())
        ).scalars().all()
    )
    conflicts = compute_availability_conflicts(db, learner_id)
    return LearnerAvailabilityBundleRead(
        learner_id=learner_id,
        preferences=pref,
        weekly_rules=rules,
        overrides=overrides,
        conflicting_bookings=conflicts,
    )


def update_learner_availability(
    db: Session,
    learner_id: UUID,
    payload: LearnerAvailabilityUpdate,
) -> LearnerAvailabilityBundleRead:
    """Update recurring availability & preferences. NEVER cancels/reschedules existing bookings."""
    get_learner_or_404(db, learner_id)

    if payload.preferences is not None:
        pref = db.execute(
            select(LearnerSchedulingPreference).where(LearnerSchedulingPreference.learner_id == learner_id)
        ).scalar_one_or_none()
        p = payload.preferences
        if pref is None:
            pref = LearnerSchedulingPreference(
                learner_id=learner_id,
                day_pattern=p.day_pattern,
                preferred_time_ranges=p.preferred_time_ranges,
                preferred_lessons_per_week=p.preferred_lessons_per_week,
                preferred_start_date=p.preferred_start_date,
                preferred_instructor_id=p.preferred_instructor_id,
                woman_instructor_preferred=p.woman_instructor_preferred,
                home_pickup_required=p.home_pickup_required,
                pickup_location=p.pickup_location,
                notes=p.notes,
            )
            db.add(pref)
        else:
            pref.day_pattern = p.day_pattern
            pref.preferred_time_ranges = p.preferred_time_ranges
            pref.preferred_lessons_per_week = p.preferred_lessons_per_week
            pref.preferred_start_date = p.preferred_start_date
            pref.preferred_instructor_id = p.preferred_instructor_id
            pref.woman_instructor_preferred = p.woman_instructor_preferred
            pref.home_pickup_required = p.home_pickup_required
            pref.pickup_location = p.pickup_location
            pref.notes = p.notes

    # Replace recurring weekly rules ONLY (date-specific overrides stay untouched)
    existing_rules = list(
        db.execute(
            select(LearnerAvailabilityRule).where(LearnerAvailabilityRule.learner_id == learner_id)
        ).scalars().all()
    )
    for r in existing_rules:
        db.delete(r)

    for w in payload.weekly_rules:
        db.add(
            LearnerAvailabilityRule(
                learner_id=learner_id,
                day_of_week=w.day_of_week,
                start_time=w.start_time,
                end_time=w.end_time,
                preset_label=w.preset_label,
                is_active=True,
            )
        )

    db.commit()
    return get_learner_availability_bundle(db, learner_id)


def create_availability_override(
    db: Session,
    learner_id: UUID,
    payload: AvailabilityOverrideCreate,
) -> LearnerAvailabilityBundleRead:
    get_learner_or_404(db, learner_id)
    db.add(
        LearnerAvailabilityOverride(
            learner_id=learner_id,
            override_date=payload.override_date,
            override_type=payload.override_type,
            start_time=payload.start_time,
            end_time=payload.end_time,
            reason=payload.reason,
        )
    )
    db.commit()
    # Returns any conflicting confirmed bookings WITHOUT modifying them
    return get_learner_availability_bundle(db, learner_id)


def delete_availability_override(db: Session, learner_id: UUID, override_id: UUID) -> None:
    ov = db.execute(
        select(LearnerAvailabilityOverride).where(
            LearnerAvailabilityOverride.id == override_id,
            LearnerAvailabilityOverride.learner_id == learner_id,
        )
    ).scalar_one_or_none()
    if ov is None:
        raise AppError("OVERRIDE_NOT_FOUND", "Availability override not found.", status.HTTP_404_NOT_FOUND)
    db.delete(ov)
    db.commit()


# ---------------------------------------------------------------------------
# 2. Instructor Management, Shifts, and Leave
# ---------------------------------------------------------------------------
def list_instructors(
    db: Session,
    *,
    category: Optional[str] = None,
    include_inactive: bool = False,
) -> list[InstructorProfile]:
    stmt = (
        select(InstructorProfile)
        .options(selectinload(InstructorProfile.shifts), selectinload(InstructorProfile.leaves))
        .order_by(InstructorProfile.full_name.asc())
    )
    if not include_inactive:
        stmt = stmt.where(InstructorProfile.is_active.is_(True))
    rows = list(db.execute(stmt).scalars().all())
    if category:
        rows = [r for r in rows if category_matches(r.qualified_categories or [], category)]
    return rows


def create_instructor(db: Session, payload: InstructorCreate) -> InstructorProfile:
    emp_code = (payload.employee_code or _gen_code("INS")).strip().upper()
    existing = db.execute(
        select(InstructorProfile).where(InstructorProfile.employee_code == emp_code)
    ).scalar_one_or_none()
    if existing is not None:
        raise AppError("EMPLOYEE_CODE_EXISTS", f"Employee code {emp_code} already exists.", status.HTTP_409_CONFLICT)

    inst = InstructorProfile(
        user_id=payload.user_id,
        employee_code=emp_code,
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        phone=payload.phone.strip(),
        gender=payload.gender,
        is_woman=payload.is_woman,
        experience_years=payload.experience_years,
        qualifications=payload.qualifications,
        licence_number=payload.licence_number,
        licence_expiry_date=payload.licence_expiry_date,
        qualified_categories=[c.lower() for c in payload.qualified_categories],
        employment_status=payload.employment_status,
        weekly_holiday_days=payload.weekly_holiday_days,
        max_daily_lessons=payload.max_daily_lessons,
        supports_home_pickup=payload.supports_home_pickup,
        joined_date=payload.joined_date,
        bio=payload.bio,
        notes=payload.notes,
        is_active=True,
    )
    db.add(inst)
    db.flush()

    for s in payload.shifts:
        db.add(
            InstructorShift(
                instructor_id=inst.id,
                day_of_week=s.day_of_week,
                start_time=s.start_time,
                end_time=s.end_time,
                shift_label=s.shift_label,
                is_active=s.is_active,
            )
        )

    db.commit()
    return get_instructor_or_404(db, inst.id)


def update_instructor(db: Session, instructor_id: UUID, payload: InstructorUpdate) -> InstructorProfile:
    inst = get_instructor_or_404(db, instructor_id, load_children=False)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "qualified_categories" and value is not None:
            setattr(inst, field, [c.lower() for c in value])
        else:
            setattr(inst, field, value)
    db.commit()
    return get_instructor_or_404(db, instructor_id)


def replace_instructor_shifts(
    db: Session,
    instructor_id: UUID,
    shifts: list[InstructorShiftInput],
) -> InstructorProfile:
    get_instructor_or_404(db, instructor_id, load_children=False)
    existing = list(
        db.execute(select(InstructorShift).where(InstructorShift.instructor_id == instructor_id)).scalars().all()
    )
    for s in existing:
        db.delete(s)
    for s in shifts:
        db.add(
            InstructorShift(
                instructor_id=instructor_id,
                day_of_week=s.day_of_week,
                start_time=s.start_time,
                end_time=s.end_time,
                shift_label=s.shift_label,
                is_active=s.is_active,
            )
        )
    db.commit()
    return get_instructor_or_404(db, instructor_id)


def create_instructor_leave(
    db: Session,
    instructor_id: UUID,
    payload: InstructorLeaveCreate,
    actor: User,
) -> InstructorLeave:
    get_instructor_or_404(db, instructor_id, load_children=False)
    leave = InstructorLeave(
        instructor_id=instructor_id,
        leave_type=payload.leave_type,
        start_date=payload.start_date,
        end_date=payload.end_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        reason=payload.reason,
        status=payload.status,
        approved_by_id=actor.id if payload.status.value == "approved" else None,
    )
    db.add(leave)
    db.commit()
    db.refresh(leave)
    return leave


def delete_instructor_leave(db: Session, instructor_id: UUID, leave_id: UUID) -> None:
    leave = db.execute(
        select(InstructorLeave).where(
            InstructorLeave.id == leave_id,
            InstructorLeave.instructor_id == instructor_id,
        )
    ).scalar_one_or_none()
    if leave is None:
        raise AppError("LEAVE_NOT_FOUND", "Leave entry not found.", status.HTTP_404_NOT_FOUND)
    db.delete(leave)
    db.commit()


# ---------------------------------------------------------------------------
# 3. Vehicle Management, Maintenance, Fuel, Expiry Reminders, Breakdowns
# ---------------------------------------------------------------------------
def list_vehicles(
    db: Session,
    *,
    category: Optional[str] = None,
    vehicle_status: Optional[VehicleStatus] = None,
    include_inactive: bool = False,
) -> list[Vehicle]:
    stmt = select(Vehicle).order_by(Vehicle.registration_number.asc())
    if not include_inactive:
        stmt = stmt.where(Vehicle.is_active.is_(True))
    if category:
        stmt = stmt.where(Vehicle.category == category)
    if vehicle_status:
        stmt = stmt.where(Vehicle.status == vehicle_status)
    return list(db.execute(stmt).scalars().all())


def create_vehicle(db: Session, payload: VehicleCreate) -> Vehicle:
    reg = payload.registration_number.strip().upper()
    existing = db.execute(select(Vehicle).where(Vehicle.registration_number == reg)).scalar_one_or_none()
    if existing is not None:
        raise AppError("VEHICLE_REG_EXISTS", f"Vehicle {reg} already exists.", status.HTTP_409_CONFLICT)
    data = payload.model_dump()
    data["registration_number"] = reg
    veh = Vehicle(**data)
    db.add(veh)
    db.commit()
    db.refresh(veh)
    return veh


def update_vehicle(db: Session, vehicle_id: UUID, payload: VehicleUpdate) -> Vehicle:
    veh = get_vehicle_or_404(db, vehicle_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(veh, field, value)
    db.commit()
    db.refresh(veh)
    return veh


def get_vehicle_expiry_reminders(db: Session, days_ahead: int = 30) -> list[VehicleReminderRead]:
    today = utc_now().date()
    cutoff = today + timedelta(days=days_ahead)
    vehicles = list(db.execute(select(Vehicle).where(Vehicle.is_active.is_(True))).scalars().all())
    reminders: list[VehicleReminderRead] = []
    checks = [
        ("insurance", "insurance_expiry_date"),
        ("puc", "puc_expiry_date"),
        ("registration", "registration_expiry_date"),
        ("service", "next_service_due_date"),
    ]
    for v in vehicles:
        for rtype, attr in checks:
            exp: Optional[date] = getattr(v, attr)
            if exp and exp <= cutoff:
                delta = (exp - today).days
                reminders.append(
                    VehicleReminderRead(
                        vehicle_id=v.id,
                        registration_number=v.registration_number,
                        model=v.model,
                        reminder_type=rtype,
                        expiry_date=exp,
                        days_remaining=delta,
                        is_overdue=delta < 0,
                    )
                )
    reminders.sort(key=lambda r: r.expiry_date)
    return reminders


def add_maintenance_record(
    db: Session,
    vehicle_id: UUID,
    payload: MaintenanceCreate,
    actor: User,
) -> VehicleMaintenanceRecord:
    veh = get_vehicle_or_404(db, vehicle_id)
    rec = VehicleMaintenanceRecord(
        vehicle_id=vehicle_id,
        record_type=payload.record_type,
        title=payload.title.strip(),
        description=payload.description,
        service_date=payload.service_date,
        next_service_due_date=payload.next_service_due_date,
        next_service_odometer_km=payload.next_service_odometer_km,
        odometer_km=payload.odometer_km,
        cost_inr=payload.cost_inr,
        vendor_name=payload.vendor_name,
        status=payload.status,
        created_by_id=actor.id,
    )
    db.add(rec)
    if payload.odometer_km and payload.odometer_km > veh.odometer_km:
        veh.odometer_km = payload.odometer_km
    if payload.status == MaintenanceStatus.COMPLETED:
        veh.last_service_date = payload.service_date
        if payload.next_service_due_date:
            veh.next_service_due_date = payload.next_service_due_date
    if payload.mark_vehicle_under_maintenance:
        veh.status = VehicleStatus.UNDER_MAINTENANCE
    db.commit()
    db.refresh(rec)
    return rec


def list_maintenance_records(db: Session, vehicle_id: UUID) -> list[VehicleMaintenanceRecord]:
    get_vehicle_or_404(db, vehicle_id)
    return list(
        db.execute(
            select(VehicleMaintenanceRecord)
            .where(VehicleMaintenanceRecord.vehicle_id == vehicle_id)
            .order_by(VehicleMaintenanceRecord.service_date.desc())
        ).scalars().all()
    )


def add_fuel_log(db: Session, vehicle_id: UUID, payload: FuelLogCreate, actor: User) -> VehicleFuelLog:
    veh = get_vehicle_or_404(db, vehicle_id)
    log = VehicleFuelLog(
        vehicle_id=vehicle_id,
        fuel_date=payload.fuel_date,
        liters=payload.liters,
        cost_inr=payload.cost_inr,
        odometer_km=payload.odometer_km,
        fuel_station=payload.fuel_station,
        notes=payload.notes,
        logged_by_id=actor.id,
    )
    db.add(log)
    if payload.odometer_km and payload.odometer_km > veh.odometer_km:
        veh.odometer_km = payload.odometer_km
    db.commit()
    db.refresh(log)
    return log


def list_fuel_logs(db: Session, vehicle_id: UUID) -> list[VehicleFuelLog]:
    get_vehicle_or_404(db, vehicle_id)
    return list(
        db.execute(
            select(VehicleFuelLog)
            .where(VehicleFuelLog.vehicle_id == vehicle_id)
            .order_by(VehicleFuelLog.fuel_date.desc())
        ).scalars().all()
    )


def _find_replacement_vehicle(db: Session, booking: LessonBooking, broken_vehicle_id: UUID) -> Optional[Vehicle]:
    required_cat = LESSON_TYPE_REQUIRED_CATEGORY.get(booking.lesson_type)
    if required_cat is None:
        return None
    candidates = list(
        db.execute(
            select(Vehicle).where(
                Vehicle.id != broken_vehicle_id,
                Vehicle.is_active.is_(True),
                Vehicle.status.in_([VehicleStatus.AVAILABLE, VehicleStatus.BOOKED]),
            )
        ).scalars().all()
    )
    for v in candidates:
        if not category_matches([v.category.value], required_cat.value):
            continue
        conflict = db.execute(
            select(LessonBooking.id).where(
                LessonBooking.vehicle_id == v.id,
                LessonBooking.status == LessonStatus.CONFIRMED,
                LessonBooking.start_at < booking.end_at,
                LessonBooking.end_at > booking.start_at,
            )
        ).scalars().first()
        if conflict is None:
            return v
    return None


def _serialize_breakdown(db: Session, report: VehicleBreakdownReport) -> BreakdownReportRead:
    veh = db.execute(select(Vehicle).where(Vehicle.id == report.vehicle_id)).scalar_one_or_none()
    proposals = list(
        db.execute(
            select(BreakdownReassignmentProposal).where(
                BreakdownReassignmentProposal.breakdown_report_id == report.id
            )
        ).scalars().all()
    )
    prop_reads: list[BreakdownProposalRead] = []
    for p in proposals:
        b = db.execute(select(LessonBooking).where(LessonBooking.id == p.booking_id)).scalar_one_or_none()
        pv = (
            db.execute(select(Vehicle).where(Vehicle.id == p.proposed_vehicle_id)).scalar_one_or_none()
            if p.proposed_vehicle_id
            else None
        )
        prop_reads.append(
            BreakdownProposalRead(
                id=p.id,
                breakdown_report_id=p.breakdown_report_id,
                booking_id=p.booking_id,
                booking_code=b.booking_code if b else None,
                scheduled_date=b.scheduled_date if b else None,
                start_time=b.start_time if b else None,
                end_time=b.end_time if b else None,
                original_vehicle_id=p.original_vehicle_id,
                proposed_vehicle_id=p.proposed_vehicle_id,
                proposed_vehicle_label=f"{pv.registration_number} · {pv.model}" if pv else None,
                status=p.status,
                approved_by_id=p.approved_by_id,
                approved_at=p.approved_at,
                notes=p.notes,
            )
        )
    return BreakdownReportRead(
        id=report.id,
        vehicle_id=report.vehicle_id,
        vehicle_registration=veh.registration_number if veh else None,
        reported_by_id=report.reported_by_id,
        reported_at=report.reported_at,
        severity=report.severity,
        description=report.description,
        location=report.location,
        status=report.status,
        resolved_at=report.resolved_at,
        resolution_notes=report.resolution_notes,
        affected_bookings_count=len(prop_reads),
        proposals=prop_reads,
    )


def report_vehicle_breakdown(
    db: Session,
    vehicle_id: UUID,
    payload: BreakdownReportCreate,
    actor: User,
) -> BreakdownReportRead:
    """Mark vehicle as breakdown, detect future bookings, suggest replacements, notify users."""
    veh = _lock_row(db, Vehicle, vehicle_id)
    if veh is None:
        raise AppError("VEHICLE_NOT_FOUND", "Vehicle not found.", status.HTTP_404_NOT_FOUND)

    veh.status = VehicleStatus.BREAKDOWN
    now = utc_now()
    affected_bookings = list(
        db.execute(
            select(LessonBooking)
            .where(
                LessonBooking.vehicle_id == vehicle_id,
                LessonBooking.status == LessonStatus.CONFIRMED,
                LessonBooking.end_at >= now,
            )
            .order_by(LessonBooking.start_at.asc())
        ).scalars().all()
    )

    report = VehicleBreakdownReport(
        vehicle_id=vehicle_id,
        reported_by_id=actor.id,
        reported_at=now,
        severity=payload.severity,
        description=payload.description.strip(),
        location=payload.location,
        status=BreakdownStatus.REASSIGNMENT_PENDING if affected_bookings else BreakdownStatus.OPEN,
    )
    db.add(report)
    db.flush()

    for b in affected_bookings:
        replacement = _find_replacement_vehicle(db, b, vehicle_id)
        db.add(
            BreakdownReassignmentProposal(
                breakdown_report_id=report.id,
                booking_id=b.id,
                original_vehicle_id=vehicle_id,
                proposed_vehicle_id=replacement.id if replacement else None,
                status=ProposalStatus.PENDING,
                notes=(
                    f"Suggested replacement: {replacement.registration_number}"
                    if replacement
                    else "No free replacement vehicle found automatically. Staff review required."
                ),
            )
        )
        _record_history(
            db,
            b.id,
            "vehicle_breakdown",
            f"Assigned vehicle {veh.registration_number} reported as broken down.",
            actor.id,
            {"breakdown_report_id": str(report.id), "original_vehicle_id": str(vehicle_id)},
        )

        # Notify affected learner and instructor via shared notification contract
        learner = db.execute(select(Learner).where(Learner.id == b.learner_id)).scalar_one_or_none()
        inst = db.execute(select(InstructorProfile).where(InstructorProfile.id == b.instructor_id)).scalar_one_or_none()
        notification_service.notify_user(
            learner.user_id if learner else None,
            "vehicle_breakdown",
            "Lesson vehicle update",
            f"Vehicle {veh.registration_number} for lesson {b.booking_code} reported a breakdown. Staff are arranging a replacement.",
            {"booking_id": str(b.id), "report_id": str(report.id)},
        )
        notification_service.notify_user(
            inst.user_id if inst else None,
            "vehicle_breakdown",
            "Vehicle breakdown alert",
            f"Vehicle {veh.registration_number} for lesson {b.booking_code} reported a breakdown.",
            {"booking_id": str(b.id), "report_id": str(report.id)},
        )

    db.commit()
    db.refresh(report)
    return _serialize_breakdown(db, report)


def list_breakdowns(db: Session, vehicle_id: Optional[UUID] = None) -> list[BreakdownReportRead]:
    stmt = select(VehicleBreakdownReport).order_by(VehicleBreakdownReport.reported_at.desc())
    if vehicle_id:
        stmt = stmt.where(VehicleBreakdownReport.vehicle_id == vehicle_id)
    reports = list(db.execute(stmt).scalars().all())
    return [_serialize_breakdown(db, r) for r in reports]


def approve_breakdown_proposal(
    db: Session,
    proposal_id: UUID,
    actor: User,
    replacement_vehicle_id: Optional[UUID] = None,
) -> BreakdownProposalRead:
    prop = db.execute(
        select(BreakdownReassignmentProposal).where(BreakdownReassignmentProposal.id == proposal_id)
    ).scalar_one_or_none()
    if prop is None:
        raise AppError("PROPOSAL_NOT_FOUND", "Reassignment proposal not found.", status.HTTP_404_NOT_FOUND)
    if prop.status != ProposalStatus.PENDING:
        raise AppError("PROPOSAL_ALREADY_PROCESSED", "This proposal has already been processed.", status.HTTP_409_CONFLICT)

    target_vehicle_id = replacement_vehicle_id or prop.proposed_vehicle_id
    if target_vehicle_id is None:
        raise AppError("NO_REPLACEMENT_VEHICLE", "Provide a replacement vehicle to approve.", status.HTTP_400_BAD_REQUEST)

    target_veh = _lock_row(db, Vehicle, target_vehicle_id)
    if target_veh is None or target_veh.status in (
        VehicleStatus.BREAKDOWN,
        VehicleStatus.UNDER_MAINTENANCE,
        VehicleStatus.INACTIVE,
    ):
        raise AppError("VEHICLE_UNAVAILABLE", "Selected replacement vehicle is unavailable.", status.HTTP_409_CONFLICT)

    booking = _lock_row(db, LessonBooking, prop.booking_id)
    if booking is None:
        raise AppError("BOOKING_NOT_FOUND", "Booking not found.", status.HTTP_404_NOT_FOUND)

    conflict = db.execute(
        select(LessonBooking.id).where(
            LessonBooking.id != booking.id,
            LessonBooking.vehicle_id == target_veh.id,
            LessonBooking.status == LessonStatus.CONFIRMED,
            LessonBooking.start_at < booking.end_at,
            LessonBooking.end_at > booking.start_at,
        )
    ).scalars().first()
    if conflict is not None:
        raise AppError("VEHICLE_CONFLICT", "Replacement vehicle has an overlapping confirmed booking.", status.HTTP_409_CONFLICT)

    old_vehicle_id = booking.vehicle_id
    booking.vehicle_id = target_veh.id
    prop.proposed_vehicle_id = target_veh.id
    prop.status = ProposalStatus.APPROVED
    prop.approved_by_id = actor.id
    prop.approved_at = utc_now()

    _record_history(
        db,
        booking.id,
        "vehicle_reassigned",
        f"Reassigned vehicle to {target_veh.registration_number} after breakdown.",
        actor.id,
        {"old_vehicle_id": str(old_vehicle_id), "new_vehicle_id": str(target_veh.id)},
    )

    learner = db.execute(select(Learner).where(Learner.id == booking.learner_id)).scalar_one_or_none()
    inst = db.execute(select(InstructorProfile).where(InstructorProfile.id == booking.instructor_id)).scalar_one_or_none()
    notification_service.notify_user(
        learner.user_id if learner else None,
        "vehicle_reassigned",
        "Replacement vehicle confirmed",
        f"Lesson {booking.booking_code} has been reassigned to {target_veh.registration_number} ({target_veh.model}).",
        {"booking_id": str(booking.id)},
    )
    notification_service.notify_user(
        inst.user_id if inst else None,
        "vehicle_reassigned",
        "Replacement vehicle confirmed",
        f"Lesson {booking.booking_code} reassigned to {target_veh.registration_number}.",
        {"booking_id": str(booking.id)},
    )

    db.commit()
    return BreakdownProposalRead(
        id=prop.id,
        breakdown_report_id=prop.breakdown_report_id,
        booking_id=prop.booking_id,
        booking_code=booking.booking_code,
        scheduled_date=booking.scheduled_date,
        start_time=booking.start_time,
        end_time=booking.end_time,
        original_vehicle_id=prop.original_vehicle_id,
        proposed_vehicle_id=target_veh.id,
        proposed_vehicle_label=f"{target_veh.registration_number} · {target_veh.model}",
        status=prop.status,
        approved_by_id=prop.approved_by_id,
        approved_at=prop.approved_at,
        notes=prop.notes,
    )


def resolve_breakdown_report(
    db: Session,
    report_id: UUID,
    payload: BreakdownResolveRequest,
) -> BreakdownReportRead:
    report = db.execute(
        select(VehicleBreakdownReport).where(VehicleBreakdownReport.id == report_id)
    ).scalar_one_or_none()
    if report is None:
        raise AppError("REPORT_NOT_FOUND", "Breakdown report not found.", status.HTTP_404_NOT_FOUND)
    report.status = BreakdownStatus.RESOLVED
    report.resolved_at = utc_now()
    report.resolution_notes = payload.resolution_notes
    veh = get_vehicle_or_404(db, report.vehicle_id)
    veh.status = payload.restore_vehicle_status
    db.commit()
    db.refresh(report)
    return _serialize_breakdown(db, report)


# ---------------------------------------------------------------------------
# 4. Lesson Bookings, Cancellation (3-hour rule), Rescheduling, Change Requests
# ---------------------------------------------------------------------------
def serialize_booking(db: Session, booking: LessonBooking) -> LessonBookingRead:
    learner = db.execute(select(Learner).where(Learner.id == booking.learner_id)).scalar_one_or_none()
    inst = db.execute(select(InstructorProfile).where(InstructorProfile.id == booking.instructor_id)).scalar_one_or_none()
    veh = (
        db.execute(select(Vehicle).where(Vehicle.id == booking.vehicle_id)).scalar_one_or_none()
        if booking.vehicle_id
        else None
    )
    return LessonBookingRead(
        id=booking.id,
        booking_code=booking.booking_code,
        learner_id=booking.learner_id,
        learner_name=learner.full_name if learner else None,
        enrollment_id=booking.enrollment_id,
        instructor_id=booking.instructor_id,
        instructor_name=inst.full_name if inst else None,
        vehicle_id=booking.vehicle_id,
        vehicle_label=f"{veh.registration_number} · {veh.model}" if veh else None,
        lesson_type=booking.lesson_type,
        status=booking.status,
        scheduled_date=booking.scheduled_date,
        start_time=booking.start_time,
        end_time=booking.end_time,
        start_at=booking.start_at,
        end_at=booking.end_at,
        duration_minutes=booking.duration_minutes,
        pickup_required=booking.pickup_required,
        pickup_location=booking.pickup_location,
        notes=booking.notes,
        booking_source=booking.booking_source,
        credit_transaction_ref=booking.credit_transaction_ref,
        credit_policy_applied=booking.credit_policy_applied,
        cancellation_reason=booking.cancellation_reason,
        cancelled_by_id=booking.cancelled_by_id,
        cancelled_by_role=booking.cancelled_by_role,
        cancelled_at=booking.cancelled_at,
        cancellation_is_school_initiated=booking.cancellation_is_school_initiated,
        cancellation_hours_before=booking.cancellation_hours_before,
        original_booking_id=booking.original_booking_id,
        created_at=booking.created_at,
        updated_at=booking.updated_at,
    )


def list_bookings(
    db: Session,
    *,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    learner_id: Optional[UUID] = None,
    instructor_id: Optional[UUID] = None,
    vehicle_id: Optional[UUID] = None,
    lesson_type: Optional[LessonType] = None,
    booking_status: Optional[LessonStatus] = None,
) -> list[LessonBookingRead]:
    stmt = select(LessonBooking).order_by(LessonBooking.start_at.asc())
    if date_from:
        stmt = stmt.where(LessonBooking.scheduled_date >= date_from)
    if date_to:
        stmt = stmt.where(LessonBooking.scheduled_date <= date_to)
    if learner_id:
        stmt = stmt.where(LessonBooking.learner_id == learner_id)
    if instructor_id:
        stmt = stmt.where(LessonBooking.instructor_id == instructor_id)
    if vehicle_id:
        stmt = stmt.where(LessonBooking.vehicle_id == vehicle_id)
    if lesson_type:
        stmt = stmt.where(LessonBooking.lesson_type == lesson_type)
    if booking_status:
        stmt = stmt.where(LessonBooking.status == booking_status)
    rows = list(db.execute(stmt).scalars().all())
    return [serialize_booking(db, b) for b in rows]


def create_booking(db: Session, payload: LessonBookingCreate, actor: User) -> LessonBookingRead:
    """Create a confirmed lesson with row-level locks + constraint validation + DB protection."""
    # Lock participating rows in a consistent order to avoid deadlocks under concurrency
    learner = _lock_row(db, Learner, payload.learner_id)
    if learner is None:
        raise AppError("LEARNER_NOT_FOUND", "Learner profile not found.", status.HTTP_404_NOT_FOUND)

    instructor = _lock_row(db, InstructorProfile, payload.instructor_id)
    if instructor is None:
        raise AppError("INSTRUCTOR_NOT_FOUND", "Instructor profile not found.", status.HTTP_404_NOT_FOUND)

    vehicle = _lock_row(db, Vehicle, payload.vehicle_id) if payload.vehicle_id else None
    if payload.vehicle_id and vehicle is None:
        raise AppError("VEHICLE_NOT_FOUND", "Vehicle not found.", status.HTTP_404_NOT_FOUND)

    # Only admin/office staff may bypass learner availability warning explicitly
    allow_skip = payload.skip_learner_availability_check and actor.role in (
        UserRole.ADMIN_OWNER,
        UserRole.OFFICE_STAFF,
    )

    violations, _ = validate_booking_constraints(
        db,
        learner_id=learner.id,
        instructor=instructor,
        vehicle=vehicle,
        lesson_type=payload.lesson_type,
        scheduled_date=payload.scheduled_date,
        start_t=payload.start_time,
        duration_minutes=payload.duration_minutes,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location,
        enrollment_id=payload.enrollment_id,
        check_credits=True,
        check_learner_availability=not allow_skip,
    )
    if violations:
        raise AppError(
            "SCHEDULING_CONSTRAINT_VIOLATION",
            violations[0],
            status.HTTP_409_CONFLICT,
            details=[{"message": v} for v in violations],
        )

    end_t = compute_end_time(payload.start_time, payload.duration_minutes)
    source = payload.booking_source
    if source is None:
        source = (
            BookingSource.LEARNER_SELF
            if actor.role == UserRole.LEARNER_PARENT
            else (BookingSource.ADMIN_ASSISTED if actor.role == UserRole.ADMIN_OWNER else BookingSource.STAFF_ASSISTED)
        )

    booking = LessonBooking(
        booking_code=_gen_code("LES"),
        learner_id=learner.id,
        enrollment_id=payload.enrollment_id,
        instructor_id=instructor.id,
        vehicle_id=vehicle.id if vehicle else None,
        lesson_type=payload.lesson_type,
        status=LessonStatus.CONFIRMED,
        scheduled_date=payload.scheduled_date,
        start_time=payload.start_time,
        end_time=end_t,
        start_at=combine_utc(payload.scheduled_date, payload.start_time),
        end_at=combine_utc(payload.scheduled_date, end_t),
        duration_minutes=payload.duration_minutes,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location,
        notes=payload.notes,
        booking_source=source,
        booked_by_id=actor.id,
        credit_policy_applied=CreditPolicyOutcome.DEBITED,
    )
    db.add(booking)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            "BOOKING_CONFLICT",
            "Concurrent booking conflict detected by database constraint.",
            status.HTTP_409_CONFLICT,
        ) from exc

    credit_tx = credit_service.reserve_credit(
        db, learner_id=learner.id, booking_id=booking.id, enrollment_id=payload.enrollment_id
    )
    booking.credit_transaction_ref = credit_tx.reference

    _record_history(
        db,
        booking.id,
        "created",
        f"Lesson {booking.booking_code} confirmed for {booking.scheduled_date} {booking.start_time.strftime('%H:%M')}.",
        actor.id,
        {
            "instructor_id": str(instructor.id),
            "vehicle_id": str(vehicle.id) if vehicle else None,
            "lesson_type": booking.lesson_type.value,
            "credit_ref": credit_tx.reference,
        },
    )
    db.commit()
    db.refresh(booking)

    notification_service.notify_user(
        learner.user_id,
        "lesson_confirmed",
        "Lesson confirmed",
        f"Your {booking.lesson_type.value} lesson ({booking.booking_code}) is confirmed for {booking.scheduled_date} at {booking.start_time.strftime('%H:%M')}.",
        {"booking_id": str(booking.id)},
    )
    return serialize_booking(db, booking)


def cancel_booking(
    db: Session,
    booking_id: UUID,
    payload: LessonBookingCancelRequest,
    actor: User,
) -> LessonBookingRead:
    """Apply the three-hour cancellation policy and record reason, user, timestamp, and credit tx."""
    booking = _lock_row(db, LessonBooking, booking_id)
    if booking is None:
        raise AppError("BOOKING_NOT_FOUND", "Lesson booking not found.", status.HTTP_404_NOT_FOUND)
    if booking.status != LessonStatus.CONFIRMED:
        raise AppError(
            "CANNOT_CANCEL",
            f"Only confirmed lessons can be cancelled (current status: {booking.status.value}).",
            status.HTTP_409_CONFLICT,
        )

    now = utc_now()
    hours_before = (ensure_utc(booking.start_at) - now).total_seconds() / 3600.0
    school_initiated = payload.school_initiated and actor.role in (
        UserRole.ADMIN_OWNER,
        UserRole.OFFICE_STAFF,
        UserRole.INSTRUCTOR,
    )

    if school_initiated:
        credit_outcome = CreditPolicyOutcome.SCHOOL_WAIVED
        credit_tx = credit_service.restore_credit(
            db, booking.learner_id, booking.id, payload.reason, waived_by_school=True
        )
    elif hours_before > CANCELLATION_PENALTY_HOURS:
        credit_outcome = CreditPolicyOutcome.RESTORED
        credit_tx = credit_service.restore_credit(
            db, booking.learner_id, booking.id, payload.reason, waived_by_school=False
        )
    else:
        credit_outcome = CreditPolicyOutcome.CONSUMED
        credit_tx = credit_service.consume_credit(
            db, booking.learner_id, booking.id, payload.reason
        )

    booking.status = LessonStatus.CANCELLED
    booking.cancellation_reason = payload.reason.strip()
    booking.cancelled_by_id = actor.id
    booking.cancelled_by_role = actor.role.value
    booking.cancelled_at = now
    booking.cancellation_is_school_initiated = school_initiated
    booking.cancellation_hours_before = Decimal(str(round(hours_before, 2)))
    booking.credit_policy_applied = credit_outcome
    booking.credit_transaction_ref = credit_tx.reference

    _record_history(
        db,
        booking.id,
        "cancelled",
        f"Cancelled ({credit_outcome.value}). Reason: {booking.cancellation_reason}",
        actor.id,
        {
            "hours_before": round(hours_before, 2),
            "school_initiated": school_initiated,
            "credit_policy": credit_outcome.value,
            "credit_ref": credit_tx.reference,
        },
    )
    db.commit()
    db.refresh(booking)
    return serialize_booking(db, booking)


def reschedule_booking(
    db: Session,
    booking_id: UUID,
    payload: LessonBookingRescheduleRequest,
    actor: User,
) -> LessonBookingRead:
    """Reschedule a confirmed lesson atomically while preserving original booking history."""
    original = _lock_row(db, LessonBooking, booking_id)
    if original is None:
        raise AppError("BOOKING_NOT_FOUND", "Lesson booking not found.", status.HTTP_404_NOT_FOUND)
    if original.status != LessonStatus.CONFIRMED:
        raise AppError("CANNOT_RESCHEDULE", "Only confirmed lessons can be rescheduled.", status.HTTP_409_CONFLICT)

    new_inst_id = payload.new_instructor_id or original.instructor_id
    new_veh_id = payload.new_vehicle_id if payload.new_vehicle_id is not None else original.vehicle_id
    new_duration = payload.new_duration_minutes or original.duration_minutes

    instructor = _lock_row(db, InstructorProfile, new_inst_id)
    if instructor is None:
        raise AppError("INSTRUCTOR_NOT_FOUND", "Instructor not found.", status.HTTP_404_NOT_FOUND)
    vehicle = _lock_row(db, Vehicle, new_veh_id) if new_veh_id else None

    violations, _ = validate_booking_constraints(
        db,
        learner_id=original.learner_id,
        instructor=instructor,
        vehicle=vehicle,
        lesson_type=original.lesson_type,
        scheduled_date=payload.new_date,
        start_t=payload.new_start_time,
        duration_minutes=new_duration,
        pickup_required=original.pickup_required,
        pickup_location=original.pickup_location,
        enrollment_id=original.enrollment_id,
        exclude_booking_id=original.id,
        check_credits=False,  # Credit transfers from the original booking
        check_learner_availability=True,
    )
    if violations:
        raise AppError(
            "SCHEDULING_CONSTRAINT_VIOLATION",
            violations[0],
            status.HTTP_409_CONFLICT,
            details=[{"message": v} for v in violations],
        )

    original.status = LessonStatus.RESCHEDULED
    new_end_t = compute_end_time(payload.new_start_time, new_duration)
    replacement = LessonBooking(
        booking_code=_gen_code("LES"),
        learner_id=original.learner_id,
        enrollment_id=original.enrollment_id,
        instructor_id=instructor.id,
        vehicle_id=vehicle.id if vehicle else None,
        lesson_type=original.lesson_type,
        status=LessonStatus.CONFIRMED,
        scheduled_date=payload.new_date,
        start_time=payload.new_start_time,
        end_time=new_end_t,
        start_at=combine_utc(payload.new_date, payload.new_start_time),
        end_at=combine_utc(payload.new_date, new_end_t),
        duration_minutes=new_duration,
        pickup_required=original.pickup_required,
        pickup_location=original.pickup_location,
        notes=payload.reason or original.notes,
        booking_source=original.booking_source,
        booked_by_id=actor.id,
        credit_transaction_ref=original.credit_transaction_ref,
        credit_policy_applied=original.credit_policy_applied,
        original_booking_id=original.id,
    )
    db.add(replacement)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            "BOOKING_CONFLICT",
            "Concurrent booking conflict detected by database constraint.",
            status.HTTP_409_CONFLICT,
        ) from exc

    _record_history(
        db,
        original.id,
        "rescheduled",
        f"Rescheduled to new booking {replacement.booking_code} ({payload.new_date} {payload.new_start_time.strftime('%H:%M')}).",
        actor.id,
        {"new_booking_id": str(replacement.id)},
    )
    _record_history(
        db,
        replacement.id,
        "created_from_reschedule",
        f"Created from rescheduled booking {original.booking_code}.",
        actor.id,
        {"original_booking_id": str(original.id)},
    )
    db.commit()
    db.refresh(replacement)
    return serialize_booking(db, replacement)


def get_booking_history(db: Session, booking_id: UUID) -> list[BookingHistory]:
    get_booking_or_404(db, booking_id)
    return list(
        db.execute(
            select(BookingHistory)
            .where(BookingHistory.booking_id == booking_id)
            .order_by(BookingHistory.created_at.desc())
        ).scalars().all()
    )


def create_change_request(
    db: Session,
    payload: BookingChangeRequestCreate,
    actor: User,
) -> BookingChangeRequest:
    get_booking_or_404(db, payload.booking_id)
    req = BookingChangeRequest(
        booking_id=payload.booking_id,
        requested_by_id=actor.id,
        request_type=payload.request_type,
        reason=payload.reason.strip(),
        preferred_date=payload.preferred_date,
        preferred_start_time=payload.preferred_start_time,
        preferred_end_time=payload.preferred_end_time,
        status=ChangeRequestStatus.PENDING,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


def list_change_requests(
    db: Session,
    *,
    status_filter: Optional[ChangeRequestStatus] = None,
    booking_id: Optional[UUID] = None,
) -> list[BookingChangeRequest]:
    stmt = select(BookingChangeRequest).order_by(BookingChangeRequest.created_at.desc())
    if status_filter:
        stmt = stmt.where(BookingChangeRequest.status == status_filter)
    if booking_id:
        stmt = stmt.where(BookingChangeRequest.booking_id == booking_id)
    return list(db.execute(stmt).scalars().all())


def review_change_request(
    db: Session,
    request_id: UUID,
    payload: BookingChangeRequestReview,
    actor: User,
) -> BookingChangeRequest:
    req = db.execute(
        select(BookingChangeRequest).where(BookingChangeRequest.id == request_id)
    ).scalar_one_or_none()
    if req is None:
        raise AppError("REQUEST_NOT_FOUND", "Change request not found.", status.HTTP_404_NOT_FOUND)
    req.status = payload.status
    req.reviewed_by_id = actor.id
    req.reviewed_at = utc_now()
    req.review_notes = payload.review_notes
    db.commit()
    db.refresh(req)
    return req
